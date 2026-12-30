//! The open library, or the reason why there is none.

use std::path::PathBuf;
use std::sync::{Mutex, PoisonError};

use bob_core::{Db, Error};

/// What the commands share: the library, or the sentence that says why it could not be opened.
pub struct Library(Mutex<Result<Db, String>>);

impl Library {
    /// Opens `bob.db` in `folder`. A failure is kept, and `with` gives it every time as `Error::Closed`.
    /// Then it cleans up. A failure there is printed, and the next start tries again.
    pub fn open(folder: Result<PathBuf, String>, now: i64) -> Library {
        let opened = folder.and_then(|folder| {
            let mut db = Db::open(&folder.join("bob.db")).map_err(|e| e.to_string())?;
            if let Err(e) = db.clean_up(now) {
                eprintln!("BOB could not clean up: {e}");
            }
            Ok(db)
        });
        Library(Mutex::new(opened))
    }

    /// Runs `work` on the library. Takes the lock even if an earlier `work` panicked: each core function
    /// writes in one transaction, so a panic leaves nothing half done.
    ///
    /// # Errors
    ///
    /// `Error::Closed` with the reason when there is no open library, and whatever `work` gives.
    pub fn with<T>(&self, work: impl FnOnce(&mut Db) -> bob_core::Result<T>) -> bob_core::Result<T> {
        match &mut *self.0.lock().unwrap_or_else(PoisonError::into_inner) {
            Ok(db) => work(db),
            Err(why) => Err(Error::Closed(why.clone())),
        }
    }

    /// Closes the file, before the process ends: Tauri ends it without dropping anything, and
    /// `bob.db-wal` would stay behind with the newest drawings in it.
    pub fn close(&self) {
        *self.0.lock().unwrap_or_else(PoisonError::into_inner) = Err("BOB is closing.".into());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_failed_clean_up_does_not_close_the_library_and_closing_leaves_one_file() {
        let dir = tempfile::tempdir().unwrap();
        let folder = || Ok(dir.path().to_path_buf());
        Library::open(folder(), 1).with(|db| db.add_board("Chat", 1)).unwrap();
        let other = rusqlite::Connection::open(dir.path().join("bob.db")).unwrap();
        other.execute_batch("BEGIN IMMEDIATE").unwrap();
        let library = Library::open(folder(), 2);
        assert_eq!(library.with(|db| db.boards()).unwrap().len(), 1);
        drop(other);
        library.close();
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1); // no bob.db-wal
    }

    #[test]
    fn a_library_that_cannot_be_opened_says_why_every_time() {
        let dir = tempfile::tempdir().unwrap();
        let taken = dir.path().join("a file");
        std::fs::write(&taken, "").unwrap();
        for library in [Library::open(Ok(taken), 1), Library::open(Err("no folder".into()), 1)] {
            for _ in 0..2 {
                assert!(matches!(library.with(|db| db.boards()), Err(bob_core::Error::Closed(why)) if !why.is_empty()));
            }
        }
    }

    #[test]
    fn a_panic_inside_one_command_does_not_close_the_library() {
        let dir = tempfile::tempdir().unwrap();
        let library = Library::open(Ok(dir.path().to_path_buf()), 1);
        let died = std::thread::scope(|scope| {
            scope
                .spawn(|| {
                    library.with(|db| -> bob_core::Result<()> {
                        db.add_board("Chat", 1)?;
                        panic!("inside the lock");
                    })
                })
                .join()
        });
        assert!(died.is_err());
        // The board was added by a whole core call before the panic, so it is there.
        assert_eq!(library.with(|db| db.boards()).unwrap().len(), 1);
        library.with(|db| db.add_board("Notes", 2)).unwrap();
    }

    #[test]
    fn a_command_after_closing_is_told_that_bob_is_closing() {
        let dir = tempfile::tempdir().unwrap();
        let library = Library::open(Ok(dir.path().to_path_buf()), 1);
        library.close();
        for _ in 0..2 {
            assert!(matches!(library.with(|db| db.boards()), Err(Error::Closed(why)) if why == "BOB is closing."));
            library.close();
        }
    }
}
