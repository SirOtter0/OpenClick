//! The thread that clicks. It owns the hand, which is what touches other programs, and
//! lets everybody else ask, pause and stop at any moment, also while a click hangs.
use crate::model::{Fault, Profile, Target};
use crate::program::compile;
use crate::run::{Found, Next, Notice, Order, Outcome, Phase, Run, Status};
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::mpsc::sync_channel;
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::Duration;

/// Milliseconds that a waiting thread can be late in Windows. The rest is slept, which
/// has a finer timer.
const COARSE: f64 = 20.0;
/// Asked at least this often, a run notices that the computer slept.
const HEARTBEAT: f64 = 1000.0;

/// Milliseconds since any moment. It has to go on while the computer sleeps.
pub trait Clock: Send + Sync + 'static {
    fn now(&self) -> f64;
}

/// What touches other programs. Neither call may take ten seconds, unless a program holds it
/// up. Then the answer has to say so. Without a target the click goes where the pointer is.
pub trait Hand {
    fn click(&mut self, target: Option<&Target>, order: &Order) -> Outcome;
    /// Whether the click that was held back could be made now.
    fn look(&mut self, target: Option<&Target>, order: &Order) -> Found;
}

/// Ask `status` for the details. They may have changed again since.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Event {
    Changed,
    Notice(Notice),
}

type Deliver = Box<dyn FnOnce()>;
type Job<H> = Box<dyn FnOnce(&mut H) -> Deliver + Send>;

struct State<H> {
    /// The present run, or the last one, with a copy of its targets.
    run: Option<(Run, Arc<[Target]>)>,
    told: Option<Phase>,
    job: Option<Job<H>>,
    /// From the moment a job is handed over until it is done.
    working: bool,
    closing: bool,
}

struct Shared<H> {
    state: Mutex<State<H>>,
    wake: Condvar,
    clock: Box<dyn Clock>,
    tell: Box<dyn Fn(Event) + Send + Sync>,
}

type Guard<'a, H> = MutexGuard<'a, State<H>>;

pub struct Runner<H: 'static> {
    shared: Arc<Shared<H>>,
}

impl<H: Hand + 'static> Runner<H> {
    /// `make` is called in the thread, because a hand may not change threads. `tell` is
    /// called from any thread, and never while the runner is locked.
    pub fn new(
        clock: impl Clock,
        make: impl FnOnce() -> H + Send + 'static,
        tell: impl Fn(Event) + Send + Sync + 'static,
    ) -> Runner<H> {
        let shared = Arc::new(Shared {
            state: Mutex::new(State {
                run: None,
                told: None,
                job: None,
                working: false,
                closing: false,
            }),
            wake: Condvar::new(),
            clock: Box::new(clock),
            tell: Box::new(tell),
        });
        let own = shared.clone();
        thread::spawn(move || own.work(make()));
        Runner { shared }
    }

    pub fn start(&self, profile: &Profile) -> Result<(), Fault> {
        profile.check()?;
        let program = compile(profile)?;
        let mut state = self.shared.lock();
        let active = state.run.as_ref().is_some_and(|(run, _)| run.active());
        if active || state.working {
            return Err(Fault::Busy);
        }
        let run = Run::new(
            program,
            profile.mode,
            profile.interval_ms,
            profile.delay_ms,
            self.shared.clock.now(),
        );
        state.run = Some((run, profile.targets.clone().into()));
        state.told = None;
        self.shared.after(state);
        Ok(())
    }

    pub fn pause(&self) {
        self.change(Run::pause);
    }

    pub fn resume(&self) {
        self.change(Run::resume);
    }

    pub fn stop(&self) {
        self.change(Run::stop);
    }

    pub fn reset(&self) {
        self.change(Run::reset);
    }

    fn change(&self, act: impl FnOnce(&mut Run, f64)) {
        let mut state = self.shared.lock();
        if let Some((run, _)) = &mut state.run {
            act(run, self.shared.clock.now());
        }
        self.shared.after(state);
    }

    /// Nothing before the first run.
    pub fn status(&self) -> Option<Status> {
        let state = self.shared.lock();
        let (run, _) = state.run.as_ref()?;
        Some(run.status(self.shared.clock.now()))
    }

    /// Does something else with the hand, and waits for it. Not while a run clicks.
    pub fn with<T: Send + 'static>(
        &self,
        job: impl FnOnce(&mut H) -> T + Send + 'static,
    ) -> Result<T, Fault> {
        let (send, receive) = sync_channel(1);
        let mut state = self.shared.lock();
        let phase = state.run.as_ref().map(|(run, _)| run.phase());
        if state.working || matches!(phase, Some(Phase::Running | Phase::Waiting(_))) {
            return Err(Fault::Busy);
        }
        state.working = true;
        state.job = Some(Box::new(move |hand| {
            let result = catch_unwind(AssertUnwindSafe(|| job(hand)));
            Box::new(move || {
                if let Ok(value) = result {
                    let _ = send.send(value);
                }
            })
        }));
        self.shared.after(state);
        receive.recv().map_err(|_| Fault::Failed)
    }
}

impl<H> Drop for Runner<H> {
    fn drop(&mut self) {
        // It does not wait for the thread, which may be held up by another program.
        self.shared.lock().closing = true;
        self.shared.wake.notify_all();
    }
}

impl<H> Shared<H> {
    fn lock(&self) -> Guard<'_, H> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Wakes the thread and tells what changed.
    fn after(&self, state: Guard<'_, H>) {
        self.wake.notify_all();
        drop(self.publish(state));
    }

    /// Tells everything that is new with the lock released, and says whether it did.
    fn publish<'a>(&'a self, mut state: Guard<'a, H>) -> (Guard<'a, H>, bool) {
        let State { run, told, .. } = &mut *state;
        let Some((run, _)) = run else {
            return (state, false);
        };
        let phase = run.phase();
        let changed = told.replace(phase) != Some(phase);
        let notice = run.notice(self.clock.now());
        if !changed && notice.is_none() {
            return (state, false);
        }
        drop(state);
        if changed {
            (self.tell)(Event::Changed);
        }
        if let Some(notice) = notice {
            (self.tell)(Event::Notice(notice));
        }
        (self.lock(), true)
    }
}

impl<H: Hand> Shared<H> {
    fn work(&self, mut hand: H) {
        let mut state = self.lock();
        loop {
            state = self.publish(state).0;
            if state.closing {
                return;
            }
            if let Some(job) = state.job.take() {
                drop(state);
                let deliver = job(&mut hand);
                state = self.lock();
                state.working = false;
                // Whoever waits for it may ask for something else at once.
                deliver();
                continue;
            }
            let now = self.clock.now();
            let (next, targets) = match &mut state.run {
                Some((run, targets)) => (run.next(now), Some(targets.clone())),
                None => (Next::Rest, None),
            };
            state = match (next, targets) {
                (Next::Until(at), _) if at - now > COARSE => {
                    let pause = milliseconds((at - now - COARSE).min(HEARTBEAT));
                    let woken = self.wake.wait_timeout(state, pause);
                    woken.unwrap_or_else(PoisonError::into_inner).0
                }
                (Next::Until(at), _) => {
                    drop(state);
                    thread::sleep(milliseconds(at - now));
                    self.lock()
                }
                (Next::Click(order), Some(targets)) => {
                    drop(state);
                    let target = order.target.map(|index| &targets[index]);
                    let outcome = catch_unwind(AssertUnwindSafe(|| hand.click(target, &order)))
                        .unwrap_or(Outcome::Failed);
                    let now = self.clock.now();
                    let mut state = self.lock();
                    if let Some((run, _)) = &mut state.run {
                        run.clicked(order.ticket, now, outcome);
                    }
                    state
                }
                (Next::Look(order), Some(targets)) => {
                    drop(state);
                    let target = order.target.map(|index| &targets[index]);
                    let found = catch_unwind(AssertUnwindSafe(|| hand.look(target, &order)))
                        .unwrap_or(Found::Failed);
                    let now = self.clock.now();
                    let mut state = self.lock();
                    if let Some((run, _)) = &mut state.run {
                        run.looked(now, found);
                    }
                    state
                }
                _ => {
                    // The run may just have ended. Something can happen while it is told.
                    let (state, told) = self.publish(state);
                    if told {
                        state
                    } else {
                        self.wake
                            .wait(state)
                            .unwrap_or_else(PoisonError::into_inner)
                    }
                }
            };
        }
    }
}

fn milliseconds(ms: f64) -> Duration {
    Duration::from_secs_f64(ms.max(0.0) / 1000.0)
}
