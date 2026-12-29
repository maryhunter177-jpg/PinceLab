use serde_json::value::RawValue;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::Manager;
use tempfile::NamedTempFile;

const MAX_LOG_BYTES: usize = 16 * 1024 * 1024;

#[tauri::command]
pub async fn export_log(app: tauri::AppHandle, payload: String) -> Result<String, String> {
    let downloads = app.path().download_dir().map_err(|_| "DOWNLOADS_MISSING")?;
    tauri::async_runtime::spawn_blocking(move || {
        let timestamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis();
        write_log(&downloads, &payload, timestamp)
            .map(|path| path.to_string_lossy().into_owned())
            .map_err(String::from)
    })
    .await
    .map_err(|_| "EXPORT_FAILED")?
}

fn write_log(dir: &Path, payload: &str, timestamp: u128) -> Result<PathBuf, &'static str> {
    if payload.len() > MAX_LOG_BYTES {
        return Err("LOG_TOO_LARGE");
    }
    // Validate in place, without allocating a second tree of high-frequency samples.
    let json = serde_json::from_str::<&RawValue>(payload).map_err(|_| "LOG_INVALID")?;
    if !json.get().starts_with('{') {
        return Err("LOG_INVALID");
    }

    let mut staging = NamedTempFile::new_in(dir).map_err(|_| "EXPORT_FAILED")?;
    staging
        .write_all(payload.as_bytes())
        .and_then(|_| staging.flush())
        .and_then(|_| staging.as_file().sync_all())
        .map_err(|_| "EXPORT_FAILED")?;

    // The webview never supplies a path. Concurrent exports cannot replace a user file.
    for suffix in 0..1000 {
        let path = dir.join(format!("diagnostico-caneta-{timestamp}-{suffix}.json"));
        match staging.persist_noclobber(&path) {
            Ok(_) => return Ok(path),
            Err(err) if err.error.kind() == ErrorKind::AlreadyExists => staging = err.file,
            Err(_) => return Err("EXPORT_FAILED"),
        }
    }
    Err("EXPORT_FAILED")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn preserves_bytes_and_existing_exports_in_unicode_directories() {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join("Ilustração e ação");
        fs::create_dir(&folder).unwrap();
        let first = write_log(&folder, r#"{"pressão":0.24}"#, 42).unwrap();
        let second = write_log(&folder, r#"{"pressão":0.90}"#, 42).unwrap();
        assert_ne!(first, second);
        assert_eq!(fs::read_to_string(first).unwrap(), r#"{"pressão":0.24}"#);
        assert_eq!(fs::read_to_string(second).unwrap(), r#"{"pressão":0.90}"#);
        assert_eq!(fs::read_dir(&folder).unwrap().count(), 2);
    }

    #[test]
    fn rejects_malformed_or_excessive_logs_without_creating_files() {
        let dir = tempfile::tempdir().unwrap();
        for invalid in ["", "[1]", "{", "false", "{} {}", r#"{"x":}"#] {
            assert_eq!(write_log(dir.path(), invalid, 0), Err("LOG_INVALID"));
        }
        let oversized = " ".repeat(MAX_LOG_BYTES + 1);
        assert_eq!(write_log(dir.path(), &oversized, 0), Err("LOG_TOO_LARGE"));
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 0);
    }

    #[test]
    fn fails_cleanly_when_the_directory_is_unavailable() {
        let dir = tempfile::tempdir().unwrap();
        let missing = dir.path().join("missing");
        assert_eq!(write_log(&missing, "{}", 1), Err("EXPORT_FAILED"));
        assert!(!missing.exists());
    }
}
