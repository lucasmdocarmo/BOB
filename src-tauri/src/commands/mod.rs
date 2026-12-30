//! The list of commands. One macro makes both Tauri's handler and the list of names for the tests.

use std::process::Command;

use bob_core::{Error, Result};
use tauri::AppHandle;

mod boards;
mod challenges;
mod chat;
mod claude;
#[cfg(test)]
mod contract;
mod packs;
mod settings;

macro_rules! commands {
    ($($module:ident :: $name:ident),* $(,)?) => {
        pub fn handler() -> impl Fn(tauri::ipc::Invoke) -> bool + Send + Sync + 'static {
            tauri::generate_handler![$($module::$name),*]
        }
        #[cfg(test)]
        pub const NAMES: &[&str] = &[$(stringify!($name)),*];
    };
}

commands![
    boards::boards,
    boards::add_board,
    boards::rename_board,
    boards::board,
    boards::save_board,
    boards::board_versions,
    boards::restore_board_version,
    boards::trash_board,
    boards::trashed_boards,
    boards::restore_board,
    boards::empty_trash,
    packs::icon_packs,
    packs::pack_icons,
    packs::add_icon_pack,
    packs::remove_icon_pack,
    packs::open_pack_page,
    claude::claude_status,
    claude::retry_claude,
    claude::test_claude,
    claude::open_claude_page,
    settings::settings,
    settings::change_setting,
    chat::chat,
    chat::clear_chat,
    chat::send_chat,
    chat::stop_chat,
    chat::settle_proposal,
    chat::teaching,
    challenges::challenges,
    challenges::start_challenge,
    challenges::attempt,
    challenges::open_stage,
    challenges::mark_solved,
    challenges::finish_question,
    challenges::save_answer,
    challenges::marking_guide,
    challenges::write_challenge,
    challenges::remove_challenge,
];

/// Runs `work` on a thread of its own. For what waits for the Claude program, which can take minutes: the other
/// commands share a few threads, and a save must never wait for a free one.
async fn apart<T: Send + 'static>(app: AppHandle, work: impl FnOnce(&AppHandle) -> Result<T> + Send + 'static) -> Result<T> {
    let worked = tauri::async_runtime::spawn_blocking(move || work(&app)).await;
    // This fails only when `work` panicked, and that has been printed already.
    worked.unwrap_or_else(|_| Err(Error::Claude("Something went wrong inside BOB. Try again.".into())))
}

/// Opens `page` in the learner's browser. `name` stands for it in the sentence of a failure.
fn open_in_browser(page: &str, name: &str) -> Result<()> {
    let cause = match Command::new("/usr/bin/open").arg(page).status() {
        Ok(status) if status.success() => return Ok(()),
        Ok(status) => status.to_string(),
        Err(e) => e.to_string(),
    };
    eprintln!("BOB could not open {page}: {cause}");
    Err(Error::Invalid(format!("BOB could not open {name}: {page}")))
}
