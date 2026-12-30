//! What the lines mean that the program prints, one JSON object on each, and the answer as it grows out of them.
//! The fields are those of version 2.1.332. A line that is no JSON, or of a kind that BOB does not know, is passed over.

use serde::Serialize;
use serde_json::Value;

/// What a line changes for whoever waits for the answer.
#[derive(Debug, PartialEq, Eq)]
pub(super) enum Event {
    /// The answer goes on with these words.
    Text(String),
    /// The answer starts over: what came so far is void.
    Again,
    /// What came so far is void, and this is the answer up to here.
    Instead(String),
}

/// Who pays for an answer when it is not the plan.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Payer {
    /// Usage credits.
    Credits,
    /// An API key, or another account that is billed.
    Key,
    /// The program did not say it in a way that BOB knows, so it could be anybody.
    Unseen,
}

/// The places of a key that the program can name in its first line: the variable, a command in its settings that gives a
/// key, and the one that a sign-in to the Console has saved. It knows older names as well, and never sends them.
const KEYS: [&str; 3] = ["ANTHROPIC_API_KEY", "apiKeyHelper", "/login managed key"];

/// What the program has said until now of who pays. An answer counts only after it has said that no key is in use.
#[derive(Debug, Default)]
pub(super) struct Paying {
    has_no_key: bool,
    has_no_credits: bool,
}

/// How the program says that the answer ended.
#[derive(Debug, PartialEq, Eq)]
pub(super) enum End {
    Whole,
    /// At the length limit of an answer.
    Cut,
    Declined,
    /// There is no answer. The words are those of the program, or none when it gave none.
    Failed(String),
}

/// The answer as far as it has come.
#[derive(Debug, Default)]
pub(super) struct Reading {
    pub(super) text: String,
    /// The full name of the model that answered.
    pub(super) model: Option<String>,
    /// Nothing until the program has given its result.
    pub(super) end: Option<End>,
    /// The part of `text` that stays when a message is fetched again: the messages before it, which are complete.
    finished: String,
    /// Where the last block of text begins in `text`. The result holds only this block.
    last_block: usize,
    /// Why Claude stopped writing, in the words of the program.
    stop: Option<String>,
}

impl Reading {
    pub(super) fn line(&mut self, line: &str) -> Option<Event> {
        let said = parsed(line)?;
        match said.get("type")?.as_str()? {
            "stream_event" => self.grow(said.get("event")?),
            "result" => self.finish(&said),
            _ => None,
        }
    }

    fn grow(&mut self, event: &Value) -> Option<Event> {
        if event["type"] == "message_start" {
            // At the length limit the program lets Claude go on in another message.
            if self.stop.take().as_deref() == Some("max_tokens") {
                self.finished.clone_from(&self.text);
            }
            self.last_block = self.finished.len();
            // Otherwise a second start says that the connection broke off, and that this message is fetched again.
            if self.text == self.finished {
                return None;
            }
            self.text.clone_from(&self.finished);
            return Some(if self.text.is_empty() { Event::Again } else { Event::Instead(self.text.clone()) });
        }
        let block = &event["content_block"];
        if event["type"] == "content_block_start" && block["type"] == "text" {
            self.last_block = self.text.len();
        }
        let delta = &event["delta"];
        if let Some(reason) = delta["stop_reason"].as_str() {
            self.stop = Some(reason.to_owned());
        }
        if delta["type"] != "text_delta" {
            return None;
        }
        let piece = delta["text"].as_str().filter(|piece| !piece.is_empty())?;
        self.text.push_str(piece);
        Some(Event::Text(piece.to_owned()))
    }

    fn finish(&mut self, result: &Value) -> Option<Event> {
        self.model = most_used(&result["modelUsage"]);
        let stop = self.stop.take().or_else(|| result["stop_reason"].as_str().map(str::to_owned));
        if stop.as_deref() == Some("refusal") {
            self.end = Some(End::Declined);
            return None;
        }
        let answer = answer_in(result);
        let mut event = None;
        // The result is right when the pieces broke off, or when none came. It says nothing new when the text ends with
        // it already: it can be empty, and the program puts only the last block of the last message's text into it.
        let so_far = self.text.trim_end();
        if let Some(answer) = answer.filter(|answer| !so_far.ends_with(answer.trim_end())) {
            let had_text = !self.text.is_empty();
            // What stands before the last block is complete. It stays, unless the result holds it as well.
            let before = self.text.get(..self.last_block).filter(|before| !answer.starts_with(before)).unwrap_or_default();
            self.text = format!("{before}{answer}");
            event = Some(if had_text { Event::Instead(self.text.clone()) } else { Event::Text(self.text.clone()) });
        }
        let has_text = !self.text.trim().is_empty();
        self.end = Some(match stop.as_deref() {
            // The program can call this an error, but what came is worth reading.
            Some("max_tokens") if answer.is_some() || has_text => End::Cut,
            _ if answer.is_some() && has_text => End::Whole,
            _ => End::Failed(complaint(result)),
        });
        event
    }
}

impl Paying {
    /// Why BOB may not go on after this line, or nothing. That counts wherever the line stands in the output.
    pub(super) fn line(&mut self, line: &str) -> Option<Payer> {
        let said = parsed(line)?;
        match said.get("type")?.as_str()? {
            "rate_limit_event" => {
                let mut are_credits_used = false;
                each_field(&said, &mut |name, value| match name {
                    "isUsingOverage" if value == false => self.has_no_credits = true,
                    // Whatever is no plain "no" may be a "yes" in other words.
                    "isUsingOverage" | "overageInUse" => are_credits_used |= !value.is_null() && value != false,
                    _ => {}
                });
                are_credits_used.then_some(Payer::Credits)
            }
            "system" if names_a_bill(&said.to_string()) => Some(Payer::Key),
            // The first line names the place where a key was found. For a plan's sign-in it is "none". Whatever else may
            // stand there ends the answer too, but nobody is told of a key that may not be one.
            "system" if said.get("subtype")? == "init" => match said.get("apiKeySource").and_then(Value::as_str) {
                Some("none") => {
                    self.has_no_key = true;
                    None
                }
                Some(source) if KEYS.contains(&source) => Some(Payer::Key),
                _ => Some(Payer::Unseen),
            },
            kind => (!self.has_no_key && is_of_an_answer(kind, &said)).then_some(Payer::Unseen),
        }
    }

    /// Whether the program has said in so many words that the plan pays: no key is in use, and no usage credits are.
    pub(super) fn is_confirmed(&self) -> bool {
        self.has_no_key && self.has_no_credits
    }
}

/// Whether a line of this kind holds something of an answer, for which somebody pays. The start of a message is nothing
/// yet, and neither is a failure.
fn is_of_an_answer(kind: &str, said: &Value) -> bool {
    match kind {
        "stream_event" => said.pointer("/event/type").is_none_or(|kind| kind != "message_start"),
        // The program tells a failure in such a line too, and only then it has an `error`.
        "assistant" => said["error"].is_null(),
        "result" => answer_in(said).is_some(),
        _ => false,
    }
}

/// The answer that a result holds. `is_error` decides, not `subtype`: a failed request can be called a success there.
fn answer_in(result: &Value) -> Option<&str> {
    result["result"].as_str().filter(|_| result["is_error"] != true)
}

/// Shows each field in a value to `look`, however deep it stands: an update of the program may move it.
fn each_field(value: &Value, look: &mut dyn FnMut(&str, &Value)) {
    match value {
        Value::Object(fields) => {
            for (name, value) in fields {
                look(name, value);
                each_field(value, look);
            }
        }
        Value::Array(values) => values.iter().for_each(|value| each_field(value, look)),
        _ => {}
    }
}

/// Whether the program says that it went over to a sign-in or a key that is billed. It does so in words only, when the
/// plan's sign-in ends during a question. "Use an Anthropic API key instead" is only advice, in a failure.
pub(super) fn names_a_bill(words: &str) -> bool {
    let words = words.to_lowercase();
    words.contains("is billed to") || words.contains("console api key instead")
}

fn parsed(line: &str) -> Option<Value> {
    serde_json::from_str(line).ok().or_else(|| serde_json::from_str(&without_halves(line)?).ok())
}

/// The line with U+FFFD for each half of a surrogate pair. Such a half is no character, but the program can write one
/// where it cut a text in two, and the whole line would be refused for it.
fn without_halves(line: &str) -> Option<String> {
    let half = |text: &str| u16::from_str_radix(text.strip_prefix("\\u")?.get(..4)?, 16).ok().filter(|code| code >> 11 == 0x1B);
    let mut whole = String::with_capacity(line.len());
    let mut rest = line;
    while let Some(at) = rest.find('\\') {
        let (before, escape) = rest.split_at_checked(at)?;
        let (kept, length) = match (half(escape), escape.get(6..).and_then(half)) {
            (Some(..0xDC00), Some(0xDC00..)) => (escape.get(..12)?, 12),
            (Some(_), _) => ("\\ufffd", 6),
            (None, _) => (escape.get(..2)?, 2),
        };
        whole.extend([before, kept]);
        rest = escape.get(length..)?;
    }
    Some(whole + rest)
}

/// Small jobs beside the answer can go to a smaller model, so it is the one that wrote the most.
fn most_used(usage: &Value) -> Option<String> {
    let (name, _) = usage.as_object()?.iter().max_by_key(|(_, used)| used["outputTokens"].as_u64())?;
    Some(name.clone())
}

fn complaint(result: &Value) -> String {
    let said = result["result"].as_str().unwrap_or_default().trim();
    if !said.is_empty() {
        return said.to_owned();
    }
    let errors = result["errors"].as_array().map(Vec::as_slice).unwrap_or_default();
    errors.iter().filter_map(Value::as_str).collect::<Vec<_>>().join("; ")
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn start() -> String {
        json!({ "type": "stream_event", "event": { "type": "message_start" } }).to_string()
    }

    fn piece(text: &str) -> String {
        let delta = json!({ "type": "text_delta", "text": text });
        json!({ "type": "stream_event", "event": { "type": "content_block_delta", "index": 0, "delta": delta } }).to_string()
    }

    fn stops_for(reason: &str) -> String {
        json!({ "type": "stream_event", "event": { "type": "message_delta", "delta": { "stop_reason": reason } } }).to_string()
    }

    fn result(text: &str) -> String {
        json!({ "type": "result", "subtype": "success", "is_error": false, "result": text }).to_string()
    }

    fn failure(text: &str) -> String {
        json!({ "type": "result", "subtype": "success", "is_error": true, "result": text }).to_string()
    }

    /// Reads all the lines and gives what they said.
    fn read(lines: &[String]) -> (Reading, Vec<Event>) {
        let mut reading = Reading::default();
        let events = lines.iter().filter_map(|line| reading.line(line)).collect();
        (reading, events)
    }

    fn text(words: &str) -> Event {
        Event::Text(words.into())
    }

    #[test]
    fn a_line_that_says_nothing_of_the_answer_is_passed_over() {
        let thinking = r#"{"type":"stream_event","event":{"delta":{"type":"thinking_delta","thinking":"Hm."}}}"#;
        let odd = r#"{"type":"stream_event","event":{"delta":{"type":"text_delta","text":7}}}"#;
        for line in
            ["", "  ", "Loading...", "{\"type\":", "null", "[]", "7", r#"{"type":"new_thing"}"#, thinking, odd, &piece("")]
        {
            let (reading, events) = read(&[line.to_owned()]);
            assert_eq!((events, reading.text.as_str(), reading.end), (vec![], "", None), "{line}");
        }
    }

    #[test]
    fn the_answer_grows_and_ends_with_the_result() {
        let (reading, events) = read(&[start(), piece("Use "), piece("a cache.")]);
        assert_eq!((events, reading.end), (vec![text("Use "), text("a cache.")], None));

        let (reading, events) = read(&[start(), piece("Use a cache.\n"), result("Use a cache.")]);
        assert_eq!(events, [text("Use a cache.\n")], "space at an end is no difference");
        assert_eq!((reading.text.as_str(), reading.end), ("Use a cache.\n", Some(End::Whole)));
    }

    #[test]
    fn an_answer_that_starts_over_loses_what_it_had() {
        let (reading, events) = read(&[start(), piece("Use a"), stops_for("refusal"), start(), piece("Add"), result("Add")]);
        assert_eq!(events, [text("Use a"), Event::Again, text("Add")]);
        assert_eq!((reading.text.as_str(), reading.end), ("Add", Some(End::Whole)));

        let (_, events) = read(&[start(), start(), piece("Add")]);
        assert_eq!(events, [text("Add")], "nothing was there to lose");
    }

    #[test]
    fn an_answer_goes_on_after_the_length_limit() {
        let first = [start(), piece("Use a "), stops_for("max_tokens")];
        let read_on = |more: &[String]| read(&[&first, more].concat());

        let (reading, events) = read_on(&[start(), piece("cache."), stops_for("end_turn"), result("cache.")]);
        assert_eq!(events, [text("Use a "), text("cache.")]);
        assert_eq!((reading.text.as_str(), reading.end), ("Use a cache.", Some(End::Whole)));

        // Only the message that broke off is fetched again, and what was finished stays.
        let (reading, events) = read_on(&[start(), piece("ca"), start(), piece("cache."), result("cache.")]);
        assert_eq!(events, [text("Use a "), text("ca"), Event::Instead("Use a ".into()), text("cache.")]);
        assert_eq!((reading.text.as_str(), reading.end), ("Use a cache.", Some(End::Whole)));
        assert_eq!(read_on(&[start(), start(), piece("cache.")]).1, [text("Use a "), text("cache.")], "nothing had come of it");

        // It may reach the limit more than once.
        let more = [start(), piece("cache, "), stops_for("max_tokens"), start(), piece("th"), start(), piece("then")];
        let (reading, events) = read_on(&[&more[..], &[stops_for("max_tokens"), result("then")]].concat());
        assert_eq!(events[3..], [Event::Instead("Use a cache, ".into()), text("then")]);
        assert_eq!((reading.text.as_str(), reading.end), ("Use a cache, then", Some(End::Cut)));

        // Nothing but thoughts before the limit.
        let (reading, _) = read(&[start(), stops_for("max_tokens"), start(), piece("Yes."), result("Yes.")]);
        assert_eq!((reading.text.as_str(), reading.end), ("Yes.", Some(End::Whole)));
    }

    #[test]
    fn a_last_part_that_broke_off_is_put_right_by_the_result() {
        let first = [start(), piece("Use a "), stops_for("max_tokens"), start(), piece("ca")];
        for last in ["cache.", "Use a cache."] {
            let (reading, events) = read(&[&first[..], &[result(last)]].concat());
            assert_eq!(events[2..], [Event::Instead("Use a cache.".into())], "{last}");
            assert_eq!((reading.text.as_str(), reading.end), ("Use a cache.", Some(End::Whole)), "{last}");
        }
        let (reading, events) = read(&[&first[..], &[result("Use a ca")]].concat());
        assert_eq!((events.len(), reading.text.as_str()), (2, "Use a ca"), "all of it, and no difference");
    }

    #[test]
    fn half_a_pair_does_not_lose_a_line() {
        let line = |text: &str| format!(r#"{{"type":"result","is_error":false,"result":"{text}"}}"#);
        for (written, meant) in [
            (r"Use \ud83d a \ud83d\ude00 cache.", "Use \u{fffd} a \u{1f600} cache."),
            (r"\ude00\ud83d\ud83d\ude00\ud83dx", "\u{fffd}\u{fffd}\u{1f600}\u{fffd}x"),
            (r"\uD83D\n\\ud83d \u00e9", "\u{fffd}\n\\ud83d \u{e9}"),
            (r"\ud83d", "\u{fffd}"),
        ] {
            let (reading, events) = read(&[line(written)]);
            assert_eq!((events, reading.end), (vec![text(meant)], Some(End::Whole)), "{written}");
        }
        let credits = r#"{"type":"rate_limit_event","note":"\ud83d","rate_limit_info":{"isUsingOverage":true}}"#;
        assert_eq!(payer(credits), Some(Payer::Credits));
        let words = r#"{"type":"assistant","message":{"content":[{"type":"text","text":"\ud83d"}]}}"#;
        assert_eq!(Paying::default().line(words), Some(Payer::Unseen));
        for broken in [r#"{"type":"\ud83"#, r#"{"type":"\"#, "{\"a\":\"\\\u{e9}\"}", r"\ud83d"] {
            assert_eq!(read(&[broken.into()]).1, [], "{broken}");
        }
    }

    #[test]
    fn the_result_is_right_when_the_pieces_are_not() {
        let (reading, events) = read(&[start(), piece("Use a ca"), result("Use a cache.")]);
        assert_eq!(events, [text("Use a ca"), Event::Instead("Use a cache.".into())]);
        assert_eq!((reading.text.as_str(), reading.end), ("Use a cache.", Some(End::Whole)));

        let (reading, events) = read(&[result("Use a cache.")]);
        assert_eq!((events, reading.text.as_str()), (vec![text("Use a cache.")], "Use a cache."));

        let (reading, events) = read(&[start(), piece("Use a cache."), result("")]);
        assert_eq!((events, reading.text.as_str()), (vec![text("Use a cache.")], "Use a cache."), "an empty one says nothing");
    }

    #[test]
    fn a_result_that_holds_only_the_end_does_not_shorten_the_answer() {
        // The program puts only the last block of text into its result.
        let blocks = [start(), piece("First. "), piece("Second."), stops_for("end_turn")];
        for last in ["Second.", "Second.\n", "First. Second.", " \n"] {
            let (reading, events) = read(&[&blocks[..], &[result(last)]].concat());
            assert_eq!(events, [text("First. "), text("Second.")], "{last:?}");
            assert_eq!((reading.text.as_str(), reading.end), ("First. Second.", Some(End::Whole)), "{last:?}");
        }
        let (reading, events) = read(&[&blocks[..], &[result("Third.")]].concat());
        assert_eq!((&events[2..], reading.text.as_str()), (&[Event::Instead("Third.".into())][..], "Third."), "it differs");

        let limit = [start(), piece("One "), stops_for("max_tokens"), start(), piece("two "), piece("three.")];
        let (reading, events) = read(&[&limit[..], &[stops_for("end_turn"), result("three.")]].concat());
        assert_eq!(events, [text("One "), text("two "), text("three.")]);
        assert_eq!((reading.text.as_str(), reading.end), ("One two three.", Some(End::Whole)));
    }

    #[test]
    fn a_last_block_that_broke_off_does_not_take_the_blocks_before_it_away() {
        let block = |kind: &str| {
            let block = json!({ "type": kind });
            json!({ "type": "stream_event", "event": { "type": "content_block_start", "content_block": block } }).to_string()
        };
        let first = [start(), block("thinking"), block("text"), piece("First. "), block("text")];
        // It broke off within its words, before its first one, or came with other words than the result has.
        for came in ["Sec", "", "Zweitens."] {
            for last in ["Second.", "First. Second."] {
                let (reading, events) = read(&[&first[..], &[piece(came), result(last)]].concat());
                assert_eq!(events.last(), Some(&Event::Instead("First. Second.".into())), "{came:?} {last}");
                assert_eq!((reading.text.as_str(), reading.end), ("First. Second.", Some(End::Whole)), "{came:?} {last}");
            }
        }
        // A thought behind the last block of text changes nothing.
        let (reading, _) = read(&[&first[..], &[piece("Second."), block("thinking"), result("Second.")]].concat());
        assert_eq!(reading.text, "First. Second.");
        // The blocks of a message that is fetched again are gone with it.
        let again = [start(), block("text"), piece("Ad"), result("Add one.")];
        assert_eq!(read(&[&first[..], &again].concat()).0.text, "Add one.");
        // And those of a message that was complete at the length limit stay.
        let more = [piece("Second, "), stops_for("max_tokens"), start(), block("text"), piece("th"), result("third.")];
        assert_eq!(read(&[&first[..], &more].concat()).0.text, "First. Second, third.");
    }

    #[test]
    fn a_result_without_an_answer_is_a_failure() {
        let failed = |why: &str| Some(End::Failed(why.into()));
        let (reading, events) = read(&[start(), piece("Use a"), failure("You've hit your limit")]);
        assert_eq!((events, reading.end), (vec![text("Use a")], failed("You've hit your limit")));

        let errors =
            json!({ "type": "result", "subtype": "error_during_execution", "is_error": false, "errors": ["no", "none"] });
        assert_eq!(read(&[errors.to_string()]).0.end, failed("no; none"));
        assert_eq!(read(&[r#"{"type":"result"}"#.into()]).0.end, failed(""));
        assert_eq!(read(&[start(), result(" ")]).0.end, failed(""), "nothing at all was said");
    }

    #[test]
    fn why_it_stopped_counts_before_an_error() {
        let (reading, events) = read(&[start(), piece("Use a ca"), stops_for("max_tokens"), failure("Too long.")]);
        assert_eq!((events, reading.text.as_str(), reading.end), (vec![text("Use a ca")], "Use a ca", Some(End::Cut)));
        assert_eq!(read(&[start(), stops_for("max_tokens"), failure("Too long.")]).0.end, Some(End::Failed("Too long.".into())));
        assert_eq!(read(&[start(), stops_for("refusal"), failure("No.")]).0.end, Some(End::Declined));

        let said_last = r#"{"type":"result","is_error":false,"result":"Use a ca","stop_reason":"max_tokens"}"#;
        assert_eq!(read(&[said_last.into()]).0.end, Some(End::Cut), "without pieces only the result says it");
    }

    fn init(source: Value) -> String {
        json!({ "type": "system", "subtype": "init", "apiKeySource": source }).to_string()
    }

    /// Who pays by this line, after a first line that named no key.
    fn payer(line: &str) -> Option<Payer> {
        let mut paying = Paying::default();
        assert_eq!(paying.line(&init("none".into())), None);
        paying.line(line)
    }

    #[test]
    fn a_key_is_named_only_when_the_program_names_one() {
        let named = ["ANTHROPIC_API_KEY", "apiKeyHelper", "/login managed key"].map(|source| (source, Payer::Key));
        // The program lists some of these too, and says that it never sends them.
        let others = ["user", "project", "org", "temporary", "oauth", "some new way", "", "None", "apikeyhelper"];
        for (source, who) in named.into_iter().chain(others.map(|source| (source, Payer::Unseen))) {
            assert_eq!(Paying::default().line(&init(source.into())), Some(who), "{source}");
            assert_eq!(payer(&init(source.into())), Some(who), "{source}: also when it comes later");
        }
        assert_eq!(payer(&init("none".into())), None);
        assert_eq!(payer(&piece(&init("apiKeyHelper".into()))), None, "an answer may speak of it");
    }

    #[test]
    fn a_first_line_that_names_no_payer_in_words_is_not_believed() {
        for source in [json!(null), json!(true), json!(false), json!(0), json!(["none"]), json!({ "is": "none" })] {
            assert_eq!(Paying::default().line(&init(source.clone())), Some(Payer::Unseen), "{source}");
            assert_eq!(payer(&init(source.clone())), Some(Payer::Unseen), "{source}: also when it comes later");
        }
        let without = r#"{"type":"system","subtype":"init","keySource":"none"}"#;
        assert_eq!(Paying::default().line(without), Some(Payer::Unseen));
        // What does tell more counts first.
        let billed = r#"{"type":"system","subtype":"init","note":"Its usage is billed to Example Inc."}"#;
        assert_eq!(Paying::default().line(billed), Some(Payer::Key));
    }

    #[test]
    fn nothing_of_an_answer_counts_before_the_first_line() {
        let thinking = json!({ "type": "thinking_delta", "thinking": "Hm." });
        let thinking = json!({ "type": "stream_event", "event": { "type": "content_block_delta", "delta": thinking } });
        let assistant = json!({ "type": "assistant", "message": { "content": [{ "type": "text", "text": "Use" }] } });
        let new_kind = json!({ "type": "stream_event", "event": { "type": "new_thing" } });
        let declined = stops_for("refusal");
        for line in [
            piece("Use "),
            thinking.to_string(),
            assistant.to_string(),
            new_kind.to_string(),
            declined,
            result("Use"),
            result(""),
        ] {
            assert_eq!(Paying::default().line(&line), Some(Payer::Unseen), "{line}");
            assert_eq!(payer(&line), None, "{line}");
        }
    }

    #[test]
    fn a_failure_before_the_first_line_says_nothing_of_who_pays() {
        let told = json!({ "type": "assistant", "error": "authentication_failed", "message": { "content": [] } });
        let errors = json!({ "type": "result", "subtype": "error_during_execution", "is_error": false, "errors": ["no"] });
        let retry = json!({ "type": "system", "subtype": "api_retry", "attempt": 1 });
        let limit = json!({ "type": "rate_limit_event", "rate_limit_info": { "status": "rejected", "isUsingOverage": false } });
        let lines = [told, errors, retry, limit, json!({ "type": "new_thing" })].map(|line| line.to_string());
        for line in lines.iter().chain(&[failure("Not logged in"), start(), "Loading...".into(), String::new()]) {
            assert_eq!(Paying::default().line(line), None, "{line}");
        }
    }

    #[test]
    fn a_bill_is_seen_in_every_text_of_a_system_line_and_nowhere_else() {
        for words in ["Its usage is billed to Example Inc.", "It TRIED your console api KEY instead."] {
            assert!(names_a_bill(words), "{words}");
            let deep = json!({ "type": "system", "subtype": "new_thing", "about": [{ "message": { "text": words } }] });
            assert_eq!(payer(&deep.to_string()), Some(Payer::Key), "{words}");
            let assistant = json!({ "type": "assistant", "message": { "content": [{ "type": "text", "text": words }] } });
            for answer in [piece(words), result(words), failure(words), assistant.to_string()] {
                assert_eq!(payer(&answer), None, "{answer}");
            }
        }
        assert!(!names_a_bill("Your API key is not used. Billed: nothing."));
    }

    #[test]
    fn credits_are_seen_in_both_fields_and_only_when_they_pay() {
        for (info, pay) in [
            (json!({ "status": "rejected", "isUsingOverage": true }), true),
            (json!({ "status": "allowed", "isUsingOverage": false, "overageInUse": true }), true),
            (json!({ "status": "rejected", "overageStatus": "allowed", "isUsingOverage": false }), false),
            (json!({ "status": "allowed" }), false),
            // Whatever does not say no may say yes.
            (json!({ "isUsingOverage": null, "overageInUse": null }), false),
            (json!({ "isUsingOverage": "false" }), true),
            (json!({ "isUsingOverage": "yes" }), true),
            (json!({ "isUsingOverage": 1 }), true),
            (json!({ "isUsingOverage": 0 }), true),
            (json!({ "isUsingOverage": { "monthly": false } }), true),
            (json!({ "overageInUse": "yes" }), true),
            // One level lower.
            (json!({ "limits": { "isUsingOverage": true } }), true),
            (json!({ "limits": [{ "isUsingOverage": false }, { "isUsingOverage": true }] }), true),
            (json!({ "limits": { "isUsingOverage": false } }), false),
        ] {
            let line = json!({ "type": "rate_limit_event", "rate_limit_info": info }).to_string();
            assert_eq!(payer(&line), pay.then_some(Payer::Credits), "{line}");
            assert_eq!(Paying::default().line(&line), pay.then_some(Payer::Credits), "{line}");
        }
        // And one level higher.
        assert_eq!(payer(r#"{"type":"rate_limit_event","isUsingOverage":true}"#), Some(Payer::Credits));
        assert_eq!(payer(r#"{"type":"rate_limit_event","isUsingOverage":false}"#), None);
        assert_eq!(payer(&piece(r#"{"isUsingOverage":true}"#)), None, "an answer may speak of it");
        assert_eq!(payer("Loading..."), None);
    }

    #[test]
    fn the_plan_is_confirmed_only_by_a_plain_no_to_credits() {
        let confirmed = |lines: &[&str]| {
            let mut paying = Paying::default();
            assert!(lines.iter().all(|line| paying.line(line).is_none()), "{lines:?}");
            paying.is_confirmed()
        };
        let named = init("none".into());
        let no = r#"{"type":"rate_limit_event","rate_limit_info":{"status":"allowed","isUsingOverage":false}}"#;
        assert!(confirmed(&[&named, no]));
        assert!(confirmed(&[no, &named, &piece("Use "), &result("Use ")]));
        assert!(!confirmed(&[&named, &piece("Use "), &result("Use ")]), "it did not say");
        assert!(!confirmed(&[no]), "it named nobody at its start");
        for silent in [r#"{"status":"allowed"}"#, r#"{"isUsingOverage":null}"#, r#"{"overageInUse":false}"#, "null"] {
            let line = format!(r#"{{"type":"rate_limit_event","rate_limit_info":{silent}}}"#);
            assert!(!confirmed(&[&named, &line]), "{silent}");
        }
    }

    #[test]
    fn the_model_is_the_one_that_wrote_the_most() {
        let used =
            json!({ "claude-haiku-5-5": { "outputTokens": 4 }, "claude-opus-5-6": { "outputTokens": 90 }, "claude-x": {} });
        let line = json!({ "type": "result", "is_error": false, "result": "Yes.", "modelUsage": used }).to_string();
        assert_eq!(read(&[line]).0.model.as_deref(), Some("claude-opus-5-6"));
        assert_eq!(read(&[result("Yes.")]).0.model, None);
    }
}
