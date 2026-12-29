fn main() {
    let manifest = tauri_build::AppManifest::new().commands(&[
        "export_log",
        "open_project",
        "save_file",
        "decode_image",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
        .expect("TAURI_BUILD_FAILED");
}
