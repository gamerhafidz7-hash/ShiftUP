// Gemini Live API (`gemini-3.8-live`) protocol builders and event parsers for « OK Coucou ».

use serde_json::{json, Value};

pub const LIVE_WS_ENDPOINT: &str =
    "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent";

#[derive(Debug, Clone, PartialEq)]
pub enum LiveEvent {
    Audio24kB64(String),
    InputTranscript(String),
    OutputTranscript(String),
    Interrupted,
    ToolCall { id: String, name: String, args: Value },
    TurnComplete,
}

pub fn build_setup_message(system_instruction: &str) -> Value {
    let decl = |name: &str, desc: &str, props: Value| {
        json!({
            "name": name,
            "description": desc,
            "behavior": "NON_BLOCKING",
            "parameters": { "type": "object", "properties": props }
        })
    };
    json!({
        "setup": {
            "model": format!("models/{}", super::MODEL_LIVE),
            "generationConfig": {
                "responseModalities": ["AUDIO"]
            },
            "systemInstruction": {
                "parts": [{ "text": system_instruction }]
            },
            "tools": [{
                "functionDeclarations": [
                    decl("get_schedule", "Get upcoming schedule events and to-dos.", json!({})),
                    decl("get_prayer_times", "Get today's prayer times and next countdown.", json!({})),
                    decl("get_weather", "Get current local weather.", json!({})),
                    decl("get_pc_usage", "Get current PC CPU, RAM, and disk usage.", json!({})),
                    decl("control_ytmusic", "Control YouTube Music playback.", json!({
                        "action": { "type": "string", "enum": ["playPause", "next", "previous"] }
                    })),
                    decl("read_notes", "Search or list user notes.", json!({
                        "query": { "type": "string" }
                    })),
                    decl("create_note", "Create a quick pinned note.", json!({
                        "title": { "type": "string" },
                        "body": { "type": "string" }
                    }))
                ]
            }]
        }
    })
}

pub fn build_audio_input(pcm16k_le: &[u8]) -> Value {
    json!({
        "realtimeInput": {
            "audio": {
                "mimeType": "audio/pcm;rate=16000",
                "data": super::base64_encode(pcm16k_le)
            }
        }
    })
}

pub fn parse_server_message(v: &Value) -> Vec<LiveEvent> {
    let mut out = Vec::new();
    if let Some(sc) = v.get("serverContent") {
        if sc.get("interrupted").and_then(Value::as_bool) == Some(true) {
            out.push(LiveEvent::Interrupted);
        }
        if let Some(parts) = sc.pointer("/modelTurn/parts").and_then(Value::as_array) {
            for part in parts {
                if let Some(data) = part.pointer("/inlineData/data").and_then(Value::as_str) {
                    out.push(LiveEvent::Audio24kB64(data.to_string()));
                }
            }
        }
        if let Some(t) = sc.pointer("/inputTranscription/text").and_then(Value::as_str) {
            if !t.is_empty() {
                out.push(LiveEvent::InputTranscript(t.to_string()));
            }
        }
        if let Some(t) = sc.pointer("/outputTranscription/text").and_then(Value::as_str) {
            if !t.is_empty() {
                out.push(LiveEvent::OutputTranscript(t.to_string()));
            }
        }
        if sc.get("turnComplete").and_then(Value::as_bool) == Some(true) {
            out.push(LiveEvent::TurnComplete);
        }
    }
    if let Some(calls) = v.pointer("/toolCall/functionCalls").and_then(Value::as_array) {
        for call in calls {
            let id = call.get("id").and_then(Value::as_str).unwrap_or("").to_string();
            let name = call.get("name").and_then(Value::as_str).unwrap_or("").to_string();
            let args = call.get("args").cloned().unwrap_or_else(|| json!({}));
            if !name.is_empty() {
                out.push(LiveEvent::ToolCall { id, name, args });
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_live_setup_and_parses_events() {
        let setup = build_setup_message("You are Mochi.");
        assert_eq!(setup["setup"]["model"], "models/gemini-3.8-live");
        assert_eq!(
            setup["setup"]["tools"][0]["functionDeclarations"][0]["behavior"],
            "NON_BLOCKING"
        );

        let chunk = build_audio_input(&[1, 2, 3, 4]);
        assert_eq!(chunk["realtimeInput"]["audio"]["mimeType"], "audio/pcm;rate=16000");

        let msg = json!({
            "serverContent": {
                "interrupted": true,
                "modelTurn": { "parts": [{ "inlineData": { "data": "AAAA" } }] },
                "outputTranscription": { "text": "Siap!" }
            }
        });
        let events = parse_server_message(&msg);
        assert_eq!(
            events,
            vec![
                LiveEvent::Interrupted,
                LiveEvent::Audio24kB64("AAAA".into()),
                LiveEvent::OutputTranscript("Siap!".into()),
            ]
        );
    }
}
