// Daily productivity & system engines for Coucou Personal Edition.

pub mod clipboard;
pub mod db;
pub mod pc_monitor;
pub mod prayer;
pub mod utilities;
pub mod weather;
pub mod ytmusic;

use std::sync::{Arc, Mutex};

use serde::Serialize;
use tauri::{AppHandle, Manager, State};

use db::{ClipboardEntry, DailyDb, ScheduleEvent, UserNote};
use pc_monitor::PcStats;
use prayer::{PrayerConfig, PrayerSchedule};
use weather::WeatherInfo;
use ytmusic::YtMusicState;

use crate::island::PollGate;

const PRAYER_CONFIG_KEY: &str = "prayer_config_v1";

pub struct DailyManager {
    pub db: Mutex<DailyDb>,
    pub pc_stats: Mutex<PcStats>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DailySnapshot {
    pub prayer: PrayerSchedule,
    pub prayer_config: PrayerConfig,
    pub weather: Option<WeatherInfo>,
    pub pc_stats: PcStats,
    pub ytmusic: YtMusicState,
    pub pinned_notes: Vec<UserNote>,
    pub upcoming_schedule: Vec<ScheduleEvent>,
}

pub fn setup(app: &AppHandle, gate: Arc<PollGate>) {
    let db = match DailyDb::open_default() {
        Ok(db) => db,
        Err(err) => {
            crate::log::line(format!("daily db fallback in-memory: {err}"));
            DailyDb::open_in_memory().expect("in-memory sqlite")
        }
    };
    app.manage(DailyManager {
        db: Mutex::new(db),
        pc_stats: Mutex::new(PcStats::default()),
    });
    pc_monitor::spawn_poller(app.clone(), gate);
    clipboard::spawn_watcher(app.clone());
}

fn load_prayer_config(db: &DailyDb) -> PrayerConfig {
    db.kv_get(PRAYER_CONFIG_KEY)
        .and_then(|(raw, _)| serde_json::from_str(&raw).ok())
        .unwrap_or_default()
}

#[tauri::command]
pub async fn daily_snapshot(app: AppHandle, daily: State<'_, DailyManager>) -> Result<DailySnapshot, String> {
    let (prayer_config, cached_weather, pc_stats, notes, schedule) = {
        let db = daily.db.lock().unwrap();
        let cfg = load_prayer_config(&db);
        let w = weather::cached(&db);
        let pc = daily.pc_stats.lock().unwrap().clone();
        let notes = db.list_notes(12).unwrap_or_default();
        let sched = db.list_schedule(12).unwrap_or_default();
        (cfg, w, pc, notes, sched)
    };
    let weather = match weather::fetch_or_cached(
        prayer_config.latitude,
        prayer_config.longitude,
        &prayer_config.city_label,
        false,
        cached_weather.clone(),
    )
    .await
    {
        Ok(w) => {
            let db = daily.db.lock().unwrap();
            let _ = weather::save_cache(&db, &w);
            Some(w)
        }
        Err(_) => cached_weather,
    };
    let ytmusic = ytmusic::refresh(&app);
    let prayer = prayer::compute_now(&prayer_config);
    Ok(DailySnapshot {
        prayer,
        prayer_config,
        weather,
        pc_stats,
        ytmusic,
        pinned_notes: notes.into_iter().filter(|n| n.is_pinned).take(4).collect(),
        upcoming_schedule: schedule.into_iter().filter(|s| !s.is_done).take(5).collect(),
    })
}

#[tauri::command]
pub fn daily_prayer_times(daily: State<'_, DailyManager>) -> PrayerSchedule {
    let db = daily.db.lock().unwrap();
    let cfg = load_prayer_config(&db);
    prayer::compute_now(&cfg)
}

#[tauri::command]
pub fn daily_prayer_config_set(daily: State<'_, DailyManager>, config: PrayerConfig) -> Result<PrayerSchedule, String> {
    let db = daily.db.lock().unwrap();
    let raw = serde_json::to_string(&config).map_err(|e| e.to_string())?;
    db.kv_set(PRAYER_CONFIG_KEY, &raw, db::now_ms())?;
    Ok(prayer::compute_now(&config))
}

#[tauri::command]
pub async fn daily_weather_refresh(daily: State<'_, DailyManager>) -> Result<WeatherInfo, String> {
    let (cfg, cached) = {
        let db = daily.db.lock().unwrap();
        (load_prayer_config(&db), weather::cached(&db))
    };
    let fresh = weather::fetch_or_cached(cfg.latitude, cfg.longitude, &cfg.city_label, true, cached).await?;
    let db = daily.db.lock().unwrap();
    let _ = weather::save_cache(&db, &fresh);
    Ok(fresh)
}

#[tauri::command]
pub fn daily_notes_list(daily: State<'_, DailyManager>) -> Result<Vec<UserNote>, String> {
    daily.db.lock().unwrap().list_notes(100)
}

#[tauri::command]
pub fn daily_notes_search(daily: State<'_, DailyManager>, query: String) -> Result<Vec<UserNote>, String> {
    daily.db.lock().unwrap().search_notes(&query, 50)
}

#[tauri::command]
pub fn daily_notes_upsert(daily: State<'_, DailyManager>, note: UserNote) -> Result<UserNote, String> {
    daily.db.lock().unwrap().upsert_note(note)
}

#[tauri::command]
pub fn daily_notes_delete(daily: State<'_, DailyManager>, id: String) -> Result<bool, String> {
    daily.db.lock().unwrap().delete_note(&id)
}

#[tauri::command]
pub fn daily_notes_toggle_check(
    daily: State<'_, DailyManager>,
    id: String,
    line_index: usize,
) -> Result<Option<UserNote>, String> {
    daily.db.lock().unwrap().toggle_note_checklist(&id, line_index)
}

#[tauri::command]
pub fn daily_schedule_list(daily: State<'_, DailyManager>) -> Result<Vec<ScheduleEvent>, String> {
    daily.db.lock().unwrap().list_schedule(100)
}

#[tauri::command]
pub fn daily_schedule_upsert(daily: State<'_, DailyManager>, event: ScheduleEvent) -> Result<ScheduleEvent, String> {
    daily.db.lock().unwrap().upsert_schedule(event)
}

#[tauri::command]
pub fn daily_schedule_delete(daily: State<'_, DailyManager>, id: String) -> Result<bool, String> {
    daily.db.lock().unwrap().delete_schedule(&id)
}

#[tauri::command]
pub fn daily_schedule_toggle_done(daily: State<'_, DailyManager>, id: String) -> Result<bool, String> {
    daily.db.lock().unwrap().toggle_schedule_done(&id)
}

#[tauri::command]
pub fn daily_clipboard_list(daily: State<'_, DailyManager>, query: Option<String>) -> Result<Vec<ClipboardEntry>, String> {
    daily.db.lock().unwrap().list_clipboard(query.as_deref().unwrap_or(""), 100)
}

#[tauri::command]
pub fn daily_clipboard_copy(daily: State<'_, DailyManager>, id: String) -> Result<bool, String> {
    let entry = daily.db.lock().unwrap().get_clipboard(&id)?;
    let Some(entry) = entry else {
        return Ok(false);
    };
    let mut cb = arboard::Clipboard::new().map_err(|e| e.to_string())?;
    cb.set_text(entry.full_text).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub fn daily_clipboard_pin(daily: State<'_, DailyManager>, id: String) -> Result<bool, String> {
    daily.db.lock().unwrap().toggle_clipboard_pin(&id)
}

#[tauri::command]
pub fn daily_clipboard_delete(daily: State<'_, DailyManager>, id: String) -> Result<bool, String> {
    daily.db.lock().unwrap().delete_clipboard(&id)
}

#[tauri::command]
pub fn daily_ytmusic_state(app: AppHandle) -> YtMusicState {
    ytmusic::refresh(&app)
}

#[tauri::command]
pub fn daily_ytmusic_control(app: AppHandle, action: String, value: Option<f64>) -> bool {
    ytmusic::control(&app, &action, value)
}

#[tauri::command]
pub fn daily_eval_math(expr: String) -> Result<f64, String> {
    utilities::eval_math(&expr)
}

#[tauri::command]
pub fn daily_master_volume_get() -> Option<i32> {
    utilities::get_master_volume()
}

#[tauri::command]
pub fn daily_master_volume_set(percent: i32) -> bool {
    utilities::set_master_volume(percent)
}

#[tauri::command]
pub fn daily_brightness_get() -> i32 {
    utilities::get_screen_brightness()
}

#[tauri::command]
pub fn daily_brightness_set(percent: i32) -> bool {
    utilities::set_screen_brightness(percent)
}
