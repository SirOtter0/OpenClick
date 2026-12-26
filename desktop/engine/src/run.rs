//! One run, from Start to its end. It has no clock and touches no window: it is told the
//! time and what happened to each click, and says what to do next.
use crate::model::{At, Button, Limit, Mode};
use crate::program::{Cursor, Instruction, Program, next_beat};
use serde::Serialize;
use std::sync::atomic::{AtomicU64, Ordering};

/// After a wait it goes on only when the target has been there for a moment.
const SETTLE: f64 = 500.0;
const LOOK: f64 = 250.0;
/// After this time it looks less often.
const PATIENCE: f64 = 30_000.0;
const LOOK_SELDOM: f64 = 5_000.0;
/// A shorter wait is not worth a notice.
const LONG: f64 = 10_000.0;
/// Two calls are never so far apart, unless the computer slept in between.
const SLEEP: f64 = 10_000.0;
/// The same if a program that does not answer has held up the hand.
const HANG: f64 = 60_000.0;
/// The person moves the pointer and wants the clicks to follow.
const FOLLOW: f64 = 50.0;
const FOLLOW_SELDOM: f64 = 250.0;
/// Somebody looks at that program at this moment.
const SOON: f64 = 2_000.0;
/// Until it asks again whether the person has finished.
const MOMENT: f64 = 10.0;

/// Never repeated, so that a late answer cannot be taken for one of another run.
static TICKET: AtomicU64 = AtomicU64::new(1);

fn ticket() -> u64 {
    TICKET.fetch_add(1, Ordering::Relaxed)
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Wait {
    /// The window or the page is out of sight, and this way of clicking needs it.
    Sight,
    /// Edge puts pages to sleep that nobody can see.
    Edge,
    /// The control is not there, or the page shows something else.
    Gone,
    /// The program does not answer.
    Silent,
    /// The pointer is on something that never gets a click, or it has just been there.
    Away,
    /// Windows does not let OpenClick click in a program that runs as administrator.
    Administrator,
}

impl Wait {
    /// Whether it waits for the pointer and not for a target.
    fn follows(self) -> bool {
        matches!(self, Wait::Away | Wait::Administrator)
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Pause {
    Person,
    /// The window has another size, so the point is another one.
    Resized,
    Slept,
    /// The screen is locked, or Windows asks something and lets nobody else click.
    Locked,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum End {
    Person,
    Limit,
    Done,
    /// The program was closed.
    Closed,
    /// Windows refused the click.
    Failed,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(tag = "phase", content = "why", rename_all = "camelCase")]
pub enum Phase {
    Running,
    Waiting(Wait),
    Paused(Pause),
    Ended(End),
}

/// One click to make, or the target to look at while it waits.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Order {
    pub ticket: u64,
    /// Another one each time that the person starts or resumes the run.
    pub start: u64,
    /// None is where the pointer is.
    pub target: Option<usize>,
    pub button: Button,
    pub interval_ms: f64,
    pub due: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Next {
    /// Nothing until the person does something.
    Rest,
    /// Ask again at this time.
    Until(f64),
    Click(Order),
    Look(Order),
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Outcome {
    /// The program accepted it.
    Sent,
    /// The control is disabled. The run goes on without this click.
    Skipped,
    /// Nothing was sent. The same click comes when the wait is over.
    Blocked(Wait),
    /// It had begun, so nobody knows. It counts and is not repeated.
    Unsure(Wait),
    /// Nothing was sent, because the person needs the mouse or the keys for a moment.
    Later,
    Locked,
    Resized,
    Closed,
    Failed,
}

impl Outcome {
    /// For the panel, after a single click.
    pub fn name(self) -> &'static str {
        match self {
            Outcome::Sent => "sent",
            Outcome::Skipped => "skipped",
            Outcome::Blocked(wait) | Outcome::Unsure(wait) => match wait {
                Wait::Sight => "sight",
                Wait::Edge => "edge",
                Wait::Gone => "gone",
                Wait::Silent => "silent",
                Wait::Away => "away",
                Wait::Administrator => "administrator",
            },
            Outcome::Later => "later",
            Outcome::Locked => "locked",
            Outcome::Resized => "resized",
            Outcome::Closed => "closed",
            Outcome::Failed => "failed",
        }
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Found {
    Ready,
    Still(Wait),
    Locked,
    Resized,
    Closed,
    Failed,
}

/// What the person should hear about, because they did not do it.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Notice {
    Waiting(Wait),
    Paused(Pause),
    Ended(End),
}

/// The same numbers as in the extension, `Snapshot` in `src/core/engine.ts`.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Stats {
    pub state: &'static str,
    pub error: Option<&'static str>,
    pub mode: Mode,
    pub awaiting: bool,
    pub requested_cps: f64,
    pub actions: u64,
    pub events: u64,
    pub elapsed_ms: f64,
    pub effective_cps: f64,
    pub mean_lag_ms: f64,
    pub max_lag_ms: f64,
    pub remaining_delay_ms: f64,
    pub run_actions: u64,
    pub run_elapsed_ms: f64,
    pub action_index: usize,
    pub action_count: usize,
    pub repetition: u32,
    pub loops: u64,
    pub progress: Option<f64>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Status {
    #[serde(flatten)]
    pub phase: Phase,
    pub at: At,
    pub stats: Stats,
}

impl Status {
    /// There is something to stop.
    pub fn active(&self) -> bool {
        !matches!(self.phase, Phase::Ended(_))
    }

    pub fn paused(&self) -> bool {
        matches!(self.phase, Phase::Paused(_))
    }
}

#[derive(Default)]
struct Counter {
    first: f64,
    last: f64,
    count: u64,
    events: u64,
    lag: f64,
    max_lag: f64,
    since: f64,
}

impl Counter {
    fn sent(&mut self, at: f64, lag: f64, events: u64) {
        if self.count == 0 {
            self.first = at;
        }
        self.last = at;
        self.count += 1;
        self.events += events;
        self.lag += lag;
        self.max_lag = self.max_lag.max(lag);
    }
}

struct Flight {
    order: Order,
    fired: f64,
}

pub struct Run {
    start: u64,
    cursor: Cursor,
    mode: Mode,
    rate_ms: f64,
    counter: Counter,
    /// Clicks for the limit. Setting the counter to zero does not change it.
    count: u64,
    phase: Phase,
    /// The time of the run is `now - began` while it runs, and never less than `frozen`.
    began: f64,
    frozen: f64,
    /// When the present instruction is due, in the time of the run.
    deadline: f64,
    /// The click that was ordered and has no answer yet.
    flight: Option<Flight>,
    /// The target that it waits for, since when, and when to look again.
    held: Option<Order>,
    since: f64,
    look_at: f64,
    last_call: f64,
    untold: bool,
}

impl Run {
    pub fn new(program: Program, mode: Mode, rate_ms: f64, delay_ms: u32, now: f64) -> Run {
        let cursor = Cursor::new(program);
        let deadline = match cursor.current() {
            Instruction::Wait(ms) => ms,
            Instruction::Click(_) => 0.0,
        };
        let delay = f64::from(delay_ms);
        Run {
            start: ticket(),
            cursor,
            mode,
            rate_ms,
            counter: Counter::default(),
            count: 0,
            phase: Phase::Running,
            began: now + delay,
            frozen: -delay,
            deadline,
            flight: None,
            held: None,
            since: now,
            look_at: now,
            last_call: now,
            untold: false,
        }
    }

    pub fn phase(&self) -> Phase {
        self.phase
    }

    pub fn active(&self) -> bool {
        !matches!(self.phase, Phase::Ended(_))
    }

    fn position(&self, now: f64) -> f64 {
        match self.phase {
            Phase::Running => (now - self.began).max(self.frozen),
            _ => self.frozen,
        }
    }

    fn halt(&mut self, pause: Pause, at: f64) {
        self.frozen = at;
        self.phase = Phase::Paused(pause);
        self.untold = pause != Pause::Person;
    }

    fn end(&mut self, end: End, at: f64) {
        self.frozen = at;
        self.phase = Phase::Ended(end);
        self.untold = end != End::Person;
    }

    /// Moves to the next instruction, or ends the run after the last one.
    fn advance(&mut self, fired: f64, finished: f64) {
        let done = self.cursor.current();
        if !self.cursor.advance() {
            self.end(End::Done, finished);
            return;
        }
        self.deadline = match (done, self.cursor.current()) {
            // A wait is the whole gap. It takes the place of the interval before it.
            (_, Instruction::Wait(ms)) => fired + ms,
            (Instruction::Wait(_), _) => finished,
            (Instruction::Click(click), _) => {
                next_beat(self.deadline, click.interval_ms, fired, finished)
            }
        };
    }

    fn slept(&mut self, now: f64, silent: bool) -> bool {
        let slept = now - self.last_call > if silent { HANG } else { SLEEP };
        if slept {
            self.halt(Pause::Slept, self.position(self.last_call));
        }
        self.last_call = now;
        slept
    }

    /// What to do at this time. Ask again after each answer.
    pub fn next(&mut self, now: f64) -> Next {
        let moving = matches!(self.phase, Phase::Running | Phase::Waiting(_));
        if self.flight.is_some() || !moving || self.slept(now, false) {
            return Next::Rest;
        }
        if let (Phase::Waiting(_), Some(order)) = (self.phase, self.held) {
            return if now < self.look_at {
                Next::Until(self.look_at)
            } else {
                Next::Look(order)
            };
        }
        let limit = match self.cursor.program.limit {
            Limit::Duration { value } => f64::from(value),
            _ => f64::INFINITY,
        };
        while self.phase == Phase::Running {
            let planned = self.deadline.min(limit).max(self.frozen);
            if now < self.began + planned {
                return Next::Until(self.began + planned);
            }
            // The subtraction can lose the last digit, which must not cost the limit.
            let fired = (now - self.began).max(planned);
            if fired >= limit {
                self.end(End::Limit, fired);
                break;
            }
            match self.cursor.current() {
                Instruction::Wait(_) => self.advance(fired, fired),
                Instruction::Click(click) => {
                    let order = Order {
                        ticket: ticket(),
                        start: self.start,
                        target: click.target,
                        button: click.button,
                        interval_ms: click.interval_ms,
                        due: self.began + self.deadline,
                    };
                    self.flight = Some(Flight { order, fired });
                    return Next::Click(order);
                }
            }
        }
        Next::Rest
    }

    pub fn clicked(&mut self, ticket: u64, now: f64, outcome: Outcome) {
        let Some(Flight { order, fired }) =
            self.flight.take_if(|flight| flight.order.ticket == ticket)
        else {
            return;
        };
        let unsure = matches!(outcome, Outcome::Unsure(_));
        if unsure || outcome == Outcome::Sent {
            // Also after Stop: the click was made. A limit is the most that may arrive.
            let events = if order.button == Button::Double { 2 } else { 1 };
            self.counter
                .sent(fired, (fired - self.deadline).max(0.0), events);
            self.count += 1;
        }
        if !self.active() {
            return;
        }
        let silent = matches!(
            outcome,
            Outcome::Blocked(Wait::Silent) | Outcome::Unsure(Wait::Silent)
        );
        let asleep = now - self.last_call > if silent { HANG } else { SLEEP };
        let finished = if unsure {
            fired
        } else {
            self.position(if asleep { self.last_call } else { now })
        };
        self.last_call = now;
        match outcome {
            Outcome::Sent | Outcome::Unsure(_) if self.limit_reached() => {
                self.end(End::Limit, finished)
            }
            Outcome::Sent | Outcome::Unsure(_) | Outcome::Skipped => self.advance(fired, finished),
            // Nobody was late, so the beat begins again there.
            Outcome::Later => self.deadline = finished + MOMENT,
            Outcome::Blocked(_) | Outcome::Resized | Outcome::Locked => {}
            Outcome::Closed => self.end(End::Closed, finished),
            Outcome::Failed => self.end(End::Failed, finished),
        }
        // The person may have paused in the meantime, and the run may just have ended.
        if self.phase != Phase::Running {
            return;
        }
        match outcome {
            Outcome::Blocked(wait) | Outcome::Unsure(wait) => {
                self.phase = Phase::Waiting(wait);
                self.frozen = fired;
                self.held = Some(order);
                self.since = now;
                self.look_at = now + self.gap(wait, now);
                self.untold = true;
            }
            Outcome::Resized => self.halt(Pause::Resized, fired),
            Outcome::Locked => self.halt(Pause::Locked, fired),
            _ => {}
        }
        if asleep {
            self.halt(Pause::Slept, self.position(self.began + finished));
        }
    }

    /// Until the next look.
    fn gap(&self, wait: Wait, now: f64) -> f64 {
        match (wait.follows(), now - self.since < PATIENCE) {
            (false, true) => LOOK,
            (false, false) => LOOK_SELDOM,
            (true, true) => FOLLOW,
            (true, false) => FOLLOW_SELDOM,
        }
    }

    fn limit_reached(&self) -> bool {
        matches!(self.cursor.program.limit, Limit::Count { value } if self.count >= u64::from(value))
    }

    /// The answer to `Next::Look`.
    pub fn looked(&mut self, now: f64, found: Found) {
        let silent = found == Found::Still(Wait::Silent);
        let Phase::Waiting(last) = self.phase else {
            return;
        };
        if self.slept(now, silent) {
            return;
        }
        match found {
            Found::Ready => {
                self.phase = Phase::Running;
                // The pointer has already rested.
                let settle = if last.follows() { 0.0 } else { SETTLE };
                self.began = now + settle - self.frozen;
                self.untold = false;
            }
            Found::Still(wait) => {
                self.phase = Phase::Waiting(wait);
                // It is about the program under the pointer, and this one has just come.
                if wait == Wait::Administrator && last != wait {
                    self.since = now;
                    self.untold = true;
                }
                self.look_at = now + self.gap(wait, now);
            }
            Found::Locked => self.halt(Pause::Locked, self.frozen),
            Found::Resized => self.halt(Pause::Resized, self.frozen),
            Found::Closed => self.end(End::Closed, self.frozen),
            Found::Failed => self.end(End::Failed, self.frozen),
        }
    }

    pub fn pause(&mut self, now: f64) {
        if matches!(self.phase, Phase::Running | Phase::Waiting(_)) {
            self.halt(Pause::Person, self.position(now));
        }
    }

    pub fn resume(&mut self, now: f64) {
        if matches!(self.phase, Phase::Paused(_)) {
            self.start = ticket();
            self.phase = Phase::Running;
            self.began = now - self.frozen;
            self.last_call = now;
            self.untold = false;
        }
    }

    pub fn stop(&mut self, now: f64) {
        if self.active() {
            self.end(End::Person, self.position(now));
        }
    }

    /// Sets the counter to zero. The limits do not change.
    pub fn reset(&mut self, now: f64) {
        self.counter = Counter {
            since: self.position(now).max(0.0),
            ..Counter::default()
        };
    }

    /// Tells once what the person did not do and cannot see.
    pub fn notice(&mut self, now: f64) -> Option<Notice> {
        let follows = self.cursor.program.at == At::Pointer;
        let waited = now - self.since;
        let notice = match self.phase {
            Phase::Waiting(Wait::Away) => return None,
            Phase::Ended(End::Limit | End::Done) if follows => return None,
            Phase::Waiting(Wait::Administrator) if waited >= SOON => {
                Notice::Waiting(Wait::Administrator)
            }
            Phase::Waiting(wait) if waited >= LONG => Notice::Waiting(wait),
            Phase::Paused(pause) => Notice::Paused(pause),
            Phase::Ended(end) => Notice::Ended(end),
            _ => return None,
        };
        std::mem::take(&mut self.untold).then_some(notice)
    }

    pub fn status(&self, now: f64) -> Status {
        let Counter {
            first, last, count, ..
        } = self.counter;
        let Cursor {
            program,
            index,
            repetition,
            completed,
        } = &self.cursor;
        let position = self.position(now);
        let elapsed = position.max(0.0);
        let span = (if self.active() { elapsed } else { last }) - first;
        let steps = program.instructions.len();
        let progress = match program.limit {
            Limit::Count { value } => Some(self.count as f64 / f64::from(value)),
            Limit::Duration { value } => Some((elapsed / f64::from(value)).min(1.0)),
            Limit::Infinite if program.loops > 0 => {
                let part = *index as f64 / steps as f64;
                Some((*completed as f64 + part) / f64::from(program.loops))
            }
            Limit::Infinite => None,
        };
        let interval = match self.cursor.current() {
            Instruction::Click(click) => click.interval_ms,
            Instruction::Wait(_) => self.rate_ms,
        };
        Status {
            phase: self.phase,
            at: program.at,
            stats: Stats {
                state: match self.phase {
                    Phase::Running | Phase::Waiting(_) => "RUNNING",
                    Phase::Paused(_) => "PAUSED",
                    Phase::Ended(_) => "IDLE",
                },
                error: None,
                mode: self.mode,
                awaiting: matches!(self.phase, Phase::Waiting(_)),
                requested_cps: 1000.0 / interval,
                actions: count,
                events: self.counter.events,
                elapsed_ms: (elapsed - self.counter.since).max(0.0),
                effective_cps: if count < 2 || span <= 0.0 {
                    0.0
                } else {
                    (count - 1) as f64 * 1000.0 / span
                },
                mean_lag_ms: if count == 0 {
                    0.0
                } else {
                    self.counter.lag / count as f64
                },
                max_lag_ms: self.counter.max_lag,
                remaining_delay_ms: if self.active() {
                    (-position).max(0.0)
                } else {
                    0.0
                },
                run_actions: self.count,
                run_elapsed_ms: elapsed,
                action_index: *index,
                action_count: steps,
                repetition: *repetition,
                loops: *completed,
                progress,
            },
        }
    }
}
