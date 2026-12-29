//! The CTL-472 driver maps the switch nearest the nib to Pan/Scroll.
//! This does not produce a click in WebView2. Read just this switch on
//! the vendor collection, leaving tip, pressure and right click to Ink.
use std::cell::Cell;
use std::mem::{offset_of, size_of};
use tauri::{Emitter, WebviewWindow};
use windows_sys::Win32::{
    Foundation::{HANDLE, HWND, LPARAM, LRESULT, POINT, RECT, WPARAM},
    Graphics::Gdi::ScreenToClient,
    UI::{
        Input::{
            GetRawInputData, GetRawInputDeviceInfoW,
            KeyboardAndMouse::{GetAsyncKeyState, VK_CONTROL},
            RegisterRawInputDevices, RAWINPUTDEVICE, RAWINPUTHEADER, RIDI_DEVICEINFO,
            RID_DEVICE_INFO, RID_INPUT, RIM_TYPEHID,
        },
        Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass},
        WindowsAndMessaging::{
            GetClientRect, GetCursorPos, GetForegroundWindow, WM_ACTIVATEAPP, WM_INPUT,
            WM_NCDESTROY,
        },
    },
};

const PAGE: u16 = 0xff00;
const USAGE: u16 = 10;
const SUBCLASS: usize = 0x504c504e;
const REPORT: usize = 11;

struct Bridge {
    window: WebviewWindow,
    held: Cell<bool>,
}

// An aligned, bounded RAWINPUTHEADER followed by the RAWHID prefix and data.
#[repr(C)]
struct Packet {
    header: RAWINPUTHEADER,
    width: u32,
    count: u32,
    bytes: [u8; REPORT * 64],
}

fn matches_device(handle: HANDLE) -> bool {
    let mut size = size_of::<RID_DEVICE_INFO>() as u32;
    let mut info = RID_DEVICE_INFO {
        cbSize: size,
        ..Default::default()
    };
    // SAFETY: the API fills a sized structure. Read the union only for a HID.
    unsafe {
        if GetRawInputDeviceInfoW(handle, RIDI_DEVICEINFO, (&raw mut info).cast(), &mut size)
            == u32::MAX
            || info.dwType != RIM_TYPEHID
        {
            return false;
        }
        let hid = info.Anonymous.hid;
        hid.dwVendorId == 0x056a
            && hid.dwProductId == 0x037a
            && hid.usUsagePage == PAGE
            && hid.usUsage == USAGE
    }
}

fn transition(held: &Cell<bool>, report: &[u8]) -> Option<bool> {
    // The driver wraps the 10-byte pen packet with one HID report ID.
    if report.len() != REPORT || report[1] != 2 {
        return None;
    }
    let flags = report[2];
    let down = flags & 0x42 == 0x42;
    let was_down = held.replace(down);
    // A click that begins while drawing or erasing stays consumed until release.
    if down == was_down || (down && flags & 0x0d != 0) {
        return None;
    }
    Some(down)
}

fn packet(hwnd: HWND, data: LPARAM, bridge: &Bridge) {
    // SAFETY: WM_INPUT owns this handle for the duration of this callback.
    // The byte count passed to Windows is the full allocation, including alignment.
    unsafe {
        if GetForegroundWindow() != hwnd {
            return;
        }
        let mut raw = Packet {
            header: RAWINPUTHEADER::default(),
            width: 0,
            count: 0,
            bytes: [0; REPORT * 64],
        };
        let mut size = size_of::<Packet>() as u32;
        let read = GetRawInputData(
            data as _,
            RID_INPUT,
            (&raw mut raw).cast(),
            &mut size,
            size_of::<RAWINPUTHEADER>() as u32,
        );
        let len = raw.count as usize * REPORT;
        if read == u32::MAX
            || raw.header.dwType != RIM_TYPEHID
            || raw.width as usize != REPORT
            || len > raw.bytes.len()
            || (read as usize) < offset_of!(Packet, bytes) + len
            || !matches_device(raw.header.hDevice)
        {
            return;
        }
        for report in raw.bytes[..len].as_chunks::<REPORT>().0 {
            let Some(down) = transition(&bridge.held, report) else {
                continue;
            };
            let mut p = POINT::default();
            let mut r = RECT::default();
            if GetCursorPos(&mut p) == 0
                || ScreenToClient(hwnd, &mut p) == 0
                || GetClientRect(hwnd, &mut r) == 0
                || r.right <= 0
                || r.bottom <= 0
            {
                continue;
            }
            let ctrl = GetAsyncKeyState(VK_CONTROL as i32) < 0;
            let nx = f64::from(p.x) / f64::from(r.right);
            let ny = f64::from(p.y) / f64::from(r.bottom);
            let _ = bridge
                .window
                .emit_to("main", "pen-near", (down, ctrl, nx, ny));
        }
    }
}

unsafe extern "system" fn messages(
    hwnd: HWND,
    msg: u32,
    w: WPARAM,
    l: LPARAM,
    id: usize,
    state: usize,
) -> LRESULT {
    // SAFETY: the UI thread owns this pointer from successful installation
    // through WM_NCDESTROY. Always chain to Tauri and Windows for input cleanup.
    let bridge = state as *mut Bridge;
    unsafe {
        match msg {
            WM_INPUT if w == 0 => packet(hwnd, l, &*bridge),
            WM_ACTIVATEAPP if w == 0 => (*bridge).held.set(false),
            WM_NCDESTROY => {
                RemoveWindowSubclass(hwnd, Some(messages), id);
                drop(Box::from_raw(bridge));
            }
            _ => {}
        }
        DefSubclassProc(hwnd, msg, w, l)
    }
}

pub fn attach(window: &WebviewWindow) {
    let Ok(handle) = window.hwnd() else {
        return;
    };
    let hwnd = handle.0;
    let device = RAWINPUTDEVICE {
        usUsagePage: PAGE,
        usUsage: USAGE,
        dwFlags: 0,
        hwndTarget: hwnd,
    };
    let state = Box::into_raw(Box::new(Bridge {
        window: window.clone(),
        held: Cell::new(false),
    }));
    // SAFETY: Tauri setup is on the main window thread. Foreground only,
    // no input sink, no interception of mouse, keyboard or other digitizers.
    unsafe {
        if SetWindowSubclass(hwnd, Some(messages), SUBCLASS, state as usize) == 0 {
            drop(Box::from_raw(state));
            return;
        }
        if RegisterRawInputDevices(&device, 1, size_of::<RAWINPUTDEVICE>() as u32) == 0
            && RemoveWindowSubclass(hwnd, Some(messages), SUBCLASS) != 0
        {
            drop(Box::from_raw(state));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn edges(flags: &[u8]) -> Vec<bool> {
        let state = Cell::new(false);
        flags
            .iter()
            .filter_map(|f| {
                let mut r = [0; REPORT];
                r[1] = 2;
                r[2] = *f;
                transition(&state, &r)
            })
            .collect()
    }

    #[test]
    fn near_switch_emits_only_edges_and_releases_on_proximity_loss() {
        assert_eq!(
            edges(&[0xc0, 0xc2, 0xc2, 0xc3, 0xc0, 0xc2, 0]),
            [true, false, true, false]
        );
    }

    #[test]
    fn tip_far_switch_and_eraser_do_not_trigger_zoom() {
        assert!(!edges(&[0xc1, 0xc3, 0xc2, 0xc0, 0xc4, 0xc6, 0xca, 0]).contains(&true));
        let state = Cell::new(false);
        assert_eq!(transition(&state, &[0, 2]), None);
        assert_eq!(transition(&state, &[0xff; REPORT]), None);
    }
}
