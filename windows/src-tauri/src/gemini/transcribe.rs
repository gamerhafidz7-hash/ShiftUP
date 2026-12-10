// Gemini Speech-to-Text (`gemini-3.5-transcribe`) for Flow Dictation and Notetaker.

use std::time::Duration;

const SYSTEM_STT: &str = "You are a high-accuracy speech-to-text transcriber. \
Transcribe the spoken audio verbatim in its original language, naturally handling Indonesian and English code-switching. \
Return only the transcribed text with no commentary or labels.";

pub async fn transcribe_samples(samples: &[f32]) -> Result<String, String> {
    if samples.is_empty() {
        return Ok(String::new());
    }
    let wav = super::encode_wav_16k(samples);
    let b64 = super::base64_encode(&wav);
    super::interactions::complete_multimodal(
        super::MODEL_TRANSCRIBE,
        SYSTEM_STT,
        "Transcribe this audio.",
        "audio/wav",
        &b64,
        Duration::from_secs(30),
    )
    .await
}

/// Blocking wrapper for dedicated audio worker threads (`speech::transcribe`).
pub fn transcribe_samples_blocking(samples: &[f32]) -> Option<String> {
    let rt = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .ok()?;
    match rt.block_on(transcribe_samples(samples)) {
        Ok(text) => Some(text),
        Err(err) => {
            crate::log::line(format!("gemini transcribe failed: {err}"));
            None
        }
    }
}
