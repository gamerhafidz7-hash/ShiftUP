// In-memory primary screen capture routed directly to Gemini 4 Neon (`gemini-4-neon`).
// Never writes screenshots to disk.

use std::time::Duration;

/// Builds a 24-bit uncompressed BMP buffer from raw bottom-up BGR pixel bytes.
pub fn build_bmp_24(width: i32, height: i32, bgr_pixels: &[u8]) -> Vec<u8> {
    let row_bytes = ((width * 3 + 3) / 4) * 4;
    let pixel_size = (row_bytes * height) as u32;
    let file_size = 54 + pixel_size;
    let mut out = Vec::with_capacity(file_size as usize);
    // BITMAPFILEHEADER (14 bytes)
    out.extend_from_slice(b"BM");
    out.extend_from_slice(&file_size.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes());
    out.extend_from_slice(&54u32.to_le_bytes());
    // BITMAPINFOHEADER (40 bytes)
    out.extend_from_slice(&40u32.to_le_bytes());
    out.extend_from_slice(&width.to_le_bytes());
    out.extend_from_slice(&height.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes());
    out.extend_from_slice(&24u16.to_le_bytes());
    out.extend_from_slice(&0u32.to_le_bytes());
    out.extend_from_slice(&pixel_size.to_le_bytes());
    out.extend_from_slice(&0i32.to_le_bytes());
    out.extend_from_slice(&0i32.to_le_bytes());
    out.extend_from_slice(&0u32.to_le_bytes());
    out.extend_from_slice(&0u32.to_le_bytes());
    out.extend_from_slice(bgr_pixels);
    out
}

#[cfg(windows)]
fn capture_primary_bmp() -> Result<Vec<u8>, String> {
    use windows::Win32::Graphics::Gdi::{
        BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC,
        GetDIBits, ReleaseDC, SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS,
        SRCCOPY,
    };
    use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_CXSCREEN, SM_CYSCREEN};

    unsafe {
        let w = GetSystemMetrics(SM_CXSCREEN);
        let h = GetSystemMetrics(SM_CYSCREEN);
        if w <= 0 || h <= 0 {
            return Err("Invalid screen dimensions".into());
        }
        let hdc_screen = GetDC(None);
        if hdc_screen.is_invalid() {
            return Err("GetDC failed".into());
        }
        let hdc_mem = CreateCompatibleDC(Some(hdc_screen));
        let hbm = CreateCompatibleBitmap(hdc_screen, w, h);
        let old = SelectObject(hdc_mem, hbm.into());
        let ok = BitBlt(hdc_mem, 0, 0, w, h, Some(hdc_screen), 0, 0, SRCCOPY).is_ok();

        let mut bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w,
                biHeight: h,
                biPlanes: 1,
                biBitCount: 24,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };
        let row_bytes = ((w * 3 + 3) / 4) * 4;
        let mut pixels = vec![0u8; (row_bytes * h) as usize];
        let lines = if ok {
            GetDIBits(
                hdc_mem,
                hbm,
                0,
                h as u32,
                Some(pixels.as_mut_ptr() as *mut _),
                &mut bmi,
                DIB_RGB_COLORS,
            )
        } else {
            0
        };

        SelectObject(hdc_mem, old);
        let _ = DeleteObject(hbm.into());
        let _ = DeleteDC(hdc_mem);
        ReleaseDC(None, hdc_screen);

        if lines == 0 {
            return Err("Screen capture failed".into());
        }
        Ok(build_bmp_24(w, h, &pixels))
    }
}

#[cfg(not(windows))]
fn capture_primary_bmp() -> Result<Vec<u8>, String> {
    Err("Screen capture is only supported on Windows".into())
}

#[tauri::command]
pub async fn capture_screen_and_ask(prompt: String) -> Result<String, String> {
    let bmp = capture_primary_bmp()?;
    let b64 = crate::gemini::base64_encode(&bmp);
    crate::gemini::interactions::complete_multimodal(
        crate::gemini::MODEL_DEEP,
        "You are Mochi analyzing the user's screen capture. Answer concisely and accurately.",
        &prompt,
        "image/bmp",
        &b64,
        Duration::from_secs(30),
    )
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_valid_24bit_bmp_header() {
        let pixels = vec![0u8; 4 * 2]; // 1x2 padded to 4 bytes/row
        let bmp = build_bmp_24(1, 2, &pixels);
        assert_eq!(&bmp[0..2], b"BM");
        assert_eq!(bmp.len(), 54 + 8);
    }
}
