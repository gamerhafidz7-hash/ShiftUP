// Open-Meteo weather client (no API key required) with 30-minute SQLite cache.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::db::{now_ms, DailyDb};
use crate::net;

const CACHE_KEY: &str = "weather_cache_v1";
const CACHE_TTL_MS: i64 = 30 * 60 * 1000;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WeatherInfo {
    pub temperature_c: f64,
    pub humidity_pct: i32,
    pub wind_kmh: f64,
    pub weather_code: i32,
    pub condition_label: String,
    pub icon_key: String,
    pub city: String,
    pub fetched_at_ms: i64,
}

pub fn wmo_description(code: i32) -> (&'static str, &'static str) {
    match code {
        0 => ("Cerah", "sun"),
        1 | 2 => ("Cerah Berawan", "partly-cloudy"),
        3 => ("Berawan", "cloud"),
        45 | 48 => ("Berkabut", "fog"),
        51 | 53 | 55 | 56 | 57 => ("Gerimis", "drizzle"),
        61 | 63 | 65 | 66 | 67 | 80..=82 => ("Hujan", "rain"),
        71 | 73 | 75 | 77 | 85 | 86 => ("Salju", "snow"),
        95 | 96 | 99 => ("Badai Petir", "storm"),
        _ => ("Berawan", "cloud"),
    }
}

pub fn parse_open_meteo(body: &Value, city: &str, fetched_at_ms: i64) -> Result<WeatherInfo, String> {
    let cur = body.get("current").ok_or_else(|| "missing current weather".to_string())?;
    let temp = cur.get("temperature_2m").and_then(Value::as_f64).ok_or("missing temperature_2m")?;
    let humidity = cur.get("relative_humidity_2m").and_then(Value::as_i64).unwrap_or(0) as i32;
    let wind = cur.get("wind_speed_10m").and_then(Value::as_f64).unwrap_or(0.0);
    let code = cur.get("weather_code").and_then(Value::as_i64).unwrap_or(3) as i32;
    let (label, icon) = wmo_description(code);
    Ok(WeatherInfo {
        temperature_c: temp,
        humidity_pct: humidity,
        wind_kmh: wind,
        weather_code: code,
        condition_label: label.into(),
        icon_key: icon.into(),
        city: city.into(),
        fetched_at_ms,
    })
}

pub fn cached(db: &DailyDb) -> Option<WeatherInfo> {
    let (raw, _) = db.kv_get(CACHE_KEY)?;
    serde_json::from_str(&raw).ok()
}

pub async fn fetch_or_cached(
    lat: f64,
    lon: f64,
    city: &str,
    force: bool,
    existing: Option<WeatherInfo>,
) -> Result<WeatherInfo, String> {
    let now = now_ms();
    if !force {
        if let Some(c) = existing.filter(|w| now - w.fetched_at_ms < CACHE_TTL_MS && w.city == city) {
            return Ok(c);
        }
    }
    let url = reqwest::Url::parse(&format!(
        "https://api.open-meteo.com/v1/forecast?latitude={lat:.4}&longitude={lon:.4}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto"
    ))
    .map_err(|e| e.to_string())?;

    let resp = net::client(&url, Duration::from_secs(12))?
        .get(url)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("Open-Meteo HTTP {}", resp.status()));
    }
    let bytes = net::read_capped(resp, net::MAX_BODY).await?;
    let json: Value = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
    parse_open_meteo(&json, city, now)
}

pub fn save_cache(db: &DailyDb, info: &WeatherInfo) -> Result<(), String> {
    let raw = serde_json::to_string(info).map_err(|e| e.to_string())?;
    db.kv_set(CACHE_KEY, &raw, info.fetched_at_ms)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn parses_open_meteo_current_payload() {
        let payload = json!({
            "current": {
                "temperature_2m": 29.4,
                "relative_humidity_2m": 74,
                "weather_code": 61,
                "wind_speed_10m": 11.2
            }
        });
        let info = parse_open_meteo(&payload, "Jakarta", 12345).unwrap();
        assert_eq!(info.temperature_c, 29.4);
        assert_eq!(info.humidity_pct, 74);
        assert_eq!(info.condition_label, "Hujan");
        assert_eq!(info.icon_key, "rain");
    }
}
