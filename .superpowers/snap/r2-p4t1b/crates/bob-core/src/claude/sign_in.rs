//! How the program is signed in, and what its failures mean in words.
//!
//! BOB goes on only with a Claude plan, because anything else is billed. So everything that is not clearly a plan is not
//! one. The program also names the learner's email address and organisation: they are never read.

use std::ffi::OsStr;
use std::path::Path;
use std::time::{Duration, Instant};

use serde_json::Value;

use super::{Heard, Room, Running, Stopper};

/// How long the program has to say how it is signed in, and to end.
const TIME_TO_ANSWER: Duration = Duration::from_secs(20);
/// The most of what it prints that is read. A real answer is a few hundred bytes.
const ROOM: usize = 64 * 1024;
/// The most characters of the words quoted about a limit, and of another failure's sentence.
const QUOTE: usize = 200;
const SENTENCE: usize = 300;

const SIGNED_OUT: &str =
    "Claude Code is signed out. Open Terminal, type claude auth login, and sign in with your Claude account.";
const NOT_A_PLAN: &str = "Claude Code is not signed in with a Claude plan that is paid for already (Pro, Max or Team). BOB \
                          uses nothing else, so that nothing is billed beyond your plan. Open Settings to see what to do.";
const KEY_BESIDE: &str = "Claude Code has an API key besides your Claude plan, and could use it. BOB asks nothing until the \
                          key is gone. Open Settings to see what to do.";
const UNKNOWN: &str = "Claude Code did not say how it is signed in. Ask again in a moment, or open Settings.";
const LIMIT: &str = "Your plan's limit is reached. Everything else in BOB keeps working. Ask again when the limit starts \
                     again.";
const NO_NETWORK: &str = "Can't reach Claude. Check the internet connection.";
const RENEWING: &str = "Claude Code is renewing its sign-in. Try again in a minute.";
const NOT_IN_PLAN: &str = "Your Claude plan does not include this model. Choose another model and ask again. If you \
                           changed your plan a short time ago, sign in to Claude Code again.";
const NOTHING_TO_TELL: &str = "Claude could not answer this time. Try again in a moment.";
const BUSY: &str = "Claude is very busy right now. Try again in a moment.";
const NO_CREDITS: &str = "Claude Code asked for usage credits, and BOB never uses them. Try another model, or wait until \
                          your plan's limit starts again.";

/// How the program is signed in.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(tag = "is", rename_all = "snake_case")]
pub enum SignIn {
    /// With a Claude plan, and its name. Only now may a question be sent.
    Plan {
        plan: String,
    },
    SignedOut,
    /// With a plan, and an API key that the program could use instead.
    KeyBeside,
    /// Signed in, but what answers would be billed, or no plan is named.
    NotAPlan,
    /// It did not say.
    Unknown,
}

impl SignIn {
    /// Why nothing is sent, or nothing when a plan answers.
    #[must_use]
    pub fn refusal(&self) -> Option<&'static str> {
        match self {
            Self::Plan { .. } => None,
            Self::SignedOut => Some(SIGNED_OUT),
            Self::KeyBeside => Some(KEY_BESIDE),
            Self::NotAPlan => Some(NOT_A_PLAN),
            Self::Unknown => Some(UNKNOWN),
        }
    }
}

/// The fields of `auth status` that are asked for. All others are skipped as they are read.
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct Status {
    logged_in: Option<Value>,
    auth_method: Option<Value>,
    subscription_type: Option<Value>,
    api_key_source: Option<Value>,
    api_provider: Option<Value>,
}

/// Asks the program how it is signed in, in a new folder in `room`. Gives [`SignIn::Unknown`] when it does not say, or
/// when it is stopped.
#[must_use]
pub fn sign_in(program: &Path, room: &Room, stopper: &Stopper) -> SignIn {
    sign_in_within(program, room, stopper, TIME_TO_ANSWER)
}

fn sign_in_within(program: &Path, room: &Room, stopper: &Stopper, limit: Duration) -> SignIn {
    printed(program, room, stopper, limit).and_then(|output| status(&output)).map_or(SignIn::Unknown, meaning)
}

/// Everything `auth status` prints, when it ends in time and does not print too much.
fn printed(program: &Path, room: &Room, stopper: &Stopper, limit: Duration) -> Option<String> {
    if stopper.is_stopped() {
        return None;
    }
    // The program is dropped, and with that ended, before its folder is removed.
    let folder = room.folder().ok()?;
    let args = ["auth", "status"].map(OsStr::new);
    let mut running = Running::start(program, &args, folder.path(), String::new()).ok()?;
    let began = Instant::now();
    let mut output = String::new();
    while began.elapsed() < limit && !stopper.is_stopped() {
        match running.listen() {
            Heard::Line(line) => {
                output.push_str(&line);
                output.push('\n');
                if output.len() > ROOM {
                    return None;
                }
            }
            Heard::Nothing => {}
            Heard::Over => return Some(output).filter(|_| !stopper.is_stopped()),
        }
    }
    None
}

/// The answer in what was printed: the object that begins a line. Text may stand before and after it, but no brace:
/// it could belong to another answer, or to one that holds this one and says something else. And whatever is wrong with
/// the object, no other is looked for.
fn status(output: &str) -> Option<Status> {
    let start = if output.starts_with('{') { 0 } else { output.find("\n{")? + 1 };
    let (before, answer) = output.split_at_checked(start)?;
    if before.contains(['{', '}']) {
        return None;
    }
    let mut read = serde_json::Deserializer::from_str(answer).into_iter::<Status>();
    let status = read.next()?.ok()?;
    let after = answer.get(read.byte_offset()..)?;
    (!after.contains(['{', '}'])).then_some(status)
}

fn meaning(status: Status) -> SignIn {
    let method = status.auth_method.as_ref().and_then(Value::as_str);
    match status.logged_in.as_ref().and_then(Value::as_bool) {
        _ if method == Some("none") => SignIn::SignedOut,
        Some(false) => SignIn::SignedOut,
        None => SignIn::Unknown,
        Some(true) if method == Some("claude.ai") => with_claude_ai(&status),
        Some(true) => SignIn::NotAPlan,
    }
}

/// Signed in with claude.ai: a plan only when nothing beside it could be billed.
fn with_claude_ai(status: &Status) -> SignIn {
    let own_server = status.api_provider.as_ref().is_none_or(|provider| provider == "firstParty");
    let no_key = status.api_key_source.as_ref().is_none_or(|source| source == "none");
    match status.subscription_type.as_ref().and_then(Value::as_str).and_then(plan_name) {
        Some(plan) if own_server && no_key => SignIn::Plan { plan: plan.into() },
        Some(_) if own_server => SignIn::KeyBeside,
        _ => SignIn::NotAPlan,
    }
}

/// The plans whose use is paid for already. Every other name is none: Enterprise seats can be billed by use, and what
/// BOB does not know may be billed too. Also a name with one sign more is another name.
fn plan_name(said: &str) -> Option<&'static str> {
    match said.trim().to_ascii_lowercase().as_str() {
        "max" => Some("Max"),
        "pro" => Some("Pro"),
        "team" => Some("Team"),
        _ => None,
    }
}

/// What a failure means, from what the program said about it.
pub(crate) fn explained(message: &str) -> String {
    let said = one_line(message).to_lowercase();
    let has = |words: &[&str]| words.iter().any(|word| said.contains(word));
    // A command such as "/rate-limit-options" says nothing about what happened.
    let told = said.split(' ').filter(|word| !has_command(word)).collect::<Vec<_>>().join(" ");
    let has_code = |code: &str| said.split(|sign: char| !sign.is_ascii_alphanumeric()).any(|word| word == code);
    // `words` is followed by "limit" somewhere: "hit your weekly limit".
    let limit_after = |words: &str| said.split_once(words).is_some_and(|(_, after)| after.contains("limit"));

    // A server's rate limit is not the plan's, unless the message speaks of the learner's own.
    let rate_limit = ["rate limit", "rate_limit", "rate-limit"].iter().any(|words| told.contains(words))
        && !has(&["hit your", "usage limit", "your plan"]);

    // The server's words for being busy name the usage limit only to say that it is not that.
    if rate_limit || has(&["not your usage limit"]) {
        BUSY.into()
    } else if has(&["another claude code process is refreshing"]) {
        RENEWING.into()
    } else if has(&["is not available with the claude"]) {
        // It also says to sign in again, which alone would read as signed out.
        NOT_IN_PLAN.into()
    } else if limit_after("hit your") || has(&["usage limit reached"]) {
        // Such a message is a limit, also when it names the sign-in too.
        limit_reached(message)
    } else if has(&["not logged in", "login expired", "sign in again", "/login", "oauth token has expired"])
        || has(&["authentication_error", "api error: 401", "status 401", "status code 401", "401 unauthorized"])
        || has(&["http 401", "(401)"])
    {
        SIGNED_OUT.into()
    } else if limit_after("reached your")
        || has(&["usage limit", "limit reached", "limit for your plan", "out of usage", "out of extra usage"])
    {
        limit_reached(message)
    } else if has(&["connection error", "connection refused", "connection reset", "connection closed before"])
        || has(&["connection lost", "request timed out", "network", "enotfound", "etimedout", "econnrefused"])
        || has(&["econnreset", "getaddrinfo", "fetch failed", "unable to connect"])
    {
        NO_NETWORK.into()
    } else if has(&["overloaded", "high load"]) || has_code("529") || has_code("429") {
        BUSY.into()
    } else if has(&["credit balance is too low", "usage credits"]) {
        NO_CREDITS.into()
    } else {
        passed_on(message)
    }
}

/// The sentence for a limit, with what Claude said about it.
fn limit_reached(message: &str) -> String {
    let quoted: String = without_advice(message).chars().take(QUOTE).collect();
    if quoted.is_empty() {
        return LIMIT.into();
    }
    format!(
        "Your plan's limit is reached. Claude says: \"{}\". Everything else in BOB keeps working. Ask again when the limit \
         starts again.",
        quoted.trim_end()
    )
}

/// A failure that BOB has no sentence of its own for, in the program's words.
fn passed_on(message: &str) -> String {
    let why = if message.trim().is_empty() { "it ended without saying why.".to_owned() } else { without_advice(message) };
    if why.is_empty() {
        return NOTHING_TO_TELL.into();
    }
    format!("Claude could not answer: {why}").chars().take(SENTENCE).collect()
}

/// Where one sentence or clause ends and the next begins.
const BREAKS: [&str; 6] = [" \u{b7} ", ". ", "; ", " \u{2014} ", " - ", ", or "];

/// The message on one line, without the sentences and clauses that advise to pay, name a web address or a command. What
/// stays keeps its order, and is joined by what stood in front of it, or by the full stop of the sentence before. Empty
/// when no word is left.
fn without_advice(message: &str) -> String {
    let message = without_times(message);
    let mut kept = String::new();
    // What stood in front of the piece at hand, and behind the last one that was kept.
    let (mut front, mut behind) = ("", "");
    for line in message.lines().map(one_line) {
        let mut rest = line.as_str();
        while !rest.is_empty() {
            let next = BREAKS.iter().filter_map(|sign| rest.find(sign).map(|at| (at, *sign))).min_by_key(|(at, _)| *at);
            let (at, sign) = next.unwrap_or((rest.len(), " "));
            let (piece, after) = rest.split_at(at);
            rest = after.get(sign.len()..).unwrap_or_default();
            if !piece.is_empty() && !advises(piece) {
                if !kept.is_empty() {
                    kept.push_str(if behind == ". " { behind } else { front });
                }
                kept.push_str(piece);
                behind = sign;
            }
            front = sign;
        }
    }
    if behind == ". " {
        kept.push('.');
    }
    let has_a_word = kept.split_whitespace().any(|word| {
        let word = word.trim_matches(|sign: char| !sign.is_alphanumeric());
        !word.is_empty() && word.chars().all(char::is_alphabetic)
    });
    if has_a_word { kept } else { String::new() }
}

/// Whether these words lead to paying: by what they say, by a web address, or by a command such as "/upgrade".
fn advises(piece: &str) -> bool {
    // These count where a word begins: "spend" also in "spending", but not in "suspended". A word that only names a
    // cause, such as "subscription" or "payment", is no advice.
    const BEGINNINGS: [&str; 21] = [
        "credit",
        "fund",
        "billing",
        "api key",
        "api_key",
        "api-key",
        "apikey",
        "buy",
        "upgrade",
        "extra usage",
        "extra-usage",
        "spend",
        "purchase",
        "subscribe",
        "pricing",
        "top up",
        "top-up",
        "pay as you go",
        "pay for",
        "add a payment",
        "bigger plan",
    ];
    const CONSOLE: [&str; 2] = ["in the console", "claude console"];
    // These only as they stand: an error that was "raised" is no advice.
    const WHOLE: [&str; 3] = ["raise", "raises", "raising"];
    const ADDRESSES: [&str; 6] = ["://", "www.", ".com", ".ai", ".io", ".org"];
    let piece = piece.to_lowercase();
    let starts_a_word = |at: usize| !piece.split_at(at).0.ends_with(char::is_alphanumeric);
    let ends_a_word = |at: usize| !piece.split_at(at).1.starts_with(char::is_alphanumeric);

    BEGINNINGS.iter().chain(&CONSOLE).any(|word| piece.match_indices(word).any(|(at, _)| starts_a_word(at)))
        || WHOLE.iter().any(|word| piece.match_indices(word).any(|(at, _)| starts_a_word(at) && ends_a_word(at + word.len())))
        || ADDRESSES.iter().any(|address| piece.contains(address))
        || has_command(&piece)
}

/// Whether a command such as "/upgrade" is named: a "/word" of letters and hyphens that is no part of a path.
fn has_command(text: &str) -> bool {
    text.match_indices('/').any(|(at, slash)| {
        let (before, from) = text.split_at(at);
        let name = from.strip_prefix(slash).unwrap_or_default();
        let after = name.trim_start_matches(|sign: char| sign.is_ascii_alphabetic() || sign == '-');
        let in_a_path = before.ends_with(|sign: char| sign.is_alphanumeric() || "/.~_-".contains(sign))
            || after.starts_with(|sign: char| sign.is_ascii_digit() || "/_\\".contains(sign))
            || after.strip_prefix('.').is_some_and(|more| more.starts_with(char::is_alphanumeric));
        !in_a_path && name.starts_with(|sign: char| sign.is_ascii_alphabetic())
    })
}

/// Without "|1766600000", the time that older versions put behind a limit.
fn without_times(message: &str) -> String {
    let mut parts = message.split('|');
    let mut kept = parts.next().unwrap_or_default().to_owned();
    for part in parts {
        let after = part.trim_start_matches(|sign: char| sign.is_ascii_digit());
        if after.len() == part.len() {
            kept.push('|');
        }
        kept.push_str(after);
    }
    kept
}

fn one_line(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;
    use std::process::{Command, Stdio};
    use std::time::{Duration, Instant};
    use std::{env, fs, thread};

    use serde_json::{Value, json};

    use super::*;
    use crate::claude::STARTING;
    use crate::claude::tests::StandIn;

    const SIGNED_OUT: &str =
        "Claude Code is signed out. Open Terminal, type claude auth login, and sign in with your Claude account.";
    const NO_PLAN: &str = "Claude Code is not signed in with a Claude plan that is paid for already (Pro, Max or Team). BOB \
                           uses nothing else, so that nothing is billed beyond your plan. Open Settings to see what to do.";
    const KEY: &str = "Claude Code has an API key besides your Claude plan, and could use it. BOB asks nothing until the key \
                       is gone. Open Settings to see what to do.";
    const UNKNOWN: &str = "Claude Code did not say how it is signed in. Ask again in a moment, or open Settings.";

    /// A stand-in that prints `output` when it is asked how it is signed in.
    fn saying(output: &str) -> StandIn {
        let stand_in = StandIn::playing("whole");
        stand_in.write("auth.json", output);
        stand_in
    }

    fn asked(output: &str) -> SignIn {
        looked_at(&saying(output))
    }

    fn looked_at(stand_in: &StandIn) -> SignIn {
        sign_in(&stand_in.program(), &stand_in.room(), &Stopper::default())
    }

    fn told(status: &Value) -> SignIn {
        asked(&status.to_string())
    }

    fn plan(name: &str) -> SignIn {
        SignIn::Plan { plan: name.into() }
    }

    fn with_plan(subscription: &Value) -> SignIn {
        told(&json!({ "loggedIn": true, "authMethod": "claude.ai", "subscriptionType": subscription }))
    }

    fn seen(stand_in: &StandIn, what: &str) -> String {
        fs::read_to_string(beside(stand_in, &format!("seen-auth-{what}"))).unwrap()
    }

    fn beside(stand_in: &StandIn, file: &str) -> PathBuf {
        stand_in.program().with_file_name(file)
    }

    /// A time to wait that no other test has, also not one of a second run of the tests at the same time.
    fn own_time(seconds: u32) -> String {
        format!("{seconds}.{}", std::process::id())
    }

    /// No `sleep` of the stand-in goes on. It is known by the time it was given.
    fn no_sleep_left(seconds: &str) -> bool {
        let _alone = STARTING.lock().unwrap();
        let all = Command::new("ps").args(["-axo", "command="]).output().unwrap().stdout;
        !String::from_utf8_lossy(&all).lines().any(|command| command.trim() == format!("sleep {seconds}"))
    }

    /// Neither the program nor its private folder is there any more.
    fn left_nothing(stand_in: &StandIn) -> bool {
        let _alone = STARTING.lock().unwrap();
        let pid = seen(stand_in, "pid");
        let state = Command::new("ps").args(["-o", "stat=", "-p", pid.trim()]).output().unwrap().stdout;
        state.is_empty() && !PathBuf::from(seen(stand_in, "folder").trim_end()).exists()
    }

    #[test]
    fn a_claude_plan_is_named() {
        let stand_in = StandIn::playing("whole");
        let signed_in = looked_at(&stand_in);
        assert_eq!(signed_in, plan("Max"));
        assert_eq!(signed_in.refusal(), None);
        assert_eq!(serde_json::to_value(&signed_in).unwrap(), json!({ "is": "plan", "plan": "Max" }));
    }

    #[test]
    fn it_is_asked_like_a_question_is_started() {
        let stand_in = StandIn::playing("whole");
        assert_eq!(looked_at(&stand_in), plan("Max"));
        assert_eq!(seen(&stand_in, "args"), "auth\nstatus\n");
        assert_eq!(seen(&stand_in, "input"), "", "nothing goes in");
        assert!(left_nothing(&stand_in));
        let folder = PathBuf::from(seen(&stand_in, "folder").trim_end());
        assert!(folder.parent().unwrap().ends_with("study.bob.test.questions"), "{}", folder.display());
        assert!(!beside(&stand_in, "seen-args").exists(), "no question was asked");
    }

    #[test]
    fn no_key_and_no_setting_of_claudes_reaches_it_when_it_is_asked() {
        const NAMES: [&str; 2] = ["ANTHROPIC_BOB_TRACER", "CLAUDE_BOB_TRACER"];
        if env::var_os(NAMES[0]).is_none() {
            // `set_var` would reach every other test. So this one runs once more, in a process that has the names.
            let mut again = Command::new(env::current_exe().unwrap());
            again.args(["--exact", "claude::sign_in::tests::no_key_and_no_setting_of_claudes_reaches_it_when_it_is_asked"]);
            again.envs(NAMES.map(|name| (name, "1"))).stdout(Stdio::piped()).stderr(Stdio::piped());
            let child = {
                let _alone = STARTING.lock().unwrap();
                again.spawn().unwrap()
            };
            let ran = child.wait_with_output().unwrap();
            let said = String::from_utf8_lossy(&ran.stdout);
            assert!(ran.status.success() && said.contains("1 passed"), "{said}");
            return;
        }
        let stand_in = StandIn::playing("whole");
        assert_eq!(looked_at(&stand_in), plan("Max"));
        let seen = seen(&stand_in, "env");
        assert!(seen.lines().any(|name| name == "HOME"));
        assert!(!seen.lines().any(|name| name.starts_with("ANTHROPIC_") || name.starts_with("CLAUDE")), "{seen}");
    }

    /// The answer of a Max plan, with one more field.
    fn max_and(field: &str, value: &Value) -> SignIn {
        let mut status = json!({ "loggedIn": true, "authMethod": "claude.ai", "subscriptionType": "max" });
        status[field] = value.clone();
        told(&status)
    }

    #[test]
    fn a_key_beside_the_plan_is_refused() {
        for source in [json!("/login managed key"), json!("ANTHROPIC_API_KEY"), json!("None"), json!(""), json!(true)] {
            assert_eq!(max_and("apiKeySource", &source), SignIn::KeyBeside, "{source}");
        }
        for source in [json!(null), json!("none")] {
            assert_eq!(max_and("apiKeySource", &source), plan("Max"), "{source}");
        }
        assert_eq!(SignIn::KeyBeside.refusal(), Some(KEY));
        assert_eq!(serde_json::to_value(SignIn::KeyBeside).unwrap(), json!({ "is": "key_beside" }));
    }

    #[test]
    fn another_provider_is_no_plan() {
        for provider in [json!("bedrock"), json!("vertex"), json!("FirstParty"), json!(""), json!(1)] {
            assert_eq!(max_and("apiProvider", &provider), SignIn::NotAPlan, "{provider}");
        }
        for provider in [json!(null), json!("firstParty")] {
            assert_eq!(max_and("apiProvider", &provider), plan("Max"), "{provider}");
        }
        let both = json!({
            "loggedIn": true,
            "authMethod": "claude.ai",
            "subscriptionType": "max",
            "apiProvider": "bedrock",
            "apiKeySource": "ANTHROPIC_API_KEY",
        });
        assert_eq!(told(&both), SignIn::NotAPlan);
    }

    #[test]
    fn a_key_does_not_change_what_is_no_plan_anyway() {
        let key = |logged_in: bool, subscription: &str| {
            told(&json!({
                "loggedIn": logged_in,
                "authMethod": "claude.ai",
                "subscriptionType": subscription,
                "apiKeySource": "ANTHROPIC_API_KEY",
            }))
        };
        assert_eq!(key(true, "free"), SignIn::NotAPlan);
        assert_eq!(key(false, "max"), SignIn::SignedOut);
    }

    #[test]
    fn signed_out_is_told() {
        // The stand-in ends with code 1 here: what it says still counts.
        for status in [
            json!({ "loggedIn": false, "authMethod": "none" }),
            json!({ "loggedIn": false, "authMethod": "claude.ai", "subscriptionType": "max" }),
            json!({ "loggedIn": true, "authMethod": "none" }),
            json!({ "authMethod": "none" }),
        ] {
            assert_eq!(told(&status), SignIn::SignedOut, "{status}");
        }
        assert_eq!(SignIn::SignedOut.refusal(), Some(SIGNED_OUT));
    }

    #[test]
    fn any_other_sign_in_is_no_plan() {
        for method in ["api_key", "api_key_helper", "oauth_token", "third_party", "Claude.ai", "claude.ai ", ""] {
            let status = json!({ "loggedIn": true, "authMethod": method, "subscriptionType": "max" });
            assert_eq!(told(&status), SignIn::NotAPlan, "{method:?}");
        }
        assert_eq!(told(&json!({ "loggedIn": true, "subscriptionType": "max" })), SignIn::NotAPlan);
        assert_eq!(told(&json!({ "loggedIn": true, "authMethod": 1, "subscriptionType": "max" })), SignIn::NotAPlan);
        assert_eq!(SignIn::NotAPlan.refusal(), Some(NO_PLAN));
    }

    #[test]
    fn without_a_named_plan_there_is_none() {
        assert_eq!(told(&json!({ "loggedIn": true, "authMethod": "claude.ai" })), SignIn::NotAPlan);
        for subscription in [
            json!(null),
            json!(""),
            json!("  "),
            json!("!?"),
            json!("_-"),
            json!(true),
            json!(5),
            json!(["max"]),
            json!({ "name": "max" }),
            json!("free"),
            json!("FREE"),
            json!(" Free "),
            json!("None"),
            json!("null"),
        ] {
            assert_eq!(with_plan(&subscription), SignIn::NotAPlan, "{subscription}");
        }
    }

    #[test]
    fn only_the_plans_that_are_paid_for_already_count() {
        for (said, shown) in [("max", "Max"), ("MAX", "Max"), (" Pro ", "Pro"), ("team", "Team"), ("max\n", "Max")] {
            assert_eq!(with_plan(&json!(said)), plan(shown), "{said:?}");
        }
        // Enterprise seats can be billed by use, and `auth status` does not tell. A name with any other sign in it is
        // another name.
        for said in [
            "enterprise",
            "api",
            "expired",
            "false",
            "team_premium",
            "claude_max",
            "max 20x",
            "maxx",
            "m ax",
            "max+",
            "pro+",
            "pro?",
            "team$",
            "m.a.x",
            "max\u{e9}",
            "max\n!",
            "max-",
            "_pro",
        ] {
            assert_eq!(with_plan(&json!(said)), SignIn::NotAPlan, "{said:?}");
        }
    }

    #[test]
    fn exit_code_and_other_text_decide_nothing() {
        let good = r#"{"loggedIn": true, "authMethod": "claude.ai", "subscriptionType": "max"}"#;
        let pretty = "{\n  \"loggedIn\": true,\n  \"authMethod\": \"claude.ai\",\n  \"subscriptionType\": \"max\"\n}";
        for output in [
            good.to_owned(),
            pretty.to_owned(),
            format!("Loading...\n{good}"),
            format!("{pretty}\nBye."),
            format!("{good}\n#fail it ends with code 1"),
        ] {
            assert_eq!(asked(&output), plan("Max"), "{output}");
        }
    }

    #[test]
    fn anything_unclear_is_unknown() {
        let good = json!({ "loggedIn": true, "authMethod": "claude.ai", "subscriptionType": "max" }).to_string();
        let console = json!({ "loggedIn": true, "authMethod": "api_key" });
        for output in [
            String::new(),
            "Not logged in".to_owned(),
            "#fail boom".to_owned(),
            "[true, \"claude.ai\", \"max\"]".to_owned(),
            "{}".to_owned(),
            r#"{"authMethod": "claude.ai", "subscriptionType": "max"}"#.to_owned(),
            r#"{"loggedIn": "true", "authMethod": "claude.ai", "subscriptionType": "max"}"#.to_owned(),
            // Two answers: which one holds cannot be told.
            format!("{good}\n{console}"),
            format!("{console}\n{good}"),
            // An answer inside one that broke off, or one that says a thing twice.
            format!("{{\"before\": {good}"),
            format!("{{\"loggedIn\":true,\"authMethod\":\"api_key\",\"before\":{good},}}"),
            format!("{{\"loggedIn\":true,\"authMethod\":\"api_key\",\"before\":\n{good},}}"),
            format!("x {{\"before\":\n{good}\n}}"),
            // Only an object that begins a line is an answer, and a second object leaves it open which one is.
            format!("note: {good}"),
            format!("Loading {{settings}}...\n{good}"),
            format!("note: {console}\n{good}"),
            format!("[{console},\n{good}\n]"),
            format!("}}\n{good}"),
            format!("  {good}"),
            format!("{{settings\n{good}"),
            format!("{{\"level\": \"warn\"}}\n{good}"),
            format!("{good}\n{{\"level\": \"warn\"}}"),
            format!("{good} {console}"),
            r#"{"loggedIn": true, "authMethod": "api_key", "authMethod": "claude.ai", "subscriptionType": "max"}"#.to_owned(),
        ] {
            assert_eq!(asked(&output), SignIn::Unknown, "{output}");
        }
        assert_eq!(SignIn::Unknown.refusal(), Some(UNKNOWN));
        let stand_in = StandIn::playing("whole");
        assert_eq!(sign_in(&beside(&stand_in, "nowhere"), &stand_in.room(), &Stopper::default()), SignIn::Unknown);
    }

    #[test]
    fn more_than_it_would_ever_say_is_unknown() {
        let good = json!({ "loggedIn": true, "authMethod": "claude.ai", "subscriptionType": "max" });
        let line = "x".repeat(1_000);
        // Just under the limit, in all, and just over it.
        assert_eq!(asked(&format!("{}{good}", format!("{line}\n").repeat(64))), plan("Max"));
        assert_eq!(asked(&format!("{}{good}", format!("{line}\n").repeat(66))), SignIn::Unknown);
        assert_eq!(asked(&format!("{good}\n{}", format!("{line}\n").repeat(66))), SignIn::Unknown);
    }

    #[test]
    fn the_email_address_goes_nowhere() {
        for method in ["claude.ai", "api_key", "none"] {
            let signed_in = told(&json!({
                "loggedIn": true,
                "authMethod": method,
                "email": "someone@example.com",
                "orgName": "someone@example.com's Organization",
                "subscriptionType": "max",
            }));
            let shown = format!("{signed_in:?} {}", serde_json::to_string(&signed_in).unwrap());
            assert!(!shown.contains("example") && !shown.contains("someone"), "{shown}");
        }
    }

    #[test]
    fn a_program_that_does_not_end_is_given_up() {
        let good = json!({ "loggedIn": true, "authMethod": "claude.ai", "subscriptionType": "max" });
        let time = own_time(31);
        for output in [format!("#hang {time}"), format!("{good}\n#hang {time}")] {
            let stand_in = saying(&output);
            let began = Instant::now();
            let limit = Duration::from_millis(400);
            let signed_in = sign_in_within(&stand_in.program(), &stand_in.room(), &Stopper::default(), limit);
            assert_eq!(signed_in, SignIn::Unknown);
            assert!(began.elapsed() >= limit && began.elapsed() < Duration::from_secs(5), "{:?}", began.elapsed());
            assert!(left_nothing(&stand_in) && no_sleep_left(&time));
        }
        assert_eq!(TIME_TO_ANSWER, Duration::from_secs(20));
    }

    #[test]
    fn stop_ends_it() {
        let time = own_time(27);
        let stand_in = saying(&format!("#hang {time}"));
        let stopper = Stopper::default();
        let began = Instant::now();
        let signed_in = thread::scope(|threads| {
            threads.spawn(|| {
                while !beside(&stand_in, "seen-auth-input").exists() && began.elapsed() < Duration::from_secs(5) {
                    thread::yield_now();
                }
                stopper.stop();
            });
            sign_in(&stand_in.program(), &stand_in.room(), &stopper)
        });
        assert_eq!(signed_in, SignIn::Unknown);
        assert!(began.elapsed() < Duration::from_secs(5), "{:?}", began.elapsed());
        assert!(left_nothing(&stand_in) && no_sleep_left(&time));
    }

    #[test]
    fn stopped_already_starts_nothing() {
        let stand_in = StandIn::playing("whole");
        let stopper = Stopper::default();
        stopper.stop();
        assert_eq!(sign_in(&stand_in.program(), &stand_in.room(), &stopper), SignIn::Unknown);
        assert!(!beside(&stand_in, "seen-auth-pid").exists());
    }

    fn limit_of(quoted: &str) -> String {
        format!(
            "Your plan's limit is reached. Claude says: \"{quoted}\". Everything else in BOB keeps working. Ask again when the \
             limit starts again."
        )
    }

    const LIMIT: &str = "Your plan's limit is reached. Everything else in BOB keeps working. Ask again when the limit starts \
                         again.";
    const NO_NETWORK: &str = "Can't reach Claude. Check the internet connection.";
    const BUSY: &str = "Claude is very busy right now. Try again in a moment.";
    const RENEWING: &str = "Claude Code is renewing its sign-in. Try again in a minute.";
    const NOTHING: &str = "Claude could not answer this time. Try again in a moment.";
    const NO_CREDITS: &str = "Claude Code asked for usage credits, and BOB never uses them. Try another model, or wait until \
                              your plan's limit starts again.";

    const NOT_IN_PLAN: &str = "Your Claude plan does not include this model. Choose another model and ask again. If you \
                               changed your plan a short time ago, sign in to Claude Code again.";

    /// What a row of the table says the learner reads.
    enum Told {
        As(&'static str),
        /// The limit's sentence, with these words of Claude.
        Limit(&'static str),
        /// The message itself, quoted as a limit.
        LimitAsSaid,
        /// "Claude could not answer: " and these words.
        Passed(&'static str),
        PassedAsSaid,
    }

    #[test]
    fn every_failure_has_its_sentence() {
        use Told::{As, Limit, LimitAsSaid, Passed, PassedAsSaid};
        for (said, told) in [
            // The sign-in.
            ("Not logged in · Please run /login", As(SIGNED_OUT)),
            ("Login expired · Please run /login", As(SIGNED_OUT)),
            ("Please SIGN IN AGAIN.", As(SIGNED_OUT)),
            ("OAuth token revoked · Please run /login", As(SIGNED_OUT)),
            ("OAuth token has expired", As(SIGNED_OUT)),
            ("{\"type\":\"authentication_error\"}", As(SIGNED_OUT)),
            ("API Error: 401 {\"type\":\"error\"}", As(SIGNED_OUT)),
            ("Request failed with status 401", As(SIGNED_OUT)),
            ("401 Unauthorized", As(SIGNED_OUT)),
            ("HTTP 401", As(SIGNED_OUT)),
            ("The server refused the request (401)", As(SIGNED_OUT)),
            ("Not logged in: network error, usage limit", As(SIGNED_OUT)),
            ("Tool output had 401 lines", PassedAsSaid),
            (
                "Could not refresh your login because another Claude Code process is refreshing it. Please run /login",
                As(RENEWING),
            ),
            // A model that the plan has not.
            (
                "Claude Opus is not available with the Claude Pro plan. If you have updated your subscription plan \
                 recently, run /logout and /login for the plan to take effect.",
                As(NOT_IN_PLAN),
            ),
            (
                "Claude Opus is not available with the Claude Pro plan. If you have updated your subscription plan \
                 recently, sign out and sign in again for the plan to take effect.",
                As(NOT_IN_PLAN),
            ),
            ("This organization requires you to run /login", As(SIGNED_OUT)),
            // Limits.
            ("You've hit your session limit · resets 3pm", LimitAsSaid),
            ("You've hit your weekly limit · resets Mon 9am", LimitAsSaid),
            ("You've hit your weekly limit", LimitAsSaid),
            ("YOU'VE HIT YOUR Opus LIMIT", LimitAsSaid),
            ("You've hit your Opus 4.5 limit · resets 3pm", LimitAsSaid),
            ("5-hour limit reached · resets 3pm", LimitAsSaid),
            ("You've reached your weekly limit", LimitAsSaid),
            ("You're out of usage · try again at 5pm", LimitAsSaid),
            ("Usage limit reached: connection error", LimitAsSaid),
            ("Usage limit reached: authentication_error", LimitAsSaid),
            ("Usage limit reached · resets 3pm (America/Sao_Paulo)", LimitAsSaid),
            ("You've hit your limit · it is a busy week · resets 3pm", LimitAsSaid),
            ("This request would exceed the rate limit for your plan", LimitAsSaid),
            ("Your plan's rate limit reached", LimitAsSaid),
            ("Claude AI usage limit reached|1766600000", Limit("Claude AI usage limit reached")),
            ("Claude AI usage limit reached|1766600000 · Upgrade now", Limit("Claude AI usage limit reached")),
            ("Usage limit reached.\n\nIt   resets\tat 3pm.", Limit("Usage limit reached. It resets at 3pm.")),
            ("5-hour limit reached · resets 3am · /rate-limit-options", Limit("5-hour limit reached · resets 3am")),
            // No advice to pay is quoted, and the rest stays.
            (
                "You've hit your session limit · resets 3pm. /upgrade, or /login to switch to API usage billing",
                Limit("You've hit your session limit · resets 3pm."),
            ),
            ("You've hit your limit · Please run /login", Limit("You've hit your limit")),
            (
                "You've hit your session limit · resets 3pm · out of usage credits",
                Limit("You've hit your session limit · resets 3pm"),
            ),
            (
                "You've hit your monthly spend limit · raise it at https://claude.ai/settings/usage?from=cli · your weekly \
                 limit resets Mon 9am",
                Limit("your weekly limit resets Mon 9am"),
            ),
            ("You've hit your limit · visit https://claude.ai/admin-settings/usage to raise it", Limit("You've hit your limit")),
            ("You've hit your limit · /extra-usage to finish · resets 5pm", Limit("You've hit your limit · resets 5pm")),
            ("You've hit your limit · buy more or add funds", Limit("You've hit your limit")),
            ("You've hit your limit · resets 3pm, see claude.ai/more", Limit("You've hit your limit")),
            ("You've hit your limit · resets sooner with `/model`", Limit("You've hit your limit")),
            ("You've hit your Opus limit · /upgrade to increase your usage limit.", Limit("You've hit your Opus limit")),
            ("Usage limit reached\nTurn on Extra Usage to go on", Limit("Usage limit reached")),
            ("You're out of extra usage · resets 3pm", Limit("resets 3pm")),
            ("You're out of usage credits · your limit will reset at 3pm", Limit("your limit will reset at 3pm")),
            ("5-hour limit reached · try again at 5pm · buy more", Limit("5-hour limit reached · try again at 5pm")),
            ("You've hit your limit, resets 3pm. Upgrade to Max to go on.", Limit("You've hit your limit, resets 3pm.")),
            ("Usage limit reached. Add credits to go on.", Limit("Usage limit reached.")),
            ("You've hit your limit. Or use an API key.", Limit("You've hit your limit.")),
            ("You've hit your limit. It resets at 3pm. See pricing.", Limit("You've hit your limit. It resets at 3pm.")),
            ("You've hit your limit; resets 3pm; upgrade to go on", Limit("You've hit your limit; resets 3pm")),
            ("You've hit your limit — resets 3pm - buy more", Limit("You've hit your limit — resets 3pm")),
            ("You've hit your limit, or pay for more · resets 3pm", Limit("You've hit your limit · resets 3pm")),
            ("You're out of extra usage", As(LIMIT)),
            ("You're out of usage credits", As(LIMIT)),
            ("You've hit your monthly spend limit", As(LIMIT)),
            ("You've hit your limit, add credits", As(LIMIT)),
            ("Upgrade your plan: usage limit reached", As(LIMIT)),
            ("Your API key has hit your limit", As(LIMIT)),
            ("usage limit, see www.example.com", As(LIMIT)),
            ("usage limit, check your billing", As(LIMIT)),
            (". usage limit, buy credits", As(LIMIT)),
            // The network.
            ("Connection error.", As(NO_NETWORK)),
            ("API Error: Connection refused", As(NO_NETWORK)),
            ("connection reset by peer", As(NO_NETWORK)),
            ("Connection closed before the answer was complete", As(NO_NETWORK)),
            ("Connection lost", As(NO_NETWORK)),
            ("Request timed out", As(NO_NETWORK)),
            ("Network is unreachable", As(NO_NETWORK)),
            ("getaddrinfo ENOTFOUND host", As(NO_NETWORK)),
            ("connect ETIMEDOUT", As(NO_NETWORK)),
            ("connect ECONNREFUSED 127.0.0.1:443", As(NO_NETWORK)),
            ("read ECONNRESET", As(NO_NETWORK)),
            ("getaddrinfo EAI_AGAIN", As(NO_NETWORK)),
            ("TypeError: fetch failed", As(NO_NETWORK)),
            ("Unable to connect to Claude", As(NO_NETWORK)),
            // A busy server.
            ("API Error: 529 {\"type\":\"error\"}", As(BUSY)),
            ("Overloaded", As(BUSY)),
            ("{\"type\":\"rate_limit_error\"}", As(BUSY)),
            ("Server is temporarily limiting requests (error: rate_limit)", As(BUSY)),
            (
                "API Error: Server is temporarily limiting requests (not your usage limit) · this may be a temporary \
                 capacity issue",
                As(BUSY),
            ),
            ("API Error: 429 Too Many Requests", As(BUSY)),
            ("We are under high load", As(BUSY)),
            ("Rate limit reached", As(BUSY)),
            ("Rate-limit reached", As(BUSY)),
            ("API Error: Rate limit reached", As(BUSY)),
            ("rate_limit_error: This request would exceed your organization's rate limit", As(BUSY)),
            // Credits.
            ("Your credit balance is too low to access this.", As(NO_CREDITS)),
            ("Fable 5 requires usage credits.", As(NO_CREDITS)),
            // All the rest is passed on, a path of a file and a word that only names a cause included.
            ("boom", PassedAsSaid),
            ("The connection between your two services is unclear", PassedAsSaid),
            ("Request 15290 failed", PassedAsSaid),
            ("Prompt is too long", PassedAsSaid),
            ("spawn /usr/local/bin/node ENOENT", PassedAsSaid),
            ("EACCES: permission denied, open '/Users/someone/.claude.json'", PassedAsSaid),
            ("cannot read ~/notes/a.txt and/or 24/7", PassedAsSaid),
            ("Your subscription has expired", PassedAsSaid),
            ("Your organization has disabled Claude subscription access for Claude Code", PassedAsSaid),
            ("The account has a payment problem", PassedAsSaid),
            ("Console logging failed", PassedAsSaid),
            ("Your organization has been suspended", PassedAsSaid),
            ("An error was raised", PassedAsSaid),
            ("The payload is too large", PassedAsSaid),
            ("Repayments and prepaid", PassedAsSaid),
            ("one\n\ttwo  ", Passed("one two")),
            ("model not found. Run /model to pick one.", Passed("model not found.")),
            (
                "API Error: 400 · add an API key · try again\nor buy more at https://claude.ai",
                Passed("API Error: 400 · try again"),
            ),
            ("", Passed("it ended without saying why.")),
            (" \n ", Passed("it ended without saying why.")),
            // Nothing with a word is left.
            ("400 · buy credits", As(NOTHING)),
            ("Add funds to your account", As(NOTHING)),
            ("Run /upgrade to go on", As(NOTHING)),
            ("Then run /upgrade.", As(NOTHING)),
            ("See https://claude.ai/settings/usage", As(NOTHING)),
        ] {
            let expected = match told {
                As(sentence) => sentence.to_owned(),
                Limit(quoted) => limit_of(quoted),
                LimitAsSaid => limit_of(said),
                Passed(words) => format!("Claude could not answer: {words}"),
                PassedAsSaid => format!("Claude could not answer: {said}"),
            };
            assert_eq!(explained(said), expected, "{said:?}");
        }
    }

    #[test]
    fn every_word_about_paying_is_dropped() {
        for said in [
            "Buy credits",
            "Add funds",
            "Check billing",
            "Set an API key",
            "Set ANTHROPIC_API_KEY",
            "Set an api-key",
            "Set an apikey",
            "Raise it",
            "It raises the bar",
            "You can upgrade",
            "Turn on extra usage",
            "Run extra-usage",
            "Spending is capped",
            "Purchase more",
            "Subscribe",
            "Pay as you go",
            "Pay for more",
            "Add a payment method",
            "See pricing",
            "Top up first",
            "A top-up helps",
            "Look in the Console",
            "Open the Claude Console",
            "Take a bigger plan",
        ] {
            assert_eq!(explained(said), NOTHING, "{said:?}");
        }
    }

    #[test]
    fn a_long_sentence_is_cut() {
        let long = "\u{e9}".repeat(1_000);
        assert_eq!(explained(&format!("Usage limit {long}")), limit_of(&format!("Usage limit {}", "\u{e9}".repeat(188))));
        assert_eq!(explained(&format!("word {long}")).chars().count(), 300);
    }
}
