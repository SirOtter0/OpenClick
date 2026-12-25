//! Throwaway: a panel that opens and closes while the program stays. See check.mjs.
#![windows_subsystem = "windows"]
use std::io::Write;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

fn note(text: &str) {
    let Ok(file) = std::env::var("SHELL_LOG") else {
        return;
    };
    if let Ok(mut file) = std::fs::OpenOptions::new()
        .append(true)
        .create(true)
        .open(file)
    {
        let _ = writeln!(file, "{text}");
    }
}

#[tauri::command]
fn ping() -> &'static str {
    "pong"
}

#[tauri::command]
fn tell(text: String) {
    note(&text);
}

fn show(app: &AppHandle) {
    if let Some(panel) = app.get_webview_window("panel") {
        let _ = panel.set_focus();
        return;
    }
    let made = WebviewWindowBuilder::new(app, "panel", WebviewUrl::App("index.html".into()))
        .title("OpenClick shell check")
        .inner_size(394.0, 600.0)
        .resizable(false)
        .build();
    note(&format!("panel {}", made.is_ok()));
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            note("again");
            // A window made inside this callback would block the program that called.
            let app = app.clone();
            std::thread::spawn(move || show(&app));
        }))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .invoke_handler(tauri::generate_handler![ping, tell])
        .setup(|app| {
            let exit = MenuItem::with_id(app, "exit", "Exit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&exit])?;
            TrayIconBuilder::with_id("state")
                .icon(app.default_window_icon().ok_or("icon")?.clone())
                .tooltip("OpenClick shell check")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, _| app.exit(0))
                .build(app)?;
            let asked = app
                .global_shortcut()
                .on_shortcut("Ctrl+Shift+F8", |_, _, event| {
                    if event.state == ShortcutState::Pressed {
                        note("shortcut");
                    }
                });
            note(&format!("register {asked:?}"));
            show(app.handle());
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("app")
        .run(|_, event| {
            if let RunEvent::ExitRequested { code, api, .. } = event {
                note(&format!("exit requested {code:?}"));
                if code.is_none() {
                    api.prevent_exit();
                }
            }
        });
}
