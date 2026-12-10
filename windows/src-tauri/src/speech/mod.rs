// Speech to text via Gemini API (`gemini-3.5-transcribe`), replacing the 670 MB local Parakeet model.
// Keeps the exact public surface expected by `flow/`, `notes/`, and `voice/`.

pub mod audio;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::notes::builder::{TimedWord, Turn};

/// Every audio pipeline works on 16 kHz mono.
pub const SAMPLE_RATE: u32 = 16_000;

/// What the Settings page shows about the speech engine.
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase", tag = "state")]
pub enum ModelState {
    Missing,
    Downloading { fraction: f64 },
    Ready,
    Failed { error: String },
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelsStatus {
    pub parakeet: ModelState,
    pub download_mb: u64,
}

pub fn status() -> ModelsStatus {
    let parakeet = if is_ready() {
        ModelState::Ready
    } else {
        ModelState::Missing
    };
    ModelsStatus {
        parakeet,
        download_mb: 0,
    }
}

pub fn is_ready() -> bool {
    crate::gemini::has_key()
}

pub fn download(app: AppHandle) {
    let _ = app.emit("speech-models", status());
    crate::voice::sync(&app);
}

pub fn remove(app: &AppHandle) {
    let _ = app.emit("speech-models", status());
    crate::voice::sync(app);
}

pub fn preload() {}

pub fn unload() {}

#[derive(Debug, Clone, Default)]
pub struct Transcript {
    pub text: String,
    pub words: Vec<TimedWord>,
}

const LEAD_SILENCE: usize = SAMPLE_RATE as usize / 2;
const TAIL_SILENCE: usize = SAMPLE_RATE as usize * 3 / 10;

pub fn padded(chunk: &[f32]) -> Vec<f32> {
    let mut out = Vec::with_capacity(LEAD_SILENCE + chunk.len() + TAIL_SILENCE);
    out.resize(LEAD_SILENCE, 0.0);
    out.extend_from_slice(chunk);
    out.resize(out.len() + TAIL_SILENCE, 0.0);
    out
}

/// Transcribes 16 kHz mono audio through `gemini-3.5-transcribe`.
pub fn transcribe(samples: &[f32]) -> Option<Transcript> {
    if !is_ready() || samples.len() < (SAMPLE_RATE as usize) / 4 {
        return None;
    }
    let text = crate::gemini::transcribe::transcribe_samples_blocking(samples)?;
    let trimmed = text.trim().to_string();
    if trimmed.is_empty() {
        return Some(Transcript::default());
    }
    let total_secs = samples.len() as f64 / SAMPLE_RATE as f64;
    let raw_words: Vec<&str> = trimmed.split_whitespace().collect();
    let step = if raw_words.is_empty() {
        0.0
    } else {
        total_secs / raw_words.len() as f64
    };
    let words = raw_words
        .into_iter()
        .enumerate()
        .map(|(i, w)| {
            let start = i as f64 * step;
            let end = ((i + 1) as f64 * step).max(start + 0.05);
            TimedWord {
                text: w.to_string(),
                start,
                end,
            }
        })
        .collect();
    Some(Transcript {
        text: trimmed,
        words,
    })
}

pub fn words_from_tokens(tokens: &[String], timestamps: &[f32], offset: f64, length: f64) -> Vec<TimedWord> {
    let mut out: Vec<TimedWord> = Vec::new();
    for (i, token) in tokens.iter().enumerate() {
        let at = offset + timestamps.get(i).copied().unwrap_or(0.0) as f64;
        let starts_word = token.starts_with(' ') || token.starts_with('▁') || out.is_empty();
        let piece = token.trim_start_matches([' ', '▁']);
        if starts_word {
            if let Some(last) = out.last_mut() {
                last.end = last.end.max(at);
            }
            if piece.is_empty() {
                continue;
            }
            out.push(TimedWord {
                text: piece.to_string(),
                start: at,
                end: at + 0.08,
            });
        } else if let Some(last) = out.last_mut() {
            last.text.push_str(piece);
            last.end = at + 0.08;
        }
    }
    if let Some(last) = out.last_mut() {
        last.end = (last.end + 0.25).min(offset + length).max(last.start);
    }
    out.retain(|w| !w.text.is_empty());
    out
}

pub fn diarize(_samples: &[f32]) -> Vec<Turn> {
    Vec::new()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn toks(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn tokens_make_words_with_their_times() {
        let words = words_from_tokens(
            &toks(&[" Ne", " vous", " dem", "ande", "z", " pas", "."]),
            &[0.0, 0.16, 0.32, 0.4, 0.56, 0.72, 0.8],
            10.0,
            2.0,
        );
        let texts: Vec<&str> = words.iter().map(|w| w.text.as_str()).collect();
        assert_eq!(texts, ["Ne", "vous", "demandez", "pas."]);
        assert!((words[2].start - 10.32).abs() < 1e-6);
        assert!(words[2].end >= 10.72 - 1e-9);
        assert!(words[3].end <= 12.0);
    }

    #[test]
    fn the_model_hears_silence_around_the_words() {
        let chunk = vec![0.5f32; 1000];
        let audio = padded(&chunk);
        assert_eq!(audio.len(), LEAD_SILENCE + 1000 + TAIL_SILENCE);
        assert!(audio[..LEAD_SILENCE].iter().all(|&s| s == 0.0));
        assert_eq!(&audio[LEAD_SILENCE..LEAD_SILENCE + 1000], &chunk[..]);
        assert!(audio[LEAD_SILENCE + 1000..].iter().all(|&s| s == 0.0));
    }
}
