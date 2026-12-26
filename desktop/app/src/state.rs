//! What the parts of the program share: the library, the thread that clicks, and what is known
//! about the targets. No lock is held while something is asked of a window or of Windows.
use crate::keys::Which;
use clicks::{Desk, Time};
use engine::book::{self, Book, Fact};
use engine::model::{Fault, Keys, Language, Library, Profile};
use engine::run::Status;
use engine::runner::{Event, Runner};
use engine::store::Store;
use engine::words::Words;
use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::Sender;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

pub struct Shared {
    pub runner: Runner<Desk>,
    book: Mutex<Book>,
    /// The targets that were found in this session, by the last answer of the desk.
    bound: Mutex<HashSet<String>>,
    /// The person chooses a target, and somebody else can end that.
    pub choosing: AtomicBool,
    pub cancel: Arc<AtomicBool>,
    /// The shortcuts that another program has.
    pub taken: Mutex<Vec<Which>>,
    events: Sender<Event>,
    /// The languages of Windows, the first one first.
    system: Vec<String>,
}

impl Shared {
    pub fn new(store: Store, events: Sender<Event>) -> Shared {
        let tell = events.clone();
        Shared {
            runner: Runner::new(Time, Desk::new, move |event| {
                let _ = tell.send(event);
            }),
            book: Mutex::new(Book::open(store)),
            bound: Mutex::default(),
            choosing: AtomicBool::new(false),
            cancel: Arc::default(),
            taken: Mutex::default(),
            events,
            system: sys_locale::get_locales().collect(),
        }
    }

    pub fn book(&self) -> MutexGuard<'_, Book> {
        lock(&self.book)
    }

    pub fn words(&self) -> Words {
        let language = self
            .book()
            .library()
            .map_or(Language::Auto, |library| library.language);
        Words::new(language, self.system.iter().cloned())
    }

    /// The language that Windows would give it.
    pub fn system(&self) -> &'static str {
        Words::new(Language::Auto, self.system.iter().cloned()).locale()
    }

    pub fn keys(&self) -> Keys {
        let book = self.book();
        let keys = book.library().map(|library| library.keys.clone());
        keys.unwrap_or_else(|| Library::fresh().keys)
    }

    /// Not if another program has them.
    pub fn can_stop_with_keys(&self) -> bool {
        !lock(&self.taken).contains(&Which::Stop)
    }

    pub fn profile(&self) -> Result<Profile, Fault> {
        let book = self.book();
        let library = book.library().ok_or(Fault::Storage)?;
        Ok(library.active().clone())
    }

    pub fn facts(&self) -> Vec<Fact> {
        let bound = lock(&self.bound).clone();
        self.profile()
            .map(|profile| book::facts(&profile, |id| bound.contains(id)))
            .unwrap_or_default()
    }

    /// Asks which targets are still there. During a run the last answer holds.
    pub fn refresh(&self) {
        if let Ok(found) = self.runner.with(|desk| desk.found()) {
            *lock(&self.bound) = found.into_iter().collect();
        }
    }

    /// The icon and the menu look again at what they show.
    pub fn changed(&self) {
        let _ = self.events.send(Event::Changed);
    }

    pub fn status(&self) -> Option<Status> {
        self.runner.status()
    }

    pub fn active(&self) -> bool {
        self.status().is_some_and(|status| status.active())
    }

    pub fn start(&self) -> Result<(), Fault> {
        let profile = self.profile()?;
        self.refresh();
        let bound = lock(&self.bound).clone();
        if profile
            .used()
            .iter()
            .any(|target| !bound.contains(&target.id))
        {
            return Err(Fault::Unbound);
        }
        self.runner.start(&profile)
    }

    /// Counts at once, also while a program does not answer or the person is choosing.
    pub fn stop(&self) {
        self.cancel.store(true, Ordering::Relaxed);
        self.runner.stop();
    }
}

pub fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}
