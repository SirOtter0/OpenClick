//! Lets the person point at what they want to click. While that lasts, and only then, OpenClick
//! hears the mouse and six keys. The click that chooses never reaches the program.
use crate::overlay::{After, Guest, Mark, Nobody, Overlay, Picture, in_sight, pointer};
use crate::window;
use crate::{Aim, Desk, Refusal};
use engine::model::{Button, Way};
use engine::rules::{self, Method};
use std::cell::RefCell;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender, channel};
use std::time::{Duration, Instant};
use windows::Win32::Foundation::{LPARAM, LRESULT, POINT, RECT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, HOT_KEY_MODIFIERS, MOD_NOREPEAT, MOD_SHIFT, RegisterHotKey, UnregisterHotKey,
    VIRTUAL_KEY, VK_DOWN, VK_ESCAPE, VK_LEFT, VK_RETURN, VK_RIGHT, VK_UP,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, HC_ACTION, HHOOK, MSG, MSLLHOOKSTRUCT, SetCursorPos, SetWindowsHookExW,
    UnhookWindowsHookEx, WH_MOUSE_LL, WM_HOTKEY, WM_LBUTTONDOWN, WM_LBUTTONUP,
};

/// The words beside the pointer.
#[derive(Clone, Debug, Default)]
pub struct Labels {
    /// How to choose and how to give up, and only how to give up.
    pub hint: String,
    pub cancel: String,
    /// For a click on a place.
    pub point: String,
    /// By type of control, and for the ones without a name of their own.
    pub kinds: HashMap<i32, String>,
    pub control: String,
    pub own: String,
    pub shell: String,
    pub administrator: String,
    pub nothing: String,
}

/// How often the pointer is looked at.
const FRAME: Duration = Duration::from_millis(30);
/// How often the same place is looked at again. The page can have changed, or a browser
/// has just begun to tell its controls.
const AGAIN: Duration = Duration::from_millis(500);

enum Event {
    Chosen(POINT),
    Cancelled,
}

impl Desk {
    /// Waits until the person chooses something or gives up. `panel` is told to hide what covers
    /// the screen, and at the end to bring it back before it returns.
    pub fn choose(
        &mut self,
        button: Button,
        way: Way,
        labels: &Labels,
        cancel: &AtomicBool,
        panel: impl Fn(bool),
    ) -> Option<Aim> {
        self.hide();
        let (send, events) = channel();
        let elevated = self.elevated;
        let overlay = Overlay::new(move || Catch::new(send, elevated))?;
        overlay.take_keyboard();
        panel(false);
        let aim = self.chosen(button, way, labels, cancel, &events, &overlay);
        panel(true);
        aim
    }

    fn chosen(
        &mut self,
        button: Button,
        way: Way,
        labels: &Labels,
        cancel: &AtomicBool,
        events: &Receiver<Event>,
        overlay: &Overlay,
    ) -> Option<Aim> {
        let mut last: Option<(POINT, Instant)> = None;
        while !cancel.load(Ordering::Relaxed) {
            match events.recv_timeout(FRAME) {
                Ok(Event::Chosen(point)) => {
                    if let Ok(aim) = self.at(point.x, point.y) {
                        return Some(aim);
                    }
                    // The label says why.
                    last = None;
                }
                Ok(Event::Cancelled) | Err(RecvTimeoutError::Disconnected) => return None,
                Err(RecvTimeoutError::Timeout) => {}
            }
            let Some(point) = pointer() else {
                continue;
            };
            if last.is_some_and(|(place, at)| place == point && at.elapsed() < AGAIN) {
                continue;
            }
            let (marks, label) = match self.glance(point) {
                Ok(aim) => {
                    let method = rules::method(&aim.place, way, button);
                    let title = rules::title(&aim.place.program);
                    let what = match (method, &aim.place.control) {
                        (Method::Press, Some(control)) => {
                            labels.kinds.get(&control.kind).unwrap_or(&labels.control)
                        }
                        _ => &labels.point,
                    };
                    let words = [format!("{title} · {what}"), labels.hint.clone()];
                    (vec![aim.mark(method)], words)
                }
                Err(refusal) => {
                    let why = match refusal {
                        Refusal::Own => &labels.own,
                        Refusal::Shell => &labels.shell,
                        Refusal::Administrator => &labels.administrator,
                        Refusal::Nothing => &labels.nothing,
                    };
                    (Vec::new(), [why.clone(), labels.cancel.clone()])
                }
            };
            overlay.show(Picture {
                marks,
                label: Some(label),
            });
            last = Some((point, Instant::now()));
        }
        None
    }

    /// Marks places on the screen until `hide`.
    pub fn show(&mut self, marks: Vec<Mark>) {
        if self.overlay.is_none() {
            self.overlay = Overlay::new(|| Some(Nobody));
        }
        if let Some(overlay) = &self.overlay {
            overlay.show(Picture { marks, label: None });
        }
    }

    pub fn hide(&mut self) {
        self.overlay = None;
    }
}

impl Aim {
    /// Where the click will land on the screen now.
    pub fn mark(&self, method: Method) -> Mark {
        let there = |x: i32, y: i32| self.window.on_screen(POINT { x, y });
        match (method, &self.place.control) {
            (Method::Press, Some(control)) => {
                let area = control.area;
                let from = there(area.x, area.y);
                let whole = RECT {
                    left: from.x,
                    top: from.y,
                    right: from.x + area.width,
                    bottom: from.y + area.height,
                };
                Mark::Frame(in_sight(whole, self.window))
            }
            _ => Mark::Cross(there(self.place.point.x, self.place.point.y)),
        }
    }
}

const ENTER: i32 = 1;
const ESCAPE: i32 = 2;
/// Two for each arrow: one pixel, and ten with Shift.
const ARROWS: i32 = 3;
const DIRECTIONS: [(VIRTUAL_KEY, i32, i32); 4] = [
    (VK_LEFT, -1, 0),
    (VK_RIGHT, 1, 0),
    (VK_UP, 0, -1),
    (VK_DOWN, 0, 1),
];
const FAR: i32 = 10;

thread_local! {
    /// The hook has no other way to find it.
    static MOUSE: RefCell<Option<Mouse>> = const { RefCell::new(None) };
}

struct Mouse {
    send: Sender<Event>,
    elevated: bool,
    /// Where the button went down, if the click is ours.
    down: Option<POINT>,
}

impl Mouse {
    /// Whether the click is for OpenClick. What cannot be chosen gets its clicks as always, so
    /// that the person can bring another window to the front.
    fn heard(&mut self, message: u32, point: POINT) -> bool {
        match message {
            WM_LBUTTONDOWN => {
                self.down = window::at(point, self.elevated).is_ok().then_some(point);
                self.down.is_some()
            }
            WM_LBUTTONUP => match self.down.take() {
                Some(point) => {
                    let _ = self.send.send(Event::Chosen(point));
                    true
                }
                None => false,
            },
            _ => false,
        }
    }
}

unsafe extern "system" fn hook(code: i32, message: WPARAM, details: LPARAM) -> LRESULT {
    if code == HC_ACTION as i32 {
        // SAFETY: Windows passes this kind of value to a hook of this kind.
        let point = unsafe { (*(details.0 as *const MSLLHOOKSTRUCT)).pt };
        let ours = MOUSE.with(|mouse| match mouse.try_borrow_mut() {
            Ok(mut mouse) => mouse
                .as_mut()
                .is_some_and(|mouse| mouse.heard(message.0 as u32, point)),
            Err(_) => false,
        });
        if ours {
            return LRESULT(1);
        }
    }
    // SAFETY: it passes on what Windows sent.
    unsafe { CallNextHookEx(None, code, message, details) }
}

/// The hook and the keys, for as long as it lives.
struct Catch {
    hook: HHOOK,
    send: Sender<Event>,
    elevated: bool,
    /// Enter may still be down from the button of the panel that brought us here.
    enter: bool,
}

impl Catch {
    fn new(send: Sender<Event>, elevated: bool) -> Option<Catch> {
        let mouse = Mouse {
            send: send.clone(),
            elevated,
            down: None,
        };
        MOUSE.set(Some(mouse));
        let key = |id: i32, how: HOT_KEY_MODIFIERS, key: VIRTUAL_KEY| {
            // SAFETY: it belongs to this thread, which also takes it back.
            let _ = unsafe { RegisterHotKey(None, id, how, u32::from(key.0)) };
        };
        // SAFETY: the function lives as long as the program.
        let hook = unsafe {
            let instance = GetModuleHandleW(None).ok()?;
            SetWindowsHookExW(WH_MOUSE_LL, Some(hook), Some(instance.into()), 0).ok()?
        };
        key(ENTER, MOD_NOREPEAT, VK_RETURN);
        key(ESCAPE, MOD_NOREPEAT, VK_ESCAPE);
        for (at, (arrow, ..)) in (0..).zip(DIRECTIONS) {
            key(ARROWS + 2 * at, HOT_KEY_MODIFIERS(0), arrow);
            key(ARROWS + 2 * at + 1, MOD_SHIFT, arrow);
        }
        Some(Catch {
            hook,
            send,
            elevated,
            enter: false,
        })
    }
}

impl Guest for Catch {
    fn tick(&mut self) {
        // SAFETY: it only reads the state of one key.
        self.enter |= unsafe { GetAsyncKeyState(i32::from(VK_RETURN.0)) } >= 0;
    }

    fn message(&mut self, message: &MSG) -> After {
        if message.message != WM_HOTKEY {
            return After::Nothing;
        }
        match message.wParam.0 as i32 {
            ENTER => {
                if self.enter
                    && let Some(point) = pointer()
                    && window::at(point, self.elevated).is_ok()
                {
                    let _ = self.send.send(Event::Chosen(point));
                }
                After::Nothing
            }
            ESCAPE => {
                let _ = self.send.send(Event::Cancelled);
                After::Clear
            }
            id => {
                let which = (id - ARROWS) as usize;
                if let Some((_, x, y)) = DIRECTIONS.get(which / 2)
                    && let Some(point) = pointer()
                {
                    let far = if which % 2 == 1 { FAR } else { 1 };
                    // SAFETY: the person asks for it with the arrow.
                    let _ = unsafe { SetCursorPos(point.x + x * far, point.y + y * far) };
                }
                After::Nothing
            }
        }
    }
}

impl Drop for Catch {
    fn drop(&mut self) {
        // SAFETY: it takes back what `new` asked for, on the same thread.
        unsafe {
            let _ = UnhookWindowsHookEx(self.hook);
            for id in ENTER..ARROWS + 2 * DIRECTIONS.len() as i32 {
                let _ = UnregisterHotKey(None, id);
            }
        }
        MOUSE.set(None);
    }
}
