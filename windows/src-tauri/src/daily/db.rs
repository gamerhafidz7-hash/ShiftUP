// Local SQLite WAL + FTS5 store for Coucou Personal Edition:
// Notes, Schedule events, Clipboard history, and key-value caches (Weather, Prayer config).

use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct UserNote {
    pub id: String,
    pub title: String,
    pub body: String,
    pub is_pinned: bool,
    pub tag: String,
    pub color: String,
    pub updated_at_ms: i64,
    pub deleted_at_ms: Option<i64>,
    pub origin_device: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleEvent {
    pub id: String,
    pub title: String,
    pub start_at_ms: i64,
    pub end_at_ms: Option<i64>,
    pub is_all_day: bool,
    pub is_todo: bool,
    pub is_done: bool,
    pub reminder_offset_min: i32,
    pub repeat_rule: String,
    pub updated_at_ms: i64,
    pub deleted_at_ms: Option<i64>,
    pub origin_device: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardEntry {
    pub id: String,
    pub content_hash: String,
    pub preview: String,
    pub full_text: String,
    pub content_type: String,
    pub is_pinned: bool,
    pub source_device: String,
    pub created_at_ms: i64,
}

pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

pub fn new_id(prefix: &str) -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    format!("{prefix}_{nanos:x}_{}", std::process::id())
}

pub struct DailyDb {
    conn: Connection,
}

impl DailyDb {
    pub fn open_default() -> Result<Self, String> {
        let dir = crate::settings::local_dir();
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        Self::open_path(&dir.join("coucou_daily.db"))
    }

    pub fn open_path(path: &Path) -> Result<Self, String> {
        let conn = Connection::open(path).map_err(|e| e.to_string())?;
        Self::init(conn)
    }

    pub fn open_in_memory() -> Result<Self, String> {
        let conn = Connection::open_in_memory().map_err(|e| e.to_string())?;
        Self::init(conn)
    }

    fn init(conn: Connection) -> Result<Self, String> {
        conn.execute_batch(
            r#"
            PRAGMA journal_mode = WAL;
            PRAGMA foreign_keys = ON;

            CREATE TABLE IF NOT EXISTS user_notes (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                body TEXT NOT NULL,
                is_pinned INTEGER NOT NULL DEFAULT 0,
                tag TEXT NOT NULL DEFAULT '',
                color TEXT NOT NULL DEFAULT '',
                updated_at_ms INTEGER NOT NULL,
                deleted_at_ms INTEGER,
                origin_device TEXT NOT NULL DEFAULT 'pc'
            );

            CREATE VIRTUAL TABLE IF NOT EXISTS user_notes_fts USING fts5(
                id UNINDEXED,
                title,
                body,
                tag
            );

            CREATE TABLE IF NOT EXISTS schedule_events (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                start_at_ms INTEGER NOT NULL,
                end_at_ms INTEGER,
                is_all_day INTEGER NOT NULL DEFAULT 0,
                is_todo INTEGER NOT NULL DEFAULT 0,
                is_done INTEGER NOT NULL DEFAULT 0,
                reminder_offset_min INTEGER NOT NULL DEFAULT 10,
                repeat_rule TEXT NOT NULL DEFAULT '',
                updated_at_ms INTEGER NOT NULL,
                deleted_at_ms INTEGER,
                origin_device TEXT NOT NULL DEFAULT 'pc'
            );

            CREATE TABLE IF NOT EXISTS clipboard_entries (
                id TEXT PRIMARY KEY,
                content_hash TEXT NOT NULL UNIQUE,
                preview TEXT NOT NULL,
                full_text TEXT NOT NULL,
                content_type TEXT NOT NULL DEFAULT 'text',
                is_pinned INTEGER NOT NULL DEFAULT 0,
                source_device TEXT NOT NULL DEFAULT 'pc',
                created_at_ms INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS kv_store (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at_ms INTEGER NOT NULL
            );
            "#,
        )
        .map_err(|e| e.to_string())?;
        Ok(Self { conn })
    }

    // ── KV Store ──────────────────────────────────────────────────────────────

    pub fn kv_get(&self, key: &str) -> Option<(String, i64)> {
        self.conn
            .query_row(
                "SELECT value, updated_at_ms FROM kv_store WHERE key = ?1",
                params![key],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()
            .ok()
            .flatten()
    }

    pub fn kv_set(&self, key: &str, value: &str, updated_at_ms: i64) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO kv_store (key, value, updated_at_ms) VALUES (?1, ?2, ?3)
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at_ms = excluded.updated_at_ms",
                params![key, value, updated_at_ms],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    // ── Notes (CRUD + FTS5 + Checklist) ───────────────────────────────────────

    pub fn list_notes(&self, limit: usize) -> Result<Vec<UserNote>, String> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT id, title, body, is_pinned, tag, color, updated_at_ms, deleted_at_ms, origin_device
                 FROM user_notes
                 WHERE deleted_at_ms IS NULL
                 ORDER BY is_pinned DESC, updated_at_ms DESC
                 LIMIT ?1",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![limit as i64], Self::map_note)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn search_notes(&self, query: &str, limit: usize) -> Result<Vec<UserNote>, String> {
        let q = query.trim();
        if q.is_empty() {
            return self.list_notes(limit);
        }
        // Build safe FTS5 prefix query from alphanumeric tokens.
        let tokens: Vec<String> = q
            .split_whitespace()
            .map(|t| t.chars().filter(|c| c.is_alphanumeric() || *c == '_' || *c == '-').collect::<String>())
            .filter(|t| !t.is_empty())
            .map(|t| format!("\"{t}\"*"))
            .collect();
        if tokens.is_empty() {
            return self.list_notes(limit);
        }
        let match_expr = tokens.join(" AND ");
        let mut stmt = self
            .conn
            .prepare(
                "SELECT n.id, n.title, n.body, n.is_pinned, n.tag, n.color, n.updated_at_ms, n.deleted_at_ms, n.origin_device
                 FROM user_notes_fts f
                 JOIN user_notes n ON n.id = f.id
                 WHERE user_notes_fts MATCH ?1 AND n.deleted_at_ms IS NULL
                 ORDER BY n.is_pinned DESC, n.updated_at_ms DESC
                 LIMIT ?2",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![match_expr, limit as i64], Self::map_note)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn upsert_note(&mut self, mut note: UserNote) -> Result<UserNote, String> {
        if note.id.trim().is_empty() {
            note.id = new_id("note");
        }
        if note.updated_at_ms == 0 {
            note.updated_at_ms = now_ms();
        }
        if note.origin_device.is_empty() {
            note.origin_device = "pc".into();
        }
        let tx = self.conn.transaction().map_err(|e| e.to_string())?;
        tx.execute(
            "INSERT INTO user_notes (id, title, body, is_pinned, tag, color, updated_at_ms, deleted_at_ms, origin_device)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
             ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                body = excluded.body,
                is_pinned = excluded.is_pinned,
                tag = excluded.tag,
                color = excluded.color,
                updated_at_ms = excluded.updated_at_ms,
                deleted_at_ms = excluded.deleted_at_ms,
                origin_device = excluded.origin_device",
            params![
                note.id,
                note.title,
                note.body,
                note.is_pinned as i32,
                note.tag,
                note.color,
                note.updated_at_ms,
                note.deleted_at_ms,
                note.origin_device,
            ],
        )
        .map_err(|e| e.to_string())?;
        tx.execute("DELETE FROM user_notes_fts WHERE id = ?1", params![note.id])
            .map_err(|e| e.to_string())?;
        if note.deleted_at_ms.is_none() {
            tx.execute(
                "INSERT INTO user_notes_fts (id, title, body, tag) VALUES (?1, ?2, ?3, ?4)",
                params![note.id, note.title, note.body, note.tag],
            )
            .map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(note)
    }

    pub fn delete_note(&mut self, id: &str) -> Result<bool, String> {
        let ts = now_ms();
        let tx = self.conn.transaction().map_err(|e| e.to_string())?;
        let changed = tx
            .execute(
                "UPDATE user_notes SET deleted_at_ms = ?2, updated_at_ms = ?2 WHERE id = ?1 AND deleted_at_ms IS NULL",
                params![id, ts],
            )
            .map_err(|e| e.to_string())?;
        tx.execute("DELETE FROM user_notes_fts WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
        Ok(changed > 0)
    }

    pub fn toggle_note_checklist(&mut self, id: &str, line_index: usize) -> Result<Option<UserNote>, String> {
        let existing: Option<UserNote> = self
            .conn
            .query_row(
                "SELECT id, title, body, is_pinned, tag, color, updated_at_ms, deleted_at_ms, origin_device
                 FROM user_notes WHERE id = ?1 AND deleted_at_ms IS NULL",
                params![id],
                Self::map_note,
            )
            .optional()
            .map_err(|e| e.to_string())?;
        let Some(mut note) = existing else {
            return Ok(None);
        };
        let mut lines: Vec<String> = note.body.lines().map(String::from).collect();
        let Some(line) = lines.get_mut(line_index) else {
            return Ok(Some(note));
        };
        let trimmed = line.trim_start();
        let indent_len = line.len() - trimmed.len();
        let indent = &line[..indent_len];
        if let Some(rest) = trimmed.strip_prefix("- [ ] ") {
            *line = format!("{indent}- [x] {rest}");
        } else if let Some(rest) = trimmed.strip_prefix("- [x] ").or_else(|| trimmed.strip_prefix("- [X] ")) {
            *line = format!("{indent}- [ ] {rest}");
        } else if let Some(rest) = trimmed.strip_prefix("[ ] ") {
            *line = format!("{indent}[x] {rest}");
        } else if let Some(rest) = trimmed.strip_prefix("[x] ").or_else(|| trimmed.strip_prefix("[X] ")) {
            *line = format!("{indent}[ ] {rest}");
        }
        note.body = lines.join("\n");
        note.updated_at_ms = now_ms();
        note.origin_device = "pc".into();
        self.upsert_note(note).map(Some)
    }

    fn map_note(row: &rusqlite::Row<'_>) -> rusqlite::Result<UserNote> {
        Ok(UserNote {
            id: row.get(0)?,
            title: row.get(1)?,
            body: row.get(2)?,
            is_pinned: row.get::<_, i32>(3)? != 0,
            tag: row.get(4)?,
            color: row.get(5)?,
            updated_at_ms: row.get(6)?,
            deleted_at_ms: row.get(7)?,
            origin_device: row.get(8)?,
        })
    }

    // ── Schedule Events ───────────────────────────────────────────────────────

    pub fn list_schedule(&self, limit: usize) -> Result<Vec<ScheduleEvent>, String> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT id, title, start_at_ms, end_at_ms, is_all_day, is_todo, is_done,
                        reminder_offset_min, repeat_rule, updated_at_ms, deleted_at_ms, origin_device
                 FROM schedule_events
                 WHERE deleted_at_ms IS NULL
                 ORDER BY is_done ASC, start_at_ms ASC
                 LIMIT ?1",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![limit as i64], Self::map_schedule)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn upsert_schedule(&self, mut ev: ScheduleEvent) -> Result<ScheduleEvent, String> {
        if ev.id.trim().is_empty() {
            ev.id = new_id("evt");
        }
        if ev.updated_at_ms == 0 {
            ev.updated_at_ms = now_ms();
        }
        if ev.origin_device.is_empty() {
            ev.origin_device = "pc".into();
        }
        self.conn
            .execute(
                "INSERT INTO schedule_events (
                    id, title, start_at_ms, end_at_ms, is_all_day, is_todo, is_done,
                    reminder_offset_min, repeat_rule, updated_at_ms, deleted_at_ms, origin_device
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
                 ON CONFLICT(id) DO UPDATE SET
                    title = excluded.title,
                    start_at_ms = excluded.start_at_ms,
                    end_at_ms = excluded.end_at_ms,
                    is_all_day = excluded.is_all_day,
                    is_todo = excluded.is_todo,
                    is_done = excluded.is_done,
                    reminder_offset_min = excluded.reminder_offset_min,
                    repeat_rule = excluded.repeat_rule,
                    updated_at_ms = excluded.updated_at_ms,
                    deleted_at_ms = excluded.deleted_at_ms,
                    origin_device = excluded.origin_device",
                params![
                    ev.id,
                    ev.title,
                    ev.start_at_ms,
                    ev.end_at_ms,
                    ev.is_all_day as i32,
                    ev.is_todo as i32,
                    ev.is_done as i32,
                    ev.reminder_offset_min,
                    ev.repeat_rule,
                    ev.updated_at_ms,
                    ev.deleted_at_ms,
                    ev.origin_device,
                ],
            )
            .map_err(|e| e.to_string())?;
        Ok(ev)
    }

    pub fn toggle_schedule_done(&self, id: &str) -> Result<bool, String> {
        let ts = now_ms();
        let changed = self
            .conn
            .execute(
                "UPDATE schedule_events SET is_done = 1 - is_done, updated_at_ms = ?2
                 WHERE id = ?1 AND deleted_at_ms IS NULL",
                params![id, ts],
            )
            .map_err(|e| e.to_string())?;
        Ok(changed > 0)
    }

    pub fn delete_schedule(&self, id: &str) -> Result<bool, String> {
        let ts = now_ms();
        let changed = self
            .conn
            .execute(
                "UPDATE schedule_events SET deleted_at_ms = ?2, updated_at_ms = ?2
                 WHERE id = ?1 AND deleted_at_ms IS NULL",
                params![id, ts],
            )
            .map_err(|e| e.to_string())?;
        Ok(changed > 0)
    }

    fn map_schedule(row: &rusqlite::Row<'_>) -> rusqlite::Result<ScheduleEvent> {
        Ok(ScheduleEvent {
            id: row.get(0)?,
            title: row.get(1)?,
            start_at_ms: row.get(2)?,
            end_at_ms: row.get(3)?,
            is_all_day: row.get::<_, i32>(4)? != 0,
            is_todo: row.get::<_, i32>(5)? != 0,
            is_done: row.get::<_, i32>(6)? != 0,
            reminder_offset_min: row.get(7)?,
            repeat_rule: row.get(8)?,
            updated_at_ms: row.get(9)?,
            deleted_at_ms: row.get(10)?,
            origin_device: row.get(11)?,
        })
    }

    // ── Clipboard History ─────────────────────────────────────────────────────

    pub fn upsert_clipboard(
        &self,
        full_text: &str,
        content_type: &str,
        source_device: &str,
        max_unpinned: usize,
    ) -> Result<ClipboardEntry, String> {
        let mut hasher = Sha256::new();
        hasher.update(full_text.as_bytes());
        let content_hash = format!("{:x}", hasher.finalize());
        let preview = make_preview(full_text);
        let ts = now_ms();
        let id = new_id("clip");

        self.conn
            .execute(
                "INSERT INTO clipboard_entries (id, content_hash, preview, full_text, content_type, is_pinned, source_device, created_at_ms)
                 VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6, ?7)
                 ON CONFLICT(content_hash) DO UPDATE SET
                    created_at_ms = excluded.created_at_ms,
                    source_device = excluded.source_device",
                params![id, content_hash, preview, full_text, content_type, source_device, ts],
            )
            .map_err(|e| e.to_string())?;

        // Prune oldest unpinned items past retention limit.
        self.conn
            .execute(
                "DELETE FROM clipboard_entries
                 WHERE is_pinned = 0 AND id NOT IN (
                    SELECT id FROM clipboard_entries WHERE is_pinned = 0 ORDER BY created_at_ms DESC, rowid DESC LIMIT ?1
                 )",
                params![max_unpinned as i64],
            )
            .map_err(|e| e.to_string())?;

        self.conn
            .query_row(
                "SELECT id, content_hash, preview, full_text, content_type, is_pinned, source_device, created_at_ms
                 FROM clipboard_entries WHERE content_hash = ?1",
                params![content_hash],
                Self::map_clipboard,
            )
            .map_err(|e| e.to_string())
    }

    pub fn list_clipboard(&self, query: &str, limit: usize) -> Result<Vec<ClipboardEntry>, String> {
        let q = query.trim().to_lowercase();
        let mut stmt = self
            .conn
            .prepare(
                "SELECT id, content_hash, preview, full_text, content_type, is_pinned, source_device, created_at_ms
                 FROM clipboard_entries
                 WHERE (?1 = '' OR lower(full_text) LIKE '%' || ?1 || '%')
                 ORDER BY is_pinned DESC, created_at_ms DESC
                 LIMIT ?2",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![q, limit as i64], Self::map_clipboard)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn get_clipboard(&self, id: &str) -> Result<Option<ClipboardEntry>, String> {
        self.conn
            .query_row(
                "SELECT id, content_hash, preview, full_text, content_type, is_pinned, source_device, created_at_ms
                 FROM clipboard_entries WHERE id = ?1",
                params![id],
                Self::map_clipboard,
            )
            .optional()
            .map_err(|e| e.to_string())
    }

    pub fn toggle_clipboard_pin(&self, id: &str) -> Result<bool, String> {
        let changed = self
            .conn
            .execute(
                "UPDATE clipboard_entries SET is_pinned = 1 - is_pinned WHERE id = ?1",
                params![id],
            )
            .map_err(|e| e.to_string())?;
        Ok(changed > 0)
    }

    pub fn delete_clipboard(&self, id: &str) -> Result<bool, String> {
        let changed = self
            .conn
            .execute("DELETE FROM clipboard_entries WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(changed > 0)
    }

    fn map_clipboard(row: &rusqlite::Row<'_>) -> rusqlite::Result<ClipboardEntry> {
        Ok(ClipboardEntry {
            id: row.get(0)?,
            content_hash: row.get(1)?,
            preview: row.get(2)?,
            full_text: row.get(3)?,
            content_type: row.get(4)?,
            is_pinned: row.get::<_, i32>(5)? != 0,
            source_device: row.get(6)?,
            created_at_ms: row.get(7)?,
        })
    }
}

pub fn make_preview(text: &str) -> String {
    let one_line = text.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut chars = one_line.chars();
    let head: String = chars.by_ref().take(120).collect();
    if chars.next().is_some() {
        format!("{head}…")
    } else {
        head
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn notes_crud_fts_search_and_checklist_toggle() {
        let mut db = DailyDb::open_in_memory().unwrap();
        let saved = db
            .upsert_note(UserNote {
                id: String::new(),
                title: "Sprint ShiftUP".into(),
                body: "- [ ] Cek PR backend\n- [x] Beli kopi".into(),
                is_pinned: true,
                tag: "work".into(),
                color: "#3B82F6".into(),
                updated_at_ms: 1000,
                deleted_at_ms: None,
                origin_device: "pc".into(),
            })
            .unwrap();
        assert!(saved.id.starts_with("note_"));

        let hits = db.search_notes("ShiftUP", 10).unwrap();
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].title, "Sprint ShiftUP");

        let toggled = db.toggle_note_checklist(&saved.id, 0).unwrap().unwrap();
        assert!(toggled.body.starts_with("- [x] Cek PR backend"));

        assert!(db.delete_note(&saved.id).unwrap());
        assert!(db.search_notes("ShiftUP", 10).unwrap().is_empty());
    }

    #[test]
    fn schedule_crud_and_done_toggle() {
        let db = DailyDb::open_in_memory().unwrap();
        let ev = db
            .upsert_schedule(ScheduleEvent {
                id: String::new(),
                title: "Sync Proyek".into(),
                start_at_ms: 2_000_000,
                end_at_ms: None,
                is_all_day: false,
                is_todo: true,
                is_done: false,
                reminder_offset_min: 10,
                repeat_rule: String::new(),
                updated_at_ms: 1000,
                deleted_at_ms: None,
                origin_device: "pc".into(),
            })
            .unwrap();
        assert_eq!(db.list_schedule(10).unwrap().len(), 1);
        assert!(db.toggle_schedule_done(&ev.id).unwrap());
        assert!(db.list_schedule(10).unwrap()[0].is_done);
        assert!(db.delete_schedule(&ev.id).unwrap());
        assert!(db.list_schedule(10).unwrap().is_empty());
    }

    #[test]
    fn clipboard_dedup_and_pinned_retention() {
        let db = DailyDb::open_in_memory().unwrap();
        let c1 = db.upsert_clipboard("https://example.com", "link", "pc", 2).unwrap();
        assert!(db.toggle_clipboard_pin(&c1.id).unwrap());

        db.upsert_clipboard("second", "text", "pc", 2).unwrap();
        db.upsert_clipboard("third", "text", "pc", 2).unwrap();
        db.upsert_clipboard("fourth", "text", "pc", 2).unwrap();
        // Dedup same text doesn't add a new row
        db.upsert_clipboard("fourth", "text", "pc", 2).unwrap();

        let items = db.list_clipboard("", 10).unwrap();
        // 1 pinned + max 2 unpinned = 3
        assert_eq!(items.len(), 3);
        assert_eq!(items[0].full_text, "https://example.com");
        assert!(items[0].is_pinned);
    }
}
