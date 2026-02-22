mod agents;
mod speech;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .invoke_handler(tauri::generate_handler![
      speech::request_speech_permission,
      speech::start_listening,
      speech::stop_listening,
      agents::call_anthropic,
    ])
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
