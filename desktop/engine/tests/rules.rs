mod common;

use common::place;
use engine::model::{Area, Button, ControlSpec, Place, Way, WindowSpec};
use engine::rules::{
    Advice, Host, Method, Seen, advice, browser, hold, host, kind_of, method, other, same, steady,
    title,
};

const BUTTON: i32 = 50_000;
const LIST_ITEM: i32 = 50_007;
const GROUP: i32 = 50_026;

fn window(kind: &str, inner: &str) -> WindowSpec {
    WindowSpec {
        kind: kind.into(),
        inner: inner.into(),
        ..place().window
    }
}

fn with(program: &str, window: WindowSpec) -> Place {
    Place {
        program: program.into(),
        window,
        ..place()
    }
}

/// A control in the window of 800 by 600.
fn control(kind: i32, width: i32, height: i32) -> Place {
    Place {
        control: Some(ControlSpec {
            kind,
            id: "it".into(),
            area: Area {
                x: 0,
                y: 0,
                width,
                height,
            },
        }),
        ..place()
    }
}

#[test]
fn knows_what_a_window_needs_in_sight() {
    let page = "Chrome_RenderWidgetHostHWND";
    for (kind, inner, expected) in [
        ("Chrome_WidgetWin_1", page, Host::Page),
        ("Chrome_WidgetWin_1", "", Host::Other),
        ("MozillaWindowClass", "", Host::Firefox),
        (
            "WindowsForms10.Window.8.app",
            "WindowsForms10.BUTTON.app",
            Host::Other,
        ),
        ("HwndWrapper", "", Host::Other),
        ("Notepad", page, Host::Page),
    ] {
        assert_eq!(host(&window(kind, inner)), expected, "{kind} {inner}");
    }
}

#[test]
fn leaves_out_what_changes_in_a_class_name() {
    for (class, kind) in [
        ("HwndWrapper[DefaultDomain;;6a3c]", "HwndWrapper"),
        (
            "WindowsForms10.Window.8.app.0.141b42a_r8_ad1",
            "WindowsForms10.Window.8.app",
        ),
        (
            "WindowsForms10.BUTTON.app.0.141b42a_r6_ad1",
            "WindowsForms10.BUTTON.app",
        ),
        ("Afx:00007FF6A1B20000:b:0000000000010005", "Afx"),
        ("ATL:0000000140A3C2B0", "ATL"),
        ("Chrome_WidgetWin_1", "Chrome_WidgetWin_1"),
        ("Notepad", "Notepad"),
        ("a\u{1}b", "ab"),
        ("", ""),
    ] {
        assert_eq!(kind_of(class), kind, "{class}");
    }
}

#[test]
fn presses_what_can_be_pressed_and_clicks_the_rest() {
    let button = control(BUTTON, 800, 600);
    for (place, way, click, expected) in [
        (&button, Way::Auto, Button::Left, Method::Press),
        (&button, Way::Press, Button::Left, Method::Press),
        (&button, Way::Point, Button::Left, Method::Point),
        (&button, Way::Auto, Button::Right, Method::Point),
        (&button, Way::Press, Button::Middle, Method::Point),
        (&button, Way::Press, Button::Double, Method::Point),
        (
            &control(LIST_ITEM, 800, 600),
            Way::Auto,
            Button::Left,
            Method::Press,
        ),
        // A drawn game is often one large group: the exact point matters.
        (
            &control(GROUP, 600, 480),
            Way::Auto,
            Button::Left,
            Method::Point,
        ),
        (
            &control(GROUP, 600, 480),
            Way::Press,
            Button::Left,
            Method::Press,
        ),
        (
            &control(GROUP, 320, 300),
            Way::Auto,
            Button::Left,
            Method::Press,
        ),
    ] {
        let area = place
            .control
            .as_ref()
            .map(|control| (control.kind, control.area));
        assert_eq!(
            method(place, way, click),
            expected,
            "{area:?} {way:?} {click:?}"
        );
    }
    let nothing = Place {
        control: None,
        ..place()
    };
    for way in [Way::Auto, Way::Press, Way::Point] {
        assert_eq!(method(&nothing, way, Button::Left), Method::Point);
    }
}

#[test]
fn says_what_the_person_may_do_with_the_window() {
    let page = window("Chrome_WidgetWin_1", "Chrome_RenderWidgetHostHWND");
    let firefox = window("MozillaWindowClass", "");
    let other = window("Notepad", "Edit");
    for (program, window, method, expected) in [
        ("chrome.exe", &page, Method::Press, Advice::Free),
        ("msedge.exe", &page, Method::Press, Advice::Part),
        ("MSEdge.exe", &page, Method::Press, Advice::Part),
        ("firefox.exe", &firefox, Method::Press, Advice::Free),
        ("notepad.exe", &other, Method::Press, Advice::Free),
        ("chrome.exe", &page, Method::Point, Advice::Part),
        ("msedge.exe", &page, Method::Point, Advice::Part),
        ("firefox.exe", &firefox, Method::Point, Advice::Free),
        ("notepad.exe", &other, Method::Point, Advice::Point),
    ] {
        let place = with(program, window.clone());
        assert_eq!(advice(&place, method), expected, "{program} {method:?}");
    }
}

#[test]
fn holds_the_button_for_a_third_of_the_interval() {
    for (interval, held) in [
        (10.0, 10.0 / 3.0),
        (30.0, 10.0),
        (90.0, 30.0),
        (86_400_000.0, 30.0),
    ] {
        assert_eq!(hold(interval), held);
    }
}

#[test]
fn keeps_only_identifiers_that_can_come_back() {
    let long = "x".repeat(257);
    for (id, kept) in [
        ("bigCookie", "bigCookie"),
        ("tab-3", "tab-3"),
        ("", ""),
        // Windows Forms uses the number of the window, which is another one every time.
        ("4721862", ""),
        (&long, ""),
        ("a\u{7}b", ""),
    ] {
        assert_eq!(steady(id), kept, "{id}");
    }
}

fn seen(kind: i32, id: &str, x: i32, y: i32) -> Seen {
    Seen {
        kind,
        id: id.into(),
        area: Area {
            x,
            y,
            width: 80,
            height: 24,
        },
    }
}

#[test]
fn finds_the_same_control_again() {
    let old = |id: &str| ControlSpec {
        kind: BUTTON,
        id: id.into(),
        area: seen(BUTTON, id, 100, 100).area,
    };
    let named = old("buy");
    for (all, expected) in [
        (vec![], None),
        // It can be anywhere, and the closest one of several is taken.
        (vec![seen(BUTTON, "buy", 700, 900)], Some(0)),
        (
            vec![
                seen(BUTTON, "buy", 100, 300),
                seen(BUTTON, "buy", 100, 130),
                seen(BUTTON, "buy", 100, 60),
            ],
            Some(1),
        ),
        (
            vec![
                seen(LIST_ITEM, "buy", 100, 100),
                seen(BUTTON, "sell", 100, 100),
            ],
            None,
        ),
    ] {
        assert_eq!(same(&named, &all), expected, "{all:?}");
    }
    // Without an identifier, only the one in the same place with the same size.
    let nameless = old("");
    for (all, expected) in [
        (vec![seen(BUTTON, "", 102, 98)], Some(0)),
        (vec![seen(BUTTON, "new", 100, 100)], Some(0)),
        (vec![seen(BUTTON, "", 103, 100)], None),
        (vec![seen(GROUP, "", 100, 100)], None),
        (
            vec![Seen {
                area: Area {
                    x: 100,
                    y: 100,
                    width: 83,
                    height: 24,
                },
                ..seen(BUTTON, "", 0, 0)
            }],
            None,
        ),
        (
            vec![seen(BUTTON, "", 102, 100), seen(BUTTON, "", 101, 100)],
            Some(1),
        ),
    ] {
        assert_eq!(same(&nameless, &all), expected, "{all:?}");
    }
}

#[test]
fn a_program_has_a_name_for_people() {
    for (file, name) in [
        ("chrome.exe", "Google Chrome"),
        ("MSEDGE.EXE", "Microsoft Edge"),
        ("Cookie Clicker.exe", "Cookie Clicker"),
        ("Game.Exe", "Game"),
        ("no-ending", "no-ending"),
        (".exe", ".exe"),
        ("ñ.exe", "ñ"),
    ] {
        assert_eq!(title(file), name);
    }
}

#[test]
fn a_browser_wakes_up_late() {
    let window = |kind: &str, inner: &str| WindowSpec {
        kind: kind.into(),
        inner: inner.into(),
        width: 800,
        height: 600,
        dpi: 96,
    };
    assert!(browser(&window(
        "Chrome_WidgetWin_1",
        "Chrome_RenderWidgetHostHWND"
    )));
    assert!(browser(&window("Chrome_WidgetWin_1", "")));
    assert!(browser(&window("MozillaWindowClass", "")));
    assert!(browser(&window(
        "Tauri Window",
        "Chrome_RenderWidgetHostHWND"
    )));
    assert!(!browser(&window("Notepad", "Edit")));
}

#[test]
fn another_way_exists_only_for_a_left_click_on_a_control() {
    let mut place = place();
    assert!(other(&place, Button::Left));
    assert!(!other(&place, Button::Right));
    place.control = None;
    assert!(!other(&place, Button::Left));
}
