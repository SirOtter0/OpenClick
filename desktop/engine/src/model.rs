//! What the person has set up, and the checks it has to pass. The panel sends it, the
//! file keeps it, and neither is trusted.
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

pub const SCHEMA: u32 = 1;
/// Milliseconds. A hundred clicks a second is the fastest.
pub const FASTEST: f64 = 10.0;
pub const DAY: f64 = 86_400_000.0;
const WEEK: u32 = 604_800_000;
const ACTIONS: u32 = 1_000_000_000;
const REPEATS: u32 = 1_000_000;
const TARGETS: usize = 256;
const STEPS: usize = 2_000;
const PROFILES: usize = 50;
const COORDINATE: i32 = 100_000;
/// The longest class name in Windows, and enough for the identifier of a control.
pub const NAME: usize = 256;

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Fault {
    /// Not something that the panel writes.
    Invalid,
    Range,
    /// The file comes from a newer version.
    Version,
    Capacity,
    Oversize,
    Storage,
    /// A run or another job is under way.
    Busy,
    /// Nothing to click.
    Empty,
    /// A step or a target that is not there.
    Missing,
    /// Another program has that shortcut.
    Taken,
    /// Something went wrong inside OpenClick.
    Failed,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Button {
    Left,
    Right,
    Middle,
    Double,
}

/// How the person wants the clicks to be made.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Way {
    Auto,
    Press,
    Point,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Mode {
    Click,
    Sequence,
}

/// Where the clicks go.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum At {
    /// To the places that the person has chosen.
    Targets,
    /// To wherever the pointer is.
    Pointer,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Unit {
    Ms,
    Cps,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Theme {
    Auto,
    Light,
    Dark,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Language {
    Auto,
    En,
    Es,
    Ca,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
pub enum Limit {
    Infinite,
    Count { value: u32 },
    Duration { value: u32 },
}

/// A place in the client area of the window, in physical pixels.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Spot {
    pub x: i32,
    pub y: i32,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Area {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct WindowSpec {
    /// The class of the window, without the parts that change each time.
    pub kind: String,
    /// The class of the child window that gets the clicks, or nothing.
    pub inner: String,
    pub width: i32,
    pub height: i32,
    pub dpi: u32,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct ControlSpec {
    #[serde(rename = "type")]
    pub kind: i32,
    /// The identifier that the program gives it, or nothing if that one changes.
    pub id: String,
    pub area: Area,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Place {
    /// The name of the program's file, without its folder.
    pub program: String,
    pub window: WindowSpec,
    pub point: Spot,
    pub control: Option<ControlSpec>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Target {
    pub id: String,
    pub place: Place,
    pub way: Way,
    pub button: Option<Button>,
    pub interval_ms: Option<f64>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum Step {
    Click {
        /// None is the first target of the list.
        target_id: Option<String>,
        button: Option<Button>,
        interval_ms: Option<f64>,
        repeat: u32,
    },
    Wait {
        ms: u32,
    },
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Sequence {
    pub steps: Vec<Step>,
    /// 0 goes on until the person stops it.
    pub loops: u32,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Profile {
    pub id: String,
    pub name: String,
    pub mode: Mode,
    pub at: At,
    pub interval_ms: f64,
    pub unit: Unit,
    pub button: Button,
    pub limit: Limit,
    pub delay_ms: u32,
    pub targets: Vec<Target>,
    pub sequence: Sequence,
}

/// Shortcuts as the shortcut library writes them, such as `Control+Shift+F8`.
#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Keys {
    pub stop: String,
    pub toggle: Option<String>,
}

impl Keys {
    pub fn check(&self) -> Result<(), Fault> {
        check_keys(&self.stop)?;
        if let Some(toggle) = &self.toggle {
            check_keys(toggle)?;
            require(*toggle != self.stop, Fault::Invalid)?;
        }
        Ok(())
    }
}

/// What the person has been told once, when they closed the panel.
#[derive(Clone, Copy, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Told {
    /// That the clicks go on.
    pub clicking: bool,
    /// That OpenClick waits for its shortcut.
    pub waiting: bool,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Library {
    pub schema: u32,
    pub active: String,
    pub profiles: Vec<Profile>,
    pub theme: Theme,
    pub language: Language,
    pub keys: Keys,
    pub told: Told,
}

fn require(condition: bool, fault: Fault) -> Result<(), Fault> {
    if condition { Ok(()) } else { Err(fault) }
}

pub fn check_id(id: &str) -> Result<(), Fault> {
    let hexadecimal = |c: u8| c.is_ascii_digit() || (b'a'..=b'f').contains(&c);
    require(
        id.len() == 24 && id.bytes().all(hexadecimal),
        Fault::Invalid,
    )
}

fn check_name(name: &str) -> Result<(), Fault> {
    let hidden =
        |c: char| c.is_control() || matches!(c, '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}');
    // The panel counts like JavaScript, in units of UTF-16.
    let length = name.encode_utf16().count();
    require(
        (1..=60).contains(&length) && name.trim() == name && !name.contains(hidden),
        Fault::Invalid,
    )
}

fn check_text(text: &str) -> Result<(), Fault> {
    let short = text.encode_utf16().count() <= NAME;
    require(short && !text.contains(char::is_control), Fault::Invalid)
}

fn check_interval(ms: f64) -> Result<(), Fault> {
    require((FASTEST..=DAY).contains(&ms), Fault::Range)
}

fn check_area(area: &Area) -> Result<(), Fault> {
    let place = -COORDINATE..=COORDINATE;
    let size = 1..=COORDINATE;
    require(
        place.contains(&area.x)
            && place.contains(&area.y)
            && size.contains(&area.width)
            && size.contains(&area.height),
        Fault::Range,
    )
}

/// One or more of Control, Alt, Shift and Super, and one other key. Shift alone would
/// take a capital letter from every program.
pub fn check_keys(keys: &str) -> Result<(), Fault> {
    let mut parts: Vec<&str> = keys.split('+').collect();
    let key = parts.pop().unwrap_or_default();
    let known = ["Control", "Alt", "Shift", "Super"];
    let distinct: HashSet<_> = parts.iter().collect();
    require(
        parts.iter().all(|part| known.contains(part))
            && distinct.len() == parts.len()
            && parts.iter().any(|part| *part != "Shift")
            && !known.contains(&key)
            && (1..=20).contains(&key.len())
            && key.bytes().all(|c| c.is_ascii_alphanumeric()),
        Fault::Invalid,
    )
}

impl Place {
    pub fn check(&self) -> Result<(), Fault> {
        let refused = |c: char| {
            c.is_control() || matches!(c, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|')
        };
        let length = self.program.encode_utf16().count();
        require(
            (1..=260).contains(&length) && !self.program.contains(refused),
            Fault::Invalid,
        )?;
        require(!self.window.kind.is_empty(), Fault::Invalid)?;
        check_text(&self.window.kind)?;
        check_text(&self.window.inner)?;
        check_area(&Area {
            x: self.point.x,
            y: self.point.y,
            width: self.window.width,
            height: self.window.height,
        })?;
        require((48..=960).contains(&self.window.dpi), Fault::Range)?;
        if let Some(control) = &self.control {
            require((0..=100_000).contains(&control.kind), Fault::Range)?;
            check_text(&control.id)?;
            check_area(&control.area)?;
        }
        Ok(())
    }
}

impl Profile {
    /// Where the target of a step is in the list. A step that names none clicks the first one.
    pub fn target_of(&self, id: Option<&str>) -> Option<usize> {
        let mut targets = self.targets.iter();
        targets.position(|target| id.is_none_or(|id| target.id == id))
    }

    /// The buttons with which the steps click this target.
    pub fn buttons(&self, target: &Target) -> impl Iterator<Item = Button> {
        let index = self.target_of(Some(&target.id));
        let own = target.button.unwrap_or(self.button);
        let steps = self.sequence.steps.iter();
        steps.filter_map(move |step| match step {
            Step::Click {
                target_id, button, ..
            } if self.target_of(target_id.as_deref()) == index => Some(button.unwrap_or(own)),
            _ => None,
        })
    }

    /// The targets that a run clicks, in the order of the list.
    pub fn used(&self) -> Vec<&Target> {
        match (self.at, self.mode) {
            (At::Pointer, _) => return Vec::new(),
            (At::Targets, Mode::Click) => return self.targets.iter().collect(),
            (At::Targets, Mode::Sequence) => {}
        }
        let steps: HashSet<usize> = (self.sequence.steps.iter())
            .filter_map(|step| match step {
                Step::Click { target_id, .. } => self.target_of(target_id.as_deref()),
                Step::Wait { .. } => None,
            })
            .collect();
        let targets = self.targets.iter().enumerate();
        targets
            .filter(|(index, _)| steps.contains(index))
            .map(|(_, target)| target)
            .collect()
    }

    pub fn check(&self) -> Result<(), Fault> {
        check_id(&self.id)?;
        check_name(&self.name)?;
        check_interval(self.interval_ms)?;
        match self.limit {
            Limit::Infinite => {}
            Limit::Count { value } => require((1..=ACTIONS).contains(&value), Fault::Range)?,
            Limit::Duration { value } => require((1..=WEEK).contains(&value), Fault::Range)?,
        }
        require(f64::from(self.delay_ms) <= DAY, Fault::Range)?;
        require(self.targets.len() <= TARGETS, Fault::Capacity)?;
        let mut ids = HashSet::new();
        for target in &self.targets {
            check_id(&target.id)?;
            require(ids.insert(target.id.as_str()), Fault::Invalid)?;
            target.place.check()?;
            target.interval_ms.map_or(Ok(()), check_interval)?;
        }
        require(self.sequence.loops <= REPEATS, Fault::Range)?;
        require(self.sequence.steps.len() <= STEPS, Fault::Capacity)?;
        for step in &self.sequence.steps {
            match step {
                Step::Click {
                    target_id,
                    interval_ms,
                    repeat,
                    ..
                } => {
                    let known = |id: &String| ids.contains(id.as_str());
                    require(target_id.as_ref().is_none_or(known), Fault::Invalid)?;
                    require((1..=REPEATS).contains(repeat), Fault::Range)?;
                    interval_ms.map_or(Ok(()), check_interval)?;
                }
                Step::Wait { ms } => {
                    require(*ms >= 1 && f64::from(*ms) <= DAY, Fault::Range)?;
                }
            }
        }
        Ok(())
    }
}

impl Library {
    /// What a person finds the first time.
    pub fn fresh() -> Library {
        // An identifier only has to be unique in its file.
        let id = format!("{:024x}", 1);
        Library {
            schema: SCHEMA,
            active: id.clone(),
            profiles: vec![Profile {
                id,
                name: "Default".into(),
                mode: Mode::Click,
                at: At::Targets,
                interval_ms: 100.0,
                unit: Unit::Cps,
                button: Button::Left,
                limit: Limit::Infinite,
                delay_ms: 0,
                targets: Vec::new(),
                sequence: Sequence {
                    steps: Vec::new(),
                    loops: 1,
                },
            }],
            theme: Theme::Auto,
            language: Language::Auto,
            keys: Keys {
                stop: "Control+Shift+F8".into(),
                toggle: Some("Control+Shift+F7".into()),
            },
            told: Told::default(),
        }
    }

    pub fn check(&self) -> Result<(), Fault> {
        require(self.schema == SCHEMA, Fault::Version)?;
        require(self.profiles.len() <= PROFILES, Fault::Capacity)?;
        let mut ids = HashSet::new();
        for profile in &self.profiles {
            profile.check()?;
            require(ids.insert(profile.id.as_str()), Fault::Invalid)?;
        }
        require(ids.contains(self.active.as_str()), Fault::Invalid)?;
        self.keys.check()
    }

    /// The profile in use. A checked library always has it.
    pub fn active(&self) -> &Profile {
        self.profiles
            .iter()
            .find(|profile| profile.id == self.active)
            .unwrap_or(&self.profiles[0])
    }
}
