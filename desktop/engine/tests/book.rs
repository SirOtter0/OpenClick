mod common;

use common::{profile, target};
use engine::book::{Book, Fact, Issue, facts};
use engine::model::{Button, Fault, Library, Mode, Profile, Step};
use engine::rules::{Advice, Method};
use engine::store::{Loaded, Store};
use std::fs;
use std::path::PathBuf;

/// A folder of its own for each test, which goes away at the end.
struct Folder(PathBuf);

impl Folder {
    fn new(name: &str) -> Folder {
        let path =
            std::env::temp_dir().join(format!("openclick-book-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&path);
        fs::create_dir_all(&path).unwrap();
        Folder(path)
    }

    fn write(&self, text: &str) {
        fs::write(self.0.join("openclick.json"), text).unwrap();
    }

    fn book(&self) -> Book {
        Book::open(Store::new(self.0.clone()))
    }

    fn saved(&self) -> Library {
        match Store::new(self.0.clone()).load() {
            Loaded::Ready(library) => library,
            other => panic!("{other:?}"),
        }
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[test]
fn the_panel_cannot_change_the_keys_or_the_first_notice() {
    let folder = Folder::new("keys");
    let mut book = folder.book();
    book.change(|library| {
        library.keys.stop = "Control+F9".into();
        library.told = true;
    })
    .unwrap();
    let mut sent = Library::fresh();
    sent.profiles[0].targets = vec![target('a', None, None)];
    book.save(sent.clone()).unwrap();
    let library = book.library().unwrap();
    assert_eq!(library.profiles, sent.profiles);
    assert_eq!(library.keys.stop, "Control+F9");
    assert!(library.told);
    assert_eq!(&folder.saved(), library);
}

#[test]
fn what_cannot_be_saved_changes_nothing() {
    let folder = Folder::new("refused");
    let mut book = folder.book();
    let mut wrong = Library::fresh();
    wrong.profiles[0].interval_ms = 1.0;
    assert_eq!(book.save(wrong), Err(Fault::Range));
    assert_eq!(book.library(), Some(&Library::fresh()));
    assert_eq!(
        book.change(|library| library.keys.stop = "A".into()),
        Err(Fault::Invalid)
    );
    assert_eq!(book.library(), Some(&Library::fresh()));
    assert!(!folder.0.join("openclick.json").exists());
}

#[test]
fn a_damaged_file_is_replaced_only_when_the_person_asks() {
    let folder = Folder::new("damaged");
    folder.write("{");
    let mut book = folder.book();
    assert_eq!((book.library(), book.issue()), (None, Some(Issue::Damaged)));
    assert_eq!(book.save(Library::fresh()), Err(Fault::Invalid));
    assert_eq!(book.change(|_| {}), Err(Fault::Invalid));
    book.recover().unwrap();
    assert_eq!(
        (book.library(), book.issue()),
        (Some(&Library::fresh()), None)
    );
    book.save(Library::fresh()).unwrap();
    let old = fs::read_to_string(folder.0.join("openclick.damaged-1.json")).unwrap();
    assert_eq!(old, "{");
}

#[test]
fn a_file_that_cannot_be_used_is_read_again_and_never_replaced() {
    let folder = Folder::new("newer");
    folder.write(r#"{"schema":2}"#);
    let mut book = folder.book();
    assert_eq!((book.library(), book.issue()), (None, Some(Issue::Newer)));
    assert_eq!(book.recover(), Err(Fault::Version));
    assert_eq!(book.save(Library::fresh()), Err(Fault::Version));
    fs::remove_file(folder.0.join("openclick.json")).unwrap();
    book.again();
    assert_eq!(
        (book.library(), book.issue()),
        (Some(&Library::fresh()), None)
    );
    // From here on the file is only written, so that a run keeps what it began with.
    folder.write("{");
    book.again();
    assert_eq!(book.issue(), None);
}

#[test]
fn a_file_that_windows_does_not_give_is_a_problem_of_storage() {
    let folder = Folder::new("unreadable");
    fs::create_dir(folder.0.join("openclick.json")).unwrap();
    let mut book = folder.book();
    assert_eq!((book.library(), book.issue()), (None, Some(Issue::Storage)));
    assert_eq!(book.recover(), Err(Fault::Storage));
    assert_eq!(book.save(Library::fresh()), Err(Fault::Storage));
}

#[test]
fn facts_say_what_the_person_may_do_with_the_window() {
    let mut profile = profile();
    profile.targets = vec![
        target('a', None, None),
        target('b', Some(Button::Right), None),
    ];
    let expected = vec![
        Fact {
            id: "a".repeat(24),
            method: Method::Press,
            other: true,
            advice: Advice::Free,
            bound: true,
        },
        Fact {
            id: "b".repeat(24),
            method: Method::Point,
            other: false,
            advice: Advice::Point,
            bound: false,
        },
    ];
    assert_eq!(facts(&profile, |id| id.starts_with('a')), expected);
    let json = serde_json::to_value(&expected[1]).unwrap();
    assert_eq!(json["method"], "point");
    assert_eq!(json["advice"], "point");
}

#[test]
fn the_strictest_step_of_a_sequence_decides() {
    let mut profile = profile();
    let step = |button| Step::Click {
        target_id: "a".repeat(24),
        button,
        interval_ms: None,
        repeat: 1,
    };
    profile.sequence.steps = vec![step(None), step(Some(Button::Right))];
    let advice = |profile: &Profile| facts(profile, |_| true)[0].advice;
    assert_eq!(advice(&profile), Advice::Free);
    profile.mode = Mode::Sequence;
    assert_eq!(advice(&profile), Advice::Point);
    profile.sequence.steps.clear();
    assert_eq!(advice(&profile), Advice::Free);
}
