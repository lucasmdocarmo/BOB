//! Opening the library file, its tables, and the version of the tables.

use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use rusqlite::{Connection, ErrorCode, TransactionBehavior};

use crate::{Error, Result};

/// Each one runs once, in this order. `PRAGMA user_version` counts those applied, so one that has run
/// on somebody's computer never changes: a change to the tables is a new entry at the end.
///
/// Foreign keys are on while they run, so `DROP TABLE` also deletes the rows that point to the table, and says nothing of
/// it. Nobody may build a table anew that way to which others point: `boards`, `board_versions`, `icon_packs` and
/// `attempts`. The versions of the drawings with their pictures, the chats, the icons or the answers would be gone.
///
/// Migration 5 does build `attempts` anew, in the one safe way with foreign keys on: the new table and new tables of
/// those that point to it are made and filled first, the old ones that point to it are dropped before it is, and SQLite
/// follows the renaming in the references.
///
/// Where such a table has to be built anew, `Db::open` must switch foreign keys off before the transaction of that
/// migration begins, and on again after it. `PRAGMA foreign_keys` in the text of a migration does nothing, because it is
/// ignored inside a transaction.
const MIGRATIONS: &[&str] = &[
    "
CREATE TABLE boards (
    id         TEXT PRIMARY KEY NOT NULL,
    title      TEXT NOT NULL,
    version    INTEGER NOT NULL DEFAULT 0,
    elements   INTEGER NOT NULL DEFAULT 0,   -- those not erased, so that lists need not read the scene
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER,                      -- set while it is in the Trash
    scene      TEXT NOT NULL DEFAULT ''
) STRICT;
CREATE TABLE board_files (
    board_id   TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    file_id    TEXT NOT NULL,
    mime       TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    data_url   TEXT NOT NULL,
    PRIMARY KEY (board_id, file_id)
) STRICT;
CREATE TABLE board_versions (
    seq        INTEGER PRIMARY KEY,          -- the order in which they were kept
    id         TEXT NOT NULL UNIQUE,
    board_id   TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    reason     TEXT NOT NULL CHECK (reason IN ('auto', 'shrunk', 'replaced', 'set_aside', 'before_restore')),
    elements   INTEGER NOT NULL,
    drawn_at   INTEGER NOT NULL,
    kept_at    INTEGER NOT NULL,
    scene      TEXT NOT NULL
) STRICT;
CREATE INDEX board_versions_by_board ON board_versions(board_id, seq);
CREATE TABLE board_version_files (
    version_id TEXT NOT NULL REFERENCES board_versions(id) ON DELETE CASCADE,
    file_id    TEXT NOT NULL,
    PRIMARY KEY (version_id, file_id)
) STRICT, WITHOUT ROWID;
",
    "
CREATE TABLE icon_packs (
    id       TEXT PRIMARY KEY NOT NULL,
    added_at INTEGER NOT NULL
) STRICT;
CREATE TABLE pack_icons (
    pack_id TEXT NOT NULL REFERENCES icon_packs(id) ON DELETE CASCADE,
    id      TEXT NOT NULL,                   -- two packs of one maker can share it
    name    TEXT NOT NULL,
    svg     TEXT NOT NULL,
    PRIMARY KEY (pack_id, id)
) STRICT;
",
    "
CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL) STRICT;
CREATE TABLE requests (day TEXT PRIMARY KEY NOT NULL, count INTEGER NOT NULL) STRICT; -- the learner's own day
CREATE TABLE chat_messages (
    seq        INTEGER PRIMARY KEY,
    id         TEXT NOT NULL UNIQUE,
    board_id   TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    role       TEXT NOT NULL CHECK (role IN ('learner', 'claude')),
    mode       TEXT NOT NULL CHECK (mode IN ('coach', 'tell')),
    text       TEXT NOT NULL,
    parts      TEXT NOT NULL DEFAULT '{}',
    ended      TEXT NOT NULL CHECK (ended IN ('whole', 'stopped', 'cut')),
    proposal   TEXT,
    state      TEXT CHECK (state IN ('open', 'applied', 'discarded')),
    created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX chat_by_board ON chat_messages(board_id, seq);
",
    "
CREATE TABLE challenges (id TEXT PRIMARY KEY NOT NULL, content TEXT NOT NULL, created_at INTEGER NOT NULL) STRICT; -- the learner's own
CREATE TABLE attempts (
    board_id     TEXT PRIMARY KEY NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    challenge_id TEXT NOT NULL,                -- no reference: the question may be gone
    title        TEXT NOT NULL,
    challenge    TEXT NOT NULL,                -- as it was at the start
    stage        INTEGER NOT NULL DEFAULT 1 CHECK (stage BETWEEN 1 AND 7),
    mode         TEXT NOT NULL DEFAULT 'coach' CHECK (mode IN ('coach', 'tell')),
    worked_at    INTEGER NOT NULL
) STRICT;
CREATE TABLE attempt_stages (
    board_id TEXT NOT NULL REFERENCES attempts(board_id) ON DELETE CASCADE,
    stage    INTEGER NOT NULL CHECK (stage BETWEEN 1 AND 7),
    text     TEXT NOT NULL DEFAULT '',
    version  INTEGER NOT NULL DEFAULT 0,
    ready    INTEGER CHECK (ready IN (0, 1)),  -- what the last review said
    PRIMARY KEY (board_id, stage)
) STRICT, WITHOUT ROWID;
ALTER TABLE chat_messages ADD COLUMN stage INTEGER CHECK (stage BETWEEN 1 AND 7);
ALTER TABLE chat_messages ADD COLUMN aim TEXT NOT NULL DEFAULT 'ask' CHECK (aim IN ('ask', 'review', 'solve', 'compare'));
ALTER TABLE chat_messages ADD COLUMN ready INTEGER CHECK (ready IN (0, 1));
",
    // Nine stages in place of seven. A check cannot be changed, so the three tables are built anew. The stages are numbered
    // as `challenge::NOW` says, and the two that are new get an empty answer: without its row nothing could be saved there.
    // The answers point to the new table of the attempts before the old one goes, which would take them with it, and
    // SQLite follows the new names in that reference. The rowid tells which of two attempts was started later.
    // What a button wrote into the chat has the old number and name of a stage, and goes to Claude with every question: it
    // gets those of now. The aim tells it from the same words that a learner typed, and a guess after it stays as it is.
    // The mode is not copied: Claude answers one way. A setting "mode" stays where it is, and nothing reads it.
    "
CREATE TABLE attempts_new (
    board_id     TEXT PRIMARY KEY NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    challenge_id TEXT NOT NULL,                -- no reference: the question may be gone
    title        TEXT NOT NULL,
    challenge    TEXT NOT NULL,                -- as it was at the start
    stage        INTEGER NOT NULL DEFAULT 1 CHECK (stage BETWEEN 1 AND 9),
    worked_at    INTEGER NOT NULL
) STRICT;
CREATE TABLE attempt_stages_new (
    board_id TEXT NOT NULL REFERENCES attempts_new(board_id) ON DELETE CASCADE,
    stage    INTEGER NOT NULL CHECK (stage BETWEEN 1 AND 9),
    text     TEXT NOT NULL DEFAULT '',
    version  INTEGER NOT NULL DEFAULT 0,
    ready    INTEGER CHECK (ready IN (0, 1)),  -- what the last review said
    PRIMARY KEY (board_id, stage)
) STRICT, WITHOUT ROWID;
CREATE TABLE chat_messages_new (
    seq        INTEGER PRIMARY KEY,
    id         TEXT NOT NULL UNIQUE,
    board_id   TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    role       TEXT NOT NULL CHECK (role IN ('learner', 'claude')),
    text       TEXT NOT NULL,
    parts      TEXT NOT NULL DEFAULT '{}',
    ended      TEXT NOT NULL CHECK (ended IN ('whole', 'stopped', 'cut')),
    proposal   TEXT,
    state      TEXT CHECK (state IN ('open', 'applied', 'discarded')),
    created_at INTEGER NOT NULL,
    stage      INTEGER CHECK (stage BETWEEN 1 AND 9),
    aim        TEXT NOT NULL DEFAULT 'ask' CHECK (aim IN ('ask', 'review', 'solve', 'compare')),
    ready      INTEGER CHECK (ready IN (0, 1)),
    odd        INTEGER NOT NULL DEFAULT 0 CHECK (odd IN (0, 1))
) STRICT;
INSERT INTO attempts_new (rowid, board_id, challenge_id, title, challenge, stage, worked_at)
    SELECT rowid, board_id, challenge_id, title, challenge,
           CASE stage WHEN 3 THEN 4 WHEN 4 THEN 6 WHEN 5 THEN 8 WHEN 6 THEN 7 WHEN 7 THEN 9 ELSE stage END,
           worked_at
    FROM attempts;
INSERT INTO attempt_stages_new (board_id, stage, text, version, ready)
    SELECT board_id, CASE stage WHEN 3 THEN 4 WHEN 4 THEN 6 WHEN 5 THEN 8 WHEN 6 THEN 7 WHEN 7 THEN 9 ELSE stage END,
           text, version, ready
    FROM attempt_stages;
INSERT INTO attempt_stages_new (board_id, stage) SELECT board_id, 3 FROM attempts;
INSERT INTO attempt_stages_new (board_id, stage) SELECT board_id, 5 FROM attempts;
INSERT INTO chat_messages_new (seq, id, board_id, role, text, parts, ended, proposal, state, created_at, stage, aim, ready)
    SELECT seq, id, board_id, role, text, parts, ended, proposal, state, created_at,
           CASE stage WHEN 3 THEN 4 WHEN 4 THEN 6 WHEN 5 THEN 8 WHEN 6 THEN 7 WHEN 7 THEN 9 ELSE stage END,
           aim, ready
    FROM chat_messages;
WITH names (stage, was, now) AS (VALUES       -- `was` and `now`: the stage as the buttons wrote it into the chat
    (1, 'stage 1: Requirements',       'stage 1: Requirements'),
    (2, 'stage 2: Numbers',            'stage 2: Back of the envelope'),
    (4, 'stage 3: API and data',       'stage 4: API and interfaces'),
    (6, 'stage 4: High-level design',  'stage 6: System design'),
    (8, 'stage 5: Deep dives',         'stage 8: Deep dives'),
    (7, 'stage 6: Failure and growth', 'stage 7: Failures, security, growth and resilience'),
    (9, 'stage 7: Wrap-up',            'stage 9: Any questions?'))
UPDATE chat_messages_new AS said
    SET text = CASE aim WHEN 'review' THEN 'Submit ' || now ELSE 'Solve ' || now || substr(text, length('Solve ' || was) + 1) END
    FROM names
    WHERE role = 'learner' AND said.stage = names.stage AND (
        (aim = 'review' AND text = 'Finish ' || was) OR
        (aim = 'solve' AND (text = 'Solve ' || was OR instr(text, 'Solve ' || was || char(10) || 'My guess: ') = 1)));
DROP TABLE attempt_stages;
DROP TABLE attempts;
DROP TABLE chat_messages;
ALTER TABLE attempts_new RENAME TO attempts;
ALTER TABLE attempt_stages_new RENAME TO attempt_stages;
ALTER TABLE chat_messages_new RENAME TO chat_messages;
CREATE INDEX chat_by_board ON chat_messages(board_id, seq);
",
    // What a stage is told by, and the end of a question. Which stages BOB solved is read from the chat this once: later the
    // learner may clear it. What was judged before is not known, so `judged` and `compared` stay empty.
    "
ALTER TABLE attempt_stages ADD COLUMN solved INTEGER NOT NULL DEFAULT 0 CHECK (solved IN (0, 1));
ALTER TABLE attempt_stages ADD COLUMN judged TEXT;
ALTER TABLE attempts ADD COLUMN compared TEXT;
ALTER TABLE attempts ADD COLUMN finished_at INTEGER;
UPDATE attempt_stages SET solved = 1
    WHERE (board_id, stage) IN (SELECT board_id, stage FROM chat_messages WHERE aim = 'solve' AND state = 'applied');
",
    // The steps by which Claude taught a stage, the last ones of each. They stay when the chat is cleared.
    "
CREATE TABLE teachings (
    board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    stage    INTEGER NOT NULL CHECK (stage BETWEEN 1 AND 9),
    print    TEXT,                             -- of the work that was taught
    steps    TEXT NOT NULL,
    made_at  INTEGER NOT NULL,
    PRIMARY KEY (board_id, stage)
) STRICT;
",
];

/// "BOB1" in ASCII. It marks a file as a BOB library.
const APPLICATION_ID: i64 = 0x424F_4231;

/// How long a statement waits for a file that another program has locked. rusqlite's own timeout is five
/// seconds, as long as leaving a board waits for its last save, so with it the reason for a save that
/// failed would come too late.
const BUSY_TIMEOUT: Duration = Duration::from_secs(2);

/// The pause between two tries to switch a locked file to WAL mode.
const WAL_RETRY: Duration = Duration::from_millis(5);

/// How many migrations the file says were applied to it.
///
/// # Errors
///
/// [`Error::NewerLibrary`] when the number is not one that this BOB can have written.
fn applied_migrations(conn: &Connection) -> Result<i64> {
    let applied: i64 = conn.pragma_query_value(None, "user_version", |row| row.get(0))?;
    let known = usize::try_from(applied).is_ok_and(|count| count <= MIGRATIONS.len());
    if known { Ok(applied) } else { Err(Error::NewerLibrary) }
}

/// Puts the file in WAL mode, unless it is in it already.
///
/// The switch does not wait for a file that another opening holds, as other statements do: it answers
/// at once that the database is locked. So it is tried again, for as long as other statements would wait.
fn use_wal(conn: &Connection) -> Result<()> {
    let mode: String = conn.pragma_query_value(None, "journal_mode", |row| row.get(0))?;
    if mode.eq_ignore_ascii_case("wal") {
        return Ok(());
    }
    let begun = Instant::now();
    loop {
        match conn.pragma_update(None, "journal_mode", "WAL") {
            Err(rusqlite::Error::SqliteFailure(why, _))
                if why.code == ErrorCode::DatabaseBusy && begun.elapsed() < BUSY_TIMEOUT =>
            {
                std::thread::sleep(WAL_RETRY);
            }
            done => return Ok(done?),
        }
    }
}

/// Writes a whole copy of the library beside `file`, as it is before the tables change: `bob.before-7.db` for `bob.db`.
///
/// A copy that is there already is never written over: it may be all that is left of the learner's work from before an
/// earlier try. The next one is `bob.before-7-2.db`, and so on. A copy gets such a name only when it is whole and on the
/// drive: until then it is a file of its own, ending in `.part`, so one that was stopped halfway is in nobody's way.
fn keep_a_copy(conn: &Connection, file: &Path) -> Result<Option<PathBuf>> {
    let folder = file.parent().filter(|folder| !folder.as_os_str().is_empty()).unwrap_or(Path::new("."));
    let stem = file.file_stem().unwrap_or_default().to_string_lossy();
    let before = format!("{stem}.before-{}", MIGRATIONS.len());
    let part = folder.join(format!("{before}.{}.part", uuid::Uuid::new_v4()));
    let part_name = part.to_str().ok_or_else(|| Error::Invalid("BOB could not copy this library.".into()))?;
    let kept = conn.execute("VACUUM INTO ?1", [part_name]).map_err(Error::from).and_then(|_| {
        // Another BOB may have changed the tables before this copy was begun. That is no copy of what was here before.
        let held: i64 = Connection::open(&part)?.pragma_query_value(None, "user_version", |row| row.get(0))?;
        if usize::try_from(held) == Ok(MIGRATIONS.len()) {
            return Ok(None);
        }
        // Windows puts a file on the drive only through an opening that may write to it.
        std::fs::OpenOptions::new().write(true).open(&part)?.sync_all()?;
        give_a_name(&part, folder, &before, |from, to| std::fs::hard_link(from, to)).map(Some)
    });
    // Only a second name for the copy by now, or what is left of one that failed. When it stays it does no harm.
    clear_away(&part);
    let Some(kept) = kept? else { return Ok(None) };
    // The new name is in the folder, which the drive has to have too. Windows opens no folder as a file.
    #[cfg(unix)]
    std::fs::File::open(folder)?.sync_all()?;
    Ok(Some(kept))
}

/// Gives the whole copy in `part` the first of the names that no file has, and says which one it got.
fn give_a_name(part: &Path, folder: &Path, before: &str, link: impl Fn(&Path, &Path) -> std::io::Result<()>) -> Result<PathBuf> {
    // A link fails where the name is taken, also by another BOB a moment ago. A rename would write over it.
    let mut number = 1_u64;
    loop {
        let after = if number == 1 { String::new() } else { format!("-{number}") };
        let name = folder.join(format!("{before}{after}.db"));
        // Where the drive has no links, as with exFAT, the copy is moved to the name instead.
        let named = link(part, &name).or_else(|why| match why.kind() {
            ErrorKind::AlreadyExists => Err(why),
            _ => move_to_a_free_name(part, &name),
        });
        match named {
            Err(why) if why.kind() == ErrorKind::AlreadyExists => number += 1,
            done => {
                done?;
                return Ok(name);
            }
        }
    }
}

/// Moves `part` to a name that no file has.
///
/// A move writes over what is there, so the name is claimed first, with an empty file of this BOB's own. A BOB that is
/// stopped between the two leaves that empty file and never half a copy.
fn move_to_a_free_name(part: &Path, name: &Path) -> std::io::Result<()> {
    // Closed at once: Windows moves nothing over a file that is open.
    drop(std::fs::OpenOptions::new().write(true).create_new(true).open(name)?);
    let moved = std::fs::rename(part, name);
    if moved.is_err() {
        let _ = std::fs::remove_file(name);
    }
    moved
}

/// Removes what a copy was written in, and the journal that SQLite can leave beside it when it fails.
fn clear_away(part: &Path) {
    let mut journal = part.as_os_str().to_owned();
    journal.push("-journal");
    for left in [part, Path::new(&journal)] {
        let _ = std::fs::remove_file(left);
    }
}

/// The open library: one SQLite file.
#[derive(Debug)]
pub struct Db {
    pub(crate) conn: Connection,
}

impl Db {
    /// Opens the library in `file`. Its folder, the file and the tables are made where they are missing.
    ///
    /// A file that is no library of this BOB is left as it was. One whose tables have to change is copied first, and
    /// without its copy it is not changed.
    ///
    /// # Errors
    ///
    /// - [`Error::Io`] when the folder cannot be made.
    /// - [`Error::Db`] when SQLite cannot open, read or write the file, for example because it is no database.
    /// - [`Error::Invalid`] when the file is the database of another program.
    /// - [`Error::NewerLibrary`] when a newer BOB made the tables.
    pub fn open(file: &Path) -> Result<Db> {
        if let Some(folder) = file.parent() {
            std::fs::create_dir_all(folder)?;
        }
        let mut conn = Connection::open(file)?;
        conn.busy_timeout(BUSY_TIMEOUT)?;

        // The checks only read. Everything after them writes to the file, `journal_mode` included,
        // and a file that is not ours has to stay as it was.
        let entries: i64 = conn.query_row("SELECT count(*) FROM sqlite_schema", [], |row| row.get(0))?;
        let mark: i64 = conn.pragma_query_value(None, "application_id", |row| row.get(0))?;
        // A new file has no mark yet, so the mark counts only where the file holds something.
        if entries > 0 && mark != APPLICATION_ID {
            return Err(Error::Invalid("This file is not a BOB library.".into()));
        }
        let applied = usize::try_from(applied_migrations(&conn)?).map_err(|_| Error::NewerLibrary)?;

        conn.pragma_update(None, "foreign_keys", true)?;
        // On a Mac a plain sync leaves what was written in the drive's own cache. A checkpoint moves the
        // drawings from the write-ahead log into the file, and the log may start again after it, so there
        // the drive itself has to write: a power cut could otherwise leave the file without those pages.
        conn.pragma_update(None, "checkpoint_fullfsync", true)?;
        use_wal(&conn)?;
        // A new file has nothing to lose.
        let copy = if (1..MIGRATIONS.len()).contains(&applied) { keep_a_copy(&conn, file)? } else { None };
        if let Err(why) = migrate(&mut conn, applied) {
            // While no migration has gone through, the library is what was copied. A copy more at every start would
            // fill the drive. Only this opening's own copy goes, and where the number cannot be read it stays.
            let unchanged = applied_migrations(&conn).is_ok_and(|now| usize::try_from(now) == Ok(applied));
            if let Some(copy) = copy.filter(|_| unchanged) {
                let _ = std::fs::remove_file(copy);
            }
            return Err(why);
        }
        Ok(Db { conn })
    }
}

/// Runs the migrations that the file does not have yet, after the `applied` ones that it has.
fn migrate(conn: &mut Connection, applied: usize) -> Result<()> {
    for (number, migration) in (1_i64..).zip(MIGRATIONS).skip(applied) {
        // One transaction holds the tables, their number and the mark, so the file is never between two
        // versions. It takes the write lock at its start, and the number is read again under that lock:
        // another program that opened the library at the same moment may have run this one by now.
        let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        if applied_migrations(&tx)? >= number {
            continue;
        }
        tx.execute_batch(migration)?;
        tx.pragma_update(None, "application_id", APPLICATION_ID)?;
        tx.pragma_update(None, "user_version", number)?;
        tx.commit()?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use zip::CompressionMethod;

    use crate::challenge::{NOW, sample};
    use crate::packs::packed;
    use crate::saving::drawing::{picture, save, scene, stored_rows, with_picture};
    use crate::{Answer, SaveBoard};

    /// A library as the first BOB left it, with one board that shows a picture and has an earlier version.
    fn library_of_the_first_bob(file: &Path) -> (Db, String) {
        let conn = Connection::open(file).unwrap();
        conn.pragma_update(None, "foreign_keys", true).unwrap();
        conn.pragma_update(None, "journal_mode", "WAL").unwrap();
        conn.execute_batch(MIGRATIONS[0]).unwrap();
        conn.pragma_update(None, "application_id", APPLICATION_ID).unwrap();
        conn.pragma_update(None, "user_version", 1).unwrap();
        let mut db = Db { conn };
        let id = db.add_board("Chat", 1000).unwrap().id;
        db.save_board(&save(&id, 0, scene(12)), 1000).unwrap();
        db.save_board(&SaveBoard { new_files: vec![picture("a")], ..save(&id, 1, with_picture("a")) }, 1600).unwrap();
        assert_eq!(stored_rows(&db), [1, 1, 1, 0]);
        (db, id)
    }

    /// Every row that `query` gives, as text, with the table that it is of.
    fn rows_of(seen: &Connection, table: &str, query: &str) -> Vec<String> {
        let mut all = seen.prepare(query).unwrap();
        let columns = all.column_count();
        let mut found = all.query([]).unwrap();
        let mut rows = Vec::new();
        while let Some(row) = found.next().unwrap() {
            let values: Vec<rusqlite::types::Value> = (0..columns).map(|column| row.get(column).unwrap()).collect();
            rows.push(format!("{table} {values:?}"));
        }
        rows
    }

    /// Everything that the library says about its one board: its row, the drawing with its picture, and the
    /// earlier version with its drawing. The row and not the list: the list also looks into tables that an older
    /// library does not have.
    fn everything_about(db: &Db, id: &str) -> impl PartialEq + std::fmt::Debug + use<> {
        let versions = db.board_versions(id).unwrap();
        let earlier = db.board_version(id, &versions[0].id).unwrap();
        let row = rows_of(&db.conn, "boards", "SELECT * FROM boards");
        (row, db.board(id).unwrap(), versions, earlier, stored_rows(db))
    }

    /// The new library lists the one board of the old one as before, and it is no attempt.
    fn assert_listed(db: &Db, id: &str) {
        let listed: Vec<_> =
            db.boards().unwrap().into_iter().map(|b| (b.id, b.title, b.version, b.elements, b.attempt)).collect();
        assert_eq!(listed, [(id.to_string(), "Chat".to_string(), 2, 1, None)]);
    }

    /// How many tables the file has, and how many migrations it says were applied.
    fn tables_and_number(file: &Path) -> (i64, i64) {
        let seen = Connection::open(file).unwrap();
        let tables = seen.query_row("SELECT count(*) FROM sqlite_schema WHERE type = 'table'", [], |row| row.get(0)).unwrap();
        (tables, seen.pragma_query_value(None, "user_version", |row| row.get(0)).unwrap())
    }

    #[test]
    fn a_library_of_the_first_bob_gets_the_new_tables_and_keeps_everything() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        let (old, id) = library_of_the_first_bob(&file);
        let before = everything_about(&old, &id);
        drop(old);
        assert_eq!(tables_and_number(&file), (4, 1));
        // The second opening finds them there.
        for _ in 0..2 {
            let new = Db::open(&file).unwrap();
            assert_eq!(everything_about(&new, &id), before);
            assert_listed(&new, &id);
            assert_eq!(tables_and_number(&file), (13, 7));
        }
    }

    #[test]
    fn when_the_new_tables_cannot_be_made_the_library_of_the_first_bob_stays_as_it_was() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        let (old, id) = library_of_the_first_bob(&file);
        let before = everything_about(&old, &id);
        // The second of the two new tables is in the way of itself.
        old.conn.execute_batch("CREATE TABLE pack_icons (id TEXT)").unwrap();
        drop(old);
        assert!(matches!(Db::open(&file), Err(Error::Db(_))));
        assert_eq!(tables_and_number(&file), (5, 1));
        assert_eq!(everything_about(&Db { conn: Connection::open(&file).unwrap() }, &id), before);
    }

    /// Every row of the tables that the first two migrations made, as text.
    fn rows_of_the_last_bob(file: &Path) -> Vec<String> {
        let seen = Connection::open(file).unwrap();
        let tables = ["boards", "board_files", "board_versions", "board_version_files", "icon_packs", "pack_icons"];
        tables.iter().flat_map(|table| rows_of(&seen, table, &format!("SELECT * FROM {table} ORDER BY 1, 2"))).collect()
    }

    /// A library as the BOB before chats left it: a board with a picture and an earlier version, and an icon pack.
    fn library_of_the_last_bob(file: &Path) -> (Db, String) {
        let (mut db, id) = library_of_the_first_bob(file);
        db.conn.execute_batch(MIGRATIONS[1]).unwrap();
        db.conn.pragma_update(None, "user_version", 2).unwrap();
        let zip = file.with_extension("zip");
        std::fs::write(&zip, packed::zipped(&packed::azure(100), CompressionMethod::Deflated)).unwrap();
        db.put_icon_pack(crate::read_icon_pack(&zip).unwrap(), 1700).unwrap();
        (db, id)
    }

    #[test]
    fn the_library_of_the_last_bob_keeps_everything() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        let (old, id) = library_of_the_last_bob(&file);
        let before = (everything_about(&old, &id), old.icon_packs().unwrap(), old.pack_icons().unwrap());
        drop(old);
        assert_eq!(tables_and_number(&file), (6, 2));
        let rows = rows_of_the_last_bob(&file);
        assert!(rows.len() >= 7, "{rows:?}");
        for _ in 0..2 {
            let new = Db::open(&file).unwrap();
            assert_eq!((everything_about(&new, &id), new.icon_packs().unwrap(), new.pack_icons().unwrap()), before);
            assert_listed(&new, &id);
            assert_eq!(tables_and_number(&file), (13, 7));
            assert_eq!(rows_of_the_last_bob(&file), rows);
            assert_eq!(new.chat(&id).unwrap(), []);
        }
    }

    #[test]
    fn when_the_tables_of_the_chat_cannot_be_made_the_library_stays_as_it_was() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        let (old, _) = library_of_the_last_bob(&file);
        // The last of the three new tables is in the way of itself.
        old.conn.execute_batch("CREATE TABLE chat_messages (id TEXT)").unwrap();
        drop(old);
        let rows = rows_of_the_last_bob(&file);
        assert!(matches!(Db::open(&file), Err(Error::Db(_))));
        assert_eq!(tables_and_number(&file), (7, 2));
        assert_eq!(rows_of_the_last_bob(&file), rows);
    }

    /// A library as step 2 left it: also with settings, counted requests, a chat with an open proposal, and a board in the
    /// Trash with a picture. The rows are written out, because the functions that write them may know more columns by now.
    fn library_of_step_2(file: &Path) -> (Db, String) {
        let (db, id) = library_of_the_last_bob(file);
        db.conn.execute_batch(MIGRATIONS[2]).unwrap();
        db.conn.pragma_update(None, "user_version", 3).unwrap();
        db.conn
            .execute_batch(
                "INSERT INTO settings (key, value) VALUES ('mode', 'coach'), ('language', 'pt');
                 INSERT INTO requests (day, count) VALUES ('2026-12-25', 7);
                 INSERT INTO boards (id, title, version, elements, created_at, updated_at, deleted_at, scene)
                     VALUES ('gone', 'Old chat', 4, 1, 500, 600, 1700, '{\"elements\":[{\"type\":\"image\",\"fileId\":\"f9\"}]}');
                 INSERT INTO board_files (board_id, file_id, mime, created_at, data_url)
                     VALUES ('gone', 'f9', 'image/png', 500, 'data:image/png;base64,AAAA');",
            )
            .unwrap();
        let add = "INSERT INTO chat_messages (id, board_id, role, mode, text, parts, ended, proposal, state, created_at)
                   VALUES (?1, ?2, ?3, 'coach', ?4, ?5, ?6, ?7, ?8, 1800)";
        db.conn.execute(add, ("m1", &id, "learner", "What is slow?", "{}", "whole", None::<String>, None::<String>)).unwrap();
        let proposal = r#"{"edits":[{"do":"remove","of":"p3"}],"dropped":1}"#;
        db.conn
            .execute(add, ("m2", &id, "claude", "The [p3].", r#"{"p3":"r0"}"#, "stopped", Some(proposal), Some("open")))
            .unwrap();
        (db, id)
    }

    /// Every row of the tables that the third migration made, as it made them.
    fn rows_of_step_2(file: &Path) -> Vec<String> {
        let seen = Connection::open(file).unwrap();
        let messages = "SELECT seq, id, board_id, role, text, parts, ended, proposal, state, created_at
                        FROM chat_messages ORDER BY seq";
        [
            rows_of(&seen, "settings", "SELECT * FROM settings ORDER BY 1"),
            rows_of(&seen, "requests", "SELECT * FROM requests ORDER BY 1"),
            rows_of(&seen, "chat_messages", messages),
        ]
        .concat()
    }

    #[test]
    fn a_library_of_step_2_gets_the_new_tables_and_keeps_everything() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        let (old, id) = library_of_step_2(&file);
        let before = (everything_about(&old, &id), old.icon_packs().unwrap(), old.settings().unwrap());
        drop(old);
        assert_eq!(tables_and_number(&file), (9, 3));
        let rows = (rows_of_the_last_bob(&file), rows_of_step_2(&file));
        assert_eq!(rows.1.len(), 5, "{rows:?}");
        for _ in 0..2 {
            let new = Db::open(&file).unwrap();
            assert_eq!((everything_about(&new, &id), new.icon_packs().unwrap(), new.settings().unwrap()), before);
            assert_listed(&new, &id);
            assert_eq!(tables_and_number(&file), (13, 7));
            assert_eq!((rows_of_the_last_bob(&file), rows_of_step_2(&file)), rows);
            // The board in the Trash is there still, and only there.
            let gone = new.trashed_boards().unwrap();
            let gone: Vec<_> = gone.iter().map(|b| (b.title.as_str(), b.version, b.deleted_at, &b.attempt)).collect();
            assert_eq!(gone, [("Old chat", 4, Some(1700), &None)]);
            // An old message is about no stage, and was asked as every question was.
            let added = rows_of(&new.conn, "new", "SELECT stage, aim, ready FROM chat_messages");
            assert_eq!(added, [r#"new [Null, Text("ask"), Null]"#; 2]);
            let chat = new.chat(&id).unwrap();
            let words: Vec<_> = chat.iter().map(|message| message.text.as_str()).collect();
            assert_eq!(words, ["What is slow?", "The [p3]."]);
            assert_eq!((chat[1].parts["p3"].as_str(), chat[1].state), ("r0", Some(crate::ProposalState::Open)));
            assert!(new.challenges().unwrap().iter().all(|each| !each.own && each.going.is_none()));
            assert_eq!(new.attempt(&id).unwrap(), None);
        }
        // Changes that Claude proposed before can still be applied.
        let mut new = Db::open(&file).unwrap();
        new.settle_proposal("m2", crate::ProposalState::Applied).unwrap();
        // And the board can be put back, with its drawing and its picture.
        new.restore_board("gone").unwrap();
        let back = new.board("gone").unwrap();
        assert_eq!((back.version, back.files.len()), (4, 1), "{}", back.scene);
    }

    #[test]
    fn when_the_tables_of_the_attempts_cannot_be_made_the_library_stays_as_it_was() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        let (old, _) = library_of_step_2(&file);
        // The last of the three new columns is in the way of itself.
        old.conn.execute_batch("ALTER TABLE chat_messages ADD COLUMN ready INTEGER").unwrap();
        drop(old);
        let rows = (rows_of_the_last_bob(&file), rows_of_step_2(&file));
        assert!(matches!(Db::open(&file), Err(Error::Db(_))));
        assert_eq!(tables_and_number(&file), (9, 3));
        assert_eq!((rows_of_the_last_bob(&file), rows_of_step_2(&file)), rows);
        let columns = "SELECT count(*) FROM pragma_table_info('chat_messages') WHERE name IN ('stage', 'aim')";
        let left: i64 = Connection::open(&file).unwrap().query_row(columns, [], |row| row.get(0)).unwrap();
        assert_eq!(left, 0);
    }

    /// A library of the BOB before nine stages, with two attempts at a question of seven stages. The first one is on the
    /// board that has the drawing, with words, a verdict and two messages in every stage.
    fn library_of_seven_stages(file: &Path) -> (Db, String) {
        let (db, id) = library_of_step_2(file);
        db.conn.execute_batch(MIGRATIONS[3]).unwrap();
        db.conn.pragma_update(None, "user_version", 4).unwrap();
        let mut seven = sample();
        seven.stages.truncate(7);
        let content = serde_json::to_string(&seven).unwrap();
        db.conn
            .execute_batch("INSERT INTO boards (id, title, created_at, updated_at) VALUES ('second', 'Again', 900, 900);")
            .unwrap();
        // Which of the two was started later is told by the row alone.
        for (board, stage, mode) in [(id.as_str(), 5, "tell"), ("second", 3, "coach")] {
            db.conn
                .execute(
                    "INSERT INTO attempts (board_id, challenge_id, title, challenge, stage, mode, worked_at)
                     VALUES (?1, 'own', 'Parking garage', ?2, ?3, ?4, 2000)",
                    (board, &content, stage, mode),
                )
                .unwrap();
            for stage in 1..=7 {
                db.conn.execute("INSERT INTO attempt_stages (board_id, stage) VALUES (?1, ?2)", (board, stage)).unwrap();
            }
        }
        for stage in 1..=7 {
            db.conn
                .execute(
                    "UPDATE attempt_stages SET text = ?3, version = ?4, ready = ?5 WHERE board_id = ?1 AND stage = ?2",
                    (&id, stage, format!("  Words of {stage}\n- é "), stage + 10, stage % 2),
                )
                .unwrap();
            db.conn
                .execute(
                    "INSERT INTO chat_messages (id, board_id, role, mode, text, ended, created_at, stage, aim, ready)
                     VALUES (?1, ?2, 'claude', 'tell', ?3, 'whole', 1900, ?4, 'review', ?5)",
                    (format!("s{stage}"), &id, format!("Said of {stage}"), stage, stage % 2),
                )
                .unwrap();
        }
        (db, id)
    }

    /// Every row of the tables that migration 5 builds anew, but for the numbers of the stages.
    fn rows_of_the_work(file: &Path) -> Vec<String> {
        let seen = Connection::open(file).unwrap();
        let attempts = "SELECT rowid, board_id, challenge_id, title, challenge, worked_at FROM attempts ORDER BY rowid";
        let messages = "SELECT seq, id, board_id, role, text, parts, ended, proposal, state, created_at, aim, ready
                        FROM chat_messages ORDER BY seq";
        [rows_of(&seen, "attempts", attempts), rows_of(&seen, "chat_messages", messages)].concat()
    }

    #[test]
    fn an_old_attempt_keeps_every_word() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        let (old, id) = library_of_seven_stages(&file);
        drop(old);
        let work = rows_of_the_work(&file);
        let mut new = Db::open(&file).unwrap();
        assert_eq!(rows_of_the_work(&file), work);
        assert_eq!(tables_and_number(&file), (13, 7));
        let left = "SELECT count(*) FROM pragma_table_info(?1) WHERE name = 'mode'";
        for table in ["attempts", "chat_messages"] {
            let left: i64 = new.conn.query_row(left, [table], |row| row.get(0)).unwrap();
            assert_eq!(left, 0, "{table}");
        }
        assert_eq!(rows_of(&new.conn, "odd", "SELECT DISTINCT odd FROM chat_messages"), ["odd [Integer(0)]"]);

        let attempt = new.attempt(&id).unwrap().unwrap();
        // It was open in stage 5 of the seven, the deep dives.
        assert_eq!((attempt.stage, attempt.answers.len()), (8, 9));
        assert_eq!(attempt.challenge.stages.len(), 9);
        for (old, now) in (1_u8..).zip(NOW) {
            let answer = &attempt.answers[usize::from(now) - 1];
            let wanted = Answer {
                text: format!("  Words of {old}\n- é "),
                version: i64::from(old) + 10,
                ready: Some(old % 2 == 1),
                ..Answer::default()
            };
            assert_eq!(answer, &wanted, "{old} is {now}");
            assert_eq!(attempt.challenge.stages[usize::from(now) - 1].question, format!("What of stage {old}?"));
        }
        assert_eq!((&attempt.answers[2], &attempt.answers[4]), (&Answer::default(), &Answer::default()));
        let chat = new.chat(&id).unwrap();
        let stages: Vec<_> = chat.iter().map(|message| (message.text.clone(), message.stage)).collect();
        let said = (1_u8..).zip(NOW).map(|(old, now)| (format!("Said of {old}"), Some(now)));
        let before = ["What is slow?", "The [p3]."].map(|text| (text.to_string(), None));
        assert_eq!(stages, before.into_iter().chain(said).collect::<Vec<_>>());
        let other = new.attempt("second").unwrap().unwrap();
        assert_eq!((other.stage, other.answers.len()), (4, 9));
        // The two new stages can be written in.
        assert_eq!(new.save_answer(&id, 3, "Seats", 0, 5000).unwrap(), 1);
        assert_eq!(new.save_answer("second", 5, "A request", 0, 5000).unwrap(), 1);
        // The references are to the new tables: a board still takes its attempt, answers and chat with it.
        new.conn.execute("DELETE FROM boards", []).unwrap();
        for table in ["attempts", "attempt_stages", "chat_messages"] {
            let left: i64 = new.conn.query_row(&format!("SELECT count(*) FROM {table}"), [], |row| row.get(0)).unwrap();
            assert_eq!(left, 0, "{table}");
        }
    }

    /// The buttons wrote the number and the name of a stage into the chat, which goes to Claude with every question.
    #[test]
    fn what_a_button_wrote_in_the_chat_has_the_number_and_the_name_of_now() {
        const WERE: [&str; 7] =
            ["Requirements", "Numbers", "API and data", "High-level design", "Deep dives", "Failure and growth", "Wrap-up"];
        // Those of the BOB that brought migration 5. The names have changed since, and what stands in a chat stays.
        const THEN: [&str; 9] = [
            "Requirements",
            "Back of the envelope",
            "Core entities",
            "API and interfaces",
            "Data flow",
            "System design",
            "Failures, security, growth and resilience",
            "Deep dives",
            "Any questions?",
        ];
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        let (old, id) = library_of_seven_stages(&file);
        let mut wanted = Vec::new();
        let mut write = |role: &str, aim: &str, stage: u8, text: String, now: String| {
            let said = format!("t{}", wanted.len());
            old.conn
                .execute(
                    "INSERT INTO chat_messages (id, board_id, role, mode, text, ended, created_at, stage, aim)
                     VALUES (?1, ?2, ?3, 'coach', ?4, 'whole', 1950, ?5, ?6)",
                    (&said, &id, role, text, stage, aim),
                )
                .unwrap();
            wanted.push(now);
        };
        for (stage, was) in (1_u8..).zip(WERE) {
            let now = NOW[usize::from(stage) - 1];
            let named = format!("stage {now}: {}", THEN[usize::from(now) - 1]);
            let was = format!("stage {stage}: {was}");
            write("learner", "review", stage, format!("Finish {was}"), format!("Submit {named}"));
            write("learner", "solve", stage, format!("Solve {was}"), format!("Solve {named}"));
            // The guess is the learner's own, whatever stands in it.
            let guess = format!("\nMy guess: a cache\nFinish {was}");
            write("learner", "solve", stage, format!("Solve {was}{guess}"), format!("Solve {named}{guess}"));
        }
        // The learner's own words, those of Claude, and what is only nearly the text of a button.
        for (role, aim, stage, text) in [
            ("learner", "ask", 4, "Finish stage 4: High-level design"),
            ("learner", "review", 4, "Finish stage 4: High-level design please"),
            ("learner", "review", 4, "finish stage 4: High-level design"),
            ("learner", "review", 5, "Finish stage 4: High-level design"),
            ("learner", "solve", 4, "Solve stage 4: High-level design\nOr not"),
            ("claude", "review", 4, "Finish stage 4: High-level design"),
            ("learner", "compare", 7, "Compare my design with a strong answer"),
        ] {
            write(role, aim, stage, text.into(), text.into());
        }
        drop(old);
        for _ in 0..2 {
            let new = Db::open(&file).unwrap();
            let chat = new.chat(&id).unwrap();
            let texts: Vec<_> = chat.iter().filter(|message| message.id.starts_with('t')).map(|message| &message.text).collect();
            assert_eq!(texts, wanted.iter().collect::<Vec<_>>());
        }
        assert_eq!(
            all_rows(&dir.path().join("bob.before-7.db")).1.iter().filter(|row| row.contains("Finish stage 1: ")).count(),
            2
        );
    }

    #[test]
    fn the_board_of_an_old_attempt_is_untouched() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        let (old, id) = library_of_seven_stages(&file);
        let before = everything_about_the_first(&old, &id);
        drop(old);
        let rows = rows_of_the_last_bob(&file);
        let new = Db::open(&file).unwrap();
        assert_eq!(everything_about_the_first(&new, &id), before);
        assert_eq!(rows_of_the_last_bob(&file), rows);
    }

    /// As `everything_about`, where there is more than one board.
    fn everything_about_the_first(db: &Db, id: &str) -> impl PartialEq + std::fmt::Debug + use<> {
        let versions = db.board_versions(id).unwrap();
        let earlier = db.board_version(id, &versions[0].id).unwrap();
        (db.board(id).unwrap(), versions, earlier, stored_rows(db))
    }

    /// A library as the BOB of nine stages left it, with a solution in each state that one can have.
    fn library_of_nine_stages(file: &Path) -> (Db, String) {
        let (db, id) = library_of_seven_stages(file);
        db.conn.execute_batch(MIGRATIONS[4]).unwrap();
        db.conn.pragma_update(None, "user_version", 5).unwrap();
        let proposal = r#"{"edits":[{"do":"remove","of":"p3","why":""}],"dropped":0}"#;
        for (number, (board, role, stage, aim, state)) in [
            (id.as_str(), "claude", Some(6), "solve", Some("applied")),
            // Another one after it, which the learner did not take.
            (id.as_str(), "claude", Some(6), "solve", Some("discarded")),
            (id.as_str(), "claude", Some(7), "solve", Some("open")),
            (id.as_str(), "claude", Some(8), "solve", Some("discarded")),
            (id.as_str(), "claude", Some(3), "ask", Some("applied")),
            (id.as_str(), "claude", None, "ask", Some("applied")),
            (id.as_str(), "learner", Some(4), "solve", None),
            ("second", "claude", Some(2), "solve", Some("applied")),
        ]
        .into_iter()
        .enumerate()
        {
            db.conn
                .execute(
                    "INSERT INTO chat_messages (id, board_id, role, text, ended, proposal, state, created_at, stage, aim)
                     VALUES (?1, ?2, ?3, 'So.', 'whole', ?4, ?5, 2100, ?6, ?7)",
                    (format!("n{number}"), board, role, state.map(|_| proposal), state, stage, aim),
                )
                .unwrap();
        }
        (db, id)
    }

    /// Every row of the tables that migration 6 adds to, as they were before it.
    fn rows_of_nine_stages(file: &Path) -> Vec<String> {
        let seen = Connection::open(file).unwrap();
        let attempts = "SELECT rowid, board_id, challenge_id, title, challenge, stage, worked_at FROM attempts ORDER BY rowid";
        let stages = "SELECT board_id, stage, text, version, ready FROM attempt_stages ORDER BY 1, 2";
        [
            rows_of(&seen, "attempts", attempts),
            rows_of(&seen, "attempt_stages", stages),
            rows_of(&seen, "chat_messages", "SELECT * FROM chat_messages ORDER BY seq"),
        ]
        .concat()
    }

    #[test]
    fn a_library_of_nine_stages_knows_which_ones_bob_solved() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        let (old, id) = library_of_nine_stages(&file);
        let before = everything_about_the_first(&old, &id);
        drop(old);
        assert_eq!(tables_and_number(&file), (12, 5));
        let rows = (rows_of_the_last_bob(&file), rows_of_nine_stages(&file));
        for _ in 0..2 {
            let new = Db::open(&file).unwrap();
            assert_eq!(tables_and_number(&file), (13, 7));
            assert_eq!((rows_of_the_last_bob(&file), rows_of_nine_stages(&file)), rows);
            assert_eq!(everything_about_the_first(&new, &id), before);
            for (board, solved) in [(id.as_str(), 6), ("second", 2)] {
                let attempt = new.attempt(board).unwrap().unwrap();
                let marked: Vec<_> =
                    (1..).zip(&attempt.answers).filter(|(_, answer)| answer.solved).map(|(stage, _)| stage).collect();
                assert_eq!(marked, [solved], "{board}");
                // BOB cannot know what was judged, so each stage can be submitted once more.
                assert!(attempt.answers.iter().all(|answer| answer.judged.is_none()));
                assert_eq!((attempt.compared, attempt.finished_at), (None, None));
            }
        }
        let copy = dir.path().join("bob.before-7.db");
        assert_eq!(copies(dir.path()), ["bob.before-7.db"]);
        assert_eq!(tables_and_number(&copy), (12, 5));
        assert_eq!((rows_of_the_last_bob(&copy), rows_of_nine_stages(&copy)), rows);
    }

    #[test]
    fn when_a_column_cannot_be_added_the_library_of_nine_stages_stays_as_it_was() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        let (old, _) = library_of_nine_stages(&file);
        // The last of the four new columns is in the way of itself.
        old.conn.execute_batch("ALTER TABLE attempts ADD COLUMN finished_at INTEGER").unwrap();
        drop(old);
        let rows = rows_of_nine_stages(&file);
        assert!(matches!(Db::open(&file), Err(Error::Db(_))));
        assert_eq!(tables_and_number(&file), (12, 5));
        assert_eq!(rows_of_nine_stages(&file), rows);
        let columns = "SELECT count(*) FROM pragma_table_info('attempt_stages') WHERE name IN ('solved', 'judged')";
        let left: i64 = Connection::open(&file).unwrap().query_row(columns, [], |row| row.get(0)).unwrap();
        assert_eq!(left, 0);
    }

    /// A library as the BOB before the teaching left it: also with a stage that was judged, a comparison and a question that is
    /// finished.
    fn library_before_teaching(file: &Path) -> (Db, String) {
        let (db, id) = library_of_nine_stages(file);
        db.conn.execute_batch(MIGRATIONS[5]).unwrap();
        db.conn.pragma_update(None, "user_version", 6).unwrap();
        db.conn
            .execute_batch(
                "UPDATE attempt_stages SET ready = 1, judged = '6-1a2b3c' WHERE stage = 6;
                 UPDATE attempts SET compared = '9-1a2b3c', finished_at = 2200 WHERE board_id = 'second';",
            )
            .unwrap();
        (db, id)
    }

    /// Every row of every table that this library had before the teaching.
    fn rows_before_teaching(file: &Path) -> Vec<String> {
        let seen = Connection::open(file).unwrap();
        let mut rows = rows_of_the_last_bob(file);
        for table in ["settings", "requests", "chat_messages", "challenges", "attempts", "attempt_stages"] {
            rows.extend(rows_of(&seen, table, &format!("SELECT * FROM {table} ORDER BY 1, 2")));
        }
        rows
    }

    #[test]
    fn a_library_before_teaching_gets_the_table_and_keeps_every_row() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        let (old, id) = library_before_teaching(&file);
        let before = (everything_about_the_first(&old, &id), old.chat(&id).unwrap(), old.attempt("second").unwrap());
        drop(old);
        assert_eq!(tables_and_number(&file), (12, 6));
        let rows = rows_before_teaching(&file);
        for _ in 0..2 {
            let new = Db::open(&file).unwrap();
            assert_eq!(tables_and_number(&file), (13, 7));
            assert_eq!(rows_before_teaching(&file), rows);
            let after = (everything_about_the_first(&new, &id), new.chat(&id).unwrap(), new.attempt("second").unwrap());
            assert_eq!(after, before);
            assert!((1..=9).all(|stage| new.teaching(&id, stage).unwrap().is_none()));
        }
        let copy = dir.path().join("bob.before-7.db");
        assert_eq!(copies(dir.path()), ["bob.before-7.db"]);
        assert_eq!(tables_and_number(&copy), (12, 6));
        assert_eq!(rows_before_teaching(&copy), rows);
    }

    /// The names of the copies and of what is left of copies, in the folder.
    fn copies(folder: &Path) -> Vec<String> {
        let mut names: Vec<_> = std::fs::read_dir(folder)
            .unwrap()
            .map(|entry| entry.unwrap().file_name().into_string().unwrap())
            .filter(|name| name.contains("before"))
            .collect();
        names.sort();
        names
    }

    fn all_rows(file: &Path) -> (Vec<String>, Vec<String>, Vec<String>) {
        (rows_of_the_last_bob(file), rows_of_the_work(file), rows_of_step_2(file))
    }

    #[test]
    fn the_library_is_copied_before_it_changes() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        drop(library_of_seven_stages(&file));
        let rows = all_rows(&file);
        for _ in 0..2 {
            drop(Db::open(&file).unwrap());
            assert_eq!(copies(dir.path()), ["bob.before-7.db"]);
        }
        let copy = dir.path().join("bob.before-7.db");
        assert_eq!(tables_and_number(&copy), (12, 4));
        assert_eq!(all_rows(&copy), rows);
    }

    #[test]
    fn a_new_library_and_one_that_is_up_to_date_get_no_copy() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        for _ in 0..2 {
            drop(Db::open(&file).unwrap());
            assert_eq!(copies(dir.path()), [""; 0]);
        }
    }

    /// An earlier try may have stopped anywhere: after the copy, or in the middle of one.
    #[test]
    fn a_copy_that_is_there_already_is_kept_and_does_not_stop_the_opening() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        drop(library_of_seven_stages(&file));
        let rows = all_rows(&file);
        let left = ["bob.before-7.db", "bob.before-7.half.part"];
        for name in left {
            std::fs::write(dir.path().join(name), "of an earlier try").unwrap();
        }
        drop(Db::open(&file).unwrap());
        assert_eq!(copies(dir.path()), ["bob.before-7-2.db", left[0], left[1]]);
        for name in left {
            assert_eq!(std::fs::read_to_string(dir.path().join(name)).unwrap(), "of an earlier try");
        }
        assert_eq!(all_rows(&dir.path().join("bob.before-7-2.db")), rows);
    }

    #[test]
    fn two_openings_of_an_old_library_at_once_both_work_and_the_first_copy_is_of_the_old_one() {
        for _ in 0..10 {
            let dir = tempfile::tempdir().unwrap();
            let file = dir.path().join("bob.db");
            drop(library_of_seven_stages(&file));
            let rows = all_rows(&file);
            let opened: Vec<_> = std::thread::scope(|scope| {
                let all: Vec<_> = (0..4).map(|_| scope.spawn(|| Db::open(&file))).collect();
                all.into_iter().map(|opening| opening.join().unwrap()).collect()
            });
            for library in &opened {
                assert!(library.is_ok(), "{library:?}");
            }
            let copy = dir.path().join("bob.before-7.db");
            assert_eq!(tables_and_number(&copy), (12, 4));
            assert_eq!(all_rows(&copy), rows);
            assert!(copies(dir.path()).iter().all(|name| name.ends_with(".db")), "{:?}", copies(dir.path()));
        }
    }

    #[test]
    fn when_the_copy_cannot_be_written_the_library_stays_as_it_was() {
        let dir = tempfile::tempdir().unwrap();
        // A name that a file can have, and that no longer fits with "before-7" added to it.
        let file = dir.path().join(format!("{}.db", "a".repeat(240)));
        drop(library_of_seven_stages(&file));
        let rows = all_rows(&file);
        assert!(matches!(Db::open(&file), Err(Error::Io(_) | Error::Db(_))));
        assert_eq!(tables_and_number(&file), (12, 4));
        assert_eq!(all_rows(&file), rows);
        assert_eq!(copies(dir.path()), [""; 0]);
    }

    /// A copy at each start would fill the drive, and on a full one the copy itself keeps the library shut.
    #[test]
    fn a_migration_that_fails_leaves_no_copy_behind() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        let (old, _) = library_of_seven_stages(&file);
        old.conn.execute_batch("CREATE TABLE attempts_new (x)").unwrap();
        drop(old);
        let rows = all_rows(&file);
        // What another try left is not this one's to remove.
        std::fs::write(dir.path().join("bob.before-7.db"), "of an earlier try").unwrap();
        for _ in 0..3 {
            assert!(matches!(Db::open(&file), Err(Error::Db(_))));
            assert_eq!(copies(dir.path()), ["bob.before-7.db"]);
        }
        assert_eq!(std::fs::read_to_string(dir.path().join("bob.before-7.db")).unwrap(), "of an earlier try");
        assert_eq!(tables_and_number(&file).1, 4);
        assert_eq!(all_rows(&file), rows);
    }

    /// The first migration commits, so the copy from before it is the only one of the library as it was.
    #[test]
    fn a_copy_is_kept_when_an_earlier_migration_went_through() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        let (old, _) = library_of_step_2(&file);
        old.conn.execute_batch("CREATE TABLE attempts_new (x)").unwrap();
        drop(old);
        assert!(matches!(Db::open(&file), Err(Error::Db(_))));
        assert_eq!(tables_and_number(&file).1, 4);
        assert_eq!(copies(dir.path()), ["bob.before-7.db"]);
    }

    /// The link of a drive that has none, such as exFAT.
    fn no_links(_: &Path, _: &Path) -> std::io::Result<()> {
        Err(std::io::Error::from(ErrorKind::Unsupported))
    }

    /// The copy is moved to its name and not written there again, so no half of it can stand under that name.
    #[test]
    fn a_copy_gets_its_name_on_a_drive_without_hard_links() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        let (old, _) = library_of_seven_stages(&file);
        let part = dir.path().join("bob.before-7.x.part");
        old.conn.execute("VACUUM INTO ?1", [part.to_str().unwrap()]).unwrap();
        drop(old);
        std::fs::write(dir.path().join("bob.before-7.db"), "of an earlier try").unwrap();
        let name = give_a_name(&part, dir.path(), "bob.before-7", no_links).unwrap();
        assert_eq!(name, dir.path().join("bob.before-7-2.db"));
        assert!(!part.exists());
        assert_eq!(tables_and_number(&name), (12, 4));
        assert_eq!(all_rows(&name), all_rows(&file));
        assert_eq!(std::fs::read_to_string(dir.path().join("bob.before-7.db")).unwrap(), "of an earlier try");
    }

    #[test]
    fn a_name_that_was_claimed_for_a_copy_that_cannot_come_is_given_up() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("bob.before-7.db"), "of an earlier try").unwrap();
        // There is nothing to move to the name.
        assert!(give_a_name(&dir.path().join("x.part"), dir.path(), "bob.before-7", no_links).is_err());
        assert_eq!(copies(dir.path()), ["bob.before-7.db"]);
    }

    /// What a BOB leaves that is stopped between claiming a name and moving the copy there.
    #[test]
    fn an_empty_file_with_the_name_of_a_copy_does_no_harm() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        drop(library_of_seven_stages(&file));
        let rows = all_rows(&file);
        std::fs::write(dir.path().join("bob.before-7.db"), "").unwrap();
        drop(Db::open(&file).unwrap());
        assert_eq!(std::fs::read(dir.path().join("bob.before-7.db")).unwrap(), b"");
        assert_eq!(tables_and_number(&dir.path().join("bob.before-7-2.db")), (12, 4));
        assert_eq!(all_rows(&dir.path().join("bob.before-7-2.db")), rows);
    }

    #[test]
    fn the_journal_of_a_copy_that_failed_goes_with_it() {
        let dir = tempfile::tempdir().unwrap();
        let part = dir.path().join("bob.before-7.x.part");
        for name in ["bob.before-7.x.part", "bob.before-7.x.part-journal"] {
            std::fs::write(dir.path().join(name), "half").unwrap();
        }
        clear_away(&part);
        assert_eq!(copies(dir.path()), [""; 0]);
    }

    /// Another BOB may change the tables between this one's look at them and its copy.
    #[test]
    fn a_copy_of_a_library_that_has_changed_by_now_is_not_kept() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        let db = Db::open(&file).unwrap();
        assert_eq!(keep_a_copy(&db.conn, &file).unwrap(), None);
        assert_eq!(copies(dir.path()), [""; 0]);
    }

    #[test]
    fn the_new_tables_take_only_what_bob_knows() {
        let dir = tempfile::tempdir().unwrap();
        let (db, id) = library_of_step_2(&dir.path().join("bob.db"));
        drop(db);
        let db = Db::open(&dir.path().join("bob.db")).unwrap();
        let add = "INSERT INTO attempts (board_id, challenge_id, title, challenge, worked_at) VALUES (?1, 'x', 'X', '{}', 1)";
        assert!(db.conn.execute(add, ["nobody"]).is_err());
        db.conn.execute(add, [&id]).unwrap();
        db.conn.execute("INSERT INTO attempt_stages (board_id, stage) VALUES (?1, 1)", [&id]).unwrap();
        for wrong in [
            "UPDATE attempts SET stage = 0",
            "UPDATE attempts SET stage = 10",
            "UPDATE attempt_stages SET stage = 10",
            "UPDATE attempt_stages SET ready = 2",
            "UPDATE attempt_stages SET solved = 2",
            "UPDATE attempt_stages SET solved = NULL",
            "UPDATE chat_messages SET stage = 0",
            "UPDATE chat_messages SET aim = 'hint'",
            "UPDATE chat_messages SET aim = NULL",
            "UPDATE chat_messages SET ready = 2",
            "UPDATE chat_messages SET odd = 2",
            "UPDATE chat_messages SET odd = NULL",
            "INSERT INTO teachings (board_id, stage, steps, made_at) SELECT id, 0, '[]', 1 FROM boards",
            "INSERT INTO teachings (board_id, stage, steps, made_at) SELECT id, 10, '[]', 1 FROM boards",
            "INSERT INTO teachings (board_id, stage, steps, made_at) VALUES ('nobody', 1, '[]', 1)",
        ] {
            assert!(db.conn.execute(wrong, []).is_err(), "{wrong}");
        }
        let right = "UPDATE chat_messages SET stage = 9, aim = 'compare', ready = 0";
        assert_eq!(db.conn.execute(right, []).unwrap(), 2);
    }

    #[test]
    fn opening_makes_the_folder_and_keeps_what_is_there() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("new folder/bob.db");
        Db::open(&file).unwrap().add_board("URL shortener", 100).unwrap();
        assert_eq!(Db::open(&file).unwrap().boards().unwrap()[0].title, "URL shortener");
    }

    #[test]
    fn a_newer_library_is_left_alone() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        let made = rusqlite::Connection::open(&file).unwrap();
        made.pragma_update(None, "user_version", 99).unwrap();
        drop(made);
        let before = std::fs::read(&file).unwrap();
        assert!(matches!(Db::open(&file), Err(Error::NewerLibrary)));
        assert_eq!(std::fs::read(&file).unwrap(), before);
    }

    #[test]
    fn another_programs_database_is_left_alone() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        rusqlite::Connection::open(&file).unwrap().execute_batch("CREATE TABLE recipes (name TEXT)").unwrap();
        let before = std::fs::read(&file).unwrap();
        assert!(matches!(Db::open(&file), Err(Error::Invalid(_))));
        assert_eq!(std::fs::read(&file).unwrap(), before);
    }

    #[test]
    fn a_file_that_is_no_library_is_left_alone() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        std::fs::write(&file, "notes I keep here".repeat(100)).unwrap();
        assert!(matches!(Db::open(&file), Err(Error::Db(_))));
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "notes I keep here".repeat(100));
    }

    #[test]
    fn two_openings_of_a_new_library_at_once_both_work_and_make_the_tables_once() {
        const OPENINGS: usize = 4;
        for _ in 0..40 {
            let dir = tempfile::tempdir().unwrap();
            let file = dir.path().join("bob.db");
            let start = std::sync::Barrier::new(OPENINGS);
            // Every library stays open until all have answered, as two running programs keep theirs.
            let opened: Vec<_> = std::thread::scope(|scope| {
                let all: Vec<_> = (0..OPENINGS)
                    .map(|_| {
                        scope.spawn(|| {
                            start.wait();
                            Db::open(&file)
                        })
                    })
                    .collect();
                all.into_iter().map(|opening| opening.join().unwrap()).collect()
            });
            for library in &opened {
                assert!(library.is_ok(), "{library:?}");
            }
            drop(opened);
            assert_eq!(tables_and_number(&file), (13, 7));
        }
    }

    #[test]
    fn a_library_with_a_number_this_bob_does_not_know_is_left_alone() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        drop(Db::open(&file).unwrap());
        let above = i64::try_from(MIGRATIONS.len()).unwrap() + 1;
        for number in [above, -1] {
            let plain = rusqlite::Connection::open(&file).unwrap();
            plain.pragma_update(None, "user_version", number).unwrap();
            drop(plain);
            let before = std::fs::read(&file).unwrap();
            assert!(matches!(Db::open(&file), Err(Error::NewerLibrary)), "{number}");
            assert_eq!(std::fs::read(&file).unwrap(), before, "{number}");
        }
    }

    #[test]
    fn a_migration_that_fails_leaves_none_of_its_tables() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("bob.db");
        let made = rusqlite::Connection::open(&file).unwrap();
        made.pragma_update(None, "application_id", APPLICATION_ID).unwrap();
        made.execute_batch("CREATE TABLE board_versions (id TEXT)").unwrap();
        drop(made);
        assert!(matches!(Db::open(&file), Err(Error::Db(_))));
        let seen = rusqlite::Connection::open(&file).unwrap();
        let left: i64 = seen
            .query_row("SELECT count(*) FROM sqlite_schema WHERE name IN ('boards', 'board_files')", [], |row| row.get(0))
            .unwrap();
        let applied: i64 = seen.pragma_query_value(None, "user_version", |row| row.get(0)).unwrap();
        assert_eq!((left, applied), (0, 0));
    }

    #[test]
    fn a_checkpoint_makes_the_drive_write() {
        let dir = tempfile::tempdir().unwrap();
        let library = Db::open(&dir.path().join("bob.db")).unwrap();
        let full: i64 = library.conn.pragma_query_value(None, "checkpoint_fullfsync", |row| row.get(0)).unwrap();
        assert_eq!(full, 1);
    }
}
