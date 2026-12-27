//! One silent notice at a time, for what happens while nobody looks at the panel.
use crate::panel;
use crate::state::{Shared, lock};
use std::sync::Mutex;
use std::thread;
use tauri::{AppHandle, Manager};
use windows::ApplicationModel::Package;
use windows::Data::Xml::Dom::XmlDocument;
use windows::Foundation::TypedEventHandler;
use windows::UI::Notifications::{ToastNotification, ToastNotificationManager};
use windows::core::{HSTRING, Result};

/// A new notice takes the place of the one with the same name.
const NAME: &str = "run";
/// The last one, because Windows tells about a click on it only while somebody holds on to it. That
/// is a click on the notice as it comes up. In its list of old ones a click only takes it away.
static LAST: Mutex<Option<ToastNotification>> = Mutex::new(None);

/// Says it unless the person is looking at the panel, which says the same.
pub fn show(app: &AppHandle, text: &str) {
    if !panel::focused(app) {
        // Without an installation Windows does not know the program and shows nothing.
        let _ = tell(app, text);
    }
}

fn tell(app: &AppHandle, text: &str) -> Result<()> {
    let safe = text.replace('&', "&amp;").replace('<', "&lt;");
    let content = XmlDocument::new()?;
    content.LoadXml(&HSTRING::from(format!(
        "<toast><visual><binding template=\"ToastGeneric\"><text>{safe}</text></binding></visual>\
         <audio silent=\"true\"/></toast>"
    )))?;
    let toast = ToastNotification::CreateToastNotification(&content)?;
    toast.SetTag(&HSTRING::from(NAME))?;
    toast.SetGroup(&HSTRING::from(NAME))?;
    let own = app.clone();
    toast.Activated(&TypedEventHandler::new(move |_, _| {
        panel::open(&own);
        Ok(())
    }))?;
    let notifier = match identifier(app) {
        Some(own) => ToastNotificationManager::CreateToastNotifierWithId(&own),
        None => ToastNotificationManager::CreateToastNotifier(),
    };
    notifier?.Show(&toast)?;
    *lock(&LAST) = Some(toast);
    Ok(())
}

/// Takes the last notice away. It is old once the person sees the panel.
pub fn clear(app: &AppHandle) {
    *lock(&LAST) = None;
    let name = HSTRING::from(NAME);
    let _ = ToastNotificationManager::History().and_then(|history| match identifier(app) {
        Some(own) => history.RemoveGroupedTagWithId(&name, &name, &own),
        None => history.RemoveGroupedTag(&name, &name),
    });
}

/// The installer gives the same one to the entry in the Start menu. A program from a package has
/// none: there Windows knows by itself who says something, and refuses any other name.
fn identifier(app: &AppHandle) -> Option<HSTRING> {
    let packaged = Package::Current().is_ok();
    (!packaged).then(|| HSTRING::from(app.config().identifier.as_str()))
}

/// The first time that the panel is closed and OpenClick stays, because Windows may tuck the icon
/// away. Once while it clicks, and once while it waits for its shortcut.
pub fn closed(app: &AppHandle) {
    let app = app.clone();
    thread::spawn(move || {
        let shared = app.state::<Shared>();
        let told = shared.book().library().map(|library| library.told);
        let (clicking, words) = (shared.active(), shared.words());
        let with = |text, keys: &str| words.say(text).replace("{keys}", &words.keys(keys));
        let mut text = match told {
            Some(told) if clicking && !told.clicking => words.say("closed").to_owned(),
            Some(told) if !clicking && !told.waiting => words.say("waits").to_owned(),
            _ => return,
        };
        if clicking && shared.can_stop_with_keys() {
            text = format!("{text} {}", with("closed.keys", &shared.keys().stop));
        } else if let Some(keys) = shared.waits_for().filter(|_| !clicking) {
            text = format!("{text} {}", with("waits.keys", &keys));
        }
        show(&app, &text);
        let _ = shared.book().change(|library| {
            let told = &mut library.told;
            *(if clicking {
                &mut told.clicking
            } else {
                &mut told.waiting
            }) = true;
        });
    });
}
