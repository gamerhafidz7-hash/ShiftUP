// YouTube Music controller via Windows Global System Media Transport Controls (SMTC).
// Automatically detects YouTube Music PWA, desktop clients, and browser tabs playing non-Spotify media.

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct YtMusicState {
    pub running: bool,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub playing: bool,
    pub position: f64,
    pub position_at: f64,
    pub duration: f64,
    pub source_app: String,
}

pub fn is_ytmusic_app_id(app_id: &str) -> bool {
    let lower = app_id.to_ascii_lowercase();
    if lower.contains("spotify") {
        return false;
    }
    lower.contains("youtube")
        || lower.contains("ytmusic")
        || lower.contains("pear")
        || lower.contains("chrome")
        || lower.contains("msedge")
        || lower.contains("brave")
        || lower.contains("firefox")
        || lower.contains("opera")
}

#[cfg(windows)]
mod win {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSession,
        GlobalSystemMediaTransportControlsSessionManager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus,
    };
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

    fn now_ms() -> f64 {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as f64)
            .unwrap_or(0.0)
    }

    fn find_session(
        mgr: &GlobalSystemMediaTransportControlsSessionManager,
    ) -> Option<(GlobalSystemMediaTransportControlsSession, String)> {
        let sessions = mgr.GetSessions().ok()?;
        let mut fallback = None;
        for i in 0..sessions.Size().unwrap_or(0) {
            let Ok(s) = sessions.GetAt(i) else { continue };
            let app_id = s
                .SourceAppUserModelId()
                .map(|h| h.to_string_lossy())
                .unwrap_or_default();
            if !is_ytmusic_app_id(&app_id) {
                continue;
            }
            let lower = app_id.to_ascii_lowercase();
            if lower.contains("youtube") || lower.contains("ytmusic") || lower.contains("pear") {
                return Some((s, app_id));
            }
            if fallback.is_none() {
                fallback = Some((s, app_id));
            }
        }
        fallback
    }

    pub fn read_state() -> YtMusicState {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        let Ok(mgr) = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .and_then(|op| op.get())
        else {
            return YtMusicState::default();
        };
        let Some((session, source_app)) = find_session(&mgr) else {
            return YtMusicState::default();
        };
        let playing = session
            .GetPlaybackInfo()
            .and_then(|p| p.PlaybackStatus())
            .map(|st| st == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
            .unwrap_or(false);

        let (title, artist, album) = session
            .TryGetMediaPropertiesAsync()
            .and_then(|op| op.get())
            .map(|props| {
                (
                    props.Title().map(|s| s.to_string_lossy()).unwrap_or_default(),
                    props.Artist().map(|s| s.to_string_lossy()).unwrap_or_default(),
                    props.AlbumTitle().map(|s| s.to_string_lossy()).unwrap_or_default(),
                )
            })
            .unwrap_or_default();

        let (position, duration) = session
            .GetTimelineProperties()
            .map(|tl| {
                let start = tl.StartTime().map(|t| t.Duration).unwrap_or(0);
                let pos = tl.Position().map(|t| t.Duration).unwrap_or(0);
                let end = tl.EndTime().map(|t| t.Duration).unwrap_or(0);
                let pos_s = ((pos - start).max(0) as f64) / 10_000_000.0;
                let dur_s = ((end - start).max(0) as f64) / 10_000_000.0;
                (pos_s, dur_s)
            })
            .unwrap_or((0.0, 0.0));

        YtMusicState {
            running: !title.is_empty() || playing,
            title,
            artist,
            album,
            playing,
            position,
            position_at: now_ms(),
            duration,
            source_app,
        }
    }

    pub fn control(action: &str, value: Option<f64>) -> bool {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        let Ok(mgr) = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .and_then(|op| op.get())
        else {
            return false;
        };
        let Some((session, _)) = find_session(&mgr) else {
            return false;
        };
        macro_rules! asked {
            ($op:expr) => {
                $op.and_then(|op| op.get()).unwrap_or(false)
            };
        }
        match action {
            "playPause" => asked!(session.TryTogglePlayPauseAsync()),
            "next" => asked!(session.TrySkipNextAsync()),
            "previous" => asked!(session.TrySkipPreviousAsync()),
            "seek" => {
                let target_s = value.unwrap_or(0.0).max(0.0);
                let start = session
                    .GetTimelineProperties()
                    .and_then(|t| t.StartTime())
                    .map(|t| t.Duration)
                    .unwrap_or(0);
                asked!(session.TryChangePlaybackPositionAsync(start + (target_s * 10_000_000.0) as i64))
            }
            _ => false,
        }
    }
}

#[cfg(not(windows))]
mod win {
    use super::*;
    pub fn read_state() -> YtMusicState {
        YtMusicState::default()
    }
    pub fn control(_action: &str, _value: Option<f64>) -> bool {
        false
    }
}

pub fn refresh(app: &AppHandle) -> YtMusicState {
    let st = win::read_state();
    let _ = app.emit_to(crate::island::WINDOW_LABEL, "daily-ytmusic", &st);
    st
}

pub fn control(app: &AppHandle, action: &str, value: Option<f64>) -> bool {
    let ok = win::control(action, value);
    if ok {
        let _ = refresh(app);
    }
    ok
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_ytmusic_and_excludes_spotify() {
        assert!(is_ytmusic_app_id("music.youtube.com"));
        assert!(is_ytmusic_app_id("Chrome.App.ytmusic"));
        assert!(is_ytmusic_app_id("msedge.exe"));
        assert!(!is_ytmusic_app_id("Spotify.exe"));
    }
}
