//! What the person has set up, as the program works with it. Every change is first written to
//! the file, so that both always say the same.
use crate::model::{Fault, Library, Mode, Profile, Step, Target};
use crate::rules::{self, Advice, Method};
use crate::store::{Loaded, Store};
use serde::Serialize;

/// Why there is no library.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Issue {
    Damaged,
    Newer,
    Storage,
}

impl Issue {
    fn fault(self) -> Fault {
        match self {
            Issue::Damaged => Fault::Invalid,
            Issue::Newer => Fault::Version,
            Issue::Storage => Fault::Storage,
        }
    }
}

pub struct Book {
    store: Store,
    content: Result<Library, Issue>,
}

impl Book {
    pub fn open(store: Store) -> Book {
        let content = read(&store);
        Book { store, content }
    }

    pub fn library(&self) -> Option<&Library> {
        self.content.as_ref().ok()
    }

    pub fn issue(&self) -> Option<Issue> {
        self.content.as_ref().err().copied()
    }

    /// Reads the file once more if it could not be used.
    pub fn again(&mut self) {
        if self.content.is_err() {
            self.content = read(&self.store);
        }
    }

    /// Takes what the panel sends. The keys and whether the person has seen the first notice
    /// are not up to the panel.
    pub fn save(&mut self, library: Library) -> Result<(), Fault> {
        let old = self.content.as_ref().map_err(|issue| issue.fault())?;
        let keys = old.keys.clone();
        let told = old.told;
        self.replace(Library {
            keys,
            told,
            ..library
        })
    }

    pub fn change(&mut self, edit: impl FnOnce(&mut Library)) -> Result<(), Fault> {
        let mut library = self.content.clone().map_err(Issue::fault)?;
        edit(&mut library);
        self.replace(library)
    }

    fn replace(&mut self, library: Library) -> Result<(), Fault> {
        self.store.save(&library)?;
        self.content = Ok(library);
        Ok(())
    }

    /// Begins with nothing. The damaged file stays under another name.
    pub fn recover(&mut self) -> Result<(), Fault> {
        self.store.set_aside()?;
        self.content = read(&self.store);
        Ok(())
    }
}

fn read(store: &Store) -> Result<Library, Issue> {
    match store.load() {
        Loaded::Ready(library) => Ok(library),
        Loaded::Damaged => Err(Issue::Damaged),
        Loaded::Newer => Err(Issue::Newer),
        Loaded::Unreadable => Err(Issue::Storage),
    }
}

/// What the panel tells about a target.
#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Fact {
    pub id: String,
    pub method: Method,
    /// Whether there is another way to click it.
    pub other: bool,
    pub advice: Advice,
    /// Whether it was found in this session.
    pub bound: bool,
}

/// `bound` says it for the identifier of a target.
pub fn facts(profile: &Profile, bound: impl Fn(&str) -> bool) -> Vec<Fact> {
    let fact = |target: &Target| {
        let place = &target.place;
        let own = target.button.unwrap_or(profile.button);
        let advice = |button| rules::advice(place, rules::method(place, target.way, button));
        // The steps can use another button, and that one may need the window in sight.
        let steps = profile.sequence.steps.iter().filter_map(|step| match step {
            Step::Click {
                target_id, button, ..
            } if *target_id == target.id => Some(button.unwrap_or(own)),
            _ => None,
        });
        let strictest = match profile.mode {
            Mode::Click => None,
            Mode::Sequence => steps.map(advice).max(),
        };
        Fact {
            id: target.id.clone(),
            method: rules::method(place, target.way, own),
            other: rules::other(place, own),
            advice: strictest.unwrap_or_else(|| advice(own)),
            bound: bound(&target.id),
        }
    };
    profile.targets.iter().map(fact).collect()
}
