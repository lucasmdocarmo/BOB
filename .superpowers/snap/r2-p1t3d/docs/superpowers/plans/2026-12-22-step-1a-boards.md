# Step 1a: Boards That Are Kept, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Mac app with a list of boards, free drawing, saving by itself, earlier versions, and a Trash, built so that no drawing is lost.

**Architecture:** `bob-core` (Rust, no Tauri) owns one SQLite file and every rule about keeping drawings. `src-tauri` is a thin shell: the window, the menu, and one command per core function. The screens are React. Saving is a small state machine without React or Excalidraw in it, so it is tested with a fake clock and a fake library.

**Tech Stack:** Rust 1.96 (edition 2024), Tauri 2, rusqlite 0.44 with SQLite built in, React 19, Vite 8, TypeScript 7, Excalidraw 0.18.1, `node --test`.

**Spec:** [design](../specs/2026-12-22-system-design-trainer-design.md), sections 5, 7, 14, 15, 16. Part of [step 1](2026-12-22-step-1-canvas.md). Facts with line numbers: [saving](../notes/step-1/owl-storage.md), [canvas](../notes/step-1/owl-canvas.md), [shell](../notes/step-1/app-shell.md).

## Global Constraints

- The `TAO` folder (Owl) is read-only. Copy from it, never write, build or run in it. Below, `TAO/` means `/Users/lucasmariano/Documents/TAO/`.
- No git command. The learner decides when to commit. Nothing is installed outside the repo, nothing is published, and the `claude` program is never started.
- Downloads: only the npm packages in `trials/canvas/package-lock.json`. Rust crates come from the cache: build with `--offline`.
- Exact versions: Excalidraw `0.18.1`. Identifier `study.bob.desktop`, in development `study.bob.desktop.dev`. Development port `1440`.
- `unsafe_code = "forbid"`. No `unwrap`, `expect`, `panic!` or unchecked index outside tests. Clippy warnings are errors.
- The app loads nothing from the internet.
- No emojis. Texts in the app are plain, short English.
- Times are whole seconds since 1970. Core functions that record a time take `now: i64`; only the commands ask the clock.
- Files tested by Node end in `.ts`, import with the `.ts` ending, use `import type` for types, and never import Excalidraw's values.
- Limits: name 200 characters, scene 16 MB, one picture 4 MB, all pictures one scene uses 24 MB (those that only earlier versions use do not count), picture id 100 characters without spaces.

## Review Focus

The five things most likely to hurt someone using this, which the design does not spell out. Each is pinned by a test, or by a named check by hand, in the tasks given.

1. **Leaving within a second of the last stroke, or drawing for long without a pause.** The strokes are there on return. (Test in Task 6, by hand in 7)
2. **The disk is full, or the file is locked.** The bar says it is not saved and why, BOB tries again by itself, and leaving asks first. (Test in Task 6, by hand in 7)
3. **Much is erased by accident, at once or bit by bit, and autosave runs.** An earlier version holds what was there. (Tests in Task 2)
4. **BOB cannot read the library, or one board in it.** It says so, leaves the file as it was, and the other boards and Earlier versions still work. (Tests in Tasks 1, 2 and 4, by hand in 7 and 8)
5. **Something that is not the drawing is saved over it:** the empty canvas while it closes, or an earlier version being looked at. (By hand in Tasks 7 and 8)

---

## Files

```text
README.md
Cargo.toml  Cargo.lock  rustfmt.toml  clippy.toml        the Rust workspace
crates/bob-core/Cargo.toml
crates/bob-core/src/
  lib.rs        what the crate offers, and `now`
  error.rs      every way it can fail, as plain sentences
  db.rs         opening the file, the tables, the version of the tables
  boards.rs     the list, names, one board
  saving.rs     saving, the check between two screens, pictures
  versions.rs   earlier versions: when one is made, how many stay, going back
  trash.rs      Trash and the clean-up at start
src-tauri/
  Cargo.toml  tauri.conf.json  tauri.dev.conf.json  capabilities/main.json  build.rs  icons/
  src/main.rs  lib.rs  library.rs  menu.rs
  src/commands/mod.rs  boards.rs  contract.rs            the list of commands, the commands, the test of their shapes
package.json  package-lock.json  tsconfig.json  vite.config.ts  index.html
scripts/excalidraw-build.mjs  excalidraw-build.d.mts     from the trial
src/
  main.tsx  App.tsx  leaving.ts
  api/types.ts  commands.ts  tauri.ts
  home/Home.tsx  TrashList.tsx  when.ts
  board/BoardScreen.tsx  useBoardSaving.ts  VersionsPanel.tsx  reason.ts  Unsaved.tsx
  canvas/Canvas.tsx  editor.ts  excalidrawAssets.ts  scene.ts  stubs/mermaidToExcalidraw.ts
  saving/saver.ts  settle.ts
  ui/ConfirmButton.tsx  RenderGuard.tsx
  styles/base.css  home.css  board.css
tests/screen/*.test.mjs    tests/contract/samples.ts
```

`trials/` stays as it is until step 1b has taken what it needs. It is a workspace of its own, so the two do not mix.

---

### Task 1: The library file and the list of boards

**Files:**
- Create: `Cargo.toml`, `rustfmt.toml`, `clippy.toml`, `crates/bob-core/Cargo.toml`, `crates/bob-core/src/{lib,error,db,boards}.rs`
- Copy: `TAO/Cargo.lock` to `Cargo.lock` (Cargo trims it by itself; Task 4 copies it once more)
- Test: in each file, `#[cfg(test)] mod tests`

**Interfaces, produces:**

```rust
pub type Result<T> = std::result::Result<T, Error>;
pub fn now() -> i64;

pub enum Error {            // implements Serialize as its message, a plain string
    Db(rusqlite::Error),    // "BOB could not read or write its library: {0}"
    Io(std::io::Error),     // "BOB could not use its folder: {0}"
    NotFound(&'static str), // "That {0} is no longer there."
    Invalid(String),        // "{0}"
    NewerLibrary,           // "This library was made by a newer BOB. Update BOB to open it."
    Closed(String),         // "{0}"  (the library could not be opened; Task 4)
}

pub struct Db { /* the connection */ }
pub struct BoardSummary { pub id: String, pub title: String, pub version: i64, pub elements: i64, pub updated_at: i64, pub deleted_at: Option<i64> }

impl Db {
    pub fn open(file: &Path) -> Result<Db>;
    pub fn boards(&self) -> Result<Vec<BoardSummary>>;   // not those in the Trash; last changed first
    pub fn add_board(&mut self, title: &str, now: i64) -> Result<BoardSummary>;
    pub fn rename_board(&mut self, id: &str, title: &str) -> Result<()>;   // does not change updated_at
}
```

- [ ] **Step 1: Write the workspace files**

`Cargo.toml`: members `crates/bob-core` (Task 4 adds `src-tauri`), `resolver = "3"`, edition `2024`, `rust-version = "1.96"`, licence MIT, `publish = false`, and the `[workspace.lints]` of [the shell notes](../notes/step-1/app-shell.md), section 2. `[workspace.dependencies]` lists only what 1a uses: `rusqlite` 0.44 (`bundled`), `serde` 1 (`derive`), `serde_json` 1, `tauri` 2, `tauri-build` 2, `tempfile` 3, `thiserror` 2, `uuid` 1 (`v4`). `rustfmt.toml` and `clippy.toml` as in the same section. Each crate has `[lints] workspace = true`.

- [ ] **Step 2: Write the failing tests**

```rust
// db.rs
#[test] fn opening_makes_the_folder_and_keeps_what_is_there() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("new folder/bob.db");
    Db::open(&file).unwrap().add_board("URL shortener", 100).unwrap();
    assert_eq!(Db::open(&file).unwrap().boards().unwrap()[0].title, "URL shortener");
}
#[test] fn a_newer_library_is_left_alone() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("bob.db");
    let made = rusqlite::Connection::open(&file).unwrap();
    made.pragma_update(None, "user_version", 99).unwrap();
    drop(made);
    let before = std::fs::read(&file).unwrap();
    assert!(matches!(Db::open(&file), Err(Error::NewerLibrary)));
    assert_eq!(std::fs::read(&file).unwrap(), before);
}
#[test] fn another_programs_database_is_left_alone() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("bob.db");
    rusqlite::Connection::open(&file).unwrap().execute_batch("CREATE TABLE recipes (name TEXT)").unwrap();
    let before = std::fs::read(&file).unwrap();
    assert!(matches!(Db::open(&file), Err(Error::Invalid(_))));
    assert_eq!(std::fs::read(&file).unwrap(), before);
}
#[test] fn a_file_that_is_no_library_is_left_alone() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("bob.db");
    std::fs::write(&file, "notes I keep here".repeat(100)).unwrap();
    assert!(matches!(Db::open(&file), Err(Error::Db(_))));
    assert_eq!(std::fs::read_to_string(&file).unwrap(), "notes I keep here".repeat(100));
}

// boards.rs, with `fn library() -> (tempfile::TempDir, Db)`
#[test] fn names_are_trimmed_and_checked() {
    let (_dir, mut db) = library();
    assert_eq!(db.add_board("  Chat  ", 1).unwrap().title, "Chat");
    assert!(db.add_board(&"é".repeat(200), 1).is_ok());
    for bad in ["", "   ", &"a".repeat(201)] {
        assert!(matches!(db.add_board(bad, 1), Err(Error::Invalid(_))));
    }
}
#[test] fn the_last_changed_board_comes_first_and_a_new_name_changes_no_order() {
    let (_dir, mut db) = library();
    let first = db.add_board("First", 1).unwrap();
    db.add_board("Second", 2).unwrap();
    db.rename_board(&first.id, "Renamed").unwrap();
    let titles: Vec<_> = db.boards().unwrap().into_iter().map(|b| b.title).collect();
    assert_eq!(titles, ["Second", "Renamed"]);
    assert!(matches!(db.rename_board("nobody", "X"), Err(Error::NotFound("board"))));
}
```

- [ ] **Step 3: Run them to see them fail**

Run: `cargo test --offline -p bob-core`
Expected: it does not compile, "cannot find type `Db`".

- [ ] **Step 4: Implement**

`db.rs` keeps `const MIGRATIONS: &[&str]`. `PRAGMA user_version` counts those applied, and each runs in one transaction together with the new number and `PRAGMA application_id = 0x424F4231` ("BOB1"). `Db::open` goes in this order, because everything after the checks writes to the file, `journal_mode` included:

1. Set the busy timeout to 2 seconds. rusqlite's own is 5, as long as leaving a board waits in Task 7, so the reason would come too late.
2. A file that has tables but another `application_id` gives `Invalid("This file is not a BOB library.")`.
3. A `user_version` above `MIGRATIONS.len()` or below 0 gives `NewerLibrary`.
4. Set `foreign_keys = ON` and `journal_mode = WAL`, then run what is missing.

The first migration:

```sql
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
```

Ids are UUID v4. Boards with the same `updated_at` keep the newer one first (`ORDER BY updated_at DESC, rowid DESC`).

- [ ] **Step 5: Run the tests and the lints**

Run: `cargo test --offline -p bob-core && cargo clippy --offline --workspace --all-targets -- -D warnings && cargo fmt --all --check`
Expected: 6 tests pass, no warning, no difference.

---

### Task 2: Saving, and earlier versions

**Files:**
- Create: `crates/bob-core/src/saving.rs`, `crates/bob-core/src/versions.rs`
- Modify: `crates/bob-core/src/lib.rs`, `boards.rs` (`board`)
- Read for the checks to carry over: `TAO/crates/owl-core/src/boards.rs:67-113` and `:233-293`

**Interfaces, produces:** all types derive `Debug, Clone, PartialEq, Serialize`; `SaveBoard`, `BoardFile` and `OnConflict` also `Deserialize`, the structs with `#[serde(deny_unknown_fields)]`. Enums are written in snake_case.

```rust
pub struct BoardFile { pub file_id: String, pub mime: String, pub data_url: String }
pub struct Board { pub id: String, pub title: String, pub version: i64, pub scene: String, pub files: Vec<BoardFile> }

pub enum OnConflict { Ask, KeepMine, SetAside }
pub struct SaveBoard { pub id: String, pub scene: String, pub base_version: i64, pub new_files: Vec<BoardFile>, pub on_conflict: OnConflict }
#[serde(tag = "outcome")]
pub enum BoardSave {
    Saved { version: i64, kept_files: Vec<String> },  // the pictures of this scene that are stored now, sorted
    ChangedElsewhere { version: i64 },                // nothing was written
    SetAside { version: i64 },                        // mine is an earlier version now; the board is as it was
}

pub enum Reason { Auto, Shrunk, Replaced, SetAside, BeforeRestore }
pub struct VersionSummary { pub id: String, pub reason: Reason, pub elements: i64, pub drawn_at: i64, pub kept_at: i64 }
pub struct VersionContent { pub scene: String, pub files: Vec<BoardFile> }

impl Db {
    pub fn board(&self, id: &str) -> Result<Board>;                       // also one in the Trash
    pub fn save_board(&mut self, ask: &SaveBoard, now: i64) -> Result<BoardSave>;
    pub fn board_versions(&self, board_id: &str) -> Result<Vec<VersionSummary>>;   // newest first
    pub fn board_version(&self, board_id: &str, version_id: &str) -> Result<VersionContent>;
    pub fn restore_board_version(&mut self, board_id: &str, version_id: &str, now: i64) -> Result<Board>;
}
```

**The rules**

- `on_conflict` counts only when `base_version` is not the stored version. Otherwise every save is an ordinary one.
- **Ask** writes nothing. **KeepMine** first keeps the stored drawing as `replaced`, unless it is empty, then writes mine. **SetAside** keeps mine as `set_aside` with its pictures, and leaves the board alone. It adds nothing when mine is empty or is the same as the newest `set_aside`.
- An ordinary save first keeps the stored drawing when it is not empty and one of these holds, looked at in this order:
  - `shrunk`: it has 3 elements or more, and fewer than half of them, compared by id, are in the new scene;
  - `auto`: 600 seconds or more lie between now and the version kept last, or the making of the board if there is none. 120 seconds are enough when this save erases an element that was there. The time counts in either direction, because a clock can be set back.
- "Newest" and "last" always go by `seq`, never by the time.
- The newest 20 `auto` versions of a board stay, and besides them the last one of each day (`kept_at / 86400`). The clean-up of Task 3 removes those older ones, and all versions with another reason, after 30 days.
- An earlier version's `drawn_at` is the board's `updated_at` at that moment, or `now` for one set aside.
- A picture goes only when neither the scene nor any earlier version of the board uses it. One that is stored already is left as it is when it arrives again, which happens after an undo.
- Pictures past the 24 MB do not stop a save. They are left out, in the order they arrive, and are missing from `kept_files`.
- Erased elements (`isDeleted: true`) count for nothing.
- Going back keeps the present drawing as `before_restore` unless it is empty, and raises the board's version by one.
- What arrives is checked before anything is written. Reading the version and writing happen in one `BEGIN IMMEDIATE` transaction.
- **A stored scene is never refused.** One that cannot be read counts as using every picture of its board, its number of elements comes from the column, and none of them counts as still there. So `board`, saving, going back and the clean-up work on it, and the screen is what says that it cannot be shown.

- [ ] **Step 1: Write the failing tests**

Helpers for the tests of both files, in `#[cfg(test)] pub(crate) mod drawing` in `saving.rs`:

```rust
/// A scene of `n` rectangles.
pub fn scene(n: usize) -> String {
    let all: Vec<_> = (0..n).map(|i| json!({ "id": format!("r{i}"), "type": "rectangle", "isDeleted": false })).collect();
    json!({ "type": "excalidraw", "elements": all }).to_string()
}
/// One picture element that shows `file`.
pub fn with_picture(file: &str) -> String {
    json!({ "elements": [{ "id": "p", "type": "image", "fileId": file, "isDeleted": false }] }).to_string()
}
pub fn picture(file: &str) -> BoardFile {
    BoardFile { file_id: file.into(), mime: "image/png".into(), data_url: "data:image/png;base64,AAAA".into() }
}
pub fn save(id: &str, base_version: i64, scene: String) -> SaveBoard {
    SaveBoard { id: id.into(), scene, base_version, new_files: vec![], on_conflict: OnConflict::Ask }
}
pub fn reasons(db: &Db, id: &str) -> Vec<Reason> { db.board_versions(id).unwrap().into_iter().map(|v| v.reason).collect() }
```

```rust
// saving.rs. Every test starts with a board made at 1000.
#[test] fn a_save_from_an_older_version_writes_nothing() {
    // save(0, scene(1)) gives Saved { version: 1, .. }
    // save(0, scene(2)) gives ChangedElsewhere { version: 1 }, and board().scene is still scene(1)
}
#[test] fn keeping_mine_keeps_theirs_too() {
    // stored scene(3) at version 1; KeepMine from 0 with scene(4)
    // Saved { version: 2 }; board().scene == scene(4); reasons == [Replaced]; its content.scene == scene(3)
    // over a stored scene(0): Saved, and no earlier version
}
#[test] fn setting_mine_aside_leaves_the_board_as_it_was() {
    // stored scene(3) at version 1; SetAside from 0 with with_picture("mine") and picture("mine"), at 1001 and at 1002
    // SetAside { version: 1 } both times; the same once more with scene(0)
    // board().scene == scene(3); reasons == [SetAside]; its drawn_at == 1001; its content has the picture "mine"
}
#[test] fn choosing_what_to_do_changes_nothing_without_a_conflict() {
    // SetAside and KeepMine from the stored version both give Saved, and make no earlier version
}
#[test] fn a_picture_stays_while_an_earlier_version_shows_it() {
    // 1000: save with_picture("a") with picture("a"): kept_files == ["a"]
    // 1600: save scene(1): board().files is empty; reasons == [Auto]; its content.files[0].file_id == "a"
    // 1601: the first save again, from version 2: Saved { version: 3 } with kept_files == ["a"]
}
#[test] fn a_picture_that_was_not_sent_is_not_said_to_be_kept() {
    // save with_picture("b") with no new_files: kept_files is empty
}
#[test] fn too_many_pictures_do_not_stop_a_save() {
    // seven pictures "0" to "6" of 3.5 MB each, all in the scene:
    // Saved with kept_files == ["0", .., "5"], and board().scene is the new scene
}
#[test] fn what_is_no_drawing_is_refused_and_nothing_changes() {
    // Invalid for: "not json"; "{}"; "[]"; a scene of 16 MB + 1 byte; a picture with mime "text/html";
    // with data_url "https://x"; with an id of 101 characters; with a space in the id; of more than 4 MB
    // NotFound("board") for an unknown id. Afterwards version == 0 and scene == ""
}

// versions.rs
#[test] fn one_earlier_version_for_every_ten_minutes() {
    // saves at 1000 (scene 1), 1599 (scene 2), 1600 (scene 3): reasons == [Auto], elements == 2, drawn_at == 1599
    // then at 2199 none more, and at 2200 a second one
    // a stored scene(0) and a save 600 seconds later: none
}
#[test] fn erasing_most_of_a_board_keeps_what_was_there() {
    // scene(12) at 1000, scene(2) at 1001: reasons == [Shrunk], content.scene == scene(12)
    // 3 to 0 and 12 to 5 keep one; 2 to 0 and 12 to 6 keep none
    // scene(12), then 12 rectangles with other ids at 1001: [Shrunk]
    // scene(12) at 1000, scene(0) at 1600, so that both rules hold: [Shrunk]
}
#[test] fn erasing_in_small_steps_keeps_the_board_too() {
    // scene(40) at 1000, scene(39) at 1119: none; scene(24) at 1120, scene(14) at 1121: [Auto] with 39 elements
}
#[test] fn a_clock_that_was_set_back_stops_nothing() {
    // scene(1) saved at 100_000, 100_600, 20_000 and 20_600: the kept_at are [20_600, 20_000, 100_600]
}
#[test] fn a_spoiled_scene_stops_nothing() {
    // scene(6), then scene(1), then UPDATE the scene to {"elements": 5}
    // board() gives it as it is; restoring the Shrunk gives scene(6); reasons == [BeforeRestore, Shrunk]
    // spoil it again: a save of scene(6) works, and the newest reason is Shrunk
}
#[test] fn erased_elements_do_not_count() {
    // 12 elements, all isDeleted: true, after scene(12): Shrunk, and boards()[0].elements == 0
}
#[test] fn only_the_newest_twenty_automatic_ones_stay() {
    // one Shrunk at 1001, then 25 saves 600 seconds apart: 20 Auto, and the Shrunk one is still there
    // then 25 more from the second day on (2 * 86_400): 21 Auto, and the oldest is the last one of the first day
}
#[test] fn going_back_keeps_the_present_drawing() {
    // scene(12) with a picture, then scene(1) (Shrunk). Restore it:
    // the Board returned has the first scene, its picture, and version 3; reasons == [BeforeRestore, Shrunk]
    // from an empty board nothing is kept as BeforeRestore
    // restoring a version of another board gives NotFound("version")
}
```

Write each body from its comment; the comment then goes.

- [ ] **Step 2: Run them to see them fail**

Run: `cargo test --offline -p bob-core`
Expected: it does not compile, "no method named `save_board`".

- [ ] **Step 3: Implement**

`saving.rs`: `read_scene(scene: &str) -> Result<Drawn>` with `struct Drawn { elements: i64, ids: BTreeSet<String>, files: BTreeSet<String> }`, `pub(crate) fn stored_files(conn: &Connection, board_id: &str, scene: &str) -> Result<BTreeSet<String>>`, which never refuses a scene, then `save_board`. `versions.rs`: `pub(crate) fn keep(tx: &Transaction, board_id: &str, reason: Reason, drawn: Kept, now: i64) -> Result<()>` with `struct Kept<'a> { scene: &'a str, elements: i64, files: &'a BTreeSet<String>, drawn_at: i64 }`. It is the only place that adds an earlier version, and it does the pruning. `pub(crate) fn drop_unused_files(tx: &Transaction, board_id: &str) -> Result<()>` is the only place that removes a picture.

- [ ] **Step 4: Run the tests and the lints**

Run: `cargo test --offline -p bob-core && cargo clippy --offline --workspace --all-targets -- -D warnings && cargo fmt --all --check`
Expected: 22 tests pass.

---

### Task 3: The Trash, and cleaning up at start

**Files:**
- Create: `crates/bob-core/src/trash.rs`
- Modify: `crates/bob-core/src/lib.rs`

**Interfaces, produces:**

```rust
impl Db {
    pub fn trash_board(&mut self, id: &str, now: i64) -> Result<()>;
    pub fn restore_board(&mut self, id: &str) -> Result<()>;
    pub fn trashed_boards(&self) -> Result<Vec<BoardSummary>>;   // last thrown away first
    pub fn empty_trash(&mut self) -> Result<i64>;                // how many boards went
    pub fn clean_up(&mut self, now: i64) -> Result<()>;          // at start
}
```

- [ ] **Step 1: Write the failing tests**

```rust
const DAY: i64 = 86_400;
#[test] fn a_board_goes_to_the_trash_and_comes_back_whole() {
    // trash: boards() is empty, trashed_boards()[0].deleted_at == Some(now)
    // restore: boards()[0] equals the summary from before, and the scene is the same
    // trashing it a second time does not move deleted_at; unknown ids give NotFound("board")
}
#[test] fn a_save_that_arrives_late_is_still_kept() {
    // a board in the Trash takes save_board like any other: Saved, and it stays in the Trash
}
#[test] fn thirty_days_and_not_a_second_less() {
    // thrown away at 1000: clean_up(1000 + 30 * DAY - 1) keeps it, clean_up(1000 + 30 * DAY) removes it
}
#[test] fn chosen_versions_leave_after_thirty_days_and_automatic_ones_stay() {
    // a Shrunk with a picture only it uses, and an Auto: after clean_up at 30 days from its kept_at,
    // the Shrunk and its picture are gone (count the rows of board_files), the Auto is there
    // the same on a board whose scene was spoiled: clean_up gives Ok, and its Shrunk is gone
}
#[test] fn the_last_version_of_an_older_day_leaves_after_thirty_days() {
    // one Auto at 1600, then 20 on the third day: 21 after clean_up(1600 + 30 * DAY - 1), 20 after clean_up(1600 + 30 * DAY)
}
#[test] fn emptying_the_trash_leaves_the_other_boards() {
    // two in the Trash, one not: empty_trash() == 2, boards().len() == 1
    // no row is left in board_files or board_versions for the two
}
```

- [ ] **Step 2: Run them to see them fail**

Run: `cargo test --offline -p bob-core trash`
Expected: it does not compile, "no method named `trash_board`".

- [ ] **Step 3: Implement**, each function in one transaction. The tables' `ON DELETE CASCADE` takes a board's pictures and versions along.

- [ ] **Step 4: Run the tests and the lints** as in Task 2. Expected: 28 tests pass.

---

### Task 4: The window and the commands

**Files:**
- Create: everything under `src-tauri/`, `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/api/{types,commands,tauri}.ts`, `src/styles/base.css`, `tests/contract/samples.ts` (written by a test), `tests/screen/commands.test.mjs`
- Copy: `TAO/Cargo.lock` to `Cargo.lock` once more, after `src-tauri` is a member and before the first cargo command. In Task 1 Cargo trimmed Tauri's versions out of it, and would now pick newer ones that are not on this Mac
- Copy: `trials/canvas/package-lock.json`, `trials/canvas/scripts/excalidraw-build.{mjs,d.mts}`, `trials/canvas/src/stubs/mermaidToExcalidraw.ts` to `src/canvas/stubs/` (correct the path in `mermaidStub`), `trials/canvas/src-tauri/icons/icon.png`
- Modify: `Cargo.toml` (member `src-tauri`)

**Interfaces:**
- Consumes: every `Db` function of Tasks 1 to 3.
- Produces, in Rust:

```rust
// library.rs: the open library, or the reason why there is none
pub struct Library(/* Mutex<std::result::Result<Db, String>> */);
impl Library {
    /// Opens `bob.db` in `folder`. A failure is kept, and `with` gives it every time as Error::Closed.
    /// Then it cleans up. A failure there is printed, and the next start tries again.
    pub fn open(folder: std::result::Result<PathBuf, String>, now: i64) -> Library;
    /// Takes the lock even if an earlier `work` panicked.
    pub fn with<T>(&self, work: impl FnOnce(&mut Db) -> bob_core::Result<T>) -> bob_core::Result<T>;
    /// Closes the file, before the process ends.
    pub fn close(&self);
}
```

- Produces, for the screens (`src/api/commands.ts`; the types in `types.ts` have the fields of the Rust ones, in snake_case):

```ts
export type Commands = {
  boards: { ask: null; gives: BoardSummary[] };
  add_board: { ask: { title: string }; gives: BoardSummary };
  rename_board: { ask: { id: string; title: string }; gives: null };
  board: { ask: { id: string }; gives: Board };
  save_board: { ask: SaveBoard; gives: BoardSave };
  board_versions: { ask: { board_id: string }; gives: VersionSummary[] };
  board_version: { ask: { board_id: string; version_id: string }; gives: VersionContent };
  restore_board_version: { ask: { board_id: string; version_id: string }; gives: Board };
  trash_board: { ask: { id: string }; gives: null };
  trashed_boards: { ask: null; gives: BoardSummary[] };
  restore_board: { ask: { id: string }; gives: null };
  empty_trash: { ask: null; gives: number };
};
/** Sends each command under its own name, with one argument called `ask`, or with none. */
export const caller: (send: Send) => <K extends keyof Commands>(name: K, ...rest: Rest<K>) => Promise<Commands[K]["gives"]>;
/** One example or more of what each command takes and gives, as Rust writes them. */
export type Samples = { [K in keyof Commands]: { ask: Commands[K]["ask"][]; gives: Commands[K]["gives"][] } };
// src/api/tauri.ts
export const call: ReturnType<typeof caller>;          // over Tauri's `invoke`
export const errorText: (e: unknown) => string;        // Rust's errors arrive as plain strings
```

- [ ] **Step 1: Write the settings**

`src-tauri/Cargo.toml`: package `bob`, library `bob_lib`, dependencies `bob-core` (by path), `serde`, `tauri`; for building `tauri-build`; for tests `rusqlite`, `serde_json`, `tempfile`.

`package.json`: name `bob`, version `0.1.0`, the dependencies of the trial, and the scripts of [the shell notes](../notes/step-1/app-shell.md), section 2, with `--offline` in place of `--locked`. `app` and `app:build` start with `CARGO_NET_OFFLINE=true`, because Tauri runs cargo itself. `tsconfig.json`: the trial's, plus `erasableSyntaxOnly`, `verbatimModuleSyntax`, `noUncheckedIndexedAccess`, and `include` of `src`, `tests/contract`, `vite.config.ts`. `vite.config.ts`: the trial's, with port 1440 and `**/src-tauri/**`, `**/crates/**`, `**/target/**`, `**/trials/**` left out of the watch. `tauri.conf.json`, `tauri.dev.conf.json` and `capabilities/main.json` with the values of the same section, without the dialog plugin. The window also gets `"backgroundThrottling": "disabled"`, or macOS may pause the page of a hidden window, and with it saving and the answer to Cmd+Q. The capability also gets `core:window:allow-set-focus` and `core:window:allow-unminimize`.

Run: `npm install --prefer-offline --no-audit --no-fund`
Expected: it ends without errors, and `node_modules/@excalidraw/excalidraw/package.json` says `0.18.1`.

- [ ] **Step 2: Write the failing tests**

```rust
// library.rs
#[test] fn a_failed_clean_up_does_not_close_the_library_and_closing_leaves_one_file() {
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
#[test] fn a_library_that_cannot_be_opened_says_why_every_time() {
    let dir = tempfile::tempdir().unwrap();
    let taken = dir.path().join("a file");
    std::fs::write(&taken, "").unwrap();
    for library in [Library::open(Ok(taken), 1), Library::open(Err("no folder".into()), 1)] {
        for _ in 0..2 {
            assert!(matches!(library.with(|db| db.boards()), Err(bob_core::Error::Closed(why)) if !why.is_empty()));
        }
    }
}
```

`commands/contract.rs`: the test of [the shell notes](../notes/step-1/app-shell.md), section 5. It holds a sample of every command, compares the names with the list in `commands/mod.rs`, and compares the text with `tests/contract/samples.ts`. With `BOB_WRITE_CONTRACT=1` it writes that file first. Give one sample for each `BoardSave`, each `Reason`, each `OnConflict`, and `deleted_at` with and without a value. A second test there, `no_name_is_listed_twice`, looks at `NAMES`.

```js
// tests/screen/commands.test.mjs
test("a command goes out under its own name with one argument, or with none", async () => {
  const sent = [];
  const call = caller(async (name, args) => void sent.push([name, args]));
  await call("board", { id: "b1" });
  await call("boards");
  assert.deepEqual(sent, [["board", { ask: { id: "b1" } }], ["boards", undefined]]);
});
```

- [ ] **Step 3: Run them to see them fail**

Run: `cargo test --offline --workspace; npm run test:screen`
Expected: `Library` and `commands.ts` are missing.

- [ ] **Step 4: Implement the shell**

- `commands/mod.rs`: one macro makes both Tauri's handler and the list of names for the tests:

```rust
macro_rules! commands {
    ($($module:ident :: $name:ident),* $(,)?) => {
        pub fn handler() -> impl Fn(tauri::ipc::Invoke) -> bool + Send + Sync + 'static {
            tauri::generate_handler![$($module::$name),*]
        }
        #[cfg(test)]
        pub const NAMES: &[&str] = &[$(stringify!($name)),*];
    };
}
```

- `commands/boards.rs`: each command is `#[tauri::command(async)]`, so that it runs off the main thread, takes `State<Library>` and at most one more argument named `ask`, and calls one core function with `bob_core::now()`.
- `lib.rs`: `pub fn run() -> ExitCode`, with `build(..)` and then `run(|app, event| ..)`. In `setup`, a failure to find the data folder goes into `Library::open`, never through `?`, because Tauri turns an error there into a crash. A failure of `build` is printed and gives `ExitCode::FAILURE`. On `RunEvent::Exit` it calls `Library::close`: Tauri ends the process without closing anything, and `bob.db-wal` would stay behind with the newest drawings in it. `on_web_content_process_terminate` reloads the page.
- `menu.rs`: BOB (About, Hide, Hide Others, Quit BOB with `CmdOrCtrl+Q`), Edit and Window with Tauri's ready-made items. "Quit BOB" calls `close()` on the window, or ends the app if there is no window. Tauri's own Quit item would end the app without asking the page.
- `App.tsx` for now: calls `boards` and shows either how many there are or the error.

- [ ] **Step 5: Write the samples and run every check**

Run: `npm run contract && npm run check`
Expected: 32 Rust tests (28 core, 2 library, 2 contract) and 1 screen test pass, `tsc` finds nothing, clippy and fmt are clean.

- [ ] **Step 6: Prove that a drift is found**

Rename `kept_files` in `types.ts` to `kept`, run `npm run typecheck`, see it fail in `samples.ts`, and put it back.

- [ ] **Step 7: Open the window**

Run: `npm run app`
Expected: a window titled BOB says "0 boards". `~/Library/Application Support/study.bob.desktop.dev/bob.db` exists. Close it: no `bob.db-wal` is left. Put a text file in place of `bob.db`, open again: the window shows the reason, and the text file is unchanged. Delete the text file.

---

### Task 5: Home

**Files:**
- Create: `src/home/{Home,TrashList}.tsx`, `src/home/when.ts`, `src/ui/ConfirmButton.tsx` (from `TAO/src/components/ConfirmButton.tsx`), `src/styles/home.css`, `tests/screen/when.test.mjs`
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `call`, `errorText`, the types of Task 4.
- Produces: `whenText(seconds: number, now: Date): string`; `Home({ onOpen }: { onOpen: (id: string) => void })`; in `App.tsx`, `type Screen = { name: "home" } | { name: "board"; id: string }`.

- [ ] **Step 1: Write the failing test**

```js
// The times are local, so the test makes them from local dates.
const at = (...parts) => Math.floor(new Date(...parts).getTime() / 1000);
const now = new Date(2026, 11, 22, 18, 30);
test("a time says no more than is needed", () => {
  assert.equal(whenText(at(2026, 11, 22, 9, 5), now), "Today, 09:05");
  assert.equal(whenText(at(2026, 11, 21, 23, 59), now), "Yesterday, 23:59");
  assert.equal(whenText(at(2026, 0, 3, 8, 0), now), "3 January");
  assert.equal(whenText(at(2025, 11, 31, 8, 0), now), "31 December 2025");
  assert.equal(whenText(at(2026, 11, 22, 18, 31), now), "Today, 18:31"); // a clock that was set back
});
```

- [ ] **Step 2: Run it to see it fail.** Run: `npm run test:screen`. Expected: `when.ts` is missing.

- [ ] **Step 3: Implement**

- The heading "Your boards", a button "New board", and one row for each board: its name, `whenText(updated_at)`, "Rename", "Move to Trash".
- "New board" makes "Untitled board" and opens it. Until Task 7, `App.tsx` shows the board's name and a button "Boards" in place of the board screen.
- Rename happens in the row: Enter or leaving the field saves, Escape gives up, an empty name goes back to the old one.
- Below, closed until asked for: "Trash (2)". Each row has "Put back", and shows "Will be deleted on" with the date 30 days after `deleted_at`. "Empty Trash" is a `ConfirmButton` that asks "Click again to delete them forever".
- With no boards: "Nothing here yet. Make your first board."
- An error shows in a line above the list. If the first `boards` fails, it takes the place of the list.
- Every row and button works with the keyboard and shows its focus.

- [ ] **Step 4: Run the checks and try it**

Run: `npm run check`, then `npm run app`.
Expected: 2 screen tests pass. In the window: make two boards, rename one, move one to the Trash, put it back, empty the Trash.

---

### Task 6: The saver

**Files:**
- Create: `src/saving/saver.ts`, `src/saving/settle.ts`, `tests/screen/saver.test.mjs`, `tests/screen/settle.test.mjs`

**Interfaces:**
- Consumes: `SaveBoard`, `BoardSave`, `BoardFile` of Task 4.
- Produces:

```ts
export type SaveState =
  | { name: "unsaved" | "saving" }
  | { name: "saved"; missing: number }        // how many pictures of the board the library did not keep
  | { name: "failed"; why: string }
  | { name: "conflict"; why?: string };       // why: the last answer to the question failed
export type Snapshot = { scene: string; files: BoardFile[] };   // the files its picture elements use
export type SaverPorts = {
  save: (ask: SaveBoard) => Promise<BoardSave>;
  snapshot: () => Snapshot;
  show: (state: SaveState) => void;
  now: () => number;                          // milliseconds
  /** Runs `then` after `ms`, unless the function it gives back is called first. */
  later: (ms: number, then: () => void) => () => void;
};
export type Saver = {
  changed: () => void;                // the drawing changed
  flush: () => Promise<boolean>;      // puts everything in safety now: saves, or sets aside while a question is open
  keepMine: () => Promise<boolean>;   // the answer to a conflict
  stop: () => void;                   // no timer runs any more; `flush` still works
};
export function createSaver(id: string, start: { version: number; stored: readonly string[] }, ports: SaverPorts): Saver;

// settle.ts
/** Whether `flush` put everything in safety within `ms`. A failure or silence is a no. */
export function settled(flush: () => Promise<boolean>, ms: number, later: SaverPorts["later"]): Promise<boolean>;
```

**The rules**

- A save starts 1000 ms after the last change, and at the latest 10 seconds after the first change since the last attempt. Without the second half, someone who draws without a pause is never saved.
- There is never more than one save at a time. Whoever waits for a running save looks again after the wait, because another may have started.
- Changes are counted. A save covers those up to the moment it took its snapshot. Later ones are saved after it, from the new version.
- Pictures go out once: those of the snapshot that are not in `stored`. After a save, `stored` is `kept_files`. `keepMine` and setting aside send all of them.
- After a failure it tries again by itself after 2, 5, 15 and then every 30 seconds. A new change starts at 1000 ms as always. A success starts the row again.
- No answer after 20 seconds ("BOB's library does not answer.") and an error from `snapshot` are failures too.
- `changed_elsewhere` gives the state `conflict`. Until the question is answered nothing is saved by itself, and `base_version` stays the version mine was drawn from. With the version from the answer, the next save would be an ordinary one, over the other drawing.
- `flush` saves until nothing is left or a save fails. In a conflict, also one that its own save has just met, it sends `set_aside`, unless nothing changed since the last time it did.
- When `keep_mine` or `set_aside` fails, the question stays open, the state says why, and nothing is tried again by itself.
- `flush` gives `true` when everything is saved or set aside, and no picture is missing.

- [ ] **Step 1: Write the failing tests**

```js
const idle = () => new Promise((ok) => setImmediate(ok));
const pic = (file_id) => ({ file_id, mime: "image/png", data_url: "data:image/png;base64,AAAA" });
const elsewhere = { outcome: "changed_elsewhere", version: 7 };
const aside = { outcome: "set_aside", version: 7 };
const saved = (version, kept_files = []) => ({ outcome: "saved", version, kept_files });

function bench(start = { version: 1, stored: [] }) {
  const b = { now: 0, sent: [], states: [], timers: [], answers: [], drawing: { scene: "0", files: [] } };
  b.saver = createSaver("b1", start, {
    save: async (ask) => {
      b.sent.push(ask);
      const answer = b.answers.shift();
      const given = typeof answer === "function" ? await answer() : answer;
      if (given instanceof Error) throw given.message;
      return given ?? saved(ask.base_version + 1, b.drawing.files.map((f) => f.file_id));
    },
    snapshot: () => { if (b.drawing instanceof Error) throw b.drawing; return b.drawing; },
    show: (state) => b.states.push(state.why ? `${state.name}: ${state.why}` : state.name),
    now: () => b.now,
    later: (ms, then) => {
      const timer = { ms, then };
      b.timers.push(timer);
      return () => { b.timers = b.timers.filter((t) => t !== timer); };
    },
  });
  b.draw = (scene, files = []) => { b.drawing = { scene, files }; b.saver.changed(); };
  b.waits = () => b.timers.map((t) => t.ms);
  // Runs the timer that waits this long.
  b.tick = async (ms = 1000) => {
    const timer = b.timers.find((t) => t.ms === ms);
    b.timers = b.timers.filter((t) => t !== timer);
    timer.then();
    await idle();
  };
  // The next save answers only when the function given back is called.
  b.hold = (answer) => { let go; b.answers.push(() => new Promise((ok) => { go = () => ok(answer); })); return () => go(); };
  b.told = () => b.sent.map((s) => [s.scene, s.on_conflict, s.base_version, s.new_files.length]);
  return b;
}

test("one save, a second after the last change", async () => {
  const b = bench();
  b.draw("1");
  const [first] = b.timers;
  b.draw("2");
  assert.deepEqual(b.waits(), [1000]);
  assert.notEqual(b.timers[0], first);
  await b.tick();
  assert.deepEqual(b.sent, [{ id: "b1", scene: "2", base_version: 1, new_files: [], on_conflict: "ask" }]);
  assert.deepEqual([b.states.at(-2), b.states.at(-1), b.waits()], ["saving", "saved", []]);
});

test("drawing without a pause is saved after ten seconds", async () => {
  const b = bench();
  b.draw("1"); b.now = 9500; b.draw("2");
  await b.tick(500);
  b.now = 9600; b.draw("3");
  assert.deepEqual([b.told().length, b.waits()], [1, [1000]]);
});

test("a timer and two flushes during a save still save one at a time", async () => {
  const b = bench();
  const finish = b.hold(saved(2));
  b.draw("1"); await b.tick();
  b.draw("2"); await b.tick();
  const both = [b.saver.flush(), b.saver.flush()];
  await idle();
  assert.equal(b.sent.length, 1);
  finish();
  assert.deepEqual(await Promise.all(both), [true, true]);
  assert.deepEqual(b.told(), [["1", "ask", 1, 0], ["2", "ask", 2, 0]]);
});

test("a change during a save is saved after it, without any help", async () => {
  const b = bench();
  const finish = b.hold(saved(2));
  b.draw("1"); await b.tick();
  b.draw("2"); await b.tick();
  finish(); await idle();
  assert.deepEqual(b.told(), [["1", "ask", 1, 0], ["2", "ask", 2, 0]]);
});

test("a picture is sent once, again if it was not kept, and flush does not call it safe", async () => {
  const b = bench({ version: 1, stored: ["a"] });
  b.answers.push(saved(2, ["a"]));
  b.draw("1", [pic("a"), pic("b")]);
  assert.equal(await b.saver.flush(), false);
  assert.equal(b.sent.length, 1);
  b.draw("2", [pic("a"), pic("b")]); await b.tick();
  b.draw("3", [pic("a"), pic("b")]);
  assert.equal(await b.saver.flush(), true);
  assert.deepEqual(b.sent.map((s) => s.new_files.map((f) => f.file_id)), [["b"], ["b"], []]);
});

test("after a failure it tries again by itself, with longer and longer waits", async () => {
  const b = bench();
  b.answers.push(...Array.from({ length: 5 }, () => new Error("The disk is full.")));
  b.draw("1");
  for (const ms of [1000, 2000, 5000, 15000, 30000, 30000]) await b.tick(ms);
  assert.ok(b.states.includes("failed: The disk is full."));
  assert.deepEqual([b.states.at(-1), b.waits()], ["saved", []]);
  b.answers.push(new Error("The disk is full."));
  b.draw("2"); await b.tick();
  assert.deepEqual(b.waits(), [2000]); // the success started the row again
  b.draw("3");
  assert.deepEqual(b.waits(), [1000]);
});

test("silence and a drawing that cannot be read are failures too", async () => {
  const b = bench();
  b.hold(saved(2));
  b.draw("1"); await b.tick(); await b.tick(20000);
  assert.deepEqual([b.states.at(-1), b.waits()], ["failed: BOB's library does not answer.", [2000]]);
  b.drawing = new Error("broken"); await b.tick(2000);
  assert.deepEqual([b.states.at(-1), b.waits()], ["failed: broken", [5000]]);
});

test("flush: nothing to do, saved, failed, and a change meanwhile", async () => {
  const b = bench();
  assert.equal(await b.saver.flush(), true);
  assert.equal(b.sent.length, 0);
  b.draw("1");
  assert.equal(await b.saver.flush(), true);
  b.draw("2"); b.answers.push(new Error("locked"));
  assert.equal(await b.saver.flush(), false);
  assert.deepEqual(b.waits(), [2000]);
  b.answers.push(() => { b.draw("4"); return saved(3); });
  b.draw("3");
  assert.equal(await b.saver.flush(), true);
  assert.deepEqual([b.sent.at(-1).scene, b.waits()], ["4", []]);
});

test("a conflict waits for an answer, and leaving sets mine aside", async () => {
  const b = bench({ version: 1, stored: ["a"] });
  b.answers.push(elsewhere, aside, aside, saved(8, ["a"]));
  b.draw("1", [pic("a")]); await b.tick();
  b.draw("2", [pic("a")]);
  assert.deepEqual([b.states.at(-1), b.waits()], ["conflict", []]);
  assert.equal(await b.saver.flush(), true);
  assert.equal(await b.saver.flush(), true); // nothing new, so not sent again
  b.draw("3", [pic("a")]);
  assert.equal(await b.saver.flush(), true);
  assert.equal(b.states.at(-1), "conflict");
  assert.equal(await b.saver.keepMine(), true);
  b.draw("4", [pic("a")]); await b.tick();
  // The base version stays 1 until the question is answered.
  assert.deepEqual(b.told(), [["1", "ask", 1, 0], ["2", "set_aside", 1, 1], ["3", "set_aside", 1, 1], ["3", "keep_mine", 1, 1], ["4", "ask", 8, 0]]);
});

test("a flush that meets a conflict sets mine aside at once", async () => {
  const b = bench();
  b.answers.push(elsewhere, aside);
  b.draw("1");
  assert.equal(await b.saver.flush(), true);
  assert.deepEqual([b.told().at(-1), b.states.at(-1)], [["1", "set_aside", 1, 0], "conflict"]);
});

test("an answer that fails leaves the question open, and is not tried again by itself", async () => {
  const b = bench();
  b.answers.push(elsewhere, new Error("locked"), new Error("locked"));
  b.draw("1"); await b.tick();
  assert.equal(await b.saver.keepMine(), false);
  b.draw("2");
  assert.equal(await b.saver.flush(), false);
  assert.deepEqual([b.states.at(-1), b.waits()], ["conflict: locked", []]);
  const finish = b.hold(saved(8));
  const kept = b.saver.keepMine(); await idle();
  b.draw("3"); finish();
  assert.equal(await kept, true);
  await b.tick();
  assert.deepEqual(b.told().slice(-2), [["2", "keep_mine", 1, 0], ["3", "ask", 8, 0]]);
});

test("once stopped, nothing starts by itself, but flush still works", async () => {
  const b = bench();
  b.draw("1"); b.saver.stop();
  assert.deepEqual(b.waits(), []);
  b.draw("2"); b.answers.push(new Error("locked"));
  assert.equal(await b.saver.flush(), false);
  assert.deepEqual(b.waits(), []);
  assert.equal(await b.saver.flush(), true);
});

// settle.test.mjs
test("a yes in time is a yes; a no, an error and silence are a no", async () => {
  const never = () => () => {};
  const atOnce = (_ms, then) => { queueMicrotask(then); return () => {}; };
  assert.equal(await settled(async () => true, 5000, never), true);
  assert.equal(await settled(async () => false, 5000, never), false);
  assert.equal(await settled(async () => { throw "gone"; }, 5000, never), false);
  assert.equal(await settled(() => new Promise(() => {}), 5000, atOnce), false);
});
```

- [ ] **Step 2: Run them to see them fail.** Run: `npm run test:screen`. Expected: `saver.ts` is missing.
- [ ] **Step 3: Implement both files.**
- [ ] **Step 4: Run them again.** Expected: 15 screen tests pass.

---

### Task 7: Drawing on a board

**Files:**
- Create: `src/leaving.ts`, `src/canvas/{Canvas.tsx,editor.ts,scene.ts}`, `src/board/{BoardScreen.tsx,useBoardSaving.ts,Unsaved.tsx}`, `src/ui/RenderGuard.tsx`, `src/styles/board.css`, `tests/screen/scene.test.mjs`, `tests/screen/noBrowserDrag.test.mjs`
- Copy: `trials/canvas/src/excalidrawAssets.ts` to `src/canvas/`
- Modify: `src/App.tsx`, `src/main.tsx`
- Read first: `TAO/src/components/BoardCanvas.tsx:140-185` and `:281-333`, `TAO/src/boardLogic.ts:86-112`

**Interfaces:**
- Consumes: `createSaver`, `settled`, `call`.
- Produces:

```ts
// canvas/scene.ts (no Excalidraw in it)
export type Pictures = Readonly<Record<string, { id: string; mimeType: string; dataURL: string }>>;
/** The pictures that elements still on the board show, as the library takes them. */
export function picturesInUse(elements: readonly { type: string; isDeleted?: boolean; fileId?: string | null }[], files: Pictures): BoardFile[];
export const DARK = "#121212";

// canvas/Canvas.tsx, the only file besides editor.ts that imports Excalidraw. Loaded with `lazy`.
type Props = {
  scene: string;                       // "" for a board never drawn on
  files: BoardFile[];
  viewOnly?: boolean;                  // for earlier versions (Task 8)
  onChange?: () => void;               // a real change, not a scroll or a selection
  onReady?: (snapshot: () => Snapshot) => void;   // neither this nor onChange is called with `viewOnly`
};

// board/BoardScreen.tsx
export function BoardScreen(props: { id: string; onHome: () => void }): ReactNode;
// ui/RenderGuard.tsx: shows `instead` when what is inside cannot be drawn, and calls `onBroken` once
export class RenderGuard extends Component<{ instead: ReactNode; onBroken?: () => void; children: ReactNode }> {}
// leaving.ts
/** What the open board asks before the window closes; null when no board is open. True means: close. */
export const leaving: { ask: (() => Promise<boolean>) | null };
```

- [ ] **Step 1: Write the failing tests**

```js
// scene.test.mjs
test("only pictures still on the board are kept", () => {
  const file = (id) => ({ id, mimeType: "image/png", dataURL: `data:image/png;base64,${id}` });
  const files = { a: file("a"), b: file("b"), c: file("c") };
  const elements = [
    { type: "image", fileId: "a" },
    { type: "image", fileId: "a" },
    { type: "image", fileId: "b", isDeleted: true },
    { type: "image", fileId: "missing" },
    { type: "image", fileId: null },
    { type: "rectangle" },
  ];
  assert.deepEqual(picturesInUse(elements, files), [{ file_id: "a", mime: "image/png", data_url: "data:image/png;base64,a" }]);
});
```

`noBrowserDrag.test.mjs`: from `TAO/tests/screen/drag.test.mjs:15`. It reads every file under `src` and fails on `/\bonDragStart\b|\bonDragOver\b|\bonDrop\b|\bdataTransfer\b|\bdraggable\b(?!=\{false\})/`, because Tauri's window swallows those events.

- [ ] **Step 2: Run them to see them fail.** Run: `npm run test:screen`. Expected: `scene.ts` is missing.

- [ ] **Step 3: Implement the canvas**

Excalidraw with the options of `trials/canvas/src/Trial.tsx` (from `initialData` to the closing `MainMenu`), except:

- **The scene is read while React draws.** In its first render, `Canvas` parses the scene and passes it through Excalidraw's `restore({ elements, appState }, null, null)`, as `TAO/src/components/BoardCanvas.tsx:144` does, and gives the result to `initialData`. Excalidraw's own reading happens later, where `RenderGuard` cannot catch an error: the screen would say "Loading scene..." for ever.
- **"Erase everything" in place of Excalidraw's "Reset the canvas",** which also resets the background and the pen. It marks every element erased with `newElementWith(e, { isDeleted: true })` in one `updateScene` with `CaptureUpdateAction.IMMEDIATELY`, so that one undo brings all back. Cmd+Backspace and Cmd+Delete open Excalidraw's own dialog: a capturing `keydown` listener on `window` stops them, except in text fields.
- A new board starts with the background `DARK`. Every board opens with stroke `#e6e6e6`, roughness 0, width 1 and right-angle arrows, because Excalidraw does not save those with a board.
- **The snapshot** comes from the last `onChange`, never from the editor. Excalidraw empties its scene while it closes, and Owl once saved an empty board that way. A flag set in a layout effect's cleanup shuts the door before that. Set the flag back in the effect itself, or React's development mode closes it for good on the first showing.
- **A real change:** compare the background colour, the number of files, and `hashElementsVersion` of the elements that are neither erased nor an empty text, with the last report. The first report is the board as it was opened. Without the filter, a double click on the canvas counts as a change.
- The scene is Excalidraw's `serializeAsJSON(elements not erased, appState, {}, "database")`, written again without spaces.
- `board.css` hides what would open a website: the selectors of `TAO/src/styles.css:2141-2149`, with BOB's own class for the canvas in place of `.wb-canvas`, and `.default-sidebar-trigger` and `.help-icon`.
- **Excalidraw's own controls are dark too.** With `theme="light"` they are white boxes on a dark board. Its dark theme would turn them dark, but it also inverts the drawing. So `board.css` sets the colours it reads for its controls. These were tried on the trial's canvas, with the style panel and the menu open:

```css
.canvas .excalidraw.excalidraw {
  --island-bg-color: #1f1f22; --default-bg-color: #1f1f22; --color-surface-lowest: #1f1f22; --color-surface-low: #1f1f22; --color-surface-mid: #26262a; --color-surface-high: #2e2e33;
  --color-on-surface: #ecebe6; --text-primary-color: #ecebe6; --icon-fill-color: #d6d5cf; --keybinding-color: #85847e;
  --popup-text-color: #ecebe6; --popup-bg-color: #1f1f22; --popup-secondary-bg-color: #26262a; --popup-text-inverted-color: #1f1f22;
  --input-bg-color: #161618; --input-border-color: #3a3a40; --input-hover-bg-color: #26262a; --input-label-color: #ecebe6;
  --default-border-color: #37373d; --sidebar-border-color: #37373d; --dialog-border-color: #37373d;
  --button-gray-1: #2e2e33; --button-gray-2: #37373d; --button-gray-3: #44444b; --button-hover-bg: #2e2e33; --button-active-bg: #3a3a40; --button-active-border: #5a5a62;
  --color-primary: #ecebe6; --color-primary-darker: #fff; --color-primary-darkest: #fff; --color-primary-hover: #fff; --color-primary-light: #3a3a40; --color-primary-light-darker: #44444b;
  --color-surface-primary-container: #3a3a40; --color-on-primary-container: #fff; --color-brand-hover: #fff; --color-brand-active: #fff;
  --color-gray-10: #26262a; --color-gray-20: #2e2e33; --color-gray-30: #44444b; --color-gray-40: #85847e; --color-gray-50: #9b9a94; --color-gray-60: #a9a8a2;
  --color-gray-70: #c4c3bd; --color-gray-80: #d6d5cf; --color-gray-85: #ecebe6; --color-gray-90: #f4f3ee; --color-gray-100: #fff;
  --color-muted: #37373d; --color-muted-darker: #a9a8a2; --color-muted-darkest: #ecebe6; --color-muted-background: #37373d; --color-disabled: #5a5a62;
  --color-border-outline: #5a5a62; --color-border-outline-variant: #37373d; --color-slider-track: #44444b; --scrollbar-thumb: #44444b;
  --shadow-island: 0 0 0 1px #37373d, 0 6px 18px #0007;
}
```

  The screens around the canvas follow the first two screens of `docs/superpowers/mockups/2026-12-22-front-end.html`. Where a text there differs from this plan, the plan counts.

- [ ] **Step 4: Implement the board screen**

- **One saver for each canvas.** `useBoardSaving` makes it inside an effect, with that canvas's own snapshot function, `Date.now` as `now` and `window.setTimeout` for `later`. Its cleanup calls `flush` and then `stop`. A new canvas gets a new saver. An old saver with a new canvas would save the wrong drawing, and a saver made outside the effect stays stopped after React's trial run in development. It also calls `flush` when the page is hidden and on `pagehide`.
- **The bar:** "Boards" (back to Home), the name (rename as on Home), and the state in words: "Saved", "Saving", "Not saved yet" (also in a conflict), after a failure "Not saved: " with the reason and "Trying again", and for missing pictures "2 pictures are not saved: one board holds 24 MB of them."
- **A board that cannot be loaded:** the reason, "Try again" and "Boards".
- **Leaving** is one function for "Boards", closing the window, Cmd+Q, "Load theirs" and choosing an earlier version. It takes the focus away, which finishes text being typed, makes the canvas `inert`, and asks `settled(saver.flush, 5000, later)`. After a yes it goes on. After a no the canvas works again and `Unsaved` shows.
- **`Unsaved`:** "What you drew since 14:05 is not saved yet." with the time of the last good save, the reason, or "BOB's library does not answer." when there is none yet, and three buttons: "Try again", "Stay here", and "Leave without it", a `ConfirmButton` that says "Click again to lose it". It remembers where the learner was going. A new request while it is open tries again and replaces that place. It closes by itself when everything is saved.
- **A conflict** shows a line: "This board was changed on another screen." with "Load theirs" and "Keep mine", and the reason when an answer failed. "Load theirs" leaves as above, which sets mine aside. Only then it loads the board again and shows a fresh canvas (a new `key`). If loading fails, my canvas stays. Both buttons say in a tooltip that the other drawing stays under Earlier versions.
- **The window:** `main.tsx` registers one `onCloseRequested` listener when the page starts, outside React, and never removes it. It awaits `leaving.ask`, which the open board sets and clears. On a no, or an error, it calls `preventDefault()`, `unminimize()` and `setFocus()`. "Leave without it" then calls `destroy()`. A listener for each board would not do: after a reload Tauri still counts the old one, and the window could never be closed again. `main.tsx` also stops WebKit's own right-click menu, which has "Reload" in it, outside text fields.
- **`RenderGuard`** around the canvas says "This board could not be shown." with "Boards". Task 8 adds "Earlier versions". `onBroken` calls `flush`, if there is a saver already; without one, nothing was drawn, which counts as a yes. After a yes it stops the saver and the message adds "Nothing was lost.". After a no `Unsaved` shows, because Excalidraw can also fail in the middle of drawing.
- **Keys:** Excalidraw listens on the whole page. The bar, the lines above the canvas, `Unsaved`, the message of `RenderGuard` and the versions panel stop `keydown` from going further unless Cmd or Ctrl is held. Otherwise Enter on a button opens a text editor in the selected shape, and Delete in `Unsaved` erases the drawing behind it.

- [ ] **Step 5: Run every check.** Run: `npm run check`. Expected: 17 screen tests and 32 Rust tests pass.

- [ ] **Step 6: Try it in the window** (`npm run app`)

1. Draw, wait for "Saved", close the window, open BOB again: it is there.
2. Draw and press Cmd+Q within a second. Open again: it is there. The same with the red button, and with "Boards".
3. Paste a screenshot. Close and open: the picture is there.
4. Open a board, look around, go back: its time on Home has not changed.
5. Lock the library for 40 seconds, and draw meanwhile:
   `sqlite3 ~/Library/Application\ Support/study.bob.desktop.dev/bob.db "BEGIN IMMEDIATE" ".shell sleep 40"`
   After some seconds the bar says it is not saved and why. "Boards" asks first; press Enter on "Try again" and see that it tries. After the 40 seconds the question closes and the bar says "Saved" without any help.
6. Draw six shapes on a board named "Spoiled", wait for "Saved", erase them all, wait for "Saved", and go back to Home. Then:
   `sqlite3 <the same file> "UPDATE boards SET scene = '{\"elements\": 5}' WHERE title = 'Spoiled'"`
   Opening that board shows the message, and "Boards" works.
7. With a board open and saved, run `sqlite3 <the same file> "UPDATE boards SET version = version + 1 WHERE title = '<its name>'"`, then draw. The line about another screen appears. Answer "Keep mine". Do it again and answer "Load theirs". Task 8 shows both drawings that gave way.
8. With a board open, run `touch src/main.tsx`, which makes Vite reload the page. On Home, the red button and Cmd+Q still close the window.
9. Minimise the window with a board open and press Cmd+Q: BOB quits.

---

### Task 8: Earlier versions

**Files:**
- Create: `src/board/VersionsPanel.tsx`, `src/board/reason.ts`, `tests/screen/reason.test.mjs`
- Modify: `src/board/BoardScreen.tsx`, `src/styles/board.css`

**Interfaces:**
- Consumes: `board_versions`, `board_version`, `restore_board_version`; `Canvas` with `viewOnly`; `whenText`.
- Produces: `reasonText(reason: Reason): string`; `VersionsPanel(props: { boardId: string; chosen: string | null; onChoose: (id: string) => void; onClose: () => void })`.

- [ ] **Step 1: Write the failing test**

```js
test("each reason says why the version was kept", () => {
  assert.deepEqual(["auto", "shrunk", "replaced", "set_aside", "before_restore"].map(reasonText), [
    "Kept while you were drawing",
    "Before much was erased",
    "Replaced when \"Keep mine\" was chosen",
    "Not used, because the board had changed on another screen",
    "Before going back to an earlier version",
  ]);
});
```

- [ ] **Step 2: Run it to see it fail.** Expected: `reason.ts` is missing.

- [ ] **Step 3: Implement**

- "Earlier versions" in the bar opens a panel on the right: for each version the time it was drawn, `reasonText`, and how many elements it has. With none: "BOB keeps one after every ten minutes of drawing, and before much is erased."
- Choosing one leaves the board the same safe way as "Boards" does, and stops its saver. Then it shows that version in a new canvas with `viewOnly` and without a saver, under a line "You are looking at an earlier version." with "Go back to this version" and "Close".
- "Go back to this version" calls `restore_board_version` and opens the board it returns on a fresh canvas. "Close" loads the board again.
- Escape closes the version first, then the panel. The listener is on `window` with `capture: true`, because Excalidraw stops Escape before it gets there. It does nothing while the focus is in a text field, Excalidraw's own included.
- The message for a board that cannot be shown gets "Earlier versions" too.

- [ ] **Step 4: Run every check and try it**

Run: `npm run check`, then `npm run app`.
Expected: 18 screen tests pass. In the window:

1. Draw six shapes, wait for "Saved", select all, delete, wait for "Saved". Earlier versions shows one with six elements.
2. Look at it and press "Close": the empty board is back, and its time on Home has not changed.
3. Look at it and go back to it: the six shapes are there. The empty board is not listed, because it was empty.
4. Open the board "Spoiled" of Task 7, point 6: Earlier versions opens there too, and after going back the board can be drawn on again.
5. The board of Task 7, point 7, lists one drawing for each answer.

---

### Task 9: The real app, and the record

**Files:**
- Create: `README.md`
- Modify: `docs/superpowers/plans/2026-12-22-step-1-canvas.md` (1a done), `.claude/progress.log`

- [ ] **Step 1: Build it.** Run: `npm run app:build`. Expected: `target/release/bundle/macos/BOB.app`.

- [ ] **Step 2: Try the built app.** `npm run app` never applies the content policy, so this is the only place where it is tried. Open `BOB.app`: draw with every tool, write text (the fonts load), paste a picture, look at an earlier version, quit with Cmd+Q within a second of a stroke, open again. Then leave the window minimised for ten minutes with a board open, and press Cmd+Q: BOB quits. Its library is a new one, in `study.bob.desktop`.

- [ ] **Step 3: Write `README.md`:** what BOB is in three sentences, how to run it, how to check it (`npm run check`), where the library file is, and that `trials/` is deleted after step 1b.

- [ ] **Step 4: Run `npm run check` a last time,** and add one line to `.claude/progress.log`.

- [ ] **Step 5: Hand over to the learner** with points 1 to 4 of Task 7, step 6, and points 1 to 3 of Task 8, to be tried in `BOB.app`.

Known and accepted in 1a:

- Quit from the Dock's menu, Cmd+Tab then Q, and logging out do not ask. Up to 10 seconds are lost, or everything since the last save if saving was failing.
- A picture pasted in the last moment before leaving can come back as an empty box.
- After a single tap with the arrow tool, undo waits until the arrow is finished. 1b cures it, as the trial did.
- While the question about another screen is open, new strokes are kept only on leaving. 1c looks at it again.
