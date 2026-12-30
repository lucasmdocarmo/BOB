//! The messages in the library.

use std::collections::BTreeMap;

use rusqlite::types::{FromSql, FromSqlError, FromSqlResult, ValueRef};
use rusqlite::{OptionalExtension, Row, TransactionBehavior, params};
use serde::Serialize;
use serde::de::DeserializeOwned;

use crate::{Aim, ChatMessage, Db, Ended, Error, NewAnswer, Proposal, ProposalState, Result, Role};

/// What is said when there is nothing left to settle.
const NOT_OPEN: &str = "These changes were applied or discarded already.";

/// Declares the words of one column, both ways, so that the two cannot drift apart.
macro_rules! words {
    ($kind:ident { $($variant:ident => $word:literal),+ }) => {
        impl $kind {
            pub(crate) const fn word(self) -> &'static str {
                match self {
                    $($kind::$variant => $word),+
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
words!(Aim { Ask => "ask", Review => "review", Solve => "solve", Compare => "compare" });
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
    /// `about` is the stage that they are about, and what for. A verdict of the answer is the new mark of that stage,
    /// written together with the two. Without one the stage keeps the mark that it has.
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
        now: i64,
    ) -> Result<[ChatMessage; 2]> {
        let (stage, aim) = about.map_or((None, Aim::Ask), |(stage, aim)| (Some(stage), aim));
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
        let NewAnswer { text, parts, ended, ready, odd, proposal } = answer;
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
        if let (Some(stage), Some(ready)) = (answer.stage, answer.ready) {
            // Nothing where the board is no attempt: the messages are worth keeping all the same.
            let sql = "UPDATE attempt_stages SET ready = ?3 WHERE board_id = ?1 AND stage = ?2";
            tx.execute(sql, params![board_id, stage, ready])?;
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

    /// Records that an open proposal was applied or discarded.
    ///
    /// # Errors
    ///
    /// [`Error::Invalid`] when the message has no open proposal or `state` is [`ProposalState::Open`],
    /// [`Error::NotFound`] when no message has this id, and [`Error::Db`] when the library cannot be written.
    pub fn settle_proposal(&mut self, message_id: &str, state: ProposalState) -> Result<()> {
        if state == ProposalState::Open {
            return Err(Error::Invalid(NOT_OPEN.into()));
        }
        // The chat shows no proposal that cannot be read, so there is none to settle.
        let sql = "SELECT proposal FROM chat_messages WHERE id = ?1";
        let kept = self.conn.query_row(sql, [message_id], |row| from_json::<Proposal>(row, 0)).optional()?;
        if kept.ok_or(Error::NotFound("message"))?.is_none() {
            return Err(Error::Invalid(NOT_OPEN.into()));
        }
        // One statement, so that of two that settle at once only one does.
        let settled = self
            .conn
            .execute("UPDATE chat_messages SET state = ?2 WHERE id = ?1 AND state = 'open'", params![message_id, state.word()])?;
        if settled == 0 { Err(Error::Invalid(NOT_OPEN.into())) } else { Ok(()) }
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
        NewAnswer { text: text.into(), parts: BTreeMap::new(), ended: Ended::Whole, ready: None, odd: false, proposal: None }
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
        assert!(matches!(db.add_exchange("nobody", "Why?", answer("So."), None, 2000), Err(Error::NotFound("board"))));
        assert_eq!(rows(&db), 0);
        // The second of the two rows cannot be written: the first does not stay.
        db.conn
            .execute_batch(
                "CREATE TRIGGER no_answers BEFORE INSERT ON chat_messages WHEN new.role = 'claude'
                 BEGIN SELECT RAISE(ABORT, 'no'); END",
            )
            .unwrap();
        assert!(matches!(db.add_exchange(&id, "Why?", answer("So."), None, 2000), Err(Error::Db(_))));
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
        let [question, reply] = db.add_exchange(&id, "What is it?", said, None, 2000).unwrap();
        assert_eq!((question.role, question.ended), (Role::Learner, Ended::Whole));
        assert_eq!((question.text.as_str(), question.parts.len(), question.created_at), ("What is it?", 0, 2000));
        assert_eq!((&question.proposal, question.state), (&None, None));
        assert_eq!((reply.role, reply.ended), (Role::Claude, Ended::Stopped));
        assert_eq!((reply.text.as_str(), reply.parts["p3"].as_str(), reply.created_at), ("The [p3] is", "element", 2000));
        assert_eq!((&reply.proposal, reply.state), (&None, None));
        assert_eq!(uuid::Uuid::parse_str(&question.id).unwrap().get_version_num(), 4);
        assert_ne!(question.id, reply.id);
        // A clock set back does not change the order.
        let [later, offer] = db.add_exchange(&id, "And now?", proposing(), None, 1500).unwrap();
        assert_eq!((&offer.proposal, offer.state), (&Some(proposal()), Some(ProposalState::Open)));
        let other = Db::open(&dir.path().join("bob.db")).unwrap();
        assert_eq!(other.chat(&id).unwrap(), [question, reply, later, offer]);
    }

    #[test]
    fn the_screens_get_a_message_with_its_words() {
        let (_dir, mut db, id) = library();
        let cut = NewAnswer { ended: Ended::Cut, ..proposing() };
        let [question, reply] = db.add_exchange(&id, "Q", cut, None, 7).unwrap();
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
            db.add_exchange(id, "Why?", answer("So."), None, 2000).unwrap();
        }
        db.clear_chat("nobody").unwrap();
        assert_eq!(db.chat("nobody").unwrap(), []);
        assert_eq!(rows(&db), 4);
        db.clear_chat(&first).unwrap();
        assert_eq!(db.chat(&first).unwrap(), []);
        assert_eq!(db.chat(&second).unwrap().len(), 2);

        // Trashing takes nothing, and an answer that was under way is still kept.
        db.trash_board(&second, 3000).unwrap();
        db.add_exchange(&second, "More?", answer("No."), None, 3001).unwrap();
        assert_eq!(db.chat(&second).unwrap().len(), 4);
        db.add_exchange(&first, "Why?", answer("So."), None, 3002).unwrap();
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
        let [question, offer] = db.add_exchange(&id, "Q", proposing(), None, 2000).unwrap();
        let [_, second] = db.add_exchange(&id, "Q", proposing(), None, 2000).unwrap();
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
        db.add_exchange(&id, "Q", said, None, 2000).unwrap();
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
        let [_, offer] = db.add_exchange(&id, "Q", proposing(), None, 2000).unwrap();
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
        let mut finish = |id: &str, stage, ready| db.add_exchange(id, "Q", judged(ready), Some((stage, Aim::Review)), 3000);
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
        db.add_exchange(&id, "Q", judged(Some(false)), Some((1, Aim::Review)), 3002).unwrap();
        let first = db.attempt(&id).unwrap().unwrap().answers.remove(0);
        assert_eq!((first.text.as_str(), first.version, first.ready), ("Cars", 1, Some(false)));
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
        assert!(matches!(db.add_exchange(&id, "Q", judged(), Some((4, Aim::Review)), 3000), Err(Error::Db(_))));
        assert_eq!((rows(&db), marks(&db, &id)), (0, vec![None; 9]));
    }

    #[test]
    fn a_message_keeps_its_stage_and_what_it_was_for() {
        let (_dir, mut db, id) = library();
        for (at, aim) in [Aim::Ask, Aim::Review, Aim::Solve, Aim::Compare].into_iter().enumerate() {
            let [question, reply] = db.add_exchange(&id, "Q", answer("So."), Some((9, aim)), 2000).unwrap();
            assert_eq!([&question, &reply].map(|message| (message.stage, message.aim)), [(Some(9), aim); 2]);
            assert_eq!(db.chat(&id).unwrap()[2 * at..], [question, reply]);
        }
        let [question, _] = db.add_exchange(&id, "Q", answer("So."), None, 2000).unwrap();
        assert_eq!((question.stage, question.aim), (None, Aim::Ask));
    }

    #[test]
    fn a_proposal_that_cannot_be_read_cannot_be_settled() {
        let (_dir, mut db, id) = library();
        let [_, offer] = db.add_exchange(&id, "Q", proposing(), None, 2000).unwrap();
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
        let [_, offer] = db.add_exchange(&id, "Q", proposing(), None, 2000).unwrap();
        db.conn.execute("UPDATE chat_messages SET state = NULL", []).unwrap();
        let kept = &db.chat(&id).unwrap()[1];
        assert_eq!((kept.text.as_str(), &kept.proposal, kept.state), ("Shall I?", &None, None));
        assert!(matches!(db.settle_proposal(&offer.id, ProposalState::Discarded), Err(Error::Invalid(_))));
    }
}
