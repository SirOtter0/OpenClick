//! What happens when the targets of a run are not where they were. The person sees each window
//! with the targets marked and says whether they are right. Until then nothing is clicked.
use crate::keys;
use crate::panel;
use crate::state::{Shared, lock};
use clicks::Whereabouts;
use engine::model::{Fault, Place};
use engine::round::{Ask, Round, Wanted, wanted};
use engine::rules::title;
use engine::run::{Order, Outcome, Status};
use engine::runner::Hand;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, TryLockError};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};

pub type Reply<T> = Result<T, Fault>;

/// How long the panel has to take over what the shortcut could not do.
const SOON: Duration = Duration::from_secs(15);

/// What the person wants to do with the targets.
pub enum Wish {
    Start,
    Resume,
    /// One click on this target.
    Try(String),
}

/// What is asked now.
pub struct Question {
    wish: Wish,
    targets: Vec<Wanted>,
    round: Round,
    stopped: Flag,
}

/// The person has stopped, or has closed the panel.
type Flag = Arc<AtomicBool>;

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Said {
    Yes,
    /// Another window.
    Next,
    Cancel,
}

#[derive(Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Answer {
    Done {
        status: Option<Status>,
    },
    Tried {
        outcome: &'static str,
    },
    /// Whether the marked targets of this window are right. It is number `at` of `of`.
    Ask {
        program: String,
        targets: usize,
        at: usize,
        of: usize,
    },
    /// No open window has a target of this program.
    Lost {
        program: String,
    },
}

/// Does what the person wants, or asks first.
pub fn begin(app: &AppHandle, wish: Wish) -> Reply<Answer> {
    let shared = app.state::<Shared>();
    let stopped = shared.flag();
    let _turn = lock(&shared.turn);
    look(app, &shared, wish, stopped)
}

pub fn answer(app: &AppHandle, said: Said) -> Reply<Answer> {
    let shared = app.state::<Shared>();
    if let Said::Cancel = said {
        shared.forget();
        return Ok(done(&shared));
    }
    let _turn = lock(&shared.turn);
    // Somebody may have stopped it in the meantime.
    let Some(mut question) = lock(&shared.question).take() else {
        return Ok(done(&shared));
    };
    if let Said::Yes = said {
        let places = shared.runner.with(|desk| desk.accept())?;
        // If they cannot be saved, the person is asked again after the next start.
        let _ = shared.book().change(|library| {
            let targets = library.profiles.iter_mut().flat_map(|one| &mut one.targets);
            for target in targets {
                if let Some((_, place)) = places.iter().find(|(id, _)| *id == target.id) {
                    target.place = place.clone();
                }
            }
        });
    }
    question.round.answer(matches!(said, Said::Yes));
    go_on(app, &shared, question)
}

/// For the shortcut and the icon: does it at once if there is nothing to ask. Otherwise the panel
/// has to do it, and this says no.
pub fn straight(app: &AppHandle, wish: Wish) -> bool {
    let shared = app.state::<Shared>();
    let stopped = shared.flag();
    let _turn = match shared.turn.try_lock() {
        Ok(turn) => turn,
        Err(TryLockError::Poisoned(turn)) => turn.into_inner(),
        // The person is choosing a target or trying one. It must not start later, when nobody
        // expects it.
        Err(TryLockError::WouldBlock) => return true,
    };
    if lock(&shared.question).is_some() {
        return false;
    }
    let held = |place: &Whereabouts| matches!(place, Whereabouts::Held(_));
    let ready = locate(&shared, &wish).is_ok_and(|(_, places)| places.iter().all(held));
    if ready && fulfil(app, &shared, wish, stopped).is_ok() {
        return true;
    }
    *lock(&shared.wanted) = Some(Instant::now() + SOON);
    false
}

fn done(shared: &Shared) -> Answer {
    Answer::Done {
        status: shared.status(),
    }
}

/// The targets that this needs, and where they are.
fn locate(shared: &Shared, wish: &Wish) -> Reply<(Vec<Wanted>, Vec<Whereabouts>)> {
    let (targets, known) = {
        let book = shared.book();
        let library = book.library().ok_or(Fault::Storage)?;
        let only = match wish {
            Wish::Try(id) => Some(id.as_str()),
            _ => None,
        };
        let all = library.profiles.iter().flat_map(|one| &one.targets);
        let known: HashSet<String> = all.map(|target| target.id.clone()).collect();
        (wanted(library.active(), only), known)
    };
    let needed = targets.clone();
    let places = shared.runner.with(move |desk| {
        desk.keep(&known);
        desk.whereabouts(&needed)
    })?;
    Ok((targets, places))
}

fn look(app: &AppHandle, shared: &Shared, wish: Wish, stopped: Flag) -> Reply<Answer> {
    let (targets, places) = locate(shared, &wish)?;
    let mut held = Vec::new();
    let mut open = Vec::new();
    let mut lost = Vec::new();
    for ((target, _), place) in targets.iter().zip(places) {
        let target = target.clone();
        match place {
            Whereabouts::Held(window) => held.push((target, window)),
            Whereabouts::Moved(window) => open.push((target, vec![window])),
            Whereabouts::Lost => lost.push(target),
        }
    }
    if !lost.is_empty() {
        let (sought, cancel) = (lost.clone(), stopped.clone());
        let windows = shared
            .runner
            .with(move |desk| desk.seek(&sought, &cancel))?;
        open.extend(lost.into_iter().zip(windows));
    }
    let round = Round::new(&held, open);
    let question = Question {
        wish,
        targets,
        round,
        stopped,
    };
    go_on(app, shared, question)
}

/// Asks about the next window, or does what the person wanted.
fn go_on(app: &AppHandle, shared: &Shared, mut question: Question) -> Reply<Answer> {
    loop {
        if question.stopped.load(Ordering::SeqCst) {
            return Ok(done(shared));
        }
        let (window, ids, at, of) = match question.round.ask() {
            Ask::Ready => return fulfil(app, shared, question.wish, question.stopped),
            Ask::Missing(id) => {
                let program = question.program(&id);
                return Ok(Answer::Lost { program });
            }
            Ask::Show {
                window,
                targets,
                at,
                of,
            } => (window, targets, at, of),
        };
        let program = question.program(&ids[0]);
        let targets = ids.len();
        let shown = question.targets.iter();
        let shown: Vec<_> = shown
            .filter(|(target, _)| ids.contains(&target.id))
            .cloned()
            .collect();
        let (behind, stopped) = (panel::handle(app), question.stopped.clone());
        let until = stopped.clone();
        let marks = shared
            .runner
            .with(move |desk| desk.present(window, &shown, behind, &until))?;
        let Some(marks) = marks else {
            question.round.drop_window(window);
            continue;
        };
        panel::make_room(app, &marks);
        *lock(&shared.question) = Some(question);
        // Whoever has stopped in between found no question to take away.
        if stopped.load(Ordering::SeqCst) {
            *lock(&shared.question) = None;
            return Ok(done(shared));
        }
        return Ok(Answer::Ask {
            program,
            targets,
            at,
            of,
        });
    }
}

fn fulfil(app: &AppHandle, shared: &Shared, wish: Wish, stopped: Flag) -> Reply<Answer> {
    // No run without the keys that stop it.
    keys::listen(app, false);
    match wish {
        Wish::Start => {
            let profile = shared.profile()?;
            shared.runner.start(&profile)?;
        }
        Wish::Resume => shared.runner.resume(),
        Wish::Try(id) => {
            return match attempt(shared, &id)? {
                // It has changed since it was looked for.
                Outcome::Resized => look(app, shared, Wish::Try(id), stopped),
                outcome => Ok(Answer::Tried {
                    outcome: outcome.name(),
                }),
            };
        }
    }
    // Whoever stops says so first and ends the run afterwards, so none of them is missed.
    if stopped.load(Ordering::SeqCst) {
        shared.runner.stop();
    }
    Ok(done(shared))
}

/// One click, exactly as a run would make it.
fn attempt(shared: &Shared, id: &str) -> Reply<Outcome> {
    let profile = shared.profile()?;
    let target = profile.targets.iter().find(|target| target.id == id);
    let target = target.ok_or(Fault::Missing)?.clone();
    let order = Order {
        ticket: 0,
        start: 0,
        target: Some(0),
        button: target.button.unwrap_or(profile.button),
        interval_ms: target.interval_ms.unwrap_or(profile.interval_ms),
        due: 0.0,
    };
    shared
        .runner
        .with(move |desk| desk.click(Some(&target), &order))
}

impl Question {
    /// How people call the program of this target.
    fn program(&self, id: &str) -> String {
        let place: Option<&Place> = self
            .targets
            .iter()
            .find(|(target, _)| target.id == id)
            .map(|(target, _)| &target.place);
        place.map_or("", |place| title(&place.program)).to_owned()
    }
}
