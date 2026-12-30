//! The list of boards, their names, and one board.

use rusqlite::{Connection, OptionalExtension, Row, params};
use serde::Serialize;

use crate::saving::stored_files;
use crate::{AttemptAt, BoardFile, Db, Error, Result};

/// The longest name, in characters.
const NAME_LIMIT: usize = 200;

/// The ground of a dark board, as the screen has it in `LOOKS` (src/pieces/look.ts).
const DARK_GROUND: &str = "#121212";

/// A board as the lists show it.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct BoardSummary {
    pub id: String,
    pub title: String,
    pub version: i64,
    /// How many elements of the drawing are not erased.
    pub elements: i64,
    /// When it was last worked on: when the drawing changed, or later than that the document of an attempt. A new name does
    /// not count. The column of this name is about the drawing alone: its earlier versions are timed by it.
    pub updated_at: i64,
    /// Set while it is in the Trash.
    pub deleted_at: Option<i64>,
    /// Set when it is an attempt at a question.
    pub attempt: Option<AttemptAt>,
}

/// One board, with the pictures that its drawing shows.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Board {
    pub id: String,
    pub title: String,
    pub version: i64,
    /// Excalidraw's JSON without the pictures. For a board that was never drawn on it is empty, which means a white ground, or
    /// has nothing but a dark ground.
    pub scene: String,
    pub files: Vec<BoardFile>,
}

/// The name as it is kept: without the spaces around it, not empty and not too long.
fn checked_name(title: &str) -> Result<&str> {
    let title = title.trim();
    if title.is_empty() {
        return Err(Error::Invalid("A board needs a name.".into()));
    }
    if title.chars().count() > NAME_LIMIT {
        return Err(Error::Invalid(format!("A name can have at most {NAME_LIMIT} characters.")));
    }
    Ok(title)
}

/// The outcome of a statement that names one board, from the count of rows it changed: none means
/// that the board is not there.
pub(crate) fn found(rows: usize) -> Result<()> {
    if rows == 0 { Err(Error::NotFound("board")) } else { Ok(()) }
}

/// Reads the columns in the order in which [`Db::summaries`] asks for them.
fn summary(row: &Row<'_>) -> rusqlite::Result<BoardSummary> {
    let (title, stage): (Option<String>, Option<u8>) = (row.get(6)?, row.get(7)?);
    let finished = row.get::<_, Option<bool>>(8)?.unwrap_or_default();
    Ok(BoardSummary {
        id: row.get(0)?,
        title: row.get(1)?,
        version: row.get(2)?,
        elements: row.get(3)?,
        updated_at: row.get(4)?,
        deleted_at: row.get(5)?,
        attempt: title.zip(stage).map(|(title, stage)| AttemptAt { title, stage, finished }),
    })
}

/// The scene that a new board begins with: the ground that the learner chose for new boards is written into it, so that another
/// choice later changes no board that is there. A choice that cannot be read is no reason to refuse a board: it is white then.
fn first_scene(conn: &Connection) -> String {
    let chosen = conn.query_row("SELECT value FROM settings WHERE key = 'board'", [], |row| row.get::<_, String>(0));
    if chosen.is_ok_and(|look| look == "dark") {
        format!(r#"{{"type":"excalidraw","version":2,"elements":[],"appState":{{"viewBackgroundColor":"{DARK_GROUND}"}}}}"#)
    } else {
        String::new()
    }
}

/// Writes the row of a new board, for [`Db::add_board`] and for what adds a board and more in one transaction.
pub(crate) fn new_board(conn: &Connection, title: &str, now: i64) -> Result<BoardSummary> {
    let title = checked_name(title)?;
    let id = uuid::Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO boards (id, title, scene, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)",
        params![id, title, first_scene(conn), now],
    )?;
    // The table gives a new board the version 0 and no elements.
    Ok(BoardSummary { id, title: title.into(), version: 0, elements: 0, updated_at: now, deleted_at: None, attempt: None })
}

impl Db {
    /// The boards that `rest` of the query picks and orders. `rest` is `'static`, so that only text
    /// written in this crate, never something a caller was given, can become part of a query.
    pub(crate) fn summaries(&self, rest: &'static str) -> Result<Vec<BoardSummary>> {
        // Subselects and not a join: `rest` orders by a bare `rowid`, which has to be that of the board. It can also order by
        // `last_worked_at`, as `Db::going` does for "Continue".
        let query = format!(
            "SELECT id, title, version, elements,
                    max(updated_at, ifnull((SELECT attempts.worked_at FROM attempts WHERE attempts.board_id = boards.id), updated_at))
                        AS last_worked_at,
                    deleted_at,
                    (SELECT attempts.title FROM attempts WHERE attempts.board_id = boards.id),
                    (SELECT attempts.stage FROM attempts WHERE attempts.board_id = boards.id),
                    (SELECT attempts.finished_at IS NOT NULL FROM attempts WHERE attempts.board_id = boards.id)
             FROM boards {rest}"
        );
        let boards = self.conn.prepare(&query)?.query_map([], summary)?.collect::<rusqlite::Result<_>>()?;
        Ok(boards)
    }

    /// The boards that are not in the Trash, the one that was worked on last first.
    ///
    /// # Errors
    ///
    /// [`Error::Db`] when the library cannot be read.
    pub fn boards(&self) -> Result<Vec<BoardSummary>> {
        // Two boards can have been worked on in the same second: the rowid then puts the newer one first.
        self.summaries("WHERE deleted_at IS NULL ORDER BY last_worked_at DESC, rowid DESC")
    }

    /// Adds a board without a drawing, made at `now`. Its name is `title` without the spaces around it.
    ///
    /// # Errors
    ///
    /// [`Error::Invalid`] when the name is empty or longer than 200 characters, and [`Error::Db`] when
    /// the library cannot be written.
    pub fn add_board(&mut self, title: &str, now: i64) -> Result<BoardSummary> {
        new_board(&self.conn, title, now)
    }

    /// Gives a board a new name, checked as [`Db::add_board`] checks it. A new name is no change of the
    /// drawing, so its time stays and the board keeps its place in the list. A board in the Trash
    /// can be renamed too.
    ///
    /// # Errors
    ///
    /// [`Error::Invalid`] when the name is empty or longer than 200 characters, [`Error::NotFound`] when
    /// no board has this id, and [`Error::Db`] when the library cannot be written.
    pub fn rename_board(&mut self, id: &str, title: &str) -> Result<()> {
        let title = checked_name(title)?;
        found(self.conn.execute("UPDATE boards SET title = ?2 WHERE id = ?1", params![id, title])?)
    }

    /// One board with its drawing and the pictures that the drawing shows, also a board in the Trash.
    ///
    /// The scene is given as it is stored, also when it cannot be read as a drawing: then every picture
    /// of the board comes with it, and the screen is what says that it cannot be shown.
    ///
    /// # Errors
    ///
    /// [`Error::NotFound`] when no board has this id, and [`Error::Db`] when the library cannot be read.
    pub fn board(&self, id: &str) -> Result<Board> {
        let mut board = self
            .conn
            .query_row("SELECT id, title, version, scene FROM boards WHERE id = ?1", [id], |row| {
                Ok(Board { id: row.get(0)?, title: row.get(1)?, version: row.get(2)?, scene: row.get(3)?, files: Vec::new() })
            })
            .optional()?
            .ok_or(Error::NotFound("board"))?;
        let shown = stored_files(&self.conn, id, &board.scene)?;
        // The ids come first and each picture is read by its id, so that those which only earlier
        // versions show, megabytes each, are never read.
        let stored: Vec<String> = self
            .conn
            .prepare("SELECT file_id FROM board_files WHERE board_id = ?1 ORDER BY created_at, file_id")?
            .query_map([id], |row| row.get(0))?
            .collect::<rusqlite::Result<_>>()?;
        let mut picture = self.conn.prepare("SELECT mime, data_url FROM board_files WHERE board_id = ?1 AND file_id = ?2")?;
        for file_id in stored.into_iter().filter(|file_id| shown.contains(file_id)) {
            let (mime, data_url) = picture.query_row([id, &file_id], |row| Ok((row.get(0)?, row.get(1)?)))?;
            board.files.push(BoardFile { file_id, mime, data_url });
        }
        Ok(board)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn library() -> (tempfile::TempDir, Db) {
        let dir = tempfile::tempdir().unwrap();
        let db = Db::open(&dir.path().join("bob.db")).unwrap();
        (dir, db)
    }

    /// The ground of a board as the screen reads it. Nothing stands for a scene without one, which is white.
    fn ground(db: &Db, id: &str) -> Option<String> {
        let scene = db.board(id).unwrap().scene;
        let read: serde_json::Value = if scene.is_empty() { return None } else { serde_json::from_str(&scene).unwrap() };
        assert_eq!(read["elements"], serde_json::json!([]));
        Some(read["appState"]["viewBackgroundColor"].as_str().unwrap().to_owned())
    }

    /// One of the learner's own and an attempt at a question.
    fn two_new(db: &mut Db) -> [String; 2] {
        [db.add_board("Own", 1).unwrap().id, db.start_challenge("url-shortener", 1).unwrap().id]
    }

    #[test]
    fn a_new_board_has_the_ground_that_the_setting_says_and_keeps_it() {
        let (_dir, mut db) = library();
        let white = two_new(&mut db);
        db.change_setting("board", "dark").unwrap();
        let dark = two_new(&mut db);
        db.change_setting("board", "light").unwrap();
        let last = two_new(&mut db);
        for id in white.iter().chain(&last) {
            assert_eq!(ground(&db, id), None);
        }
        for id in &dark {
            assert_eq!(ground(&db, id).as_deref(), Some(DARK_GROUND));
        }
        // It is there from the start, and still nobody has drawn on it.
        let board = db.boards().unwrap().into_iter().find(|board| board.id == dark[0]).unwrap();
        assert_eq!((board.version, board.elements), (0, 0));
    }

    #[test]
    fn a_ground_that_is_no_choice_or_cannot_be_read_is_white() {
        let (_dir, mut db) = library();
        for spoils in ["INSERT INTO settings (key, value) VALUES ('board', 'blue')", "DROP TABLE settings"] {
            db.conn.execute_batch(spoils).unwrap();
            for id in two_new(&mut db) {
                assert_eq!(ground(&db, &id), None, "{spoils}");
            }
        }
    }

    #[test]
    fn the_screen_has_the_same_dark_ground() {
        let file = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../src/pieces/look.ts");
        let page = std::fs::read_to_string(file).unwrap();
        assert!(page.contains(&format!("dark: {{ canvas: \"{DARK_GROUND}\"")));
    }

    #[test]
    fn names_are_trimmed_and_checked() {
        let (_dir, mut db) = library();
        assert_eq!(db.add_board("  Chat  ", 1).unwrap().title, "Chat");
        assert!(db.add_board(&"é".repeat(200), 1).is_ok());
        for bad in ["", "   ", &"a".repeat(201)] {
            assert!(matches!(db.add_board(bad, 1), Err(Error::Invalid(_))));
        }
    }

    #[test]
    fn the_last_changed_board_comes_first_and_a_new_name_changes_no_order() {
        let (_dir, mut db) = library();
        let first = db.add_board("First", 1).unwrap();
        db.add_board("Second", 2).unwrap();
        db.rename_board(&first.id, "Renamed").unwrap();
        let titles: Vec<_> = db.boards().unwrap().into_iter().map(|b| b.title).collect();
        assert_eq!(titles, ["Second", "Renamed"]);
        assert!(matches!(db.rename_board("nobody", "X"), Err(Error::NotFound("board"))));
    }

    #[test]
    fn the_list_goes_by_time_and_then_by_which_was_added_later() {
        let (_dir, mut db) = library();
        for (title, now) in [("At 3", 3), ("At 1", 1), ("At 2", 2), ("At 2, added later", 2)] {
            db.add_board(title, now).unwrap();
        }
        let titles: Vec<_> = db.boards().unwrap().into_iter().map(|b| b.title).collect();
        assert_eq!(titles, ["At 3", "At 2, added later", "At 2", "At 1"]);
    }

    #[test]
    fn the_stored_name_is_trimmed_and_a_refused_name_changes_nothing() {
        let (_dir, mut db) = library();
        let id = db.add_board("  Chat  ", 1).unwrap().id;
        assert_eq!(db.boards().unwrap()[0].title, "Chat");
        db.rename_board(&id, "  X  ").unwrap();
        assert_eq!(db.boards().unwrap()[0].title, "X");
        for bad in ["", "   ", &"a".repeat(201)] {
            assert!(matches!(db.rename_board(&id, bad), Err(Error::Invalid(_))));
            assert_eq!(db.boards().unwrap()[0].title, "X");
        }
        db.rename_board(&id, &"a".repeat(200)).unwrap();
        assert_eq!(db.boards().unwrap()[0].title, "a".repeat(200));
    }
}
