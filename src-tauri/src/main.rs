#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod commands;
mod decode;
mod files;
mod pen;

use tauri::Manager;

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let window = app.get_webview_window("main").ok_or("WINDOW_MISSING")?;
            window.set_title(&app.package_info().name)?;
            pen::attach(&window);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::export_log,
            decode::decode_image,
            files::open_project,
            files::save_file
        ])
        .run(tauri::generate_context!())
        .expect("STARTUP_FAILED");
}
