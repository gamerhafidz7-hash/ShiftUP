//! Read-only public crypto market quotes (Coinbase & OKX public APIs — no account, no key).
//! Port of NotchBuddy/Sources/App/CryptoController.swift.

use std::collections::HashSet;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::State;

use crate::daily::DailyManager;

pub const DEFAULT_COINS: &str = "BTC, ETH, SOL";
pub const MAX_COINS: usize = 8;

const KV_EXCHANGE: &str = "crypto.exchange";
const KV_CURRENCY: &str = "crypto.currency";
const KV_COINS: &str = "crypto.coins";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CryptoQuote {
    pub symbol: String,
    pub price: f64,
    pub open_24h: f64,
    pub change_pct: f64,
    pub spark: Vec<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CryptoSnapshot {
    pub exchange: String,
    pub currency: String,
    pub coins: Vec<String>,
    pub quotes: Vec<CryptoQuote>,
    pub missing: Vec<String>,
    pub updated_at_ms: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Exchange {
    Coinbase,
    Okx,
}

impl Exchange {
    pub fn from_str_lossy(s: &str) -> Self {
        if s.eq_ignore_ascii_case("okx") {
            Self::Okx
        } else {
            Self::Coinbase
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Coinbase => "coinbase",
            Self::Okx => "okx",
        }
    }

    pub fn pair(self, symbol: &str, currency: &str) -> String {
        match self {
            Self::Coinbase => format!("{symbol}-{currency}"),
            Self::Okx => {
                let quote = if currency == "USD" { "USDT" } else { currency };
                format!("{symbol}-{quote}")
            }
        }
    }

    pub fn ticker_url(self, pair: &str) -> String {
        match self {
            Self::Coinbase => format!("https://api.exchange.coinbase.com/products/{pair}/stats"),
            Self::Okx => format!("https://www.okx.com/api/v5/market/ticker?instId={pair}"),
        }
    }

    pub fn candles_url(self, pair: &str) -> String {
        match self {
            Self::Coinbase => {
                format!("https://api.exchange.coinbase.com/products/{pair}/candles?granularity=3600")
            }
            Self::Okx => {
                format!("https://www.okx.com/api/v5/market/candles?instId={pair}&bar=1H&limit=24")
            }
        }
    }
}

pub fn normalize_currency(s: &str) -> String {
    match s.trim().to_ascii_uppercase().as_str() {
        "EUR" => "EUR".to_string(),
        _ => "USD".to_string(),
    }
}

/// `"btc, Eth;sol"` -> `["BTC", "ETH", "SOL"]` (alphanumeric, deduped, max 8).
pub fn parse_coins(raw: &str) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for part in raw.to_ascii_uppercase().split(|c: char| !c.is_ascii_alphanumeric()) {
        if part.is_empty() || part.len() > 10 {
            continue;
        }
        if seen.insert(part.to_string()) {
            out.push(part.to_string());
            if out.len() >= MAX_COINS {
                break;
            }
        }
    }
    out
}

fn json_f64(v: Option<&Value>) -> Option<f64> {
    match v? {
        Value::Number(n) => n.as_f64(),
        Value::String(s) => s.parse::<f64>().ok(),
        _ => None,
    }
}

pub fn parse_coinbase_ticker(body: &str) -> Option<(f64, f64)> {
    let v: Value = serde_json::from_str(body).ok()?;
    let last = json_f64(v.get("last"))?;
    let open = json_f64(v.get("open"))?;
    Some((last, open))
}

pub fn parse_okx_ticker(body: &str) -> Option<(f64, f64)> {
    let v: Value = serde_json::from_str(body).ok()?;
    if v.get("code")?.as_str()? != "0" {
        return None;
    }
    let row = v.get("data")?.as_array()?.first()?;
    let last = json_f64(row.get("last"))?;
    let open = json_f64(row.get("open24h"))?;
    Some((last, open))
}

pub fn parse_coinbase_candles(body: &str) -> Vec<f64> {
    let Ok(Value::Array(rows)) = serde_json::from_str::<Value>(body) else {
        return Vec::new();
    };
    let mut closes: Vec<f64> = rows
        .iter()
        .take(24)
        .filter_map(|r| r.as_array().and_then(|arr| json_f64(arr.get(4))))
        .collect();
    closes.reverse();
    closes
}

pub fn parse_okx_candles(body: &str) -> Vec<f64> {
    let Ok(v) = serde_json::from_str::<Value>(body) else {
        return Vec::new();
    };
    let Some(rows) = v.get("data").and_then(Value::as_array) else {
        return Vec::new();
    };
    let mut closes: Vec<f64> = rows
        .iter()
        .take(24)
        .filter_map(|r| r.as_array().and_then(|arr| json_f64(arr.get(4))))
        .collect();
    closes.reverse();
    closes
}

pub fn calc_change_pct(price: f64, open_24h: f64) -> f64 {
    if open_24h > 0.0 {
        (price - open_24h) / open_24h * 100.0
    } else {
        0.0
    }
}

async fn fetch_one(
    client: &reqwest::Client,
    exchange: Exchange,
    currency: &str,
    symbol: &str,
) -> Option<CryptoQuote> {
    let pair = exchange.pair(symbol, currency);
    let ticker_res = client.get(exchange.ticker_url(&pair)).send().await.ok()?;
    if !ticker_res.status().is_success() {
        return None;
    }
    let ticker_body = ticker_res.text().await.ok()?;
    let (price, open_24h) = match exchange {
        Exchange::Coinbase => parse_coinbase_ticker(&ticker_body)?,
        Exchange::Okx => parse_okx_ticker(&ticker_body)?,
    };

    let spark = match client.get(exchange.candles_url(&pair)).send().await {
        Ok(res) if res.status().is_success() => match res.text().await {
            Ok(body) => match exchange {
                Exchange::Coinbase => parse_coinbase_candles(&body),
                Exchange::Okx => parse_okx_candles(&body),
            },
            Err(_) => Vec::new(),
        },
        _ => Vec::new(),
    };

    Some(CryptoQuote {
        symbol: symbol.to_string(),
        price,
        open_24h,
        change_pct: calc_change_pct(price, open_24h),
        spark,
    })
}

pub async fn fetch_snapshot(exchange: Exchange, currency: &str, coins: Vec<String>) -> CryptoSnapshot {
    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0);

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .user_agent("Coucou-ShiftUP/1.0")
        .build()
        .unwrap_or_default();

    let mut handles = Vec::with_capacity(coins.len());
    for (idx, coin) in coins.iter().enumerate() {
        let c = client.clone();
        let cur = currency.to_string();
        let sym = coin.clone();
        handles.push(tokio::spawn(async move {
            (idx, sym.clone(), fetch_one(&c, exchange, &cur, &sym).await)
        }));
    }

    let mut results: Vec<(usize, String, Option<CryptoQuote>)> = Vec::with_capacity(handles.len());
    for h in handles {
        if let Ok(item) = h.await {
            results.push(item);
        }
    }
    results.sort_by_key(|(idx, _, _)| *idx);

    let mut quotes = Vec::new();
    let mut missing = Vec::new();
    for (_, sym, q) in results {
        match q {
            Some(quote) => quotes.push(quote),
            None => missing.push(sym),
        }
    }

    CryptoSnapshot {
        exchange: exchange.as_str().to_string(),
        currency: currency.to_string(),
        coins,
        quotes,
        missing,
        updated_at_ms: now_ms,
    }
}

#[tauri::command]
pub async fn crypto_snapshot(daily: State<'_, DailyManager>) -> Result<CryptoSnapshot, String> {
    let (exchange, currency, coins) = {
        let db = daily.db.lock().map_err(|_| "daily db lock".to_string())?;
        let ex_raw = db.kv_get(KV_EXCHANGE).map(|(v, _)| v).unwrap_or_default();
        let cur_raw = db.kv_get(KV_CURRENCY).map(|(v, _)| v).unwrap_or_default();
        let coins_raw = db
            .kv_get(KV_COINS)
            .map(|(v, _)| v)
            .unwrap_or_else(|| DEFAULT_COINS.to_string());
        let mut parsed = parse_coins(&coins_raw);
        if parsed.is_empty() {
            parsed = parse_coins(DEFAULT_COINS);
        }
        (
            Exchange::from_str_lossy(&ex_raw),
            normalize_currency(&cur_raw),
            parsed,
        )
    };
    Ok(fetch_snapshot(exchange, &currency, coins).await)
}

#[tauri::command]
pub fn crypto_set_config(
    daily: State<'_, DailyManager>,
    exchange: String,
    currency: String,
    coins: String,
) -> Result<(), String> {
    let ex = Exchange::from_str_lossy(&exchange).as_str().to_string();
    let cur = normalize_currency(&currency);
    let parsed = parse_coins(&coins);
    let clean_coins = if parsed.is_empty() {
        DEFAULT_COINS.to_string()
    } else {
        parsed.join(", ")
    };
    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0);
    let db = daily.db.lock().map_err(|_| "daily db lock".to_string())?;
    db.kv_set(KV_EXCHANGE, &ex, now_ms)?;
    db.kv_set(KV_CURRENCY, &cur, now_ms)?;
    db.kv_set(KV_COINS, &clean_coins, now_ms)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_and_dedups_coins() {
        assert_eq!(parse_coins("btc, Eth;sol btc"), vec!["BTC", "ETH", "SOL"]);
        assert_eq!(parse_coins("a,b,c,d,e,f,g,h,i,j").len(), MAX_COINS);
        assert!(parse_coins("toolongsymbolname").is_empty());
    }

    #[test]
    fn parses_coinbase_and_okx_payloads() {
        let cb = r#"{"open":"60000.0","last":"63000.0"}"#;
        assert_eq!(parse_coinbase_ticker(cb), Some((63000.0, 60000.0)));
        assert!((calc_change_pct(63000.0, 60000.0) - 5.0).abs() < 1e-6);

        let okx = r#"{"code":"0","data":[{"last":"3100.5","open24h":"3000"}]}"#;
        assert_eq!(parse_okx_ticker(okx), Some((3100.5, 3000.0)));

        let cb_candles = r#"[[100,1,2,1,500],[90,1,2,1,400]]"#;
        assert_eq!(parse_coinbase_candles(cb_candles), vec![400.0, 500.0]);

        let okx_candles = r#"{"code":"0","data":[["100","1","2","1","250"],["90","1","2","1","200"]]}"#;
        assert_eq!(parse_okx_candles(okx_candles), vec![200.0, 250.0]);
    }
}
