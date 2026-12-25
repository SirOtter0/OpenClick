//! Which way to click, and what the person may do with the window meanwhile.
use crate::model::{Button, NAME, Place, Way, WindowSpec};
use serde::Serialize;

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Method {
    /// Asks the program to press the control, as a screen reader does.
    Press,
    /// Sends a mouse click to the window.
    Point,
}

/// What draws the window. It decides when a click on a point arrives.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Host {
    /// A page in Chromium, which hides its own window when nobody can see it.
    Page,
    /// All the tabs share one window, and it takes clicks in any place.
    Firefox,
    Other,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Advice {
    /// Cover or minimize it.
    Free,
    /// Cover it, but do not minimize it.
    Edge,
    /// Keep a part in sight.
    Part,
    /// Keep the point in sight.
    Point,
}

pub fn host(window: &WindowSpec) -> Host {
    if window.inner == "Chrome_RenderWidgetHostHWND" {
        Host::Page
    } else if window.kind == "MozillaWindowClass" {
        Host::Firefox
    } else {
        Host::Other
    }
}

/// The class of a window without the part that some frameworks make up on every start.
pub fn kind_of(class: &str) -> String {
    let steady = if let Some((start, _)) = class.split_once("[") {
        start
    } else if let (true, Some(end)) = (class.starts_with("WindowsForms"), class.find(".app.")) {
        &class[..end + ".app".len()]
    } else if class.starts_with("Afx:") || class.starts_with("ATL:") {
        &class[..3]
    } else {
        class
    };
    let visible = steady.chars().filter(|c| !c.is_control());
    visible.take(NAME / 2).collect()
}

/// Types of UI Automation that are made to be pressed: button, check box, combo box,
/// link, list item, menu item, radio button, tab, tree item and split button.
const PRESSABLE: [i32; 10] = [
    50_000, 50_002, 50_003, 50_005, 50_007, 50_011, 50_013, 50_019, 50_024, 50_031,
];

pub fn method(place: &Place, way: Way, button: Button) -> Method {
    let Some(control) = &place.control else {
        return Method::Point;
    };
    let size = |width: i32, height: i32| i64::from(width) * i64::from(height);
    let large = size(control.area.width, control.area.height) * 4
        > size(place.window.width, place.window.height);
    match (button, way) {
        (Button::Left, Way::Press) => Method::Press,
        (Button::Left, Way::Auto) if PRESSABLE.contains(&control.kind) || !large => Method::Press,
        _ => Method::Point,
    }
}

pub fn advice(place: &Place, method: Method) -> Advice {
    match (method, host(&place.window)) {
        (Method::Press, _) if place.program.eq_ignore_ascii_case("msedge.exe") => Advice::Edge,
        (Method::Press, _) | (Method::Point, Host::Firefox) => Advice::Free,
        (Method::Point, Host::Page) => Advice::Part,
        (Method::Point, Host::Other) => Advice::Point,
    }
}

/// How long the button of the mouse stays down. Some games look only once per frame.
pub fn hold(interval_ms: f64) -> f64 {
    (interval_ms / 3.0).clamp(1.0, 30.0)
}
