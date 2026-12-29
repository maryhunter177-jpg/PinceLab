use percent_encoding::percent_decode_str;
use std::ffi::OsString;
use std::fs::File;
use std::io::{Read, Seek, Write};
use std::os::windows::ffi::{OsStrExt, OsStringExt};
use std::path::{Path, PathBuf};
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::WebviewWindow;
use tempfile::NamedTempFile;
use windows_sys::Win32::UI::Controls::Dialogs::{
    CommDlgExtendedError, GetOpenFileNameW, GetSaveFileNameW, OFN_EXPLORER, OFN_FILEMUSTEXIST,
    OFN_HIDEREADONLY, OFN_NOCHANGEDIR, OFN_OVERWRITEPROMPT, OFN_PATHMUSTEXIST, OPENFILENAMEW,
};

const MAX_FILE: usize = 448 * 1024 * 1024;
type FileResult<T> = Result<T, &'static str>;

fn extension(name: &str) -> FileResult<&str> {
    if name.encode_utf16().count() > 255
        || name.starts_with('.')
        || name
            .chars()
            .any(|c| c.is_control() || r#"<>:"/\|?*"#.contains(c))
    {
        return Err("NAME_INVALID");
    }
    match name.rsplit_once('.') {
        Some((
            _,
            ext @ ("pincelab" | "png" | "jpg" | "jpeg" | "svg" | "webp" | "bmp" | "tif" | "tiff"),
        )) => Ok(ext),
        _ => Err("NAME_INVALID"),
    }
}

fn aliases(ext: &str) -> &[&str] {
    match ext {
        "jpg" | "jpeg" => &["jpg", "jpeg"],
        "tiff" | "tif" => &["tiff", "tif"],
        _ => &[],
    }
}

fn matches_format(ext: &str, suffix: &str) -> bool {
    suffix.eq_ignore_ascii_case(ext) || aliases(ext).iter().any(|e| suffix.eq_ignore_ascii_case(e))
}

fn choose(window: &WebviewWindow, suggestion: Option<&str>) -> FileResult<Option<PathBuf>> {
    let ext = match suggestion {
        Some(name) => extension(name)?,
        None => "pincelab",
    };
    let patterns = if aliases(ext).is_empty() {
        format!("*.{ext}")
    } else {
        format!("*.{}", aliases(ext).join(";*."))
    };
    let filter = format!("{patterns}\0{patterns}\0\0")
        .encode_utf16()
        .collect::<Vec<_>>();
    let default_ext = format!("{ext}\0").encode_utf16().collect::<Vec<_>>();
    let mut path = vec![0u16; 32_768];
    if let Some(name) = suggestion {
        for (dest, unit) in path.iter_mut().zip(name.encode_utf16()) {
            *dest = unit;
        }
    }
    let mut dialog = OPENFILENAMEW {
        lStructSize: std::mem::size_of::<OPENFILENAMEW>() as u32,
        hwndOwner: window.hwnd().map_err(|_| "DIALOG_FAILED")?.0,
        lpstrFile: path.as_mut_ptr(),
        nMaxFile: path.len() as u32,
        lpstrFilter: filter.as_ptr(),
        nFilterIndex: 1,
        // The legacy dialog may truncate a default extension to three characters.
        lpstrDefExt: if ext.len() > 3 {
            std::ptr::null()
        } else {
            default_ext.as_ptr()
        },
        Flags: OFN_EXPLORER
            | OFN_HIDEREADONLY
            | OFN_NOCHANGEDIR
            | OFN_PATHMUSTEXIST
            | if suggestion.is_some() {
                OFN_OVERWRITEPROMPT
            } else {
                OFN_FILEMUSTEXIST
            },
        ..Default::default()
    };
    let path = loop {
        // SAFETY: all backing buffers outlive the synchronous dialog. The filename
        // buffer has nMaxFile UTF-16 units and is never resized between calls.
        unsafe {
            let ok = if suggestion.is_some() {
                GetSaveFileNameW(&mut dialog)
            } else {
                GetOpenFileNameW(&mut dialog)
            };
            if ok == 0 {
                return if CommDlgExtendedError() == 0 {
                    Ok(None)
                } else {
                    Err("DIALOG_FAILED")
                };
            }
        }
        let end = path.iter().position(|&ch| ch == 0).ok_or("NAME_INVALID")?;
        let mut selected = PathBuf::from(OsString::from_wide(&path[..end]));
        if suggestion.is_none() || selected.extension().is_some() {
            break selected;
        }
        if !selected.set_extension(ext) {
            return Err("NAME_INVALID");
        }
        if !selected.try_exists().map_err(|_| "DIALOG_FAILED")? {
            break selected;
        }
        // Confirm the actual target with the Windows overwrite prompt after
        // completing a name whose extension the user removed.
        let completed = selected.as_os_str().encode_wide().collect::<Vec<_>>();
        if completed.len() >= path.len() {
            return Err("NAME_INVALID");
        }
        path.fill(0);
        path[..completed.len()].copy_from_slice(&completed);
        dialog.lpstrFile = path.as_mut_ptr();
    };
    let suffix = path
        .extension()
        .and_then(|x| x.to_str())
        .ok_or("NAME_INVALID")?;
    if !path.is_absolute()
        || !matches_format(ext, suffix)
        || path
            .file_name()
            .is_none_or(|s| s.to_string_lossy().contains(':'))
    {
        return Err("NAME_INVALID");
    }
    Ok(Some(path))
}

fn filename(path: &Path) -> FileResult<String> {
    path.file_name()
        .and_then(|s| s.to_str())
        .map(str::to_owned)
        .ok_or("NAME_INVALID")
}

fn read_project(path: &Path) -> FileResult<Vec<u8>> {
    let file = File::open(path).map_err(|_| "OPEN_FAILED")?;
    let metadata = file.metadata().map_err(|_| "OPEN_FAILED")?;
    if !metadata.is_file() || metadata.len() > MAX_FILE as u64 {
        return Err("FILE_TOO_LARGE");
    }
    // IPC only: UTF-8 filename, NUL, original file bytes. Never expose the directory.
    let mut bytes = filename(path)?.into_bytes();
    bytes.push(0);
    let prefix = bytes.len();
    bytes.reserve(metadata.len() as usize);
    file.take((MAX_FILE + 1) as u64)
        .read_to_end(&mut bytes)
        .map_err(|_| "OPEN_FAILED")?;
    if bytes.len() == prefix || bytes.len() - prefix > MAX_FILE {
        return Err("FILE_INVALID");
    }
    Ok(bytes)
}

#[tauri::command]
pub async fn open_project(window: WebviewWindow) -> FileResult<Response> {
    tauri::async_runtime::spawn_blocking(move || {
        let data = match choose(&window, None)? {
            Some(path) => read_project(&path)?,
            None => Vec::new(),
        };
        Ok(Response::new(data))
    })
    .await
    .map_err(|_| "OPEN_FAILED")?
}

fn replace(
    path: &Path,
    bytes: &[u8],
    write: impl FnOnce(&mut File, &[u8]) -> std::io::Result<()>,
) -> std::io::Result<()> {
    let existing = path.try_exists()?;
    let mut temp = NamedTempFile::new_in(path.parent().ok_or(std::io::ErrorKind::InvalidInput)?)?;
    let file = temp.as_file_mut();
    write(file, bytes)?;
    file.flush()?;
    file.sync_all()?;
    if file.metadata()?.len() != bytes.len() as u64 {
        return Err(std::io::ErrorKind::InvalidData.into());
    }
    file.rewind()?;
    let mut buffer = [0u8; 32 * 1024];
    for chunk in bytes.chunks(buffer.len()) {
        let actual = &mut buffer[..chunk.len()];
        file.read_exact(actual)?;
        if actual != chunk {
            return Err(std::io::ErrorKind::InvalidData.into());
        }
    }
    if existing {
        temp.persist(path)?;
    } else {
        // Do not replace a file created by another process during our write.
        temp.persist_noclobber(path)?;
    }
    Ok(())
}

#[tauri::command]
pub async fn save_file(window: WebviewWindow, request: Request<'_>) -> FileResult<Option<String>> {
    let suggested = request
        .headers()
        .get("x-filename")
        .and_then(|v| v.to_str().ok())
        .ok_or("NAME_INVALID")?;
    let name = percent_decode_str(suggested)
        .decode_utf8()
        .map_err(|_| "NAME_INVALID")?
        .into_owned();
    extension(&name)?;
    let InvokeBody::Raw(data) = request.body() else {
        return Err("FILE_INVALID");
    };
    if data.is_empty() || data.len() > MAX_FILE {
        return Err("FILE_TOO_LARGE");
    }
    let data = data.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = choose(&window, Some(&name))? else {
            return Ok(None);
        };
        let selected = filename(&path)?;
        replace(&path, &data, |file, bytes| file.write_all(bytes)).map_err(|_| "SAVE_FAILED")?;
        Ok(Some(selected))
    })
    .await
    .map_err(|_| "SAVE_FAILED")?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn denies_paths_and_executable_extensions() {
        for invalid in [
            r"C:\tmp\a.png",
            "../a.pincelab",
            "a.png:doc.svg",
            "a.jpg.exe",
            "a\0.png",
            ".svg",
        ] {
            assert!(extension(invalid).is_err());
        }
        assert_eq!(extension("Ilustração 2.pincelab"), Ok("pincelab"));
    }

    #[test]
    fn accepts_image_extensions_only_within_the_selected_format() {
        for ext in ["jpg", "jpeg", "tif", "tiff", "webp", "bmp", "png", "svg"] {
            let name = format!("Ilustração.{ext}");
            assert_eq!(extension(&name), Ok(ext));
            assert!(matches_format(ext, &ext.to_uppercase()));
            assert!(!matches_format(ext, "exe"));
            assert!(!matches_format(ext, "pincelab"));
        }
        assert!(matches_format("jpg", "JPEG"));
        assert!(matches_format("jpeg", "jpg"));
        assert!(matches_format("tiff", "TIF"));
        assert!(matches_format("tif", "tiff"));
        assert!(!matches_format("tiff", "jpeg"));
        assert!(!matches_format("webp", "png"));
    }

    #[test]
    fn failed_or_corrupted_write_preserves_original() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Cópia artística.pincelab");
        std::fs::write(&path, b"first").unwrap();
        let failed = replace(&path, b"second", |f, _| {
            f.write_all(b"part")?;
            Err(std::io::ErrorKind::StorageFull.into())
        });
        assert!(failed.is_err());
        assert!(replace(&path, b"second", |f, _| f.write_all(b"broken")).is_err());
        assert_eq!(std::fs::read(&path).unwrap(), b"first");
        replace(&path, b"second", |f, bytes| f.write_all(bytes)).unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), b"second");
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn open_returns_only_the_filename_and_original_bytes() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Ilustração 2.v3.pincelab");
        std::fs::write(&path, b"{}").unwrap();
        assert_eq!(
            read_project(&path).unwrap(),
            "Ilustração 2.v3.pincelab\0{}".as_bytes()
        );
        std::fs::write(&path, b"").unwrap();
        assert_eq!(read_project(&path), Err("FILE_INVALID"));
    }

    #[test]
    fn new_destination_created_while_writing_is_not_overwritten() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("projeto.pincelab");
        let output = replace(&path, b"our work", |f, bytes| {
            std::fs::write(&path, b"other work")?;
            f.write_all(bytes)
        });
        assert!(output.is_err());
        assert_eq!(std::fs::read(&path).unwrap(), b"other work");
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }
}
