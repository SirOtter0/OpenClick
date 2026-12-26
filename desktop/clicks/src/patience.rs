//! Ends a question that a program leaves without an answer. UI Automation has a time limit of
//! its own, but it asks Firefox and older programs through COM, which waits as long as they
//! hang.
use crate::Halt;
use engine::run::Wait;
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::{Duration, Instant};
use windows::Win32::System::Com::{CoCancelCall, CoEnableCallCancellation};
use windows::Win32::System::Threading::GetCurrentThreadId;

/// One question can hide many calls, and each of them has to be ended.
const AGAIN: Duration = Duration::from_millis(200);

#[derive(Default)]
struct State {
    /// When to end what is under way.
    limit: Option<Instant>,
    ended: bool,
    /// When the thread looks again without being called.
    wakes: Option<Instant>,
    closing: bool,
}

#[derive(Default)]
struct Shared {
    state: Mutex<State>,
    call: Condvar,
}

pub(crate) struct Patience(Arc<Shared>);

impl Patience {
    /// For what the thread that calls this asks later.
    pub fn new() -> Patience {
        // SAFETY: both are about the present thread only.
        let thread = unsafe {
            let _ = CoEnableCallCancellation(None);
            GetCurrentThreadId()
        };
        let shared = Arc::new(Shared::default());
        let own = shared.clone();
        thread::spawn(move || own.watch(thread));
        Patience(shared)
    }

    /// The answer, and whether something had to be ended for it.
    pub fn ask<T>(&self, limit: Duration, question: impl FnOnce() -> T) -> (T, bool) {
        let limit = Instant::now() + limit;
        let mut state = self.0.lock();
        state.limit = Some(limit);
        state.ended = false;
        if state.wakes.is_none_or(|at| at > limit) {
            self.0.call.notify_one();
        }
        drop(state);
        let under_way = UnderWay(&self.0);
        let answer = question();
        drop(under_way);
        (answer, self.0.lock().ended)
    }

    /// The same for what a click needs. If the program has kept quiet, that is the reason.
    pub fn answer<T>(
        &self,
        limit: Duration,
        question: impl FnOnce() -> Result<T, Halt>,
    ) -> Result<T, Halt> {
        match self.ask(limit, question) {
            (Err(_), true) => Err(Halt::Wait(Wait::Silent)),
            (answer, _) => answer,
        }
    }
}

impl Drop for Patience {
    fn drop(&mut self) {
        self.0.lock().closing = true;
        self.0.call.notify_one();
    }
}

/// Also after a panic, nothing else may be ended.
struct UnderWay<'a>(&'a Shared);

impl Drop for UnderWay<'_> {
    fn drop(&mut self) {
        self.0.lock().limit = None;
    }
}

impl Shared {
    fn lock(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn watch(&self, thread: u32) {
        let mut state = self.lock();
        while !state.closing {
            let now = Instant::now();
            if state.limit.is_some_and(|limit| limit <= now) {
                state.ended = true;
                state.limit = Some(now + AGAIN);
                // SAFETY: it only ends a COM call of that thread. Without one it does nothing.
                let _ = unsafe { CoCancelCall(thread, 0) };
            }
            state.wakes = state.limit;
            state = match state.limit {
                None => self
                    .call
                    .wait(state)
                    .unwrap_or_else(PoisonError::into_inner),
                Some(limit) => {
                    let rest = limit.saturating_duration_since(now);
                    let woken = self.call.wait_timeout(state, rest);
                    woken.unwrap_or_else(PoisonError::into_inner).0
                }
            };
        }
    }
}
