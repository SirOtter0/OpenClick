//! A click of the mouse for one window, without the mouse.
use crate::Halt;
use crate::window::{Window, halt};
use engine::model::Button;
use std::time::Duration;
use windows::Win32::Foundation::{LPARAM, POINT, WPARAM};
use windows::Win32::UI::WindowsAndMessaging::{
    PostMessageW, WM_LBUTTONDBLCLK, WM_LBUTTONDOWN, WM_LBUTTONUP, WM_MBUTTONDOWN, WM_MBUTTONUP,
    WM_MOUSEMOVE, WM_RBUTTONDOWN, WM_RBUTTONUP,
};

/// The button that is down, as the message tells it.
const LEFT: usize = 0x01;
const RIGHT: usize = 0x02;
const MIDDLE: usize = 0x10;

pub(crate) fn click(
    window: Window,
    offset: POINT,
    button: Button,
    hold: Duration,
) -> Result<(), Halt> {
    // A program that does not know about scaling counts in larger pixels.
    let (own, screen) = (i64::from(window.dpi()), i64::from(window.screen_dpi()));
    let units = |pixels: i32| (i64::from(pixels) * own / screen) as u16;
    let place = LPARAM((u32::from(units(offset.y)) << 16 | u32::from(units(offset.x))) as isize);
    let post = |message: u32, down: usize| {
        // SAFETY: the message carries no pointer, and an old handle makes the call fail.
        unsafe { PostMessageW(Some(window.0), message, WPARAM(down), place) }
    };
    let (down, up, held) = match button {
        Button::Left | Button::Double => (WM_LBUTTONDOWN, WM_LBUTTONUP, LEFT),
        Button::Right => (WM_RBUTTONDOWN, WM_RBUTTONUP, RIGHT),
        Button::Middle => (WM_MBUTTONDOWN, WM_MBUTTONUP, MIDDLE),
    };
    // Nothing has happened in the program until the button goes down.
    post(WM_MOUSEMOVE, 0)
        .and_then(|()| post(down, held))
        .map_err(|error| halt(&error))?;
    std::thread::sleep(hold);
    let _ = post(up, 0);
    if button == Button::Double {
        let _ = post(WM_LBUTTONDBLCLK, held);
        std::thread::sleep(hold);
        let _ = post(up, 0);
    }
    Ok(())
}
