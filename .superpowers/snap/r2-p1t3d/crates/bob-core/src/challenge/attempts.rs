//! The learner's own questions and the attempts in the library.

use std::collections::BTreeMap;

use rusqlite::{OptionalExtension, Row, TransactionBehavior, params};
use serde::Serialize;

use super::{NOW, widened, written};
use crate::boards::new_board;
use crate::{BoardSummary, Challenge, Db, Difficulty, Error, Result, STAGES};

/// The most characters of an answer. The sentence in `save_answer` says it too.
const ANSWER_LIMIT: usize = 10_000;

/// What the learner wrote in the document for one stage.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize)]
pub struct Answer {
    pub text: String,
    /// How often it was saved.
    pub version: i64,
    /// What Claude's last review of the stage said. `None` when there was none.
    pub ready: Option<bool>,
    /// The learner took a solution of BOB's for it.
    pub solved: bool,
    /// The print of what that review judged, as the screen made it. `None` where BOB does not know what it was.
    pub judged: Option<String>,
}

/// A board on which the learner works on a question, with the document beside it.
///
/// It has no `Serialize`, so that it cannot be sent to the screens as it is: it holds the marking guide, which
/// they get in the last stage only.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Attempt {
    pub board_id: String,
    /// The id of its question, which may have been removed since.
    pub question: String,
    /// The question as it was at the start.
    pub challenge: Challenge,
    /// The stage that is open, from 1.
    pub stage: u8,
    /// One for each of the [`STAGES`].
    pub answers: Vec<Answer>,
    /// When the learner finished the question. It can be worked on all the same.
    pub finished_at: Option<i64>,
    /// The print of what Claude last compared with a strong answer.
    pub compared: Option<String>,
}

/// Where an attempt stands, for the lists of boards.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct AttemptAt {
    /// The title of the question. The board may have another name by now.
    pub title: String,
    pub stage: u8,
    pub finished: bool,
}

/// The attempt with which the learner can go on.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Going {
    pub board_id: String,
    pub stage: u8,
    pub finished: bool,
}

/// A question as the list of questions shows it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ChallengeSummary {
    pub id: String,
    pub title: String,
    pub difficulty: Difficulty,
    pub brief: String,
    /// The learner asked for it. The others come with BOB.
    pub own: bool,
    /// Of the attempts that are not in the Trash, the one that was worked on last.
    pub going: Option<Going>,
}

impl ChallengeSummary {
    fn of(id: &str, challenge: &Challenge, own: bool, going: Option<Going>) -> ChallengeSummary {
        let Challenge { title, difficulty, brief, .. } = challenge;
        ChallengeSummary { id: id.into(), title: title.clone(), difficulty: *difficulty, brief: brief.clone(), own, going }
    }
}

/// The numbers of the stages, from 1.
fn stages() -> impl Iterator<Item = u8> {
    (1..).zip(STAGES).map(|(stage, _)| stage)
}

fn checked_stage(stage: u8) -> Result<()> {
    if stages().any(|known| known == stage) { Ok(()) } else { Err(Error::Invalid("BOB has no such stage.".into())) }
}

/// The outcome of a statement that names one question or one attempt, from the count of rows it changed.
fn found(rows: usize) -> Result<()> {
    if rows == 0 { Err(Error::NotFound("challenge")) } else { Ok(()) }
}

/// A question as its column keeps it.
fn as_json(challenge: &Challenge) -> Result<String> {
    serde_json::to_string(challenge).map_err(|why| Error::Invalid(format!("BOB could not keep this challenge: {why}")))
}

/// Reads such a column again, as it was kept: a later BOB may have other limits, and they do not hold for a question
/// that the learner works on. One of seven stages is widened, as its answers were when the library got nine. Nothing when
/// it cannot be read, also when its bytes are no letters.
fn kept(row: &Row<'_>, column: usize) -> rusqlite::Result<Option<Challenge>> {
    let content = row.get_ref(column)?;
    let mut found: Option<Challenge> = content.as_bytes().ok().and_then(|json| serde_json::from_slice(json).ok());
    if let Some(challenge) = found.as_mut().filter(|challenge| challenge.stages.len() == NOW.len()) {
        challenge.stages = widened(std::mem::take(&mut challenge.stages));
    }
    Ok(found)
}

impl Db {
    /// The questions: those that come with BOB in their order, then the learner's own, the newest first. An own one
    /// that cannot be read is left out, so that it does not hide the others.
    ///
    /// # Errors
    ///
    /// [`Error::Db`] when the library cannot be read.
    pub fn challenges(&self) -> Result<Vec<ChallengeSummary>> {
        let mut going = self.going()?;
        let mut all: Vec<_> =
            written().iter().map(|(id, challenge)| ChallengeSummary::of(id, challenge, false, going.remove(*id))).collect();
        let own: Vec<(String, Option<Challenge>)> = self
            .conn
            .prepare("SELECT id, content FROM challenges ORDER BY created_at DESC, rowid DESC")?
            .query_map([], |row| Ok((row.get(0)?, kept(row, 1)?)))?
            .collect::<rusqlite::Result<_>>()?;
        for (id, challenge) in own {
            if let Some(challenge) = challenge {
                all.push(ChallengeSummary::of(&id, &challenge, true, going.remove(&id)));
            }
        }
        Ok(all)
    }

    /// For each question that has an attempt outside the Trash, the one that was worked on last: in the document, or
    /// on the canvas.
    fn going(&self) -> Result<BTreeMap<String, Going>> {
        // In this order the one that was worked on last is what stays in the map. Two of the same second go by which was
        // started later.
        let going = self
            .conn
            .prepare(
                "SELECT attempts.challenge_id, attempts.board_id, attempts.stage, attempts.finished_at IS NOT NULL
                 FROM attempts JOIN boards ON boards.id = attempts.board_id
                 WHERE boards.deleted_at IS NULL
                 ORDER BY max(attempts.worked_at, boards.updated_at), attempts.rowid",
            )?
            .query_map([], |row| Ok((row.get(0)?, Going { board_id: row.get(1)?, stage: row.get(2)?, finished: row.get(3)? })))?
            .collect::<rusqlite::Result<_>>()?;
        Ok(going)
    }

    /// Adds a question of the learner's own, as [`Challenge::read`] gave it, at `now`.
    ///
    /// # Errors
    ///
    /// [`Error::Db`] when the library cannot be written.
    pub fn add_challenge(&mut self, challenge: &Challenge, now: i64) -> Result<ChallengeSummary> {
        let id = uuid::Uuid::new_v4().to_string();
        self.conn.execute(
            "INSERT INTO challenges (id, content, created_at) VALUES (?1, ?2, ?3)",
            params![id, as_json(challenge)?, now],
        )?;
        Ok(ChallengeSummary::of(&id, challenge, true, None))
    }

    /// Removes a question of the learner's own for good. Its attempts stay: each has its own copy.
    ///
    /// # Errors
    ///
    /// [`Error::NotFound`] when the learner has no question with this id, also when it is one that comes with BOB,
    /// and [`Error::Db`] when the library cannot be written.
    pub fn remove_challenge(&mut self, id: &str) -> Result<()> {
        found(self.conn.execute("DELETE FROM challenges WHERE id = ?1", [id])?)
    }

    /// Starts an attempt at `now`: a board named as the question, with a copy of the question and an empty answer
    /// for each stage. Earlier attempts at the question stay.
    ///
    /// # Errors
    ///
    /// [`Error::NotFound`] when there is no question with this id, and [`Error::Db`] when the library cannot be
    /// written. No board is added then.
    pub fn start_challenge(&mut self, id: &str, now: i64) -> Result<BoardSummary> {
        let tx = self.conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let challenge = match written().iter().find(|(known, _)| *known == id) {
            Some((_, challenge)) => challenge.clone(),
            None => tx
                .query_row("SELECT content FROM challenges WHERE id = ?1", [id], |row| kept(row, 0))
                .optional()?
                .flatten()
                .ok_or(Error::NotFound("challenge"))?,
        };
        let board = new_board(&tx, &challenge.title, now)?;
        // The table gives a new attempt the first stage, and a new answer no text and the version 0.
        tx.execute(
            "INSERT INTO attempts (board_id, challenge_id, title, challenge, worked_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![board.id, id, challenge.title, as_json(&challenge)?, now],
        )?;
        for stage in stages() {
            tx.execute("INSERT INTO attempt_stages (board_id, stage) VALUES (?1, ?2)", params![board.id, stage])?;
        }
        tx.commit()?;
        Ok(BoardSummary { attempt: Some(AttemptAt { title: challenge.title, stage: 1, finished: false }), ..board })
    }

    /// The attempt on a board, also on one in the Trash. `None` for a board of the learner's own and for one that is
    /// not there.
    ///
    /// # Errors
    ///
    /// [`Error::Invalid`] when the copy of its question cannot be read, and [`Error::Db`] when the library cannot.
    pub fn attempt(&self, board_id: &str) -> Result<Option<Attempt>> {
        let sql = "SELECT challenge, stage, challenge_id, finished_at, compared FROM attempts WHERE board_id = ?1";
        let read = |row: &Row<'_>| Ok((kept(row, 0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?));
        let row = self.conn.query_row(sql, [board_id], read).optional()?;
        let Some((challenge, stage, question, finished_at, compared)) = row else { return Ok(None) };
        let challenge = challenge.ok_or_else(|| Error::Invalid("BOB could not read the challenge of this board.".into()))?;
        let mut answers: BTreeMap<u8, Answer> = self
            .conn
            .prepare("SELECT stage, text, version, ready, solved, judged FROM attempt_stages WHERE board_id = ?1")?
            .query_map([board_id], |row| {
                let (text, version, ready) = (row.get(1)?, row.get(2)?, row.get(3)?);
                Ok((row.get(0)?, Answer { text, version, ready, solved: row.get(4)?, judged: row.get(5)? }))
            })?
            .collect::<rusqlite::Result<_>>()?;
        let answers = stages().map(|stage| answers.remove(&stage).unwrap_or_default()).collect();
        Ok(Some(Attempt { board_id: board_id.into(), question, challenge, stage, answers, finished_at, compared }))
    }

    /// Records that the learner opened a stage at `now`.
    ///
    /// # Errors
    ///
    /// [`Error::Invalid`] when there is no such stage, [`Error::NotFound`] when the board has no attempt, and
    /// [`Error::Db`] when the library cannot be written.
    pub fn open_stage(&mut self, board_id: &str, stage: u8, now: i64) -> Result<()> {
        checked_stage(stage)?;
        // Not `boards.updated_at`: the earlier versions of the drawing are timed by it.
        let sql = "UPDATE attempts SET stage = ?2, worked_at = ?3 WHERE board_id = ?1";
        found(self.conn.execute(sql, params![board_id, stage, now])?)
    }

    /// Records that the learner took a solution of BOB's for a stage that no message of the chat tells of, such as that of a
    /// lesson.
    ///
    /// # Errors
    ///
    /// [`Error::Invalid`] when there is no such stage, [`Error::NotFound`] when the board has no attempt, and
    /// [`Error::Db`] when the library cannot be written.
    pub fn mark_solved(&mut self, board_id: &str, stage: u8) -> Result<()> {
        checked_stage(stage)?;
        let sql = "UPDATE attempt_stages SET solved = 1 WHERE board_id = ?1 AND stage = ?2";
        found(self.conn.execute(sql, params![board_id, stage])?)
    }

    /// Records that the learner finished the question at `now`, or takes that back. One that is finished already keeps its time.
    ///
    /// # Errors
    ///
    /// [`Error::NotFound`] when the board has no attempt, and [`Error::Db`] when the library cannot be written.
    pub fn finish_question(&mut self, board_id: &str, finished: bool, now: i64) -> Result<()> {
        // It counts as work: else the lists could go on telling of another attempt at the same question.
        let sql = "UPDATE attempts SET finished_at = CASE WHEN ?2 THEN coalesce(finished_at, ?3) END, worked_at = ?3 WHERE board_id = ?1";
        found(self.conn.execute(sql, params![board_id, finished, now])?)
    }

    /// Keeps the answer of one stage at `now`, letter for letter, and gives its new version. `base_version` is the
    /// version that the screen started from. What Claude's last review said stays, and a board in the Trash takes the
    /// answer too: the save may have been under way when it went there.
    ///
    /// # Errors
    ///
    /// [`Error::Invalid`] when there is no such stage, when the answer is longer than 10,000 characters, and when
    /// `base_version` is not the version in the library, [`Error::NotFound`] when the board has no attempt, and
    /// [`Error::Db`] when the library cannot be written. Nothing is written then.
    pub fn save_answer(&mut self, board_id: &str, stage: u8, text: &str, base_version: i64, now: i64) -> Result<i64> {
        checked_stage(stage)?;
        if text.chars().count() > ANSWER_LIMIT {
            return Err(Error::Invalid(
                "An answer can have at most 10,000 characters. Make it shorter, so that BOB can keep it.".into(),
            ));
        }
        // The write lock from the start, so that no other save comes between the look at the version and the new text.
        let tx = self.conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let sql = "SELECT version FROM attempt_stages WHERE board_id = ?1 AND stage = ?2";
        let stored: Option<i64> = tx.query_row(sql, params![board_id, stage], |row| row.get(0)).optional()?;
        if stored.ok_or(Error::NotFound("challenge"))? != base_version {
            return Err(Error::Invalid(
                "This answer was changed on another screen. Copy yours, leave the board and open it again.".into(),
            ));
        }
        let version = base_version.saturating_add(1);
        tx.execute(
            "UPDATE attempt_stages SET text = ?3, version = ?4 WHERE board_id = ?1 AND stage = ?2",
            params![board_id, stage, text, version],
        )?;
        // Not `boards.updated_at`: the earlier versions of the drawing are timed by it.
        tx.execute("UPDATE attempts SET worked_at = ?2 WHERE board_id = ?1", params![board_id, now])?;
        tx.commit()?;
        Ok(version)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::challenge::sample;
    use crate::saving::drawing::{library, save, scene};

    /// A question with another name.
    fn named(title: &str) -> Challenge {
        Challenge { title: title.into(), ..sample() }
    }

    fn rows(db: &Db, table: &'static str) -> i64 {
        db.conn.query_row(&format!("SELECT count(*) FROM {table}"), [], |row| row.get(0)).unwrap()
    }

    fn going(db: &Db, id: &str) -> Option<(String, u8)> {
        let all = db.challenges().unwrap();
        all.into_iter().find(|each| each.id == id).unwrap().going.map(|going| (going.board_id, going.stage))
    }

    #[test]
    fn a_start_makes_a_board_with_its_own_copy() {
        let (_dir, mut db, plain) = library();
        let question = db.add_challenge(&sample(), 1000).unwrap();
        let board = db.start_challenge(&question.id, 2000).unwrap();
        assert_eq!((board.title.as_str(), board.version, board.updated_at), ("Parking garage", 0, 2000));
        assert_eq!(db.boards().unwrap()[0], board);
        let empty = Answer { text: String::new(), version: 0, ready: None, solved: false, judged: None };
        let attempt = Attempt {
            board_id: board.id.clone(),
            question: question.id.clone(),
            challenge: sample(),
            stage: 1,
            answers: vec![empty; 9],
            finished_at: None,
            compared: None,
        };
        assert_eq!(db.attempt(&board.id).unwrap().as_ref(), Some(&attempt));
        db.remove_challenge(&question.id).unwrap();
        assert_eq!(db.attempt(&board.id).unwrap().as_ref(), Some(&attempt));
        // Neither a board of the learner's own nor one that is not there is an attempt.
        assert_eq!(db.attempt(&plain).unwrap(), None);
        assert_eq!(db.attempt("nobody").unwrap(), None);
    }

    /// The BOB before kept a question of the learner's own with seven stages.
    #[test]
    fn a_question_that_was_kept_with_seven_stages_is_read_with_nine() {
        let (_dir, mut db, _) = library();
        let mut seven = sample();
        seven.stages.truncate(7);
        let id = db.add_challenge(&seven, 1000).unwrap().id;
        let board = db.start_challenge(&id, 2000).unwrap().id;
        let challenge = db.attempt(&board).unwrap().unwrap().challenge;
        assert_eq!(challenge.stages.len(), 9);
        assert_eq!(challenge.stages[8], seven.stages[6]);
    }

    #[test]
    fn an_attempt_names_its_question() {
        let (_dir, mut db, _) = library();
        let written = db.start_challenge("url-shortener", 2000).unwrap();
        assert_eq!(db.attempt(&written.id).unwrap().unwrap().question, "url-shortener");
        // Also when the learner has removed it since.
        let own = db.add_challenge(&sample(), 1000).unwrap().id;
        let board = db.start_challenge(&own, 2001).unwrap();
        db.remove_challenge(&own).unwrap();
        assert_eq!(db.attempt(&board.id).unwrap().unwrap().question, own);
    }

    #[test]
    fn a_question_that_is_not_there_starts_nothing() {
        let (_dir, mut db, _) = library();
        assert!(matches!(db.start_challenge("nothing", 2000), Err(Error::NotFound("challenge"))));
        // The board does not stay without its attempt.
        let question = db.add_challenge(&sample(), 1000).unwrap();
        db.conn
            .execute_batch("CREATE TRIGGER no_stages BEFORE INSERT ON attempt_stages BEGIN SELECT RAISE(ABORT, 'no'); END")
            .unwrap();
        assert!(matches!(db.start_challenge(&question.id, 2000), Err(Error::Db(_))));
        assert_eq!((rows(&db, "boards"), rows(&db, "attempts")), (1, 0));
    }

    #[test]
    fn answers_are_kept_with_a_version() {
        let (_dir, mut db, plain) = library();
        let question = db.add_challenge(&sample(), 1000).unwrap();
        let id = db.start_challenge(&question.id, 2000).unwrap().id;
        assert_eq!(db.save_answer(&id, 2, " 40 a second\n", 0, 3000).unwrap(), 1);
        let late = db.save_answer(&id, 2, "400 a second", 0, 3001);
        let sentence = "This answer was changed on another screen. Copy yours, leave the board and open it again.";
        assert!(matches!(late, Err(Error::Invalid(why)) if why == sentence));
        assert!(matches!(db.save_answer(&id, 2, "x", 2, 3001), Err(Error::Invalid(_))));
        assert!(matches!(db.save_answer(&id, 2, &"é".repeat(10_001), 1, 3001), Err(Error::Invalid(_))));
        for stage in [0, 10, u8::MAX] {
            assert!(matches!(db.save_answer(&id, stage, "x", 0, 3001), Err(Error::Invalid(_))));
        }
        // What was refused changed nothing: the words are those of version 1, as they were typed.
        let answers = db.attempt(&id).unwrap().unwrap().answers;
        assert_eq!(answers[1], Answer { text: " 40 a second\n".into(), version: 1, ..Answer::default() });
        assert_eq!(rows(&db, "attempt_stages"), 9);
        // Each stage has its own version, and the longest answer fits. The mark of the last review stays.
        db.conn.execute("UPDATE attempt_stages SET ready = stage = 2 WHERE stage IN (2, 3)", []).unwrap();
        assert_eq!(db.save_answer(&id, 9, &"é".repeat(10_000), 0, 3002).unwrap(), 1);
        assert_eq!(db.save_answer(&id, 2, "", 1, 3003).unwrap(), 2);
        let answers = db.attempt(&id).unwrap().unwrap().answers;
        let marks: Vec<_> = answers.iter().map(|answer| answer.ready).collect();
        assert_eq!(marks, [None, Some(true), Some(false), None, None, None, None, None, None]);
        let kept: Vec<_> = answers.iter().map(|answer| (answer.text.chars().count(), answer.version)).collect();
        assert_eq!(kept, [(0, 0), (0, 2), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (10_000, 1)]);
        for nobody in [plain.as_str(), "nobody"] {
            assert!(matches!(db.save_answer(nobody, 1, "x", 0, 3004), Err(Error::NotFound("challenge"))));
        }
        // An answer that arrives late is kept, as a drawing is.
        db.trash_board(&id, 4000).unwrap();
        assert_eq!(db.save_answer(&id, 1, "x", 0, 4001).unwrap(), 1);
    }

    #[test]
    fn the_stage_of_an_attempt_is_kept() {
        let (dir, mut db, plain) = library();
        let question = db.add_challenge(&sample(), 1000).unwrap();
        let id = db.start_challenge(&question.id, 2000).unwrap().id;
        let other = db.start_challenge(&question.id, 2000).unwrap().id;
        db.open_stage(&id, 9, 2001).unwrap();
        for stage in [0, 10] {
            assert!(matches!(db.open_stage(&id, stage, 2002), Err(Error::Invalid(_))));
        }
        for nobody in [plain.as_str(), "nobody"] {
            assert!(matches!(db.open_stage(nobody, 1, 2002), Err(Error::NotFound("challenge"))));
        }
        let again = Db::open(&dir.path().join("bob.db")).unwrap();
        let at = |id: &str| again.attempt(id).unwrap().map(|attempt| attempt.stage);
        assert_eq!((at(&id), at(&other)), (Some(9), Some(1)));
    }

    #[test]
    fn the_lists_say_where_an_attempt_stands() {
        let (_dir, mut db, plain) = library();
        let question = db.add_challenge(&sample(), 1000).unwrap().id;
        assert_eq!(going(&db, &question), None);
        let first = db.start_challenge(&question, 2000).unwrap().id;
        // Of two that were started in the same second, the later one counts.
        let second = db.start_challenge(&question, 2000).unwrap().id;
        assert_eq!(going(&db, &question), Some((second.clone(), 1)));
        // Opening a stage is work, an answer is, and so is a change of the drawing.
        db.open_stage(&first, 1, 2500).unwrap();
        assert_eq!(going(&db, &question), Some((first.clone(), 1)));
        db.open_stage(&second, 3, 3000).unwrap();
        db.rename_board(&second, "Mine").unwrap();
        let boards = db.boards().unwrap();
        let at = |id: &str| boards.iter().find(|board| board.id == id).unwrap().attempt.clone();
        assert_eq!(at(&second), Some(AttemptAt { title: "Parking garage".into(), stage: 3, finished: false }));
        assert_eq!((at(&first).map(|at| at.stage), at(&plain)), (Some(1), None));

        db.save_answer(&first, 1, "Cars", 0, 4000).unwrap();
        assert_eq!(going(&db, &question), Some((first.clone(), 1)));
        db.save_board(&save(&second, 0, scene(3)), 5000).unwrap();
        assert_eq!(going(&db, &question), Some((second.clone(), 3)));
        db.trash_board(&second, 6000).unwrap();
        assert_eq!(db.trashed_boards().unwrap()[0].attempt.as_ref().map(|at| at.stage), Some(3));
        assert_eq!(going(&db, &question), Some((first.clone(), 1)));
        db.trash_board(&first, 6000).unwrap();
        assert_eq!(going(&db, &question), None);
        db.restore_board(&second).unwrap();
        assert_eq!(going(&db, &question), Some((second, 3)));
    }

    #[test]
    fn a_question_is_finished_and_taken_up_again() {
        let (dir, mut db, plain) = library();
        let question = db.add_challenge(&sample(), 1000).unwrap().id;
        let [first, second] = [2000, 2001].map(|now| db.start_challenge(&question, now).unwrap().id);
        let told = |db: &Db| {
            let going = db.challenges().unwrap().into_iter().find(|each| each.id == question).unwrap().going.unwrap();
            (going.board_id, going.finished)
        };
        assert_eq!(told(&db), (second.clone(), false));
        // To finish is work too: the lists tell of the attempt that was finished, and not of the other one.
        db.finish_question(&first, true, 3000).unwrap();
        assert_eq!(told(&db), (first.clone(), true));
        // The list of boards says it of the one, and not of the other.
        let ended = |id: &str| db.boards().unwrap().into_iter().find(|each| each.id == id).unwrap().attempt.map(|at| at.finished);
        assert_eq!((ended(&first), ended(&second), ended(&plain)), (Some(true), Some(false), None));
        let again = Db::open(&dir.path().join("bob.db")).unwrap();
        let finished = |id: &str| again.attempt(id).unwrap().unwrap().finished_at;
        assert_eq!((finished(&first), finished(&second)), (Some(3000), None));
        // It can be opened and changed as before, and stays finished.
        db.open_stage(&first, 2, 3001).unwrap();
        db.save_answer(&first, 2, "40 a second", 0, 3002).unwrap();
        assert_eq!(finished(&first), Some(3000));
        // Finished a second time, it keeps the first one.
        db.finish_question(&first, true, 3003).unwrap();
        assert_eq!(finished(&first), Some(3000));
        db.finish_question(&first, false, 3004).unwrap();
        assert_eq!((finished(&first), told(&db)), (None, (first.clone(), false)));
        db.finish_question(&first, true, 3005).unwrap();
        assert_eq!(finished(&first), Some(3005));
        for nobody in [plain.as_str(), "nobody"] {
            for is_finished in [true, false] {
                assert!(matches!(db.finish_question(nobody, is_finished, 4000), Err(Error::NotFound("challenge"))));
            }
        }
    }

    /// A lesson puts a solution on the board without a message in the chat.
    #[test]
    fn a_stage_can_be_marked_as_solved() {
        let (_dir, mut db, plain) = library();
        let question = db.add_challenge(&sample(), 1000).unwrap().id;
        let [id, other] = [2000, 2001].map(|now| db.start_challenge(&question, now).unwrap().id);
        let solved = |db: &Db, id: &str| -> Vec<bool> {
            db.attempt(id).unwrap().unwrap().answers.into_iter().map(|answer| answer.solved).collect()
        };
        for _ in 0..2 {
            db.mark_solved(&id, 6).unwrap();
            assert_eq!(solved(&db, &id), (1..=9).map(|stage| stage == 6).collect::<Vec<_>>());
        }
        assert_eq!(solved(&db, &other), [false; 9]);
        // The words of the learner after it take nothing of it away.
        db.save_answer(&id, 6, "Mine", 0, 3000).unwrap();
        assert!(solved(&db, &id)[5]);
        for stage in [0, 10, u8::MAX] {
            assert!(matches!(db.mark_solved(&id, stage), Err(Error::Invalid(_))));
        }
        for nobody in [plain.as_str(), "nobody"] {
            assert!(matches!(db.mark_solved(nobody, 1), Err(Error::NotFound("challenge"))));
        }
    }

    #[test]
    fn work_in_the_document_is_no_change_of_the_drawing() {
        let (_dir, mut db, _) = library();
        let question = db.add_challenge(&sample(), 1000).unwrap().id;
        let id = db.start_challenge(&question, 2000).unwrap().id;
        db.open_stage(&id, 2, 3000).unwrap();
        db.save_answer(&id, 2, "40 a second", 0, 3001).unwrap();
        assert_eq!(db.boards().unwrap()[0].version, 0);
        // The earlier versions of the drawing are timed by this one, and the list of boards shows another.
        let sql = "SELECT updated_at FROM boards WHERE id = ?1";
        assert_eq!(db.conn.query_row(sql, [&id], |row| row.get::<_, i64>(0)).unwrap(), 2000);
    }

    /// An attempt that was written in a moment ago stood below boards that nobody had touched for an hour.
    #[test]
    fn the_list_of_boards_goes_by_work_in_the_document_too() {
        let (_dir, mut db, plain) = library();
        let question = db.add_challenge(&sample(), 1000).unwrap().id;
        let [first, second] = [2000, 2000].map(|now| db.start_challenge(&question, now).unwrap().id);
        // Which boards the list has, when each was worked on, and that "Continue" opens the first attempt in it.
        let is = |db: &Db, wanted: [(&str, i64); 3]| {
            let boards = db.boards().unwrap();
            assert_eq!(boards.iter().map(|board| (board.id.as_str(), board.updated_at)).collect::<Vec<_>>(), wanted);
            let of_attempts = boards.iter().find(|board| board.attempt.is_some()).map(|board| board.id.clone());
            assert_eq!(going(db, &question).map(|(id, _)| id), of_attempts);
        };
        db.save_board(&save(&plain, 0, scene(1)), 2500).unwrap();
        is(&db, [(&plain, 2500), (&second, 2000), (&first, 2000)]);
        db.save_answer(&first, 1, "Cars", 0, 3000).unwrap();
        is(&db, [(&first, 3000), (&plain, 2500), (&second, 2000)]);
        db.open_stage(&second, 2, 3000).unwrap();
        is(&db, [(&second, 3000), (&first, 3000), (&plain, 2500)]);
        // On the canvas after the document, and in the document after the canvas.
        db.save_board(&save(&first, 0, scene(2)), 4000).unwrap();
        is(&db, [(&first, 4000), (&second, 3000), (&plain, 2500)]);
        db.save_answer(&second, 2, "40 a second", 0, 5000).unwrap();
        is(&db, [(&second, 5000), (&first, 4000), (&plain, 2500)]);
        // What is no work moves nothing.
        db.rename_board(&plain, "Mine").unwrap();
        is(&db, [(&second, 5000), (&first, 4000), (&plain, 2500)]);
        // The Trash goes by when each was thrown away.
        db.trash_board(&second, 6000).unwrap();
        db.trash_board(&plain, 6001).unwrap();
        let trashed: Vec<_> = db.trashed_boards().unwrap().into_iter().map(|board| (board.id, board.updated_at)).collect();
        assert_eq!(trashed, [(plain, 2500), (second, 5000)]);
    }

    #[test]
    fn the_own_questions_come_newest_first() {
        let (_dir, mut db, _) = library();
        for (title, now) in [("At 2", 2), ("At 1", 1), ("At 2, added later", 2)] {
            let added = db.add_challenge(&named(title), now).unwrap();
            assert_eq!((added.title.as_str(), added.own, &added.going), (title, true, &None));
            assert_eq!((added.difficulty, added.brief), (Difficulty::Easy, sample().brief));
            assert!(db.challenges().unwrap().iter().any(|listed| listed.id == added.id));
        }
        let own: Vec<_> = db.challenges().unwrap().into_iter().filter(|each| each.own).map(|each| each.title).collect();
        assert_eq!(own, ["At 2, added later", "At 2", "At 1"]);
        let written = db.challenges().unwrap().into_iter().take_while(|each| !each.own).map(|each| each.id);
        assert_eq!(written.collect::<Vec<_>>(), written_ids());
    }

    fn written_ids() -> Vec<String> {
        written().iter().map(|(id, _)| (*id).to_string()).collect()
    }

    #[test]
    fn a_written_question_cannot_be_removed() {
        let (_dir, mut db, _) = library();
        let own = db.add_challenge(&sample(), 1000).unwrap().id;
        assert!(matches!(db.remove_challenge("nothing"), Err(Error::NotFound("challenge"))));
        assert_eq!(rows(&db, "challenges"), 1);
        db.remove_challenge(&own).unwrap();
        assert!(db.challenges().unwrap().iter().all(|each| each.id != own));
        assert!(matches!(db.remove_challenge(&own), Err(Error::NotFound("challenge"))));
        assert!(matches!(db.start_challenge(&own, 2000), Err(Error::NotFound("challenge"))));
        // One that comes with BOB is there, cannot be removed, and is there still.
        let listed = |db: &Db| db.challenges().unwrap().iter().any(|each| each.id == "url-shortener" && !each.own);
        assert!(listed(&db));
        assert!(matches!(db.remove_challenge("url-shortener"), Err(Error::NotFound("challenge"))));
        assert!(listed(&db));
    }

    #[test]
    fn an_attempt_goes_with_its_board() {
        let (_dir, mut db, _) = library();
        let question = db.add_challenge(&sample(), 1000).unwrap().id;
        let [first, second] = [2000, 2001].map(|now| db.start_challenge(&question, now).unwrap().id);
        db.trash_board(&first, 3000).unwrap();
        assert_eq!((rows(&db, "attempts"), rows(&db, "attempt_stages")), (2, 18));
        db.empty_trash().unwrap();
        assert_eq!((rows(&db, "attempts"), rows(&db, "attempt_stages")), (1, 9));
        assert!(db.attempt(&second).unwrap().is_some());
        // So does the clean-up at start.
        db.trash_board(&second, 4000).unwrap();
        db.clean_up(4000 + 30 * 86_400).unwrap();
        assert_eq!((rows(&db, "attempts"), rows(&db, "attempt_stages")), (0, 0));
        // The question itself is the learner's still.
        assert_eq!(rows(&db, "challenges"), 1);
    }

    #[test]
    fn a_question_that_cannot_be_read_hides_no_other() {
        let (_dir, mut db, _) = library();
        let spoiled = db.add_challenge(&named("Spoiled"), 1000).unwrap().id;
        let whole = db.add_challenge(&named("Whole"), 1000).unwrap().id;
        let [lost, kept] = [&spoiled, &whole].map(|id| db.start_challenge(id, 2000).unwrap().id);
        for damaged in [&b"x"[..], b"{}", b"\xff", b""] {
            db.conn.execute("UPDATE challenges SET content = CAST(?1 AS TEXT) WHERE id = ?2", (damaged, &spoiled)).unwrap();
            db.conn.execute("UPDATE attempts SET challenge = CAST(?1 AS TEXT) WHERE board_id = ?2", (damaged, &lost)).unwrap();
            let own: Vec<_> = db.challenges().unwrap().into_iter().filter(|each| each.own).map(|each| each.id).collect();
            assert_eq!(own, [whole.as_str()], "{damaged:?}");
            assert!(matches!(db.start_challenge(&spoiled, 3000), Err(Error::NotFound("challenge"))), "{damaged:?}");
            assert!(matches!(db.attempt(&lost), Err(Error::Invalid(_))), "{damaged:?}");
            assert_eq!(db.attempt(&kept).unwrap().unwrap().challenge.title, "Whole");
            assert_eq!(db.boards().unwrap().len(), 3);
        }
    }
}
