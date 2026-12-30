//! The questions to Claude that are under way: which may go out, what is kept of each, and how they all end.
//!
//! Two promises are kept here. Nothing is sent unless the learner's Claude plan pays for it. And what came is not lost,
//! whether the answer ends by itself, by Stop, or because BOB quits. There are two exceptions, a question that
//! Claude writes for the learner and the steps by which it teaches a stage: nothing of them is kept until all of it is there,
//! because half a question is none, and half a lesson would take the place of a whole one.

use std::collections::{BTreeMap, VecDeque};
use std::path::{Path, PathBuf};
use std::sync::{Condvar, Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

use bob_core::{
    About, Aim, Asked, Challenge, ChallengeSummary, ChatMessage, Db, Design, Ended, Engine, Error, NO_ADDRESS, News, Payer,
    Prompt, Result, Room, Said, Settings, SignIn, Spoken, Stopper, answered, explaining, find_claude, prompt, sign_in, writing,
};
use serde::{Deserialize, Serialize};

use crate::library::Library;

/// How long quitting waits for what is under way.
const PATIENCE: Duration = Duration::from_secs(2);
/// How long an answer is tried to be kept while something else writes to the library. Each try waits for 2 seconds too.
const KEEP_TRYING: Duration = Duration::from_secs(6);
/// The time between two tries, in which the other commands get at the library.
const BETWEEN_TRIES: Duration = Duration::from_millis(50);
/// What SQLite says when something else writes to the library: `SQLITE_BUSY`, the low byte of its extended codes.
const LOCKED: i32 = 5;
/// How many Stops are remembered whose question has not come yet.
const EARLY_STOPS: usize = 16;
/// The most characters of the print of an answer.
const PRINT_LIMIT: usize = 64;

/// Stands in the chat for a review of which only the verdict came: the plan has paid for it, and the stage shows it.
const ONLY_A_VERDICT: &str = "Claude gave its verdict without a word of explanation.";
/// The same for an answer that only marks the question as odd.
const ONLY_THE_WARNING: &str = "Claude gave no reason.";
/// The same for one that has only the steps by which it teaches.
const ONLY_THE_STEPS: &str = "Here is this stage, step by step.";
const FEW_STEPS: &str = "Claude's steps were not complete. Try again.";
const NO_STAGE: &str = "This board belongs to a question, and BOB was not told which stage you mean. Open the board again.";
const NO_PROGRAM: &str = "BOB could not find Claude Code on this Mac. Open Settings to see how to get it.";
/// It has to be true for usage credits, for a key, and for an answer of which BOB could not see who paid.
const HELD_BACK: &str =
    "BOB stopped asking Claude, because your plan may not have paid for an answer. Open Settings to see what to do.";

/// What the test of the connection asks. As short as a question can be, because the learner's plan pays for it.
const TEST_RULES: &str = "You are the teacher in BOB, an app for practising system design. Answer with one short sentence.";
const TEST_QUESTION: &str = "Are you there?";

/// A question about a board. It has no `Debug`, so that nothing the learner wrote is printed by mistake.
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SendChat {
    /// The window's own name for this question. The news of its answer carry it, and Stop names it.
    pub request_id: String,
    pub board_id: String,
    pub text: String,
    /// The board as it is now.
    pub design: Design,
    /// The stage that it is about, on a board that is an attempt. Nothing on a board of the learner's own.
    pub about: Option<AboutStage>,
    /// It is the press on "Explain" under what was proposed last: Claude is given those changes, and proposes no others.
    pub explains: bool,
}

/// A stage of an attempt, from 1, and what the learner wants to have about it. The attempt itself is read from the library:
/// the screens do not have its marking guide.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AboutStage {
    pub stage: u8,
    pub aim: Aim,
    /// "Show another way": the stage has a solution, and the learner wants a different one.
    pub another: bool,
    /// Stands for the learner's work that goes out with this, as the screen made it. The library keeps it with a verdict, with a
    /// comparison and with the steps that teach a stage, so that the screen can tell whether anything has changed since.
    pub print: Option<String>,
}

/// What became of a question.
#[derive(Debug, PartialEq, Serialize)]
pub struct ChatReply {
    /// The question and its answer as they are kept, or nothing when it was stopped before the first word. An answer
    /// that only proposes something has no words.
    pub messages: Vec<ChatMessage>,
    /// How many lines of a large board Claude was not shown.
    pub left_out: usize,
    /// The library has new steps for the stage. The messages have only the words beside them.
    pub taught: bool,
}

/// What there is to know of the connection to Claude.
#[derive(Debug, PartialEq, Serialize)]
pub struct ClaudeStatus {
    /// Where the program is. Nothing when it was not found.
    pub program: Option<String>,
    /// Nothing when there is no program to ask.
    pub sign_in: Option<SignIn>,
    /// Something other than the plan may have paid, and the learner has not said to try again.
    pub credits: bool,
    /// What that was. Nothing when `credits` is false.
    pub paid_by: Option<Payer>,
    pub requests_today: i64,
    /// This is BOB Dev, which can only play the recordings of its stand-in.
    pub recorded: bool,
}

/// What came of the test of the connection.
#[derive(Debug, PartialEq, Serialize)]
pub struct Tested {
    pub text: String,
    pub model: Option<String>,
    /// How long the check of the sign-in took, which goes before every question.
    pub checked_ms: u64,
    /// How long the answer took after it.
    pub answered_ms: u64,
    /// The program said that the plan paid. Otherwise it did not say who did.
    pub plan_confirmed: bool,
}

/// Where the stand-in for Claude lies. Something for BOB Dev alone, which starts that or nothing, also when its `folder` is
/// not known: the empty path is no program. The released BOB starts the real program or none.
pub fn stand_in_for(identifier: &str, folder: Option<&Path>) -> Option<PathBuf> {
    identifier.ends_with(".dev").then(|| folder.map_or_else(PathBuf::new, |folder| folder.join("stand-in/claude")))
}

/// The one way from BOB to Claude, and all that is under way on it.
pub struct Asking {
    stand_in: Option<PathBuf>,
    /// In place of the real program's usual places: no test may start the real one.
    #[cfg(test)]
    elsewhere: Option<PathBuf>,
    /// Where the program runs.
    room: Room,
    /// Locked for moments only, never while the program runs or the library reads or writes. Who holds the library may
    /// take this, and never the other way round.
    under_way: Mutex<UnderWay>,
    /// Rung each time that something has ended.
    ended: Condvar,
}

/// What the program is started for.
#[derive(PartialEq)]
enum Work {
    /// A question about a board, or one of the learner's own that Claude writes, with its request id. Stop names both alike.
    Question(String),
    /// The test of the connection.
    Test,
    /// The check of the sign-in alone, which costs nothing.
    Look,
}

/// One thing under way, as all the others see it.
struct Going {
    work: Work,
    stopper: Stopper,
    /// BOB stopped it, because something other than the plan may pay. It is kept here and not looked up when it has
    /// ended: until then the learner may have said to try again.
    is_held_back: bool,
}

#[derive(Default)]
struct UnderWay {
    /// All that starts the program, by a number of its own.
    turns: BTreeMap<u64, Going>,
    last_number: u64,
    /// The request ids of the last Stops that found no question, the oldest first.
    stopped_early: VecDeque<String>,
    /// What paid in place of the plan, or may have. The library keeps it too: this is for when it could not.
    credits_paying: Option<Payer>,
    closing: bool,
}

/// One thing under way. It has ended when this is dropped, also by a panic.
struct Turn<'a> {
    asking: &'a Asking,
    number: u64,
    stopper: Stopper,
}

impl Turn<'_> {
    fn is_held_back(&self) -> bool {
        self.asking.under_way().turns.get(&self.number).is_some_and(|going| going.is_held_back)
    }
}

impl Drop for Turn<'_> {
    fn drop(&mut self) {
        self.asking.under_way().turns.remove(&self.number);
        self.asking.ended.notify_all();
    }
}

impl Asking {
    pub fn new(stand_in: Option<PathBuf>, room: Room) -> Asking {
        Asking {
            stand_in,
            #[cfg(test)]
            elsewhere: None,
            room,
            under_way: Mutex::default(),
            ended: Condvar::new(),
        }
    }

    /// Asks the program how it is signed in, which takes a moment and costs nothing.
    ///
    /// # Errors
    ///
    /// What the library gives when it cannot be read, and [`Error::Closed`] when BOB is closing.
    pub fn status(&self, library: &Library, now: i64) -> Result<ClaudeStatus> {
        let turn = self.begin(Work::Look)?;
        // Once and not in each reading: it can wait for 2 seconds.
        self.keep_what_waits(library);
        let read = || Ok::<_, Error>((self.credits_paying(library)?, library.with(|db| db.requests_today(now))?));
        // Before the program is started, because without the library there is nothing to say.
        read()?;
        let program = self.find();
        if program.is_some() {
            // Or it would read as if Claude Code did not say how it is signed in.
            self.room.make()?;
        }
        let sign_in = program.as_deref().map(|program| sign_in(program, &self.room, &turn.stopper));
        if turn.stopper.is_stopped() {
            return Err(closing());
        }
        // Once more, because the check took a while and questions go on meanwhile.
        let (paid_by, requests_today) = read()?;
        // The test copy can only ever play recordings, also while it has none.
        let recorded = self.stand_in.is_some();
        let program = program.map(|program| program.display().to_string());
        Ok(ClaudeStatus { program, sign_in, credits: paid_by.is_some(), paid_by, requests_today, recorded })
    }

    /// Forgets that something other than the plan may have paid. Only for when the learner says to try again.
    ///
    /// # Errors
    ///
    /// Those of [`Asking::status`]. When the library cannot be written, nothing is forgotten.
    pub fn retry(&self, library: &Library, now: i64) -> Result<ClaudeStatus> {
        library.with(|db| {
            db.set_credits_paying(None)?;
            // While the library is held, or `keep_what_waits` could write there again what is remembered here.
            self.under_way().credits_paying = None;
            Ok(())
        })?;
        self.status(library, now)
    }

    /// Asks a question about a board, tells `on_news` what comes, and keeps the question with its answer. It has ended
    /// only when they are kept, and nothing is kept when it fails or is stopped before the first word. The changes that
    /// an answer proposes are no words, and neither are the steps by which it teaches: `on_news` hears nothing of them.
    ///
    /// An answer that is to teach is kept only with its steps. Without them its words lead nowhere, so then nothing is kept, also of
    /// one that was stopped, and the steps that the stage has stay.
    ///
    /// # Errors
    ///
    /// Why nothing was sent, or why no answer came, as a sentence; and what the library gives. A question about a stage gets
    /// [`Error::NotFound`] when the board is no attempt, and one without its stage [`Error::Invalid`] when it is. A print that
    /// is too long is [`Error::Invalid`] too.
    pub fn send(&self, library: &Library, ask: &SendChat, now: i64, on_news: impl FnMut(News<'_>)) -> Result<ChatReply> {
        let turn = self.begin(Work::Question(ask.request_id.clone()))?;
        let print = ask.about.as_ref().and_then(|about| about.print.as_deref());
        // Before anything goes out: an answer whose print the library should not take is not worth a request.
        if print.is_some_and(|print| print.chars().count() > PRINT_LIMIT) {
            return Err(Error::Invalid("BOB could not tell what this answer is about. Open the board again.".into()));
        }
        let (settings, history, attempt) = library.with(|db| {
            // An answer that has no board could not be kept, so it is not asked for.
            if !db.boards()?.iter().any(|board| board.id == ask.board_id) {
                return Err(Error::NotFound("board"));
            }
            let attempt = match (db.attempt(&ask.board_id)?, &ask.about) {
                (Some(attempt), Some(about)) => Some((attempt, about)),
                (None, None) => None,
                (None, Some(_)) => return Err(Error::NotFound("challenge")),
                // The plan would pay for an answer by one who knows neither the question nor its guide.
                (Some(_), None) => return Err(Error::Invalid(NO_STAGE.into())),
            };
            Ok((db.settings()?, db.chat(&ask.board_id)?, attempt))
        })?;
        let (prompt, left_out) = prompt(&Asked {
            question: &ask.text,
            design: &ask.design,
            history: &history,
            about: attempt.as_ref().map(|&(ref attempt, &AboutStage { stage, aim, another, .. })| About {
                attempt,
                stage,
                aim,
                another,
            }),
            explains: ask.explains,
            language: &settings.language,
            tone: &settings.tone,
        })?;
        let said = self.ask(library, &turn.stopper, &prompt, &engine(settings), now, words_only(on_news))?;
        let about = ask.about.as_ref().map(|about| (about.stage, about.aim));
        let mut answer = if ask.explains {
            explaining(&said.text, said.ended, &ask.design)
        } else {
            answered(&said.text, said.ended, &ask.design, about)
        };
        if answer.text.trim().is_empty() && answer.ready.is_some() {
            answer.text = ONLY_A_VERDICT.into();
        }
        if answer.text.trim().is_empty() && answer.odd {
            answer.text = ONLY_THE_WARNING.into();
        }
        let taught = !answer.steps.is_empty();
        if answer.text.trim().is_empty() && taught {
            answer.text = ONLY_THE_STEPS.into();
        }
        let is_to_teach = about.is_some_and(|(_, aim)| aim == Aim::Teach);
        let is_empty = answer.text.trim().is_empty() && answer.proposal.is_none() && !answer.odd;
        if is_empty || (is_to_teach && !taught) {
            return match said.ended {
                // Not every stop is the learner's: `remember_credits` stops too, and then this says why.
                Ended::Stopped if turn.is_held_back() => Err(held_back()),
                Ended::Stopped => Ok(ChatReply { messages: vec![], left_out, taught: false }),
                Ended::Whole | Ended::Cut if is_to_teach => Err(Error::Claude(FEW_STEPS.into())),
                Ended::Whole | Ended::Cut => Err(Error::Claude("Claude's answer was empty. Ask again.".into())),
            };
        }
        let messages =
            self.keep(library, |db| db.add_exchange(&ask.board_id, ask.text.trim(), answer.clone(), about, print, now))?;
        Ok(ChatReply { messages: messages.into(), left_out, taught })
    }

    /// Has Claude write a question of the learner's own, with its marking guide, and keeps it. `question` is what the learner
    /// wants to design. Nothing when it was stopped: half a question is none, so nothing of it is kept.
    ///
    /// # Errors
    ///
    /// Those of [`Asking::send`], and a sentence when what came is not a whole question.
    pub fn write_challenge(
        &self,
        library: &Library,
        request_id: &str,
        question: &str,
        now: i64,
    ) -> Result<Option<ChallengeSummary>> {
        let turn = self.begin(Work::Question(request_id.to_owned()))?;
        let settings = library.with(|db| db.settings())?;
        let prompt = writing(question, &settings.language)?;
        // Nobody reads along: what comes is made for `Challenge::answered`, and it has the marking guide in it.
        let said = self.ask(library, &turn.stopper, &prompt, &engine(settings), now, |_| {})?;
        if said.ended == Ended::Stopped {
            // As in `send`: not every stop is the learner's.
            return if turn.is_held_back() { Err(held_back()) } else { Ok(None) };
        }
        let challenge = Challenge::answered(&said.text, said.ended)?;
        self.keep(library, |db| db.add_challenge(&challenge, now)).map(Some)
    }

    /// Keeps what came of a question, with `write`. The plan has paid for it, so while something else writes to the library this
    /// tries again, and lets the other commands at the library in between. When BOB is closing there is no time for that.
    fn keep<T>(&self, library: &Library, write: impl Fn(&mut Db) -> Result<T>) -> Result<T> {
        let began = Instant::now();
        loop {
            let kept = library.with(&write);
            let failure = match &kept {
                Err(Error::Db(why)) => why.sqlite_extended_error_code(),
                _ => None,
            };
            let is_locked = failure.is_some_and(|code| code & 0xff == LOCKED);
            if !is_locked || began.elapsed() >= KEEP_TRYING || self.under_way().closing {
                return kept;
            }
            thread::sleep(BETWEEN_TRIES);
        }
    }

    /// Asks Claude one short question, to see that it works and how long it takes. The plan pays for it as for any other.
    ///
    /// # Errors
    ///
    /// Those of [`Asking::send`].
    pub fn test(&self, library: &Library, now: i64) -> Result<Tested> {
        let turn = self.begin(Work::Test)?;
        let engine = engine(library.with(|db| db.settings())?);
        let prompt = Prompt { rules: format!("{TEST_RULES} {NO_ADDRESS}"), input: TEST_QUESTION.into() };
        let began = Instant::now();
        let (said, checked) = self.ask_timed(library, &turn.stopper, &prompt, &engine, now, |_| {})?;
        let answered = began.elapsed().saturating_sub(checked);
        if said.ended == Ended::Stopped {
            // The learner cannot stop a test, so it was BOB.
            return Err(if self.under_way().closing {
                closing()
            } else if turn.is_held_back() {
                held_back()
            } else {
                Error::Claude("The test was stopped. Test the connection again.".into())
            });
        }
        Ok(Tested {
            text: said.text,
            model: said.model,
            checked_ms: millis(checked),
            answered_ms: millis(answered),
            plan_confirmed: said.plan_confirmed,
        })
    }

    /// Ends the question with this id. When there is none, the question may still be on its way here: then it is stopped
    /// as it comes.
    pub fn stop(&self, request_id: &str) {
        let mut now = self.under_way();
        let is_meant = |going: &&Going| matches!(&going.work, Work::Question(id) if id == request_id);
        if let Some(going) = now.turns.values().find(is_meant) {
            going.stopper.stop();
            return;
        }
        now.stopped_early.retain(|id| id != request_id);
        now.stopped_early.push_back(request_id.to_owned());
        if now.stopped_early.len() > EARLY_STOPS {
            now.stopped_early.pop_front();
        }
    }

    /// Ends every question and every test, because the page that asked is gone. New ones may begin: BOB goes on, with a
    /// new page. What came is usually kept when this returns, so that the new page finds it. But this waits for `PATIENCE`
    /// only. While something else writes to the library an answer is kept later, or not at all after `KEEP_TRYING`, and
    /// nobody is told of that.
    pub fn stop_questions(&self) {
        self.stop_and_wait(self.under_way(), |work| *work != Work::Look);
    }

    /// Ends everything and closes the library. This is for the moment before the process ends.
    pub fn close(&self, library: &Library) {
        // First, so that what came of an answer is still kept.
        self.stop_all();
        // And that something else than the plan may have paid, or the next start of BOB would not know it.
        self.keep_what_waits(library);
        library.close();
    }

    /// Ends everything, and lets nothing new begin.
    fn stop_all(&self) {
        let mut now = self.under_way();
        now.closing = true;
        self.stop_and_wait(now, |_| true);
    }

    /// Stops what `is_meant` takes. Waits until each program is gone and what came is kept, but for two seconds at most.
    fn stop_and_wait(&self, now: MutexGuard<'_, UnderWay>, is_meant: fn(&Work) -> bool) {
        for going in now.turns.values().filter(|going| is_meant(&going.work)) {
            going.stopper.stop();
        }
        let goes_on = |now: &mut UnderWay| now.turns.values().any(|going| is_meant(&going.work));
        // Whether they ended or the time did: nobody can wait for longer.
        drop(self.ended.wait_timeout_while(now, PATIENCE, goes_on));
    }

    /// The one way to Claude: nothing else in BOB starts a question.
    fn ask(
        &self,
        library: &Library,
        stopper: &Stopper,
        prompt: &Prompt,
        engine: &Engine,
        now: i64,
        on_news: impl FnMut(News<'_>),
    ) -> Result<Said> {
        self.ask_timed(library, stopper, prompt, engine, now, on_news).map(|(said, _)| said)
    }

    /// The same, and how long the check of the sign-in took.
    fn ask_timed(
        &self,
        library: &Library,
        stopper: &Stopper,
        prompt: &Prompt,
        engine: &Engine,
        now: i64,
        on_news: impl FnMut(News<'_>),
    ) -> Result<(Said, Duration)> {
        self.hold_back(library)?;
        let program = self.find().ok_or_else(|| Error::Claude(NO_PROGRAM.into()))?;
        self.room.make()?;
        let began = Instant::now();
        let sign_in = sign_in(&program, &self.room, stopper);
        let checked = began.elapsed();
        // Before its refusal, because a check that was stopped has none to give.
        if stopper.is_stopped() {
            return Ok((Said::stopped(), checked));
        }
        if let Some(why) = sign_in.refusal() {
            return Err(Error::Claude(why.into()));
        }
        // Once more, because the check took a while and other questions go on meanwhile.
        self.hold_back(library)?;
        library.with(|db| db.count_request(now))?;
        // And the last time, because the library can let one wait for seconds. This look waits for nothing. What begins
        // to pay after it stops this question, and a stopped question starts no program.
        self.hold_back_now()?;
        let said = bob_core::ask(&program, &self.room, prompt, engine, stopper, on_news);
        match &said {
            Ok(_) | Err(Error::Claude(_) | Error::Io(_)) => {}
            Err(Error::Credits) => self.remember_credits(library, Payer::Credits),
            Err(Error::Key) => self.remember_credits(library, Payer::Key),
            // Anything else that `ask` may come to say counts too: being wrong the other way could cost money.
            Err(_) => self.remember_credits(library, Payer::Unseen),
        }
        Ok((said?, checked))
    }

    /// An error while something other than the plan may be paying, or when that cannot be read.
    fn hold_back(&self, library: &Library) -> Result<()> {
        self.keep_what_waits(library);
        if self.credits_paying(library)?.is_some() { Err(held_back()) } else { Ok(()) }
    }

    /// The same without the library: for what was met since BOB started.
    fn hold_back_now(&self) -> Result<()> {
        if self.under_way().credits_paying.is_some() { Err(held_back()) } else { Ok(()) }
    }

    /// What pays in place of the plan, or may.
    fn credits_paying(&self, library: &Library) -> Result<Option<Payer>> {
        let kept = library.with(|db| db.credits_paying());
        // What is remembered here is true, whatever the library says or fails to say.
        self.under_way().credits_paying.map_or(kept, |payer| Ok(Some(payer)))
    }

    /// Gives the library what is remembered here and is not in it. When it cannot take that, it is given again later.
    fn keep_what_waits(&self, library: &Library) {
        if self.under_way().credits_paying.is_none() {
            return;
        }
        let kept = library.with(|db| {
            // Once more while the library is held, because `retry` forgets it in both places in one step.
            let known = db.credits_paying().unwrap_or(None);
            let paid_by = cause_of(known, self.under_way().credits_paying);
            if paid_by != known {
                db.set_credits_paying(paid_by)?;
            }
            Ok(())
        });
        if let Err(e) = kept {
            eprintln!("BOB could not keep that something other than the plan may have paid: {e}");
        }
    }

    /// Here first, which cannot fail, and then in the library, for the next start of BOB. All other questions are
    /// stopped, because the same account pays for them. What came of them is kept.
    fn remember_credits(&self, library: &Library, payer: Payer) {
        let mut now = self.under_way();
        now.credits_paying = cause_of(now.credits_paying, Some(payer));
        for going in now.turns.values_mut().filter(|going| going.work != Work::Look) {
            going.is_held_back = true;
            going.stopper.stop();
        }
        drop(now);
        self.keep_what_waits(library);
    }

    /// The program that is asked.
    fn find(&self) -> Option<PathBuf> {
        match &self.stand_in {
            Some(stand_in) => find_claude(Some(stand_in)),
            None => self.elsewhere(),
        }
    }

    /// The program where the learner installed it.
    #[cfg(not(test))]
    fn elsewhere(&self) -> Option<PathBuf> {
        find_claude(None)
    }

    #[cfg(test)]
    fn elsewhere(&self) -> Option<PathBuf> {
        self.elsewhere.clone()
    }

    /// Puts something new under way.
    fn begin(&self, work: Work) -> Result<Turn<'_>> {
        let mut now = self.under_way();
        if now.closing {
            return Err(closing());
        }
        let stopper = Stopper::default();
        if let Work::Question(request_id) = &work {
            if now.turns.values().any(|other| other.work == work) {
                return Err(Error::Invalid("BOB is asking this question already.".into()));
            }
            if let Some(at) = now.stopped_early.iter().position(|id| id == request_id) {
                now.stopped_early.remove(at);
                stopper.stop();
            }
        }
        now.last_number += 1;
        let number = now.last_number;
        now.turns.insert(number, Going { work, stopper: stopper.clone(), is_held_back: false });
        Ok(Turn { asking: self, number, stopper })
    }

    /// Taken even if a thread panicked with it: every change to it is one step.
    fn under_way(&self) -> MutexGuard<'_, UnderWay> {
        self.under_way.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// Tells `on_news` the words of an answer, without the block of the changes that it proposes.
fn words_only(mut on_news: impl FnMut(News<'_>)) -> impl FnMut(News<'_>) {
    let mut spoken = Spoken::default();
    move |news| match news {
        News::Text(piece) => {
            let words = spoken.add(piece);
            if !words.is_empty() {
                on_news(News::Text(&words));
            }
        }
        News::Again => {
            spoken = Spoken::default();
            on_news(News::Again);
        }
    }
}

/// Which of two causes the learner reads of: the first, but not when only the second is known. Then there is something that
/// the learner can do.
fn cause_of(first: Option<Payer>, second: Option<Payer>) -> Option<Payer> {
    match first {
        None | Some(Payer::Unseen) => second.or(first),
        known => known,
    }
}

fn held_back() -> Error {
    Error::Claude(HELD_BACK.into())
}

/// The same words as those of a library that was closed.
fn closing() -> Error {
    Error::Closed("BOB is closing.".into())
}

fn engine(settings: Settings) -> Engine {
    Engine { model: settings.model, effort: settings.effort }
}

fn millis(time: Duration) -> u64 {
    u64::try_from(time.as_millis()).unwrap_or(u64::MAX)
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::PermissionsExt;
    use std::path::Path;
    use std::process::Command;
    use std::sync::mpsc::{Receiver, channel};
    use std::thread::{Scope, ScopedJoinHandle};
    use std::{fs, thread};

    use bob_core::{DeepDive, Difficulty, OnConflict, Piece, ProposalState, Role, STAGES, SaveBoard, StageGuide, Teaching};
    use serde_json::json;

    use super::*;

    const NOW: i64 = 1_800_000_000;
    /// How `News::Again` is written in a list of news.
    const AGAIN: &str = "(again)";
    const LONG: Duration = Duration::from_secs(10);
    /// What the stand-in answers when it writes a question.
    const WRITTEN: &str = include_str!("../../crates/bob-core/tests/stand-in/question.jsonl");
    const NOT_COMPLETE: &str = "Claude's challenge was not complete, so BOB did not keep it. Try again.";

    const NO_PROGRAM: &str = "BOB could not find Claude Code on this Mac. Open Settings to see how to get it.";
    const HELD_BACK: &str =
        "BOB stopped asking Claude, because your plan may not have paid for an answer. Open Settings to see what to do.";

    /// A learner with one board, and with a copy of the stand-in for Claude in a folder of its own.
    struct Learner {
        dir: tempfile::TempDir,
        library: Library,
        asking: Asking,
        board: String,
    }

    impl Learner {
        /// The names of the answers are those in `crates/bob-core/tests/stand-in`. Where they wait for long, the program
        /// waits here itself: no test in this file is about a child of it, and none is left when it is ended.
        fn hearing(answer: &str) -> Self {
            let dir = tempfile::tempdir().unwrap();
            let stand_in = dir.path().join("stand-in");
            fs::create_dir(&stand_in).unwrap();
            for file in fs::read_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../crates/bob-core/tests/stand-in")).unwrap() {
                let file = file.unwrap();
                let copy = stand_in.join(file.file_name());
                fs::copy(file.path(), &copy).unwrap();
                if copy.extension().is_some_and(|kind| kind == "jsonl") {
                    let answer = fs::read_to_string(&copy).unwrap();
                    fs::write(&copy, answer.replace("#sleep 30", "#hang 30")).unwrap();
                }
            }
            let library = Library::open(Ok(dir.path().join("library")), NOW);
            let board = library.with(|db| db.add_board("Links", NOW)).unwrap().id;
            let asking = Asking::new(Some(stand_in.join("claude")), Room::new(dir.path(), "study.bob.test"));
            let learner = Self { asking, dir, library, board };
            learner.write("answer", answer);
            learner
        }

        /// With an answer that only one test needs: its first piece, and then nothing for a long time.
        fn hearing_only(piece: Option<&str>) -> Self {
            let learner = Self::hearing("own");
            let piece = piece.map_or_else(|| json!({ "type": "system" }), come);
            learner.will_hear(&format!("{piece}\n#hang 30\n"));
            learner
        }

        /// The same learner on an attempt. Each text of its marking guide has "SECRET" in it.
        fn on_an_attempt(mut self) -> Self {
            let start = |db: &mut Db| {
                let question = db.add_challenge(&with_a_secret_guide(), NOW)?;
                db.start_challenge(&question.id, NOW)
            };
            self.board = self.library.with(start).unwrap().id;
            self
        }

        /// What "own" plays. It begins as every answer of the program does.
        fn will_hear(&self, lines: &str) {
            let first = json!({ "type": "system", "subtype": "init", "tools": [], "apiKeySource": "none" });
            self.write("own.jsonl", &format!("{first}\n{lines}"));
        }

        fn write(&self, file: &str, content: &str) {
            fs::write(self.dir.path().join("stand-in").join(file), content).unwrap();
        }

        fn signed_in(&self, how: &serde_json::Value) {
            self.write("auth.json", &how.to_string());
        }

        /// What the stand-in wrote down. Nothing while it has only made the file.
        fn seen(&self, what: &str) -> Option<String> {
            fs::read_to_string(self.dir.path().join("stand-in").join(format!("seen-{what}"))).ok().filter(|text| !text.is_empty())
        }

        /// Whether a question reached the program.
        fn was_asked(&self) -> bool {
            self.seen("pid").is_some() || self.seen("input").is_some()
        }

        /// Whether the program was started, for whatever reason.
        fn was_started(&self) -> bool {
            self.was_asked() || self.seen("auth-pid").is_some()
        }

        fn forget_what_was_seen(&self) {
            for file in fs::read_dir(self.dir.path().join("stand-in")).unwrap() {
                let file = file.unwrap();
                if file.file_name().to_string_lossy().starts_with("seen-") {
                    fs::remove_file(file.path()).unwrap();
                }
            }
        }

        fn question(&self, id: &str) -> SendChat {
            SendChat {
                request_id: id.into(),
                board_id: self.board.clone(),
                text: " What is a cache?\n".into(),
                design: Design::default(),
                about: None,
                explains: false,
            }
        }

        fn question_about(&self, stage: u8, aim: Aim) -> SendChat {
            SendChat {
                about: Some(AboutStage { stage, aim, another: false, print: Some(format!("print of {stage}")) }),
                ..self.question("q1")
            }
        }

        fn send_about(&self, stage: u8, aim: Aim) -> Result<ChatReply> {
            self.asking.send(&self.library, &self.question_about(stage, aim), NOW, |_| {})
        }

        /// Whether each stage of the attempt is ready.
        fn marks(&self) -> Vec<Option<bool>> {
            let attempt = self.library.with(|db| db.attempt(&self.board)).unwrap().unwrap();
            attempt.answers.into_iter().map(|answer| answer.ready).collect()
        }

        /// The steps that the library has for a stage.
        fn taught(&self, stage: u8) -> Option<Teaching> {
            self.library.with(|db| db.teaching(&self.board, stage)).unwrap()
        }

        /// Has a question of the learner's own written.
        fn write_own(&self, id: &str) -> Result<Option<ChallengeSummary>> {
            self.asking.write_challenge(&self.library, id, " Design a parking garage\n", NOW)
        }

        /// The learner's own questions.
        fn own(&self) -> Vec<ChallengeSummary> {
            self.library.with(|db| db.challenges()).unwrap().into_iter().filter(|each| each.own).collect()
        }

        fn send(&self, id: &str) -> Result<ChatReply> {
            self.asking.send(&self.library, &self.question(id), NOW, |_| {})
        }

        /// Sends a question on a thread of its own, and tells what comes meanwhile.
        fn sending<'scope, 'env>(
            &'env self,
            scope: &'scope Scope<'scope, 'env>,
            id: &str,
        ) -> (ScopedJoinHandle<'scope, Result<ChatReply>>, Receiver<String>) {
            let (tell, news) = channel();
            let ask = self.question(id);
            // The test may have stopped listening.
            let on_news = move |piece: News<'_>| drop(tell.send(owned(piece)));
            (scope.spawn(move || self.asking.send(&self.library, &ask, NOW, on_news)), news)
        }

        fn test(&self) -> Result<Tested> {
            self.asking.test(&self.library, NOW)
        }

        fn status(&self) -> Result<ClaudeStatus> {
            self.asking.status(&self.library, NOW)
        }

        fn chat(&self) -> Vec<ChatMessage> {
            self.library.with(|db| db.chat(&self.board)).unwrap()
        }

        fn requests(&self) -> i64 {
            self.library.with(|db| db.requests_today(NOW)).unwrap()
        }

        /// Runs `sql` on the library as another program would.
        fn meddle(&self, sql: &str) -> rusqlite::Connection {
            let other = rusqlite::Connection::open(self.dir.path().join("library/bob.db")).unwrap();
            other.execute_batch(sql).unwrap();
            other
        }

        /// Another program writes to the library, until what this gives is dropped.
        fn locked(&self) -> rusqlite::Connection {
            self.meddle("BEGIN IMMEDIATE")
        }
    }

    fn with_a_secret_guide() -> Challenge {
        let stage = |name: &str| StageGuide {
            question: format!("What of {name}?"),
            covers: vec!["SECRET point".into()],
            mistakes: vec!["SECRET mistake".into()],
        };
        Challenge {
            title: "News feed".into(),
            difficulty: Difficulty::Hard,
            brief: "Design a news feed.".into(),
            stages: STAGES.map(stage).into(),
            deep_dives: vec![DeepDive { title: "SECRET dive".into(), covers: vec!["SECRET of the dive".into()] }],
        }
    }

    fn without_program() -> Asking {
        Asking::new(None, Room::new(Path::new("/nowhere"), "study.bob.test"))
    }

    /// A piece of an answer, as the program tells it.
    fn come(text: &str) -> serde_json::Value {
        json!({ "type": "stream_event", "event":
            { "type": "content_block_delta", "index": 0, "delta": { "type": "text_delta", "text": text } } })
    }

    /// The end of a whole answer.
    fn ends(answer: &str) -> serde_json::Value {
        json!({ "type": "result", "subtype": "success", "is_error": false, "result": answer })
    }

    /// The first piece of an answer, a moment without anything, and then `end`.
    fn use_and_then(end: &serde_json::Value, seconds: &str) -> String {
        format!("{}\n#sleep {seconds}\n{end}\n", come("Use "))
    }

    fn credits() -> serde_json::Value {
        json!({ "type": "rate_limit_event", "rate_limit_info": { "isUsingOverage": true } })
    }

    fn owned(news: News<'_>) -> String {
        match news {
            News::Text(text) => text.into(),
            News::Again => AGAIN.into(),
        }
    }

    fn sentence<T>(result: Result<T>) -> String {
        result.err().unwrap().to_string()
    }

    /// Waits until something is so.
    fn until(what: &str, is_so: impl Fn() -> bool) {
        let began = Instant::now();
        while !is_so() {
            assert!(began.elapsed() < LONG, "waited too long for {what}");
            thread::sleep(Duration::from_millis(5));
        }
    }

    fn is_running(pid: &str) -> bool {
        !Command::new("ps").args(["-o", "stat=", "-p", pid.trim()]).output().unwrap().stdout.is_empty()
    }

    fn said(messages: &[ChatMessage]) -> Vec<(Role, &str, Ended)> {
        messages.iter().map(|message| (message.role, message.text.as_str(), message.ended)).collect()
    }

    /// Of each message: how many changes it proposes, how many were left out, and what became of them.
    fn proposed(messages: &[ChatMessage]) -> Vec<Option<(usize, u32, ProposalState)>> {
        let count = |message: &ChatMessage| {
            let proposal = message.proposal.as_ref()?;
            Some((proposal.edits.len(), proposal.dropped, message.state?))
        };
        messages.iter().map(count).collect()
    }

    const QUESTION: (Role, &str, Ended) = (Role::Learner, "What is a cache?", Ended::Whole);
    /// A change that can be proposed to an empty board.
    const ADD: &str = r#"{"do":"add","id":"n1","part":"Kafka","kind":"event-log"}"#;

    #[test]
    fn without_a_plan_nothing_is_sent() {
        let learner = Learner::hearing("whole");
        for (how, meaning) in [
            (json!({ "loggedIn": false }), SignIn::SignedOut),
            (json!({ "loggedIn": true, "authMethod": "api_key", "subscriptionType": "max" }), SignIn::NotAPlan),
            (json!({ "loggedIn": true, "authMethod": "none" }), SignIn::SignedOut),
            (json!({ "loggedIn": true, "authMethod": "claude.ai" }), SignIn::NotAPlan),
            (json!("no answer"), SignIn::Unknown),
        ] {
            learner.forget_what_was_seen();
            learner.signed_in(&how);
            let why = meaning.refusal().unwrap();
            assert_eq!(sentence(learner.send("q1")), why, "{how}");
            assert_eq!(sentence(learner.test()), why, "{how}");
            assert_eq!(sentence(learner.write_own("w1")), why, "{how}");
            assert!(learner.seen("auth-pid").is_some(), "it was looked at");
            assert!(!learner.was_asked(), "{how}");
        }
        assert_eq!((learner.requests(), learner.chat()), (0, vec![]));
    }

    #[test]
    fn without_the_program_nothing_is_sent_and_settings_is_named() {
        let learner = Learner { asking: without_program(), ..Learner::hearing("whole") };
        assert_eq!(sentence(learner.send("q1")), NO_PROGRAM);
        assert_eq!(sentence(learner.test()), NO_PROGRAM);
        assert_eq!(sentence(learner.write_own("w1")), NO_PROGRAM);
        let nothing =
            ClaudeStatus { program: None, sign_in: None, credits: false, paid_by: None, requests_today: 0, recorded: false };
        assert_eq!(learner.status().unwrap(), nothing);
    }

    #[test]
    fn without_a_place_for_the_program_to_run_in_nothing_is_started_and_the_reason_is_told() {
        let learner = Learner::hearing("whole");
        fs::write(learner.dir.path().join("study.bob.test.questions"), "in the way").unwrap();
        // Not that nobody knows how Claude Code is signed in: that would send the learner to the wrong place.
        for why in [sentence(learner.send("q1")), sentence(learner.test()), sentence(learner.status())] {
            assert!(why.starts_with("BOB could not use its folder: ") && why.ends_with("is not a folder"), "{why}");
        }
        assert!(!learner.was_started());
        assert_eq!(learner.requests(), 0);
    }

    #[test]
    fn the_sign_in_is_looked_at_before_every_question() {
        let learner = Learner::hearing("whole");
        learner.send("q1").unwrap();
        assert!(learner.was_asked());
        learner.forget_what_was_seen();
        learner.signed_in(&json!({ "loggedIn": true, "authMethod": "api_key" }));
        assert_eq!(sentence(learner.send("q2")), SignIn::NotAPlan.refusal().unwrap());
        assert!(!learner.was_asked());
        assert_eq!((learner.requests(), learner.chat().len()), (1, 2));
    }

    #[test]
    fn after_credits_nothing_more_goes_until_the_learner_says_so() {
        let learner = Learner::hearing("credits");
        assert!(matches!(learner.send("q1"), Err(Error::Credits)));
        assert_eq!((learner.requests(), learner.chat()), (1, vec![]));

        learner.write("answer", "whole");
        learner.forget_what_was_seen();
        // First, because it knows only what the library was given at once.
        let new_start = Asking::new(learner.asking.stand_in.clone(), learner.asking.room.clone());
        for asking in [&new_start, &learner.asking] {
            assert_eq!(sentence(asking.send(&learner.library, &learner.question("q2"), NOW, |_| {})), HELD_BACK);
            assert_eq!(sentence(asking.test(&learner.library, NOW)), HELD_BACK);
        }
        assert!(!learner.was_started());
        for asking in [&learner.asking, &new_start] {
            assert!(asking.status(&learner.library, NOW).unwrap().credits, "looking does not forget it");
        }
        assert_eq!(learner.requests(), 1);

        assert!(!learner.asking.retry(&learner.library, NOW).unwrap().credits);
        assert_eq!(learner.send("q3").unwrap().messages.len(), 2);
    }

    #[test]
    fn a_key_that_pays_holds_everything_back_as_credits_do() {
        for answer in ["key", "billed"] {
            let learner = Learner::hearing(answer);
            assert!(matches!(learner.send("q1"), Err(Error::Key)), "{answer}");
            assert_eq!((learner.requests(), learner.chat()), (1, vec![]), "{answer}");
            learner.forget_what_was_seen();
            assert_eq!(sentence(learner.send("q2")), HELD_BACK, "{answer}");
            assert!(!learner.was_started(), "{answer}");
            let kept = learner.library.with(|db| db.credits_paying()).unwrap();
            assert_eq!(kept, Some(Payer::Key), "{answer}: also for the next start of BOB");
        }
    }

    #[test]
    fn the_status_tells_what_paid_also_after_a_new_start_until_the_learner_tries_again() {
        for (answer, payer) in [("credits", Payer::Credits), ("key", Payer::Key), ("own", Payer::Unseen)] {
            let learner = Learner::hearing(answer);
            learner.write("own.jsonl", &format!("{}\n#hang 30\n", come("Use ")));
            learner.send("q1").unwrap_err();
            let new_start = Asking::new(learner.asking.stand_in.clone(), learner.asking.room.clone());
            for asking in [&learner.asking, &new_start] {
                let status = asking.status(&learner.library, NOW).unwrap();
                assert_eq!((status.credits, status.paid_by), (true, Some(payer)), "{answer}");
            }
            let status = learner.asking.retry(&learner.library, NOW).unwrap();
            assert_eq!((status.credits, status.paid_by), (false, None), "{answer}");
        }
    }

    #[test]
    fn of_two_causes_the_first_stays_but_one_that_is_known_replaces_one_that_is_not() {
        use Payer::{Credits, Key, Unseen};
        for (first, second, told) in [
            (Unseen, Credits, Credits),
            (Unseen, Key, Key),
            (Credits, Unseen, Credits),
            (Key, Unseen, Key),
            (Credits, Key, Credits),
            (Key, Credits, Key),
            (Unseen, Unseen, Unseen),
        ] {
            let learner = Learner::hearing("whole");
            for payer in [first, second] {
                learner.asking.remember_credits(&learner.library, payer);
            }
            assert_eq!(learner.status().unwrap().paid_by, Some(told), "{first:?}, then {second:?}");
            let kept = learner.library.with(|db| db.credits_paying()).unwrap();
            assert_eq!(kept, Some(told), "{first:?}, then {second:?}: also for the next start of BOB");
        }
    }

    #[test]
    fn an_answer_of_which_nobody_said_who_pays_holds_everything_back_too() {
        let learner = Learner::hearing("own");
        learner.write("own.jsonl", &format!("{}\n#hang 30\n", come("Use ")));
        assert!(matches!(learner.send("q1"), Err(Error::Unseen)));
        assert_eq!((learner.requests(), learner.chat()), (1, vec![]));
        learner.forget_what_was_seen();
        assert_eq!(sentence(learner.send("q2")), HELD_BACK);
        assert!(!learner.was_started());
        let kept = learner.library.with(|db| db.credits_paying()).unwrap();
        assert_eq!(kept, Some(Payer::Unseen), "also for the next start of BOB");
    }

    #[test]
    fn a_failure_before_the_program_says_who_pays_holds_nothing_back() {
        let learner = Learner::hearing("own");
        for why in ["Not logged in · Please run /login", "Unable to connect", "model not found"] {
            let failure = json!({ "type": "result", "is_error": true, "result": why });
            learner.write("own.jsonl", &failure.to_string());
            assert!(matches!(learner.send("q1"), Err(Error::Claude(_))), "{why}");
            assert!(!learner.status().unwrap().credits, "{why}");
        }
    }

    #[test]
    fn credits_that_cannot_be_kept_still_hold_until_bob_ends() {
        let learner = Learner::hearing("credits");
        learner.meddle("CREATE TRIGGER full BEFORE INSERT ON settings BEGIN SELECT RAISE(ABORT, 'the disk is full'); END");
        assert!(matches!(learner.test(), Err(Error::Credits)));
        assert_eq!(learner.library.with(|db| db.credits_paying()).unwrap(), None, "the library does not know");

        learner.forget_what_was_seen();
        assert_eq!(sentence(learner.send("q2")), HELD_BACK);
        assert!(!learner.was_started());
        assert!(learner.status().unwrap().credits);
        // It is forgotten in both places or in none.
        assert!(matches!(learner.asking.retry(&learner.library, NOW), Err(Error::Db(_))));
        assert_eq!(sentence(learner.send("q3")), HELD_BACK);

        learner.meddle("DROP TRIGGER full");
        assert!(!learner.asking.retry(&learner.library, NOW).unwrap().credits);
    }

    #[test]
    fn when_nobody_can_say_whether_the_plan_pays_nothing_is_sent() {
        let learner = Learner::hearing("whole");
        learner.meddle("ALTER TABLE settings RENAME TO elsewhere");
        let (stopper, prompt) = (Stopper::default(), Prompt { rules: String::new(), input: String::new() });
        let engine = Engine { model: "sonnet".into(), effort: "medium".into() };
        assert!(matches!(learner.asking.ask(&learner.library, &stopper, &prompt, &engine, NOW, |_| {}), Err(Error::Db(_))));
        assert!(matches!(learner.send("q1"), Err(Error::Db(_))));
        assert!(matches!(learner.write_own("w1"), Err(Error::Db(_))));
        assert!(matches!(learner.status(), Err(Error::Db(_))));
        assert!(!learner.was_started());
    }

    #[test]
    fn credits_that_pay_for_one_question_hold_back_another_that_is_about_to_go() {
        let learner = Learner::hearing("whole");
        learner
            .write("auth.json", "#sleep 1\n{\"loggedIn\": true, \"authMethod\": \"claude.ai\", \"subscriptionType\": \"max\"}");
        thread::scope(|scope| {
            let (asked, _news) = learner.sending(scope, "q1");
            until("the check of the sign-in", || learner.seen("auth-pid").is_some());
            learner.library.with(|db| db.set_credits_paying(Some(Payer::Credits))).unwrap();
            assert_eq!(sentence(asked.join().unwrap()), HELD_BACK);
        });
        assert!(!learner.was_asked());
        assert_eq!(learner.requests(), 0);
    }

    #[test]
    fn credits_that_begin_to_pay_while_a_question_waits_to_be_counted_hold_it_back() {
        let learner = Learner::hearing("own");
        learner.will_hear(&use_and_then(&credits(), "1.3"));
        thread::scope(|scope| {
            let (first, news) = learner.sending(scope, "q1");
            assert_eq!(news.recv_timeout(LONG).unwrap(), "Use ");
            let pid = learner.seen("pid");
            let lock = learner.locked();
            let (second, _news) = learner.sending(scope, "q2");
            until("credits", || learner.asking.under_way().credits_paying.is_some());
            drop(lock);
            assert_eq!(sentence(second.join().unwrap()), HELD_BACK);
            assert!(matches!(first.join().unwrap(), Err(Error::Credits)));
            assert_eq!(learner.seen("pid"), pid, "no second start of the program");
        });
        assert_eq!(learner.requests(), 2, "it did wait there");
    }

    #[test]
    fn credits_that_pay_for_one_stop_every_other_one_and_what_came_is_kept() {
        type Ask = fn(&Learner) -> String;
        let question: Ask = |learner| sentence(learner.send("q2"));
        let test: Ask = |learner| sentence(learner.test());
        for (answer, ask, why) in [("credits", question, Error::Credits), ("key", test, Error::Key)] {
            let learner = Learner::hearing("slow");
            thread::scope(|scope| {
                let (first, news) = learner.sending(scope, "q1");
                assert_eq!(news.recv_timeout(LONG).unwrap(), "Use ");
                learner.write("answer", answer);
                assert_eq!(ask(&learner), why.to_string());
                let began = Instant::now();
                let reply = first.join().unwrap().unwrap();
                let took = began.elapsed();
                assert!(took < Duration::from_millis(500), "{took:?}");
                assert_eq!(said(&reply.messages), [QUESTION, (Role::Claude, "Use ", Ended::Stopped)]);
                assert_eq!(learner.chat(), reply.messages);
            });
        }
    }

    #[test]
    fn what_credits_stop_before_its_first_word_says_why() {
        // Still in its check. A look at the status goes on: it costs nothing.
        let learner = Learner::hearing("whole");
        learner
            .write("auth.json", "#sleep 0.5\n{\"loggedIn\": true, \"authMethod\": \"claude.ai\", \"subscriptionType\": \"max\"}");
        thread::scope(|scope| {
            let (asked, _news) = learner.sending(scope, "q1");
            let looked = scope.spawn(|| learner.status());
            until("both", || learner.asking.under_way().turns.len() == 2 && learner.seen("auth-pid").is_some());
            learner.asking.remember_credits(&learner.library, Payer::Credits);
            assert_eq!(sentence(asked.join().unwrap()), HELD_BACK);
            assert!(looked.join().unwrap().unwrap().credits);
        });
        assert!(!learner.was_asked());

        // Asked, and not answered yet.
        let learner = Learner::hearing_only(None);
        thread::scope(|scope| {
            let (asked, _news) = learner.sending(scope, "q1");
            let tested = scope.spawn(|| learner.test());
            until("both", || learner.requests() == 2 && learner.seen("input").is_some());
            learner.asking.remember_credits(&learner.library, Payer::Credits);
            assert_eq!(sentence(asked.join().unwrap()), HELD_BACK);
            assert_eq!(sentence(tested.join().unwrap()), HELD_BACK);
        });

        // Only a link and a block have begun, and neither is a word.
        let learner = Learner::hearing_only(Some(&format!("[[p\n<changes>\n{ADD}\n")));
        thread::scope(|scope| {
            let (asked, news) = learner.sending(scope, "q1");
            assert_eq!(news.recv_timeout(LONG).unwrap(), "[[p");
            learner.asking.remember_credits(&learner.library, Payer::Credits);
            assert_eq!(sentence(asked.join().unwrap()), HELD_BACK);
        });
        assert_eq!(learner.chat(), []);
    }

    #[test]
    fn credits_that_could_not_be_kept_are_kept_later() {
        let learner = Learner::hearing("own");
        learner.will_hear(&use_and_then(&credits(), "0.2"));
        let in_the_library = || learner.library.with(|db| db.credits_paying()).unwrap() == Some(Payer::Credits);
        thread::scope(|scope| {
            let (asked, news) = learner.sending(scope, "q1");
            assert_eq!(news.recv_timeout(LONG).unwrap(), "Use ");
            let lock = learner.locked();
            assert!(matches!(asked.join().unwrap(), Err(Error::Credits)));
            assert!(!in_the_library());
            drop(lock);
        });
        assert_eq!(sentence(learner.send("q2")), HELD_BACK);
        assert!(in_the_library(), "now the next start of BOB knows it too");
    }

    /// Every try to write a setting fails and is counted, until the trigger is dropped.
    const FULL: &str = "CREATE TABLE tries (one);
        CREATE TRIGGER full BEFORE INSERT ON settings
        BEGIN INSERT INTO tries VALUES (1); SELECT RAISE(FAIL, 'the disk is full'); END";

    #[test]
    fn credits_that_could_not_be_kept_are_kept_at_the_latest_when_bob_quits() {
        let learner = Learner::hearing("credits");
        learner.meddle(FULL);
        assert!(matches!(learner.test(), Err(Error::Credits)));
        learner.meddle("DROP TRIGGER full");
        learner.asking.close(&learner.library);
        let next_start = Library::open(Ok(learner.dir.path().join("library")), NOW);
        assert_eq!(next_start.with(|db| db.credits_paying()).unwrap(), Some(Payer::Credits));
    }

    #[test]
    fn a_look_at_the_status_tries_only_once_to_keep_what_could_not_be_kept() {
        let learner = Learner::hearing("credits");
        let other = learner.meddle(FULL);
        let tries = || other.query_row("SELECT count(*) FROM tries", [], |row| row.get::<_, i64>(0)).unwrap();
        assert!(matches!(learner.test(), Err(Error::Credits)));
        assert_eq!(tries(), 1);
        // Each try waits for 2 seconds when another program writes to the library.
        assert!(learner.status().unwrap().credits);
        assert_eq!(tries(), 2);
    }

    #[test]
    fn what_credits_stopped_says_why_also_when_the_learner_tries_again_at_once() {
        let learner = Learner::hearing_only(None);
        thread::scope(|scope| {
            let (asked, _news) = learner.sending(scope, "q1");
            let tested = scope.spawn(|| learner.test());
            until("both", || learner.requests() == 2 && learner.seen("input").is_some());
            learner.asking.remember_credits(&learner.library, Payer::Credits);
            assert!(!learner.asking.retry(&learner.library, NOW).unwrap().credits);
            assert_eq!(sentence(asked.join().unwrap()), HELD_BACK);
            assert_eq!(sentence(tested.join().unwrap()), HELD_BACK);
        });
    }

    #[test]
    fn when_the_page_has_died_every_question_ends_what_came_is_kept_and_bob_goes_on() {
        let learner = Learner::hearing("slow");
        thread::scope(|scope| {
            let (asked, news) = learner.sending(scope, "q1");
            assert_eq!(news.recv_timeout(LONG).unwrap(), "Use ");
            let pid = learner.seen("pid").unwrap();
            let began = Instant::now();
            learner.asking.stop_questions();
            let took = began.elapsed();
            // At once, because the page that is loaded next reads the talk only once.
            assert_eq!(said(&learner.chat()), [QUESTION, (Role::Claude, "Use ", Ended::Stopped)]);
            assert!(!is_running(&pid));
            assert!(took < Duration::from_secs(2), "{took:?}");
            assert_eq!(asked.join().unwrap().unwrap().messages.len(), 2);

            learner.forget_what_was_seen();
            let tested = scope.spawn(|| learner.test());
            until("the program", || learner.seen("pid").is_some());
            learner.asking.stop_questions();
            assert_eq!(sentence(tested.join().unwrap()), "The test was stopped. Test the connection again.");
        });
        learner.write("answer", "whole");
        assert_eq!(learner.send("q2").unwrap().messages.len(), 2);
        assert!(!learner.status().unwrap().credits);
    }

    #[test]
    fn the_test_copy_without_its_stand_in_starts_no_program() {
        let learner = Learner::hearing("whole");
        let folder = learner.dir.path().join("elsewhere");
        fs::create_dir(&folder).unwrap();
        let canary = folder.join("claude");
        fs::write(&canary, "#!/bin/sh\ntouch \"$(dirname \"$0\")/started\"\nexit 1\n").unwrap();
        fs::set_permissions(&canary, fs::Permissions::from_mode(0o755)).unwrap();
        let started = || folder.join("started").exists();
        let with = |stand_in: Option<PathBuf>| {
            let mut asking = Asking::new(stand_in, Room::new(learner.dir.path(), "study.bob.test"));
            asking.elsewhere = Some(canary.clone());
            Learner { asking, ..Learner::hearing("whole") }
        };
        // Missing, no program, and none to be had because the folder of the app is unknown.
        fs::write(folder.join("not-a-program"), "").unwrap();
        for stand_in in [folder.join("gone"), folder.join("not-a-program"), PathBuf::new()] {
            let copy = with(Some(stand_in));
            let status = copy.status().unwrap();
            assert_eq!((status.program, status.sign_in, status.recorded), (None, None, true));
            assert_eq!(sentence(copy.test()), NO_PROGRAM);
            assert_eq!(sentence(copy.send("q1")), NO_PROGRAM);
            assert_eq!(sentence(copy.write_own("w1")), NO_PROGRAM);
            assert!(!started());
        }
        // The released BOB looks where it did, and starts what it finds.
        assert!(!with(None).status().unwrap().recorded);
        assert!(started());
    }

    #[test]
    fn a_question_that_makes_no_sense_is_kept_as_odd() {
        let learner = Learner::hearing("odd");
        let reply = learner.send("q1").unwrap();
        let said: Vec<_> = reply.messages.iter().map(|message| (message.role, message.odd)).collect();
        assert_eq!(said, [(Role::Learner, false), (Role::Claude, true)]);
        assert!(!reply.messages[1].text.contains("odd"), "{}", reply.messages[1].text);
        assert_eq!(learner.chat(), reply.messages);
        assert!(learner.status().unwrap().recorded);
    }

    #[test]
    fn a_plain_question_in_an_attempt_goes_with_its_stage() {
        let learner = Learner::hearing("whole").on_an_attempt();
        learner.send_about(2, Aim::Ask).unwrap();
        assert!(learner.seen("input").unwrap().contains("Stage 2 of 9:"));
        assert!(learner.seen("rules").unwrap().contains("When they ask for a hint, give a hint and not the solution."));
    }

    #[test]
    fn an_odd_answer_with_nothing_but_its_block_still_says_something() {
        let learner = Learner::hearing("own");
        let words = "<changes>\n{\"do\":\"odd\"}\n</changes>";
        let result = json!({ "type": "result", "subtype": "success", "is_error": false, "result": words });
        learner.will_hear(&format!("{}\n{result}\n", come(words)));
        let reply = learner.send("q1").unwrap();
        assert_eq!((reply.messages[1].text.as_str(), reply.messages[1].odd), (ONLY_THE_WARNING, true));
    }

    #[test]
    fn a_question_and_its_answer_are_kept_and_counted() {
        let learner = Learner::hearing("again");
        let (reply, news) = thread::scope(|scope| {
            let (asked, news) = learner.sending(scope, "q1");
            (asked.join().unwrap().unwrap(), news.iter().collect::<Vec<_>>())
        });
        assert_eq!(news, ["Use ", "a ca", AGAIN, "Use ", "a cache."]);
        assert_eq!(said(&reply.messages), [QUESTION, (Role::Claude, "Use a cache.", Ended::Whole)]);
        assert_eq!(reply.left_out, 0);
        assert_eq!(learner.chat(), reply.messages);
        assert_eq!(learner.requests(), 1);
        let plan = Some(SignIn::Plan { plan: "Max".into() });
        let program = Some(learner.dir.path().join("stand-in/claude").display().to_string());
        let status = ClaudeStatus { program, sign_in: plan, credits: false, paid_by: None, requests_today: 1, recorded: true };
        assert_eq!(learner.status().unwrap(), status);
    }

    #[test]
    fn a_block_is_never_told_and_its_changes_are_kept() {
        let learner = Learner::hearing("own");
        let start = json!({ "type": "stream_event", "event": { "type": "message_start" } });
        // The first try breaks off in its block: what comes after it is not in that block any more.
        let first = [start.clone(), come("Use "), come("a queue.\n<changes>\n{\"do\":")];
        let pieces = ["Put a queue there.", "\n\n<cha", "nges>\n", ADD, "\n</chan", "ges>\n"];
        let second = [&[start], &pieces.map(come)[..], &[ends(&pieces.concat())]].concat();
        let lines: Vec<_> = first.iter().chain(&second).map(ToString::to_string).collect();
        learner.will_hear(&lines.join("\n"));
        let (reply, news) = thread::scope(|scope| {
            let (asked, news) = learner.sending(scope, "q1");
            (asked.join().unwrap().unwrap(), news.iter().collect::<Vec<_>>())
        });
        assert_eq!(news, ["Use ", "a queue.", AGAIN, "Put a queue there."]);
        assert_eq!(said(&reply.messages), [QUESTION, (Role::Claude, "Put a queue there.", Ended::Whole)]);
        assert_eq!(proposed(&reply.messages), [None, Some((1, 0, ProposalState::Open))]);
        assert_eq!(learner.chat(), reply.messages);
    }

    #[test]
    fn an_answer_that_only_proposes_is_kept() {
        let learner = Learner::hearing("own");
        // BOB can use none of the second one. The learner hears that too, because the plan has paid for it.
        for (change, count) in [(ADD, (1, 0, ProposalState::Open)), ("{\"do\":\"dance\"}", (0, 1, ProposalState::Open))] {
            learner.will_hear(&ends(&format!("<changes>\n{change}\n</changes>")).to_string());
            let reply = learner.send("q1").unwrap();
            assert_eq!(said(&reply.messages), [QUESTION, (Role::Claude, "", Ended::Whole)]);
            assert_eq!(proposed(&reply.messages), [None, Some(count)]);
            assert!(learner.chat().ends_with(&reply.messages));
        }
        // And without a change in it there is nothing to keep.
        learner.will_hear(&ends("<changes>\n</changes>").to_string());
        assert_eq!(sentence(learner.send("q1")), "Claude's answer was empty. Ask again.");
        assert_eq!(learner.chat().len(), 4);
    }

    #[test]
    fn a_review_is_kept_with_its_stage() {
        let learner = Learner::hearing("review").on_an_attempt();
        let (tell, news) = channel();
        let on_news = |piece: News<'_>| tell.send(owned(piece)).unwrap();
        let ask = learner.question_about(6, Aim::Review);
        let reply = learner.asking.send(&learner.library, &ask, NOW, on_news).unwrap();
        let [asked, said] = &reply.messages[..] else { panic!("{:?}", reply.messages) };
        assert_eq!((asked.stage, asked.aim, asked.ready), (Some(6), Aim::Review, None));
        assert_eq!((said.stage, said.aim, said.ready), (Some(6), Aim::Review, Some(false)));
        assert_eq!(learner.chat(), reply.messages);
        assert_eq!(learner.marks(), [None, None, None, None, None, Some(false), None, None, None]);
        // The verdict is no word, so the screen hears nothing of it.
        assert_eq!(news.try_iter().collect::<String>().trim_end(), said.text);
        // Claude was told what the review is about, and how to do it.
        assert!(learner.seen("input").unwrap().contains("Stage 6 of 9"));
        assert!(learner.seen("rules").unwrap().contains("Mode: Review"));
    }

    #[test]
    fn a_solution_is_kept_with_its_lines_for_the_document() {
        let learner = Learner::hearing("solve").on_an_attempt();
        let reply = learner.send_about(6, Aim::Solve).unwrap();
        assert_eq!(proposed(&reply.messages), [None, Some((6, 0, ProposalState::Open))]);
        assert_eq!(learner.marks(), [None; 9]);
        // On a board of the learner's own there is no document that a line could go into.
        let plain = Learner::hearing("solve").send("q2").unwrap();
        assert_eq!(proposed(&plain.messages), [None, Some((5, 1, ProposalState::Open))]);
        assert_eq!(plain.messages.iter().map(|message| message.stage).collect::<Vec<_>>(), [None, None]);
    }

    /// Told by a field of its own, and not by the words that stand in the chat. The recordings play another one for it too.
    #[test]
    fn another_way_is_asked_for_and_is_not_the_first_one() {
        let learner = Learner::hearing("solve").on_an_attempt();
        let first = learner.send_about(6, Aim::Solve).unwrap();
        assert!(!learner.seen("rules").unwrap().contains("a really different way"));
        let ask = SendChat {
            about: Some(AboutStage { stage: 6, aim: Aim::Solve, another: true, print: None }),
            ..learner.question("q2")
        };
        let other = learner.asking.send(&learner.library, &ask, NOW, |_| {}).unwrap();
        assert!(learner.seen("rules").unwrap().contains("a really different way"));
        let [asked, said] = &other.messages[..] else { panic!("{:?}", other.messages) };
        assert_eq!((asked.stage, asked.aim, said.aim), (Some(6), Aim::Solve, Aim::Solve));
        assert!(said.proposal.is_some() && said.text != first.messages[1].text, "{}", said.text);
    }

    /// The answer or the drawing may change while Claude judges it, so what counts is what was sent.
    #[test]
    fn the_print_of_what_was_sent_is_kept_with_the_verdict() {
        let learner = Learner::hearing("review").on_an_attempt();
        learner.send_about(6, Aim::Review).unwrap();
        let attempt = learner.library.with(|db| db.attempt(&learner.board)).unwrap().unwrap();
        assert_eq!(attempt.answers[5].judged.as_deref(), Some("print of 6"));
        assert!(attempt.answers.iter().filter(|answer| answer.judged.is_some()).count() == 1);
    }

    #[test]
    fn a_print_that_is_too_long_costs_no_request() {
        let learner = Learner::hearing("review").on_an_attempt();
        let with = |print: String| {
            let about = AboutStage { stage: 6, aim: Aim::Review, another: false, print: Some(print) };
            learner.asking.send(&learner.library, &SendChat { about: Some(about), ..learner.question("q1") }, NOW, |_| {})
        };
        assert!(matches!(with("a".repeat(65)), Err(Error::Invalid(_))));
        assert!(!learner.was_started() && learner.requests() == 0);
        assert_eq!(learner.chat(), []);
        // Characters count, not bytes.
        assert_eq!(with("\u{e9}".repeat(64)).unwrap().messages.len(), 2);
    }

    #[test]
    fn a_stage_is_taught_and_its_steps_are_kept_and_never_told() {
        // The recordings play the one for the board or the one for the document. BOB Dev plays them beside a solution too.
        for (answer, stage, begins) in [("teach", 6, "We follow"), ("teach", 4, "We build"), ("solve", 6, "We follow")] {
            let learner = Learner::hearing(answer).on_an_attempt();
            let (tell, news) = channel();
            let on_news = |piece: News<'_>| tell.send(owned(piece)).unwrap();
            let ask = learner.question_about(stage, Aim::Teach);
            let reply = learner.asking.send(&learner.library, &ask, NOW, on_news).unwrap();
            assert!(reply.taught);
            let [asked, said] = &reply.messages[..] else { panic!("{:?}", reply.messages) };
            assert_eq!((asked.stage, asked.aim, said.stage, said.aim), (Some(stage), Aim::Ask, Some(stage), Aim::Ask));
            assert!(said.text.starts_with(begins) && said.proposal.is_none(), "{said:?}");
            assert_eq!(learner.chat(), reply.messages);
            // The screen hears the words, and nothing of the steps.
            assert_eq!(news.try_iter().collect::<String>().trim_end(), said.text);
            assert!(!said.text.contains("\"do\""), "{}", said.text);
            let kept = learner.taught(stage).unwrap();
            assert_eq!((kept.stage, kept.print, kept.made_at), (stage, Some(format!("print of {stage}")), NOW));
            assert_eq!(kept.steps.len(), 4);
            assert!(learner.seen("rules").unwrap().contains("Mode: Teach"));
        }
        // No other answer teaches.
        let learner = Learner::hearing("teach").on_an_attempt();
        assert!(!learner.send_about(6, Aim::Ask).unwrap().taught);
        assert_eq!(learner.taught(6), None);
    }

    #[test]
    fn an_answer_with_too_few_steps_is_none_and_the_old_ones_stay() {
        let learner = Learner::hearing("teach").on_an_attempt();
        learner.send_about(6, Aim::Teach).unwrap();
        let before = (learner.chat(), learner.taught(6));
        learner.write("answer", "own");
        let step = |title: &str| json!({ "do": "step", "title": title, "what": "It is read." }).to_string();
        let two = format!("So.\n<changes>\n{}\n{}\n</changes>", step("One"), step("Two"));
        let cut = [
            come(&two),
            json!({ "type": "stream_event", "event": { "type": "message_delta", "delta": { "stop_reason": "max_tokens" } } }),
            ends(&two),
        ];
        for lines in [
            ends("I would rather talk.").to_string(),
            ends("<changes>\n</changes>").to_string(),
            ends(&format!("So.\n<changes>\n{}\n</changes>", step("One"))).to_string(),
            // It reached the length limit, so what it had yet to say is missing.
            cut.map(|line| line.to_string()).join("\n"),
        ] {
            learner.will_hear(&lines);
            assert_eq!(sentence(learner.send_about(6, Aim::Teach)), "Claude's steps were not complete. Try again.", "{lines}");
            assert_eq!((learner.chat(), learner.taught(6)), before, "{lines}");
        }
        // The same two steps in a whole answer, which has no words beside them.
        learner.will_hear(&ends(two.trim_start_matches("So.\n")).to_string());
        let reply = learner.send_about(6, Aim::Teach).unwrap();
        assert_eq!(reply.messages[1].text, "Here is this stage, step by step.");
        assert_eq!(learner.taught(6).unwrap().steps.len(), 2);
    }

    #[test]
    fn a_stop_while_it_teaches_keeps_nothing_and_leaves_the_old_steps() {
        let learner = Learner::hearing("teach").on_an_attempt();
        learner.send_about(6, Aim::Teach).unwrap();
        let before = (learner.chat(), learner.taught(6));
        learner.write("answer", "own");
        learner.forget_what_was_seen();
        let step = json!({ "do": "step", "title": "One", "what": "It is read." });
        learner.will_hear(&format!("{}\n#hang 30\n", come(&format!("So.\n<changes>\n{step}\n{step}\n"))));
        let (tell, news) = channel();
        let ask = learner.question_about(6, Aim::Teach);
        let reply = thread::scope(|scope| {
            let sending =
                scope.spawn(|| learner.asking.send(&learner.library, &ask, NOW, move |piece| drop(tell.send(owned(piece)))));
            assert_eq!(news.recv_timeout(LONG).unwrap().trim_end(), "So.");
            learner.asking.stop("q1");
            sending.join().unwrap().unwrap()
        });
        assert_eq!((reply.messages, reply.taught), (vec![], false));
        assert_eq!((learner.chat(), learner.taught(6)), before);
    }

    /// There is no stage there, and what counts is the last proposal of the board.
    #[test]
    fn a_proposal_on_a_board_of_the_learners_own_is_explained() {
        let learner = Learner::hearing("solve");
        let explain = |explains| SendChat { text: "Explain what you proposed.".into(), explains, ..learner.question("q2") };
        let ask = |explains| learner.asking.send(&learner.library, &explain(explains), NOW, |_| {}).unwrap();
        ask(false);
        let of_the_rules = "Go through these changes";
        assert!(!learner.seen("rules").unwrap().contains(of_the_rules), "nothing was proposed yet");
        ask(false);
        assert!(!learner.seen("rules").unwrap().contains(of_the_rules), "the words alone say nothing");
        // The recording proposes something with every answer.
        let explained = ask(true);
        assert_eq!(proposed(&explained.messages), [None, None]);
        assert!(!explained.messages[1].text.is_empty());
        assert!(learner.seen("rules").unwrap().contains(of_the_rules));
        let input = learner.seen("input").unwrap();
        assert!(input.contains(r#"{"do":"connect","from":"Post service","to":"New posts""#), "{input}");
        assert_eq!(learner.chat().iter().filter(|message| message.stage.is_none()).count(), 6);
    }

    /// Claude would answer without the question and its guide, and the plan would pay for that.
    #[test]
    fn a_question_on_an_attempt_needs_its_stage() {
        let learner = Learner::hearing("review").on_an_attempt();
        let told = "This board belongs to a question, and BOB was not told which stage you mean. Open the board again.";
        assert!(matches!(learner.send("q1"), Err(Error::Invalid(why)) if why == told));
        // Nor does it go out when BOB cannot read which question it is.
        learner.meddle("UPDATE attempts SET challenge = 'damaged'");
        assert!(matches!(learner.send("q1"), Err(Error::Invalid(_))));
        assert!(!learner.was_started());
        assert_eq!((learner.requests(), learner.chat()), (0, vec![]));
    }

    #[test]
    fn a_question_about_a_stage_needs_an_attempt() {
        let learner = Learner::hearing("review");
        assert!(matches!(learner.send_about(4, Aim::Review), Err(Error::NotFound("challenge"))));
        let learner = learner.on_an_attempt();
        for stage in [0, 10, u8::MAX] {
            let refused = learner.send_about(stage, Aim::Ask);
            assert!(matches!(refused, Err(Error::Invalid(why)) if why == "BOB has no such stage."), "{stage}");
        }
        learner.meddle("UPDATE attempts SET challenge = 'damaged'");
        assert!(matches!(learner.send_about(4, Aim::Review), Err(Error::Invalid(_))));
        assert!(!learner.was_started());
        assert_eq!((learner.requests(), learner.chat()), (0, vec![]));
    }

    #[test]
    fn a_verdict_without_a_word_is_kept() {
        let learner = Learner::hearing("own").on_an_attempt();
        learner.will_hear(&ends("<changes>\n{\"do\":\"verdict\",\"ready\":true}\n</changes>").to_string());
        let reply = learner.send_about(4, Aim::Review).unwrap();
        let told = "Claude gave its verdict without a word of explanation.";
        assert_eq!(said(&reply.messages), [QUESTION, (Role::Claude, told, Ended::Whole)]);
        assert_eq!(reply.messages[1].ready, Some(true));
        assert_eq!(learner.chat(), reply.messages);
        assert_eq!(learner.marks()[3], Some(true));
        // In any other answer it is none, and a review can lack both.
        let empty = "Claude's answer was empty. Ask again.";
        assert_eq!(sentence(learner.send_about(4, Aim::Compare)), empty);
        learner.will_hear(&ends("<changes>\n</changes>").to_string());
        assert_eq!(sentence(learner.send_about(4, Aim::Review)), empty);
        assert_eq!((learner.chat().len(), learner.marks()[3]), (2, Some(true)));
    }

    /// The marking guide opens in stage 9, and Claude is told of it with every message about a stage.
    #[test]
    fn the_guide_does_not_reach_the_screens_through_a_message() {
        let aims = [Aim::Ask, Aim::Review, Aim::Solve, Aim::Compare, Aim::Teach];
        let answers = ["review", "solve", "cut", "limit", "declined", "signed-out", "credits", "key", "billed-words", "nonsense"];
        for (answer, aim) in answers.map(|answer| (answer, Aim::Review)).into_iter().chain(aims.map(|aim| ("solve", aim))) {
            let learner = Learner::hearing(answer).on_an_attempt();
            let mut told = String::new();
            let ask = learner.question_about(8, aim);
            let reply = learner.asking.send(&learner.library, &ask, NOW, |piece| told.push_str(&owned(piece)));
            told.push_str(&reply.map_or_else(|why| json!(why), |reply| json!(reply)).to_string());
            told.push_str(&json!([learner.chat(), learner.status().unwrap(), learner.own()]).to_string());
            assert!(!told.contains("SECRET"), "{answer} {aim:?}: {told}");
            let input = learner.seen("input").unwrap();
            for part in ["SECRET point", "SECRET mistake", "SECRET dive", "SECRET of the dive"] {
                assert!(input.contains(part), "{answer} {aim:?}: Claude was not told of the {part}");
            }
        }
    }

    #[test]
    fn an_own_question_is_written_and_kept() {
        let learner = Learner::hearing("question");
        learner.library.with(|db| db.add_challenge(&with_a_secret_guide(), NOW - 1)).unwrap();
        for (key, value) in [("model", "haiku"), ("effort", "high"), ("language", "pt")] {
            learner.library.with(|db| db.change_setting(key, value)).unwrap();
        }
        let written = learner.write_own("w1").unwrap().unwrap();
        assert_eq!((written.title.as_str(), written.difficulty), ("Parking garage", Difficulty::Easy));
        assert_eq!((written.own, &written.going), (true, &None));
        let own = learner.own();
        assert_eq!((own.len(), &own[0]), (2, &written), "the newest first");
        // It is a whole question, on which the learner can work.
        let board = learner.library.with(|db| db.start_challenge(&written.id, NOW)).unwrap();
        let attempt = learner.library.with(|db| db.attempt(&board.id)).unwrap().unwrap();
        assert_eq!((attempt.challenge.stages.len(), attempt.challenge.deep_dives.len()), (9, 2));

        assert_eq!((learner.requests(), learner.chat()), (1, vec![]));
        let input = learner.seen("input").unwrap();
        assert!(input.starts_with("<challenge>\nDesign a parking garage\n</challenge>\n"), "{input}");
        let args = learner.seen("args").unwrap();
        assert!(args.contains("--model\nhaiku\n--effort\nhigh\n"), "{args}");
        assert!(learner.seen("rules").unwrap().contains("Portuguese"));
    }

    /// As long as the box for it takes, with a guide that is full to its limits.
    #[test]
    fn a_long_brief_is_kept_whole_and_goes_along() {
        let mut learner = Learner::hearing("own");
        let facts: String = (1..).map(|number| format!("Fact {number:03}.\n")).take(800).collect();
        let brief = facts.get(..8_000).unwrap().trim();
        let point = |number: usize| format!("{number} {}", "p".repeat(398));
        let points = |count: usize| (0..count).map(point).collect::<Vec<_>>();
        let stage = json!({ "question": "q".repeat(300), "covers": points(8), "mistakes": points(6) });
        let dive = json!({ "title": "Dive", "covers": points(8) });
        let question = json!({
            "title": "Parking garage",
            "difficulty": "easy",
            "brief": brief,
            "stages": vec![stage; 9],
            "deep_dives": vec![dive; 4],
        });
        learner.will_hear(&ends(&question.to_string()).to_string());
        let written = learner.asking.write_challenge(&learner.library, "w1", brief, NOW).unwrap().unwrap();
        assert_eq!(written.brief, brief);
        assert!(learner.seen("input").unwrap().contains(brief), "what the learner pasted");

        learner.board = learner.library.with(|db| db.start_challenge(&written.id, NOW)).unwrap().id;
        learner.write("answer", "review");
        learner.forget_what_was_seen();
        learner.send_about(4, Aim::Review).unwrap();
        let input = learner.seen("input").unwrap();
        assert!(brief.lines().all(|fact| input.contains(&format!("\n  {fact}\n"))), "each message has all of it");
    }

    #[test]
    fn half_a_challenge_is_not_kept() {
        let learner = Learner::hearing("cut");
        let refused = |learner: &Learner| matches!(learner.write_own("w1"), Err(Error::Invalid(why)) if why == NOT_COMPLETE);
        assert!(refused(&learner));
        // Words alone are none, and neither is one that looks whole when Claude had more to say.
        learner.write("answer", "whole");
        assert!(refused(&learner));
        learner.write("answer", "own");
        learner.write("own.jsonl", &WRITTEN.replace("end_turn", "max_tokens"));
        assert!(refused(&learner));
        assert_eq!((learner.own(), learner.requests()), (vec![], 3));
        // The same one that ended by itself is kept, so it was the end that counted.
        learner.write("own.jsonl", WRITTEN);
        assert!(learner.write_own("w1").unwrap().is_some());
    }

    #[test]
    fn a_stop_while_it_is_written_keeps_nothing() {
        // In the first one all of its text has come by then, and only the end is missing.
        let (text, _) = WRITTEN.split_once("{\"type\":\"stream_event\",\"event\":{\"type\":\"message_delta\"").unwrap();
        for lines in [format!("{text}#hang 30\n"), WRITTEN.replacen('\n', "\n#hang 30\n", 1)] {
            let learner = Learner::hearing("own");
            learner.write("own.jsonl", &lines);
            thread::scope(|scope| {
                let writing = scope.spawn(|| learner.write_own("w1"));
                until("the question", || learner.seen("input").is_some());
                learner.asking.stop("w1");
                assert_eq!(writing.join().unwrap().unwrap(), None);
            });
            assert!(!is_running(&learner.seen("pid").unwrap()));
            assert_eq!((learner.own(), learner.requests()), (vec![], 1));
        }
    }

    #[test]
    fn a_stop_before_it_is_written_sends_nothing() {
        let learner = Learner::hearing("question");
        learner.asking.stop("w1");
        assert_eq!(learner.write_own("w1").unwrap(), None);
        assert!(!learner.was_started());

        learner.write("auth.json", "#hang 30\n");
        thread::scope(|scope| {
            let writing = scope.spawn(|| learner.write_own("w2"));
            until("the check of the sign-in", || learner.seen("auth-pid").is_some());
            learner.asking.stop("w2");
            assert_eq!(writing.join().unwrap().unwrap(), None);
        });
        assert!(!learner.was_asked());
        assert_eq!((learner.own(), learner.requests()), (vec![], 0));
    }

    #[test]
    fn credits_hold_back_this_way_too() {
        for (answer, why) in [("credits", Error::Credits), ("key", Error::Key), ("own", Error::Unseen)] {
            let learner = Learner::hearing(answer);
            learner.write("own.jsonl", &format!("{}\n#hang 30\n", come("Here ")));
            assert_eq!(sentence(learner.write_own("w1")), why.to_string(), "{answer}");
            learner.write("answer", "question");
            learner.forget_what_was_seen();
            assert_eq!(sentence(learner.write_own("w2")), HELD_BACK, "{answer}");
            assert_eq!(sentence(learner.send("q1")), HELD_BACK, "{answer}");
            assert!(!learner.was_started(), "{answer}");
            assert_eq!((learner.own(), learner.requests()), (vec![], 1), "{answer}");
        }

        // One that is being written says why it has ended, when something else has met them.
        let learner = Learner::hearing("slow");
        thread::scope(|scope| {
            let writing = scope.spawn(|| learner.write_own("w1"));
            until("the question", || learner.seen("input").is_some());
            learner.asking.remember_credits(&learner.library, Payer::Credits);
            assert_eq!(sentence(writing.join().unwrap()), HELD_BACK);
        });
        assert_eq!(learner.own(), []);
    }

    #[test]
    fn an_empty_question_sends_nothing() {
        let learner = Learner::hearing("question");
        for nothing in ["", " \n", &"a".repeat(8_001)] {
            let refused = learner.asking.write_challenge(&learner.library, "w1", nothing, NOW);
            assert!(matches!(refused, Err(Error::Invalid(_))), "{refused:?}");
        }
        assert!(!learner.was_started());
        assert_eq!((learner.own(), learner.requests()), (vec![], 0));
        // It does not stay under way: the same one may go again.
        assert!(learner.write_own("w1").unwrap().is_some());
    }

    #[test]
    fn an_own_question_is_kept_as_soon_as_the_library_is_free() {
        let learner = Learner::hearing("own");
        learner.write("own.jsonl", &WRITTEN.replace("{\"type\":\"result\"", "#sleep 0.5\n{\"type\":\"result\""));
        let written = thread::scope(|scope| {
            let writing = scope.spawn(|| learner.write_own("w1"));
            until("the question", || learner.seen("input").is_some());
            let (lock, began) = (learner.locked(), Instant::now());
            // Longer than the library waits by itself, and the others get their turn meanwhile.
            while began.elapsed() < Duration::from_secs(3) {
                learner.library.with(|db| db.boards()).unwrap();
                thread::sleep(Duration::from_millis(5));
            }
            assert!(!writing.is_finished());
            drop(lock);
            writing.join().unwrap().unwrap()
        });
        assert!(written.is_some());
        assert_eq!(learner.own(), Vec::from_iter(written));
    }

    #[test]
    fn quitting_and_a_page_that_has_died_end_what_is_being_written() {
        type End = fn(&Asking);
        for (end, after) in [(Asking::stop_questions as End, None), (Asking::stop_all as End, Some("BOB is closing."))] {
            let learner = Learner::hearing("slow");
            thread::scope(|scope| {
                let writing = scope.spawn(|| learner.write_own("w1"));
                until("the question", || learner.seen("input").is_some());
                let began = Instant::now();
                end(&learner.asking);
                let took = began.elapsed();
                assert!(!is_running(&learner.seen("pid").unwrap()));
                assert!(took < Duration::from_secs(2), "{took:?}");
                assert_eq!(writing.join().unwrap().unwrap(), None);
            });
            assert_eq!(learner.own(), []);
            learner.write("answer", "question");
            let next = learner.write_own("w2").map(|written| written.is_some()).map_err(|why| why.to_string());
            assert_eq!(next, after.map_or(Ok(true), |why| Err(why.into())));
        }
    }

    #[test]
    fn a_question_takes_the_settings_and_the_talk_so_far_along() {
        let learner = Learner::hearing("whole");
        for (key, value) in [("model", "haiku"), ("effort", "high"), ("language", "pt")] {
            learner.library.with(|db| db.change_setting(key, value)).unwrap();
        }
        learner.send("q1").unwrap();
        let mut second = learner.question("q2");
        second.text = "And where does it go?".into();
        second.design.pieces = (1..=30)
            .map(|n| Piece {
                id: format!("p{n}"),
                element: format!("e{n}"),
                label: "Links".into(),
                technology: None,
                part: "Service".into(),
                note: "long ".repeat(400),
                details: Vec::new(),
                group: None,
                comment: String::new(),
            })
            .collect();
        let reply = learner.asking.send(&learner.library, &second, NOW, |_| {}).unwrap();
        assert!(reply.left_out > 0, "the learner hears what Claude was not shown");
        let input = learner.seen("input").unwrap();
        for part in ["Learner: What is a cache?", "You: Use a cache.", "p1 \"Links\"", "And where does it go?"] {
            assert!(input.contains(part), "{part}");
        }
        let args = learner.seen("args").unwrap();
        assert!(args.contains("--model\nhaiku\n--effort\nhigh\n"), "{args}");
        assert!(learner.seen("rules").unwrap().contains("Portuguese"));
    }

    #[test]
    fn a_failure_keeps_nothing() {
        let learner = Learner::hearing("limit");
        assert!(matches!(learner.send("q1"), Err(Error::Claude(why)) if why.starts_with("Your plan's limit is reached.")));
        assert_eq!((learner.chat(), learner.requests()), (vec![], 1));
        // All of this answer is a link without words, to a piece that the board does not have.
        learner.write("answer", "own");
        learner.will_hear(&ends("[[p9|]]").to_string());
        assert_eq!(sentence(learner.send("q1")), "Claude's answer was empty. Ask again.");
        assert_eq!(learner.chat(), []);
        // Neither stays under way: the same question may go again.
        learner.write("answer", "whole");
        learner.send("q1").unwrap();
    }

    #[test]
    fn a_question_that_cannot_be_kept_or_is_none_is_not_sent() {
        let learner = Learner::hearing("whole");
        let gone = SendChat { board_id: "gone".into(), ..learner.question("q1") };
        assert!(matches!(learner.asking.send(&learner.library, &gone, NOW, |_| {}), Err(Error::NotFound("board"))));
        let empty = SendChat { text: " \n".into(), ..learner.question("q2") };
        assert!(matches!(learner.asking.send(&learner.library, &empty, NOW, |_| {}), Err(Error::Invalid(_))));
        assert!(!learner.was_started());
    }

    #[test]
    fn an_answer_is_kept_as_soon_as_the_library_is_free() {
        let learner = Learner::hearing("own");
        learner.will_hear(&use_and_then(&ends("Use a cache."), "0.2"));
        let reply = thread::scope(|scope| {
            let (asked, news) = learner.sending(scope, "q1");
            assert_eq!(news.recv_timeout(LONG).unwrap(), "Use ");
            let (lock, began) = (learner.locked(), Instant::now());
            // Longer than the library waits by itself. The others get their turn meanwhile: could they not read here,
            // the lock would never end.
            while began.elapsed() < Duration::from_secs(3) {
                learner.library.with(|db| db.boards()).unwrap();
                thread::sleep(Duration::from_millis(5));
            }
            assert!(!asked.is_finished());
            drop(lock);
            asked.join().unwrap().unwrap()
        });
        assert_eq!(said(&reply.messages), [QUESTION, (Role::Claude, "Use a cache.", Ended::Whole)]);
        assert_eq!(learner.chat(), reply.messages);
    }

    #[test]
    fn an_answer_that_cannot_be_kept_for_another_reason_is_not_tried_again() {
        let learner = Learner::hearing("whole");
        learner.meddle("CREATE TRIGGER full BEFORE INSERT ON chat_messages BEGIN SELECT RAISE(ABORT, 'the disk is full'); END");
        let began = Instant::now();
        assert!(matches!(learner.send("q1"), Err(Error::Db(_))));
        let took = began.elapsed();
        assert!(took < Duration::from_secs(4), "{took:?}");
        assert_eq!(learner.requests(), 1, "it was asked");
    }

    #[test]
    fn stopping_keeps_what_came() {
        let learner = Learner::hearing("slow");
        let reply = thread::scope(|scope| {
            let (asked, news) = learner.sending(scope, "q1");
            assert_eq!(news.recv_timeout(LONG).unwrap(), "Use ");
            learner.asking.stop("q1");
            asked.join().unwrap().unwrap()
        });
        assert_eq!(said(&reply.messages), [QUESTION, (Role::Claude, "Use ", Ended::Stopped)]);
        assert_eq!(learner.chat(), reply.messages);
        assert!(!is_running(&learner.seen("pid").unwrap()));
        learner.asking.stop("q1"); // it has ended already
    }

    #[test]
    fn stopped_before_any_text_there_is_nothing_to_keep() {
        // The second answer has only begun a link when it is stopped, and the third a block too, with a whole change.
        let begun = format!("[[p\n<changes>\n{ADD}\n");
        for piece in [None, Some("[[p"), Some(&*begun)] {
            let learner = Learner::hearing_only(piece);
            let reply = thread::scope(|scope| {
                let (asked, news) = learner.sending(scope, "q1");
                match piece {
                    Some(_) => assert_eq!(news.recv_timeout(LONG).unwrap(), "[[p"),
                    None => until("the question", || learner.seen("input").is_some()),
                }
                learner.asking.stop("q1");
                asked.join().unwrap().unwrap()
            });
            assert_eq!((reply.messages, learner.chat(), learner.requests()), (vec![], vec![], 1), "{piece:?}");
        }
    }

    #[test]
    fn a_stop_before_or_during_the_check_of_the_sign_in_sends_nothing() {
        let learner = Learner::hearing("whole");
        learner.asking.stop("q1");
        assert_eq!(learner.send("q1").unwrap().messages, []);
        assert!(!learner.was_started());

        learner.write("auth.json", "#hang 30\n");
        thread::scope(|scope| {
            let (asked, _news) = learner.sending(scope, "q2");
            until("the check of the sign-in", || learner.seen("auth-pid").is_some());
            learner.asking.stop("q2");
            assert_eq!(asked.join().unwrap().unwrap().messages, []);
        });
        assert!(!learner.was_asked());
        assert_eq!((learner.chat(), learner.requests()), (vec![], 0));
    }

    #[test]
    fn the_last_sixteen_stops_that_came_too_early_are_remembered() {
        let learner = Learner::hearing("whole");
        for n in 0..=16 {
            learner.asking.stop(&format!("q{n}"));
        }
        assert_eq!(learner.send("q1").unwrap().messages, []);
        assert_eq!(learner.send("q16").unwrap().messages, []);
        assert!(!learner.was_started());
        assert_eq!(learner.send("q0").unwrap().messages.len(), 2);
        // A Stop counts once.
        assert_eq!(learner.send("q1").unwrap().messages.len(), 2);
    }

    #[test]
    fn questions_at_the_same_time_are_kept_apart() {
        let learner = Learner::hearing("slow");
        thread::scope(|scope| {
            let (first, news) = learner.sending(scope, "q1");
            assert_eq!(news.recv_timeout(LONG).unwrap(), "Use ");
            let (second, news) = learner.sending(scope, "q2");
            assert_eq!(news.recv_timeout(LONG).unwrap(), "Use ");
            let again = learner.send("q1");
            // The younger one first, so that a Stop which takes whatever it finds is noticed.
            learner.asking.stop("q2");
            let stopped = second.join().unwrap().unwrap();
            let goes_on = !first.is_finished();
            learner.asking.stop("q1");
            first.join().unwrap().unwrap();
            assert_eq!(said(&stopped.messages), [QUESTION, (Role::Claude, "Use ", Ended::Stopped)]);
            assert!(goes_on);
            assert_eq!(sentence(again), "BOB is asking this question already.");
        });
        assert_eq!((learner.chat().len(), learner.requests()), (4, 2));
    }

    #[test]
    fn quitting_keeps_what_came_and_leaves_no_program() {
        let learner = Learner::hearing("slow");
        thread::scope(|scope| {
            let (asked, news) = learner.sending(scope, "q1");
            assert_eq!(news.recv_timeout(LONG).unwrap(), "Use ");
            let pid = learner.seen("pid").unwrap();
            assert!(is_running(&pid));
            let began = Instant::now();
            learner.asking.stop_all();
            let took = began.elapsed();
            assert_eq!(said(&learner.chat()), [QUESTION, (Role::Claude, "Use ", Ended::Stopped)]);
            assert!(!is_running(&pid));
            assert!(took < Duration::from_secs(2), "{took:?}");
            assert_eq!(asked.join().unwrap().unwrap().messages.len(), 2);
        });
        learner.forget_what_was_seen();
        assert_eq!(sentence(learner.send("q2")), "BOB is closing.");
        assert_eq!(sentence(learner.status()), "BOB is closing.");
        assert_eq!(sentence(learner.test()), "BOB is closing.");
        assert!(!learner.was_started());
    }

    #[test]
    fn quitting_ends_a_test_and_a_check_of_the_sign_in_too() {
        type Work = fn(&Learner) -> String;
        let check: Work = |learner| sentence(learner.status());
        let test: Work = |learner| sentence(learner.test());
        for (answer, seen, work) in [("whole", "auth-pid", check), ("slow", "pid", test)] {
            let learner = Learner::hearing(answer);
            if seen == "auth-pid" {
                learner.write("auth.json", "#hang 30\n");
            }
            thread::scope(|scope| {
                let working = scope.spawn(|| work(&learner));
                until("the program", || learner.seen(seen).is_some());
                let began = Instant::now();
                learner.asking.stop_all();
                let took = began.elapsed();
                assert!(!is_running(&learner.seen(seen).unwrap()));
                assert!(took < Duration::from_secs(2), "{took:?}");
                assert_eq!(working.join().unwrap(), "BOB is closing.");
            });
        }
    }

    #[test]
    fn quitting_does_not_wait_when_nothing_is_under_way_and_never_for_long() {
        let asking = without_program();
        let began = Instant::now();
        asking.stop_all();
        assert!(began.elapsed() < Duration::from_millis(500));

        // One that does not listen to its stopper.
        let asking = without_program();
        let _turn = asking.begin(Work::Test).unwrap();
        let began = Instant::now();
        asking.stop_all();
        let took = began.elapsed();
        assert!((1_900..3_000).contains(&took.as_millis()), "{took:?}");
    }

    #[test]
    fn quitting_takes_no_longer_when_the_library_is_locked() {
        let learner = Learner::hearing("slow");
        thread::scope(|scope| {
            let (asked, news) = learner.sending(scope, "q1");
            assert_eq!(news.recv_timeout(LONG).unwrap(), "Use ");
            let _lock = learner.locked();
            let began = Instant::now();
            learner.asking.stop_all();
            learner.library.close();
            assert!(matches!(asked.join().unwrap(), Err(Error::Db(_))), "tried once");
            let took = began.elapsed();
            assert!(took < Duration::from_millis(3_500), "{took:?}");
        });
    }

    #[test]
    fn no_program_is_started_for_a_library_that_is_closed() {
        let learner = Learner::hearing("whole");
        learner.library.close();
        assert_eq!(sentence(learner.status()), "BOB is closing.");
        assert_eq!(sentence(learner.asking.retry(&learner.library, NOW)), "BOB is closing.");
        assert_eq!(sentence(learner.send("q1")), "BOB is closing.");
        assert_eq!(sentence(learner.write_own("w1")), "BOB is closing.");
        assert_eq!(sentence(learner.test()), "BOB is closing.");
        assert!(!learner.was_started());
    }

    #[test]
    fn the_board_can_be_saved_while_claude_answers() {
        let learner = Learner::hearing("slow");
        let save = SaveBoard {
            id: learner.board.clone(),
            scene: "{\"elements\":[]}".into(),
            base_version: 0,
            new_files: vec![],
            on_conflict: OnConflict::Ask,
        };
        thread::scope(|scope| {
            let (asked, news) = learner.sending(scope, "q1");
            assert_eq!(news.recv_timeout(LONG).unwrap(), "Use ");
            let (tell, saved) = channel();
            let library = &learner.library;
            scope.spawn(move || tell.send(library.with(|db| db.save_board(&save, NOW)).is_ok()));
            let saved = saved.recv_timeout(Duration::from_secs(1));
            let answers = !asked.is_finished();
            learner.asking.stop("q1");
            asked.join().unwrap().unwrap();
            assert_eq!(saved, Ok(true));
            assert!(answers, "Claude was still answering");
        });
    }

    #[test]
    fn the_test_of_the_connection_counts_and_keeps_no_message() {
        let learner = Learner::hearing("whole");
        learner
            .write("auth.json", "#sleep 0.3\n{\"loggedIn\": true, \"authMethod\": \"claude.ai\", \"subscriptionType\": \"pro\"}");
        let tested = learner.test().unwrap();
        assert_eq!((tested.text.as_str(), tested.model.as_deref()), ("Use a cache.", Some("claude-sonnet-5-6")));
        assert!(tested.checked_ms >= 300 && tested.answered_ms > 0, "{tested:?}");
        assert_eq!((learner.requests(), learner.chat()), (1, vec![]));
    }

    #[test]
    fn whatever_is_asked_forbids_the_address_of_the_account() {
        let forbids = |learner: &Learner| {
            let rules = learner.seen("rules").unwrap();
            assert!(rules.contains("Never write the learner's email address or account name"), "{rules}");
            learner.forget_what_was_seen();
        };
        let learner = Learner::hearing("question");
        learner.send("q1").unwrap();
        forbids(&learner);
        learner.test().unwrap();
        forbids(&learner);
        learner.write_own("w1").unwrap();
        forbids(&learner);
        let learner = learner.on_an_attempt();
        learner.send_about(4, Aim::Review).unwrap();
        forbids(&learner);
    }

    #[test]
    fn the_test_of_the_connection_tells_whether_the_plan_was_named_as_the_payer() {
        // This answer says that no usage credits are in use, and the other one says nothing of them.
        for (answer, plan_confirmed) in [("whole", true), ("no-pieces", false)] {
            assert_eq!(Learner::hearing(answer).test().unwrap().plan_confirmed, plan_confirmed, "{answer}");
        }
    }

    #[test]
    fn only_the_test_copy_knows_the_stand_in() {
        let folder = Path::new("/data");
        assert_eq!(stand_in_for("study.bob.desktop", Some(folder)), None);
        assert_eq!(stand_in_for("study.bob.desktop", None), None);
        assert_eq!(stand_in_for("study.bob.desktop.dev", None), Some(PathBuf::new()));
        assert_eq!(stand_in_for("study.bob.desktop.dev", Some(folder)), Some(folder.join("stand-in/claude")));
    }
}
