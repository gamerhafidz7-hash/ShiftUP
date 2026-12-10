// Gemini Cloud Bridge: Interactions API (4-hydrogen/4-neon/3.5-transcribe) and Live API (3.8-live).
// API key is read exclusively from OS credential store (secrets.rs) and never exposed to webviews.

pub mod interactions;
pub mod live;
pub mod transcribe;

pub const KEY: &str = "google-api-key";
pub const MODEL_FAST: &str = "gemini-4-hydrogen";
pub const MODEL_DEEP: &str = "gemini-4-neon";
pub const MODEL_TRANSCRIBE: &str = "gemini-3.5-transcribe";
pub const MODEL_LIVE: &str = "gemini-3.8-live";
pub const MODEL_TTS: &str = "gemini-3.8-flash-lite-tts";

pub fn api_key() -> Option<String> {
    crate::secrets::get(KEY)
}

pub fn has_key() -> bool {
    crate::secrets::present(KEY)
}

/// Standard RFC 4648 base64 encoder.
pub fn base64_encode(bytes: &[u8]) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = chunk.get(1).copied().unwrap_or(0) as u32;
        let b2 = chunk.get(2).copied().unwrap_or(0) as u32;
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(T[((n >> 18) & 63) as usize] as char);
        out.push(T[((n >> 12) & 63) as usize] as char);
        out.push(if chunk.len() > 1 { T[((n >> 6) & 63) as usize] as char } else { '=' });
        out.push(if chunk.len() > 2 { T[(n & 63) as usize] as char } else { '=' });
    }
    out
}

/// Encodes 16 kHz mono f32 samples into an in-memory 16-bit PCM WAV buffer.
pub fn encode_wav_16k(samples: &[f32]) -> Vec<u8> {
    let data_len = (samples.len() * 2) as u32;
    let mut buf = Vec::with_capacity(44 + data_len as usize);
    buf.extend_from_slice(b"RIFF");
    buf.extend_from_slice(&(36 + data_len).to_le_bytes());
    buf.extend_from_slice(b"WAVE");
    buf.extend_from_slice(b"fmt ");
    buf.extend_from_slice(&16u32.to_le_bytes());
    buf.extend_from_slice(&1u16.to_le_bytes()); // PCM
    buf.extend_from_slice(&1u16.to_le_bytes()); // mono
    buf.extend_from_slice(&16_000u32.to_le_bytes());
    buf.extend_from_slice(&(16_000u32 * 2).to_le_bytes());
    buf.extend_from_slice(&2u16.to_le_bytes());
    buf.extend_from_slice(&16u16.to_le_bytes());
    buf.extend_from_slice(b"data");
    buf.extend_from_slice(&data_len.to_le_bytes());
    for &s in samples {
        let clamped = (s.clamp(-1.0, 1.0) * 32767.0).round() as i16;
        buf.extend_from_slice(&clamped.to_le_bytes());
    }
    buf
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn base64_and_wav_16k_match_spec() {
        assert_eq!(base64_encode(b"coucou"), "Y291Y291");
        let wav = encode_wav_16k(&[0.0, 0.5, -0.5]);
        assert_eq!(&wav[0..4], b"RIFF");
        assert_eq!(&wav[8..12], b"WAVE");
        assert_eq!(u32::from_le_bytes([wav[24], wav[25], wav[26], wav[27]]), 16_000);
        assert_eq!(wav.len(), 44 + 6);
    }
}
