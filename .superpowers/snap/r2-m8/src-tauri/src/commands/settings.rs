//! What the learner chose for Claude.

use bob_core::{Result, Settings};
use serde::{Deserialize, Serialize};
use tauri::State;

use crate::library::Library;

/// A setting and its new value.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ChangeSetting {
    pub key: String,
    pub value: String,
}

#[tauri::command(async)]
pub fn settings(library: State<Library>) -> Result<Settings> {
    library.with(|db| db.settings())
}

#[tauri::command(async)]
pub fn change_setting(library: State<Library>, ask: ChangeSetting) -> Result<Settings> {
    library.with(|db| db.change_setting(&ask.key, &ask.value))
}
