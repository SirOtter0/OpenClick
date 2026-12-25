use engine::model::{Fault, Library};
use engine::store::{Loaded, Store};
use std::fs;
use std::path::PathBuf;

const SAMPLE: &str = include_str!("../../shared/library.json");

/// A folder of its own for each test, removed at the end.
struct Folder(PathBuf);

impl Folder {
    fn new(name: &str) -> Folder {
        let path = std::env::temp_dir().join(format!("openclick-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&path);
        fs::create_dir(&path).expect("a folder for the test");
        Folder(path)
    }
    fn file(&self, name: &str) -> PathBuf {
        self.0.join(name)
    }
    fn store(&self) -> Store {
        Store::new(self.0.clone())
    }
    fn names(&self) -> Vec<String> {
        let mut names: Vec<_> = fs::read_dir(&self.0)
            .expect("the folder")
            .map(|entry| {
                entry
                    .expect("an entry")
                    .file_name()
                    .into_string()
                    .expect("a name")
            })
            .collect();
        names.sort();
        names
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn sample() -> Library {
    serde_json::from_str(SAMPLE).expect("the sample is a library")
}

#[test]
fn a_missing_file_gives_a_fresh_library() {
    let folder = Folder::new("missing");
    assert_eq!(folder.store().load(), Loaded::Ready(Library::fresh()));
    assert!(folder.names().is_empty(), "looking writes nothing");
}

#[test]
fn keeps_what_it_is_given_in_one_file() {
    let folder = Folder::new("kept");
    let store = Store::new(folder.file("not there yet"));
    assert_eq!(store.save(&sample()), Ok(()));
    assert_eq!(store.load(), Loaded::Ready(sample()));
    let fresh = Library::fresh();
    assert_eq!(store.save(&fresh), Ok(()));
    assert_eq!(store.load(), Loaded::Ready(fresh));
    let names: Vec<_> = fs::read_dir(folder.file("not there yet"))
        .expect("the folder")
        .map(|entry| entry.expect("an entry").file_name())
        .collect();
    assert_eq!(names, ["openclick.json"]);
}

#[test]
fn never_writes_what_it_would_refuse() {
    let folder = Folder::new("refused");
    let mut library = sample();
    library.profiles[0].interval_ms = 1.0;
    assert_eq!(folder.store().save(&library), Err(Fault::Range));
    assert!(folder.names().is_empty());
}

#[test]
fn a_damaged_file_is_kept() {
    let folder = Folder::new("damaged");
    let store = folder.store();
    for number in 1..=2 {
        fs::write(folder.file("openclick.json"), "{ \"schema\": 1, half").expect("written");
        assert_eq!(store.load(), Loaded::Damaged);
        assert_eq!(store.save(&sample()), Err(Fault::Invalid));
        assert_eq!(store.set_aside(), Ok(()));
        let copy = folder.file(&format!("openclick.damaged-{number}.json"));
        assert_eq!(
            fs::read_to_string(copy).expect("the copy"),
            "{ \"schema\": 1, half"
        );
        assert_eq!(store.load(), Loaded::Ready(Library::fresh()));
        assert_eq!(store.save(&sample()), Ok(()));
    }
    assert_eq!(store.set_aside(), Ok(()), "a good file stays where it is");
    assert_eq!(store.load(), Loaded::Ready(sample()));
}

#[test]
fn a_newer_file_is_not_damaged() {
    let folder = Folder::new("newer");
    let text = "{ \"schema\": 2, \"unknown\": true }";
    fs::write(folder.file("openclick.json"), text).expect("written");
    let store = folder.store();
    assert_eq!(store.load(), Loaded::Newer);
    assert_eq!(store.save(&sample()), Err(Fault::Version));
    assert_eq!(store.set_aside(), Err(Fault::Version));
    assert_eq!(
        fs::read_to_string(folder.file("openclick.json")).expect("the file"),
        text
    );
}

#[test]
fn a_file_that_cannot_be_read_is_not_damaged() {
    let folder = Folder::new("unreadable");
    fs::create_dir(folder.file("openclick.json")).expect("a folder in its place");
    let store = folder.store();
    assert_eq!(store.load(), Loaded::Unreadable);
    assert_eq!(store.save(&sample()), Err(Fault::Storage));
    assert_eq!(store.set_aside(), Err(Fault::Storage));
    assert!(folder.file("openclick.json").is_dir());
}

#[test]
fn a_write_that_fails_leaves_the_old_file() {
    let folder = Folder::new("full");
    let store = folder.store();
    assert_eq!(store.save(&sample()), Ok(()));
    // Something else has the place of the temporary file, so the write cannot begin.
    fs::create_dir(folder.file("openclick.json.new")).expect("a folder in its place");
    assert_eq!(store.save(&Library::fresh()), Err(Fault::Storage));
    assert_eq!(store.load(), Loaded::Ready(sample()));
}

#[test]
fn a_leftover_of_a_broken_write_changes_nothing() {
    let folder = Folder::new("leftover");
    let store = folder.store();
    assert_eq!(store.save(&sample()), Ok(()));
    fs::write(folder.file("openclick.json.new"), "{ \"sch").expect("written");
    assert_eq!(store.load(), Loaded::Ready(sample()));
    assert_eq!(store.save(&Library::fresh()), Ok(()));
    assert_eq!(store.load(), Loaded::Ready(Library::fresh()));
    assert_eq!(folder.names(), ["openclick.json"]);
}

#[test]
fn a_huge_file_is_damaged() {
    let folder = Folder::new("huge");
    let mut text = serde_json::to_string(&sample()).expect("JSON");
    text.push_str(&" ".repeat(4 * 1024 * 1024));
    fs::write(folder.file("openclick.json"), text).expect("written");
    assert_eq!(folder.store().load(), Loaded::Damaged);
}
