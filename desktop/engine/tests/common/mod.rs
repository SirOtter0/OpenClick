//! What several test files share. Each of them uses only a part.
#![allow(dead_code)]

use engine::model::{
    Area, Button, ControlSpec, Library, Place, Profile, Spot, Target, Way, WindowSpec,
};

pub fn place() -> Place {
    Place {
        program: "game.exe".into(),
        window: WindowSpec {
            kind: "Window".into(),
            inner: String::new(),
            width: 800,
            height: 600,
            dpi: 96,
        },
        point: Spot { x: 40, y: 50 },
        control: Some(ControlSpec {
            kind: 50_000,
            id: "cookie".into(),
            area: Area {
                x: 20,
                y: 20,
                width: 100,
                height: 100,
            },
        }),
    }
}

pub fn target(id: char, button: Option<Button>, interval_ms: Option<f64>) -> Target {
    Target {
        id: id.to_string().repeat(24),
        place: place(),
        way: Way::Auto,
        button,
        interval_ms,
    }
}

/// One target, ten clicks a second, without an end.
pub fn profile() -> Profile {
    let mut profile = Library::fresh().active().clone();
    profile.targets = vec![target('a', None, None)];
    profile
}
