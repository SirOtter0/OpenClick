//! The one file that OpenClick writes. A file that it cannot use is never overwritten.
use crate::model::{Fault, Library, SCHEMA};
use serde::Deserialize;
use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::path::PathBuf;

const FILE: &str = "openclick.json";
const LARGEST: usize = 4 * 1024 * 1024;

#[derive(Debug, PartialEq)]
pub enum Loaded {
    Ready(Library),
    /// It was read and is not a library.
    Damaged,
    /// A newer version of OpenClick wrote it.
    Newer,
    /// Windows did not give it. Its content can still be good.
    Unreadable,
}

pub struct Store {
    folder: PathBuf,
}

impl Store {
    pub fn new(folder: PathBuf) -> Store {
        Store { folder }
    }

    pub fn load(&self) -> Loaded {
        match self.read() {
            Ok(None) => Loaded::Ready(Library::fresh()),
            Ok(Some(bytes)) => interpret(&bytes),
            Err(_) => Loaded::Unreadable,
        }
    }

    pub fn save(&self, library: &Library) -> Result<(), Fault> {
        library.check()?;
        let bytes = serde_json::to_vec(library).map_err(|_| Fault::Invalid)?;
        if bytes.len() > LARGEST {
            return Err(Fault::Oversize);
        }
        match self.load() {
            Loaded::Ready(_) => self.write(&bytes).map_err(|_| Fault::Storage),
            Loaded::Damaged => Err(Fault::Invalid),
            Loaded::Newer => Err(Fault::Version),
            Loaded::Unreadable => Err(Fault::Storage),
        }
    }

    /// Gives a damaged file another name, so that a new one can be written.
    pub fn set_aside(&self) -> Result<(), Fault> {
        match self.load() {
            Loaded::Ready(_) => Ok(()),
            Loaded::Newer => Err(Fault::Version),
            Loaded::Unreadable => Err(Fault::Storage),
            Loaded::Damaged => {
                let copy = (1..1000)
                    .map(|n| self.folder.join(format!("openclick.damaged-{n}.json")))
                    .find(|path| !path.exists())
                    .ok_or(Fault::Storage)?;
                fs::rename(self.folder.join(FILE), copy).map_err(|_| Fault::Storage)
            }
        }
    }

    /// At most one byte more than the largest file, or nothing if there is no file.
    fn read(&self) -> io::Result<Option<Vec<u8>>> {
        let file = match File::open(self.folder.join(FILE)) {
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
            other => other?,
        };
        let mut bytes = Vec::new();
        file.take(LARGEST as u64 + 1).read_to_end(&mut bytes)?;
        Ok(Some(bytes))
    }

    /// The old file stays whole until the new one is on the disk.
    fn write(&self, bytes: &[u8]) -> io::Result<()> {
        fs::create_dir_all(&self.folder)?;
        let new = self.folder.join(format!("{FILE}.new"));
        let mut file = File::create(&new)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        drop(file);
        fs::rename(new, self.folder.join(FILE))
    }
}

fn interpret(bytes: &[u8]) -> Loaded {
    #[derive(Deserialize)]
    struct Version {
        schema: u32,
    }
    if bytes.len() > LARGEST {
        return Loaded::Damaged;
    }
    match serde_json::from_slice::<Version>(bytes) {
        Ok(version) if version.schema > SCHEMA => return Loaded::Newer,
        Ok(_) => {}
        Err(_) => return Loaded::Damaged,
    }
    match serde_json::from_slice::<Library>(bytes) {
        Ok(library) if library.check().is_ok() => Loaded::Ready(library),
        _ => Loaded::Damaged,
    }
}
