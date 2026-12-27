//! Everything that OpenClick does to other programs: it finds what the person points at,
//! presses it or clicks on it, and tells why it cannot. The engine decides when.
#![cfg(windows)]

mod choose;
mod control;
mod cursor;
mod eyes;
mod overlay;
mod own;
mod page;
mod patience;
mod point;
mod seek;
mod window;

pub use choose::Labels;
use control::{Control, Press, SEARCH, State};
use cursor::Cursor;
use engine::model::{Place, Spot, Target, WindowSpec};
use engine::rules::{self, Host, Method};
use engine::run::{Found, Order, Outcome, Wait};
use engine::runner::{Clock, Hand};
use eyes::Eyes;
use overlay::Overlay;
pub use own::{front, full_speed, taskbar_answers};
use page::{Page, Tab};
use patience::Patience;
pub use seek::Whereabouts;
use std::collections::{HashMap, HashSet};
use std::thread;
use std::time::{Duration, Instant};
use window::Window;
use windows::Win32::Foundation::POINT;
use windows::Win32::System::WindowsProgramming::{
    QueryInterruptTimePrecise, QueryUnbiasedInterruptTimePrecise,
};

/// Why something cannot be chosen.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Refusal {
    /// A window of OpenClick.
    Own,
    /// The taskbar, the Start menu, the desktop or something that belongs to them.
    Shell,
    /// It runs as administrator, and OpenClick does not.
    Administrator,
    Nothing,
}

/// A target that was found in this session: what the file keeps, and the real things.
pub struct Aim {
    pub place: Place,
    window: Window,
    process: u32,
    /// The window that gets the clicks. It can be the same one.
    inner: Window,
    /// Where the click lands inside of it, and the size that it had then.
    offset: POINT,
    size: (i32, i32),
    page: Option<Page>,
    tab: Option<Tab>,
    control: Option<Control>,
}

/// Why the click cannot be made now.
#[derive(Clone, Copy, Debug)]
pub(crate) enum Halt {
    Wait(Wait),
    /// This click is left out, and the next one can come.
    Disabled,
    Resized,
    Closed,
    Failed,
}

impl From<Halt> for Outcome {
    fn from(halt: Halt) -> Outcome {
        match halt {
            Halt::Wait(wait) => Outcome::Blocked(wait),
            Halt::Disabled => Outcome::Skipped,
            Halt::Resized => Outcome::Resized,
            Halt::Closed => Outcome::Closed,
            Halt::Failed => Outcome::Failed,
        }
    }
}

impl From<Halt> for Found {
    fn from(halt: Halt) -> Found {
        match halt {
            Halt::Wait(wait) => Found::Still(wait),
            Halt::Disabled => Found::Ready,
            Halt::Resized => Found::Resized,
            Halt::Closed => Found::Closed,
            Halt::Failed => Found::Failed,
        }
    }
}

/// Browsers build the list of their controls only after somebody asks for it.
const WAKE: Duration = Duration::from_secs(4);
const AGAIN: Duration = Duration::from_millis(500);
/// Firefox does the same with the identifiers.
const NAMES: (u32, Duration) = (5, Duration::from_millis(100));
/// For a press, and for every other question that needs no search.
const ANSWER: Duration = Duration::from_secs(3);
/// A click that has taken longer does not begin once more.
const ONCE_MORE: Duration = Duration::from_secs(1);

/// Use it on one thread only. `Runner` does that.
pub struct Desk {
    eyes: Option<Eyes>,
    patience: Patience,
    /// How far Windows trusts us.
    trust: Option<u32>,
    /// When each program was asked for the first time.
    met: HashMap<u32, Instant>,
    aims: HashMap<String, Aim>,
    /// The person is asked whether these are the right ones.
    suggested: HashMap<String, Aim>,
    /// What is marked on the screen.
    overlay: Option<Overlay>,
    /// For the clicks where the pointer is.
    cursor: Cursor,
}

impl Desk {
    pub fn new() -> Desk {
        window::use_physical_pixels();
        Desk {
            eyes: Eyes::new(),
            patience: Patience::new(),
            trust: window::trust(std::process::id()),
            met: HashMap::new(),
            aims: HashMap::new(),
            suggested: HashMap::new(),
            overlay: None,
            cursor: Cursor::default(),
        }
    }

    /// What a click at this place of the screen would reach. It waits up to four seconds
    /// for a browser that has never been asked for its controls.
    pub fn at(&mut self, x: i32, y: i32) -> Result<Aim, Refusal> {
        let screen = POINT { x, y };
        let mut aim = self.glance(screen)?;
        let start = Instant::now();
        while aim.control.is_none() && rules::browser(&aim.place.window) && start.elapsed() < WAKE {
            // It can show the page before what is in it. After that time, a browser that has
            // shown its page twice has nothing more to say.
            let known = self.met.get(&aim.process);
            let awake = aim.page.is_some() && known.is_none_or(|first| first.elapsed() >= WAKE);
            thread::sleep(AGAIN);
            aim = self.glance(screen)?;
            if awake && aim.page.is_some() {
                break;
            }
        }
        if rules::host(&aim.place.window) != Host::Firefox {
            return Ok(aim);
        }
        let named = |aim: &Aim| {
            let control = aim.control.as_ref();
            control.is_none_or(|control| !control.spec.id.is_empty())
        };
        for _ in 0..NAMES.0 {
            if named(&aim) {
                break;
            }
            thread::sleep(NAMES.1);
            aim = self.glance(screen)?;
        }
        if let Some(eyes) = &self.eyes {
            (aim.tab, _) = self.patience.ask(ANSWER, || eyes.tab(aim.window));
        }
        Ok(aim)
    }

    /// What can be seen there at once.
    fn glance(&mut self, screen: POINT) -> Result<Aim, Refusal> {
        let (window, part) = window::at(screen, self.trust)?;
        let program = window.program().ok_or(Refusal::Administrator)?;
        let inner = part.deepest(screen);
        let (width, height) = window.size().ok_or(Refusal::Nothing)?;
        let point = window.place_of(screen);
        let spec = WindowSpec {
            kind: rules::kind_of(&window.class()),
            inner: if inner == window {
                String::new()
            } else {
                rules::kind_of(&inner.class())
            },
            width,
            height,
            dpi: window.dpi(),
        };
        let process = window.process();
        self.met.entry(process).or_insert_with(Instant::now);
        let ((control, page), _) = match &self.eyes {
            Some(eyes) => self.patience.ask(ANSWER, || eyes.look(screen, window)),
            None => Default::default(),
        };
        let place = Place {
            program,
            window: spec,
            point: Spot {
                x: point.x,
                y: point.y,
            },
            control: control.as_ref().map(|control| control.spec.clone()),
        };
        // The file would refuse it, for example because a window has no name.
        place.check().map_err(|_| Refusal::Nothing)?;
        Ok(Aim {
            place,
            window,
            process,
            inner,
            offset: inner.place_of(screen),
            size: inner.size().unwrap_or_default(),
            page,
            tab: None,
            control,
        })
    }

    pub fn bind(&mut self, id: &str, aim: Aim) {
        self.aims.insert(id.into(), aim);
    }

    /// Forgets every other target.
    pub fn keep(&mut self, ids: &HashSet<String>) {
        self.aims.retain(|id, _| ids.contains(id));
    }

    /// Everything that has to be right before a click, in one place.
    fn check(&mut self, id: &str, method: Method) -> Result<(), Halt> {
        let aim = self.aims.get_mut(id).ok_or(Halt::Failed)?;
        if aim.window.process() != aim.process {
            return Err(Halt::Closed);
        }
        let state = self.patience.answer(ANSWER, || {
            aim.window.answers()?;
            match method {
                Method::Press => aim.ready_to_press(self.eyes.as_ref()),
                Method::Point => aim.ready_to_point(),
            }
        })?;
        match state {
            State::Ready => Ok(()),
            State::Disabled => Err(Halt::Disabled),
            State::Gone => self.patience.answer(SEARCH, || {
                let eyes = self.eyes.as_ref().ok_or(Halt::Failed)?;
                match method {
                    Method::Press => aim.find_control(eyes),
                    Method::Point => aim.find_page(eyes),
                }
            }),
        }
    }

    fn press(&mut self, id: &str) -> Press {
        let Some(control) = self.aims.get_mut(id).and_then(|aim| aim.control.as_mut()) else {
            return Press::Denied;
        };
        let start = awake();
        let (press, ended) = self.patience.ask(ANSWER, || control.press());
        // Nothing ends a press through UI Automation. It waits until the program answers, and
        // then says that all went well.
        let late = awake().saturating_sub(start) >= ANSWER;
        match press {
            Press::Done if !late => Press::Done,
            Press::Done => Press::Unsure,
            _ if ended => Press::Unsure,
            press => press,
        }
    }
}

impl Default for Desk {
    fn default() -> Desk {
        Desk::new()
    }
}

impl Aim {
    fn ready_to_point(&mut self) -> Result<State, Halt> {
        let spec = &self.place.window;
        let minimized = self.window.minimized();
        let now = self.window.size().map(|(w, h)| (w, h, self.window.dpi()));
        if !minimized && now != Some((spec.width, spec.height, spec.dpi)) {
            return Err(Halt::Resized);
        }
        let host = rules::host(spec);
        let sight = Err(Halt::Wait(Wait::Sight));
        let gone = Err(Halt::Wait(Wait::Gone));
        match host {
            Host::Firefox => match self.tab.as_ref().map(Tab::in_front).transpose()? {
                None | Some(Some(true)) => {}
                Some(Some(false)) => return sight,
                // The person closed the tab.
                Some(None) => return gone,
            },
            Host::Page => {
                if minimized || !(self.inner.exists() || self.has_other_inner()) {
                    return sight;
                }
                if !self.inner.visible() || self.inner.root() != self.window {
                    return sight;
                }
            }
            Host::Other => {
                if minimized || self.window.cloaked() || window::locked() {
                    return sight;
                }
                if !(self.inner.exists() || self.has_other_inner()) {
                    return gone;
                }
                let there = self.inner.on_screen(self.offset);
                if Window::under(there).map(Window::root) != Some(self.window) {
                    return sight;
                }
            }
        }
        // What gets the click can change inside a window that does not.
        if !minimized && self.inner.size() != Some(self.size) {
            return Err(Halt::Resized);
        }
        // It can belong to another program, as in one that shows a page with WebView2.
        if self.inner != self.window && self.inner.process() != self.process {
            self.inner.answers()?;
        }
        match &self.page {
            Some(page) if !page.still_there()? => Ok(State::Gone),
            _ => Ok(State::Ready),
        }
    }

    fn find_page(&mut self, eyes: &Eyes) -> Result<(), Halt> {
        let inner = (rules::host(&self.place.window) != Host::Firefox).then_some(self.inner);
        let found = match &self.page {
            Some(page) => page.again(eyes, inner)?,
            None => None,
        };
        if found.is_none() {
            return Err(Halt::Wait(Wait::Gone));
        }
        self.page = found;
        Ok(())
    }

    /// A page that loads can get a new window of its own, in the place of the old one.
    fn has_other_inner(&mut self) -> bool {
        let there = self.window.on_screen(POINT {
            x: self.place.point.x,
            y: self.place.point.y,
        });
        let other = self.window.deepest(there);
        let same = other != self.window
            && rules::kind_of(&other.class()) == self.place.window.inner
            && other.size() == Some(self.size);
        if same {
            self.inner = other;
        }
        same
    }

    fn ready_to_press(&mut self, eyes: Option<&Eyes>) -> Result<State, Halt> {
        let Some((eyes, control)) = eyes.zip(self.control.as_ref()) else {
            return Err(Halt::Failed);
        };
        let edge = self.place.program.eq_ignore_ascii_case("msedge.exe");
        if !edge || (self.inner.exists() && self.inner.visible()) {
            return control.state();
        }
        // Edge hides the window of a page that nobody can see, and after a while it puts the
        // page to sleep. A page that was loaded again has a new window.
        let asleep = Halt::Wait(Wait::Edge);
        let kind = &self.place.window.inner;
        let part = self.window.part_in_sight(kind).ok_or(asleep)?;
        let state = control.state()?;
        if !matches!(state, State::Gone) {
            if let Some(page) = &self.page
                && !page.belongs_to(eyes, self.window)?
            {
                return Err(asleep);
            }
            self.inner = part;
        }
        Ok(state)
    }

    fn find_control(&mut self, eyes: &Eyes) -> Result<(), Halt> {
        let control = self.control.as_ref().ok_or(Halt::Failed)?;
        let origin = self.window.on_screen(POINT::default());
        let windows = [self.inner, self.window];
        let Some((found, page)) = control.again(eyes, windows, origin, self.page.as_ref())? else {
            return Err(Halt::Wait(Wait::Gone));
        };
        let state = found.state()?;
        self.control = Some(found);
        if page.is_some() {
            self.page = page;
        }
        match state {
            State::Ready => Ok(()),
            State::Disabled => Err(Halt::Disabled),
            State::Gone => Err(Halt::Wait(Wait::Gone)),
        }
    }
}

impl Hand for Desk {
    fn click(&mut self, target: Option<&Target>, order: &Order) -> Outcome {
        let Some(target) = target else {
            return self.cursor.click(order, self.trust);
        };
        let Some(place) = self.aims.get(&target.id).map(|aim| &aim.place) else {
            return Outcome::Failed;
        };
        let method = rules::method(place, target.way, order.button);
        let start = Instant::now();
        // Its program can draw the control again right before the press.
        for _ in 0..2 {
            if start.elapsed() > ONCE_MORE {
                break;
            }
            if let Err(halt) = self.check(&target.id, method) {
                return halt.into();
            }
            // After a long search there is no time left for a press. The next look goes on.
            if start.elapsed() > SEARCH {
                return Outcome::Blocked(Wait::Silent);
            }
            if method == Method::Point {
                let Some(aim) = self.aims.get(&target.id) else {
                    return Outcome::Failed;
                };
                let hold = Duration::from_secs_f64(rules::hold(order.interval_ms) / 1000.0);
                return match point::click(aim.inner, aim.offset, order.button, hold) {
                    Ok(()) => Outcome::Sent,
                    Err(halt) => halt.into(),
                };
            }
            match self.press(&target.id) {
                Press::Done => return Outcome::Sent,
                Press::Disabled => return Outcome::Skipped,
                Press::Unsure => return Outcome::Unsure(Wait::Silent),
                Press::Denied => return Outcome::Failed,
                Press::Gone => {}
            }
        }
        Outcome::Blocked(Wait::Gone)
    }

    fn look(&mut self, target: Option<&Target>, order: &Order) -> Found {
        let Some(target) = target else {
            return self.cursor.look(order, self.trust);
        };
        let Some(place) = self.aims.get(&target.id).map(|aim| &aim.place) else {
            return Found::Failed;
        };
        let method = rules::method(place, target.way, order.button);
        match self.check(&target.id, method) {
            Ok(()) => Found::Ready,
            Err(halt) => halt.into(),
        }
    }
}

/// The time that the computer has been awake.
fn awake() -> Duration {
    // SAFETY: it only reads the clock, in units of 100 nanoseconds.
    Duration::from_nanos(unsafe { QueryUnbiasedInterruptTimePrecise() }.saturating_mul(100))
}

/// The clock of Windows that goes on while the computer sleeps.
pub struct Time;

impl Clock for Time {
    fn now(&self) -> f64 {
        // SAFETY: it only reads the clock, in units of 100 nanoseconds.
        let now = unsafe { QueryInterruptTimePrecise() };
        now as f64 / 10_000.0
    }
}
