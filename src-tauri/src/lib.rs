use std::{
    path::{Path, PathBuf},
    process::Command,
    sync::Mutex,
};

use serde::Serialize;
use tauri::{
    menu::{Menu, MenuItem, HELP_SUBMENU_ID},
    AppHandle, Emitter, Manager, Runtime, State,
};
use tauri_plugin_opener::OpenerExt;

const LICENSE_TEXT: &str = include_str!("../../LICENSE");
const GITHUB_REPOSITORY_URL: &str = "https://github.com/djanicki/markdown-viewer";

#[cfg(target_os = "macos")]
fn open_github_repository() -> std::io::Result<()> {
    Command::new("open")
        .arg(GITHUB_REPOSITORY_URL)
        .spawn()
        .map(|_| ())
}

#[cfg(target_os = "windows")]
fn open_github_repository() -> std::io::Result<()> {
    Command::new("cmd")
        .args(["/C", "start", "", GITHUB_REPOSITORY_URL])
        .spawn()
        .map(|_| ())
}

#[cfg(all(unix, not(target_os = "macos")))]
fn open_github_repository() -> std::io::Result<()> {
    Command::new("xdg-open")
        .arg(GITHUB_REPOSITORY_URL)
        .spawn()
        .map(|_| ())
}

#[derive(Default)]
struct PendingFile {
    path: Mutex<Option<PathBuf>>,
    current_path: Mutex<Option<PathBuf>>,
}

impl PendingFile {
    fn new(path: Option<PathBuf>) -> Self {
        Self {
            path: Mutex::new(path),
            current_path: Mutex::new(None),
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
        let file = self.read_path(path.clone())?;
        *pending = None;
        Ok(Some(file))
    }

    fn read_path(&self, path: PathBuf) -> Result<MarkdownFile, String> {
        let path = std::fs::canonicalize(&path)
            .map_err(|error| format!("Could not open {}: {error}", path.display()))?;
        let file = read_markdown_file(&path)?;
        *self
            .current_path
            .lock()
            .expect("current file state poisoned") = Some(path);
        Ok(file)
    }

    fn resolve_relative_path(&self, link: &str) -> Result<PathBuf, String> {
        let current_path = self
            .current_path
            .lock()
            .expect("current file state poisoned")
            .clone()
            .ok_or_else(|| "Could not resolve link without an open file.".to_string())?;
        let parent = current_path
            .parent()
            .ok_or_else(|| "Could not resolve link from the current file.".to_string())?;
        let relative_path = Path::new(link);
        if relative_path.is_absolute() {
            return Err("Only relative file links are supported.".to_string());
        }

        Ok(parent.join(relative_path))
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

#[cfg(target_os = "windows")]
fn second_instance_file_path(args: Vec<String>, working_directory: String) -> Option<PathBuf> {
    let working_directory = PathBuf::from(working_directory);

    args.into_iter()
        .skip(1)
        .map(PathBuf::from)
        .map(|path| {
            if path.is_absolute() {
                path
            } else {
                working_directory.join(path)
            }
        })
        .find(|path| path.is_file())
}

fn request_file_open<R: Runtime>(app_handle: &AppHandle<R>, path: PathBuf) {
    app_handle.state::<PendingFile>().set(path);
    let _ = app_handle.emit("markdown-file-open-requested", ());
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

#[tauri::command]
fn open_markdown_file(
    path: String,
    pending_file: State<'_, PendingFile>,
) -> Result<MarkdownFile, String> {
    pending_file.read_path(PathBuf::from(path))
}

#[tauri::command]
fn open_local_link(
    relative_path: String,
    app: AppHandle,
    pending_file: State<'_, PendingFile>,
) -> Result<Option<MarkdownFile>, String> {
    let path = pending_file.resolve_relative_path(&relative_path)?;
    let path = std::fs::canonicalize(&path)
        .map_err(|error| format!("Could not open {}: {error}", path.display()))?;
    let is_markdown = path
        .extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|extension| {
            extension.eq_ignore_ascii_case("md")
                || extension.eq_ignore_ascii_case("markdown")
                || extension.eq_ignore_ascii_case("txt")
        });

    if is_markdown {
        return pending_file.read_path(path).map(Some);
    }

    app.opener()
        .open_path(path.to_string_lossy().into_owned(), None::<&str>)
        .map_err(|error| error.to_string())?;
    Ok(None)
}

#[tauri::command]
fn get_license_text() -> &'static str {
    LICENSE_TEXT
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(PendingFile::new(first_cli_file_path()))
        .invoke_handler(tauri::generate_handler![
            open_pending_file,
            open_markdown_file,
            open_local_link,
            get_license_text
        ]);

    #[cfg(target_os = "windows")]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
        if let Some(path) = second_instance_file_path(args, cwd) {
            request_file_open(app, path);
        }

        if let Some(window) = app.get_webview_window("main") {
            let _ = window.set_focus();
        }
    }));

    builder
        .setup(|app| {
            let find_item = MenuItem::with_id(app, "find", "Find...", true, Some("CmdOrCtrl+F"))?;
            let license_item = MenuItem::with_id(app, "license", "License", true, None::<&str>)?;
            let repository_item = MenuItem::with_id(
                app,
                "github-repository",
                "GitHub Repository",
                true,
                None::<&str>,
            )?;
            let menu = Menu::default(app.handle())?;
            let edit_menu = menu
                .items()?
                .into_iter()
                .find_map(|item| {
                    let submenu = item.as_submenu()?;
                    (submenu.text().ok().as_deref() == Some("Edit")).then(|| submenu.clone())
                })
                .ok_or_else(|| std::io::Error::other("Default Edit menu is missing"))?;
            let help_menu = menu
                .get(HELP_SUBMENU_ID)
                .and_then(|item| item.as_submenu().cloned())
                .ok_or_else(|| std::io::Error::other("Default Help menu is missing"))?;
            edit_menu.append(&find_item)?;
            help_menu.append(&license_item)?;
            help_menu.append(&repository_item)?;
            app.set_menu(menu)?;

            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .on_menu_event(|app, event| {
            if event.id() == "find" {
                let _ = app.emit("show-find", ());
            } else if event.id() == "license" {
                let _ = app.emit("show-license", ());
            } else if event.id() == "github-repository" {
                if let Err(error) = open_github_repository() {
                    log::error!("Could not open GitHub repository: {error}");
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app_handle, _event| {
            #[cfg(any(target_os = "macos", target_os = "ios", target_os = "android"))]
            if let tauri::RunEvent::Opened { urls } = _event {
                if let Some(path) = urls.iter().find_map(|url| url.to_file_path().ok()) {
                    request_file_open(app_handle, path);
                }
            }
        });
}
