//! Clicks where the pointer is, if the person has turned that on. Nothing else in OpenClick uses
//! the mouse itself, and this only presses its buttons. It never moves the pointer.
use crate::{Refusal, Time, overlay, window};
use engine::model::{Button, Spot};
use engine::pointer::{Pointer, Sight, Turn};
use engine::run::{Found, Order, Outcome, Wait};
use engine::runner::Clock;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, INPUT, INPUT_0, INPUT_MOUSE, MOUSE_EVENT_FLAGS, MOUSEEVENTF_LEFTDOWN,
    MOUSEEVENTF_LEFTUP, MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP, MOUSEEVENTF_RIGHTDOWN,
    MOUSEEVENTF_RIGHTUP, MOUSEINPUT, SendInput, VIRTUAL_KEY, VK_CONTROL, VK_LBUTTON, VK_LWIN,
    VK_MBUTTON, VK_MENU, VK_RBUTTON, VK_RWIN, VK_SHIFT, VK_XBUTTON1, VK_XBUTTON2,
};
use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_SWAPBUTTON};

/// The keys that begin a shortcut.
const KEYS: [VIRTUAL_KEY; 5] = [VK_CONTROL, VK_SHIFT, VK_MENU, VK_LWIN, VK_RWIN];
const BUTTONS: [VIRTUAL_KEY; 5] = [VK_LBUTTON, VK_RBUTTON, VK_MBUTTON, VK_XBUTTON1, VK_XBUTTON2];

#[derive(Default)]
pub(crate) struct Cursor(Pointer);

impl Cursor {
    pub(crate) fn click(&mut self, order: &Order, elevated: bool) -> Outcome {
        match self.turn(order, elevated) {
            None => Outcome::Locked,
            Some(Turn::Wait(wait)) => Outcome::Blocked(wait),
            Some(Turn::Later) => Outcome::Later,
            Some(Turn::Click) if send(order.button) => Outcome::Sent,
            Some(Turn::Click) if window::locked() => Outcome::Locked,
            Some(Turn::Click) => Outcome::Failed,
        }
    }

    pub(crate) fn look(&mut self, order: &Order, elevated: bool) -> Found {
        match self.turn(order, elevated) {
            None => Found::Locked,
            Some(Turn::Wait(wait)) => Found::Still(wait),
            Some(Turn::Later | Turn::Click) => Found::Ready,
        }
    }

    /// Nothing while the screen belongs to somebody else.
    fn turn(&mut self, order: &Order, elevated: bool) -> Option<Turn> {
        if window::locked() {
            return None;
        }
        let place = overlay::pointer()?;
        let sight = Sight {
            place: Spot {
                x: place.x,
                y: place.y,
            },
            barred: window::at(place, elevated)
                .err()
                .map(|refusal| match refusal {
                    Refusal::Administrator => Wait::Administrator,
                    Refusal::Own | Refusal::Shell | Refusal::Nothing => Wait::Away,
                }),
            keys: KEYS.into_iter().any(down),
            button: BUTTONS.into_iter().any(down),
        };
        Some(self.0.turn(order.start, &sight, Time.now()))
    }
}

fn down(key: VIRTUAL_KEY) -> bool {
    // SAFETY: it only asks for the state of one key.
    unsafe { GetAsyncKeyState(i32::from(key.0)) < 0 }
}

/// The button goes down and up in one call. So nothing can come in between, and it is never left
/// down, whatever happens to OpenClick.
fn send(button: Button) -> bool {
    // Windows swaps the buttons for people who use the mouse with the left hand, and it does the
    // same to these.
    // SAFETY: it only asks for a setting.
    let swapped = unsafe { GetSystemMetrics(SM_SWAPBUTTON) } != 0;
    let left = (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP);
    let right = (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP);
    let (down, up) = match (button, swapped) {
        (Button::Left | Button::Double, false) | (Button::Right, true) => left,
        (Button::Left | Button::Double, true) | (Button::Right, false) => right,
        (Button::Middle, _) => (MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP),
    };
    let times = if button == Button::Double { 2 } else { 1 };
    let sent = insert(&[down, up].repeat(times));
    if sent % 2 == 1 {
        insert(&[up]);
    }
    sent > 0
}

/// Returns how many of them Windows has taken.
fn insert(events: &[MOUSE_EVENT_FLAGS]) -> u32 {
    let input = |flags: &MOUSE_EVENT_FLAGS| INPUT {
        r#type: INPUT_MOUSE,
        Anonymous: INPUT_0 {
            mi: MOUSEINPUT {
                dwFlags: *flags,
                ..Default::default()
            },
        },
    };
    let inputs: Vec<INPUT> = events.iter().map(input).collect();
    // SAFETY: the size is that of one of them, and each says that it holds a mouse event.
    unsafe { SendInput(&inputs, size_of::<INPUT>() as i32) }
}
