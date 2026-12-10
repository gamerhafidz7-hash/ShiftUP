// Adaptive PC telemetry (CPU %, RAM, C:\ disk) that sleeps completely (0% CPU)
// whenever the island is collapsed or hidden.

use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

use crate::island::PollGate;

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PcStats {
    pub cpu_pct: f32,
    pub ram_used_gb: f32,
    pub ram_total_gb: f32,
    pub ram_pct: f32,
    pub disk_c_free_gb: f32,
    pub disk_c_total_gb: f32,
}

#[derive(Clone, Copy, Default)]
pub struct CpuTimes {
    pub idle: u64,
    pub kernel: u64,
    pub user: u64,
}

pub fn cpu_percent_from_delta(prev: CpuTimes, curr: CpuTimes) -> f32 {
    let idle = curr.idle.saturating_sub(prev.idle);
    let kernel = curr.kernel.saturating_sub(prev.kernel);
    let user = curr.user.saturating_sub(prev.user);
    let total = kernel.saturating_add(user);
    if total == 0 {
        return 0.0;
    }
    let busy = total.saturating_sub(idle);
    ((busy as f64 / total as f64) * 100.0).clamp(0.0, 100.0) as f32
}

#[cfg(windows)]
fn read_cpu_times() -> Option<CpuTimes> {
    use windows::Win32::Foundation::FILETIME;
    use windows::Win32::System::Threading::GetSystemTimes;
    let to_u64 = |ft: FILETIME| ((ft.dwHighDateTime as u64) << 32) | (ft.dwLowDateTime as u64);
    let mut idle = FILETIME::default();
    let mut kernel = FILETIME::default();
    let mut user = FILETIME::default();
    unsafe {
        GetSystemTimes(Some(&mut idle), Some(&mut kernel), Some(&mut user)).ok()?;
    }
    Some(CpuTimes {
        idle: to_u64(idle),
        kernel: to_u64(kernel),
        user: to_u64(user),
    })
}

#[cfg(windows)]
fn read_memory() -> (f32, f32, f32) {
    use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    let mut mem = MEMORYSTATUSEX {
        dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32,
        ..Default::default()
    };
    if unsafe { GlobalMemoryStatusEx(&mut mem) }.is_err() {
        return (0.0, 0.0, 0.0);
    }
    let total_gb = (mem.ullTotalPhys as f64 / (1024.0 * 1024.0 * 1024.0)) as f32;
    let avail_gb = (mem.ullAvailPhys as f64 / (1024.0 * 1024.0 * 1024.0)) as f32;
    let used_gb = (total_gb - avail_gb).max(0.0);
    let pct = if total_gb > 0.0 {
        (used_gb / total_gb * 100.0).clamp(0.0, 100.0)
    } else {
        0.0
    };
    (used_gb, total_gb, pct)
}

#[cfg(windows)]
fn read_disk_c() -> (f32, f32) {
    use windows::core::w;
    use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    let mut free_avail = 0u64;
    let mut total = 0u64;
    let mut free = 0u64;
    if unsafe {
        GetDiskFreeSpaceExW(
            w!("C:\\"),
            Some(&mut free_avail),
            Some(&mut total),
            Some(&mut free),
        )
    }
    .is_err()
    {
        return (0.0, 0.0);
    }
    let gb = 1024.0 * 1024.0 * 1024.0;
    ((free_avail as f64 / gb) as f32, (total as f64 / gb) as f32)
}

#[cfg(windows)]
pub fn sample_now(prev_cpu: &mut Option<CpuTimes>) -> PcStats {
    let curr = read_cpu_times();
    let cpu_pct = match (*prev_cpu, curr) {
        (Some(p), Some(c)) => cpu_percent_from_delta(p, c),
        _ => 0.0,
    };
    if curr.is_some() {
        *prev_cpu = curr;
    }
    let (ram_used_gb, ram_total_gb, ram_pct) = read_memory();
    let (disk_c_free_gb, disk_c_total_gb) = read_disk_c();
    PcStats {
        cpu_pct,
        ram_used_gb,
        ram_total_gb,
        ram_pct,
        disk_c_free_gb,
        disk_c_total_gb,
    }
}

#[cfg(not(windows))]
pub fn sample_now(_prev_cpu: &mut Option<CpuTimes>) -> PcStats {
    PcStats::default()
}

pub fn spawn_poller(app: AppHandle, gate: Arc<PollGate>) {
    std::thread::Builder::new()
        .name("coucou-pc-monitor".into())
        .spawn(move || {
            let mut prev_cpu = None;
            loop {
                // Sleep with 0% CPU while island is hidden/collapsed.
                gate.wait_until_active();
                if gate.collapsed.load(Ordering::Relaxed) {
                    std::thread::sleep(Duration::from_millis(500));
                    continue;
                }
                let stats = sample_now(&mut prev_cpu);
                if let Some(daily) = app.try_state::<super::DailyManager>() {
                    *daily.pc_stats.lock().unwrap() = stats.clone();
                }
                let _ = app.emit_to(crate::island::WINDOW_LABEL, "daily-pc-stats", &stats);
                std::thread::sleep(Duration::from_secs(2));
            }
        })
        .ok();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cpu_delta_computes_expected_percentage() {
        let p = CpuTimes { idle: 500, kernel: 600, user: 400 };
        let c = CpuTimes { idle: 600, kernel: 800, user: 600 };
        // total = 200 + 200 = 400, idle = 100, busy = 300 => 75%
        assert!((cpu_percent_from_delta(p, c) - 75.0).abs() < 0.01);
        assert_eq!(cpu_percent_from_delta(p, p), 0.0);
    }
}
