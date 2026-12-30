//! One command for each core function. Each runs off the main thread, takes the library and at most one more
//! argument, named `ask`, and gives the core's answer or its sentence of failure.

use bob_core::{Board, BoardSave, BoardSummary, Result, SaveBoard, VersionContent, VersionSummary, now};
use serde::{Deserialize, Serialize};
use tauri::State;

use crate::library::Library;

/// The name of a new board.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AddBoard {
    pub title: String,
}

/// A board and its new name.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RenameBoard {
    pub id: String,
    pub title: String,
}

/// One board.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct OneBoard {
    pub id: String,
}

/// The board whose earlier versions are asked for.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct VersionsOf {
    pub board_id: String,
}

/// One earlier version.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct OneVersion {
    pub board_id: String,
    pub version_id: String,
}

#[tauri::command(async)]
pub fn boards(library: State<Library>) -> Result<Vec<BoardSummary>> {
    library.with(|db| db.boards())
}

#[tauri::command(async)]
pub fn add_board(library: State<Library>, ask: AddBoard) -> Result<BoardSummary> {
    library.with(|db| db.add_board(&ask.title, now()))
}

#[tauri::command(async)]
pub fn rename_board(library: State<Library>, ask: RenameBoard) -> Result<()> {
    library.with(|db| db.rename_board(&ask.id, &ask.title))
}

#[tauri::command(async)]
pub fn board(library: State<Library>, ask: OneBoard) -> Result<Board> {
    library.with(|db| db.board(&ask.id))
}

#[tauri::command(async)]
pub fn save_board(library: State<Library>, ask: SaveBoard) -> Result<BoardSave> {
    library.with(|db| db.save_board(&ask, now()))
}

#[tauri::command(async)]
pub fn board_versions(library: State<Library>, ask: VersionsOf) -> Result<Vec<VersionSummary>> {
    library.with(|db| db.board_versions(&ask.board_id))
}

#[tauri::command(async)]
pub fn board_version(library: State<Library>, ask: OneVersion) -> Result<VersionContent> {
    library.with(|db| db.board_version(&ask.board_id, &ask.version_id))
}

#[tauri::command(async)]
pub fn restore_board_version(library: State<Library>, ask: OneVersion) -> Result<Board> {
    library.with(|db| db.restore_board_version(&ask.board_id, &ask.version_id, now()))
}

#[tauri::command(async)]
pub fn trash_board(library: State<Library>, ask: OneBoard) -> Result<()> {
    library.with(|db| db.trash_board(&ask.id, now()))
}

#[tauri::command(async)]
pub fn trashed_boards(library: State<Library>) -> Result<Vec<BoardSummary>> {
    library.with(|db| db.trashed_boards())
}

#[tauri::command(async)]
pub fn restore_board(library: State<Library>, ask: OneBoard) -> Result<()> {
    library.with(|db| db.restore_board(&ask.id))
}

#[tauri::command(async)]
pub fn empty_trash(library: State<Library>) -> Result<i64> {
    library.with(|db| db.empty_trash())
}
