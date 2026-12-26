//! OpenClick for Windows. The panel can be closed while the thread that clicks goes on. The icon
//! next to the clock, the shortcut and a second start bring it back or stop it.
#![windows_subsystem = "windows"]
#![forbid(unsafe_code)]

mod ask;
mod commands;
mod keys;
mod notices;
mod panel;
mod state;
mod tray;

use engine::store::Store;
use state::Shared;
use std::error::Error;
use std::sync::mpsc::channel;
use std::thread;
use tauri::{App, Manager, RunEvent, WindowEvent};
use tray::Tray;

fn main() {
    tauri::Builder::default()
        // The first one, so that a second program ends before it does anything else.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            panel::open(app);
        }))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            commands::load,
            commands::save,
            commands::status,
            commands::pick,
            commands::attempt,
            commands::answer,
            commands::act,
            commands::listen,
            commands::shortcut,
            commands::recover,
        ])
        .on_window_event(|window, event| {
            // Nobody is left to answer or to press new keys.
            if let WindowEvent::Destroyed = event {
                window.state::<Shared>().forget();
                let app = window.app_handle().clone();
                // This is the thread of the windows, and somebody may be waiting for it.
                thread::spawn(move || keys::listen(&app, false));
            }
        })
        .setup(setup)
        .build(tauri::generate_context!())
        .expect("Windows gives what a program needs")
        .run(|app, event| match event {
            // The panel was closed. Without a run or a shortcut that turns the clicks on, there
            // is nothing left to do.
            RunEvent::ExitRequested {
                code: None, api, ..
            } => {
                let shared = app.state::<Shared>();
                if shared.active() || shared.waits_for().is_some() {
                    api.prevent_exit();
                    notices::closed(app);
                }
            }
            RunEvent::Exit => notices::clear(app),
            _ => {}
        });
}

fn setup(app: &mut App) -> Result<(), Box<dyn Error>> {
    clicks::full_speed();
    let (send, events) = channel();
    let folder = app.path().app_config_dir()?;
    app.manage(Shared::new(Store::new(folder), send));
    let app = app.handle();
    keys::ask(app);
    let tray = Tray::new(app)?;
    let own = app.clone();
    thread::spawn(move || tray.follow(&own, &events));
    panel::open(app);
    Ok(())
}
