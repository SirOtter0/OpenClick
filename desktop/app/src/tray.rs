//! The icon next to the clock. It is there as long as the program is open, and it can always stop
//! it.
use crate::ask::{self, Wish};
use crate::state::Shared;
use crate::{notices, panel};
use engine::face::{self, Dot, Face};
use engine::runner::Event;
use engine::words::Words;
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::thread;
use std::time::Duration;
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Wry};

/// How often the count is written again during a run.
const RENEW: Duration = Duration::from_secs(1);
/// Pixels of the icon at 100 %.
const SIZE: f64 = 16.0;

pub struct Tray {
    icon: TrayIcon,
    /// The icon without a dot.
    plain: Image<'static>,
    line: MenuItem<Wry>,
    open: MenuItem<Wry>,
    pause: MenuItem<Wry>,
    stop: MenuItem<Wry>,
    exit: MenuItem<Wry>,
}

/// All that the icon and its menu show.
#[derive(PartialEq)]
struct Look {
    face: Face,
    words: Words,
    /// The keys that stop it.
    keys: String,
    /// Which keys turn it on, if it waits for them.
    waits: Option<String>,
}

impl Look {
    /// Everything but the count.
    fn frame(&self) -> (Dot, bool, bool, Words, &str) {
        let Face {
            dot,
            active,
            paused,
            ..
        } = self.face;
        (dot, active, paused, self.words, &self.keys)
    }
}

impl Tray {
    pub fn new(app: &AppHandle) -> tauri::Result<Tray> {
        let item = |id: &str, enabled| MenuItem::with_id(app, id, "", enabled, None::<&str>);
        let (line, open) = (item("line", false)?, item("open", true)?);
        let (pause, stop, exit) = (
            item("pause", false)?,
            item("stop", false)?,
            item("exit", true)?,
        );
        let between = || PredefinedMenuItem::separator(app);
        let menu = Menu::with_items(
            app,
            &[&line, &between()?, &open, &pause, &stop, &between()?, &exit],
        )?;
        let scale = app
            .primary_monitor()?
            .map_or(1.0, |screen| screen.scale_factor());
        let plain = Image::from_app_icon_resource((SIZE * scale).round() as u32)?;
        let icon = TrayIconBuilder::with_id("openclick")
            .icon(plain.clone())
            .tooltip("OpenClick")
            .menu(&menu)
            .show_menu_on_left_click(false)
            .on_menu_event(|app, event| chosen(app, event.id().as_ref()))
            .on_tray_icon_event(|icon, event| {
                if let TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                } = event
                {
                    panel::open(icon.app_handle());
                }
            })
            .build(app)?;
        Ok(Tray {
            icon,
            plain,
            line,
            open,
            pause,
            stop,
            exit,
        })
    }

    /// Shows how the run is doing, until the program ends. What Windows did not take, it gets
    /// again.
    pub fn follow(&self, app: &AppHandle, events: &Receiver<Event>) {
        let shared = app.state::<Shared>();
        let mut shown: Option<Look> = None;
        loop {
            let words = shared.words();
            let face = face::face(words, shared.status().as_ref());
            let waits = shared.waits_for().filter(|_| !face.active);
            let now = Look {
                face,
                words,
                keys: words.keys(&shared.keys().stop),
                waits: waits.map(|keys| {
                    let keys = words.keys(&keys);
                    words.say("waits.keys").replace("{keys}", &keys)
                }),
            };
            let active = now.face.active;
            if shown.as_ref() != Some(&now) {
                // The thread of the windows does it. While it waits for a taskbar that hangs, it
                // hears no keys, and nothing could stop the clicks.
                let done = clicks::taskbar_answers() && self.show(&now, shown.as_ref()).is_ok();
                shown = done.then_some(now);
            }
            let event = if active || shown.is_none() {
                events.recv_timeout(RENEW)
            } else {
                events.recv().map_err(|_| RecvTimeoutError::Disconnected)
            };
            match event {
                Ok(Event::Notice(notice)) => {
                    if let Some(text) = face::notice(shared.words(), notice) {
                        notices::show(app, text);
                    }
                }
                Ok(Event::Changed) | Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => return,
            }
        }
    }

    fn show(&self, now: &Look, before: Option<&Look>) -> tauri::Result<()> {
        let Look {
            face,
            words,
            keys,
            waits,
        } = now;
        self.line.set_text(&face.line)?;
        let lines = ["OpenClick", &face.line]
            .into_iter()
            .chain(waits.as_deref());
        self.icon
            .set_tooltip(Some(lines.collect::<Vec<_>>().join("\n")))?;
        if before.is_some_and(|before| before.frame() == now.frame()) {
            return Ok(());
        }
        self.open.set_text(words.say("open"))?;
        self.pause
            .set_text(words.say(if face.paused { "resume" } else { "pause" }))?;
        self.pause.set_enabled(face.active)?;
        self.stop
            .set_text(format!("{}\t{keys}", words.say("stop")))?;
        self.stop.set_enabled(face.active)?;
        self.exit.set_text(words.say("exit"))?;
        self.icon.set_icon(Some(self.picture(face.dot)))
    }

    fn picture(&self, dot: Dot) -> Image<'static> {
        let (width, height) = (self.plain.width(), self.plain.height());
        let mut pixels = self.plain.rgba().to_vec();
        face::draw(&mut pixels, width, dot);
        Image::new_owned(pixels, width, height)
    }
}

/// Pauses the run or resumes it. It never starts one, although it may just have ended.
fn pause(app: &AppHandle) {
    let shared = app.state::<Shared>();
    if shared.status().is_none_or(|status| !status.paused()) {
        shared.runner.pause();
    } else if !ask::straight(app, Wish::Resume) {
        panel::open(app);
    }
}

fn chosen(app: &AppHandle, item: &str) {
    let shared = app.state::<Shared>();
    match item {
        "open" => panel::open(app),
        "pause" => {
            let app = app.clone();
            thread::spawn(move || pause(&app));
        }
        "stop" => shared.stop(),
        "exit" => {
            shared.stop();
            app.exit(0);
        }
        _ => {}
    }
}
