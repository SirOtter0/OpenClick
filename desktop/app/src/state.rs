//! What the parts of the program share: the library, the thread that clicks, and what the person
//! is asked. Except `turn`, no lock is held while something is asked of a window or of Windows.
use crate::ask::Question;
use crate::keys::Which;
use clicks::{Desk, Time};
use engine::book::{self, Book, Fact};
use engine::model::{At, Fault, Keys, Language, Library, Profile};
use engine::run::Status;
use engine::runner::{Event, Runner};
use engine::store::Store;
use engine::words::Words;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::Sender;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError, Weak};
use std::time::Instant;

pub struct Shared {
    pub runner: Runner<Desk>,
    book: Mutex<Book>,
    /// The person chooses a target.
    pub choosing: AtomicBool,
    /// What ends when the person stops: choosing, looking for a target or asking about it.
    flags: Mutex<Vec<Weak<AtomicBool>>>,
    /// Whoever wants to click, choose or ask waits for the others. Stop does not.
    pub turn: Mutex<()>,
    pub question: Mutex<Option<Question>>,
    /// The shortcut could not do it without the panel, which can still do it until then.
    pub wanted: Mutex<Option<Instant>>,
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
            choosing: AtomicBool::new(false),
            flags: Mutex::default(),
            turn: Mutex::default(),
            question: Mutex::default(),
            wanted: Mutex::default(),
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

    /// The keys that turn the clicks at the pointer on, if the person has chosen those clicks. For
    /// them OpenClick stays open with nothing to do.
    pub fn waits_for(&self) -> Option<String> {
        let taken = lock(&self.taken).contains(&Which::Toggle);
        let book = self.book();
        let library = book.library()?;
        let keys = library.keys.toggle.clone();
        keys.filter(|_| library.active().at == At::Pointer && !taken)
    }

    pub fn profile(&self) -> Result<Profile, Fault> {
        let book = self.book();
        let library = book.library().ok_or(Fault::Storage)?;
        Ok(library.active().clone())
    }

    pub fn facts(&self) -> Vec<Fact> {
        self.profile()
            .map(|profile| book::facts(&profile))
            .unwrap_or_default()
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

    /// Says whether the person has stopped since then. Ask for it before anything that waits.
    pub fn flag(&self) -> Arc<AtomicBool> {
        let flag = Arc::default();
        let mut flags = lock(&self.flags);
        flags.retain(|flag| flag.strong_count() > 0);
        flags.push(Arc::downgrade(&flag));
        flag
    }

    /// Counts at once, also while a program does not answer or the person is choosing.
    pub fn stop(&self) {
        self.forget();
        self.runner.stop();
    }

    /// Ends whatever waits for the person, and takes the marks away.
    pub fn forget(&self) {
        for flag in lock(&self.flags).iter().filter_map(Weak::upgrade) {
            flag.store(true, Ordering::SeqCst);
        }
        *lock(&self.question) = None;
        *lock(&self.wanted) = None;
    }

    /// Whether the panel has to do now what the shortcut could not. It says so once.
    pub fn take_wanted(&self) -> bool {
        let until = lock(&self.wanted).take();
        until.is_some_and(|until| Instant::now() < until)
    }
}

pub fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}
