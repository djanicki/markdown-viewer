use std::{
    path::{Path, PathBuf},
    sync::Mutex,
};

use serde::Serialize;
use tauri::{Emitter, Manager, State};

#[derive(Default)]
struct PendingFile {
    path: Mutex<Option<PathBuf>>,
}

impl PendingFile {
    fn new(path: Option<PathBuf>) -> Self {
        Self {
            path: Mutex::new(path),
        }
    }

    fn set(&self, path: PathBuf) {
        *self.path.lock().expect("pending file state poisoned") = Some(path);
    }

    fn read(&self) -> Result<Option<MarkdownFile>, String> {
        let mut pending = self.path.lock().expect("pending file state poisoned");
        let Some(path) = pending.as_ref() else {
            return Ok(None);
        };

        // Keep the path available if reading fails so a later attempt can retry.
        let file = read_markdown_file(path)?;
        *pending = None;
        Ok(Some(file))
    }
}

#[derive(Serialize)]
struct MarkdownFile {
    name: String,
    text: String,
}

fn first_cli_file_path() -> Option<PathBuf> {
    std::env::args_os()
        .skip(1)
        .map(PathBuf::from)
        .find(|path| path.is_file())
}

fn read_markdown_file(path: &Path) -> Result<MarkdownFile, String> {
    let text = std::fs::read_to_string(path)
        .map_err(|err| format!("Could not read {}: {err}", path.display()))?;
    let name = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("Document")
        .to_string();

    Ok(MarkdownFile { name, text })
}

#[tauri::command]
fn open_pending_file(pending_file: State<'_, PendingFile>) -> Result<Option<MarkdownFile>, String> {
    pending_file.read()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(PendingFile::new(first_cli_file_path()))
        .invoke_handler(tauri::generate_handler![open_pending_file])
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
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app_handle, event| {
            if let tauri::RunEvent::Opened { urls } = event {
                if let Some(path) = urls.iter().find_map(|url| url.to_file_path().ok()) {
                    app_handle.state::<PendingFile>().set(path);
                    let _ = app_handle.emit("markdown-file-open-requested", ());
                }
            }
        });
}
