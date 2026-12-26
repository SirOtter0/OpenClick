//! What to do with targets that are not where they were, for example after a restart. OpenClick
//! shows each window that has something like them, and the person says whether it is the one.
use crate::model::{Area, Mode, Place, Profile, Spot, Step, Target};
use crate::rules::{self, Method};

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Ask {
    /// No window has this target.
    Missing(String),
    /// Whether this window has these targets. It is number `at` of `of`.
    Show {
        window: isize,
        targets: Vec<String>,
        at: usize,
        of: usize,
    },
    /// Each target has its window.
    Ready,
}

/// A target that has to be found. With at least one click on its point, the point has to be right
/// too.
pub type Wanted = (Target, Method);

/// The targets that a run clicks, or only this one.
pub fn wanted(profile: &Profile, only: Option<&str>) -> Vec<Wanted> {
    let own = |target: &Target| target.button.unwrap_or(profile.button);
    let method = |target: &Target, button| rules::method(&target.place, target.way, button);
    if let Some(id) = only {
        let one = profile.targets.iter().filter(|target| target.id == id);
        return one
            .map(|target| (target.clone(), method(target, own(target))))
            .collect();
    }
    let on_a_point = |target: &Target| match profile.mode {
        Mode::Click => method(target, own(target)) == Method::Point,
        Mode::Sequence => profile.sequence.steps.iter().any(|step| match step {
            Step::Click {
                target_id, button, ..
            } if *target_id == target.id => {
                method(target, button.unwrap_or(own(target))) == Method::Point
            }
            _ => false,
        }),
    };
    let one = |target: &Target| {
        let method = if on_a_point(target) {
            Method::Point
        } else {
            Method::Press
        };
        (target.clone(), method)
    };
    profile.used().into_iter().map(one).collect()
}

/// The questions about all the targets that were lost.
pub struct Round {
    lost: Vec<(Target, Vec<isize>)>,
    /// The targets that have a window.
    held: Vec<(Target, isize)>,
    /// How often the person has said no to the first target that is left.
    refused: usize,
}

impl Round {
    /// Each lost target comes with the windows that have something like it, the front one first.
    /// `held` are the others that a run needs.
    pub fn new(held: &[(Target, isize)], lost: Vec<(Target, Vec<isize>)>) -> Round {
        Round {
            lost,
            held: held.to_vec(),
            refused: 0,
        }
    }

    pub fn ask(&self) -> Ask {
        if let Some((target, _)) = self.lost.iter().find(|(_, windows)| windows.is_empty()) {
            return Ask::Missing(target.id.clone());
        }
        let Some((first, windows)) = self.lost.first() else {
            return Ask::Ready;
        };
        // An equal target may be in another window with the same game. The windows that have none
        // yet come first.
        let mut windows = windows.clone();
        windows.sort_by_key(|window| self.has_twin(first, *window));
        let at = self.refused % windows.len();
        let window = windows[at];
        let mut together = vec![first];
        for (other, windows) in &self.lost[1..] {
            let twin = self.has_twin(other, window) || together.iter().any(|one| twins(one, other));
            if windows.contains(&window) && (!twin || windows.len() == 1) {
                together.push(other);
            }
        }
        Ask::Show {
            window,
            targets: together.iter().map(|target| target.id.clone()).collect(),
            at: at + 1,
            of: windows.len(),
        }
    }

    /// What the person says to the last question.
    pub fn answer(&mut self, yes: bool) {
        let Ask::Show {
            window, targets, ..
        } = self.ask()
        else {
            return;
        };
        if !yes {
            self.refused += 1;
            return;
        }
        self.refused = 0;
        let (found, lost) = std::mem::take(&mut self.lost)
            .into_iter()
            .partition(|(target, _)| targets.contains(&target.id));
        self.lost = lost;
        let found: Vec<(Target, Vec<isize>)> = found;
        let found = found.into_iter().map(|(target, _)| (target, window));
        self.held.extend(found);
    }

    /// This window has none of them after all, or it was closed.
    pub fn drop_window(&mut self, window: isize) {
        // The next one takes its number.
        if let Some((_, windows)) = self.lost.first() {
            self.refused %= windows.len().max(1);
        }
        for (_, windows) in &mut self.lost {
            windows.retain(|one| *one != window);
        }
    }

    fn has_twin(&self, target: &Target, window: isize) -> bool {
        let mut held = self.held.iter();
        held.any(|(other, place)| *place == window && twins(target, other))
    }
}

/// Whether nothing but the window can tell them apart.
fn twins(one: &Target, other: &Target) -> bool {
    let (one, other): (&Place, &Place) = (&one.place, &other.place);
    let same = match (&one.control, &other.control) {
        (Some(one), Some(other)) if one.id.is_empty() => one == other,
        (Some(one), Some(other)) => (one.kind, &one.id) == (other.kind, &other.id),
        (None, None) => one.point == other.point,
        _ => false,
    };
    same && one.program.eq_ignore_ascii_case(&other.program) && one.window.kind == other.window.kind
}

/// Pixels between the panel and what is marked.
const GAP: i32 = 16;

/// Where the panel goes if it covers something that is marked. Nothing if it can stay, or if no
/// place of the screen is better.
pub fn aside(panel: Area, marks: &[Area], desk: Area) -> Option<Spot> {
    let free = |x: i32, y: i32| {
        let covers = |mark: &Area| {
            x < mark.x + mark.width + GAP
                && x + panel.width > mark.x - GAP
                && y < mark.y + mark.height + GAP
                && y + panel.height > mark.y - GAP
        };
        !marks.iter().any(covers)
    };
    if free(panel.x, panel.y) {
        return None;
    }
    let beside = marks.iter().flat_map(|mark| {
        [
            (mark.x + mark.width + GAP, panel.y),
            (mark.x - GAP - panel.width, panel.y),
            (panel.x, mark.y + mark.height + GAP),
            (panel.x, mark.y - GAP - panel.height),
        ]
    });
    beside
        .filter(|(x, y)| {
            *x >= desk.x
                && *y >= desk.y
                && x + panel.width <= desk.x + desk.width
                && y + panel.height <= desk.y + desk.height
                && free(*x, *y)
        })
        .min_by_key(|(x, y)| x.abs_diff(panel.x) + y.abs_diff(panel.y))
        .map(|(x, y)| Spot { x, y })
}

/// The same place of a control that has another size or is somewhere else now.
pub fn along(point: Spot, old: Area, new: Area) -> Spot {
    let there = |point: i32, old: (i32, i32), new: (i32, i32)| {
        let way = i64::from(point - old.0) * i64::from(new.1) / i64::from(old.1.max(1));
        new.0 + way.clamp(0, i64::from(new.1.max(1) - 1)) as i32
    };
    Spot {
        x: there(point.x, (old.x, old.width), (new.x, new.width)),
        y: there(point.y, (old.y, old.height), (new.y, new.height)),
    }
}
