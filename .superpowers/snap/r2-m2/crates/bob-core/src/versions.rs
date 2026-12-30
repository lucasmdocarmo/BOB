//! Earlier versions of a board: when one is made, how many stay, and going back to one.

use std::collections::BTreeSet;

use rusqlite::types::{FromSql, FromSqlError, FromSqlResult, ValueRef};
use rusqlite::{Connection, OptionalExtension, Transaction, TransactionBehavior, params};
use serde::Serialize;

use crate::saving::stored_files;
use crate::{Board, BoardFile, Db, Error, Result};

/// How many automatic earlier versions of one board stay, whatever their age.
pub(crate) const AUTO_KEPT: i64 = 20;

/// Why an earlier version was kept.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Reason {
    /// Time went by while the board was drawn on.
    Auto,
    /// Most of the drawing was erased in one save.
    Shrunk,
    /// Another screen's drawing was written over.
    Replaced,
    /// A drawing that was not written over the one another screen had saved.
    SetAside,
    /// The drawing that was there when the board went back to an earlier version.
    BeforeRestore,
}

impl Reason {
    /// The word for it in the table `board_versions`.
    const fn word(self) -> &'static str {
        match self {
            Reason::Auto => "auto",
            Reason::Shrunk => "shrunk",
            Reason::Replaced => "replaced",
            Reason::SetAside => "set_aside",
            Reason::BeforeRestore => "before_restore",
        }
    }
}

impl FromSql for Reason {
    fn column_result(value: ValueRef<'_>) -> FromSqlResult<Self> {
        match value.as_str()? {
            "auto" => Ok(Reason::Auto),
            "shrunk" => Ok(Reason::Shrunk),
            "replaced" => Ok(Reason::Replaced),
            "set_aside" => Ok(Reason::SetAside),
            "before_restore" => Ok(Reason::BeforeRestore),
            _ => Err(FromSqlError::InvalidType),
        }
    }
}

/// An earlier version as the list shows it.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct VersionSummary {
    pub id: String,
    pub reason: Reason,
    /// How many elements of the drawing are not erased.
    pub elements: i64,
    /// When this drawing was saved to the board, or set aside.
    pub drawn_at: i64,
    /// When it became an earlier version.
    pub kept_at: i64,
}

/// The drawing of an earlier version, with the pictures that it shows.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct VersionContent {
    pub scene: String,
    pub files: Vec<BoardFile>,
}

/// A drawing on its way to becoming an earlier version.
pub(crate) struct Kept<'a> {
    pub scene: &'a str,
    pub elements: i64,
    /// The pictures that the scene shows.
    pub files: &'a BTreeSet<String>,
    pub drawn_at: i64,
}

/// Adds an earlier version, kept at `now`. This is the only place that adds one, so it is also where
/// the automatic ones that are too many go: the newest [`AUTO_KEPT`] of the board stay, and besides
/// them the last one of each day, until the clean-up at start takes those.
///
/// # Errors
///
/// [`Error::Db`] when the library cannot be written.
pub(crate) fn keep(tx: &Transaction<'_>, board_id: &str, reason: Reason, drawn: Kept<'_>, now: i64) -> Result<()> {
    let id = uuid::Uuid::new_v4().to_string();
    tx.execute(
        "INSERT INTO board_versions (id, board_id, reason, elements, drawn_at, kept_at, scene) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![id, board_id, reason.word(), drawn.elements, drawn.drawn_at, now, drawn.scene],
    )?;
    let mut shows = tx.prepare("INSERT INTO board_version_files (version_id, file_id) VALUES (?1, ?2)")?;
    for file in drawn.files {
        shows.execute([&id, file])?;
    }
    // "Newest" and "last" go by `seq`, never by the time, because a clock can be set back.
    tx.execute(
        "DELETE FROM board_versions WHERE board_id = ?1 AND reason = 'auto'
           AND seq NOT IN (SELECT seq FROM board_versions WHERE board_id = ?1 AND reason = 'auto' ORDER BY seq DESC LIMIT ?2)
           AND seq NOT IN (SELECT max(seq) FROM board_versions WHERE board_id = ?1 AND reason = 'auto' GROUP BY kept_at / 86400)",
        params![board_id, AUTO_KEPT],
    )?;
    Ok(())
}

/// Removes the pictures of a board that neither its scene nor any of its earlier versions shows.
/// This is the only place that removes a picture.
///
/// # Errors
///
/// [`Error::NotFound`] when no board has this id, and [`Error::Db`] when the library cannot be read or written.
pub(crate) fn drop_unused_files(tx: &Transaction<'_>, board_id: &str) -> Result<()> {
    let loose: Vec<String> = tx
        .prepare(
            "SELECT file_id FROM board_files WHERE board_id = ?1 AND file_id NOT IN (
                 SELECT f.file_id FROM board_version_files f JOIN board_versions v ON v.id = f.version_id WHERE v.board_id = ?1)",
        )?
        .query_map([board_id], |row| row.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    if loose.is_empty() {
        // Most saves end here, and the scene need not be read a second time.
        return Ok(());
    }
    let scene: String = tx
        .query_row("SELECT scene FROM boards WHERE id = ?1", [board_id], |row| row.get(0))
        .optional()?
        .ok_or(Error::NotFound("board"))?;
    let shown = stored_files(tx, board_id, &scene)?;
    let mut remove = tx.prepare("DELETE FROM board_files WHERE board_id = ?1 AND file_id = ?2")?;
    for file in loose.iter().filter(|file| !shown.contains(*file)) {
        remove.execute([board_id, file])?;
    }
    Ok(())
}

/// When the newest earlier version of a board was kept, if it has one.
pub(crate) fn last_kept_at(tx: &Transaction<'_>, board_id: &str) -> Result<Option<i64>> {
    let kept_at = tx
        .query_row("SELECT kept_at FROM board_versions WHERE board_id = ?1 ORDER BY seq DESC LIMIT 1", [board_id], |row| {
            row.get(0)
        })
        .optional()?;
    Ok(kept_at)
}

/// Whether the newest drawing that was set aside for a board is this scene, text for text.
pub(crate) fn same_as_newest_set_aside(tx: &Transaction<'_>, board_id: &str, scene: &str) -> Result<bool> {
    let newest: Option<String> = tx
        .query_row(
            "SELECT scene FROM board_versions WHERE board_id = ?1 AND reason = 'set_aside' ORDER BY seq DESC LIMIT 1",
            [board_id],
            |row| row.get(0),
        )
        .optional()?;
    Ok(newest.as_deref() == Some(scene))
}

/// The scene of one earlier version of one board, and its number of elements.
fn version_scene(conn: &Connection, board_id: &str, version_id: &str) -> Result<(String, i64)> {
    conn.query_row("SELECT scene, elements FROM board_versions WHERE id = ?1 AND board_id = ?2", [version_id, board_id], |row| {
        Ok((row.get(0)?, row.get(1)?))
    })
    .optional()?
    .ok_or(Error::NotFound("version"))
}

impl Db {
    /// The earlier versions of a board, the newest first. A board that is not there has none.
    ///
    /// # Errors
    ///
    /// [`Error::Db`] when the library cannot be read.
    pub fn board_versions(&self, board_id: &str) -> Result<Vec<VersionSummary>> {
        let versions = self
            .conn
            .prepare("SELECT id, reason, elements, drawn_at, kept_at FROM board_versions WHERE board_id = ?1 ORDER BY seq DESC")?
            .query_map([board_id], |row| {
                Ok(VersionSummary {
                    id: row.get(0)?,
                    reason: row.get(1)?,
                    elements: row.get(2)?,
                    drawn_at: row.get(3)?,
                    kept_at: row.get(4)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        Ok(versions)
    }

    /// The drawing of one earlier version of a board, with its pictures.
    ///
    /// # Errors
    ///
    /// [`Error::NotFound`] when this board has no such version, and [`Error::Db`] when the library cannot be read.
    pub fn board_version(&self, board_id: &str, version_id: &str) -> Result<VersionContent> {
        let (scene, _) = version_scene(&self.conn, board_id, version_id)?;
        let files = self
            .conn
            .prepare(
                "SELECT f.file_id, f.mime, f.data_url FROM board_files f JOIN board_version_files v ON v.file_id = f.file_id
                 WHERE f.board_id = ?1 AND v.version_id = ?2 ORDER BY f.created_at, f.file_id",
            )?
            .query_map([board_id, version_id], |row| {
                Ok(BoardFile { file_id: row.get(0)?, mime: row.get(1)?, data_url: row.get(2)? })
            })?
            .collect::<rusqlite::Result<_>>()?;
        Ok(VersionContent { scene, files })
    }

    /// Makes an earlier version the drawing of its board again, at `now`, and gives the board as it is then.
    /// The present drawing is kept as an earlier version first, unless it is empty, and the version of the
    /// board goes up by one. The earlier version stays in the list.
    ///
    /// # Errors
    ///
    /// [`Error::NotFound`] when this board has no such version, and [`Error::Db`] when the library cannot be
    /// read or written.
    pub fn restore_board_version(&mut self, board_id: &str, version_id: &str, now: i64) -> Result<Board> {
        let tx = self.conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let (scene, elements) = version_scene(&tx, board_id, version_id)?;
        let (present, present_elements, drawn_at): (String, i64, i64) = tx
            .query_row("SELECT scene, elements, updated_at FROM boards WHERE id = ?1", [board_id], |row| {
                Ok((row.get(0)?, row.get(1)?, row.get(2)?))
            })
            .optional()?
            .ok_or(Error::NotFound("board"))?;
        if present_elements > 0 {
            let files = stored_files(&tx, board_id, &present)?;
            let kept = Kept { scene: &present, elements: present_elements, files: &files, drawn_at };
            keep(&tx, board_id, Reason::BeforeRestore, kept, now)?;
        }
        tx.execute(
            "UPDATE boards SET scene = ?2, elements = ?3, version = version + 1, updated_at = ?4 WHERE id = ?1",
            params![board_id, scene, elements, now],
        )?;
        // A safety net: the pictures of the present drawing went into the version kept above, so nothing
        // is loose here unless the library was changed by other means.
        drop_unused_files(&tx, board_id)?;
        tx.commit()?;
        self.board(board_id)
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use crate::saving::drawing::{library, picture, reasons, save, scene};
    use crate::{Error, Reason, SaveBoard};

    #[test]
    fn one_earlier_version_for_every_ten_minutes() {
        let (_dir, mut db, id) = library();
        db.save_board(&save(&id, 0, scene(1)), 1000).unwrap();
        db.save_board(&save(&id, 1, scene(2)), 1599).unwrap();
        assert_eq!(reasons(&db, &id), []);
        db.save_board(&save(&id, 2, scene(3)), 1600).unwrap();
        assert_eq!(reasons(&db, &id), [Reason::Auto]);
        let kept = db.board_versions(&id).unwrap()[0].clone();
        assert_eq!((kept.elements, kept.drawn_at, kept.kept_at), (2, 1599, 1600));
        db.save_board(&save(&id, 3, scene(4)), 2199).unwrap();
        assert_eq!(reasons(&db, &id), [Reason::Auto]);
        db.save_board(&save(&id, 4, scene(5)), 2200).unwrap();
        assert_eq!(reasons(&db, &id), [Reason::Auto, Reason::Auto]);

        let empty = db.add_board("Empty", 1000).unwrap().id;
        db.save_board(&save(&empty, 0, scene(0)), 1000).unwrap();
        db.save_board(&save(&empty, 1, scene(1)), 1600).unwrap();
        assert_eq!(reasons(&db, &empty), []);
    }

    #[test]
    fn erasing_most_of_a_board_keeps_what_was_there() {
        let (_dir, mut db, id) = library();
        db.save_board(&save(&id, 0, scene(12)), 1000).unwrap();
        db.save_board(&save(&id, 1, scene(2)), 1001).unwrap();
        assert_eq!(reasons(&db, &id), [Reason::Shrunk]);
        let before = db.board_versions(&id).unwrap()[0].id.clone();
        assert_eq!(db.board_version(&id, &before).unwrap().scene, scene(12));

        for (from, to, kept) in [(3, 0, 1), (12, 5, 1), (2, 0, 0), (12, 6, 0)] {
            let (_dir, mut db, id) = library();
            db.save_board(&save(&id, 0, scene(from)), 1000).unwrap();
            db.save_board(&save(&id, 1, scene(to)), 1001).unwrap();
            assert_eq!(reasons(&db, &id).len(), kept, "{from} to {to}");
        }

        // As many as before but others, and then a save for which both rules hold.
        let others = scene(12).replace("\"id\":\"r", "\"id\":\"s");
        assert_ne!(others, scene(12));
        for (new, now) in [(others, 1001), (scene(0), 1600)] {
            let (_dir, mut db, id) = library();
            db.save_board(&save(&id, 0, scene(12)), 1000).unwrap();
            db.save_board(&save(&id, 1, new), now).unwrap();
            assert_eq!(reasons(&db, &id), [Reason::Shrunk], "at {now}");
        }
    }

    #[test]
    fn erasing_in_small_steps_keeps_the_board_too() {
        let (_dir, mut db, id) = library();
        db.save_board(&save(&id, 0, scene(40)), 1000).unwrap();
        db.save_board(&save(&id, 1, scene(39)), 1119).unwrap();
        assert_eq!(reasons(&db, &id), []);
        db.save_board(&save(&id, 2, scene(24)), 1120).unwrap();
        db.save_board(&save(&id, 3, scene(14)), 1121).unwrap();
        assert_eq!(reasons(&db, &id), [Reason::Auto]);
        assert_eq!(db.board_versions(&id).unwrap()[0].elements, 39);
    }

    #[test]
    fn a_clock_that_was_set_back_stops_nothing() {
        let (_dir, mut db, id) = library();
        for (version, now) in (0..).zip([100_000, 100_600, 20_000, 20_600]) {
            db.save_board(&save(&id, version, scene(1)), now).unwrap();
        }
        let kept: Vec<_> = db.board_versions(&id).unwrap().iter().map(|v| v.kept_at).collect();
        assert_eq!(kept, [20_600, 20_000, 100_600]);
    }

    #[test]
    fn a_spoiled_scene_stops_nothing() {
        let (_dir, mut db, id) = library();
        db.save_board(&save(&id, 0, scene(6)), 1000).unwrap();
        db.save_board(&save(&id, 1, scene(1)), 1001).unwrap();
        let shrunk = db.board_versions(&id).unwrap()[0].id.clone();
        let spoiled = "{\"elements\": 5}";
        db.conn.execute("UPDATE boards SET scene = ?1", [spoiled]).unwrap();
        assert_eq!(db.board(&id).unwrap().scene, spoiled);
        assert_eq!(db.restore_board_version(&id, &shrunk, 1002).unwrap().scene, scene(6));
        assert_eq!(reasons(&db, &id), [Reason::BeforeRestore, Reason::Shrunk]);

        db.conn.execute("UPDATE boards SET scene = ?1", [spoiled]).unwrap();
        db.save_board(&save(&id, 3, scene(6)), 1003).unwrap();
        assert_eq!(db.board(&id).unwrap().scene, scene(6));
        assert_eq!(reasons(&db, &id)[0], Reason::Shrunk);
    }

    #[test]
    fn erased_elements_do_not_count() {
        let (_dir, mut db, id) = library();
        db.save_board(&save(&id, 0, scene(12)), 1000).unwrap();
        let erased = scene(12).replace("false", "true");
        assert_ne!(erased, scene(12));
        db.save_board(&save(&id, 1, erased), 1001).unwrap();
        assert_eq!(reasons(&db, &id), [Reason::Shrunk]);
        assert_eq!(db.boards().unwrap()[0].elements, 0);
    }

    #[test]
    fn only_the_newest_twenty_automatic_ones_stay() {
        let (_dir, mut db, id) = library();
        db.save_board(&save(&id, 0, scene(12)), 1000).unwrap();
        db.save_board(&save(&id, 1, scene(2)), 1001).unwrap();
        for n in 1..=25 {
            db.save_board(&save(&id, 1 + n, scene(3)), 1001 + 600 * n).unwrap();
        }
        let all = reasons(&db, &id);
        assert_eq!(all.iter().filter(|r| **r == Reason::Auto).count(), 20);
        assert_eq!(all.last(), Some(&Reason::Shrunk));
        assert_eq!(all.len(), 21);

        let day_two = 2 * 86_400;
        for n in 1..=25 {
            db.save_board(&save(&id, 26 + n, scene(3)), day_two + 600 * n).unwrap();
        }
        let autos: Vec<_> = db.board_versions(&id).unwrap().into_iter().filter(|v| v.reason == Reason::Auto).collect();
        assert_eq!(autos.len(), 21);
        assert_eq!(autos.last().unwrap().kept_at, 1001 + 600 * 25);
    }

    #[test]
    fn going_back_keeps_the_present_drawing() {
        let (_dir, mut db, id) = library();
        let mut all: Vec<_> = (0..11).map(|i| json!({ "id": format!("r{i}"), "type": "rectangle" })).collect();
        all.push(json!({ "id": "p", "type": "image", "fileId": "a" }));
        let first = json!({ "elements": all }).to_string();
        db.save_board(&SaveBoard { new_files: vec![picture("a")], ..save(&id, 0, first.clone()) }, 1000).unwrap();
        db.save_board(&save(&id, 1, scene(1)), 1001).unwrap();
        assert_eq!(reasons(&db, &id), [Reason::Shrunk]);
        let shrunk = db.board_versions(&id).unwrap()[0].id.clone();
        let board = db.restore_board_version(&id, &shrunk, 1002).unwrap();
        assert_eq!((board.scene, board.files, board.version), (first, vec![picture("a")], 3));
        assert_eq!(reasons(&db, &id), [Reason::BeforeRestore, Reason::Shrunk]);

        db.save_board(&save(&id, 3, scene(0)), 1003).unwrap();
        let before = reasons(&db, &id);
        assert_eq!(db.restore_board_version(&id, &shrunk, 1004).unwrap().version, 5);
        assert_eq!(reasons(&db, &id), before);

        let other = db.add_board("Other", 1).unwrap().id;
        assert!(matches!(db.restore_board_version(&other, &shrunk, 1005), Err(Error::NotFound("version"))));
    }

    #[test]
    fn the_time_since_the_last_earlier_version_is_counted_from_the_one_kept_last() {
        let (_dir, mut db, id) = library();
        // The clock is set back after the second save and forward again after the third. The fourth is far from
        // the version kept last, and 100 seconds from the one with the latest time.
        for (version, now) in (0..).zip([100_000, 100_600, 20_000, 100_700]) {
            db.save_board(&save(&id, version, scene(1)), now).unwrap();
        }
        let kept: Vec<_> = db.board_versions(&id).unwrap().iter().map(|v| v.kept_at).collect();
        assert_eq!(kept, [100_700, 20_000, 100_600]);
    }

    #[test]
    fn going_back_removes_a_picture_that_nothing_shows() {
        let (_dir, mut db, id) = library();
        db.save_board(&save(&id, 0, scene(12)), 1000).unwrap();
        db.save_board(&save(&id, 1, scene(2)), 1001).unwrap();
        let shrunk = db.board_versions(&id).unwrap()[0].id.clone();
        // No call of the public functions leaves such a picture behind, so this one is put there by hand.
        db.conn
            .execute(
                "INSERT INTO board_files (board_id, file_id, mime, created_at, data_url)
                 VALUES (?1, 'loose', 'image/png', 1000, 'data:image/png;base64,AAAA')",
                [&id],
            )
            .unwrap();
        db.restore_board_version(&id, &shrunk, 1002).unwrap();
        let pictures: i64 = db.conn.query_row("SELECT count(*) FROM board_files", [], |row| row.get(0)).unwrap();
        assert_eq!(pictures, 0);
    }
}
