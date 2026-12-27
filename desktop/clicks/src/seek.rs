//! Finds targets that are not where they were, for example after a restart. What it finds is a
//! suggestion: the person sees it marked and says whether it is right.
use crate::control::{Control, SEARCH};
use crate::overlay::{Mark, Overlay, Picture, Until};
use crate::window::{self, Window};
use crate::{AGAIN, ANSWER, Aim, Desk, NAMES, WAKE};
use engine::model::{Area, Place, Spot, Target, WindowSpec};
use engine::round::{Wanted, along};
use engine::rules::{self, Host, Method};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use std::time::{Duration, Instant};
use windows::Win32::Foundation::{HWND, POINT};

/// A program that was opened less than this ago may still be busy with its start, above all right
/// after that of the computer.
const OPENING: Duration = Duration::from_secs(20);
/// How long a window may take to show again what is in it.
const SIGHT: Duration = Duration::from_secs(2);
const SOON: Duration = Duration::from_millis(100);
/// Pixels around a point that the panel leaves free, at 100 %.
const ROOM: i32 = 24;

/// Where a target is.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Whereabouts {
    /// In this window, as it was.
    Held(isize),
    /// In this window, which has another size now. A point may mean something else.
    Moved(isize),
    /// Its program was closed, or it was not looked for since OpenClick was opened.
    Lost,
}

impl Desk {
    pub fn whereabouts(&self, wanted: &[Wanted]) -> Vec<Whereabouts> {
        let one = |(target, method): &Wanted| match self.aims.get(&target.id) {
            Some(aim) if aim.window.process() == aim.process => {
                let window = aim.window.0.0 as isize;
                if *method == Method::Point && aim.moved() {
                    Whereabouts::Moved(window)
                } else {
                    Whereabouts::Held(window)
                }
            }
            _ => Whereabouts::Lost,
        };
        wanted.iter().map(one).collect()
    }

    /// The windows that have something like each of these targets, the front one first. A browser
    /// that was never asked for its controls needs up to four seconds, and a program that has just
    /// been opened gets longer.
    pub fn seek(&mut self, targets: &[Target], cancel: &AtomicBool) -> Vec<Vec<isize>> {
        let mut all = Vec::new();
        for target in targets {
            let alike = self.alike(&target.place);
            for window in &alike {
                let met = self.met.entry(window.process());
                met.or_insert_with(Instant::now);
            }
            let start = Instant::now();
            loop {
                let there = alike.iter().filter(|window| self.has(target, **window));
                let found: Vec<&Window> = there.collect();
                let late = |window: &Window| {
                    // Each program wakes up by itself. The one that has the target is awake.
                    if found.iter().any(|one| one.process() == window.process()) {
                        return false;
                    }
                    if window::age(window.process()).is_some_and(|age| age < OPENING) {
                        return true;
                    }
                    let met = self.met.get(&window.process());
                    let asleep = met.is_some_and(|first| first.elapsed() < WAKE);
                    // Firefox tells the identifiers only when it is asked again.
                    let nameless = rules::host(&target.place.window) == Host::Firefox
                        && start.elapsed() < NAMES.1 * NAMES.0;
                    rules::browser(&target.place.window) && (asleep || nameless)
                };
                if !alike.iter().any(late) || cancel.load(Ordering::Relaxed) {
                    all.push(found.iter().map(|window| window.0.0 as isize).collect());
                    break;
                }
                thread::sleep(AGAIN);
            }
        }
        all
    }

    /// The open windows of the same program and kind on this desktop.
    fn alike(&self, place: &Place) -> Vec<Window> {
        let fits = |window: &Window| {
            rules::kind_of(&window.class()) == place.window.kind
                && window.visible()
                && !window.cloaked()
                && window
                    .program()
                    .is_some_and(|program| program.eq_ignore_ascii_case(&place.program))
                && !window::beyond(window.process(), self.trust)
        };
        window::all().into_iter().filter(fits).collect()
    }

    fn has(&self, target: &Target, window: Window) -> bool {
        let place = &target.place;
        if window.answers().is_err() {
            return false;
        }
        match &place.control {
            Some(_) => self.control(place, window).is_some(),
            None => {
                let inner = window.deepest(on_screen(window, place.point));
                !window.minimized() && spec(place, window, inner).as_ref() == Some(&place.window)
            }
        }
    }

    fn control(&self, place: &Place, window: Window) -> Option<Control> {
        let (eyes, control) = self.eyes.as_ref().zip(place.control.as_ref())?;
        let (found, _) = self
            .patience
            .ask(SEARCH, || Control::like(control, eyes, window));
        found
    }

    /// Brings a window behind the panel into sight, marks these targets in it until `cancel`, and
    /// tells where the marks are on the screen. Nothing if one of them is not there. `accept`
    /// takes them.
    pub fn present(
        &mut self,
        window: isize,
        targets: &[Wanted],
        panel: Option<isize>,
        cancel: &Arc<AtomicBool>,
    ) -> Option<Vec<Area>> {
        let handle = |window: isize| Window(HWND(window as *mut _));
        let window = handle(window);
        self.overlay = None;
        self.suggested.clear();
        let hidden = window.minimized();
        window.uncover(panel.map(handle));
        let start = Instant::now();
        let mut before = None;
        loop {
            let mut one = |(target, _): &Wanted| self.aim(target, window);
            let found: Option<Vec<Aim>> = targets.iter().map(&mut one).collect();
            // The page of a browser comes a moment after its window.
            let whole = found.as_ref().is_some_and(|aims| {
                let same = |(aim, (target, _)): (&Aim, &Wanted)| {
                    aim.place.window.inner == target.place.window.inner
                };
                aims.iter().zip(targets).all(same)
            });
            // While a minimized window comes back, the places that its program tells are still
            // those of a window that is far outside of the screen.
            let places: Option<Vec<Place>> = found
                .as_ref()
                .map(|aims| aims.iter().map(|aim| aim.place.clone()).collect());
            let still = !hidden || (!window.minimized() && places == before);
            before = places;
            if !(whole && still) && start.elapsed() < SIGHT {
                thread::sleep(SOON);
                continue;
            }
            let aims = found?;
            let marks: Vec<Mark> = aims
                .iter()
                .zip(targets)
                .map(|(aim, (_, method))| aim.mark(*method))
                .collect();
            let areas = marks.iter().map(|mark| room(*mark, window)).collect();
            let ids = targets.iter().map(|(target, _)| target.id.clone());
            self.suggested = ids.zip(aims).collect();
            let until = Until(cancel.clone());
            self.overlay = Overlay::new(|| Some(until));
            if let Some(overlay) = &self.overlay {
                overlay.show(Picture { marks, label: None });
            }
            return Some(areas);
        }
    }

    /// The person says that the marked targets are right. Gives their new places.
    pub fn accept(&mut self) -> Vec<(String, Place)> {
        self.overlay = None;
        let new = std::mem::take(&mut self.suggested);
        let places = new.iter().map(|(id, aim)| (id.clone(), aim.place.clone()));
        let places = places.collect();
        self.aims.extend(new);
        places
    }

    /// The target in this window as it is now.
    fn aim(&mut self, target: &Target, window: Window) -> Option<Aim> {
        let old = &target.place;
        // The person has said before that this is the window. Only its size is new.
        let known = self.aims.get(&target.id);
        let known = known.is_some_and(|aim| {
            aim.window == window && aim.process == window.process() && aim.moved()
        });
        let control = self.control(old, window);
        let (width, height) = window.size()?;
        let dpi = window.dpi();
        let point = match (&old.control, &control) {
            (Some(was), Some(now)) => along(old.point, was.area, now.spec.area),
            (Some(_), None) if !known => return None,
            _ => {
                let scaled = |pixels: i32| {
                    let now = i64::from(pixels) * i64::from(dpi) / i64::from(old.window.dpi);
                    i32::try_from(now).unwrap_or(pixels)
                };
                let point = Spot {
                    x: scaled(old.point.x),
                    y: scaled(old.point.y),
                };
                if !(0..width).contains(&point.x) || !(0..height).contains(&point.y) {
                    return None;
                }
                point
            }
        };
        let screen = on_screen(window, point);
        let inner = window.deepest(screen);
        let spec = spec(old, window, inner)?;
        if control.is_none() && !known && spec != old.window {
            return None;
        }
        let page = self.eyes.as_ref().and_then(|eyes| {
            let (page, _) = self.patience.ask(ANSWER, || match &control {
                Some(control) => control.page(eyes),
                None => eyes.look(screen, window).1,
            });
            page
        });
        // A tab behind another one cannot be shown to the person.
        if page.as_ref().is_some_and(|page| page.out_of_sight()) {
            return None;
        }
        let tab = self.eyes.as_ref().and_then(|eyes| {
            let firefox = rules::host(&spec) == Host::Firefox;
            firefox.then(|| self.patience.ask(ANSWER, || eyes.tab(window)).0)?
        });
        let place = Place {
            program: old.program.clone(),
            window: spec,
            point,
            control: control.as_ref().map(|control| control.spec.clone()),
        };
        place.check().ok()?;
        Some(Aim {
            place,
            window,
            process: window.process(),
            inner,
            offset: inner.place_of(screen),
            size: inner.size().unwrap_or_default(),
            page,
            tab,
            control,
        })
    }
}

impl Aim {
    /// Whether its point may mean something else, because the window has another size.
    fn moved(&self) -> bool {
        let old = &self.place.window;
        let now = self.window.size().map(|(w, h)| (w, h, self.window.dpi()));
        let part = self.inner.exists().then(|| self.inner.size()).flatten();
        !self.window.minimized()
            && (now != Some((old.width, old.height, old.dpi))
                || part.is_some_and(|size| size != self.size))
    }
}

fn on_screen(window: Window, point: Spot) -> POINT {
    window.on_screen(POINT {
        x: point.x,
        y: point.y,
    })
}

/// The window as it is now, with the part that gets the click.
fn spec(old: &Place, window: Window, inner: Window) -> Option<WindowSpec> {
    let (width, height) = window.size()?;
    Some(WindowSpec {
        kind: old.window.kind.clone(),
        inner: if inner == window {
            String::new()
        } else {
            rules::kind_of(&inner.class())
        },
        width,
        height,
        dpi: window.dpi(),
    })
}

/// What the panel must not cover.
fn room(mark: Mark, window: Window) -> Area {
    match mark {
        Mark::Frame(area) => Area {
            x: area.left,
            y: area.top,
            width: area.right - area.left,
            height: area.bottom - area.top,
        },
        Mark::Cross(point) => {
            let around = ROOM * window.dpi() as i32 / 96;
            Area {
                x: point.x - around,
                y: point.y - around,
                width: 2 * around,
                height: 2 * around,
            }
        }
    }
}
