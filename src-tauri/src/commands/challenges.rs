//! Questions, attempts and answers: the list, starting an attempt, its stage and answers, the marking guide, and a
//! question of the learner's own that Claude writes.

use bob_core::{Answer, Attempt, BoardSummary, ChallengeSummary, Db, DeepDive, Difficulty, Error, Result, StageGuide, now};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};

use super::apart;
use crate::asking::Asking;
use crate::library::Library;

/// The stage in which the marking guide opens.
const WRAP_UP: u8 = 9;

/// One question.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct OneChallenge {
    pub id: String,
}

/// What the learner wants to design. It has no `Debug`, so that nothing the learner wrote is printed by mistake.
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct WriteChallenge {
    /// The window's own name for this request. `stop_chat` names it, as for a question about a board.
    pub request_id: String,
    pub question: String,
}

/// The board whose attempt is meant.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AttemptOf {
    pub board_id: String,
}

/// The stage that the learner opens.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct OpenStage {
    pub board_id: String,
    pub stage: u8,
}

/// The stage that a solution of BOB's was taken for.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MarkSolved {
    pub board_id: String,
    pub stage: u8,
}

/// Whether the learner is done with a question.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct FinishQuestion {
    pub board_id: String,
    /// `false` takes it back.
    pub finished: bool,
}

/// The answer of one stage, and the version that the screen started from.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SaveAnswer {
    pub board_id: String,
    pub stage: u8,
    pub text: String,
    pub base_version: i64,
}

/// The new version of an answer.
#[derive(Debug, Serialize)]
pub struct SavedAnswer {
    pub version: i64,
}

/// An attempt as the screens get it: of the marking guide, only the question that opens each stage.
#[derive(Debug, Serialize)]
pub struct AttemptShown {
    pub board_id: String,
    /// The id of its question.
    pub question: String,
    pub title: String,
    pub difficulty: Difficulty,
    pub brief: String,
    pub questions: Vec<String>,
    pub stage: u8,
    pub answers: Vec<Answer>,
    pub finished_at: Option<i64>,
    /// The print of what Claude last compared with a strong answer.
    pub compared: Option<String>,
}

impl From<Attempt> for AttemptShown {
    fn from(Attempt { board_id, question, challenge, stage, answers, finished_at, compared }: Attempt) -> Self {
        let questions = challenge.stages.into_iter().map(|StageGuide { question, .. }| question).collect();
        let (title, difficulty, brief) = (challenge.title, challenge.difficulty, challenge.brief);
        Self { board_id, question, title, difficulty, brief, questions, stage, answers, finished_at, compared }
    }
}

/// The marking guide of one stage.
#[derive(Debug, Serialize)]
pub struct GuideStage {
    pub covers: Vec<String>,
    pub mistakes: Vec<String>,
}

/// The marking guide of a question.
#[derive(Debug, Serialize)]
pub struct Guide {
    pub stages: Vec<GuideStage>,
    pub deep_dives: Vec<DeepDive>,
}

fn shown(db: &Db, board_id: &str) -> Result<Option<AttemptShown>> {
    Ok(db.attempt(board_id)?.map(AttemptShown::from))
}

/// The guide is held back here, and not only by the screens, until the learner is in the last stage.
fn guide(db: &Db, board_id: &str) -> Result<Guide> {
    let Attempt { challenge, stage, .. } = db.attempt(board_id)?.ok_or(Error::NotFound("challenge"))?;
    if stage != WRAP_UP {
        // The screen may show stage 9 while the library could not note it, and nothing here tells the two cases apart.
        return Err(Error::Invalid(format!(
            "The marking guide opens in stage {WRAP_UP}, and BOB has noted stage {stage} for you. If you are in stage {WRAP_UP}, \
             press \"Try again\" at the top."
        )));
    }
    let stages = challenge.stages.into_iter().map(|StageGuide { covers, mistakes, .. }| GuideStage { covers, mistakes });
    Ok(Guide { stages: stages.collect(), deep_dives: challenge.deep_dives })
}

#[tauri::command(async)]
pub fn challenges(library: State<Library>) -> Result<Vec<ChallengeSummary>> {
    library.with(|db| db.challenges())
}

#[tauri::command(async)]
pub fn start_challenge(library: State<Library>, ask: OneChallenge) -> Result<BoardSummary> {
    library.with(|db| db.start_challenge(&ask.id, now()))
}

#[tauri::command(async)]
pub fn attempt(library: State<Library>, ask: AttemptOf) -> Result<Option<AttemptShown>> {
    library.with(|db| shown(db, &ask.board_id))
}

#[tauri::command(async)]
pub fn open_stage(library: State<Library>, ask: OpenStage) -> Result<()> {
    library.with(|db| db.open_stage(&ask.board_id, ask.stage, now()))
}

#[tauri::command(async)]
pub fn mark_solved(library: State<Library>, ask: MarkSolved) -> Result<()> {
    library.with(|db| db.mark_solved(&ask.board_id, ask.stage))
}

#[tauri::command(async)]
pub fn finish_question(library: State<Library>, ask: FinishQuestion) -> Result<()> {
    library.with(|db| db.finish_question(&ask.board_id, ask.finished, now()))
}

#[tauri::command(async)]
pub fn save_answer(library: State<Library>, ask: SaveAnswer) -> Result<SavedAnswer> {
    let version = library.with(|db| db.save_answer(&ask.board_id, ask.stage, &ask.text, ask.base_version, now()))?;
    Ok(SavedAnswer { version })
}

#[tauri::command(async)]
pub fn marking_guide(library: State<Library>, ask: AttemptOf) -> Result<Guide> {
    library.with(|db| guide(db, &ask.board_id))
}

/// The window hears nothing of it until it is kept: it takes a minute or so. Nothing when it was stopped.
#[tauri::command]
pub async fn write_challenge(app: AppHandle, ask: WriteChallenge) -> Result<Option<ChallengeSummary>> {
    apart(app, move |app| app.state::<Asking>().write_challenge(&app.state::<Library>(), &ask.request_id, &ask.question, now()))
        .await
}

#[tauri::command(async)]
pub fn remove_challenge(library: State<Library>, ask: OneChallenge) -> Result<()> {
    library.with(|db| db.remove_challenge(&ask.id))
}

#[cfg(test)]
mod tests {
    use bob_core::{Challenge, Db, Difficulty, Error, STAGES};
    use serde_json::{json, to_string};

    use super::*;

    /// A library with an attempt at a question of the learner's own. Each text of its guide has "SECRET" in it.
    fn started() -> (tempfile::TempDir, Db, String) {
        let stage = |number: usize| json!({ "question": format!("Opening {number}?"), "covers": ["SECRET point"], "mistakes": ["SECRET mistake"] });
        let raw = json!({
            "title": "Parking garage",
            "difficulty": "easy",
            "brief": "Design a parking garage.",
            "stages": (1..=9).map(stage).collect::<Vec<_>>(),
            "deep_dives": [{ "title": "SECRET dive", "covers": ["SECRET of the dive"] }],
        });
        let dir = tempfile::tempdir().unwrap();
        let mut db = Db::open(&dir.path().join("bob.db")).unwrap();
        let id = db.add_challenge(&Challenge::read(&raw.to_string()).unwrap(), 1000).unwrap().id;
        let board_id = db.start_challenge(&id, 2000).unwrap().id;
        (dir, db, board_id)
    }

    #[test]
    fn the_guide_does_not_reach_the_screens_early() {
        let (_dir, mut db, board_id) = started();
        for stage in 1..=9 {
            db.open_stage(&board_id, stage, 3000).unwrap();
            let sent = to_string(&shown(&db, &board_id).unwrap()).unwrap();
            for hidden in ["SECRET", "covers", "mistakes", "deep_dives"] {
                assert!(!sent.contains(hidden), "stage {stage}: {hidden} in {sent}");
            }
        }
        // The learner is in stage 6, or in stage 9 while the library could not note it: BOB cannot tell, and it is true in both.
        db.open_stage(&board_id, 6, 3000).unwrap();
        let why = guide(&db, &board_id).unwrap_err();
        let told = "The marking guide opens in stage 9, and BOB has noted stage 6 for you. If you are in stage 9, press \"Try again\" at \
                    the top.";
        assert!(matches!(&why, Error::Invalid(why) if why == told), "{why}");
        db.open_stage(&board_id, 9, 3001).unwrap();
        let guide = guide(&db, &board_id).unwrap();
        assert_eq!((guide.stages.len(), guide.stages[8].covers[0].as_str()), (9, "SECRET point"));
        assert_eq!(guide.stages[0].mistakes, ["SECRET mistake"]);
        assert_eq!(guide.deep_dives[0].title, "SECRET dive");
    }

    #[test]
    fn an_attempt_is_shown_with_its_opening_questions_and_answers() {
        let (_dir, mut db, board_id) = started();
        db.save_answer(&board_id, 2, "40 a second", 0, 3000).unwrap();
        let attempt = shown(&db, &board_id).unwrap().unwrap();
        assert_eq!((attempt.board_id.as_str(), attempt.title.as_str()), (board_id.as_str(), "Parking garage"));
        assert!(!attempt.question.is_empty());
        assert_eq!((attempt.difficulty, attempt.brief.as_str()), (Difficulty::Easy, "Design a parking garage."));
        assert_eq!(attempt.stage, 1);
        assert_eq!(attempt.questions, (1..=9).map(|n| format!("Opening {n}?")).collect::<Vec<_>>());
        assert_eq!((attempt.answers.len(), attempt.answers[1].text.as_str(), attempt.answers[1].version), (9, "40 a second", 1));
        assert_eq!((attempt.finished_at, attempt.compared), (None, None));
        db.mark_solved(&board_id, 6).unwrap();
        db.finish_question(&board_id, true, 4000).unwrap();
        let attempt = shown(&db, &board_id).unwrap().unwrap();
        assert_eq!((attempt.answers[5].solved, attempt.finished_at), (true, Some(4000)));
    }

    #[test]
    fn a_board_of_its_own_has_no_attempt_and_no_guide() {
        let (_dir, mut db, _) = started();
        let plain = db.add_board("Notes", 3000).unwrap().id;
        for board_id in [plain.as_str(), "nobody"] {
            assert!(shown(&db, board_id).unwrap().is_none());
            assert!(matches!(guide(&db, board_id), Err(Error::NotFound("challenge"))));
        }
    }

    #[test]
    fn the_screens_name_the_nine_stages_as_the_core_does() {
        let file = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../src/challenge/stages.ts");
        let page = std::fs::read_to_string(file).unwrap();
        let (_, after) = page.split_once("export const STAGES: readonly string[] = ").expect("STAGES is one plain list");
        let (list, _) = after.split_once(';').unwrap();
        let theirs: Vec<String> = serde_json::from_str(list).unwrap();
        assert_eq!(theirs, STAGES);
    }
}
