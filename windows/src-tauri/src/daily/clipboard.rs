// Lightweight Windows clipboard history watcher with sensitive-app filtering
// and SHA-256 deduplication in SQLite.

use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager};

const SENSITIVE_PROCESSES: &[&str] = &[
    "1password.exe",
    "bitwarden.exe",
    "keepass.exe",
    "keepassxc.exe",
    "enpass.exe",
    "roboform.exe",
    "dashlane.exe",
];

pub fn classify_content(text: &str) -> &'static str {
    let trimmed = text.trim();
    if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        return "link";
    }
    if trimmed.contains('\n')
        && (trimmed.contains('{') || trimmed.contains("fn ") || trimmed.contains("const ") || trimmed.contains("import "))
    {
        return "code";
    }
    "text"
}

pub fn is_sensitive_process(exe_name: &str) -> bool {
    let lower = exe_name.trim().to_ascii_lowercase();
    SENSITIVE_PROCESSES.iter().any(|p| *p == lower)
}

#[cfg(windows)]
fn clipboard_seq() -> u32 {
    use windows::Win32::System::DataExchange::GetClipboardSequenceNumber;
    unsafe { GetClipboardSequenceNumber() }
}

#[cfg(windows)]
fn foreground_exe_name() -> Option<String> {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.0.is_null() {
            return None;
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 {
            return None;
        }
        let proc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut buf = [0u16; 512];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(proc, PROCESS_NAME_WIN32, windows::core::PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
        let _ = CloseHandle(proc);
        if !ok {
            return None;
        }
        let path = String::from_utf16_lossy(&buf[..len as usize]);
        path.rsplit(['\\', '/']).next().map(|s| s.to_string())
    }
}

#[cfg(not(windows))]
fn clipboard_seq() -> u32 {
    0
}

#[cfg(not(windows))]
fn foreground_exe_name() -> Option<String> {
    None
}

pub fn spawn_watcher(app: AppHandle) {
    if !cfg!(windows) {
        return;
    }
    std::thread::Builder::new()
        .name("coucou-clipboard".into())
        .spawn(move || {
            let mut last_seq = clipboard_seq();
            loop {
                std::thread::sleep(Duration::from_millis(650));
                let seq = clipboard_seq();
                if seq == last_seq {
                    continue;
                }
                last_seq = seq;

                if foreground_exe_name().is_some_and(|n| is_sensitive_process(&n)) {
                    continue;
                }

                let Ok(mut cb) = arboard::Clipboard::new() else {
                    continue;
                };
                let Ok(text) = cb.get_text() else {
                    continue;
                };
                let trimmed = text.trim();
                if trimmed.is_empty() || trimmed.len() > 250_000 {
                    continue;
                }
                let kind = classify_content(&text);
                if let Some(daily) = app.try_state::<super::DailyManager>() {
                    if let Ok(db) = daily.db.lock() {
                        if let Ok(entry) = db.upsert_clipboard(&text, kind, "pc", 100) {
                            let _ = app.emit_to(crate::island::WINDOW_LABEL, "daily-clipboard-updated", &entry);
                        }
                    }
                }
            }
        })
        .ok();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_links_code_and_plain_text() {
        assert_eq!(classify_content("https://github.com/ShiftUP"), "link");
        assert_eq!(classify_content("fn main() {\n    println!(\"hi\");\n}"), "code");
        assert_eq!(classify_content("Catatan rapat siang"), "text");
    }

    #[test]
    fn detects_password_manager_processes() {
        assert!(is_sensitive_process("1Password.exe"));
        assert!(is_sensitive_process("bitwarden.exe"));
        assert!(!is_sensitive_process("Code.exe"));
    }
}
