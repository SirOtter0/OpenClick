//! The shortcuts that work in every program. Windows tells only about these keys. While OpenClick
//! clicks where the pointer is, it also asks whether Control, Shift, Alt or the Windows key is
//! down, see `clicks/src/cursor.rs`. It hears nothing else of the keyboard.
use crate::ask::{self, Wish};
use crate::panel;
use crate::state::{Shared, lock};
use engine::model::{At, Fault, Keys};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use tauri::{AppHandle, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Which {
    Stop,
    Toggle,
}

/// The person presses new keys in the panel.
static LISTENING: AtomicBool = AtomicBool::new(false);
/// One change after another, or two of them would leave a mixture.
static ONE: Mutex<()> = Mutex::new(());

/// Asks Windows for the saved shortcuts, and notes the ones that another program has.
pub fn ask(app: &AppHandle) {
    let _one = lock(&ONE);
    register(app, app.state::<Shared>().keys());
}

/// Meanwhile the shortcuts do nothing, or the panel would not see their keys. It waits for the
/// thread of the windows.
pub fn listen(app: &AppHandle, on: bool) {
    let _one = lock(&ONE);
    if LISTENING.swap(on, Ordering::Relaxed) == on {
        return;
    }
    if on {
        let _ = app.global_shortcut().unregister_all();
    } else {
        register(app, app.state::<Shared>().keys());
    }
}

/// New keys for one of them, or none. The old ones stay if another program has the new ones or if
/// they cannot be saved.
pub fn change(app: &AppHandle, which: Which, new: Option<String>) -> Result<(), Fault> {
    let shared = app.state::<Shared>();
    let _one = lock(&ONE);
    let old = shared.keys();
    let mut keys = old.clone();
    match which {
        Which::Stop => keys.stop = new.ok_or(Fault::Invalid)?,
        Which::Toggle => keys.toggle = new,
    }
    keys.check()?;
    LISTENING.store(false, Ordering::Relaxed);
    register(app, keys.clone());
    let changed = if lock(&shared.taken).contains(&which) {
        Err(Fault::Taken)
    } else {
        shared.book().change(|library| library.keys = keys)
    };
    if changed.is_err() {
        register(app, old);
    }
    changed
}

fn register(app: &AppHandle, keys: Keys) {
    let shared = app.state::<Shared>();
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

/// Starts, pauses or resumes. The clicks at the pointer it turns on and off. When there is
/// something to ask, the panel opens.
pub fn toggle(app: &AppHandle) {
    let shared = app.state::<Shared>();
    let status = shared.status().filter(|status| status.active());
    let wish = match status {
        Some(status) if status.paused() => Wish::Resume,
        Some(status) if status.at == At::Pointer => return shared.stop(),
        Some(_) => return shared.runner.pause(),
        None => Wish::Start,
    };
    if !ask::straight(app, wish) {
        panel::open(app);
    }
}
