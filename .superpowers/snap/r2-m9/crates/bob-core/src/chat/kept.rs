//! The messages in the library.

use std::collections::BTreeMap;

use rusqlite::types::{FromSql, FromSqlError, FromSqlResult, ValueRef};
use rusqlite::{OptionalExtension, Row, TransactionBehavior, params};
use serde::Serialize;
use serde::de::DeserializeOwned;

use crate::{Aim, ChatMessage, Db, Ended, Error, NewAnswer, Proposal, ProposalState, Result, Role, teaching};

/// What is said when there is nothing left to settle.
const NOT_OPEN: &str = "These changes were applied or discarded already.";

/// Declares the words of one column, both ways, so that the two cannot drift apart. What stands after a semicolon is kept as
/// one of the others and read as that.
macro_rules! words {
    ($kind:ident { $($variant:ident => $word:literal),+ $(; $like:ident => $same:literal)? }) => {
        impl $kind {
            pub(crate) const fn word(self) -> &'static str {
                match self {
                    $($kind::$variant => $word,)+
                    $($kind::$like => $same,)?
                }
            }
        }

        impl FromSql for $kind {
            fn column_result(value: ValueRef<'_>) -> FromSqlResult<Self> {
                match value.as_str()? {
                    $($word => Ok($kind::$variant),)+
                    _ => Err(FromSqlError::InvalidType),
                }
            }
        }
    };
}

words!(Role { Learner => "learner", Claude => "claude" });
words!(Aim { Ask => "ask", Review => "review", Solve => "solve", Compare => "compare"; Teach => "ask" });
words!(Ended { Whole => "whole", Stopped => "stopped", Cut => "cut" });
words!(ProposalState { Open => "open", Applied => "applied", Discarded => "discarded" });

/// A part of a message as its column keeps it.
fn as_json(part: &impl Serialize) -> Result<String> {
    serde_json::to_string(part).map_err(|why| Error::Invalid(format!("BOB could not keep this answer: {why}")))
}

/// Reads such a column again. Nothing when it is empty or cannot be read, also when its bytes are no letters.
fn from_json<T: DeserializeOwned>(row: &Row<'_>, column: usize) -> rusqlite::Result<Option<T>> {
    let kept = row.get_ref(column)?;
    Ok(kept.as_bytes().ok().and_then(|json| serde_json::from_slice(json).ok()))
}

/// Reads the columns in the order in which [`Db::chat`] asks for them. Links or a proposal that cannot be
/// read are left out: the words of the message are worth more than either. A proposal without a state is none.
fn message(row: &Row<'_>) -> rusqlite::Result<ChatMessage> {
    let (proposal, state) = from_json(row, 5)?.zip(row.get(6)?).unzip();
    Ok(ChatMessage {
        id: row.get(0)?,
        role: row.get(1)?,
        text: row.get(2)?,
        parts: from_json(row, 3)?.unwrap_or_default(),
        ended: row.get(4)?,
        stage: row.get(8)?,
        aim: row.get(9)?,
        ready: row.get(10)?,
        odd: row.get(11)?,
        proposal,
        state,
        created_at: row.get(7)?,
    })
}

impl Db {
    /// The messages of a board's chat, the oldest first. A board that is not there has none.
    ///
    /// # Errors
    ///
    /// [`Error::Db`] when the library cannot be read.
    pub fn chat(&self, board_id: &str) -> Result<Vec<ChatMessage>> {
        let messages = self
            .conn
            .prepare(
                "SELECT id, role, text, parts, ended, proposal, state, created_at, stage, aim, ready, odd
                 FROM chat_messages WHERE board_id = ?1 ORDER BY seq",
            )?
            .query_map([board_id], message)?
            .collect::<rusqlite::Result<_>>()?;
        Ok(messages)
    }

    /// Adds a question and its answer at `now`, both or neither, and gives the two as they are kept. A board
    /// in the Trash takes them too: the answer may have been under way when it went there.
    ///
    /// `about` is the stage that they are about, and what for. `print` stands for what was sent of the learner's work, as the
    /// screen made it. All that the answer changes in the attempt is written together with the two:
    ///
    /// - A verdict is the new mark of that stage, with the print of what was judged. A review that came whole without one leaves its
    ///   print too, and no verdict: the older one was about something else.
    /// - A comparison that came whole leaves its print at the attempt.
    /// - A solution that came whole and proposes nothing solves the stage: what stands there is enough.
    /// - The steps of an answer that teaches take the place of those that the stage had, with the print of what was taught. The two
    ///   messages are kept as any question: the chat has only their words.
    ///
    /// # Errors
    ///
    /// [`Error::NotFound`] when no board has this id, and [`Error::Db`] when the library cannot be written.
    pub fn add_exchange(
        &mut self,
        board_id: &str,
        question: &str,
        answer: NewAnswer,
        about: Option<(u8, Aim)>,
        print: Option<&str>,
        now: i64,
    ) -> Result<[ChatMessage; 2]> {
        let (stage, aim) = about.map_or((None, Aim::Ask), |(stage, aim)| (Some(stage), aim));
        let aim = if aim == Aim::Teach { Aim::Ask } else { aim };
        let question = ChatMessage {
            id: uuid::Uuid::new_v4().to_string(),
            role: Role::Learner,
            text: question.into(),
            parts: BTreeMap::new(),
            ended: Ended::Whole,
            stage,
            aim,
            ready: None,
            odd: false,
            proposal: None,
            state: None,
            created_at: now,
        };
        let NewAnswer { text, parts, ended, ready, odd, proposal, steps } = answer;
        let answer = ChatMessage {
            id: uuid::Uuid::new_v4().to_string(),
            role: Role::Claude,
            text,
            parts,
            ended,
            stage,
            aim,
            ready,
            odd,
            state: proposal.as_ref().map(|_| ProposalState::Open),
            proposal,
            created_at: now,
        };
        // The write lock from the start, so that the board cannot go between the look and the rows.
        let tx = self.conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        tx.query_row("SELECT 1 FROM boards WHERE id = ?1", [board_id], |_| Ok(())).optional()?.ok_or(Error::NotFound("board"))?;
        for message in [&question, &answer] {
            tx.execute(
                "INSERT INTO chat_messages
                     (id, board_id, role, text, parts, ended, proposal, state, created_at, stage, aim, ready, odd)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
                params![
                    message.id,
                    board_id,
                    message.role.word(),
                    message.text,
                    as_json(&message.parts)?,
                    message.ended.word(),
                    message.proposal.as_ref().map(as_json).transpose()?,
                    message.state.map(ProposalState::word),
                    message.created_at,
                    message.stage,
                    message.aim.word(),
                    message.ready,
                    message.odd,
                ],
            )?;
        }
        // These change nothing where the board is no attempt: the messages are worth keeping all the same.
        let is_review = answer.ended == Ended::Whole && aim == Aim::Review && print.is_some();
        if answer.ready.is_some() || is_review {
            // A verdict also when there is no print: an older one would be of something else.
            let sql = "UPDATE attempt_stages SET ready = ?3, judged = ?4 WHERE board_id = ?1 AND stage = ?2";
            tx.execute(sql, params![board_id, stage, answer.ready, print])?;
        }
        if answer.ended == Ended::Whole && aim == Aim::Compare {
            tx.execute("UPDATE attempts SET compared = ?2 WHERE board_id = ?1", params![board_id, print])?;
        }
        if answer.ended == Ended::Whole && aim == Aim::Solve && answer.proposal.is_none() {
            let sql = "UPDATE attempt_stages SET solved = 1 WHERE board_id = ?1 AND stage = ?2";
            tx.execute(sql, params![board_id, stage])?;
        }
        if let Some(stage) = stage.filter(|_| !steps.is_empty()) {
            teaching::keep(&tx, board_id, stage, print, &steps, now)?;
        }
        tx.commit()?;
        Ok([question, answer])
    }

    /// Empties the chat of a board for good. Where there is none, also of a board that is not there,
    /// nothing happens.
    ///
    /// # Errors
    ///
    /// [`Error::Db`] when the library cannot be written.
    pub fn clear_chat(&mut self, board_id: &str) -> Result<()> {
        self.conn.execute("DELETE FROM chat_messages WHERE board_id = ?1", [board_id])?;
        Ok(())
    }

    /// Records that an open proposal was applied or discarded. A solution that was applied solves its stage.
    ///
    /// # Errors
    ///
    /// [`Error::Invalid`] when the message has no open proposal or `state` is [`ProposalState::Open`],
    /// [`Error::NotFound`] when no message has this id, and [`Error::Db`] when the library cannot be written.
    pub fn settle_proposal(&mut self, message_id: &str, state: ProposalState) -> Result<()> {
        if state == ProposalState::Open {
            return Err(Error::Invalid(NOT_OPEN.into()));
        }
        let tx = self.conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        // The chat shows no proposal that cannot be read, so there is none to settle.
        let sql = "SELECT proposal FROM chat_messages WHERE id = ?1";
        let kept = tx.query_row(sql, [message_id], |row| from_json::<Proposal>(row, 0)).optional()?;
        if kept.ok_or(Error::NotFound("message"))?.is_none() {
            return Err(Error::Invalid(NOT_OPEN.into()));
        }
        // Only an open one, so that of two that settle at once only one does.
        let sql = "UPDATE chat_messages SET state = ?2 WHERE id = ?1 AND state = 'open'";
        if tx.execute(sql, params![message_id, state.word()])? == 0 {
            return Err(Error::Invalid(NOT_OPEN.into()));
        }
        if state == ProposalState::Applied {
            tx.execute(
                "UPDATE attempt_stages SET solved = 1
                 WHERE (board_id, stage) = (SELECT board_id, stage FROM chat_messages WHERE id = ?1 AND aim = 'solve')",
                [message_id],
            )?;
        }
        tx.commit()?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;

    use serde_json::{json, to_value};

    use crate::challenge::sample;
    use crate::saving::drawing::library;
    use crate::{Aim, Change, Db, Edit, Ended, Error, NewAnswer, Proposal, ProposalState, Role};

    fn answer(text: &str) -> NewAnswer {
        let (text, parts) = (text.into(), BTreeMap::new());
        NewAnswer { text, parts, ended: Ended::Whole, ready: None, odd: false, proposal: None, steps: vec![] }
    }

    fn proposal() -> Proposal {
        Proposal { edits: vec![Change { edit: Edit::Remove { of: "p3".into() }, why: "Nobody reads it.".into() }], dropped: 1 }
    }

    fn proposing() -> NewAnswer {
        NewAnswer { proposal: Some(proposal()), ..answer("Shall I?") }
    }

    fn rows(db: &Db) -> i64 {
        db.conn.query_row("SELECT count(*) FROM chat_messages", [], |row| row.get(0)).unwrap()
    }

    #[test]
    fn a_question_and_its_answer_are_kept_together_or_not_at_all() {
        let (_dir, mut db, id) = library();
        assert!(matches!(db.add_exchange("nobody", "Why?", answer("So."), None, None, 2000), Err(Error::NotFound("board"))));
        assert_eq!(rows(&db), 0);
        // The second of the two rows cannot be written: the first does not stay.
        db.conn
            .execute_batch(
                "CREATE TRIGGER no_answers BEFORE INSERT ON chat_messages WHEN new.role = 'claude'
                 BEGIN SELECT RAISE(ABORT, 'no'); END",
            )
            .unwrap();
        assert!(matches!(db.add_exchange(&id, "Why?", answer("So."), None, None, 2000), Err(Error::Db(_))));
        assert_eq!(rows(&db), 0);
    }

    #[test]
    fn what_was_added_is_what_is_read_oldest_first() {
        let (dir, mut db, id) = library();
        let said = NewAnswer {
            parts: BTreeMap::from([("p3".into(), "element".into())]),
            ended: Ended::Stopped,
            ..answer("The [p3] is")
        };
        let [question, reply] = db.add_exchange(&id, "What is it?", said, None, None, 2000).unwrap();
        assert_eq!((question.role, question.ended), (Role::Learner, Ended::Whole));
        assert_eq!((question.text.as_str(), question.parts.len(), question.created_at), ("What is it?", 0, 2000));
        assert_eq!((&question.proposal, question.state), (&None, None));
        assert_eq!((reply.role, reply.ended), (Role::Claude, Ended::Stopped));
        assert_eq!((reply.text.as_str(), reply.parts["p3"].as_str(), reply.created_at), ("The [p3] is", "element", 2000));
        assert_eq!((&reply.proposal, reply.state), (&None, None));
        assert_eq!(uuid::Uuid::parse_str(&question.id).unwrap().get_version_num(), 4);
        assert_ne!(question.id, reply.id);
        // A clock set back does not change the order.
        let [later, offer] = db.add_exchange(&id, "And now?", proposing(), None, None, 1500).unwrap();
        assert_eq!((&offer.proposal, offer.state), (&Some(proposal()), Some(ProposalState::Open)));
        let other = Db::open(&dir.path().join("bob.db")).unwrap();
        assert_eq!(other.chat(&id).unwrap(), [question, reply, later, offer]);
    }

    #[test]
    fn the_screens_get_a_message_with_its_words() {
        let (_dir, mut db, id) = library();
        let cut = NewAnswer { ended: Ended::Cut, ..proposing() };
        let [question, reply] = db.add_exchange(&id, "Q", cut, None, None, 7).unwrap();
        assert_eq!(
            to_value(&question).unwrap(),
            json!({ "id": question.id, "role": "learner", "odd": false, "text": "Q", "parts": {}, "ended": "whole",
                    "stage": null, "aim": "ask", "ready": null, "proposal": null, "state": null, "created_at": 7 })
        );
        let reply = to_value(&reply).unwrap();
        assert_eq!(
            (&reply["role"], &reply["ended"], &reply["proposal"], &reply["state"]),
            (
                &json!("claude"),
                &json!("cut"),
                &json!({ "edits": [{ "do": "remove", "of": "p3", "why": "Nobody reads it." }], "dropped": 1 }),
                &json!("open")
            )
        );
    }

    #[test]
    fn a_chat_belongs_to_its_board() {
        let (_dir, mut db, first) = library();
        let second = db.add_board("Second", 1000).unwrap().id;
        for id in [&first, &second] {
            db.add_exchange(id, "Why?", answer("So."), None, None, 2000).unwrap();
        }
        db.clear_chat("nobody").unwrap();
        assert_eq!(db.chat("nobody").unwrap(), []);
        assert_eq!(rows(&db), 4);
        db.clear_chat(&first).unwrap();
        assert_eq!(db.chat(&first).unwrap(), []);
        assert_eq!(db.chat(&second).unwrap().len(), 2);

        // Trashing takes nothing, and an answer that was under way is still kept.
        db.trash_board(&second, 3000).unwrap();
        db.add_exchange(&second, "More?", answer("No."), None, None, 3001).unwrap();
        assert_eq!(db.chat(&second).unwrap().len(), 4);
        db.add_exchange(&first, "Why?", answer("So."), None, None, 3002).unwrap();
        db.empty_trash().unwrap();
        assert_eq!(rows(&db), 2);
        assert_eq!(db.chat(&first).unwrap().len(), 2);

        // So does the clean-up at start.
        db.trash_board(&first, 4000).unwrap();
        db.clean_up(4000 + 30 * 86_400).unwrap();
        assert_eq!(rows(&db), 0);
    }

    #[test]
    fn a_proposal_is_settled_once() {
        let (_dir, mut db, id) = library();
        let [question, offer] = db.add_exchange(&id, "Q", proposing(), None, None, 2000).unwrap();
        let [_, second] = db.add_exchange(&id, "Q", proposing(), None, None, 2000).unwrap();
        // Open is where it starts, not a way to settle it.
        assert!(matches!(db.settle_proposal(&offer.id, ProposalState::Open), Err(Error::Invalid(_))));
        db.settle_proposal(&offer.id, ProposalState::Applied).unwrap();
        for again in [ProposalState::Discarded, ProposalState::Applied, ProposalState::Open] {
            assert!(matches!(db.settle_proposal(&offer.id, again), Err(Error::Invalid(_))));
        }
        assert!(matches!(db.settle_proposal(&question.id, ProposalState::Applied), Err(Error::Invalid(_))));
        assert!(matches!(db.settle_proposal("nobody", ProposalState::Applied), Err(Error::NotFound("message"))));
        db.settle_proposal(&second.id, ProposalState::Discarded).unwrap();
        let states: Vec<_> = db.chat(&id).unwrap().into_iter().map(|message| message.state).collect();
        assert_eq!(states, [None, Some(ProposalState::Applied), None, Some(ProposalState::Discarded)]);
    }

    /// Writes these bytes, which need not be letters, over a column of each answer.
    fn damage(db: &Db, column: &str, bytes: &[u8]) {
        let sql = format!("UPDATE chat_messages SET {column} = CAST(?1 AS TEXT) WHERE role = 'claude'");
        db.conn.execute(&sql, [bytes]).unwrap();
    }

    #[test]
    fn a_damaged_row_does_not_hide_the_chat() {
        let (_dir, mut db, id) = library();
        let said = NewAnswer { parts: BTreeMap::from([("p3".into(), "element".into())]), ..proposing() };
        db.add_exchange(&id, "Q", said, None, None, 2000).unwrap();
        for damaged in [&b"x"[..], b"[1]", b"{\"edits\":[{\"do\":\"paint\"}],\"dropped\":0}", b"\xff", b"{\"p3\":\"\xff\"}", b""]
        {
            for column in ["parts", "proposal"] {
                damage(&db, column, damaged);
            }
            let chat = db.chat(&id).unwrap();
            assert_eq!(chat.len(), 2, "{damaged:?}");
            assert_eq!(chat[1].text, "Shall I?");
            assert_eq!(chat[1].parts, BTreeMap::new(), "{damaged:?}");
            assert_eq!((&chat[1].proposal, chat[1].state), (&None, None), "{damaged:?}");
        }
    }

    #[test]
    fn proposals_kept_by_step_2_are_still_read() {
        let (_dir, mut db, id) = library();
        let [_, offer] = db.add_exchange(&id, "Q", proposing(), None, None, 2000).unwrap();
        damage(&db, "proposal", br#"{"edits":[{"do":"remove","of":"p3"},{"do":"add","id":"n1","part":"Kafka","kind":"event-log","name":"","group":null,"near":"p1"}],"dropped":2}"#);
        let Proposal { edits, dropped } = db.chat(&id).unwrap()[1].proposal.clone().unwrap();
        assert_eq!((edits.len(), dropped), (2, 2));
        assert_eq!(edits[0], Change { edit: Edit::Remove { of: "p3".into() }, why: String::new() });
        assert!(
            matches!(&edits[1], Change { edit: Edit::Add { part, .. }, why } if part == "Kafka" && why.is_empty()),
            "{edits:?}"
        );
        db.settle_proposal(&offer.id, ProposalState::Applied).unwrap();
    }

    /// An attempt at the sample question. The mark of each of its stages, as `attempt` gives them.
    fn marks(db: &Db, id: &str) -> Vec<Option<bool>> {
        db.attempt(id).unwrap().unwrap().answers.into_iter().map(|answer| answer.ready).collect()
    }

    #[test]
    fn a_verdict_marks_its_stage_of_its_attempt() {
        let (_dir, mut db, plain) = library();
        let question = db.add_challenge(&sample(), 1000).unwrap().id;
        let [id, other] = [2000, 2001].map(|now| db.start_challenge(&question, now).unwrap().id);
        let judged = |ready| NewAnswer { ready, ..answer("So.") };
        let mut finish = |id: &str, stage, ready| db.add_exchange(id, "Q", judged(ready), Some((stage, Aim::Review)), None, 3000);
        finish(&id, 1, Some(true)).unwrap();
        finish(&id, 9, Some(false)).unwrap();
        finish(&id, 9, None).unwrap();
        // The board of an attempt may lose it, and the plan has paid for the answer.
        let [_, said] = finish(&plain, 2, Some(true)).unwrap();
        assert_eq!((said.stage, said.aim, said.ready), (Some(2), Aim::Review, Some(true)));
        assert_eq!(db.chat(&plain).unwrap()[1], said);
        assert_eq!(marks(&db, &id), [Some(true), None, None, None, None, None, None, None, Some(false)]);
        assert_eq!(marks(&db, &other), [None; 9]);
        // What was typed meanwhile is not touched, and neither is its version.
        db.save_answer(&id, 1, "Cars", 0, 3001).unwrap();
        db.add_exchange(&id, "Q", judged(Some(false)), Some((1, Aim::Review)), None, 3002).unwrap();
        let first = db.attempt(&id).unwrap().unwrap().answers.remove(0);
        assert_eq!((first.text.as_str(), first.version, first.ready), ("Cars", 1, Some(false)));
    }

    /// An attempt at the sample question.
    fn started(db: &mut Db, now: i64) -> String {
        let question = db.add_challenge(&sample(), now).unwrap().id;
        db.start_challenge(&question, now).unwrap().id
    }

    fn solved(db: &Db, id: &str) -> Vec<u8> {
        let answers = db.attempt(id).unwrap().unwrap().answers;
        (1..).zip(answers).filter(|(_, answer)| answer.solved).map(|(stage, _)| stage).collect()
    }

    #[test]
    fn a_verdict_is_kept_with_the_print_of_what_was_judged() {
        let (_dir, mut db, plain) = library();
        let id = started(&mut db, 2000);
        let judged = |db: &Db, stage: usize| db.attempt(&id).unwrap().unwrap().answers[stage - 1].judged.clone();
        let review = Some((6, Aim::Review));
        let said = |ready, ended| NewAnswer { ready, ended, ..answer("So.") };
        db.add_exchange(&id, "Q", said(Some(false), Ended::Whole), review, Some("first"), 3000).unwrap();
        assert_eq!((judged(&db, 6).as_deref(), judged(&db, 5)), (Some("first"), None));
        // What was stopped has judged nothing.
        for ended in [Ended::Stopped, Ended::Cut] {
            db.add_exchange(&id, "Q", said(None, ended), review, Some("second"), 3001).unwrap();
            assert_eq!(judged(&db, 6).as_deref(), Some("first"), "{ended:?}");
        }
        // Nor by any other answer.
        for aim in [Aim::Ask, Aim::Solve, Aim::Compare] {
            db.add_exchange(&id, "Q", answer("So."), Some((6, aim)), Some("third"), 3002).unwrap();
            assert_eq!(judged(&db, 6).as_deref(), Some("first"), "{aim:?}");
        }
        db.add_exchange(&id, "Q", said(Some(true), Ended::Whole), review, Some("fourth"), 3003).unwrap();
        assert_eq!(judged(&db, 6).as_deref(), Some("fourth"));
        // The print of an older answer would say of this one that nothing has changed.
        db.add_exchange(&id, "Q", said(Some(true), Ended::Whole), review, None, 3004).unwrap();
        assert_eq!(judged(&db, 6), None);
        // A board of the learner's own has no place for it, and keeps the messages.
        db.add_exchange(&plain, "Q", said(Some(true), Ended::Whole), review, Some("first"), 3005).unwrap();
        assert_eq!(db.chat(&plain).unwrap().len(), 2);
    }

    /// Claude forgets the verdict at times. The answer has its review all the same, and the same one would only be judged again and again.
    #[test]
    fn a_whole_review_without_a_verdict_is_kept_with_its_print() {
        let (_dir, mut db, _) = library();
        let id = started(&mut db, 2000);
        let kept = |db: &Db| {
            let answer = db.attempt(&id).unwrap().unwrap().answers.remove(5);
            (answer.ready, answer.judged)
        };
        let review = |ready| NewAnswer { ready, ..answer("So.") };
        db.add_exchange(&id, "Q", review(None), Some((6, Aim::Review)), Some("first"), 3000).unwrap();
        assert_eq!(kept(&db), (None, Some("first".into())));
        db.add_exchange(&id, "Q", review(Some(true)), Some((6, Aim::Review)), Some("second"), 3001).unwrap();
        assert_eq!(kept(&db), (Some(true), Some("second".into())));
        // An older verdict was about something else.
        db.add_exchange(&id, "Q", review(None), Some((6, Aim::Review)), Some("third"), 3002).unwrap();
        assert_eq!(kept(&db), (None, Some("third".into())));
    }

    #[test]
    fn a_whole_comparison_keeps_the_print_of_what_was_compared() {
        let (_dir, mut db, plain) = library();
        let id = started(&mut db, 2000);
        let mut compare = |board: &str, ended, print| {
            let said = NewAnswer { ended, ..answer("So.") };
            db.add_exchange(board, "Q", said, Some((9, Aim::Compare)), Some(print), 3000).unwrap();
            db.attempt(&id).unwrap().unwrap().compared
        };
        assert_eq!(compare(&id, Ended::Stopped, "half"), None);
        assert_eq!(compare(&id, Ended::Whole, "first").as_deref(), Some("first"));
        for ended in [Ended::Stopped, Ended::Cut] {
            assert_eq!(compare(&id, ended, "half").as_deref(), Some("first"));
        }
        assert_eq!(compare(&plain, Ended::Whole, "another board").as_deref(), Some("first"));
        assert_eq!(compare(&id, Ended::Whole, "second").as_deref(), Some("second"));
        assert_eq!(db.attempt(&id).unwrap().unwrap().answers[8].judged, None);
    }

    #[test]
    fn a_solution_that_was_applied_solves_its_stage() {
        let (_dir, mut db, plain) = library();
        let [id, other] = [2000, 2001].map(|now| started(&mut db, now));
        let mut offer = |board: &str, stage, aim, state| {
            let [_, said] = db.add_exchange(board, "Q", proposing(), Some((stage, aim)), None, 3000).unwrap();
            assert_eq!(solved(&db, &id), if stage > 6 { vec![6] } else { vec![] }, "nothing before it is settled");
            db.settle_proposal(&said.id, state).unwrap();
            solved(&db, &id)
        };
        assert_eq!(offer(&id, 5, Aim::Solve, ProposalState::Discarded), [0; 0]);
        assert_eq!(offer(&id, 5, Aim::Ask, ProposalState::Applied), [0; 0]);
        assert_eq!(offer(&plain, 5, Aim::Solve, ProposalState::Applied), [0; 0]);
        assert_eq!(offer(&id, 6, Aim::Solve, ProposalState::Applied), [6]);
        // Another way that the learner did not want takes nothing of it away.
        assert_eq!(offer(&id, 7, Aim::Solve, ProposalState::Discarded), [6]);
        assert_eq!(solved(&db, &other), [0; 0]);
        db.clear_chat(&id).unwrap();
        assert_eq!(solved(&db, &id), [6]);
    }

    /// Claude says that nothing is missing: then the stage is solved with what stands there.
    #[test]
    fn a_whole_solution_without_changes_solves_its_stage() {
        let (_dir, mut db, _) = library();
        let id = started(&mut db, 2000);
        let mut say = |stage, aim, said: NewAnswer| {
            db.add_exchange(&id, "Q", said, Some((stage, aim)), None, 3000).unwrap();
            solved(&db, &id)
        };
        for ended in [Ended::Stopped, Ended::Cut] {
            assert_eq!(say(4, Aim::Solve, NewAnswer { ended, ..answer("Half") }), [0; 0], "{ended:?}");
        }
        for aim in [Aim::Ask, Aim::Review, Aim::Compare] {
            assert_eq!(say(4, aim, answer("So.")), [0; 0], "{aim:?}");
        }
        // Changes of which BOB could use none are no solution.
        let useless = NewAnswer { proposal: Some(Proposal { edits: vec![], dropped: 3 }), ..answer("So.") };
        assert_eq!(say(4, Aim::Solve, useless), [0; 0]);
        assert_eq!(say(4, Aim::Solve, answer("Nothing is missing.")), [4]);
        db.clear_chat(&id).unwrap();
        assert_eq!(solved(&db, &id), [4]);
    }

    #[test]
    fn a_solution_is_settled_with_its_mark_or_not_at_all() {
        let (_dir, mut db, _) = library();
        let id = started(&mut db, 2000);
        let [_, offer] = db.add_exchange(&id, "Q", proposing(), Some((6, Aim::Solve)), None, 3000).unwrap();
        db.conn
            .execute_batch(
                "CREATE TRIGGER no_marks BEFORE UPDATE OF solved ON attempt_stages BEGIN SELECT RAISE(ABORT, 'no'); END",
            )
            .unwrap();
        assert!(matches!(db.settle_proposal(&offer.id, ProposalState::Applied), Err(Error::Db(_))));
        assert_eq!(db.chat(&id).unwrap()[1].state, Some(ProposalState::Open));
    }

    #[test]
    fn a_verdict_and_its_messages_are_kept_together_or_not_at_all() {
        let (_dir, mut db, _) = library();
        let question = db.add_challenge(&sample(), 1000).unwrap().id;
        let id = db.start_challenge(&question, 2000).unwrap().id;
        let judged = || NewAnswer { ready: Some(true), ..answer("So.") };
        db.conn
            .execute_batch(
                "CREATE TRIGGER no_marks BEFORE UPDATE OF ready ON attempt_stages BEGIN SELECT RAISE(ABORT, 'no'); END",
            )
            .unwrap();
        assert!(matches!(db.add_exchange(&id, "Q", judged(), Some((4, Aim::Review)), None, 3000), Err(Error::Db(_))));
        assert_eq!((rows(&db), marks(&db, &id)), (0, vec![None; 9]));
    }

    #[test]
    fn a_message_keeps_its_stage_and_what_it_was_for() {
        let (_dir, mut db, id) = library();
        for (at, aim) in [Aim::Ask, Aim::Review, Aim::Solve, Aim::Compare].into_iter().enumerate() {
            let [question, reply] = db.add_exchange(&id, "Q", answer("So."), Some((9, aim)), None, 2000).unwrap();
            assert_eq!([&question, &reply].map(|message| (message.stage, message.aim)), [(Some(9), aim); 2]);
            assert_eq!(db.chat(&id).unwrap()[2 * at..], [question, reply]);
        }
        let [question, _] = db.add_exchange(&id, "Q", answer("So."), None, None, 2000).unwrap();
        assert_eq!((question.stage, question.aim), (None, Aim::Ask));
    }

    #[test]
    fn a_proposal_that_cannot_be_read_cannot_be_settled() {
        let (_dir, mut db, id) = library();
        let [_, offer] = db.add_exchange(&id, "Q", proposing(), None, None, 2000).unwrap();
        for damaged in [&b"x"[..], b"\xff", b"{}"] {
            damage(&db, "proposal", damaged);
            let settled = db.settle_proposal(&offer.id, ProposalState::Applied);
            assert!(
                matches!(settled, Err(Error::Invalid(why)) if why == "These changes were applied or discarded already."),
                "{damaged:?}"
            );
        }
        // It was not marked either: once it can be read again, it is open.
        damage(&db, "proposal", serde_json::to_string(&proposal()).unwrap().as_bytes());
        assert_eq!(db.chat(&id).unwrap()[1], offer);
        db.settle_proposal(&offer.id, ProposalState::Applied).unwrap();
    }

    #[test]
    fn a_proposal_without_a_state_is_none() {
        let (_dir, mut db, id) = library();
        let [_, offer] = db.add_exchange(&id, "Q", proposing(), None, None, 2000).unwrap();
        db.conn.execute("UPDATE chat_messages SET state = NULL", []).unwrap();
        let kept = &db.chat(&id).unwrap()[1];
        assert_eq!((kept.text.as_str(), &kept.proposal, kept.state), ("Shall I?", &None, None));
        assert!(matches!(db.settle_proposal(&offer.id, ProposalState::Discarded), Err(Error::Invalid(_))));
    }
}
