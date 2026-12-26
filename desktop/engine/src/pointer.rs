//! Whether to click where the pointer is. The clicks have to keep out of the way of the person,
//! who holds the mouse, and of everything with which they can stop them.
use crate::model::Spot;
use crate::run::Wait;

/// After OpenClick or the taskbar the pointer has to rest for so long. The way to the game
/// leads over other things.
const STILL: f64 = 300.0;
/// Pixels. A hand is never quite still.
const NEAR: i32 = 6;
/// A key can be the beginning of a shortcut. After this time it is part of the game.
const KEYS: f64 = 500.0;
/// The keys that started the run can stay down longer, but not forever.
const FIRST_KEYS: f64 = 2_000.0;

/// What there is at this moment.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Sight {
    /// Where the pointer is on the screen.
    pub place: Spot,
    /// Why nothing under it may be clicked.
    pub barred: Option<Wait>,
    /// Control, Shift, Alt or the Windows key is down.
    pub keys: bool,
    /// The person holds a button of the mouse.
    pub button: bool,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Turn {
    Click,
    /// The person is doing something that takes a moment.
    Later,
    Wait(Wait),
}

/// Where the pointer has to rest, and since when it does.
#[derive(Clone, Copy)]
struct Rest {
    place: Spot,
    since: f64,
    /// The person wants it there.
    meant: bool,
}

#[derive(Default)]
pub struct Pointer {
    /// The number of the start that all this belongs to.
    start: u64,
    clicked: Option<Spot>,
    rest: Option<Rest>,
    /// Since when a key is down.
    keys: Option<f64>,
}

impl Pointer {
    pub fn turn(&mut self, start: u64, sight: &Sight, now: f64) -> Turn {
        if self.start != start {
            *self = Pointer {
                start,
                ..Pointer::default()
            };
        }
        let keys = sight.keys.then(|| self.keys.unwrap_or(now));
        self.keys = keys;
        let place = sight.place;
        if let Some(wait) = sight.barred {
            self.rest = Some(Rest {
                place,
                since: now,
                // When this goes away, what is behind it could be anything. Only where the
                // clicks were before they can go on by themselves.
                meant: self.clicked.is_some_and(|clicked| near(clicked, place)),
            });
            return Turn::Wait(wait);
        }
        if let Some(rest) = self.rest {
            if !near(rest.place, place) {
                self.rest = Some(Rest {
                    place,
                    since: now,
                    meant: true,
                });
                return Turn::Wait(Wait::Away);
            }
            if !rest.meant || now - rest.since < STILL {
                return Turn::Wait(Wait::Away);
            }
            self.rest = None;
        }
        let patience = match self.clicked {
            None => FIRST_KEYS,
            Some(_) => KEYS,
        };
        if sight.button || keys.is_some_and(|since| now - since < patience) {
            return Turn::Later;
        }
        self.clicked = Some(place);
        Turn::Click
    }
}

fn near(a: Spot, b: Spot) -> bool {
    let (x, y) = (f64::from(a.x - b.x), f64::from(a.y - b.y));
    x.hypot(y) <= f64::from(NEAR)
}
