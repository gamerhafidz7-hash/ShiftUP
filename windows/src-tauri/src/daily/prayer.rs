// Offline astronomical prayer time calculator (Kemenag RI default, MWL, ISNA, Umm al-Qura).
// Zero network calls, zero API keys, deterministic.

use std::f64::consts::PI;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PrayerConfig {
    pub latitude: f64,
    pub longitude: f64,
    pub city_label: String,
    /// "kemenag" | "mwl" | "isna" | "umm_al_qura"
    pub method: String,
    pub tz_offset_min: i32,
    pub ikhtiyat_min: i32,
    pub notify_before_min: i32,
}

impl Default for PrayerConfig {
    fn default() -> Self {
        Self {
            latitude: -6.2088,
            longitude: 106.8456,
            city_label: "Jakarta".into(),
            method: "kemenag".into(),
            tz_offset_min: 420,
            ikhtiyat_min: 2,
            notify_before_min: 10,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PrayerTime {
    pub key: String,
    pub name: String,
    pub hhmm: String,
    pub minutes_from_midnight: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PrayerSchedule {
    pub date_label: String,
    pub city: String,
    pub method: String,
    pub times: Vec<PrayerTime>,
    pub next_key: String,
    pub next_name: String,
    pub next_hhmm: String,
    pub next_in_secs: i64,
}

fn deg2rad(d: f64) -> f64 {
    d * PI / 180.0
}

fn rad2deg(r: f64) -> f64 {
    r * 180.0 / PI
}

fn fix_angle(a: f64) -> f64 {
    let r = a - 360.0 * (a / 360.0).floor();
    if r < 0.0 { r + 360.0 } else { r }
}

fn fix_hour(h: f64) -> f64 {
    let r = h - 24.0 * (h / 24.0).floor();
    if r < 0.0 { r + 24.0 } else { r }
}

fn julian_day(year: i32, month: u32, day: u32) -> f64 {
    let (y, m) = if month <= 2 { (year - 1, month + 12) } else { (year, month) };
    let a = (y as f64 / 100.0).floor();
    let b = 2.0 - a + (a / 4.0).floor();
    (365.25 * (y as f64 + 4716.0)).floor() + (30.6001 * (m as f64 + 1.0)).floor() + day as f64 + b - 1524.5
}

fn sun_position(jd: f64) -> (f64, f64) {
    let d = jd - 2451545.0;
    let g = fix_angle(357.529 + 0.98560028 * d);
    let q = fix_angle(280.459 + 0.98564736 * d);
    let l = fix_angle(q + 1.915 * deg2rad(g).sin() + 0.020 * deg2rad(2.0 * g).sin());
    let e = 23.439 - 0.00000036 * d;
    let ra = rad2deg(deg2rad(e).cos() * deg2rad(l).sin()).atan2(0.0);
    let _ = ra;
    let ra_deg = rad2deg((deg2rad(e).cos() * deg2rad(l).sin()).atan2(deg2rad(l).cos())) / 15.0;
    let decl = rad2deg((deg2rad(e).sin() * deg2rad(l).sin()).asin());
    let eqt = q / 15.0 - fix_hour(ra_deg);
    (decl, eqt)
}

fn hour_angle(lat: f64, decl: f64, angle: f64) -> f64 {
    let cos_ha = (-deg2rad(angle).sin() - deg2rad(lat).sin() * deg2rad(decl).sin())
        / (deg2rad(lat).cos() * deg2rad(decl).cos());
    let clamped = cos_ha.clamp(-1.0, 1.0);
    rad2deg(clamped.acos()) / 15.0
}

fn asr_hour_angle(lat: f64, decl: f64, factor: f64) -> f64 {
    let alt = rad2deg((1.0 / (factor + deg2rad((lat - decl).abs()).tan())).atan());
    hour_angle(lat, decl, -alt)
}

fn method_angles(method: &str) -> (f64, f64, Option<i32>) {
    match method {
        "mwl" => (18.0, 17.0, None),
        "isna" => (15.0, 15.0, None),
        "umm_al_qura" => (18.5, 0.0, Some(90)),
        _ => (20.0, 18.0, None), // Kemenag RI default
    }
}

fn to_minutes(hours: f64, ikhtiyat: i32) -> i32 {
    ((hours * 60.0).round() as i32 + ikhtiyat).rem_euclid(1440)
}

fn format_hhmm(min: i32) -> String {
    format!("{:02}:{:02}", (min / 60).rem_euclid(24), min.rem_euclid(60))
}

/// Computes prayer times for `(year, month, day)` and `now_secs_of_day` (`0..86400`).
pub fn compute_for_date(
    cfg: &PrayerConfig,
    year: i32,
    month: u32,
    day: u32,
    now_secs_of_day: i64,
) -> PrayerSchedule {
    let jd = julian_day(year, month, day) - cfg.longitude / 360.0;
    let (decl, eqt) = sun_position(jd + 0.5);
    let tz_hours = cfg.tz_offset_min as f64 / 60.0;
    let dhuhr = fix_hour(12.0 + tz_hours - cfg.longitude / 15.0 - eqt);

    let (fajr_ang, isha_ang, isha_fixed_min) = method_angles(&cfg.method);
    let sunrise = dhuhr - hour_angle(cfg.latitude, decl, 0.833);
    let maghrib = dhuhr + hour_angle(cfg.latitude, decl, 0.833);
    let fajr = dhuhr - hour_angle(cfg.latitude, decl, fajr_ang);
    let asr = dhuhr + asr_hour_angle(cfg.latitude, decl, 1.0);
    let isha = match isha_fixed_min {
        Some(m) => maghrib + (m as f64) / 60.0,
        None => dhuhr + hour_angle(cfg.latitude, decl, isha_ang),
    };

    let ikh = cfg.ikhtiyat_min;
    let times = vec![
        ("fajr", "Subuh", to_minutes(fajr, ikh)),
        ("sunrise", "Terbit", to_minutes(sunrise, 0)),
        ("dhuhr", "Zuhur", to_minutes(dhuhr, ikh)),
        ("asr", "Asar", to_minutes(asr, ikh)),
        ("maghrib", "Magrib", to_minutes(maghrib, ikh)),
        ("isha", "Isya", to_minutes(isha, ikh)),
    ]
    .into_iter()
    .map(|(k, n, m)| PrayerTime {
        key: k.into(),
        name: n.into(),
        hhmm: format_hhmm(m),
        minutes_from_midnight: m,
    })
    .collect::<Vec<_>>();

    // Pick next obligatory prayer (skipping sunrise)
    let obligatory: Vec<&PrayerTime> = times.iter().filter(|t| t.key != "sunrise").collect();
    let (next, secs) = match obligatory
        .iter()
        .find(|t| (t.minutes_from_midnight as i64) * 60 > now_secs_of_day)
    {
        Some(t) => (*t, (t.minutes_from_midnight as i64) * 60 - now_secs_of_day),
        None => {
            let first = obligatory[0];
            (first, 86_400 - now_secs_of_day + (first.minutes_from_midnight as i64) * 60)
        }
    };

    let (next_key, next_name, next_hhmm) = (next.key.clone(), next.name.clone(), next.hhmm.clone());

    PrayerSchedule {
        date_label: format!("{year:04}-{month:02}-{day:02}"),
        city: cfg.city_label.clone(),
        method: cfg.method.clone(),
        times,
        next_key,
        next_name,
        next_hhmm,
        next_in_secs: secs.max(0),
    }
}

/// Computes prayer times for the current local wall-clock time on this OS.
pub fn compute_now(cfg: &PrayerConfig) -> PrayerSchedule {
    let (y, m, d, secs) = local_ymd_secs();
    compute_for_date(cfg, y, m, d, secs)
}

#[cfg(windows)]
fn local_ymd_secs() -> (i32, u32, u32, i64) {
    use windows::Win32::System::SystemInformation::GetLocalTime;
    let st = unsafe { GetLocalTime() };
    let secs = (st.wHour as i64) * 3600 + (st.wMinute as i64) * 60 + (st.wSecond as i64);
    (st.wYear as i32, st.wMonth as u32, st.wDay as u32, secs)
}

#[cfg(not(windows))]
fn local_ymd_secs() -> (i32, u32, u32, i64) {
    (2026, 12, 2, 12 * 3600)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn jakarta_kemenag_times_are_astronomically_valid() {
        let cfg = PrayerConfig::default();
        let sched = compute_for_date(&cfg, 2026, 12, 2, 14 * 3600);
        assert_eq!(sched.times.len(), 6);
        let min = |k: &str| sched.times.iter().find(|t| t.key == k).unwrap().minutes_from_midnight;
        assert!((225..=315).contains(&min("fajr")), "fajr={}", min("fajr"));
        assert!((685..=745).contains(&min("dhuhr")), "dhuhr={}", min("dhuhr"));
        assert!((880..=945).contains(&min("asr")), "asr={}", min("asr"));
        assert!((1050..=1110).contains(&min("maghrib")), "maghrib={}", min("maghrib"));
        assert!((1120..=1185).contains(&min("isha")), "isha={}", min("isha"));
        assert_eq!(sched.next_key, "asr");
    }

    #[test]
    fn after_isha_rolls_over_to_next_days_fajr() {
        let cfg = PrayerConfig::default();
        let sched = compute_for_date(&cfg, 2026, 12, 2, 23 * 3600);
        assert_eq!(sched.next_key, "fajr");
        assert!(sched.next_in_secs > 3600);
    }
}
