//! The chat of a board: what was said, a question, Stop, what became of a proposal, and the steps that teach a stage.

use bob_core::{ChatMessage, News, ProposalState, Result, Teaching, now};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};

use super::apart;
use crate::asking::{Asking, ChatReply, SendChat};
use crate::library::Library;

/// The event that tells the main window what comes of an answer.
pub const CHAT_TEXT: &str = "chat-text";

/// A piece of an answer on its way.
#[derive(Clone, Serialize)]
pub struct ChatText<'a> {
    pub request_id: &'a str,
    pub text: &'a str,
    /// The answer starts over: all its text so far goes.
    pub again: bool,
}

impl<'a> ChatText<'a> {
    pub fn of(request_id: &'a str, news: News<'a>) -> Self {
        match news {
            News::Text(text) => Self { request_id, text, again: false },
            News::Again => Self { request_id, text: "", again: true },
        }
    }
}

/// The board whose chat is meant.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ChatOf {
    pub board_id: String,
}

/// The question to stop, by the name that `send_chat` or `write_challenge` was given for it.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct StopChat {
    pub request_id: String,
}

/// What the learner did with the proposal of a message.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SettleProposal {
    pub message_id: String,
    pub state: ProposalState,
}

/// The stage of a board whose steps are meant.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TeachingOf {
    pub board_id: String,
    pub stage: u8,
}

#[tauri::command(async)]
pub fn chat(library: State<Library>, ask: ChatOf) -> Result<Vec<ChatMessage>> {
    library.with(|db| db.chat(&ask.board_id))
}

#[tauri::command(async)]
pub fn clear_chat(library: State<Library>, ask: ChatOf) -> Result<()> {
    library.with(|db| db.clear_chat(&ask.board_id))
}

/// Each piece goes to the window as it comes, the last one before this answers. They are not joined, because that would
/// win nothing: sending one was measured at 0.02 ms, and Claude writes at most some hundred of them in a second.
#[tauri::command]
pub async fn send_chat(app: AppHandle, ask: SendChat) -> Result<ChatReply> {
    apart(app, move |app| {
        let tell = |news: News<'_>| {
            // `emit_to` does not wait for the main thread, which may be waiting for this question to end.
            // A piece that is lost does no harm: the messages at the end hold the whole answer.
            if let Err(e) = app.emit_to("main", CHAT_TEXT, ChatText::of(&ask.request_id, news)) {
                eprintln!("BOB could not show a piece of an answer: {e}");
            }
        };
        app.state::<Asking>().send(&app.state::<Library>(), &ask, now(), tell)
    })
    .await
}

#[tauri::command(async)]
pub fn stop_chat(asking: State<Asking>, ask: StopChat) {
    asking.stop(&ask.request_id);
}

#[tauri::command(async)]
pub fn settle_proposal(library: State<Library>, ask: SettleProposal) -> Result<()> {
    library.with(|db| db.settle_proposal(&ask.message_id, ask.state))
}

#[tauri::command(async)]
pub fn teaching(library: State<Library>, ask: TeachingOf) -> Result<Option<Teaching>> {
    library.with(|db| db.teaching(&ask.board_id, ask.stage))
}
