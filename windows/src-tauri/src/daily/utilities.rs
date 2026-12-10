// Quick daily utilities: safe math expression evaluator + Windows master volume.

pub fn eval_math(expr: &str) -> Result<f64, String> {
    let tokens = tokenize(expr)?;
    if tokens.is_empty() {
        return Err("Empty expression".into());
    }
    let mut pos = 0;
    let val = parse_expr(&tokens, &mut pos)?;
    if pos != tokens.len() {
        return Err("Unexpected token".into());
    }
    if !val.is_finite() {
        return Err("Result is not finite".into());
    }
    Ok(val)
}

#[derive(Debug, Clone, PartialEq)]
enum Tok {
    Num(f64),
    Op(char),
    LParen,
    RParen,
}

fn tokenize(s: &str) -> Result<Vec<Tok>, String> {
    let mut out = Vec::new();
    let chars: Vec<char> = s.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        if c.is_whitespace() {
            i += 1;
            continue;
        }
        if c.is_ascii_digit() || c == '.' {
            let start = i;
            while i < chars.len() && (chars[i].is_ascii_digit() || chars[i] == '.') {
                i += 1;
            }
            let num: f64 = chars[start..i]
                .iter()
                .collect::<String>()
                .parse()
                .map_err(|_| "Invalid number".to_string())?;
            out.push(Tok::Num(num));
            continue;
        }
        match c {
            '+' | '-' | '*' | '/' | '%' | '^' => out.push(Tok::Op(c)),
            '(' => out.push(Tok::LParen),
            ')' => out.push(Tok::RParen),
            _ => return Err(format!("Invalid character '{c}'")),
        }
        i += 1;
    }
    Ok(out)
}

fn parse_expr(toks: &[Tok], pos: &mut usize) -> Result<f64, String> {
    let mut lhs = parse_term(toks, pos)?;
    while let Some(Tok::Op(op @ ('+' | '-'))) = toks.get(*pos) {
        *pos += 1;
        let rhs = parse_term(toks, pos)?;
        lhs = if *op == '+' { lhs + rhs } else { lhs - rhs };
    }
    Ok(lhs)
}

fn parse_term(toks: &[Tok], pos: &mut usize) -> Result<f64, String> {
    let mut lhs = parse_power(toks, pos)?;
    while let Some(Tok::Op(op @ ('*' | '/' | '%'))) = toks.get(*pos) {
        *pos += 1;
        let rhs = parse_power(toks, pos)?;
        lhs = match *op {
            '*' => lhs * rhs,
            '/' => {
                if rhs == 0.0 {
                    return Err("Division by zero".into());
                }
                lhs / rhs
            }
            '%' => {
                if rhs == 0.0 {
                    return Err("Division by zero".into());
                }
                lhs % rhs
            }
            _ => unreachable!(),
        };
    }
    Ok(lhs)
}

fn parse_power(toks: &[Tok], pos: &mut usize) -> Result<f64, String> {
    let base = parse_unary(toks, pos)?;
    if let Some(Tok::Op('^')) = toks.get(*pos) {
        *pos += 1;
        let exp = parse_power(toks, pos)?;
        return Ok(base.powf(exp));
    }
    Ok(base)
}

fn parse_unary(toks: &[Tok], pos: &mut usize) -> Result<f64, String> {
    if let Some(Tok::Op('-')) = toks.get(*pos) {
        *pos += 1;
        return Ok(-parse_unary(toks, pos)?);
    }
    if let Some(Tok::Op('+')) = toks.get(*pos) {
        *pos += 1;
        return parse_unary(toks, pos);
    }
    parse_primary(toks, pos)
}

fn parse_primary(toks: &[Tok], pos: &mut usize) -> Result<f64, String> {
    match toks.get(*pos) {
        Some(Tok::Num(n)) => {
            *pos += 1;
            Ok(*n)
        }
        Some(Tok::LParen) => {
            *pos += 1;
            let v = parse_expr(toks, pos)?;
            if toks.get(*pos) != Some(&Tok::RParen) {
                return Err("Missing ')'".into());
            }
            *pos += 1;
            Ok(v)
        }
        _ => Err("Expected number or '('".into()),
    }
}

#[cfg(windows)]
pub fn get_master_volume() -> Option<i32> {
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{eMultimedia, eRender, IMMDeviceEnumerator, MMDeviceEnumerator};
    use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED};
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
        let device = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia).ok()?;
        let vol: IAudioEndpointVolume = device.Activate(CLSCTX_ALL, None).ok()?;
        let level = vol.GetMasterVolumeLevelScalar().ok()?;
        Some((level * 100.0).round().clamp(0.0, 100.0) as i32)
    }
}

#[cfg(windows)]
pub fn set_master_volume(percent: i32) -> bool {
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{eMultimedia, eRender, IMMDeviceEnumerator, MMDeviceEnumerator};
    use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED};
    let scalar = (percent as f32 / 100.0).clamp(0.0, 1.0);
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let Ok(enumerator) = CoCreateInstance::<_, IMMDeviceEnumerator>(&MMDeviceEnumerator, None, CLSCTX_ALL) else {
            return false;
        };
        let Ok(device) = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia) else {
            return false;
        };
        let Ok(vol) = device.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None) else {
            return false;
        };
        vol.SetMasterVolumeLevelScalar(scalar, std::ptr::null()).is_ok()
    }
}

#[cfg(not(windows))]
pub fn get_master_volume() -> Option<i32> {
    None
}

#[cfg(not(windows))]
pub fn set_master_volume(_percent: i32) -> bool {
    false
}

static LAST_BRIGHTNESS: std::sync::atomic::AtomicI32 = std::sync::atomic::AtomicI32::new(80);

pub fn clamp_brightness(percent: i32) -> i32 {
    percent.clamp(10, 100)
}

pub fn build_gamma_ramp(percent: i32) -> [u16; 768] {
    let scale = clamp_brightness(percent) as f64 / 100.0;
    let mut ramp = [0u16; 768];
    for i in 0..256 {
        let val = ((i as f64 * 256.0) * scale).round().clamp(0.0, 65535.0) as u16;
        ramp[i] = val;
        ramp[256 + i] = val;
        ramp[512 + i] = val;
    }
    ramp
}

#[cfg(windows)]
pub fn get_screen_brightness() -> i32 {
    use windows::Win32::Devices::Display::{
        DestroyPhysicalMonitors, GetMonitorBrightness, GetNumberOfPhysicalMonitorsFromHMONITOR,
        GetPhysicalMonitorsFromHMONITOR, PHYSICAL_MONITOR,
    };
    use windows::Win32::Foundation::POINT;
    use windows::Win32::Graphics::Gdi::{MonitorFromPoint, MONITOR_DEFAULTTOPRIMARY};

    unsafe {
        let hmon = MonitorFromPoint(POINT { x: 0, y: 0 }, MONITOR_DEFAULTTOPRIMARY);
        let mut count = 0u32;
        if GetNumberOfPhysicalMonitorsFromHMONITOR(hmon, &mut count).is_ok() && count > 0 {
            let mut monitors = vec![PHYSICAL_MONITOR::default(); count as usize];
            if GetPhysicalMonitorsFromHMONITOR(hmon, &mut monitors).is_ok() {
                let mut min_b = 0u32;
                let mut cur_b = 0u32;
                let mut max_b = 0u32;
                let ok = GetMonitorBrightness(
                    monitors[0].hPhysicalMonitor,
                    &mut min_b,
                    &mut cur_b,
                    &mut max_b,
                ) != 0;
                let _ = DestroyPhysicalMonitors(&monitors);
                if ok && max_b > min_b {
                    let pct = (((cur_b - min_b) as f64 / (max_b - min_b) as f64) * 100.0)
                        .round() as i32;
                    let clamped = clamp_brightness(pct);
                    LAST_BRIGHTNESS.store(clamped, std::sync::atomic::Ordering::Relaxed);
                    return clamped;
                }
            }
        }
    }
    LAST_BRIGHTNESS.load(std::sync::atomic::Ordering::Relaxed)
}

#[cfg(windows)]
pub fn set_screen_brightness(percent: i32) -> bool {
    use windows::Win32::Devices::Display::{
        DestroyPhysicalMonitors, GetMonitorBrightness, GetNumberOfPhysicalMonitorsFromHMONITOR,
        GetPhysicalMonitorsFromHMONITOR, SetMonitorBrightness, PHYSICAL_MONITOR,
    };
    use windows::Win32::Foundation::POINT;
    use windows::Win32::Graphics::Gdi::{GetDC, MonitorFromPoint, ReleaseDC, MONITOR_DEFAULTTOPRIMARY};
    use windows::Win32::UI::ColorSystem::SetDeviceGammaRamp;

    let pct = clamp_brightness(percent);
    LAST_BRIGHTNESS.store(pct, std::sync::atomic::Ordering::Relaxed);

    unsafe {
        // 1. Hardware DDC/CI path
        let hmon = MonitorFromPoint(POINT { x: 0, y: 0 }, MONITOR_DEFAULTTOPRIMARY);
        let mut count = 0u32;
        if GetNumberOfPhysicalMonitorsFromHMONITOR(hmon, &mut count).is_ok() && count > 0 {
            let mut monitors = vec![PHYSICAL_MONITOR::default(); count as usize];
            if GetPhysicalMonitorsFromHMONITOR(hmon, &mut monitors).is_ok() {
                let mut any_ok = false;
                for m in &monitors {
                    let (mut min_b, mut cur_b, mut max_b) = (0u32, 0u32, 0u32);
                    if GetMonitorBrightness(m.hPhysicalMonitor, &mut min_b, &mut cur_b, &mut max_b) != 0
                        && max_b > min_b
                    {
                        let target = min_b + (((max_b - min_b) as f64) * (pct as f64 / 100.0)).round() as u32;
                        if SetMonitorBrightness(m.hPhysicalMonitor, target) != 0 {
                            any_ok = true;
                        }
                    }
                }
                let _ = DestroyPhysicalMonitors(&monitors);
                if any_ok {
                    return true;
                }
            }
        }

        // 2. Fallback software gamma ramp dimming
        let hdc = GetDC(None);
        if !hdc.is_invalid() {
            let ramp = build_gamma_ramp(pct);
            let ok = SetDeviceGammaRamp(hdc, ramp.as_ptr().cast()).as_bool();
            let _ = ReleaseDC(None, hdc);
            return ok;
        }
    }
    false
}

#[cfg(not(windows))]
pub fn get_screen_brightness() -> i32 {
    LAST_BRIGHTNESS.load(std::sync::atomic::Ordering::Relaxed)
}

#[cfg(not(windows))]
pub fn set_screen_brightness(percent: i32) -> bool {
    LAST_BRIGHTNESS.store(clamp_brightness(percent), std::sync::atomic::Ordering::Relaxed);
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn math_evaluator_handles_precedence_parens_and_errors() {
        assert_eq!(eval_math("2 + 3 * 4").unwrap(), 14.0);
        assert_eq!(eval_math("(2 + 3) * 4").unwrap(), 20.0);
        assert_eq!(eval_math("-5 + 2^3").unwrap(), 3.0);
        assert!(eval_math("10 / 0").is_err());
        assert!(eval_math("2 + * 3").is_err());
    }

    #[test]
    fn brightness_clamps_and_scales_gamma_ramp() {
        assert_eq!(clamp_brightness(0), 10);
        assert_eq!(clamp_brightness(150), 100);
        assert_eq!(clamp_brightness(65), 65);
        let full = build_gamma_ramp(100);
        let half = build_gamma_ramp(50);
        assert_eq!(full[255], 255 * 256);
        assert_eq!(half[255], (255.0 * 256.0 * 0.5) as u16);
        assert_eq!(half[256 + 255], half[255]);
        assert_eq!(half[512 + 255], half[255]);
    }
}
