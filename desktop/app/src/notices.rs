//! One silent notice at a time, for what happens while nobody looks at the panel.
use crate::panel;
use crate::state::{Shared, lock};
use std::sync::Mutex;
use std::thread;
use tauri::{AppHandle, Manager};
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
    ToastNotificationManager::CreateToastNotifierWithId(&identifier(app))?.Show(&toast)?;
    *lock(&LAST) = Some(toast);
    Ok(())
}

/// Takes the last notice away. It is old once the person sees the panel.
pub fn clear(app: &AppHandle) {
    *lock(&LAST) = None;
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
