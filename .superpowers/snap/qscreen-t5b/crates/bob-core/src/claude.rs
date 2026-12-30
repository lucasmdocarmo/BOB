//! The installed Claude Code program: found, started once for a question, read while it answers, and stopped.
//!
//! The learner's own plan answers, and nothing else may. BOB hands no key and no other account to the program, but the
//! program can find one by itself, in its own settings or its saved sign-ins. So it is also ended as soon as it says that
//! a key, another account or usage credits pay, and when an answer begins before it has said that no key is in use.

mod room;
mod sign_in;
mod stream;

use std::ffi::{OsStr, OsString};
use std::io::{self, BufRead, BufReader, Read, Write};
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Receiver, RecvTimeoutError, sync_channel};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};
use std::{env, thread};

use tempfile::NamedTempFile;

use crate::{Error, Result};
use stream::{End, Event, Paying, Reading};

pub use room::Room;
pub use sign_in::{SignIn, sign_in};
pub use stream::Payer;

/// What Claude is given for one question.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Prompt {
    /// Who Claude is and how it answers: the system prompt.
    pub rules: String,
    /// The question, with all that belongs to it.
    pub input: String,
}

/// Which Claude answers, and how long it thinks, in the words of the program (`sonnet`, `medium`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Engine {
    pub model: String,
    pub effort: String,
}

/// How an answer ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Ended {
    Whole,
    /// The learner stopped it, or BOB did: something other than the plan may pay, the page is gone, or BOB quits.
    Stopped,
    /// It reached the length limit of an answer.
    Cut,
}

/// An answer, once nothing more comes.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Said {
    pub text: String,
    pub ended: Ended,
    /// The full name of the model that answered, when the program told it.
    pub model: Option<String>,
    /// The program said that the plan paid. Without that it only did not say that somebody else did.
    pub plan_confirmed: bool,
}

impl Said {
    /// Nothing: the question was stopped before anything came.
    #[must_use]
    pub const fn stopped() -> Self {
        Self { text: String::new(), ended: Ended::Stopped, model: None, plan_confirmed: false }
    }
}

/// What `ask` tells while an answer comes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum News<'a> {
    /// The next piece of the answer.
    Text(&'a str),
    /// The answer starts over: every piece so far is void.
    Again,
}

/// Stops a question from another thread. All clones stop the same one.
#[derive(Debug, Clone, Default)]
pub struct Stopper(Arc<AtomicBool>);

// Relaxed is enough: nothing else is handed over with this flag.
impl Stopper {
    /// Ends the question. It takes a moment until `ask` returns.
    pub fn stop(&self) {
        self.0.store(true, Ordering::Relaxed);
    }

    #[must_use]
    pub fn is_stopped(&self) -> bool {
        self.0.load(Ordering::Relaxed)
    }
}

/// The longest time without any line from the program: at the highest effort Claude can think for long.
const SILENCE: Duration = Duration::from_secs(10 * 60);
/// How long to wait for a line before looking whether the question was stopped.
const GLANCE: Duration = Duration::from_millis(250);
/// How long the program may go on after its answer. It can still say then that not the plan has paid.
const AFTERWARDS: Duration = Duration::from_secs(2);
/// How long to wait for what an ended program had written before. All of it passes only when a child of the program
/// holds the output open.
const LAST_WORDS: Duration = Duration::from_millis(500);
/// How many lines may wait to be read, and how many of the errors are kept: the first half and the last.
const WAITING: usize = 100;
/// The most bytes of a line. The program sends nothing that is nearly as long, and a longer line ends the run: it could
/// fill the memory, and what it says would stay unknown.
const LONGEST_LINE: usize = 16 * 1024 * 1024;
/// How many characters are kept of a line of the errors, and of a whole failure. That is far more than a sentence needs,
/// and the search for one takes a time that grows with the square of the length.
const LONGEST_COMPLAINT: usize = 4_000;

/// Held while a program is started. On a Mac a new pipe can, for a moment, be inherited by a program that another thread
/// starts just then. The first program would not see the end of its question until the other one has ended.
static STARTING: Mutex<()> = Mutex::new(());

/// Where the program usually lies. A program that is started from the Finder has a `PATH` without these.
const USUAL: [&str; 2] = ["/opt/homebrew/bin", "/usr/local/bin"];
const USUAL_AT_HOME: [&str; 3] = [".local/bin", ".claude/local", ".npm-global/bin"];

/// Where the Claude Code program is, or nothing when it is not installed. With `only`, it is that program or none:
/// the stand-in lies there in the test copy of BOB, which must never start the real one.
#[must_use]
pub fn find_claude(only: Option<&Path>) -> Option<PathBuf> {
    if let Some(only) = only {
        return may_run(only).then(|| only.to_path_buf());
    }
    let mut folders = USUAL.map(PathBuf::from).to_vec();
    if let Some(home) = env::home_dir() {
        folders.extend(USUAL_AT_HOME.map(|folder| home.join(folder)));
    }
    find_in(&folders, env::var_os("PATH").as_deref())
}

fn find_in(folders: &[PathBuf], path: Option<&OsStr>) -> Option<PathBuf> {
    let on_the_path = path.into_iter().flat_map(env::split_paths);
    let folders = folders.iter().cloned().chain(on_the_path);
    // A folder that is not a full path would be another one as soon as the program runs in its own.
    folders.filter(|folder| folder.is_absolute()).map(|folder| folder.join("claude")).find(|program| may_run(program))
}

fn may_run(program: &Path) -> bool {
    program.metadata().is_ok_and(|file| file.is_file() && file.permissions().mode() & 0o111 != 0)
}

/// Asks Claude one question: starts the program in a new folder in `room`, tells `on_news` what comes, and gives the
/// answer when it has ended. The program and its folder are gone when this returns, whatever happened.
///
/// What it gives and all the pieces since the last [`News::Again`] are the same text.
///
/// # Errors
///
/// [`Error::Credits`] when usage credits pay for the answer, [`Error::Key`] when an API key or another account does, and
/// [`Error::Unseen`] when the program did not say who does: it is ended at once, and nothing more is told.
/// [`Error::Claude`], with the sentence for the learner, when there is no answer. [`Error::Io`] when there is no
/// place for the program's folder.
pub fn ask(
    program: &Path,
    room: &Room,
    prompt: &Prompt,
    engine: &Engine,
    stopper: &Stopper,
    on_news: impl FnMut(News<'_>),
) -> Result<Said> {
    ask_within(program, room, prompt, engine, stopper, SILENCE, on_news)
}

fn ask_within(
    program: &Path,
    room: &Room,
    prompt: &Prompt,
    engine: &Engine,
    stopper: &Stopper,
    silence: Duration,
    mut on_news: impl FnMut(News<'_>),
) -> Result<Said> {
    if stopper.is_stopped() {
        return Ok(Said::stopped());
    }
    // The last of these three goes first: the program is ended before its rules and its folder are removed.
    let folder = room.folder()?;
    let mut rules = NamedTempFile::new_in(folder.path())?;
    rules.write_all(prompt.rules.as_bytes())?;
    let mut running = Running::start(program, &arguments(rules.path(), engine), folder.path(), prompt.input.clone())?;

    let mut reading = Reading::default();
    let mut last_line = Instant::now();
    while reading.end.is_none() && !stopper.is_stopped() {
        match running.listen_strictly()? {
            Heard::Line(line) => {
                last_line = Instant::now();
                match reading.line(&line) {
                    Some(Event::Text(piece)) => on_news(News::Text(&piece)),
                    Some(Event::Again) => on_news(News::Again),
                    Some(Event::Instead(answer)) => {
                        on_news(News::Again);
                        on_news(News::Text(&answer));
                    }
                    None => {}
                }
            }
            Heard::Nothing if last_line.elapsed() >= silence => {
                return Err(Error::Claude("Claude said nothing for ten minutes, so BOB stopped waiting. Ask again.".into()));
            }
            Heard::Nothing => {}
            Heard::Over => break,
        }
    }
    // Before anything else, also for an answer that was stopped or has failed.
    look_through_the_rest(&mut running, stopper)?;
    let plan_confirmed = running.paying.is_confirmed();
    let said = |ended, reading: Reading| Said { text: reading.text, ended, model: reading.model, plan_confirmed };
    match &reading.end {
        Some(End::Whole) => Ok(said(Ended::Whole, reading)),
        Some(End::Cut) => Ok(said(Ended::Cut, reading)),
        Some(End::Declined) => Err(Error::Claude("Claude declined this question. Try asking it another way.".into())),
        Some(End::Failed(why)) if !why.is_empty() => Err(failed(why)),
        None if stopper.is_stopped() => Ok(said(Ended::Stopped, reading)),
        Some(End::Failed(_)) | None => Err(failed(&running.complaints())),
    }
}

/// The answer is over, and one thing can still change it: that the program says that not the plan pays. Reads on until
/// nothing more is written, for `AFTERWARDS` at most and not after a stop. Then the program is ended, and what it had
/// written by then is looked through as well.
fn look_through_the_rest(running: &mut Running, stopper: &Stopper) -> Result<()> {
    let began = Instant::now();
    while !stopper.is_stopped() && began.elapsed() < AFTERWARDS {
        if let Heard::Over = running.listen_strictly()? {
            return Ok(());
        }
    }
    running.end();
    let ended = Instant::now();
    while ended.elapsed() < LAST_WORDS && !matches!(running.listen_strictly()?, Heard::Over) {}
    Ok(())
}

/// Nothing of the learner's own setup is loaded, no tool is on, and nothing is kept.
fn arguments<'a>(rules: &'a Path, engine: &'a Engine) -> Vec<&'a OsStr> {
    let mut all = ["-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages"].map(OsStr::new).to_vec();
    all.extend(["--no-session-persistence", "--strict-mcp-config", "--disable-slash-commands"].map(OsStr::new));
    all.extend(["--setting-sources", "", "--system-prompt-file"].map(OsStr::new));
    all.push(rules.as_os_str());
    all.extend(["--model", &engine.model, "--effort", &engine.effort, "--tools", ""].map(OsStr::new));
    all
}

/// The environment without anything that points the program at a key, another account or another server. That alone does
/// not keep a key away: the program adds to its environment what its own settings name.
fn clean(vars: impl IntoIterator<Item = (OsString, OsString)>) -> impl Iterator<Item = (OsString, OsString)> {
    vars.into_iter().filter(|(name, _)| {
        let name = name.to_string_lossy();
        !name.starts_with("ANTHROPIC_") && !name.starts_with("CLAUDE")
    })
}

/// The `PATH` for the program: its own folder and the usual ones come first.
fn path_for(program: &Path) -> Option<OsString> {
    let own = program.parent().map(Path::to_path_buf);
    let path = env::var_os("PATH").unwrap_or_default();
    env::join_paths(own.into_iter().chain(USUAL.map(PathBuf::from)).chain(env::split_paths(&path))).ok()
}

/// A failure in the words of the program, as one sentence.
fn failed(why: &str) -> Error {
    Error::Claude(sign_in::explained(&both_ends(why)))
}

/// The first and the last characters of a failure that is too long, as two lines: the reason can stand at its end.
fn both_ends(why: &str) -> String {
    const HALF: usize = LONGEST_COMPLAINT / 2;
    if why.chars().nth(LONGEST_COMPLAINT).is_none() {
        return why.to_owned();
    }
    let start: String = why.chars().take(HALF).collect();
    let end = why.char_indices().nth_back(HALF - 1).and_then(|(at, _)| why.get(at..)).unwrap_or_default();
    format!("{start}\n{end}")
}

fn shortened(complaint: &str) -> String {
    complaint.chars().take(LONGEST_COMPLAINT).collect()
}

/// One run of the program. It is ended when this is dropped, also by a panic.
struct Running {
    child: Child,
    /// What it writes, line by line. The channel closes when both the output and the errors are at their end.
    written: Receiver<Written>,
    /// The first lines of its errors and the last ones, shortened.
    complaints: Vec<String>,
    /// Whether any line of its errors, also a later one, says that something else than the plan is billed.
    is_billed: bool,
    /// What its output has said of who pays, as far as it was listened to strictly.
    paying: Paying,
}

enum Written {
    Output(String),
    /// A line of the errors, shortened, and whether all of it says that something else than the plan is billed.
    Error(String, bool),
}

enum Heard {
    /// A line of the output. One that is longer than `LONGEST_LINE` was broken off, and can also be one of the errors.
    Line(String),
    /// No line of the output for a moment.
    Nothing,
    /// Nothing more will come.
    Over,
}

impl Running {
    /// Starts the program in `folder`, in the clean environment, and gives it `input`.
    fn start(program: &Path, args: &[&OsStr], folder: &Path, input: String) -> Result<Self> {
        let mut command = Command::new(program);
        command.args(args).current_dir(folder).env_clear().envs(clean(env::vars_os()));
        if let Some(path) = path_for(program) {
            command.env("PATH", path);
        }
        command.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
        let would_not = |cause: io::Error| failed(&format!("it would not start ({cause})"));

        let (sender, written) = sync_channel(WAITING);
        let child = {
            let _alone = STARTING.lock().unwrap_or_else(PoisonError::into_inner);
            command.spawn().map_err(would_not)?
        };
        let mut running = Self { child, written, complaints: Vec::new(), is_billed: false, paying: Paying::default() };
        // These threads are never waited for: a child of the program can hold the pipes open after its end. Each ends
        // by itself, when its pipe closes or, with the next line, when nobody listens any more.
        if let Some(mut pipe) = running.child.stdin.take() {
            // This fails when the program ends before it has read everything, and then its output says why. The pipe
            // closes here, which says that the question is complete.
            let write = move || drop(pipe.write_all(input.as_bytes()));
            thread::Builder::new().spawn(write).map_err(would_not)?;
        }
        if let Some(pipe) = running.child.stdout.take() {
            let sender = sender.clone();
            let read = move || pass_on(pipe, |line| sender.send(Written::Output(line)).is_ok());
            thread::Builder::new().spawn(read).map_err(would_not)?;
        }
        if let Some(pipe) = running.child.stderr.take() {
            // Shortened here already, so that no long lines wait in the channel. One that nobody can read goes on as it is,
            // like one of the output, because it ends the run.
            let sorted = |line: String| match line.len() {
                ..=LONGEST_LINE => Written::Error(shortened(&line), stream::names_a_bill(&line)),
                _ => Written::Output(line),
            };
            let read = move || pass_on(pipe, |line| sender.send(sorted(line)).is_ok());
            thread::Builder::new().spawn(read).map_err(would_not)?;
        }
        Ok(running)
    }

    /// Waits a moment for the next line.
    fn listen(&mut self) -> Heard {
        // Asked before the wait, so that what the program wrote just before its end is still heard.
        let has_ended = !matches!(self.child.try_wait(), Ok(None));
        match self.written.recv_timeout(GLANCE) {
            Ok(Written::Output(line)) => Heard::Line(line),
            Ok(Written::Error(line, is_billed)) => {
                self.is_billed |= is_billed;
                if self.complaints.len() == WAITING {
                    // Of too many the ones in the middle go: the reason stands at the start or at the end.
                    self.complaints.remove(WAITING / 2);
                }
                self.complaints.push(line);
                Heard::Nothing
            }
            Err(RecvTimeoutError::Timeout) if !has_ended => Heard::Nothing,
            // The output is closed, or only a child of the ended program still holds it open.
            Err(_) => Heard::Over,
        }
    }

    /// Listens for a question: gives an error as soon as the program says that not the plan pays, and for a line that is
    /// too long to be read.
    fn listen_strictly(&mut self) -> Result<Heard> {
        let heard = self.listen();
        if let Heard::Line(line) = &heard {
            if line.len() > LONGEST_LINE {
                return Err(Error::Claude("Claude Code sent something BOB could not read. Ask again.".into()));
            }
            match self.paying.line(line) {
                Some(Payer::Credits) => return Err(Error::Credits),
                Some(Payer::Key) => return Err(Error::Key),
                Some(Payer::Unseen) => return Err(Error::Unseen),
                None => {}
            }
        }
        if self.is_billed { Err(Error::Key) } else { Ok(heard) }
    }

    /// What it wrote to its errors, as far as it was listened to.
    fn complaints(&self) -> String {
        self.complaints.join("\n")
    }

    fn end(&mut self) {
        // Both fail only for a program that has ended already.
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

impl Drop for Running {
    fn drop(&mut self) {
        self.end();
    }
}

/// Gives each line of a pipe to `to`, until one of the two has had enough. A line that is too long is broken off one byte
/// after `LONGEST_LINE`, and is the last one.
fn pass_on(pipe: impl Read, mut to: impl FnMut(String) -> bool) {
    let mut pipe = BufReader::new(pipe);
    loop {
        let mut line = Vec::new();
        let Ok(1..) = pipe.by_ref().take(LONGEST_LINE as u64 + 1).read_until(b'\n', &mut line) else { return };
        if line.last() == Some(&b'\n') {
            line.pop();
        }
        if !to(String::from_utf8_lossy(&line).into_owned()) || line.len() > LONGEST_LINE {
            return;
        }
    }
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::PermissionsExt;
    use std::panic::{AssertUnwindSafe, catch_unwind};
    use std::sync::mpsc;
    use std::{fs, thread};

    use serde_json::json;

    use super::*;

    /// How `News::Again` is written in a list of news.
    const AGAIN: &str = "(again)";
    /// How the program begins an answer that the plan pays for.
    const FIRST_LINE: &str = r#"{"type":"system","subtype":"init","tools":[],"apiKeySource":"none"}"#;

    /// A copy of the stand-in for the program, in a folder of its own. How it is used stands in its head.
    pub(super) struct StandIn(tempfile::TempDir);

    impl StandIn {
        pub(super) fn playing(answer: &str) -> Self {
            let stand_in = Self(tempfile::tempdir().unwrap());
            for file in fs::read_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/stand-in")).unwrap() {
                let file = file.unwrap();
                fs::copy(file.path(), stand_in.0.path().join(file.file_name())).unwrap();
            }
            stand_in.write("answer", answer);
            stand_in
        }

        /// With an answer that only one test needs. It begins as every answer of the program does.
        fn saying(lines: &str) -> Self {
            Self::saying_only(&format!("{FIRST_LINE}\n{lines}"))
        }

        /// The same without the first line.
        fn saying_only(lines: &str) -> Self {
            let stand_in = Self::playing("own");
            stand_in.write("own.jsonl", lines);
            stand_in
        }

        pub(super) fn write(&self, file: &str, content: &str) {
            fs::write(self.0.path().join(file), content).unwrap();
        }

        pub(super) fn program(&self) -> PathBuf {
            self.0.path().join("claude")
        }

        /// Beside the program, so that it goes with it.
        pub(super) fn room(&self) -> Room {
            Room::new(self.0.path(), "study.bob.test")
        }

        fn seen(&self, what: &str) -> String {
            fs::read_to_string(self.0.path().join(format!("seen-{what}"))).unwrap()
        }

        /// Neither the program nor its private folder is there any more.
        fn left_nothing(&self) -> bool {
            let _alone = STARTING.lock().unwrap();
            let state = Command::new("ps").args(["-o", "stat=", "-p", self.seen("pid").trim()]).output().unwrap().stdout;
            state.is_empty() && !Path::new(self.seen("folder").trim_end()).exists()
        }
    }

    struct Asked {
        result: Result<Said>,
        news: Vec<String>,
        stand_in: StandIn,
    }

    impl Asked {
        fn failure(&self) -> String {
            self.result.as_ref().unwrap_err().to_string()
        }
    }

    fn asked(answer: &str) -> Asked {
        asked_of(StandIn::playing(answer), &question())
    }

    fn asked_of(stand_in: StandIn, prompt: &Prompt) -> Asked {
        let mut news = Vec::new();
        let on_news = |piece: News<'_>| news.push(owned(piece));
        let result = ask(&stand_in.program(), &stand_in.room(), prompt, &engine(), &Stopper::default(), on_news);
        Asked { result, news, stand_in }
    }

    fn question() -> Prompt {
        Prompt { rules: "Answer briefly.\nNever mention \"tools\".".into(), input: "What is a cache?".into() }
    }

    fn engine() -> Engine {
        Engine { model: "sonnet".into(), effort: "medium".into() }
    }

    fn owned(news: News<'_>) -> String {
        match news {
            News::Text(text) => text.into(),
            News::Again => AGAIN.into(),
        }
    }

    /// A whole answer for which the program did not say who paid.
    fn whole(text: &str) -> Said {
        Said { text: text.into(), ended: Ended::Whole, model: Some("claude-sonnet-5-6".into()), plan_confirmed: false }
    }

    #[test]
    fn an_answer_arrives_in_pieces_and_whole() {
        let asked = asked("whole");
        assert_eq!(asked.news, ["Use ", "a cache."]);
        assert_eq!(asked.result.unwrap(), Said { plan_confirmed: true, ..whole("Use a cache.") });
        assert!(asked.stand_in.left_nothing());
    }

    #[test]
    fn every_recorded_answer_begins_as_the_program_does() {
        let mut answers = 0;
        for file in fs::read_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/stand-in")).unwrap() {
            let file = file.unwrap().path();
            if file.extension().is_none_or(|kind| kind != "jsonl") {
                continue;
            }
            answers += 1;
            let answer = fs::read_to_string(&file).unwrap();
            let first: serde_json::Value = serde_json::from_str(answer.lines().next().unwrap()).unwrap();
            assert!(first["type"] == "system" && first["subtype"] == "init", "{}", file.display());
            assert!(first["apiKeySource"].is_string(), "{}", file.display());
        }
        assert!(answers > 20, "{answers}");
    }

    #[test]
    fn an_answer_of_which_nobody_said_who_pays_ends_the_program_at_once() {
        let piece = json!({ "type": "stream_event", "event": { "delta": { "type": "text_delta", "text": "Use " } } });
        let thought = json!({ "type": "stream_event", "event": { "delta": { "type": "thinking_delta", "thinking": "Hm." } } });
        let assistant = json!({ "type": "assistant", "message": { "content": [{ "type": "text", "text": "Use a cache." }] } });
        let without = json!({ "type": "system", "subtype": "init", "tools": [] });
        let null = json!({ "type": "system", "subtype": "init", "apiKeySource": null });
        let result = result_line("Use a cache.").trim_end().to_owned();
        for line in [&piece, &thought, &assistant, &without, &null].map(ToString::to_string).iter().chain([&result]) {
            let began = Instant::now();
            let asked = asked_of(StandIn::saying_only(&format!("{line}\n#hang 30")), &question());
            assert!(matches!(asked.result, Err(Error::Unseen)), "{line}: {:?}", asked.result);
            assert_eq!(asked.news, [""; 0], "{line}");
            assert!(asked.stand_in.left_nothing() && began.elapsed() < Duration::from_secs(10), "{line}: it ran on");
        }
    }

    #[test]
    fn a_failure_before_the_first_line_tells_its_own_reason() {
        let failed = |why: &str| json!({ "type": "result", "subtype": "success", "is_error": true, "result": why }).to_string();
        let signed_out = SignIn::SignedOut.refusal().unwrap();
        let told = json!({ "type": "assistant", "error": "authentication_failed", "message": { "content": [] } });
        for (lines, why) in [
            (failed("Not logged in · Please run /login"), signed_out),
            (format!("{told}\n{}", failed("Not logged in · Please run /login")), signed_out),
            ("#fail Unable to connect".into(), "Can't reach Claude. Check the internet connection."),
            (failed("model not found. Run /model to pick one."), "Claude could not answer: model not found."),
            (String::new(), "Claude could not answer: it ended without saying why."),
        ] {
            assert_eq!(asked_of(StandIn::saying_only(&lines), &question()).failure(), why, "{lines}");
        }
    }

    #[test]
    fn an_answer_that_starts_over_is_there_once() {
        let asked = asked("again");
        assert_eq!(asked.news, ["Use ", "a ca", AGAIN, "Use ", "a cache."]);
        assert_eq!(asked.result.unwrap(), whole("Use a cache."));
    }

    #[test]
    fn an_answer_goes_on_in_a_second_message_after_the_length_limit() {
        let on = asked("goes-on");
        assert_eq!(on.news, ["Use ", "a ca", "che, ", "then."]);
        assert_eq!(on.result.unwrap(), whole("Use a cache, then."));

        let again = asked("goes-on-again");
        assert_eq!(again.news, ["Use ", "a ca", "che", AGAIN, "Use a ca", "che, ", "then."]);
        assert_eq!(again.result.unwrap(), whole("Use a cache, then."));

        let cut = asked("goes-on-cut");
        assert_eq!(cut.result.unwrap(), Said { ended: Ended::Cut, ..whole("Use a cache, th") });
    }

    #[test]
    fn an_answer_that_came_again_in_one_piece_is_there_once() {
        let started = json!({ "type": "stream_event", "event": { "delta": { "type": "text_delta", "text": "Use a ca" } } });
        let asked = asked_of(StandIn::saying(&format!("{started}\n{}", result_line("Use a cache."))), &question());
        assert_eq!(asked.news, ["Use a ca", AGAIN, "Use a cache."]);
        assert_eq!(asked.result.unwrap().text, "Use a cache.");
    }

    fn result_line(text: &str) -> String {
        format!("{}\n", json!({ "type": "result", "subtype": "success", "is_error": false, "result": text }))
    }

    #[test]
    fn without_pieces_the_result_counts() {
        let asked = asked("no-pieces");
        assert_eq!(asked.news, ["Use a cache."]);
        assert_eq!(asked.result.unwrap(), whole("Use a cache."));
    }

    #[test]
    fn the_ends_are_told_apart() {
        assert_eq!(asked("cut").result.unwrap(), Said { ended: Ended::Cut, ..whole("Use a ca") });
        assert_eq!(asked("declined").failure(), "Claude declined this question. Try asking it another way.");
    }

    #[test]
    fn the_program_gets_these_arguments_and_the_question_by_its_input() {
        let Asked { stand_in, .. } = asked("whole");
        let args = stand_in.seen("args");
        let args: Vec<&str> = args.lines().collect();
        let rules = args.iter().skip_while(|arg| **arg != "--system-prompt-file").nth(1).unwrap();
        let expected = [
            "-p",
            "--output-format",
            "stream-json",
            "--verbose",
            "--include-partial-messages",
            "--no-session-persistence",
            "--strict-mcp-config",
            "--disable-slash-commands",
            "--setting-sources",
            "",
            "--system-prompt-file",
            rules,
            "--model",
            "sonnet",
            "--effort",
            "medium",
            "--tools",
            "",
        ];
        assert_eq!(args, expected);
        assert_eq!(stand_in.seen("input"), question().input);

        assert_eq!(stand_in.seen("rules"), question().rules);
        let copied = fs::metadata(stand_in.0.path().join("seen-rules")).unwrap();
        assert_eq!(copied.permissions().mode() & 0o777, 0o600, "nobody else on this computer may read them");
        let folder = PathBuf::from(stand_in.seen("folder").trim_end());
        assert_eq!(Path::new(rules).parent().unwrap().file_name(), folder.file_name(), "they lie where the program runs");
        assert!(folder.parent().unwrap().ends_with("study.bob.test.questions"), "{}: in BOB's own place", folder.display());
        assert!(!Path::new(rules).exists() && !folder.exists());
    }

    #[test]
    fn no_key_and_no_setting_of_claudes_reaches_it() {
        let kept = ["HOME", "PATH", "LANG", "MY_ANTHROPIC_NOTE"];
        let gone = ["ANTHROPIC_API_KEY", "ANTHROPIC_BASE_URL", "CLAUDE_CODE_USE_BEDROCK", "CLAUDECODE"];
        let vars = gone.iter().chain(&kept).map(|name| (OsString::from(name), OsString::from("1")));
        assert_eq!(clean(vars).map(|(name, _)| name).collect::<Vec<_>>(), kept);

        // The tests may themselves run with such names around them.
        let seen = asked("whole").stand_in.seen("env");
        assert!(seen.lines().any(|name| name == "HOME"));
        assert!(!seen.lines().any(|name| name.starts_with("ANTHROPIC_") || name.starts_with("CLAUDE")), "{seen}");
    }

    #[test]
    fn it_finds_the_programs_that_lie_beside_it_or_in_the_usual_folders() {
        // A program started from the Finder has a PATH without them.
        let Asked { stand_in, .. } = asked("whole");
        let path = stand_in.seen("path");
        let first: Vec<&str> = path.trim_end().split(':').take(3).collect();
        assert_eq!(first, [stand_in.0.path().to_str().unwrap(), "/opt/homebrew/bin", "/usr/local/bin"]);
    }

    #[test]
    fn credits_end_the_program_at_once() {
        let began = Instant::now();
        let asked = asked("credits");
        assert!(matches!(asked.result, Err(Error::Credits)), "{:?}", asked.result);
        assert_eq!(asked.news, [""; 0]);
        assert!(asked.stand_in.left_nothing() && began.elapsed() < Duration::from_secs(10), "it would have run for 30 seconds");
    }

    #[test]
    fn credits_that_are_named_after_the_answer_count_too() {
        let asked = asked("credits-late");
        assert!(matches!(asked.result, Err(Error::Credits)), "{:?}", asked.result);
        assert_eq!(asked.news, ["Use a cache."]);
    }

    #[test]
    fn who_pays_counts_also_when_it_is_named_while_it_is_stopped() {
        let credits = json!({ "type": "rate_limit_event", "rate_limit_info": { "isUsingOverage": true } });
        let result = stopped_after(&credits.to_string());
        assert!(matches!(result, Err(Error::Credits)), "{result:?}");
        let key = json!({ "type": "system", "subtype": "init", "apiKeySource": "apiKeyHelper" });
        for line in [&key.to_string(), "#warn Its usage is billed to someone."] {
            let result = stopped_after(line);
            assert!(matches!(result, Err(Error::Key)), "{line}: {result:?}");
        }
        assert_eq!(stopped_after("#warn Something else.").unwrap().ended, Ended::Stopped);
    }

    /// Asks, and stops when `line` is written but not yet read.
    fn stopped_after(line: &str) -> Result<Said> {
        let piece = json!({ "type": "stream_event", "event": { "delta": { "type": "text_delta", "text": "Use " } } });
        let stand_in = StandIn::saying(&format!("{piece}\n{line}\n#read\n#hang 30"));
        let stopper = Stopper::default();
        let result = ask(&stand_in.program(), &stand_in.room(), &question(), &engine(), &stopper, |_| {
            // It reads the question only after it has written the line.
            let written = stand_in.0.path().join("seen-input");
            let began = Instant::now();
            while !written.exists() && began.elapsed() < Duration::from_secs(10) {
                thread::yield_now();
            }
            stopper.stop();
        });
        assert!(stand_in.left_nothing());
        result
    }

    #[test]
    fn a_key_ends_the_program_at_once() {
        for (answer, news) in [("key", ""), ("key-helper", ""), ("key-managed", ""), ("key-late", "Use ")] {
            let began = Instant::now();
            let asked = asked(answer);
            assert!(matches!(asked.result, Err(Error::Key)), "{answer}: {:?}", asked.result);
            assert_eq!(asked.news.concat(), news, "{answer}");
            assert!(asked.stand_in.left_nothing() && began.elapsed() < Duration::from_secs(10), "{answer} ran on");
        }
    }

    #[test]
    fn a_sign_in_that_changes_during_the_question_ends_it_at_once() {
        for answer in ["billed", "billed-key", "billed-system"] {
            let began = Instant::now();
            let asked = asked(answer);
            assert!(matches!(asked.result, Err(Error::Key)), "{answer}: {:?}", asked.result);
            assert!(asked.stand_in.left_nothing() && began.elapsed() < Duration::from_secs(10), "{answer} ran on");
        }
        // The same words mean nothing in an answer.
        let words = "Each request is billed to its team.";
        let asked = asked("billed-words");
        assert_eq!(asked.news, [words]);
        assert_eq!(asked.result.unwrap(), whole(words));
    }

    #[test]
    fn the_advice_to_use_a_key_is_not_a_bill() {
        let told = "Your organization has disabled Claude subscription access for Claude Code";
        let advice = format!("{told}. Use an Anthropic API key instead.");
        let system = json!({ "type": "system", "subtype": "notice", "content": advice });
        let result = json!({ "type": "result", "subtype": "success", "is_error": true, "result": advice });
        for lines in [format!("#fail {advice}"), format!("{system}\n#warn {advice}\n{result}")] {
            let failure = asked_of(StandIn::saying(&lines), &question()).failure();
            assert!(failure.contains(told), "{lines}: {failure}");
        }
    }

    #[test]
    fn it_is_seen_behind_many_other_errors() {
        let many = "#warn Something else.\n".repeat(3 * WAITING);
        let stand_in = StandIn::saying(&format!("{many}#warn Its USAGE IS BILLED TO someone.\n#hang 30"));
        let asked = asked_of(stand_in, &question());
        assert!(matches!(asked.result, Err(Error::Key)), "{:?}", asked.result);
        assert!(asked.stand_in.left_nothing());
    }

    #[test]
    fn who_pays_counts_also_when_it_is_named_after_the_answer() {
        let answer = result_line("Use a cache.");
        let init = |source| json!({ "type": "system", "subtype": "init", "apiKeySource": source }).to_string();
        for (line, why) in [
            (init("apiKeyHelper"), Error::Key),
            (init("some new way"), Error::Unseen),
            (r#"{"type":"system","note":"It is billed to you."}"#.into(), Error::Key),
        ] {
            let asked = asked_of(StandIn::saying(&format!("{answer}{line}")), &question());
            assert_eq!(asked.news, ["Use a cache."]);
            assert_eq!(asked.result.unwrap_err().to_string(), why.to_string(), "{line}");
        }
        // The errors come through another pipe: without the wait they could be read before the answer.
        let warned = format!("{answer}#sleep 0.5\n#warn Claude Code tried your saved Claude Console API key instead.");
        let result = asked_of(StandIn::saying(&warned), &question()).result;
        assert!(matches!(result, Err(Error::Key)), "{result:?}");
    }

    #[test]
    fn stop_ends_it_and_keeps_what_came() {
        // Its child holds the output open, and that is not waited for.
        let stand_in = StandIn::playing("slow");
        let stopper = Stopper::default();
        let (told, first) = mpsc::channel();
        let (result, took) = thread::scope(|threads| {
            let learner = stopper.clone();
            let learner = threads.spawn(move || {
                first.recv().unwrap();
                learner.stop();
                Instant::now()
            });
            let on_news = |news: News<'_>| told.send(owned(news)).unwrap();
            let result = ask(&stand_in.program(), &stand_in.room(), &question(), &engine(), &stopper, on_news);
            (result, learner.join().unwrap().elapsed())
        });
        assert_eq!(result.unwrap(), Said { text: "Use ".into(), ..Said::stopped() });
        assert!(took < Duration::from_secs(2), "{took:?}");
        assert!(stand_in.left_nothing());
    }

    #[test]
    fn a_question_that_is_stopped_already_starts_nothing() {
        let stopper = Stopper::default();
        stopper.clone().stop();
        // A start would fail here, and so would a folder for it.
        let nowhere = Room::new(Path::new("/nowhere"), "study.bob.test");
        let result = ask(Path::new("/nowhere/claude"), &nowhere, &question(), &engine(), &stopper, |news| panic!("{news:?}"));
        let nothing = Said { text: String::new(), ended: Ended::Stopped, model: None, plan_confirmed: false };
        assert_eq!(result.unwrap(), nothing);
    }

    #[test]
    fn a_program_that_says_nothing_is_given_up() {
        let stand_in = StandIn::saying("#hang 30");
        let silence = Duration::from_millis(300);
        let (program, room, stopper) = (stand_in.program(), stand_in.room(), Stopper::default());
        let result = ask_within(&program, &room, &question(), &engine(), &stopper, silence, |_| {});
        assert_eq!(result.unwrap_err().to_string(), "Claude said nothing for ten minutes, so BOB stopped waiting. Ask again.");
        assert!(stand_in.left_nothing());
    }

    #[test]
    fn a_program_that_stays_after_its_answer_is_ended() {
        let stand_in = StandIn::saying(&format!("{}#hang 30", result_line("Use a cache.")));
        let began = Instant::now();
        let asked = asked_of(stand_in, &question());
        assert_eq!(asked.result.unwrap().ended, Ended::Whole);
        assert!(asked.stand_in.left_nothing() && began.elapsed() < Duration::from_secs(10), "it would have run for 30 seconds");
    }

    #[test]
    fn a_child_that_holds_the_output_open_is_not_waited_for() {
        let stand_in = StandIn::playing("whole");
        stand_in.write("claude", "#!/bin/sh\nsleep 30 &\necho Loading...\necho boom >&2\nexit 1\n");
        let began = Instant::now();
        assert_eq!(asked_of(stand_in, &question()).failure(), "Claude could not answer: boom");
        assert!(began.elapsed() < Duration::from_secs(10), "it would have waited for 30 seconds");
    }

    #[test]
    fn a_panic_of_the_caller_leaves_no_program() {
        let stand_in = StandIn::saying(&format!("{}#hang 30", result_line("Use a cache.")));
        let (program, room, stopper) = (stand_in.program(), stand_in.room(), Stopper::default());
        let asking = || ask(&program, &room, &question(), &engine(), &stopper, |_| panic!("on purpose"));
        assert!(catch_unwind(AssertUnwindSafe(asking)).is_err());
        assert!(stand_in.left_nothing());
    }

    #[test]
    fn a_long_question_does_not_block() {
        // Neither side may wait for the other: it prints more than a pipe holds before it reads the first word.
        let text = "word ".repeat(200);
        let piece = json!({ "type": "stream_event", "event": { "delta": { "type": "text_delta", "text": text } } });
        let answer = text.repeat(200);
        let stand_in = StandIn::saying(&format!("{}#read\n{}", format!("{piece}\n").repeat(200), result_line(&answer)));
        let prompt = Prompt { input: "long ".repeat(200_000), ..question() };
        let asked = asked_of(stand_in, &prompt);
        assert_eq!((asked.news.len(), asked.news.concat() == answer), (200, true));
        assert_eq!(asked.result.unwrap().text, answer);
        assert!(asked.stand_in.seen("input") == prompt.input);
    }

    #[test]
    fn what_it_says_when_it_fails_is_passed_on() {
        let nonsense = asked("nonsense");
        assert_eq!(nonsense.failure(), "Claude could not answer: it ended without saying why.");
        assert_eq!(nonsense.news, [""; 0]);
        assert!(nonsense.stand_in.left_nothing());

        let long = format!("#fail boom,\t{}", "\u{e9}".repeat(1_000));
        let failure = asked_of(StandIn::saying(&format!("Loading...\n{long}")), &question()).failure();
        assert!(failure.starts_with("Claude could not answer: boom, \u{e9}"), "{failure}");
        assert_eq!(failure.chars().count(), 300);

        assert_eq!(
            asked("limit").failure(),
            "Your plan's limit is reached. Claude says: \"You've hit your session limit · resets 3pm\". Everything else in BOB \
             keeps working. Ask again when the limit starts again."
        );
        assert_eq!(Some(asked("signed-out").failure().as_str()), SignIn::SignedOut.refusal());
    }

    #[test]
    fn a_line_without_an_end_is_not_read_for_ever() {
        const SENTENCE: &str = "Claude Code sent something BOB could not read. Ask again.";
        // 20 MB without a line break. Waiting for the end would give another sentence.
        for script in ["head -c 20000000 /dev/zero; exec sleep 30", "head -c 20000000 /dev/zero >&2; exec sleep 30"] {
            let stand_in = StandIn::playing("whole");
            stand_in.write("claude", &format!("#!/bin/sh\n{script}\n"));
            let began = Instant::now();
            assert_eq!(sign_in(&stand_in.program(), &stand_in.room(), &Stopper::default()), SignIn::Unknown, "{script}");
            assert!(began.elapsed() < Duration::from_secs(15), "the sign-in would have waited for 20 seconds: {script}");
            assert_eq!(asked_of(stand_in, &question()).failure(), SENTENCE, "{script}");
        }
        // Behind an answer it is no less a line that nobody has read, and it may have said who pays.
        let stand_in = StandIn::playing("whole");
        stand_in.write("said", &format!("{FIRST_LINE}\n{}", result_line("Use a cache.")));
        stand_in.write("claude", "#!/bin/sh\ncat \"$(dirname \"$0\")/said\"\nexec head -c 20000000 /dev/zero\n");
        assert_eq!(asked_of(stand_in, &question()).failure(), SENTENCE);
    }

    #[test]
    fn a_line_may_be_as_long_as_the_limit() {
        let lines_of = |pipe: &[u8]| {
            let mut lines = Vec::new();
            pass_on(pipe, |line| {
                lines.push(line);
                true
            });
            lines
        };
        let longest = "x".repeat(LONGEST_LINE);
        assert!(lines_of(format!("{longest}\nshort\n\nlast").as_bytes()) == [longest.as_str(), "short", "", "last"]);
        let lines = lines_of(format!("short\n{longest}xx\nlast").as_bytes());
        assert_eq!(lines.iter().map(String::len).collect::<Vec<_>>(), [5, LONGEST_LINE + 1], "nothing is read after it");
    }

    #[test]
    fn a_long_failure_is_told_at_once() {
        let began = Instant::now();
        let failure = failed(&"No. ".repeat(500_000)).to_string();
        assert!(failure.starts_with("Claude could not answer: No. No."), "{failure}");
        assert!(began.elapsed() < Duration::from_secs(1), "{:?}", began.elapsed());
    }

    #[test]
    fn long_errors_are_kept_short() {
        let stand_in = StandIn::playing("whole");
        stand_in.write("long", &format!("{}\n", "No. ".repeat(250_000)));
        let script = "#!/bin/sh\nfor i in $(seq 60); do cat \"$(dirname \"$0\")/long\"; done >&2\nexit 1\n";
        stand_in.write("claude", script);
        let mut running = Running::start(&stand_in.program(), &[], stand_in.0.path(), String::new()).unwrap();
        while !matches!(running.listen(), Heard::Over) {}
        assert_eq!(running.complaints.iter().map(String::len).collect::<Vec<_>>(), [LONGEST_COMPLAINT; 60]);

        let began = Instant::now();
        let failure = asked_of(stand_in, &question()).failure();
        assert!(failure.starts_with("Claude could not answer: No. No."), "{failure}");
        assert!(began.elapsed() < Duration::from_secs(10), "{:?}", began.elapsed());
    }

    #[test]
    fn a_reason_at_the_end_of_long_errors_is_found() {
        let signed_out = SignIn::SignedOut.refusal().unwrap();
        let warnings = "#warn No. No. No. No. No. No. No.\n".repeat(LONGEST_COMPLAINT / 10);
        let lines = format!("{warnings}#fail Not logged in \u{b7} Please run /login");
        assert_eq!(asked_of(StandIn::saying(&lines), &question()).failure(), signed_out);

        // Both ends stay, each as a line of its own, and nothing is lost of what is not too long.
        let (start, end) = ("\u{e9}".repeat(LONGEST_COMPLAINT / 2), "\u{10348}".repeat(LONGEST_COMPLAINT / 2));
        assert_eq!(both_ends(&format!("{start}{end}")), format!("{start}{end}"));
        assert_eq!(both_ends(&format!("{start}x{end}")), format!("{start}\n{end}"));
        assert_eq!(both_ends(""), "");
    }

    #[test]
    fn a_bill_is_seen_at_the_end_of_a_long_error() {
        let long = "No. ".repeat(LONGEST_COMPLAINT);
        let asked = asked_of(StandIn::saying(&format!("#warn {long}Its usage is billed to someone.\n#hang 30")), &question());
        assert!(matches!(asked.result, Err(Error::Key)), "{:?}", asked.result);
    }

    #[test]
    fn a_program_that_cannot_be_started_is_a_sentence_too() {
        let stand_in = StandIn::playing("whole");
        let nowhere = stand_in.0.path().join("nowhere");
        let failure = |room: &Room| ask(&nowhere, room, &question(), &engine(), &Stopper::default(), |_| {}).unwrap_err();
        let why = failure(&stand_in.room()).to_string();
        assert!(why.starts_with("Claude could not answer: it would not start ("), "{why}");
        // Nor without a place for its folder, and that is not the program's fault.
        assert!(matches!(failure(&Room::new(&nowhere, "study.bob.test")), Error::Io(_)));
    }

    #[test]
    fn it_is_found_in_the_usual_folders_first() {
        let home = tempfile::tempdir().unwrap();
        let folder = |name: &str| {
            fs::create_dir(home.path().join(name)).unwrap();
            home.path().join(name)
        };
        let program = |folder: &Path, mode: u32| {
            fs::write(folder.join("claude"), "").unwrap();
            fs::set_permissions(folder.join("claude"), fs::Permissions::from_mode(mode)).unwrap();
        };
        let [empty, a_folder, no_program, usual, on_the_path] = ["1", "2", "3", "4", "5"].map(folder);
        fs::create_dir(a_folder.join("claude")).unwrap();
        program(&no_program, 0o644);
        program(&usual, 0o755);
        program(&on_the_path, 0o755);

        let path = std::env::join_paths([Path::new(""), Path::new("."), &empty, &on_the_path]).unwrap();
        let folders = [empty, a_folder, no_program, usual.clone()];
        assert_eq!(find_in(&folders, Some(&path)), Some(usual.join("claude")));
        assert_eq!(find_in(&folders[..3], Some(&path)), Some(on_the_path.join("claude")));
        assert_eq!(find_in(&folders[..3], None), None);

        assert_eq!(find_claude(Some(&usual.join("claude"))), Some(usual.join("claude")));
        // The stand-in or nothing: never the real program in its place.
        assert_eq!(find_claude(Some(&folders[2].join("claude"))), None, "it may not run");
        assert_eq!(find_claude(Some(&folders[2].join("gone"))), None);
    }

    #[test]
    fn no_way_to_the_api_is_in_the_code() {
        // Each in two halves, because this file is looked through as well.
        let ways = [["api.anth", "ropic.com"], ["x-api", "-key"], ["--ba", "re"]].map(|halves| halves.concat());
        let repo = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
        for (root, known) in [("crates", "claude.rs"), ("src-tauri/src", "lib.rs"), ("src", "commands.ts")] {
            let mut folders = vec![repo.join(root)];
            let mut looked_through = Vec::new();
            while let Some(folder) = folders.pop() {
                for entry in fs::read_dir(folder).unwrap() {
                    let entry = entry.unwrap();
                    if entry.file_type().unwrap().is_dir() {
                        folders.push(entry.path());
                    } else if let Ok(content) = fs::read(entry.path()) {
                        let content = String::from_utf8_lossy(&content).to_lowercase();
                        let way = ways.iter().find(|way| content.contains(*way));
                        assert_eq!(way, None, "in {}", entry.path().display());
                        looked_through.push(entry.file_name());
                    }
                }
            }
            assert!(looked_through.iter().any(|name| name == known), "{root} was not looked through");
        }
    }
}
