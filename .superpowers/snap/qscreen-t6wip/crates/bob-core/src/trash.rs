//! The Trash, and the clean-up at start.

use rusqlite::{TransactionBehavior, params};

use crate::boards::found;
use crate::versions::{AUTO_KEPT, drop_unused_files};
use crate::{BoardSummary, Db, Result};

/// How long a board stays in the Trash, and how long an earlier version stays that the rule about the
/// newest automatic ones does not hold: 30 days.
const KEPT_SECONDS: i64 = 30 * 86_400;

impl Db {
    /// Puts a board in the Trash at `now`. Its drawing, its version and the time of its last change stay
    /// as they are. A board that is in the Trash already keeps the time at which it went there.
    ///
    /// # Errors
    ///
    /// [`Error::NotFound`](crate::Error::NotFound) when no board has this id, and
    /// [`Error::Db`](crate::Error::Db) when the library cannot be written.
    pub fn trash_board(&mut self, id: &str, now: i64) -> Result<()> {
        found(self.conn.execute("UPDATE boards SET deleted_at = coalesce(deleted_at, ?2) WHERE id = ?1", params![id, now])?)
    }

    /// Takes a board out of the Trash, as it was when it went there. A board that is not in the Trash
    /// stays as it is.
    ///
    /// # Errors
    ///
    /// [`Error::NotFound`](crate::Error::NotFound) when no board has this id, and
    /// [`Error::Db`](crate::Error::Db) when the library cannot be written.
    pub fn restore_board(&mut self, id: &str) -> Result<()> {
        found(self.conn.execute("UPDATE boards SET deleted_at = NULL WHERE id = ?1", [id])?)
    }

    /// The boards in the Trash, the last thrown away first.
    ///
    /// # Errors
    ///
    /// [`Error::Db`](crate::Error::Db) when the library cannot be read.
    pub fn trashed_boards(&self) -> Result<Vec<BoardSummary>> {
        self.summaries("WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC, rowid DESC")
    }

    /// Removes every board in the Trash for good, with its pictures and earlier versions, and gives how
    /// many boards went.
    ///
    /// # Errors
    ///
    /// [`Error::Db`](crate::Error::Db) when the library cannot be written.
    pub fn empty_trash(&mut self) -> Result<i64> {
        // The tables' `ON DELETE CASCADE` takes the pictures and the earlier versions along.
        let gone = self.conn.execute("DELETE FROM boards WHERE deleted_at IS NOT NULL", [])?;
        Ok(i64::try_from(gone).unwrap_or(i64::MAX))
    }

    /// The clean-up at start. What is 30 days old at `now`, to the second, goes for good: a board in the
    /// Trash, by the time it went there, and by the time they were kept an earlier version with a reason
    /// other than `auto` and an `auto` one that is not among the newest 20 of its board. Then the
    /// pictures go that nothing shows any more. All of it happens in one transaction.
    ///
    /// # Errors
    ///
    /// [`Error::Db`](crate::Error::Db) when the library cannot be read or written. Nothing is removed then.
    pub fn clean_up(&mut self, now: i64) -> Result<()> {
        let until = now.saturating_sub(KEPT_SECONDS);
        let tx = self.conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        tx.execute("DELETE FROM boards WHERE deleted_at <= ?1", [until])?;
        let boards: Vec<String> = tx
            .prepare("SELECT DISTINCT board_id FROM board_versions WHERE kept_at <= ?1")?
            .query_map([until], |row| row.get(0))?
            .collect::<rusqlite::Result<_>>()?;
        for board in &boards {
            let chosen = tx.execute(
                "DELETE FROM board_versions WHERE board_id = ?1 AND reason <> 'auto' AND kept_at <= ?2",
                params![board, until],
            )?;
            let automatic = tx.execute(
                "DELETE FROM board_versions WHERE board_id = ?1 AND reason = 'auto' AND kept_at <= ?2
                   AND seq NOT IN (SELECT seq FROM board_versions WHERE board_id = ?1 AND reason = 'auto' ORDER BY seq DESC LIMIT ?3)",
                params![board, until, AUTO_KEPT],
            )?;
            // A picture can only have lost its last use where a version went. The other boards are left
            // alone, so that an old board does not have its scene read at every start.
            if chosen > 0 || automatic > 0 {
                drop_unused_files(&tx, board)?;
            }
        }
        tx.commit()?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use crate::saving::drawing::{library, picture, reasons, save, scene, with_picture};
    use crate::{BoardSave, Db, Error, Reason, SaveBoard};

    const DAY: i64 = 86_400;

    fn rows(db: &Db, table: &'static str) -> i64 {
        db.conn.query_row(&format!("SELECT count(*) FROM {table}"), [], |row| row.get(0)).unwrap()
    }

    #[test]
    fn a_board_goes_to_the_trash_and_comes_back_whole() {
        let (_dir, mut db, id) = library();
        db.save_board(&save(&id, 0, scene(3)), 1000).unwrap();
        let before = db.boards().unwrap().remove(0);
        db.trash_board(&id, 2000).unwrap();
        assert_eq!(db.boards().unwrap(), []);
        assert_eq!(db.trashed_boards().unwrap()[0].deleted_at, Some(2000));
        db.trash_board(&id, 3000).unwrap();
        assert_eq!(db.trashed_boards().unwrap()[0].deleted_at, Some(2000));
        db.restore_board(&id).unwrap();
        assert_eq!(db.trashed_boards().unwrap(), []);
        assert_eq!(db.boards().unwrap(), [before]);
        assert_eq!(db.board(&id).unwrap().scene, scene(3));
        assert!(matches!(db.trash_board("nobody", 1), Err(Error::NotFound("board"))));
        assert!(matches!(db.restore_board("nobody"), Err(Error::NotFound("board"))));
    }

    #[test]
    fn a_save_that_arrives_late_is_still_kept() {
        let (_dir, mut db, id) = library();
        db.trash_board(&id, 1000).unwrap();
        assert_eq!(db.save_board(&save(&id, 0, scene(3)), 1001).unwrap(), BoardSave::Saved { version: 1, kept_files: vec![] });
        assert_eq!(db.board(&id).unwrap().scene, scene(3));
        assert_eq!(db.boards().unwrap(), []);
        assert_eq!(db.trashed_boards().unwrap()[0].elements, 3);
    }

    #[test]
    fn thirty_days_and_not_a_second_less() {
        let (_dir, mut db, id) = library();
        db.trash_board(&id, 1000).unwrap();
        db.clean_up(1000 + 30 * DAY - 1).unwrap();
        assert_eq!(db.trashed_boards().unwrap().len(), 1);
        db.clean_up(1000 + 30 * DAY).unwrap();
        assert_eq!(db.trashed_boards().unwrap(), []);
        assert!(matches!(db.board(&id), Err(Error::NotFound("board"))));
    }

    #[test]
    fn chosen_versions_leave_after_thirty_days_and_automatic_ones_stay() {
        let (_dir, mut db, id) = library();
        db.save_board(&save(&id, 0, scene(12)), 1000).unwrap();
        db.save_board(&save(&id, 1, scene(12)), 1600).unwrap();
        let shown = scene(12).replace("\"elements\":[", "\"elements\":[{\"id\":\"p\",\"type\":\"image\",\"fileId\":\"a\"},");
        assert_ne!(shown, scene(12));
        db.save_board(&SaveBoard { new_files: vec![picture("a")], ..save(&id, 2, shown) }, 1601).unwrap();
        db.save_board(&save(&id, 3, scene(1)), 1602).unwrap();
        assert_eq!(reasons(&db, &id), [Reason::Shrunk, Reason::Auto]);
        assert_eq!(rows(&db, "board_files"), 1);
        db.clean_up(1602 + 30 * DAY - 1).unwrap();
        assert_eq!(reasons(&db, &id), [Reason::Shrunk, Reason::Auto]);
        db.clean_up(1602 + 30 * DAY).unwrap();
        assert_eq!(reasons(&db, &id), [Reason::Auto]);
        assert_eq!(rows(&db, "board_files"), 0);

        // The same on a board whose scene was spoiled. Such a board keeps all its pictures.
        db.save_board(&save(&id, 4, scene(12)), 1603 + 30 * DAY).unwrap();
        db.save_board(&save(&id, 5, scene(1)), 1604 + 30 * DAY).unwrap();
        let again = SaveBoard { new_files: vec![picture("b")], ..save(&id, 6, with_picture("b").replace("\"p\"", "\"r0\"")) };
        db.save_board(&again, 1605 + 30 * DAY).unwrap();
        assert_eq!(reasons(&db, &id)[0], Reason::Shrunk);
        assert_eq!(rows(&db, "board_files"), 1);
        db.conn.execute("UPDATE boards SET scene = '{\"elements\": 5}'", []).unwrap();
        db.clean_up(1604 + 60 * DAY).unwrap();
        assert_eq!(rows(&db, "board_files"), 1);
        assert!(!reasons(&db, &id).contains(&Reason::Shrunk));
    }

    #[test]
    fn the_last_version_of_an_older_day_leaves_after_thirty_days() {
        let (_dir, mut db, id) = library();
        db.save_board(&save(&id, 0, scene(1)), 1000).unwrap();
        db.save_board(&save(&id, 1, scene(1)), 1600).unwrap();
        for n in 1..=20 {
            db.save_board(&save(&id, 1 + n, scene(1)), 2 * DAY + 600 * n).unwrap();
        }
        db.clean_up(1600 + 30 * DAY - 1).unwrap();
        assert_eq!(reasons(&db, &id), [Reason::Auto; 21]);
        db.clean_up(1600 + 30 * DAY).unwrap();
        assert_eq!(reasons(&db, &id), [Reason::Auto; 20]);
        assert_eq!(db.board_versions(&id).unwrap().last().unwrap().kept_at, 2 * DAY + 600);
    }

    #[test]
    fn emptying_the_trash_leaves_the_other_boards() {
        let (_dir, mut db, first) = library();
        let second = db.add_board("Second", 1000).unwrap().id;
        let third = db.add_board("Third", 1000).unwrap().id;
        for id in [&first, &second, &third] {
            db.save_board(&SaveBoard { new_files: vec![picture("a")], ..save(id, 0, with_picture("a")) }, 1000).unwrap();
            db.save_board(&save(id, 1, scene(1)), 1600).unwrap();
        }
        db.trash_board(&first, 1700).unwrap();
        db.trash_board(&second, 1700).unwrap();
        assert_eq!((rows(&db, "board_files"), rows(&db, "board_versions"), rows(&db, "board_version_files")), (3, 3, 3));
        assert_eq!(db.empty_trash().unwrap(), 2);
        assert_eq!(db.boards().unwrap().len(), 1);
        assert_eq!(db.trashed_boards().unwrap(), []);
        assert_eq!((rows(&db, "board_files"), rows(&db, "board_versions"), rows(&db, "board_version_files")), (1, 1, 1));
        assert_eq!(db.board_versions(&third).unwrap().len(), 1);
        assert_eq!(db.empty_trash().unwrap(), 0);
    }

    #[test]
    fn after_a_clock_was_set_back_the_versions_kept_last_are_the_ones_that_stay() {
        let (_dir, mut db, id) = library();
        let later = 102 * DAY + 1000;
        db.save_board(&save(&id, 0, scene(1)), later).unwrap();
        db.save_board(&save(&id, 1, scene(1)), later + 600).unwrap();
        // The clock goes back two days, and then ten minutes more before each of 25 saves: the later a version
        // was kept, the earlier its time.
        let top = 100 * DAY + 80_000;
        for n in 1..=25 {
            db.save_board(&save(&id, 1 + n, scene(1)), top - 600 * n).unwrap();
        }
        let kept_at = |db: &Db| db.board_versions(&id).unwrap().iter().map(|v| v.kept_at).collect::<Vec<_>>();
        let last_twenty: Vec<i64> = (6..=25).rev().map(|n| top - 600 * n).collect();
        // Besides them the one of day 102 stays, as the last of its day.
        let with_that_day: Vec<i64> = last_twenty.iter().copied().chain([later + 600]).collect();
        assert_eq!(kept_at(&db), with_that_day);

        db.clean_up(later + 600 + 30 * DAY).unwrap();
        assert_eq!(kept_at(&db), last_twenty);
    }
}
