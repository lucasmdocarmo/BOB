//! The questions of system design: the nine stages, the form of a question, and how one is read.

use std::sync::LazyLock;

use serde::{Deserialize, Serialize};
use serde_json::value::RawValue;

use crate::chat::is_unseen;
use crate::design::{first, one_line};
use crate::{Ended, Error, Result};

mod attempts;
mod mending;
mod writing;

use mending::mended;

pub use attempts::{Answer, Attempt, AttemptAt, ChallengeSummary, Going};
pub use writing::writing;

/// The stages of a question, in the order in which the learner works through them. The first one is stage 1.
pub const STAGES: [&str; 9] = [
    "Requirements",
    "Back of The Envelope",
    "Core Entities",
    "API Design",
    "Data Flow",
    "System Design",
    "Enhancements",
    "Deep Dives",
    "Any Questions?",
];

/// Where each of the seven stages of the BOB before went, by its old number. Migration 5 in `db.rs` moves the learner's
/// work the same way.
pub(crate) const NOW: [u8; 7] = [1, 2, 4, 6, 8, 7, 9];

/// A question of seven stages with the nine of now: its own stand where `NOW` says, and between them two that are the
/// same for every question.
fn widened(seven: Vec<StageGuide>) -> Vec<StageGuide> {
    let general = |question: &str, covers: [&str; 3]| StageGuide {
        question: question.into(),
        covers: covers.map(String::from).into(),
        mistakes: Vec::new(),
    };
    let entities = general(
        "Which things does the system have to remember, and how do they belong together?",
        [
            "Names the few things that the requirements speak of, each with what identifies it.",
            "Says how they belong together, such as one event with many seats.",
            "Leaves out what no requirement needs.",
        ],
    );
    let flow = general(
        "Follow one request from the user to the answer. What happens at each step?",
        [
            "Follows the most important request step by step, from its start to the answer.",
            "Says at each step what is read, what is written, and who waits.",
            "Follows what happens afterwards, when nobody waits any more.",
        ],
    );
    let mut stages: Vec<_> = NOW.into_iter().zip(seven).chain([(3, entities), (5, flow)]).collect();
    stages.sort_by_key(|(stage, _)| *stage);
    stages.into_iter().map(|(_, guide)| guide).collect()
}

/// The most characters of the title of a question, and of a deep dive.
const TITLE_LIMIT: usize = 80;
/// As many as the box for a question of the learner's own takes: a brief that they pasted keeps its end.
const BRIEF_LIMIT: usize = writing::TYPED_LIMIT;
/// The most characters of the opening question of a stage.
const OPENING_LIMIT: usize = 300;
/// The most characters of one point of the guide.
const POINT_LIMIT: usize = 400;
/// How many points a stage or a deep dive has at most of what a good answer covers.
const MOST_COVERS: usize = 8;
const MOST_MISTAKES: usize = 6;
const MOST_DIVES: usize = 4;
/// How many braces are tried as the beginning of a question. The words before it may have some, and half a question that
/// Claude began anew has about a dozen.
const MOST_TRIES: usize = 100;

/// How near to its limit a text that is too long has to have a space, to be cut there. A text can have hardly any: Japanese
/// has none between its words, and a web address is one long word.
const NEAR_THE_LIMIT: usize = 40;

fn not_complete() -> Error {
    Error::Invalid("Claude's challenge was not complete, so BOB did not keep it. Try again.".into())
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Difficulty {
    Easy,
    Medium,
    Hard,
}

/// One stage of a question: what the learner is asked, and the marking guide.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct StageGuide {
    /// The question that opens the stage.
    pub question: String,
    /// What a good answer covers, one thing for each point.
    pub covers: Vec<String>,
    /// Common mistakes. The learner can work without them, so there may be none.
    #[serde(default)]
    pub mistakes: Vec<String>,
}

/// A part of the design that is worth a closer look, for the stage of the deep dives.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct DeepDive {
    pub title: String,
    pub covers: Vec<String>,
}

/// A question of system design with its marking guide, as [`Challenge::read`] gives it: a guide for each of
/// the [`STAGES`], and no text that is empty or over its limit.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Challenge {
    pub title: String,
    pub difficulty: Difficulty,
    /// What is to be designed, as an interviewer says it.
    pub brief: String,
    pub stages: Vec<StageGuide>,
    #[serde(default)]
    pub deep_dives: Vec<DeepDive>,
}

impl Challenge {
    /// Reads the first whole question in `raw`. Claude may put words around it, also with a `{` in them, and what comes
    /// after it does not count.
    ///
    /// The learner's plan has paid for it, so a small fault in its form is no reason to refuse it:
    /// - What cannot be read in a list is left out, and so are fields that BOB does not know, empty points, and deep dives
    ///   without a title or a point. A lone text is a list of one.
    /// - Of too many points the first ones stay, and a text that is too long is cut, where it can be behind a whole word.
    /// - A difficulty that BOB does not know is medium.
    /// - Where nothing in `raw` can be read as it stands, `mending.rs` looks for a comma too many and for quotation marks
    ///   that are not escaped.
    ///
    /// # Errors
    ///
    /// [`Error::Invalid`] when there is no question with nine stages, or seven as the BOB before wrote them, or when the title, the brief, or in a
    /// stage the opening question or what a good answer covers is missing.
    pub fn read(raw: &str) -> Result<Challenge> {
        let from_each_brace = |raw: &str, read: &dyn Fn(&str) -> Option<Challenge>| {
            raw.match_indices('{').take(MOST_TRIES).find_map(|(start, _)| read(raw.get(start..)?))
        };
        // JSON has no control signs in a text, and between its texts a space means the same.
        let plain = raw.replace(char::is_control, " ");
        from_each_brace(&plain, &Found::whole)
            .or_else(|| from_each_brace(raw, &|raw| Found::whole(&mended(raw)?)))
            .ok_or_else(not_complete)
    }

    /// The question in an answer of Claude's.
    ///
    /// # Errors
    ///
    /// Those of [`Challenge::read`], and the same one when the answer did not end by itself: what came may look whole and
    /// lack its end.
    pub fn answered(raw: &str, ended: Ended) -> Result<Challenge> {
        if ended == Ended::Whole { Challenge::read(raw) } else { Err(not_complete()) }
    }
}

/// A question as Claude wrote it. Each part of it is read by itself, so that a fault in one does not lose the others.
#[derive(Deserialize)]
struct Found<'a> {
    #[serde(borrow)]
    title: Option<&'a RawValue>,
    #[serde(borrow)]
    difficulty: Option<&'a RawValue>,
    #[serde(borrow)]
    brief: Option<&'a RawValue>,
    #[serde(borrow)]
    stages: Vec<FoundStage<'a>>,
    #[serde(borrow)]
    deep_dives: Option<&'a RawValue>,
}

#[derive(Deserialize)]
struct FoundStage<'a> {
    #[serde(borrow)]
    question: Option<&'a RawValue>,
    #[serde(borrow)]
    covers: Option<&'a RawValue>,
    #[serde(borrow)]
    mistakes: Option<&'a RawValue>,
}

#[derive(Deserialize)]
struct FoundDive<'a> {
    #[serde(borrow)]
    title: Option<&'a RawValue>,
    #[serde(borrow)]
    covers: Option<&'a RawValue>,
}

impl Found<'_> {
    /// The question at the beginning of `json`, within its limits. `None` when something is missing that it cannot do without.
    fn whole(json: &str) -> Option<Challenge> {
        let found: Found = serde_json::Deserializer::from_str(json).into_iter().next()?.ok()?;
        let stages: Vec<_> = found.stages.iter().map(FoundStage::whole).collect::<Option<_>>()?;
        let stages = match stages.len() {
            count if count == STAGES.len() => stages,
            count if count == NOW.len() => widened(stages),
            _ => return None,
        };
        Some(Challenge {
            title: title(found.title)?,
            difficulty: difficulty(found.difficulty),
            brief: within(&shown(&text(found.brief)?), BRIEF_LIMIT)?,
            stages,
            deep_dives: entries(found.deep_dives).into_iter().filter_map(FoundDive::whole).take(MOST_DIVES).collect(),
        })
    }
}

impl FoundStage<'_> {
    fn whole(&self) -> Option<StageGuide> {
        Some(StageGuide {
            question: line(&text(self.question)?, OPENING_LIMIT)?,
            covers: covers(self.covers)?,
            mistakes: points(self.mistakes, MOST_MISTAKES),
        })
    }
}

impl FoundDive<'_> {
    fn whole(json: &RawValue) -> Option<DeepDive> {
        let found: FoundDive = serde_json::from_str(json.get()).ok()?;
        Some(DeepDive { title: title(found.title)?, covers: covers(found.covers)? })
    }
}

fn text(json: Option<&RawValue>) -> Option<String> {
    serde_json::from_str(json?.get()).ok()
}

/// The entries of a list. What is no list counts as a list of one.
fn entries(json: Option<&RawValue>) -> Vec<&RawValue> {
    json.map(|json| serde_json::from_str(json.get()).unwrap_or_else(|_| vec![json])).unwrap_or_default()
}

/// In any case of letters. It is only a label, so one that BOB does not know is medium.
fn difficulty(json: Option<&RawValue>) -> Difficulty {
    match text(json).unwrap_or_default().trim().to_lowercase().as_str() {
        "easy" => Difficulty::Easy,
        "hard" => Difficulty::Hard,
        _ => Difficulty::Medium,
    }
}

/// A title is the name of a board later, so it has at least one letter or digit.
fn title(json: Option<&RawValue>) -> Option<String> {
    line(&text(json)?, TITLE_LIMIT).filter(|title| title.contains(char::is_alphanumeric))
}

/// What a good answer covers. `None` without a single point.
fn covers(json: Option<&RawValue>) -> Option<Vec<String>> {
    Some(points(json, MOST_COVERS)).filter(|points| !points.is_empty())
}

/// The first points that say something.
fn points(json: Option<&RawValue>, most: usize) -> Vec<String> {
    entries(json).into_iter().filter_map(|point| line(&text(Some(point))?, POINT_LIMIT)).take(most).collect()
}

/// A text on one line. `None` when nothing is left.
fn line(text: &str, limit: usize) -> Option<String> {
    within(&one_line(&shown(text)), limit)
}

/// A text without the spaces around it, cut where it is too long. `None` when nothing is left.
fn within(text: &str, limit: usize) -> Option<String> {
    Some(shortened(text.trim(), limit)).filter(|text| !text.is_empty())
}

/// A text without the signs that show nowhere, such as a space of no width or one that turns the direction of the letters.
/// Control signs become spaces, but for those that are a gap already.
fn shown(text: &str) -> String {
    let spaced = text.chars().map(|sign| if sign.is_control() && !sign.is_whitespace() { ' ' } else { sign });
    spaced.filter(|sign| !is_unseen(*sign)).collect()
}

/// A text of at most `limit` characters. One that is longer ends with "...", behind a whole word when a space is near.
pub(crate) fn shortened(text: &str, limit: usize) -> String {
    if text.chars().count() <= limit {
        return text.into();
    }
    let room = limit.saturating_sub(3);
    // One character more than there is room for: when it is a space, the word before it is whole.
    let whole_words = first(text, room.saturating_add(1)).rsplit_once(char::is_whitespace).map(|(words, _)| words);
    let near = whole_words.filter(|words| words.chars().count() >= limit.saturating_sub(NEAR_THE_LIMIT));
    format!("{}...", near.unwrap_or_else(|| first(text, room)).trim_end())
}

/// The questions that come with BOB, each with its id and its file, in the order in which the learner sees them.
/// An attempt keeps the id, so the id of a question never changes.
const FILES: &[(&str, &str)] = &[
    ("ticket-sales", include_str!("../challenges/ticket-sales.json")),
    ("url-shortener", include_str!("../challenges/url-shortener.json")),
    ("news-feed", include_str!("../challenges/news-feed.json")),
    ("chat-system", include_str!("../challenges/chat-system.json")),
];

/// The questions that come with BOB, each with its id. Read once.
pub(crate) fn written() -> &'static [(&'static str, Challenge)] {
    static WRITTEN: LazyLock<Vec<(&'static str, Challenge)>> = LazyLock::new(|| all_read(FILES));
    &WRITTEN
}

/// The questions in these files. One that cannot be read is left out: a test holds that there is none, and the
/// learner can still work on the others.
fn all_read(files: &[(&'static str, &str)]) -> Vec<(&'static str, Challenge)> {
    files.iter().filter_map(|&(id, file)| Some((id, Challenge::read(file).ok()?))).collect()
}

/// A question with a small guide. Each text says where it stands.
#[cfg(test)]
pub(crate) fn sample() -> Challenge {
    let stage = |number: usize| StageGuide {
        question: format!("What of stage {number}?"),
        covers: vec![format!("Point {number}a, with a reason"), format!("Point {number}b, with a reason")],
        mistakes: vec![format!("Mistake {number}")],
    };
    let dive = |name: &str| DeepDive { title: format!("Dive {name}"), covers: vec![format!("Point of dive {name}")] };
    Challenge {
        title: "Parking garage".into(),
        difficulty: Difficulty::Easy,
        brief: "Design a parking garage for 500 cars.".into(),
        stages: (1..=STAGES.len()).map(stage).collect(),
        deep_dives: vec![dive("one"), dive("two")],
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;
    use std::time::{Duration, Instant};

    use serde_json::{Value, json, to_value};

    use super::*;

    /// The sample as JSON, with one thing in it changed.
    fn with(change: impl FnOnce(&mut Value)) -> String {
        let mut raw = to_value(sample()).unwrap();
        change(&mut raw);
        raw.to_string()
    }

    const SENTENCE: &str = "Claude's challenge was not complete, so BOB did not keep it. Try again.";

    fn is_refused(raw: &str) -> bool {
        matches!(Challenge::read(raw), Err(Error::Invalid(why)) if why == SENTENCE)
    }

    #[test]
    fn the_stages_have_the_names_that_the_learner_reads() {
        let names = [
            "Requirements",
            "Back of The Envelope",
            "Core Entities",
            "API Design",
            "Data Flow",
            "System Design",
            "Enhancements",
            "Deep Dives",
            "Any Questions?",
        ];
        assert_eq!(STAGES, names);
    }

    #[test]
    fn what_claude_wrote_is_read_with_words_around_it() {
        let json = serde_json::to_string_pretty(&sample()).unwrap();
        assert_eq!(Challenge::read(&format!("Here it is:\n```json\n{json}\n```")).unwrap(), sample());
        assert_eq!(Challenge::read(&json).unwrap(), sample());
    }

    #[test]
    fn half_a_challenge_is_refused() {
        let whole = with(|_| ());
        assert!(Challenge::read(&whole).is_ok());
        for end in (0..whole.len()).step_by(7).chain([whole.len() - 1]) {
            assert!(is_refused(&whole[..end]), "{end}");
        }
        for nothing in ["", "I cannot do that.", "} and {", "{}", "[]"] {
            assert!(is_refused(nothing), "{nothing}");
        }
        assert!(is_refused(&with(|raw| drop(raw["stages"].as_array_mut().unwrap().pop()))));
        assert!(is_refused(&with(|raw| {
            let last = raw["stages"][8].clone();
            raw["stages"].as_array_mut().unwrap().push(last);
        })));
        for empty in ["", " \n "] {
            assert!(is_refused(&with(|raw| raw["title"] = json!(empty))));
            assert!(is_refused(&with(|raw| raw["brief"] = json!(empty))));
            assert!(is_refused(&with(|raw| raw["stages"][3]["question"] = json!(empty))));
            assert!(is_refused(&with(|raw| raw["stages"][3]["covers"] = json!([empty, empty]))));
        }
        assert!(is_refused(&with(|raw| raw["stages"][8]["covers"] = json!([]))));
        assert!(is_refused(&with(|raw| drop(raw["stages"][8].as_object_mut().unwrap().remove("covers")))));
        assert!(is_refused(&with(|raw| drop(raw.as_object_mut().unwrap().remove("title")))));
        // Only a list can be made of a lone text, and there are nine stages.
        assert!(is_refused(&with(|raw| raw["stages"].as_array_mut().unwrap().push(Value::Null))));
        assert!(is_refused(&with(|raw| raw["stages"][3] = json!("Draw it."))));
        assert!(is_refused(&with(|raw| raw["stages"][3]["covers"] = json!([null, 7]))));
    }

    #[test]
    fn a_question_of_seven_stages_is_widened() {
        let seven = with(|raw| {
            let stage = |words: &str| json!({ "question": format!("Question {words}?"), "covers": [words] });
            raw["stages"] = ["a", "b", "c", "d", "e", "f", "g"].into_iter().map(stage).collect();
        });
        let read = Challenge::read(&seven).unwrap();
        let covers: Vec<_> = read.stages.iter().map(|stage| stage.covers[0].as_str()).collect();
        let entities = "Names the few things that the requirements speak of, each with what identifies it.";
        let flow = "Follows the most important request step by step, from its start to the answer.";
        assert_eq!(covers, ["a", "b", entities, "c", flow, "d", "f", "e", "g"]);
        let [third, fifth] = [2, 4].map(|at| &read.stages[at]);
        assert_eq!(third.question, "Which things does the system have to remember, and how do they belong together?");
        assert_eq!(fifth.question, "Follow one request from the user to the answer. What happens at each step?");
        assert_eq!(
            third.covers[1..],
            ["Says how they belong together, such as one event with many seats.", "Leaves out what no requirement needs.",]
        );
        assert_eq!(
            fifth.covers[1..],
            [
                "Says at each step what is read, what is written, and who waits.",
                "Follows what happens afterwards, when nobody waits any more.",
            ]
        );
        // What is widened is whole: read again as nine, it stays as it is.
        assert_eq!(Challenge::read(&serde_json::to_string(&read).unwrap()).unwrap(), read);
    }

    #[test]
    fn eight_stages_are_refused() {
        for count in [6, 8, 10] {
            let raw = with(|raw| {
                let one = raw["stages"][0].clone();
                raw["stages"] = json!(vec![one; count]);
            });
            assert!(is_refused(&raw), "{count}");
        }
    }

    #[test]
    fn a_question_that_was_cut_off_is_not_read() {
        let whole = with(|_| ());
        assert_eq!(Challenge::answered(&whole, Ended::Whole).unwrap(), sample());
        // Also when what came looks whole: more was to come.
        for ended in [Ended::Cut, Ended::Stopped] {
            assert!(matches!(Challenge::answered(&whole, ended), Err(Error::Invalid(why)) if why == SENTENCE), "{ended:?}");
        }
        assert!(matches!(Challenge::answered(&whole[..90], Ended::Whole), Err(Error::Invalid(why)) if why == SENTENCE));
    }

    #[test]
    fn a_brace_in_the_words_around_it_does_no_harm() {
        let json = with(|_| ());
        let half = &json[..json.len() - 1];
        for raw in [
            format!("{json}\n\nPaths look like `/{{id}}`."),
            format!("Paths look like `/{{id}}`, and {{}} is empty.\n{json}"),
            format!("{json}\n\nOnce more:\n{json}"),
            format!("{half}\n\nThat broke off. Once more:\n{json}"),
            format!("{{\"challenge\": {json}}}"),
        ] {
            assert_eq!(Challenge::read(&raw).unwrap(), sample(), "{raw}");
        }
        // Of two that are whole the first one counts, and BOB does not look for ever.
        let other = with(|raw| raw["title"] = json!("Another"));
        assert_eq!(Challenge::read(&format!("{json}{other}")).unwrap(), sample());
        assert_eq!(Challenge::read(&format!("{}{json}", "{".repeat(MOST_TRIES - 1))).unwrap(), sample());
        assert!(is_refused(&format!("{}{json}", "{".repeat(MOST_TRIES))));
    }

    #[test]
    fn the_difficulty_is_read_in_any_case_of_letters() {
        for (wrote, meant) in
            [("Easy", Difficulty::Easy), ("MEDIUM", Difficulty::Medium), ("Hard", Difficulty::Hard), ("hard", Difficulty::Hard)]
        {
            let read = Challenge::read(&with(|raw| raw["difficulty"] = json!(wrote))).unwrap();
            assert_eq!(read.difficulty, meant, "{wrote}");
        }
    }

    /// It is only a label, and no reason to lose a question that is paid for.
    #[test]
    fn a_difficulty_that_is_unknown_or_missing_is_medium() {
        let read = |change: &dyn Fn(&mut Value)| Challenge::read(&with(change)).unwrap().difficulty;
        for unknown in
            [json!("brutal"), json!("m\u{e9}dio"), json!("easy to medium"), json!("medium "), json!(""), json!(null), json!(2)]
        {
            assert_eq!(read(&|raw| raw["difficulty"] = unknown.clone()), Difficulty::Medium, "{unknown}");
        }
        assert_eq!(read(&|raw| drop(raw.as_object_mut().unwrap().remove("difficulty"))), Difficulty::Medium);
        assert_eq!(read(&|raw| raw["difficulty"] = json!(" Hard\n")), Difficulty::Hard);
    }

    #[test]
    fn a_list_is_read_entry_by_entry() {
        let read = |change: &dyn Fn(&mut Value)| Challenge::read(&with(change)).unwrap();
        let good = [json!(sample().stages[2].covers[0]), json!(sample().stages[2].covers[1])];
        let [one, other] = &good;
        for field in ["covers", "mistakes"] {
            let points = |of: Value| {
                let stage = read(&|raw| raw["stages"][2][field] = of.clone()).stages.remove(2);
                if field == "covers" { stage.covers } else { stage.mistakes }
            };
            assert_eq!(json!(points(json!([null, one, 7, { "point": "x" }, other, ["y"]]))), json!(good), "{field}");
            // A lone text is a list of one.
            assert_eq!(json!(points(one.clone())), json!([one]), "{field}");
        }
        assert_eq!(read(&|raw| raw["stages"][2]["mistakes"] = json!([null])).stages[2].mistakes, [""; 0]);

        let dive = json!(sample().deep_dives[0]);
        let titled = |covers: Value| json!({ "title": "Dive one", "covers": covers });
        for (dives, meant) in [
            (json!([null, "Dive", 7, { "title": null, "covers": ["x"] }, titled(json!(null)), titled(json!([null])), dive]), 1),
            (json!([{ "covers": ["x"] }, { "title": "x" }, titled(json!([null, "Point of dive one"]))]), 1),
            (json!([titled(json!("Point of dive one"))]), 1),
            (dive.clone(), 1),
            (json!("Dive"), 0),
            (json!([[dive]]), 0),
        ] {
            let read = read(&|raw| raw["deep_dives"] = dives.clone()).deep_dives;
            assert_eq!(json!(read), json!(vec![&dive; meant]), "{dives}");
        }
    }

    /// The sample with a mark in one of its texts, and this in the place of the mark. It need not be JSON any more.
    fn damaged(at: &str, by: &str) -> String {
        let raw = with(|raw| *raw.pointer_mut(at).unwrap() = json!("Before MARK after"));
        raw.replace("MARK", by)
    }

    /// One text of each kind.
    const PLACES: [&str; 7] = [
        "/title",
        "/brief",
        "/stages/0/question",
        "/stages/3/covers/0",
        "/stages/6/mistakes/0",
        "/deep_dives/1/title",
        "/deep_dives/1/covers/0",
    ];

    /// The text at this place of what was read.
    fn at(read: &Challenge, place: &str) -> String {
        to_value(read).unwrap().pointer(place).unwrap().as_str().unwrap().to_owned()
    }

    #[test]
    fn a_line_break_or_a_tab_inside_a_text_is_a_space() {
        for place in PLACES {
            for sign in ["\n", "\t", "\r", "\u{0}", "\u{1b}"] {
                let read = Challenge::read(&damaged(place, sign)).unwrap();
                assert_eq!(one_line(&at(&read, place)), "Before after", "{place} {sign:?}");
            }
            // All else is JSON, so a mark that is escaped needs no second one.
            let read = Challenge::read(&damaged(place, "says \\\"fast\nand")).unwrap();
            assert_eq!(one_line(&at(&read, place)), "Before says \"fast and after", "{place}");
        }
    }

    #[test]
    fn a_comma_too_many_does_no_harm() {
        let pretty = serde_json::to_string_pretty(&sample()).unwrap();
        let plain = with(|_| ());
        for raw in [
            plain.replace(']', ",]"),
            plain.replace('}', ",}"),
            pretty.replace("\n  ]", ",\n  ]").replace("\n}", ",\n}"),
            plain.replace("[\"", "[,\""),
            plain.replacen("\",\"", "\",,\"", 3),
            format!("{}\nAnd more.", plain.replace(']', " , , ]")),
        ] {
            assert_eq!(Challenge::read(&raw).unwrap(), sample(), "{raw}");
        }
        // In a text they are words.
        assert_eq!(
            at(&Challenge::read(&damaged("/brief", "a,] b,,} c").replace(']', ",]")).unwrap(), "/brief"),
            "Before a,,] b,,} c after"
        );
    }

    #[test]
    fn a_quotation_mark_that_is_not_escaped_loses_no_question() {
        for place in PLACES {
            for words in [
                r#"says "fast" and"#,
                r#"says "fast", "#,
                r#"("fast"): "#,
                r#"says "perhaps": about"#,
                r#"asks "is it free?" or "is it (still) there?"."#,
                r#"has "a, b" of ["x"], and {"y"}; so"#,
                r#"has "free", "held" and "sold"."#,
                r#"has "free", "held", "sold": all of them"#,
                r#"\"these\", \"those\", "one", "two""#,
                "says \"one\ntwo\" and",
                // Not the end of the question, also where its last text is damaged.
                "has {\"free\"}\nand",
            ] {
                let read = Challenge::read(&damaged(place, words)).unwrap_or_else(|_| panic!("{place}: {words}"));
                let meant = format!("Before {} after", words.replace('\\', "").replace('\n', " "));
                assert_eq!(one_line(&at(&read, place)), one_line(&meant), "{place}");
            }
            if place.contains("covers") || place.contains("mistakes") {
                let raw = damaged(place, r#"has a", null, ""b", "c" and", "d"#);
                let read = to_value(Challenge::read(&raw).unwrap()).unwrap();
                let points = read.pointer(place.trim_end_matches("/0")).unwrap().as_array().unwrap();
                assert_eq!(points[..3], [json!("Before has a"), json!("\"b\", \"c\" and"), json!("d after")], "{place}");
            } else {
                // Only in a list a mark needs another one.
                let read = Challenge::read(&damaged(place, r#"has a 5" disk"#)).unwrap();
                assert_eq!(at(&read, place), r#"Before has a 5" disk after"#, "{place}");
            }
            // At the beginning of a text and at its end, where two marks meet.
            let raw = damaged(place, "MARK").replace("Before MARK after", "\"Fast\" is not \"now\"");
            assert_eq!(at(&Challenge::read(&raw).unwrap(), place), "\"Fast\" is not \"now\"", "{place}");
        }
    }

    /// The questions that come with BOB have some thirty texts with quotation marks, as such texts are really written.
    #[test]
    fn a_whole_question_without_one_escaped_mark_is_read_as_it_is_meant() {
        for (id, file) in FILES {
            assert!(file.contains("\\\""), "{id}");
            let bare = file.replace("\\\"", "\"");
            assert!(serde_json::from_str::<Value>(&bare).is_err(), "{id}");
            assert_eq!(Challenge::read(&bare).unwrap(), Challenge::read(file).unwrap(), "{id}");
            // With words around it, a fence, and a comma too many as well.
            let bare = format!("Here {{it}} is:\n```json\n{}\n```\nThat is all.", bare.trim_end().replace("\n}", ",\n}"));
            assert_eq!(Challenge::read(&bare).unwrap(), Challenge::read(file).unwrap(), "{id}");
        }
    }

    /// A question that is lost can be asked for again. One with words in the wrong place would be believed.
    #[test]
    fn where_nobody_can_tell_the_end_of_a_text_the_question_is_refused() {
        let text = "Before MARK after";
        let in_a_list = [
            // Another point may begin behind the comma, or not.
            r#"has a", "b" and"#,
            // One mark of two.
            r#"has a 5" disk"#,
            r#"says "fast and"#,
            r#"has "free", "held and"#,
            r#"says fast" and"#,
            r#"says "a" and ", "b"#,
        ];
        for words in in_a_list {
            assert!(is_refused(&damaged("/stages/3/covers/0", words)), "{words}");
            assert!(is_refused(&damaged("/deep_dives/0/covers/0", words)), "{words}");
        }
        for place in PLACES {
            for words in [
                // Another field may begin there.
                r#"says "a" and", "hint": "x"#,
                r#"says "a" and", "covers": "x"#,
                r#"has {"id": 5} and"#,
            ] {
                let read = Challenge::read(&damaged(place, words));
                // A deep dive with two lists of points is left out, as any other that cannot be read.
                let is_left_out = read.is_ok_and(|read| place == PLACES[5] && read.deep_dives == sample().deep_dives[..1]);
                assert_eq!(is_left_out, place == PLACES[5] && words.contains("covers"), "{place}: {words}");
                assert!(is_left_out || is_refused(&damaged(place, words)), "{place}: {words}");
            }
            // The end of the text is missing, or the comma behind it.
            let raw = damaged(place, "MARK");
            assert!(is_refused(&raw.replace(&format!("{text}\""), text)), "{place}");
            let next = raw.split_once(text).unwrap().1;
            if next.starts_with("\",") {
                assert!(is_refused(&raw.replace(&format!("{text}\","), &format!("{text}\""))), "{place}");
            }
        }
    }

    #[test]
    fn a_question_that_is_json_as_it_stands_is_read_before_any_other() {
        let title = |title: &str| with(|raw| raw["title"] = json!(title));
        // Mended, the first one would do too.
        let faulty = damaged("/brief", "says \"fast\" and");
        assert!(Challenge::read(&faulty).is_ok());
        assert_eq!(Challenge::read(&format!("{faulty}\n\nOnce more:\n{}", title("Second"))).unwrap().title, "Second");
        // What reads like the end of a text is a part of it when it is escaped.
        let tricky = r#"", "covers": ["x"], "mistakes": ["#;
        let read = Challenge::read(&with(|raw| raw["stages"][0]["question"] = json!(tricky))).unwrap();
        assert_eq!(read.stages[0].question, tricky);
    }

    /// Nearly five times as long as a question that is full to all its limits.
    #[test]
    fn a_long_text_that_is_no_question_is_soon_refused() {
        for piece in [
            "{\"title\":\"",
            "{\"title\":[\"a\", ",
            "{\"brief\":\"a\" , , ,",
            "{",
            "\"}]",
            "{\"title\":\"a\"    ",
            "{x\" ",
            "{\"title\":{",
        ] {
            let raw = format!("{{\"title\":\"{}", piece.repeat(300_000 / piece.len()));
            let began = Instant::now();
            assert!(is_refused(&raw), "{piece}");
            let took = began.elapsed();
            // It takes less than a second. The rest is for a machine that is busy with something else.
            assert!(took < Duration::from_secs(10), "{piece}: {took:?}");
        }
    }

    #[test]
    fn a_title_a_question_and_a_point_are_one_line_that_shows() {
        let unseen = "\u{200b}Before\u{ad}\n\n  one\u{0}and\u{202e}\ttwo \u{feff}\u{2028}";
        for place in PLACES.into_iter().filter(|place| *place != "/brief") {
            let read = Challenge::read(&with(|raw| *raw.pointer_mut(place).unwrap() = json!(unseen))).unwrap();
            assert_eq!(at(&read, place), "Before one and two", "{place}");
        }
        // A brief may have more than one line.
        let brief = "Design it.\n\n- 500 cars\n- 4 gates";
        let read = Challenge::read(&with(|raw| raw["brief"] = json!(format!("\u{200b}{brief}\u{0}\n")))).unwrap();
        assert_eq!(read.brief, brief);

        for nothing in ["\u{200b}", "\u{0}\u{202e}", "...", "\u{2014}", "\"\""] {
            assert!(is_refused(&with(|raw| raw["title"] = json!(nothing))), "{nothing:?}");
            let read = Challenge::read(&with(|raw| raw["deep_dives"][0]["title"] = json!(nothing))).unwrap();
            assert_eq!(read.deep_dives, sample().deep_dives[1..], "{nothing:?}");
        }
        for nothing in ["\u{200b}", "\u{0} \u{202e}"] {
            assert!(is_refused(&with(|raw| raw["brief"] = json!(nothing))), "{nothing:?}");
            assert!(is_refused(&with(|raw| raw["stages"][3]["question"] = json!(nothing))), "{nothing:?}");
            assert!(is_refused(&with(|raw| raw["stages"][3]["covers"] = json!([nothing]))), "{nothing:?}");
        }
    }

    #[test]
    fn too_much_is_shortened_and_not_refused() {
        let points = |count: usize| json!((1..=count).map(|n| format!("Point {n}")).collect::<Vec<_>>());
        let long = |limit: usize| "word ".repeat(limit);
        let read = Challenge::read(&with(|raw| {
            raw["title"] = json!(long(80));
            raw["brief"] = json!(long(8_000));
            raw["stages"][0] = json!({ "question": long(300), "covers": points(11), "mistakes": points(11) });
            raw["stages"][1]["covers"] = json!([long(180), "a".repeat(900), "a".repeat(400)]);
            let dive = json!({ "title": long(80), "covers": points(11) });
            raw["deep_dives"] = json!([dive, dive, dive, dive, dive]);
        }))
        .unwrap();
        let first = &read.stages[0];
        assert_eq!((first.covers.len(), first.covers[7].as_str()), (8, "Point 8"));
        assert_eq!((first.mistakes.len(), first.mistakes[5].as_str()), (6, "Point 6"));
        assert_eq!((read.deep_dives.len(), read.deep_dives[3].covers.len()), (4, 8));
        let [of_words, of_one_word, of_the_limit] = &read.stages[1].covers[..] else { panic!("{:?}", read.stages[1]) };
        for (text, limit) in
            [(&read.title, 80), (&read.brief, 8_000), (&first.question, 300), (&read.deep_dives[0].title, 80), (of_words, 400)]
        {
            assert!(text.ends_with(" word..."), "{text}");
            assert!((limit - 5..=limit).contains(&text.chars().count()), "{text}");
        }
        // Without a space there is no last word to stop at, and a text as long as the limit is not too long.
        assert_eq!((of_one_word.len(), &of_one_word[396..]), (400, "a..."));
        assert_eq!(*of_the_limit, "a".repeat(400));
    }

    #[test]
    fn a_text_is_cut_behind_its_last_whole_word() {
        assert_eq!(shortened("one two three", 13), "one two three");
        assert_eq!(shortened("one two three", 12), "one two...");
        assert_eq!(shortened("one two three", 10), "one two...");
        assert_eq!(shortened("one two three", 9), "one...");
        // Characters count, not bytes.
        assert_eq!(shortened("é é é é é", 9), "é é é é é");
        assert_eq!(shortened("é é é é é", 8), "é é é...");
    }

    #[test]
    fn a_text_with_hardly_a_space_is_cut_at_the_character() {
        // Japanese has no spaces between its words: the only one here is no place to cut at.
        let brief = format!("\u{6771}\u{4eac} {}", "\u{99c5}".repeat(8_997));
        let read = Challenge::read(&with(|raw| raw["brief"] = json!(brief))).unwrap().brief;
        assert_eq!((read.chars().count(), read.chars().nth(7_996), &read[read.len() - 3..]), (8_000, Some('\u{99c5}'), "..."));
        // A space counts within the last 40 characters before the limit, and not before them.
        let space_at = |place: usize| format!("{} {}", "a".repeat(place), "b".repeat(200));
        assert_eq!(shortened(&space_at(60), 100), format!("{}...", "a".repeat(60)));
        assert_eq!(shortened(&space_at(59), 100), format!("{} {}...", "a".repeat(59), "b".repeat(37)));
    }

    #[test]
    fn what_is_empty_or_not_known_is_left_out() {
        let read = Challenge::read(&with(|raw| {
            raw["author"] = json!("Claude");
            raw["title"] = json!("  Parking garage\n");
            raw["stages"][0]["hint"] = json!(["none"]);
            raw["stages"][0]["covers"] = json!(["", " Point 1a, with a reason ", "\n", "Point 1b, with a reason"]);
            for hollow in [json!({ "title": " ", "covers": ["Point"] }), json!({ "title": "Dive", "covers": [" "] }), json!({})] {
                raw["deep_dives"].as_array_mut().unwrap().insert(0, hollow);
            }
        }));
        assert_eq!(read.unwrap(), sample());
        // The learner can work without these two.
        let bare = Challenge::read(&with(|raw| {
            raw.as_object_mut().unwrap().remove("deep_dives");
            raw["stages"][0].as_object_mut().unwrap().remove("mistakes");
        }))
        .unwrap();
        assert_eq!((bare.deep_dives.len(), bare.stages[0].mistakes.len(), bare.stages[1].mistakes.len()), (0, 0, 1));
        // `null` says the same.
        let null = Challenge::read(&with(|raw| {
            raw["deep_dives"] = Value::Null;
            raw["stages"][0]["mistakes"] = Value::Null;
        }));
        assert_eq!(null.unwrap(), bare);
    }

    #[test]
    fn the_written_questions_have_the_form() {
        assert!(!FILES.is_empty());
        for (id, file) in FILES {
            let raw: Value = serde_json::from_str(file).unwrap();
            let read = Challenge::read(file).unwrap();
            let as_written = to_value(&read).unwrap();
            // A text that was cut, a point that was left out and a field that BOB does not know make the two differ.
            let [wrote, read_as] = [&raw, &as_written].map(|json| format!("{json:#}"));
            assert_eq!(wrote.lines().zip(read_as.lines()).find(|(one, other)| one != other), None, "{id}");
            // These two `read` does not refuse: the learner can work with fewer.
            for (guide, stage) in read.stages.iter().zip(STAGES) {
                assert!((1..=MOST_MISTAKES).contains(&guide.mistakes.len()), "{id}, {stage}");
            }
            assert!((2..=MOST_DIVES).contains(&read.deep_dives.len()), "{id}");
        }
        assert_eq!(written().len(), FILES.len());
    }

    /// The most words of a sentence that the learner reads before they answer, and of a point of the guide.
    pub(super) const SENTENCE_WORDS: usize = 20;
    pub(super) const POINT_WORDS: usize = 35;

    /// Signs that stand alone, such as the dash before an entry of a list, are no words.
    pub(super) fn words(text: &str) -> usize {
        text.split_whitespace().filter(|word| word.contains(char::is_alphanumeric)).count()
    }

    /// The sentences of a text. One ends at a full stop, a question mark or an exclamation mark with a gap behind it, or at
    /// the end of a line, so the "1.5" of a number ends none. Where the next word begins with a small letter, the sentence
    /// goes on: behind "e.g.", and over a line break that only hides its length.
    pub(super) fn sentences(text: &str) -> Vec<String> {
        let mut all: Vec<String> = Vec::new();
        let mut ended = true;
        for line in text.lines() {
            for (at, word) in line.split_whitespace().enumerate() {
                let goes_on = word.starts_with(char::is_lowercase);
                match all.last_mut() {
                    Some(sentence) if goes_on || !(ended || at == 0) => *sentence = format!("{sentence} {word}"),
                    _ => all.push(word.into()),
                }
                let bare = word.trim_matches(['"', '\'', '(', ')', '[', ']']);
                let shortened = ["e.g.", "i.e.", "etc.", "vs."].contains(&bare.to_lowercase().as_str());
                ended = bare.ends_with(['.', '?', '!']) && !shortened;
            }
        }
        all
    }

    /// What is too long in a question to be easy to read, each with its number of words.
    fn too_long(challenge: &Challenge) -> Vec<String> {
        let counted =
            |text: &str, most: usize| Some(words(text)).filter(|many| *many > most).map(|many| format!("{many}: {text}"));
        let asked = std::iter::once(&challenge.brief).chain(challenge.stages.iter().map(|stage| &stage.question));
        let points = challenge.stages.iter().flat_map(|stage| stage.covers.iter().chain(&stage.mistakes));
        let points = points.chain(challenge.deep_dives.iter().flat_map(|dive| &dive.covers));
        asked
            .flat_map(|text| sentences(text))
            .filter_map(|sentence| counted(&sentence, SENTENCE_WORDS))
            .chain(points.filter_map(|point| counted(point, POINT_WORDS)))
            .collect()
    }

    #[test]
    fn the_words_are_easy() {
        let mut openings = BTreeSet::new();
        for (id, file) in FILES {
            // Counted in the file: `read` widens a question of seven stages with two that are the same for every question.
            let raw: Value = serde_json::from_str(file).unwrap();
            assert_eq!(raw["stages"].as_array().map(Vec::len), Some(STAGES.len()), "{id} has a stage of its own for each");
            let read = Challenge::read(file).unwrap();
            assert_eq!(too_long(&read), Vec::<String>::new(), "{id}");
            openings.extend(read.stages.into_iter().map(|stage| stage.question));
        }
        assert_eq!(openings.len(), FILES.len() * STAGES.len(), "two stages ask the same");
    }

    /// Whether an opening question ends with how much is enough, in numbers.
    pub(super) fn says_what_is_enough(question: &str) -> bool {
        sentences(question).last().is_some_and(|last| last.starts_with("Enough: ") && last.contains(char::is_numeric))
    }

    #[test]
    fn each_stage_says_when_it_is_done() {
        assert!(says_what_is_enough("Make a list. Enough: 3 to 5 actions."));
        for open in ["", "Make a list.", "Enough: 3 calls. Then draw.", "Make a list. Enough: some calls."] {
            assert!(!says_what_is_enough(open), "{open}");
        }
        for (id, challenge) in written() {
            for (stage, guide) in STAGES.iter().zip(&challenge.stages) {
                assert!(says_what_is_enough(&guide.question), "{id}, {stage}: {}", guide.question);
            }
            // An idiom that a reader of English as a second language took for a letter.
            assert!(challenge.stages[1].question.contains("rough sums"), "{id} explains the name of stage 2");
            // Its name made readers wait for somebody's questions.
            assert!(challenge.stages[8].question.starts_with("You need no questions here"), "{id}, stage 9");
        }
    }

    #[test]
    fn a_sentence_and_a_point_that_are_too_long_are_noticed() {
        let long = |many: usize| format!("Word{}.", " word".repeat(many - 1));
        let mut own = sample();
        own.brief = format!("{} {}", long(20), long(20));
        own.stages[4].question = long(20);
        own.stages[8].covers[1] = long(35);
        assert_eq!(too_long(&own), Vec::<String>::new());
        // One word more, at each place where a text can stand.
        type Place = fn(&mut Challenge) -> &mut String;
        let places: [(usize, Place); 5] = [
            (21, |own| &mut own.brief),
            (21, |own| &mut own.stages[8].question),
            (36, |own| &mut own.stages[0].covers[1]),
            (36, |own| &mut own.stages[8].mistakes[0]),
            (36, |own| &mut own.deep_dives[1].covers[0]),
        ];
        for (many, place) in places {
            let mut own = own.clone();
            *place(&mut own) = long(many);
            assert_eq!(too_long(&own), [format!("{many}: {}", long(many))]);
        }
    }

    #[test]
    fn a_sentence_ends_where_a_reader_ends_it() {
        let split = |text: &str, into: &[&str]| assert_eq!(sentences(text), into, "{text}");
        split("One. Two? Three! Four", &["One.", "Two?", "Three!", "Four"]);
        split("It takes 1.5 seconds. 99.99% is more.", &["It takes 1.5 seconds.", "99.99% is more."]);
        split("Show parts, e.g. a queue. Or (e.g. Redis) a store.", &["Show parts, e.g. a queue.", "Or (e.g. Redis) a store."]);
        split("Ana hears \"Taken.\" Then? (Yes.) Good.", &["Ana hears \"Taken.\"", "Then?", "(Yes.)", "Good."]);
        split("Draw:\n- The way in\n- The way out", &["Draw:", "- The way in", "- The way out"]);
        // A line break in the middle of a sentence does not make two short ones of it.
        split("Draw the way\n\nof a click.", &["Draw the way of a click."]);
        assert_eq!(words("- The \"way\" in: 1.5 ms"), 5);
    }

    #[test]
    fn their_ids_and_titles_differ() {
        // Attempts keep the ids, and this is the order in which the learner sees the questions.
        let ids: Vec<_> = written().iter().map(|(id, _)| *id).collect();
        assert_eq!(ids, ["ticket-sales", "url-shortener", "news-feed", "chat-system"]);
        let titles: BTreeSet<_> = written().iter().map(|(_, challenge)| challenge.title.to_lowercase()).collect();
        assert_eq!(titles.len(), ids.len());
    }

    #[test]
    fn they_hold_no_emoji_and_no_web_address() {
        assert!(!written().is_empty());
        for (id, challenge) in written() {
            // The texts as they were read: a file could hide an emoji behind `\u`. Plain English needs no more than ASCII.
            let texts = to_value(challenge).unwrap().to_string();
            assert_eq!(texts.chars().find(|letter| !letter.is_ascii()), None, "{id}");
            // Every web address has a dot between two letters. In a sentence a space comes after it.
            let letters: Vec<char> = texts.chars().collect();
            let address = letters.windows(3).position(|at| at[0].is_alphanumeric() && at[1] == '.' && at[2].is_alphabetic());
            assert_eq!(address.map(|at| letters[at.saturating_sub(20)..at + 3].iter().collect::<String>()), None, "{id}");
            assert!(!texts.contains("://"), "{id}");
        }
    }

    #[test]
    fn a_written_question_that_cannot_be_read_is_left_out() {
        let whole: &'static str = with(|_| ()).leak();
        assert_eq!(all_read(&[("half", "{"), ("whole", whole), ("empty", "")]), [("whole", sample())]);
    }
}
