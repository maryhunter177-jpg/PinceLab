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
const MAX_IMAGE: usize = 128 * 1024 * 1024;
const IMAGES: &str = "*.jpg;*.jpeg;*.jfif;*.jpe;*.png;*.apng;*.webp;*.gif;*.bmp;*.ico;*.avif;*.svg;*.psd;*.kra;*.ora;*.tif;*.tiff;*.heic;*.heif;*.tga;*.targa;*.qoi;*.ppm;*.pgm;*.pbm;*.pnm";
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

enum Picker<'a> {
    Open { all_files: &'a str, images: &'a str },
    Save(&'a str),
}

fn open_filter(all_files: &str, images: &str) -> FileResult<String> {
    if [all_files, images]
        .iter()
        .any(|s| s.is_empty() || s.len() > 128 || s.contains('\0'))
    {
        return Err("DIALOG_FAILED");
    }
    Ok(format!(
        "{all_files} (*.*)\0*.*\0{images}\0{IMAGES}\0*.pincelab\0*.pincelab\0\0"
    ))
}

fn choose(window: &WebviewWindow, picker: Picker<'_>) -> FileResult<Option<PathBuf>> {
    let (suggestion, ext, filter) = match picker {
        Picker::Open { all_files, images } => (None, "", open_filter(all_files, images)?),
        Picker::Save(name) => {
            let ext = extension(name)?;
            let patterns = if aliases(ext).is_empty() {
                format!("*.{ext}")
            } else {
                format!("*.{}", aliases(ext).join(";*."))
            };
            (Some(name), ext, format!("{patterns}\0{patterns}\0\0"))
        }
    };
    let filter = filter.encode_utf16().collect::<Vec<_>>();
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
        lpstrDefExt: if suggestion.is_none() || ext.len() > 3 {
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
    if !path.is_absolute()
        || (suggestion.is_some()
            && !path
                .extension()
                .and_then(|x| x.to_str())
                .is_some_and(|s| matches_format(ext, s)))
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

fn read_document(path: &Path) -> FileResult<Vec<u8>> {
    let project = path
        .extension()
        .is_some_and(|s| s.eq_ignore_ascii_case("pincelab"));
    let limit = if project { MAX_FILE } else { MAX_IMAGE };
    let file = File::open(path).map_err(|_| "OPEN_FAILED")?;
    let metadata = file.metadata().map_err(|_| "OPEN_FAILED")?;
    if !metadata.is_file() || metadata.len() == 0 {
        return Err("FILE_INVALID");
    }
    if metadata.len() > limit as u64 {
        return Err(if project {
            "FILE_TOO_LARGE"
        } else {
            "IMAGE_LIMIT"
        });
    }
    // IPC only: UTF-8 filename, NUL, original file bytes. Never expose the directory.
    let mut bytes = filename(path)?.into_bytes();
    bytes.push(0);
    let prefix = bytes.len();
    bytes
        .try_reserve_exact(metadata.len() as usize + 1)
        .map_err(|_| "FILE_TOO_LARGE")?;
    file.take((metadata.len() + 1).min((limit + 1) as u64))
        .read_to_end(&mut bytes)
        .map_err(|_| "OPEN_FAILED")?;
    if bytes.len() - prefix != metadata.len() as usize {
        return Err("FILE_INVALID");
    }
    Ok(bytes)
}

#[tauri::command]
pub async fn open_project(
    window: WebviewWindow,
    all_files: String,
    images: String,
) -> FileResult<Response> {
    tauri::async_runtime::spawn_blocking(move || {
        let data = match choose(
            &window,
            Picker::Open {
                all_files: &all_files,
                images: &images,
            },
        )? {
            Some(path) => read_document(&path)?,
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
        let Some(path) = choose(&window, Picker::Save(&name))? else {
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
            read_document(&path).unwrap(),
            "Ilustração 2.v3.pincelab\0{}".as_bytes()
        );
        std::fs::write(&path, b"").unwrap();
        assert_eq!(read_document(&path), Err("FILE_INVALID"));
    }

    #[test]
    fn opens_binary_images_with_an_unrestricted_first_filter() {
        let filter = open_filter("Todos os arquivos", "Imagens").unwrap();
        assert!(filter.starts_with("Todos os arquivos (*.*)\0*.*\0Imagens\0"));
        assert!(filter.contains("*.jpg;") && filter.contains("*.png;"));
        assert!(filter.ends_with("\0*.pincelab\0\0"));
        assert!(open_filter("x\0*.exe", "Imagens").is_err());
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Desenho.JPG");
        std::fs::write(&path, [255, 216, 0, 128]).unwrap();
        assert_eq!(
            read_document(&path).unwrap(),
            b"Desenho.JPG\0\xff\xd8\0\x80"
        );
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
