//! Everything BOB knows about its library, one SQLite file, and about asking Claude. No Tauri here.

mod boards;
mod challenge;
mod chat;
mod claude;
mod db;
mod design;
mod error;
mod packs;
mod proposal;
mod saving;
mod settings;
mod teaching;
mod trash;
mod versions;

pub use boards::{Board, BoardSummary};
pub use challenge::{
    Answer, Attempt, AttemptAt, Challenge, ChallengeSummary, DeepDive, Difficulty, Going, STAGES, StageGuide, writing,
};
pub use chat::{About, Aim, Asked, ChatMessage, NO_ADDRESS, NewAnswer, ProposalState, Role, answered, explaining, plain, prompt};
pub use claude::{Ended, Engine, News, Payer, Prompt, Room, Said, SignIn, Stopper, ask, find_claude, sign_in};
pub use db::Db;
pub use design::{Described, Design, Drawn, Group, Heads, Link, Piece};
pub use error::{Error, Result};
pub use packs::{IconPack, PackAdded, PackIcon, ReadPack, icon_pack_page, read_icon_pack};
pub use proposal::{Change, Edit, Proposal, Spoken};
pub use saving::{BoardFile, BoardSave, OnConflict, SaveBoard};
pub use settings::{Choice, Settings};
pub use teaching::{Scene, Step, Teaching, Thing, Tie};
pub use versions::{Reason, VersionContent, VersionSummary};

/// The time now, in whole seconds since 1970. A clock set before 1970 gives 0.
///
/// The functions of this crate that record a time take it as `now` and never ask the clock,
/// so this is for their callers.
#[must_use]
pub fn now() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |since| i64::try_from(since.as_secs()).unwrap_or(i64::MAX))
}
