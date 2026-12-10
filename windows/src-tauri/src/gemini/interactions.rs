// Gemini Interactions API (`v1/interactions`) client for text & multimodal calls.

use std::time::Duration;

use serde_json::{json, Value};

use crate::net;

const ENDPOINT: &str = "https://generativelanguage.googleapis.com/v1/interactions";

pub fn extract_output_text(resp: &Value) -> Result<String, String> {
    if let Some(msg) = resp.pointer("/error/message").and_then(Value::as_str) {
        return Err(format!("Gemini API: {msg}"));
    }
    if let Some(text) = resp.get("output_text").and_then(Value::as_str) {
        let t = text.trim();
        if !t.is_empty() {
            return Ok(t.to_string());
        }
    }
    if let Some(outputs) = resp.get("outputs").and_then(Value::as_array) {
        let mut parts = Vec::new();
        for item in outputs {
            if item.get("type").and_then(Value::as_str) == Some("text") {
                if let Some(t) = item.get("text").and_then(Value::as_str) {
                    parts.push(t.trim());
                }
            }
        }
        let joined = parts.into_iter().filter(|s| !s.is_empty()).collect::<Vec<_>>().join("\n");
        if !joined.is_empty() {
            return Ok(joined);
        }
    }
    Err("Gemini API returned no text output".into())
}

pub async fn complete(
    model: &str,
    system: &str,
    user: &str,
    thinking_level: Option<&str>,
    timeout: Duration,
) -> Result<String, String> {
    let key = super::api_key().ok_or_else(|| "Google AI API key missing".to_string())?;
    let mut body = json!({
        "model": model,
        "input": user,
        "system_instruction": system,
        "store": false,
    });
    if let Some(level) = thinking_level {
        body["generation_config"] = json!({ "thinking_level": level });
    }
    post_interaction(&key, &body, timeout).await
}

pub async fn complete_multimodal(
    model: &str,
    system: &str,
    prompt: &str,
    mime_type: &str,
    data_b64: &str,
    timeout: Duration,
) -> Result<String, String> {
    let key = super::api_key().ok_or_else(|| "Google AI API key missing".to_string())?;
    let media_kind = if mime_type.starts_with("audio/") {
        "audio"
    } else if mime_type.starts_with("image/") {
        "image"
    } else {
        "document"
    };
    let body = json!({
        "model": model,
        "system_instruction": system,
        "store": false,
        "input": [
            { "type": "text", "text": prompt },
            { "type": media_kind, "mime_type": mime_type, "data": data_b64 }
        ]
    });
    post_interaction(&key, &body, timeout).await
}

async fn post_interaction(key: &str, body: &Value, timeout: Duration) -> Result<String, String> {
    let url = reqwest::Url::parse(ENDPOINT).map_err(|e| e.to_string())?;
    let resp = net::client(&url, timeout)?
        .post(url)
        .header("x-goog-api-key", key)
        .json(body)
        .send()
        .await
        .map_err(|e| format!("Gemini network error: {e}"))?;
    let status = resp.status();
    if !status.is_success() {
        let err_body = net::read_capped(resp, net::MAX_ERROR_BODY).await.unwrap_or_default();
        return Err(format!("Gemini HTTP {}: {}", status.as_u16(), net::error_detail(&err_body)));
    }
    let bytes = net::read_capped(resp, net::MAX_BODY).await?;
    let json: Value = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
    extract_output_text(&json)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_text_from_outputs_and_output_text() {
        let v1 = json!({ "output_text": "  Halo dunia  " });
        assert_eq!(extract_output_text(&v1).unwrap(), "Halo dunia");

        let v2 = json!({
            "outputs": [
                { "type": "thought", "summary": "..." },
                { "type": "text", "text": "Baris 1" },
                { "type": "text", "text": "Baris 2" }
            ]
        });
        assert_eq!(extract_output_text(&v2).unwrap(), "Baris 1\nBaris 2");

        let err = json!({ "error": { "message": "quota exceeded" } });
        assert!(extract_output_text(&err).unwrap_err().contains("quota exceeded"));
    }
}
