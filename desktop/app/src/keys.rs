//! The shortcuts that work in every program. Windows tells only about these keys, and OpenClick
//! hears nothing else of the keyboard.
use crate::ask::{self, Wish};
use crate::panel;
use crate::state::{Shared, lock};
use serde::Serialize;
use std::thread;
use tauri::{AppHandle, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Which {
    Stop,
    Toggle,
}

/// Asks Windows for the saved shortcuts, and notes the ones that another program has.
pub fn ask(app: &AppHandle) {
    let shared = app.state::<Shared>();
    let keys = shared.keys();
    let shortcuts = app.global_shortcut();
    let _ = shortcuts.unregister_all();
    let wanted = [(Which::Stop, Some(keys.stop)), (Which::Toggle, keys.toggle)];
    let taken = wanted
        .into_iter()
        .filter_map(|(which, keys)| Some((which, keys?)))
        .filter(|(which, keys)| {
            let which = *which;
            let asked = shortcuts.on_shortcut(keys.as_str(), move |app, _, event| {
                if event.state == ShortcutState::Pressed {
                    pressed(app, which);
                }
            });
            asked.is_err()
        })
        .map(|(which, _)| which)
        .collect();
    *lock(&shared.taken) = taken;
    // The menu names the keys.
    shared.changed();
}

fn pressed(app: &AppHandle, which: Which) {
    if which == Which::Stop {
        app.state::<Shared>().stop();
        return;
    }
    // It may have to ask other programs, and this is the thread of the windows.
    let app = app.clone();
    thread::spawn(move || toggle(&app));
}

/// Starts, pauses or resumes. When there is something to ask, the panel opens.
pub fn toggle(app: &AppHandle) {
    let shared = app.state::<Shared>();
    let status = shared.status().filter(|status| status.active());
    let wish = match status {
        Some(status) if status.paused() => Wish::Resume,
        Some(_) => return shared.runner.pause(),
        None => Wish::Start,
    };
    if !ask::straight(app, wish) {
        panel::open(app);
    }
}
