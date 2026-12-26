//! One silent notice at a time, for what happens while nobody looks at the panel.
use crate::panel;
use crate::state::Shared;
use std::env::current_exe;
use std::thread;
use tauri::{AppHandle, Manager, Url};
use windows::Data::Xml::Dom::XmlDocument;
use windows::UI::Notifications::{ToastNotification, ToastNotificationManager};
use windows::core::{HSTRING, Result};

/// A new notice takes the place of the one with the same name.
const NAME: &str = "run";

/// Says it unless the person is looking at the panel, which says the same.
pub fn show(app: &AppHandle, text: &str) {
    if !panel::focused(app) {
        // Without an installation Windows does not know the program and shows nothing.
        let _ = tell(app, text);
    }
}

fn tell(app: &AppHandle, text: &str) -> Result<()> {
    // A click on the notice starts OpenClick once more, and that opens the panel. Windows would not
    // tell the program that is running about a click in its list of notices.
    let own = current_exe()
        .ok()
        .and_then(|file| Url::from_file_path(file).ok())
        .map(|address| safe(address.as_str()))
        .unwrap_or_default();
    let text = safe(text);
    let content = XmlDocument::new()?;
    content.LoadXml(&HSTRING::from(format!(
        "<toast activationType=\"protocol\" launch=\"{own}\"><visual>\
         <binding template=\"ToastGeneric\"><text>{text}</text></binding></visual>\
         <audio silent=\"true\"/></toast>"
    )))?;
    let toast = ToastNotification::CreateToastNotification(&content)?;
    toast.SetTag(&HSTRING::from(NAME))?;
    toast.SetGroup(&HSTRING::from(NAME))?;
    ToastNotificationManager::CreateToastNotifierWithId(&identifier(app))?.Show(&toast)
}

/// Text inside of XML.
fn safe(text: &str) -> String {
    text.replace('&', "&amp;").replace('<', "&lt;")
}

/// Takes the last notice away. It is old once the person sees the panel.
pub fn clear(app: &AppHandle) {
    let name = HSTRING::from(NAME);
    let _ = ToastNotificationManager::History()
        .and_then(|history| history.RemoveGroupedTagWithId(&name, &name, &identifier(app)));
}

/// The installer gives the same one to the entry in the Start menu.
fn identifier(app: &AppHandle) -> HSTRING {
    HSTRING::from(app.config().identifier.as_str())
}

/// The first time that the panel is closed during a run, because Windows may tuck the icon away.
pub fn closed(app: &AppHandle) {
    let app = app.clone();
    thread::spawn(move || {
        let shared = app.state::<Shared>();
        let told = shared.book().library().is_none_or(|library| library.told);
        if told {
            return;
        }
        let words = shared.words();
        let mut text = words.say("closed").to_owned();
        if shared.can_stop_with_keys() {
            let keys = words.keys(&shared.keys().stop);
            text = format!(
                "{text} {}",
                words.say("closed.keys").replace("{keys}", &keys)
            );
        }
        show(&app, &text);
        let _ = shared.book().change(|library| library.told = true);
    });
}
