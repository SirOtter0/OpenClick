//! All that the panel can ask for. What it sends is not trusted, so each value is checked here.
use crate::keys::{self, Which};
use crate::panel;
use crate::state::{Shared, lock};
use clicks::Labels;
use engine::book::{Fact, Issue};
use engine::model::{Button, Fault, Library, Place, Way, check_id};
use engine::run::{Order, Status};
use engine::words::Words;
use serde::{Deserialize, Serialize};
use std::sync::atomic::Ordering;
use tauri::{AppHandle, Manager};

type Reply<T> = Result<T, Fault>;

/// What the panel needs to draw itself.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Opening {
    library: Option<Library>,
    /// Why there is no library.
    issue: Option<Issue>,
    facts: Vec<Fact>,
    /// The language of Windows.
    system: &'static str,
    version: &'static str,
    taken: Vec<Which>,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Intent {
    Start,
    Pause,
    Resume,
    Stop,
    Reset,
}

#[derive(Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Answer {
    Done { status: Option<Status> },
    Tried { outcome: &'static str },
}

/// The windows go on while something takes long.
async fn aside<T: Send + 'static>(
    app: AppHandle,
    act: impl FnOnce(&AppHandle, &Shared) -> Reply<T> + Send + 'static,
) -> Reply<T> {
    let work = tauri::async_runtime::spawn_blocking(move || act(&app, &app.state::<Shared>()));
    work.await.unwrap_or(Err(Fault::Failed))
}

fn opening(shared: &Shared) -> Opening {
    let facts = shared.facts();
    let taken = lock(&shared.taken).clone();
    let book = shared.book();
    Opening {
        library: book.library().cloned(),
        issue: book.issue(),
        facts,
        system: shared.system(),
        version: env!("CARGO_PKG_VERSION"),
        taken,
    }
}

#[tauri::command]
pub async fn load(app: AppHandle) -> Reply<Opening> {
    aside(app, |app, shared| {
        if shared.book().issue().is_some() {
            shared.book().again();
            keys::ask(app);
        }
        shared.refresh();
        Ok(opening(shared))
    })
    .await
}

#[tauri::command]
pub async fn save(app: AppHandle, library: Library) -> Reply<Vec<Fact>> {
    aside(app, move |app, shared| {
        shared.book().save(library)?;
        panel::dress(app);
        // The icon speaks the same language.
        shared.changed();
        Ok(shared.facts())
    })
    .await
}

/// Begins again after a damaged file, which stays under another name.
#[tauri::command]
pub async fn recover(app: AppHandle) -> Reply<Opening> {
    aside(app, |app, shared| {
        shared.book().recover()?;
        keys::ask(app);
        Ok(opening(shared))
    })
    .await
}

/// Nothing before the first run.
#[tauri::command]
pub async fn status(app: AppHandle) -> Option<Status> {
    app.state::<Shared>().status()
}

/// Lets the person choose what a target clicks. Nothing if they give up.
#[tauri::command]
pub async fn pick(app: AppHandle, id: String, button: Button, way: Way) -> Reply<Option<Place>> {
    check_id(&id)?;
    aside(app, move |app, shared| {
        let labels = labels(shared.words());
        let cancel = shared.cancel.clone();
        let own = app.clone();
        cancel.store(false, Ordering::Relaxed);
        shared.choosing.store(true, Ordering::Relaxed);
        let place = shared.runner.with(move |desk| {
            let aim = desk.choose(button, way, &labels, &cancel, |shown| {
                panel::show(&own, shown);
            })?;
            let place = aim.place.clone();
            desk.bind(&id, aim);
            Some(place)
        });
        shared.choosing.store(false, Ordering::Relaxed);
        if place.is_err() {
            panel::show(app, true);
        }
        shared.refresh();
        place
    })
    .await
}

fn labels(words: Words) -> Labels {
    let say = |key| words.say(key).to_owned();
    Labels {
        hint: say("choose.hint"),
        cancel: say("choose.cancel"),
        point: say("kind.point"),
        kinds: words.kinds(),
        control: say("kind.control"),
        own: say("choose.own"),
        shell: say("choose.shell"),
        administrator: say("choose.administrator"),
        nothing: say("choose.nothing"),
    }
}

/// One click, exactly as a run would make it.
#[tauri::command]
pub async fn attempt(app: AppHandle, id: String) -> Reply<Answer> {
    aside(app, move |_, shared| {
        let profile = shared.profile()?;
        let target = profile.targets.iter().find(|target| target.id == id);
        let target = target.ok_or(Fault::Missing)?.clone();
        let order = Order {
            ticket: 0,
            target: 0,
            button: target.button.unwrap_or(profile.button),
            interval_ms: target.interval_ms.unwrap_or(profile.interval_ms),
            due: 0.0,
        };
        let outcome = shared.runner.with(move |desk| {
            let found = desk.found().contains(&target.id);
            found.then(|| engine::runner::Hand::click(desk, &target, &order))
        })?;
        let outcome = outcome.ok_or(Fault::Unbound)?.name();
        Ok(Answer::Tried { outcome })
    })
    .await
}

#[tauri::command]
pub async fn act(app: AppHandle, intent: Intent) -> Reply<Answer> {
    aside(app, move |_, shared| {
        match intent {
            Intent::Start => shared.start()?,
            Intent::Pause => shared.runner.pause(),
            Intent::Resume => shared.runner.resume(),
            Intent::Stop => shared.stop(),
            Intent::Reset => shared.runner.reset(),
        }
        Ok(Answer::Done {
            status: shared.status(),
        })
    })
    .await
}
