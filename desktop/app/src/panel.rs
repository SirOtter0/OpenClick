//! The window with the panel. Closing it frees everything that it needs. While the person chooses
//! a target it is only hidden.
use crate::notices;
use crate::state::{Shared, lock};
use engine::model::{self, Area, Spot};
use engine::round::aside;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::channel;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;
use tauri::webview::{NewWindowResponse, PageLoadEvent};
use tauri::{
    AppHandle, Manager, PhysicalPosition, PhysicalSize, Theme, Url, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
};

const NAME: &str = "panel";
/// Pixels at 100 %. The width is that of the extension. With this height nothing on the main
/// screen has to scroll, and a screen of 1080 lines at 150 % still has room for it.
const WIDTH: f64 = 394.0;
const HEIGHT: f64 = 640.0;
const HEIGHTS: (f64, f64) = (360.0, 2000.0);
/// After this time it is shown, even if the page has not loaded.
const LOADED: Duration = Duration::from_secs(3);
/// How long the thread that chooses waits for the window.
const MOVED: Duration = Duration::from_secs(2);

/// Opens the panel or brings it to the front. While the person chooses, it ends that.
pub fn open(app: &AppHandle) {
    let app = app.clone();
    // Windows cannot make a window while it waits for the answer to a message, as after a second
    // start.
    thread::spawn(move || {
        static ONE: Mutex<()> = Mutex::new(());
        let one = lock(&ONE);
        notices::clear(&app);
        let shared = app.state::<Shared>();
        if shared.choosing.load(Ordering::Relaxed) {
            shared.forget();
            return;
        }
        if app.get_webview_window(NAME).is_some() {
            show(&app, true);
            return;
        }
        // Only once. Later it can be hidden because the person chooses a target.
        let shown = Arc::default();
        let made = make(&app, &shown);
        drop(one);
        thread::sleep(LOADED);
        if made.is_ok() && !shown.swap(true, Ordering::Relaxed) {
            show(&app, true);
        }
    });
}

fn make(app: &AppHandle, shown: &Arc<AtomicBool>) -> tauri::Result<WebviewWindow> {
    let shown = shown.clone();
    let window = WebviewWindowBuilder::new(app, NAME, WebviewUrl::App("index.html".into()))
        .title("OpenClick")
        .inner_size(WIDTH, HEIGHT)
        .min_inner_size(WIDTH, HEIGHTS.0)
        .max_inner_size(WIDTH, HEIGHTS.1)
        .maximizable(false)
        .prevent_overflow()
        .center()
        .theme(theme(app))
        .visible(false)
        .browser_accelerator_keys(false)
        .general_autofill_enabled(false)
        .disable_drag_drop_handler()
        .on_navigation(own_page)
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .on_page_load(move |window, load| {
            let loaded = load.event() == PageLoadEvent::Finished;
            if loaded && !shown.swap(true, Ordering::Relaxed) {
                raise(&window);
            }
        });
    window.build()
}

fn own_page(address: &Url) -> bool {
    address.scheme() == "http" && address.host_str() == Some("tauri.localhost")
}

/// Shows the panel in front, or hides it, and comes back when that is done.
pub fn show(app: &AppHandle, shown: bool) {
    let (done, wait) = channel();
    let own = app.clone();
    let asked = app.run_on_main_thread(move || {
        if let Some(window) = own.get_webview_window(NAME) {
            if shown {
                raise(&window);
            } else {
                let _ = window.hide();
            }
        }
        let _ = done.send(());
    });
    if asked.is_ok() {
        let _ = wait.recv_timeout(MOVED);
    }
}

/// On the thread of the windows. `set_focus` of Tauri would press a key when Windows refuses the
/// front, and OpenClick never types.
fn raise(window: &WebviewWindow) {
    let _ = window.show();
    if let Ok(handle) = window.hwnd() {
        clicks::front(handle.0 as isize);
    }
}

/// For the windows that have to stay behind it.
pub fn handle(app: &AppHandle) -> Option<isize> {
    let handle = app.get_webview_window(NAME)?.hwnd().ok()?;
    Some(handle.0 as isize)
}

/// Moves the panel if it covers one of these places of the screen.
pub fn make_room(app: &AppHandle, marks: &[Area]) {
    let Some(window) = app.get_webview_window(NAME) else {
        return;
    };
    let there = || -> tauri::Result<Option<Spot>> {
        let (at, size) = (window.outer_position()?, window.outer_size()?);
        let Some(screen) = window.current_monitor()? else {
            return Ok(None);
        };
        let desk = screen.work_area();
        let area = |at: PhysicalPosition<i32>, size: PhysicalSize<u32>| Area {
            x: at.x,
            y: at.y,
            width: size.width as i32,
            height: size.height as i32,
        };
        let desk = area(desk.position, desk.size);
        Ok(aside(area(at, size), marks, desk))
    };
    if let Ok(Some(spot)) = there() {
        let _ = window.set_position(PhysicalPosition::new(spot.x, spot.y));
    }
}

pub fn focused(app: &AppHandle) -> bool {
    app.get_webview_window(NAME)
        .is_some_and(|window| window.is_focused().unwrap_or(false))
}

/// The one that the person has set, or nothing to follow Windows.
fn theme(app: &AppHandle) -> Option<Theme> {
    let shared = app.state::<Shared>();
    let book = shared.book();
    match book.library()?.theme {
        model::Theme::Auto => None,
        model::Theme::Light => Some(Theme::Light),
        model::Theme::Dark => Some(Theme::Dark),
    }
}

/// The bar with the title has to follow the settings too.
pub fn dress(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(NAME) {
        let _ = window.set_theme(theme(app));
    }
}
