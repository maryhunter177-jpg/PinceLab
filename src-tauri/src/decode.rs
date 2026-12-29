use std::ptr::null;
use tauri::ipc::{InvokeBody, Request, Response};
use windows::Win32::Graphics::Imaging::{
    CLSID_WICImagingFactory, GUID_WICPixelFormat32bppRGBA, IWICImagingFactory,
    WICConvertBitmapSource, WICDecodeMetadataCacheOnDemand,
};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED,
};

const MAX_INPUT: usize = 128 * 1024 * 1024;
const MAX_PIXELS: u32 = 32 * 1024 * 1024;

struct ComSession;

impl Drop for ComSession {
    fn drop(&mut self) {
        // SAFETY: created only after successful CoInitializeEx on this same thread.
        unsafe { CoUninitialize() };
    }
}

fn valid_size(w: u32, h: u32) -> bool {
    (1..=8192).contains(&w) && (1..=8192).contains(&h) && w * h <= MAX_PIXELS
}

// Read frame zero from memory only. WIC dispatches to the codecs installed on
// this computer, including HEIF when the Windows extension is available.
fn decode(bytes: &[u8]) -> Option<Vec<u8>> {
    if bytes.is_empty() || bytes.len() > MAX_INPUT {
        return None;
    }
    // SAFETY: all COM interfaces are local to this blocking thread, released
    // before CoUninitialize. The input lives through CopyPixels, and the output
    // slice contains exactly four bytes per validated pixel after the header.
    unsafe {
        CoInitializeEx(None, COINIT_MULTITHREADED).ok().ok()?;
        let _session = ComSession;
        let factory: IWICImagingFactory =
            CoCreateInstance(&CLSID_WICImagingFactory, None, CLSCTX_INPROC_SERVER).ok()?;
        let stream = factory.CreateStream().ok()?;
        stream.InitializeFromMemory(bytes).ok()?;
        let decoder = factory
            .CreateDecoderFromStream(&stream, null(), WICDecodeMetadataCacheOnDemand)
            .ok()?;
        let frame = decoder.GetFrame(0).ok()?;
        let (mut width, mut height) = (0, 0);
        frame.GetSize(&mut width, &mut height).ok()?;
        if !valid_size(width, height) {
            return None;
        }
        let source = WICConvertBitmapSource(&GUID_WICPixelFormat32bppRGBA, &frame).ok()?;
        let len = 8 + (width * height * 4) as usize;
        let mut output = Vec::new();
        output.try_reserve_exact(len).ok()?;
        output.resize(len, 0);
        output[..4].copy_from_slice(&width.to_le_bytes());
        output[4..8].copy_from_slice(&height.to_le_bytes());
        source
            .CopyPixels(null(), width * 4, &mut output[8..])
            .ok()?;
        Some(output)
    }
}

#[tauri::command]
pub async fn decode_image(request: Request<'_>) -> Result<Response, &'static str> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err("IMAGE_INVALID");
    };
    if data.is_empty() || data.len() > MAX_INPUT {
        return Err("IMAGE_INVALID");
    }
    let bytes = data.clone();
    tauri::async_runtime::spawn_blocking(move || decode(&bytes))
        .await
        .map_err(|_| "IMAGE_INVALID")?
        .map(Response::new)
        .ok_or("IMAGE_INVALID")
}

#[cfg(test)]
mod tests {
    use super::*;

    // Little-endian uncompressed RGB TIFF, two pages with independent strips.
    fn tiff() -> Vec<u8> {
        let mut bytes = b"II\x2a\0\x08\0\0\0".to_vec();
        const PAGE_SIZE: u32 = 2 + 10 * 12 + 4 + 6 + 6;
        for page in 0..2 {
            let base = 8 + page * PAGE_SIZE;
            let bits_offset = base + 2 + 10 * 12 + 4;
            bytes.extend_from_slice(&10u16.to_le_bytes());
            for (tag, kind, count, value) in [
                (256u16, 4u16, 1u32, 2u32),
                (257, 4, 1, 1),
                (258, 3, 3, bits_offset),
                (259, 3, 1, 1),
                (262, 3, 1, 2),
                (273, 4, 1, bits_offset + 6),
                (277, 3, 1, 3),
                (278, 4, 1, 1),
                (279, 4, 1, 6),
                (284, 3, 1, 1),
            ] {
                bytes.extend_from_slice(&tag.to_le_bytes());
                bytes.extend_from_slice(&kind.to_le_bytes());
                bytes.extend_from_slice(&count.to_le_bytes());
                bytes.extend_from_slice(&value.to_le_bytes());
            }
            let next = if page == 0 { base + PAGE_SIZE } else { 0 };
            bytes.extend_from_slice(&next.to_le_bytes());
            bytes.extend_from_slice(&[8, 0, 8, 0, 8, 0]);
            if page == 0 {
                bytes.extend_from_slice(&[250, 18, 40, 52, 63, 76]);
            } else {
                bytes.extend_from_slice(&[0; 6]);
            }
        }
        bytes
    }

    #[test]
    fn decodes_only_first_tiff_page_to_rgba() {
        let image = decode(&tiff()).unwrap();
        assert_eq!(image[..8], [2, 0, 0, 0, 1, 0, 0, 0]);
        assert_eq!(image[8..], [250, 18, 40, 255, 52, 63, 76, 255]);
    }

    #[test]
    fn rejects_damaged_images_and_still_decodes_on_the_same_thread() {
        assert!(decode(&[]).is_none());
        assert!(decode(b"invalid").is_none());
        assert!(decode(&tiff()[..20]).is_none());
        assert!(decode(&tiff()).is_some());
    }

    #[test]
    fn validates_size_before_allocating_or_converting() {
        assert!(valid_size(8192, 4096));
        assert!(valid_size(4096, 8192));
        assert!(!valid_size(8192, 4097));
        assert!(!valid_size(8193, 1));
        assert!(!valid_size(0, 1));
        assert!(!valid_size(u32::MAX, u32::MAX));
        let mut large = tiff();
        large[18..22].copy_from_slice(&8193u32.to_le_bytes());
        assert!(decode(&large).is_none());
    }
}
