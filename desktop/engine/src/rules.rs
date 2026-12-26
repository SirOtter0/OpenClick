//! Which way to click, and what the person may do with the window meanwhile.
use crate::model::{Area, Button, ControlSpec, NAME, Place, Way, WindowSpec};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::LazyLock;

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

/// What the person may do with the window meanwhile. The later ones ask for more.
#[derive(Clone, Copy, Debug, Eq, Ord, PartialEq, PartialOrd, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Advice {
    /// Cover or minimize it.
    Free,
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

/// Whether it may tell nothing about its controls until it is asked a second time.
pub fn browser(window: &WindowSpec) -> bool {
    host(window) != Host::Other || window.kind.starts_with("Chrome_WidgetWin_")
}

/// How people call this program. The panel uses the same list.
pub fn title(program: &str) -> &str {
    static NAMES: LazyLock<HashMap<&str, &str>> = LazyLock::new(|| {
        serde_json::from_str(include_str!("../../shared/programs.json")).unwrap_or_default()
    });
    if let Some(name) = NAMES.get(program.to_lowercase().as_str()) {
        return name;
    }
    let ending = program.len().saturating_sub(".exe".len());
    match program.split_at_checked(ending) {
        Some((name, end)) if !name.is_empty() && end.eq_ignore_ascii_case(".exe") => name,
        _ => program,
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

/// Whether the person can choose between two ways. Only the left button can be pressed like a
/// screen reader does.
pub fn other(place: &Place, button: Button) -> bool {
    place.control.is_some() && button == Button::Left
}

pub fn advice(place: &Place, method: Method) -> Advice {
    match (method, host(&place.window)) {
        // It puts pages to sleep that nobody can see, also behind other windows.
        (Method::Press, _) if place.program.eq_ignore_ascii_case("msedge.exe") => Advice::Part,
        (Method::Press, _) | (Method::Point, Host::Firefox) => Advice::Free,
        (Method::Point, Host::Page) => Advice::Part,
        (Method::Point, Host::Other) => Advice::Point,
    }
}

/// How long the button of the mouse stays down. Some games look only once per frame.
pub fn hold(interval_ms: f64) -> f64 {
    (interval_ms / 3.0).clamp(1.0, 30.0)
}

/// A control that is there now, with its place in the client area of the window.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Seen {
    pub kind: i32,
    pub id: String,
    pub area: Area,
}

/// The identifier of a control, or nothing if it will be another one the next time.
pub fn steady(id: &str) -> &str {
    let counted = id.bytes().all(|c| c.is_ascii_digit());
    let strange = id.encode_utf16().count() > NAME || id.contains(char::is_control);
    if counted || strange { "" } else { id }
}

/// How far a control without an identifier may have moved, in pixels.
const NEAR: u32 = 2;

/// Which of these controls is the one that the person chose.
pub fn same(control: &ControlSpec, seen: &[Seen]) -> Option<usize> {
    let old = control.area;
    let differences = |new: Area| {
        [
            new.x.abs_diff(old.x),
            new.y.abs_diff(old.y),
            new.width.abs_diff(old.width),
            new.height.abs_diff(old.height),
        ]
    };
    let fits = |one: &Seen| {
        one.kind == control.kind
            && if control.id.is_empty() {
                differences(one.area).iter().all(|gap| *gap <= NEAR)
            } else {
                one.id == control.id
            }
    };
    let distance = |one: &Seen| {
        let [x, y, ..] = differences(one.area).map(u64::from);
        x * x + y * y
    };
    let fitting = seen.iter().enumerate().filter(|(_, one)| fits(one));
    fitting
        .min_by_key(|(_, one)| distance(one))
        .map(|(at, _)| at)
}
