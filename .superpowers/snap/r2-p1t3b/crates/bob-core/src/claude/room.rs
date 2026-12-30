//! The one place for the folders in which the program runs. Each run has a folder of its own there, which is gone when the
//! run is over. Only a BOB that crashed leaves one behind, with the rules of a question in it, and the next start of BOB
//! takes it away.

use std::fs::{File, TryLockError};
use std::os::unix::fs::{DirBuilderExt, PermissionsExt};
use std::path::{Path, PathBuf};
use std::{fs, io};

use tempfile::TempDir;

/// The permissions of a folder that nobody else can open.
const FOR_THE_LEARNER: u32 = 0o700;

/// A folder of BOB's own, which only the learner can read.
#[derive(Debug, Clone)]
pub struct Room(PathBuf);

impl Room {
    /// In `temporary`, the folder of the system for such things. It is named after the identifier of this BOB, because the
    /// released BOB and BOB Dev may run at the same time, and neither may take away what the other one needs.
    #[must_use]
    pub fn new(temporary: &Path, identifier: &str) -> Self {
        Self(temporary.join(format!("{identifier}.questions")))
    }

    /// Makes the room when it is not there.
    ///
    /// # Errors
    ///
    /// When it cannot be made, or when something else than a folder of the learner's lies there, such as a link.
    pub fn make(&self) -> io::Result<()> {
        match fs::DirBuilder::new().mode(FOR_THE_LEARNER).create(&self.0) {
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => {}
            made => return made,
        }
        if !self.is_there()? {
            return Err(io::ErrorKind::NotFound.into());
        }
        // This fails for a folder of somebody else.
        fs::set_permissions(&self.0, fs::Permissions::from_mode(FOR_THE_LEARNER))
    }

    /// Whether the room is there. An error when it is no folder. A link to one is none: it could lead anywhere.
    fn is_there(&self) -> io::Result<bool> {
        match fs::symlink_metadata(&self.0) {
            Ok(kind) if kind.is_dir() => Ok(true),
            Ok(_) => Err(io::Error::other(format!("{} is not a folder", self.0.display()))),
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(false),
            Err(e) => Err(e),
        }
    }

    /// Takes away what a BOB that crashed has left in the room, at the start of BOB. The same BOB may run already: what
    /// belongs to one of its questions stays.
    ///
    /// # Errors
    ///
    /// The first failure. Whatever can go is gone nevertheless.
    pub fn empty(&self) -> io::Result<()> {
        if !self.is_there()? {
            return Ok(());
        }
        let mut result = Ok(());
        for entry in fs::read_dir(&self.0)? {
            result = result.and(entry.and_then(|entry| take_away(&entry)));
        }
        result
    }

    /// A new folder in the room.
    pub(super) fn folder(&self) -> io::Result<Folder> {
        self.make()?;
        loop {
            let folder = tempfile::tempdir_in(&self.0)?;
            // Another BOB that starts in this moment can be quicker than the lock and take the folder away: then a new one.
            let held = match File::open(&folder) {
                Err(e) if e.kind() == io::ErrorKind::NotFound => continue,
                opened => opened?,
            };
            // Where nothing can be locked, the other BOB can lock nothing either, and leaves the folder alone.
            let is_taken = matches!(held.try_lock(), Err(TryLockError::WouldBlock));
            if !is_taken && folder.path().exists() {
                return Ok(Folder { folder, _held: held });
            }
        }
    }
}

/// A folder for one run of the program. It is gone when this is dropped.
#[derive(Debug)]
pub(super) struct Folder {
    folder: TempDir,
    /// Locked for as long as the folder is there. The system lets go of it when BOB ends, also when it crashes.
    _held: File,
}

impl Folder {
    pub(super) fn path(&self) -> &Path {
        self.folder.path()
    }
}

/// Follows no link: `file_type` tells of the link itself, which goes as a file does, and `remove_dir_all` does the same
/// deeper down. A folder that a question holds stays.
fn take_away(entry: &fs::DirEntry) -> io::Result<()> {
    if !entry.file_type()?.is_dir() {
        return fs::remove_file(entry.path());
    }
    let folder = File::open(entry.path())?;
    match folder.try_lock() {
        Ok(()) => fs::remove_dir_all(entry.path()),
        Err(TryLockError::WouldBlock) => Ok(()),
        Err(TryLockError::Error(e)) => Err(e),
    }
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::symlink;

    use super::*;

    const RELEASED: &str = "study.bob.desktop";
    const DEV: &str = "study.bob.desktop.dev";

    fn permissions(path: &Path) -> u32 {
        path.metadata().unwrap().permissions().mode() & 0o777
    }

    fn names(folder: &Path) -> Vec<String> {
        let mut names: Vec<_> =
            fs::read_dir(folder).unwrap().map(|entry| entry.unwrap().file_name().into_string().unwrap()).collect();
        names.sort();
        names
    }

    #[test]
    fn a_folder_lies_in_the_room_which_only_the_learner_can_read() {
        let temporary = tempfile::tempdir().unwrap();
        let room = Room::new(temporary.path(), RELEASED);
        let place = temporary.path().join("study.bob.desktop.questions");
        let folder = room.folder().unwrap();
        assert_eq!(folder.path().parent().unwrap(), place);
        assert_eq!(permissions(&place), 0o700);
        // Also when somebody has opened it up since.
        fs::set_permissions(&place, fs::Permissions::from_mode(0o755)).unwrap();
        let second = room.folder().unwrap();
        assert_eq!(permissions(&place), 0o700);
        assert_eq!(names(&place).len(), 2);
        drop((folder, second));
        assert_eq!(names(&place), [""; 0]);
    }

    /// What a BOB that crashed leaves: a folder that nobody holds.
    fn left_behind(room: &Room) -> PathBuf {
        room.make().unwrap();
        tempfile::tempdir_in(&room.0).unwrap().keep()
    }

    #[test]
    fn a_second_start_of_the_same_bob_leaves_the_folder_of_a_running_question() {
        let temporary = tempfile::tempdir().unwrap();
        let (first, second) = (Room::new(temporary.path(), RELEASED), Room::new(temporary.path(), RELEASED));
        let running = first.folder().unwrap();
        fs::write(running.path().join("rules"), "x").unwrap();
        let left = left_behind(&first);
        second.empty().unwrap();
        assert!(running.path().join("rules").exists());
        assert!(!left.exists());
        // The folder goes with its question, and with it what held it.
        let place = running.path().parent().unwrap().to_owned();
        drop(running);
        assert_eq!(names(&place), [""; 0]);
    }

    #[test]
    fn emptying_takes_what_is_in_the_room_and_nothing_outside_of_it() {
        let temporary = tempfile::tempdir().unwrap();
        let (own, other) = (Room::new(temporary.path(), RELEASED), Room::new(temporary.path(), DEV));
        for room in [&own, &other] {
            let left = left_behind(room);
            fs::create_dir(left.join("deeper")).unwrap();
            fs::write(left.join("deeper/rules"), "x").unwrap();
        }
        fs::write(temporary.path().join("of the learner"), "x").unwrap();
        let place = temporary.path().join("study.bob.desktop.questions");
        fs::write(place.join("a file"), "x").unwrap();
        own.empty().unwrap();
        assert_eq!(names(&place), [""; 0]);
        assert_eq!(names(&temporary.path().join("study.bob.desktop.dev.questions")).len(), 1, "that of BOB Dev");
        assert!(temporary.path().join("of the learner").exists());
        // The room itself can be used again.
        own.folder().unwrap();
    }

    #[test]
    fn emptying_follows_no_link() {
        let temporary = tempfile::tempdir().unwrap();
        let outside = temporary.path().join("outside");
        fs::create_dir(&outside).unwrap();
        fs::write(outside.join("drawing"), "x").unwrap();
        let room = Room::new(temporary.path(), RELEASED);
        let left = left_behind(&room);
        let place = left.parent().unwrap();
        symlink(&outside, place.join("a link")).unwrap();
        symlink(outside.join("drawing"), place.join("a link to a file")).unwrap();
        symlink(&outside, left.join("a link deeper")).unwrap();
        room.empty().unwrap();
        assert_eq!(names(place), [""; 0]);
        assert_eq!(names(&outside), ["drawing"]);
    }

    #[test]
    fn a_room_that_is_a_link_or_a_file_is_neither_emptied_nor_used() {
        let temporary = tempfile::tempdir().unwrap();
        let outside = temporary.path().join("outside");
        fs::create_dir(&outside).unwrap();
        fs::write(outside.join("drawing"), "x").unwrap();
        fs::set_permissions(&outside, fs::Permissions::from_mode(0o755)).unwrap();
        symlink(&outside, temporary.path().join("study.bob.desktop.questions")).unwrap();
        fs::write(temporary.path().join("study.bob.desktop.dev.questions"), "x").unwrap();
        for identifier in [RELEASED, DEV] {
            let room = Room::new(temporary.path(), identifier);
            assert!(room.empty().is_err() && room.make().is_err() && room.folder().is_err(), "{identifier}");
        }
        assert_eq!((names(&outside), permissions(&outside)), (vec!["drawing".to_owned()], 0o755));
        assert!(temporary.path().join("study.bob.desktop.dev.questions").exists());
    }

    #[test]
    fn a_room_that_is_not_there_is_empty_and_stays_away() {
        let temporary = tempfile::tempdir().unwrap();
        Room::new(temporary.path(), RELEASED).empty().unwrap();
        assert_eq!(names(temporary.path()), [""; 0]);
    }

    #[test]
    fn what_cannot_be_taken_away_does_not_keep_the_rest() {
        let temporary = tempfile::tempdir().unwrap();
        let room = Room::new(temporary.path(), RELEASED);
        let stuck: Vec<_> = (0..2).map(|_| left_behind(&room)).collect();
        let place = stuck[0].parent().unwrap();
        for folder in &stuck {
            fs::write(folder.join("rules"), "x").unwrap();
            fs::set_permissions(folder, fs::Permissions::from_mode(0o500)).unwrap();
        }
        for n in 0..5 {
            fs::write(place.join(format!("file {n}")), "x").unwrap();
        }
        let emptied = room.empty();
        let left = names(place).len();
        // Before the test can fail, or its own folder could not go.
        for folder in &stuck {
            fs::set_permissions(folder, fs::Permissions::from_mode(0o700)).unwrap();
        }
        assert!(emptied.is_err());
        assert_eq!(left, 2);
    }
}
