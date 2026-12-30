> **Notes for step 1: Owl's saving in Rust.** Written on 2026-12-22 by a research agent that read the code and pages it names. Line numbers are of that day. Schemas, file trees and decisions here are proposals: the plans decide. Folders under `scratchpad` no longer exist.

# Owl's saving in Rust, and what BOB should take

Paths are in `TAO`. `boards.rs` means `crates/owl-core/src/boards.rs`; the Tauri one is `src-tauri/src/boards.rs`. "Tried" = compiled or run by me, offline, in scratch.

## 1. Tables as they are (`db.rs:497-524`, migration 28; settings `db.rs:59-62`)
```sql
CREATE TABLE board_chapters (id TEXT PRIMARY KEY, title TEXT NOT NULL, position INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE boards (id TEXT PRIMARY KEY,
  chapter_id TEXT REFERENCES board_chapters(id) ON DELETE SET NULL,
  title TEXT NOT NULL, scene TEXT NOT NULL DEFAULT '', words TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE board_files (board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  file_id TEXT NOT NULL, mime TEXT NOT NULL, data_url TEXT NOT NULL, created_at INTEGER NOT NULL,
  PRIMARY KEY (board_id, file_id));
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
```
Ids are UUID v4 text; times are seconds. `words` only feeds Owl's search (`search.rs:101`).

## 2. Functions (all return `crate::Result<T>` = `Result<T, owl_core::Error>`)
On `impl Db` (`boards.rs:127-310`), all `&self`:
- `boards() -> Vec<BoardSummary>`; `board(id: &str) -> Board`; `board_files(id: &str) -> Vec<BoardFile>`
- `add_board(chapter_id: Option<&str>, title: &str) -> BoardSummary`; `rename_board(id, title: &str) -> ()`; `move_board(id: &str, chapter_id: Option<&str>, position: i64) -> ()`; `delete_board(id: &str) -> ()` (final)
- `save_board(id: &str, scene: &str, base_version: i64, new_files: &[BoardFile], force: bool) -> BoardSave`
- `board_library() -> String`; `save_board_library(items: &str) -> ()`; four chapter functions
- `pub(crate) fn read_scene(scene: &str) -> Result<(String, HashSet<String>)>` (:79): words and live picture ids
- `get_setting(&self, key: &str) -> Result<Option<String>>`, `set_setting(&self, key: &str, value: &str) -> Result<()>` (`db.rs:1747-1757`)

`board_pdf.rs`: `bytes_from_base64(text: &str, limit: usize, what: &str) -> Result<Vec<u8>>` (:16), `jpeg_size(&[u8]) -> Result<(u32, u32)>` (:79), `pdf_from_jpegs(title: &str, pages: &[Vec<u8>]) -> Result<Vec<u8>>` (:95).

Helpers to copy: `non_empty`, `expect_one`, `now`, `new_id` (`db.rs`), `bounded` (`bookmarks.rs:65`), `safe_name` (`backup.rs:327`).

`Error` (`error.rs`) is a `thiserror` enum that **serializes to a plain string**. BOB needs only `Db(#[from] rusqlite::Error)`, `Io(#[from] std::io::Error)`, `NotFound(&'static str)`, `Invalid(String)`, plus a new `NewerLibrary`. Drop `Http` (it pulls in reqwest), `Keychain`, `NoApiKey`, `Api`, `Codex`.

**Shell.** `struct AppState { db: Mutex<Db>, .. }`; `type CmdResult<T> = Result<T, Error>`; `with_db(&state, |db| ..)` takes the lock and recovers a poisoned one (`lib.rs:137-154`). Setup: `app.path().app_data_dir()?`, then `Db::open` (`lib.rs:3690-3702`). Commands are listed in `generate_handler!` (`lib.rs:3804-3822`). After a successful change Owl emits `"boards-changed"` with `()`; a refused save emits nothing (`src-tauri/src/boards.rs:113-117`). JS sends camelCase arguments (`baseVersion`, `newFiles`), but result fields are snake_case (`kept_files`).

## 3. The version check (`boards.rs:233-293`)
Order: scene size, parse, check each new file, read `version`, total picture size, compare, write. On `!force && base_version != version`, nothing is written and the result is **Ok**, not an error: `{"outcome":"changed_elsewhere","version":N}`. Success: `{"outcome":"saved","version":N+1,"kept_files":[..]}`. `force` skips the comparison entirely.

Front end (`src/components/WhiteboardView.tsx`): saves 1000 ms after a change (:20). "Load theirs" just replaces the canvas (:245), so mine is gone. "Keep mine" is `save(true)`, which resends every picture (:217).

## 4. Pictures and icons
One row per picture per board, as a base64 data URL. The scene never holds pictures (`serializeAsJSON(.., "database")`). `INSERT OR IGNORE`, so a file id never changes content. Pictures the new scene no longer uses are **deleted at that save** (:285-287).

For BOB: catalogue icons are image elements whose `fileId` is `icon-<catalogue id>` (the trial does this: `trials/canvas/src/icons.ts`, `model.ts:75`). Excalidraw's own ids are SHA-1 hex, or `nanoid(40)` where `crypto.subtle` is missing, so a clash is negligible. Rules:
- `read_scene` leaves `icon-*` out of the picture set. `save_board` refuses `icon-*` in `new_files`.
- The front end filters them from `newFiles()`; otherwise every save resends them, because they are never in `kept_files`.
- On load it calls `addFiles` with icons from the catalogue; a missing one gets the generic icon.
- Exports need nothing special: the screen draws them.

## 5. PDF
The screen renders pages with `exportToBlob`: JPEG, quality 0.95, scale 2, at most 16,000,000 px; one page per Excalidraw frame, plus the whole board if anything lies outside (`BoardCanvas.tsx:236-263`). It sends `title` and `pages: string[]` (bare base64). Rust wraps each JPEG unchanged. **Rust uses no fonts**; text is pixels, so it cannot be selected.

Limits: 16 MB per page, 200 pages, 80 MB in all; 44 MB of base64 from the iPad (:25). `save_board_pdf` opens the Mac's save window and returns `Option<String>` (Mac only); `board_pdf` returns bytes for the iPad. Change `Producer` from "Owl".

## 6. Migrations
`const MIGRATIONS: &[&str]`; `PRAGMA user_version` is the number applied; each runs in its own transaction with the version bump (`db.rs:912-922`). `init` sets `foreign_keys = ON; journal_mode = WAL` (:906). rusqlite's default busy timeout is 5 s. Owl makes no copy before migrating.

BOB: same mechanism, starting with one entry (v1). Add two things:
- Refuse `user_version > MIGRATIONS.len()` with `NewerLibrary`. Owl opens such a file silently.
- From v2 on, `VACUUM INTO` a `backups/` folder before migrating.

File: `bob.db`. Identifier: not Owl's `study.owl.desktop` nor the trial's `study.bob.trial`.

## 7. Crates
`bob-core` (tried together: `board_pdf.rs` and its four tests pass with only the import changed; edition 2024; `unsafe_code = "forbid"`):
```toml
serde = { version = "1", features = ["derive"] }
serde_json = "1"
rusqlite = { version = "0.44", features = ["bundled"] }   # SQLite 3.55.0; no "backup"
uuid = { version = "1", features = ["v4"] }
thiserror = "2"
base64 = "0.22"
lopdf = { version = "0.42", default-features = false }    # replaces pdf-extract
# dev: tempfile = "3"
```
Shell, for saving: `tauri` 2, `tauri-build` 2, `tauri-plugin-dialog` 2, serde. The iPad server and icon packs add their own.

Tried on macOS, dev profile: a Tauri shell with one command passes clippy with `unsafe_code = "forbid"` and `unwrap_used`/`expect_used`/`panic` denied, if `main` returns `ExitCode` instead of `.expect(..)`. A release build is UNCONFIRMED.

## 8. Limits in Owl
Name 200 characters, trimmed, not empty. Scene 32 MB and must have an `elements` array. Picture 4 MB (Excalidraw's own limit), 100 MB per board. File id 1-100 bytes, no whitespace; mime `image/*`; URL `data:image/`. iPad request 48 MB (`remote.rs:73`).

**Panics.** None on reachable paths in `boards.rs`, `board_pdf.rs` or the board commands; `unwrap`s are in tests only. Do not copy: `.expect("error while running Owl")` (`lib.rs:4047`); `?` in `setup`, which Tauri turns into `panic!("Failed to setup app")` (tauri 2.13.1 `app.rs:1572`); `version as usize` (`db.rs:914`), which wraps for a negative value. Owl has no `[lints]` and no `forbid`.

## 9. Proposal: schema v1 (tried: creates, cascades, prunes, purges)
```sql
CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL) STRICT;
CREATE TABLE boards (
  id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL,
  look TEXT NOT NULL DEFAULT 'dark' CHECK (look IN ('dark','light')),
  version INTEGER NOT NULL DEFAULT 0,
  elements INTEGER NOT NULL DEFAULT 0,      -- live elements in scene
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  deleted_at INTEGER,                       -- set = in Trash
  scene TEXT NOT NULL DEFAULT '') STRICT;   -- last, so lists need not read past it
CREATE TABLE board_files (
  board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  file_id TEXT NOT NULL, mime TEXT NOT NULL, created_at INTEGER NOT NULL,
  data_url TEXT NOT NULL, PRIMARY KEY (board_id, file_id)) STRICT;
CREATE TABLE board_versions (
  id TEXT PRIMARY KEY NOT NULL,
  board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (reason IN ('auto','replaced','set_aside','before_restore')),
  of_version INTEGER NOT NULL,
  look TEXT NOT NULL CHECK (look IN ('dark','light')),
  elements INTEGER NOT NULL, drawn_at INTEGER NOT NULL, kept_at INTEGER NOT NULL,
  scene TEXT NOT NULL) STRICT;
CREATE INDEX board_versions_by_board ON board_versions(board_id, kept_at);
CREATE TABLE board_version_files (
  version_id TEXT NOT NULL REFERENCES board_versions(id) ON DELETE CASCADE,
  file_id TEXT NOT NULL, PRIMARY KEY (version_id, file_id)) STRICT, WITHOUT ROWID;
```
**Save:** `save_board(&self, id, scene, look, base_version, new_files, on_conflict: OnConflict) -> Result<BoardSave>`, everything in one transaction.
- `Ask`: as Owl.
- `KeepMine`: the stored board becomes a `replaced` version, then mine is written.
- `SetAside`: **my** scene and pictures become a `set_aside` version; the board is untouched. Used by "Load theirs", and when a board is left or hidden with the question still open. Skipped if identical to the newest `set_aside`.

`Saved` gains `missing_files` (in the scene, not stored; Owl says nothing) and `in_trash`.

**When an earlier version is made**, always from the stored scene before it is overwritten, never from an empty one:
- `auto`: 10 minutes or more since `COALESCE(MAX(kept_at), created_at)`, or `elements` falls from 10 or more to under half in one save.
- `before_restore`: before going back. Restoring is a normal version-checked save with a new number.

**How many:** newest 20 `auto` per board; the other three for 30 days. A synthetic board of 80 pieces and 120 arrows is 428 KB as Excalidraw writes it and 261 KB compact, so about 5-9 MB per board.

**Pictures:** delete only when neither the scene nor any version uses them.

**Trash:** `trash_board`, `restore_board`, `trashed_boards`, `empty_trash`, `purge_trash(now: i64)`. Purge at start and when Trash opens. `boards()` hides trashed boards.

**Port these tests:** `boards.rs:348-455`, `db.rs:2117`. **Add:** each `OnConflict`; pictures surviving for versions; pruning; purge at exactly 30 days; newer library refused; save into Trash.

## TRAPS
1. Owl's picture clean-up would strip pictures from earlier versions.
2. Leaving a board while the conflict question is open loses mine: the unmount save (:292) is refused and ignored.
3. "Load theirs" never sends mine to Rust. Without `SetAside` there is nothing to keep.
4. An iPad save to a board just deleted on the Mac gets `NotFound` and loses strokes. Accept it into the trashed row and return `in_trash`. Also save pending changes before trashing.
5. Excalidraw empties its scene while closing (`BoardCanvas.tsx:169-176`). Keep Owl's `last`/`closed` guard; the element-drop rule is the second net.
6. Owl's non-`async` commands run on the main thread, including parsing the scene. Use `#[tauri::command(async)]` for save, load and versions (tried).
7. A damaged, locked or newer library makes the app vanish. Handle it in `setup`: show a dialog, then exit.
8. Owl's limits do not fit one iPad request: "Keep mine" fails once a board's pictures pass roughly 36 MB.
9. `create_dir_all(&dir)` must run before `Connection::open`; Owl gets it only by creating `files/` first.
10. Errors must stay strings unless `transport.ts:45` and `errorText` (`api.ts:552`) change too.
11. The check reads `version` outside the transaction (:248, :273). Safe only with one connection behind the mutex.

## DECISIONS NEEDED
1. **Retention (10 min / 20 / 30 days):** accept; small, and choices last as long as Trash.
2. **Limits:** scene 8 MB, pictures 24 MB per board, sending compact JSON; about 41 MB worst case, under 48.
3. **Chapters, order, `words`, shape library:** leave out; the design does not ask for them. Sort by `updated_at`.
4. **`look`:** a column passed with each save. The canvas part must settle undo, since undoing a recolour does not change the column. Excalidraw's history does track `viewBackgroundColor`, so the look could be derived from it.
5. **Icon packs:** files in the data folder, not in v1 tables, as the design says.
6. **Whole-library backup:** not in step 1; the design does not list it.
7. **"Delete forever" for one board:** leave out; "Empty Trash" and 30 days are enough.
