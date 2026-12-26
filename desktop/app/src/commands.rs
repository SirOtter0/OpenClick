//! All that the panel can ask for. What it sends is not trusted, so each value is checked here.
use crate::ask::{self, Answer, Reply, Said, Wish};
use crate::keys::{self, Which};
use crate::panel;
use crate::state::{Shared, lock};
use clicks::Labels;
use engine::book::{Fact, Issue};
use engine::model::{Button, Fault, Keys, Library, Place, Way, check_id};
use engine::run::Status;
use engine::words::Words;
use serde::{Deserialize, Serialize};
use std::sync::atomic::Ordering;
use tauri::{AppHandle, Manager};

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

/// What the panel asks for all the time.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Pulse {
    /// Nothing before the first run.
    run: Option<Status>,
    /// The last question is still open.
    asking: bool,
    /// The shortcut could not do it, so the panel has to press its own button.
    wanted: bool,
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

#[tauri::command]
pub async fn status(app: AppHandle) -> Pulse {
    let shared = app.state::<Shared>();
    Pulse {
        run: shared.status(),
        asking: lock(&shared.question).is_some(),
        wanted: shared.take_wanted(),
    }
}

/// Lets the person choose what a target clicks. Nothing if they give up.
#[tauri::command]
pub async fn pick(app: AppHandle, id: String, button: Button, way: Way) -> Reply<Option<Place>> {
    check_id(&id)?;
    aside(app, move |app, shared| {
        let cancel = shared.flag();
        let _turn = lock(&shared.turn);
        let labels = labels(shared.words());
        let own = app.clone();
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
    aside(app, move |app, _| ask::begin(app, Wish::Try(id))).await
}

/// What the person says about the marked targets.
#[tauri::command]
pub async fn answer(app: AppHandle, said: Said) -> Reply<Answer> {
    aside(app, move |app, _| ask::answer(app, said)).await
}

/// While the person presses new keys, the shortcuts do nothing.
#[tauri::command]
pub async fn listen(app: AppHandle, on: bool) -> Reply<()> {
    aside(app, move |app, shared| {
        if on && shared.active() {
            return Err(Fault::Busy);
        }
        keys::listen(app, on);
        Ok(())
    })
    .await
}

/// The keys that count now, and the ones that another program has.
#[derive(Serialize)]
pub struct Shortcuts {
    keys: Keys,
    taken: Vec<Which>,
}

/// New keys for one of the shortcuts, or none.
#[tauri::command]
pub async fn shortcut(app: AppHandle, which: Which, keys: Option<String>) -> Reply<Shortcuts> {
    aside(app, move |app, shared| {
        // A run always keeps the keys that stop it.
        if shared.active() {
            return Err(Fault::Busy);
        }
        keys::change(app, which, keys)?;
        let taken = lock(&shared.taken).clone();
        let keys = shared.keys();
        Ok(Shortcuts { keys, taken })
    })
    .await
}

#[tauri::command]
pub async fn act(app: AppHandle, intent: Intent) -> Reply<Answer> {
    aside(app, move |app, shared| {
        match intent {
            Intent::Start => return ask::begin(app, Wish::Start),
            Intent::Resume => return ask::begin(app, Wish::Resume),
            Intent::Pause => shared.runner.pause(),
            Intent::Stop => shared.stop(),
            Intent::Reset => shared.runner.reset(),
        }
        Ok(Answer::Done {
            status: shared.status(),
        })
    })
    .await
}
