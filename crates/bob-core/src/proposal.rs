//! The changes that an answer proposes. Claude writes them at the end of its answer, in a block between `<changes>` and
//! `</changes>`, each a [`Change`] as JSON. BOB keeps them with the message, and never shows the block.
//! Nothing changes on the board by this: the learner sees the changes there first, and decides.
//!
//! A review says in such a block whether the stage is ready, and an answer that teaches has its steps there. Neither is a change.

use std::collections::HashSet;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::challenge::shortened;
use crate::chat::{ON_THE_BOARD, plain};
use crate::design::{first, one_line};
use crate::teaching::{self, Step};
use crate::{Aim, Design, Ended};

mod blocks;

use blocks::Apart;
pub use blocks::Spoken;

/// The most changes of one answer. The rules for Claude say it too.
const EDIT_LIMIT: usize = 12;
/// The same for a solution of a stage that is drawn: all its pieces, their arrows and the lines about them. The rules say it too.
const SOLUTION_LIMIT: usize = 40;
/// The most characters of a name, of the words on a connection, and of an id. `src/pieces/bob.ts` cuts names there.
const NAME_LIMIT: usize = 60;
/// The most characters of the reason for a change, and of a line for the document. The rules for a solution say both too.
const WHY_LIMIT: usize = 300;
const LINE_LIMIT: usize = 500;
/// The most comments of a solution, and of each the most words, which its rules say too, and characters.
const COMMENT_LIMIT: usize = 4;
const COMMENT_WORDS: usize = 8;
const COMMENT_LETTERS: usize = 80;

/// The changes that one answer proposes.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct Proposal {
    /// In the order in which they are done. There are none when BOB could use none of them: then `dropped` tells.
    pub edits: Vec<Change>,
    /// How many were left out: BOB does not know their form, or they name what is not there, or they were too many.
    pub dropped: u32,
}

/// A change with the reason for it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Change {
    #[serde(flatten)]
    pub edit: Edit,
    /// What Claude says for it, on one line. Empty when it gave none, and in what an earlier BOB kept.
    #[serde(default)]
    pub why: String,
}

/// What a change does. Its ids are those of the design that the question was about, or that of a piece that an earlier change adds.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "do", rename_all = "snake_case")]
pub enum Edit {
    /// A new piece. `id` is what later changes call it, such as `n1`. Without a `name` it is called like its part.
    Add {
        id: String,
        /// What it is by name, such as `Redis`.
        part: String,
        /// Which generic part that is, such as `cache`. `src/catalogue/named.ts` makes something of any words in both.
        #[serde(default)]
        kind: String,
        #[serde(default)]
        name: String,
        /// The group that it goes into.
        group: Option<String>,
        /// What it goes beside.
        near: Option<String>,
    },
    Connect {
        from: String,
        to: String,
        #[serde(default)]
        label: String,
        /// Whether nobody waits for the answer.
        #[serde(default)]
        later: bool,
    },
    /// Never a group.
    Remove { of: String },
    /// For a connection, `name` is its words.
    Rename { of: String, name: String },
    /// Another part in the place of a piece's own.
    Swap {
        of: String,
        part: String,
        #[serde(default)]
        kind: String,
    },
    /// A line for the document of the stage that the question was about.
    Write { text: String },
    /// A few words to remember a piece by, which stand beside it on the board. They come after all other changes, and go with
    /// their piece: the learner is not asked about them, nor told of one that was left out.
    Comment { of: String, text: String },
}

impl Edit {
    /// The same change with other ids, also for the one that it gives to a new piece.
    pub(crate) fn with_ids(mut self, of: impl Fn(&str) -> String) -> Self {
        let ids = match &mut self {
            Self::Add { id, group, near, .. } => [Some(id), group.as_mut(), near.as_mut()],
            Self::Connect { from, to, .. } => [Some(from), Some(to), None],
            Self::Remove { of } | Self::Rename { of, .. } | Self::Swap { of, .. } | Self::Comment { of, .. } => {
                [Some(of), None, None]
            }
            Self::Write { .. } => [None, None, None],
        };
        for id in ids.into_iter().flatten() {
            *id = of(id);
        }
        self
    }

    /// The ids of what it is about, without the one that it gives to a new piece.
    pub(crate) fn named(&self) -> impl Iterator<Item = &str> {
        let (one, other) = match self {
            Self::Add { group, near, .. } => (group.as_deref(), near.as_deref()),
            Self::Connect { from, to, .. } => (Some(from.as_str()), Some(to.as_str())),
            Self::Remove { of } | Self::Rename { of, .. } | Self::Swap { of, .. } | Self::Comment { of, .. } => {
                (Some(of.as_str()), None)
            }
            Self::Write { .. } => (None, None),
        };
        one.into_iter().chain(other)
    }
}

/// An answer taken apart.
#[derive(Debug, PartialEq, Eq)]
pub(crate) struct Split {
    /// Its words, without the blocks.
    pub(crate) text: String,
    pub(crate) proposal: Option<Proposal>,
    /// The verdict of a review: whether the stage is ready.
    pub(crate) ready: Option<bool>,
    /// The answer to a question says that the question makes no sense here.
    pub(crate) odd: bool,
    /// The steps of an answer that teaches, enough of them for a lesson, or none.
    pub(crate) steps: Vec<Step>,
}

/// An answer `about` a stage or none as its words, the changes that it proposes to `design`, and its verdict. One that the learner
/// stopped has only words. When there were changes and none can be used, the proposal has only their number.
///
/// Only a review that ended whole has a verdict: another one may have broken off before it said all. And neither a review nor a
/// comparison has changes. The first says what is missing and does not solve it, and the second is in words, so a change there
/// is not one that the learner should hear about. An answer that teaches has steps in their place, and only when it ended whole.
pub(crate) fn split(raw: &str, ended: Ended, design: &Design, about: Option<(u8, Aim)>) -> Split {
    let aim = about.map_or(Aim::Ask, |(_, aim)| aim);
    let limit = match about {
        Some((stage, Aim::Solve)) if ON_THE_BOARD.contains(&stage) => SOLUTION_LIMIT,
        _ => EDIT_LIMIT,
    };
    let Apart { text, changes } = blocks::apart(raw, ended != Ended::Whole);
    if ended == Ended::Stopped {
        return Split { text, proposal: None, ready: None, odd: false, steps: Vec::new() };
    }
    let mut proposal = Proposal::default();
    let mut comments: Vec<Change> = Vec::new();
    let mut ready = None;
    let mut odd = false;
    let mut steps = Vec::new();
    let mut added = HashSet::new();
    // The ids of new pieces that were left out. Another thing may have the same one, and Claude does not mean that. The forms
    // that are known to give nothing an id are apart from this.
    let mut lost = HashSet::new();
    for change in &changes {
        let mut fields = fields_of(change);
        let form = fields.get("do").and_then(Value::as_str);
        if form == Some("verdict") {
            ready = fields.get("ready").and_then(yes_or_no).or(ready);
            continue;
        }
        if form == Some("odd") {
            odd = true;
            continue;
        }
        if aim == Aim::Teach && form == Some("step") {
            let is_drawn = about.is_some_and(|(stage, _)| ON_THE_BOARD.contains(&stage));
            steps.extend(teaching::step(fields, design, is_drawn));
            continue;
        }
        if matches!(aim, Aim::Review | Aim::Compare | Aim::Teach) {
            continue;
        }
        if form == Some("comment") {
            let edit = serde_json::from_value(Value::Object(fields)).ok().filter(|edit: &Edit| {
                let is_first = !comments.iter().any(|other| other.edit.named().eq(edit.named()));
                let belongs = aim == Aim::Solve && limit == SOLUTION_LIMIT && comments.len() < COMMENT_LIMIT;
                belongs && is_first && !edit.named().any(|id| lost.contains(id)) && fits(edit, design, &added)
            });
            comments.extend(edit.map(|edit| Change { edit, why: String::new() }));
            continue;
        }
        let is_new = !matches!(form, Some("connect" | "remove" | "rename" | "swap" | "write"));
        let new_id = fields.get("id").and_then(Value::as_str).filter(|_| is_new).map(str::to_owned);
        let has_room = proposal.edits.len() < limit;
        // A reason that cannot be read takes no change away.
        let why = fields.remove("why").and_then(|why| why.as_str().map(str::to_owned)).unwrap_or_default();
        let edit = serde_json::from_value(Value::Object(fields)).ok().filter(|edit: &Edit| {
            // Only a solution writes in the document.
            let belongs = aim == Aim::Solve || !matches!(edit, Edit::Write { .. });
            has_room && belongs && !edit.named().any(|id| lost.contains(id)) && fits(edit, design, &added)
        });
        match edit {
            Some(edit) => {
                if let Edit::Add { id, .. } = &edit {
                    lost.remove(id);
                    added.insert(id.clone());
                }
                proposal.edits.push(Change { edit, why });
            }
            None => {
                lost.extend(new_id);
                proposal.dropped = proposal.dropped.saturating_add(1);
            }
        }
    }
    // Beside a solution they are a help, and without one there is nothing to remember.
    if !proposal.edits.is_empty() {
        proposal.edits.append(&mut comments);
    }
    let is_empty = proposal == Proposal::default();
    let ready = ready.filter(|_| aim == Aim::Review && ended == Ended::Whole);
    // Only a whole answer to a question, only where its block holds nothing else, for with changes it is no refusal, and
    // only where the block ends the answer: one that words follow is quoted, or Claude went on to answer.
    let odd = odd && aim == Aim::Ask && ended == Ended::Whole && is_empty && blocks::ends_in_a_block(raw);
    // One that broke off lacks its end, and the steps that the learner has may be whole.
    let steps = if ended == Ended::Whole { teaching::lesson(steps) } else { Vec::new() };
    Split { text, proposal: (!is_empty).then_some(proposal), ready, odd, steps }
}

/// What a verdict says. Claude may put the word in quotation marks.
fn yes_or_no(ready: &Value) -> Option<bool> {
    ready.as_bool().or_else(|| ready.as_str()?.to_ascii_lowercase().parse().ok())
}

/// What a change says, with its words made fit to show. Nothing when it cannot be read.
fn fields_of(change: &str) -> Map<String, Value> {
    let fields = serde_json::from_str(change).ok().or_else(|| fields_beside_why(change));
    let mut fields: Map<String, Value> = fields.unwrap_or_default();
    for (field, value) in &mut fields {
        if let Value::String(text) = value {
            *text = match field.as_str() {
                "part" | "kind" | "name" | "label" => words(text, NAME_LIMIT),
                "why" => sentences(text, WHY_LIMIT),
                "text" => sentences(text, LINE_LIMIT),
                _ => text.trim().to_owned(),
            };
        }
    }
    // What does not matter may be left out, or be `null`, and a place may be empty.
    fields.retain(|field, value| !(value.is_null() || (matches!(field.as_str(), "group" | "near") && value == "")));
    fields
}

/// The fields of a change that cannot be read for its reason alone. That is prose, in which Claude may forget to escape a
/// quotation mark, and the change is worth more than its reason.
///
/// A wrong change would be worse than none. So `why` must be the last field, and all before it must be JSON as it stands: then
/// the fault is in the reason. Where a quotation mark in it is followed by a colon, another field may begin there.
fn fields_beside_why(change: &str) -> Option<Map<String, Value>> {
    let (before, after) = change.split_once("\"why\"")?;
    let mut fields: Map<String, Value> = serde_json::from_str(&format!("{}}}", before.trim_end().strip_suffix(',')?)).ok()?;
    let why = after.trim_start().strip_prefix(':')?.trim_start().strip_prefix('"')?;
    let why = why.trim_end().strip_suffix('}')?.trim_end().strip_suffix('"')?;
    if why.split('"').skip(1).any(|part| part.trim_start().starts_with(':')) {
        return None;
    }
    let mut escaped = String::from('"');
    let mut is_escaped = false;
    for sign in why.chars() {
        if sign == '"' && !is_escaped {
            escaped.push('\\');
        }
        is_escaped = sign == '\\' && !is_escaped;
        escaped.push(sign);
    }
    escaped.push('"');
    fields.insert("why".into(), serde_json::from_str(&escaped).unwrap_or_default());
    Some(fields)
}

/// Words that stand outside of the chat, such as a name on the board: one line, cut at the limit. The rules ask for a link
/// wherever something is named, but here it is words.
fn words(text: &str, limit: usize) -> String {
    first(&one_line(&plain(text)), limit).trim_end().to_owned()
}

/// A sentence or two in such a place. One that is too long shows that it went on.
pub(crate) fn sentences(text: &str, limit: usize) -> String {
    shortened(&one_line(&plain(text)), limit)
}

/// Whether a change says what it needs to, and names only what can be meant: something of the design, or a piece that was
/// `added` before it.
fn fits(edit: &Edit, design: &Design, added: &HashSet<String>) -> bool {
    let is_group = |id: &str| design.groups.iter().any(|group| group.id == id);
    let is_link = |id: &str| design.links.iter().any(|link| link.id == id);
    let is_piece = |id: &str| added.contains(id) || design.pieces.iter().any(|piece| piece.id == id);
    let is_there = |id: &str| added.contains(id) || design.element(id).is_some();
    match edit {
        Edit::Add { id, part, group, near, .. } => {
            is_new_id(id)
                && !is_there(id)
                && !part.is_empty()
                && group.as_deref().is_none_or(is_group)
                && near.as_deref().is_none_or(is_there)
        }
        Edit::Connect { from, to, .. } => [from, to].into_iter().all(|id| is_there(id) && !is_link(id)),
        Edit::Remove { of } => is_there(of) && !is_group(of),
        Edit::Rename { of, .. } => is_there(of),
        Edit::Swap { of, part, .. } => is_piece(of) && !part.is_empty(),
        Edit::Write { text } => !text.is_empty(),
        Edit::Comment { of, text } => {
            is_piece(of)
                && (1..=COMMENT_WORDS).contains(&text.split_whitespace().count())
                && text.chars().count() <= COMMENT_LETTERS
        }
    }
}

/// Whether a new piece can be called so: like the ids of links, and as those of the design it begins with a letter.
fn is_new_id(id: &str) -> bool {
    id.starts_with(|first: char| first.is_ascii_alphabetic())
        && id.len() <= NAME_LIMIT
        && id.bytes().all(|each| each.is_ascii_alphanumeric())
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json, to_value};

    use super::*;

    /// The words and the changes of an answer to a question.
    fn split(raw: &str, ended: Ended, design: &Design) -> (String, Option<Proposal>) {
        let Split { text, proposal, ready, .. } = super::split(raw, ended, design, None);
        assert_eq!(ready, None);
        (text, proposal)
    }

    /// A change without a reason.
    fn bare(edit: Edit) -> Change {
        Change { edit, why: String::new() }
    }

    /// Two pieces, a group, a sketch and an arrow.
    fn board() -> Design {
        serde_json::from_value(json!({
            "groups": [{ "id": "g1", "element": "region", "label": "Region", "kind": "Region", "note": "", "group": null }],
            "pieces": [
                { "id": "p1", "element": "links", "label": "Link service", "technology": null, "part": "Service", "note": "", "group": "g1" },
                { "id": "p2", "element": "counts", "label": "Clicks", "technology": "Redis", "part": "Cache", "note": "", "group": "g1" },
            ],
            "drawn": [{ "id": "b1", "element": "cron", "shape": "box", "label": "Cron job", "group": null }],
            "links": [{ "id": "c1", "element": "add", "from": "p1", "to": "p2", "label": "", "heads": "end", "later": true }],
            "selected": [],
        }))
        .unwrap()
    }

    /// What an answer proposes that has these lines in its block. The bracket makes it one whatever the first line is.
    fn proposed(lines: &[&str]) -> Option<Proposal> {
        let raw = format!("So.\n<changes>\n[\n{}\n]\n</changes>", lines.join("\n"));
        let (text, proposal) = split(&raw, Ended::Whole, &board());
        assert_eq!(text, "So.");
        proposal
    }

    /// The same as the screens get it: what the changes do, and how many were dropped.
    fn read(lines: &[&str]) -> (Value, u32) {
        let Proposal { edits, dropped } = proposed(lines).unwrap_or_default();
        (edits.into_iter().map(|change| to_value(change.edit).unwrap()).collect(), dropped)
    }

    fn remove(id: &str) -> String {
        json!({ "do": "remove", "of": id }).to_string()
    }

    #[test]
    fn the_five_forms_are_read_and_have_the_fields_of_the_screens() {
        let lines = [
            r#"{"do":"add","id":"n1","part":"Kafka","kind":"event-log","name":"Click log","group":"g1","near":"p1"}"#,
            r#"{"do":"connect","from":"p1","to":"n1","label":"add click","later":true}"#,
            r#"{"do":"remove","of":"c1"}"#,
            r#"{"do":"rename","of":"g1","name":"Europe"}"#,
            r#"{"do":"swap","of":"p2","part":"Valkey","kind":"cache"}"#,
        ];
        let proposal = proposed(&lines).unwrap();
        assert_eq!(proposal.dropped, 0);
        let whole = lines.map(|line| {
            let mut line: Value = serde_json::from_str(line).unwrap();
            line["why"] = json!("");
            line
        });
        assert_eq!(to_value(&proposal).unwrap(), json!({ "edits": whole, "dropped": 0 }));
        let kept = serde_json::to_string(&proposal).unwrap();
        assert_eq!(serde_json::from_str::<Proposal>(&kept).unwrap(), proposal);
    }

    #[test]
    fn what_may_be_left_out_of_a_line_is_filled_in() {
        let whole = |name: &str| json!({ "do": "add", "id": "n1", "part": "Redis", "kind": name, "name": "", "group": null, "near": null });
        for (line, kind) in [
            (r#"{"do":"add","id":"n1","part":"Redis","kind":"cache"}"#, "cache"),
            (r#"{"do":"add","id":"n1","part":"Redis","kind":"cache","name":null,"group":null,"near":null}"#, "cache"),
            (r#"{"do":"add","id":" n1 ","part":"Redis","kind":"cache","name":"","group":"","near":" ","why":"fast"}"#, "cache"),
            (r#"{"do":"add","id":"n1","part":"Redis"}"#, ""),
        ] {
            assert_eq!(read(&[line]), (json!([whole(kind)]), 0), "{line}");
        }
        assert_eq!(
            read(&[r#"{"do":"connect","from":"p1","to":"p2"}"#, r#"{"do":"swap","of":"p1","part":"Go"}"#]),
            (
                json!([
                    { "do": "connect", "from": "p1", "to": "p2", "label": "", "later": false },
                    { "do": "swap", "of": "p1", "part": "Go", "kind": "" },
                ]),
                0
            )
        );
    }

    #[test]
    fn signs_around_a_line_do_not_matter() {
        let edit = remove("p1");
        for line in [format!("- {edit}"), format!("  {edit},"), format!("[{edit}]"), format!("`{edit}`"), format!("1. {edit}\r")]
        {
            assert_eq!(read(&[&line]), (json!([{ "do": "remove", "of": "p1" }]), 0), "{line}");
        }
        assert_eq!(read(&["```json", "[", &edit, "", "]", "```", "That is all."]).1, 0, "a line without an edit is none");
    }

    #[test]
    fn an_edit_of_an_unknown_form_is_dropped() {
        for wrong in [
            "{",
            "{}",
            "} {",
            r#"{"do":"move","of":"p1"}"#,
            r#"{"of":"p1"}"#,
            r#"{"do":"remove"}"#,
            r#"{"do":"remove","of":7}"#,
            r#"{"do":"remove","of":"p1""#,
            r#"{"do":"rename","of":"p1"}"#,
            r#"{"do":"connect","from":"p1","to":"p2","later":"yes"}"#,
            r#"{"do":"add","id":"n1","kind":"cache"}"#,
            r#"{"do":"add","id":"n1","part":" ","kind":"cache"}"#,
            r#"{"do":"swap","of":"p1","part":"","kind":"cache"}"#,
        ] {
            assert_eq!(read(&[wrong, &remove("p2")]), (json!([{ "do": "remove", "of": "p2" }]), 1), "{wrong}");
        }
    }

    #[test]
    fn an_edit_names_only_what_is_there_or_was_added_before_it() {
        let add = r#"{"do":"add","id":"n1","part":"Redis","kind":"cache"}"#;
        let to_new = r#"{"do":"connect","from":"p1","to":"n1"}"#;
        assert_eq!(proposed(&[add, to_new]).map(|it| (it.edits.len(), it.dropped)), Some((2, 0)));
        let Proposal { edits, dropped } = proposed(&[to_new, add]).unwrap();
        assert_eq!((edits.len(), dropped), (1, 1), "not before it is added");
        assert!(matches!(edits[0].edit, Edit::Add { .. }));

        for wrong in [
            r#"{"do":"connect","from":"p9","to":"p1"}"#,
            r#"{"do":"connect","from":"p1","to":"p9"}"#,
            r#"{"do":"remove","of":"p9"}"#,
            r#"{"do":"rename","of":"p9","name":"a"}"#,
            r#"{"do":"swap","of":"p9","part":"Go","kind":"service"}"#,
            r#"{"do":"add","id":"n1","part":"Go","kind":"service","near":"p9"}"#,
            r#"{"do":"add","id":"n1","part":"Go","kind":"service","near":"n1"}"#,
            r#"{"do":"add","id":"n1","part":"Go","kind":"service","group":"g9"}"#,
        ] {
            assert_eq!(proposed(&[wrong]), Some(Proposal { edits: vec![], dropped: 1 }), "{wrong}");
        }
    }

    /// Otherwise a later change would reach another thing with the same id, which Claude did not mean.
    #[test]
    fn what_names_a_piece_that_was_left_out_goes_too() {
        let add = |id: &str, part: &str| json!({ "do": "add", "id": id, "part": part, "kind": "queue" }).to_string();
        let connect = |from: &str, to: &str| json!({ "do": "connect", "from": from, "to": to }).to_string();
        let left = |lines: &[String]| {
            let Proposal { edits, dropped } = proposed(&lines.iter().map(String::as_str).collect::<Vec<_>>()).unwrap();
            (to_value(&edits).unwrap().as_array().unwrap().iter().map(|edit| edit["do"].clone()).collect::<Vec<_>>(), dropped)
        };
        // Two ways to do it in one answer, each with an `n1` of its own.
        let (first, second) = ([add("n1", "Kafka"), connect("p1", "n1")], [add("n1", "RabbitMQ"), connect("n1", "p2")]);
        assert_eq!(left(&[first.clone(), second].concat()), (vec![json!("add"), json!("connect")], 2));
        // The learner has a `p2` already.
        let rename = json!({ "do": "rename", "of": "p2", "name": "Events" }).to_string();
        let swap = json!({ "do": "swap", "of": "p2", "part": "NATS" }).to_string();
        let near = json!({ "do": "add", "id": "n2", "part": "Go", "near": "p2" }).to_string();
        let named = [connect("p1", "p2"), connect("p2", "p1"), rename, swap, near, remove("p2")];
        assert_eq!(left(&[&[add("p2", "Kafka")][..], &named].concat()), (vec![], 7));
        let inside = json!({ "do": "add", "id": "n2", "part": "Go", "group": "g1" }).to_string();
        assert_eq!(left(&[add("g1", "Kafka"), inside, connect("p1", "p2")]), (vec![json!("connect")], 2));
        // It does not matter why it was left out, as long as its id can be read.
        for lost in [
            r#"{"do":"add","id":" p2 ","kind":"queue"}"#,
            r#"{"do":"create","id":"p2","part":"Kafka"}"#,
            r#"{"do":"add","id":"p2","part":"Kafka","near":"p9"}"#,
        ] {
            assert_eq!(left(&[connect("p1", "p2"), lost.into(), connect("p1", "p2")]), (vec![json!("connect")], 2), "{lost}");
        }
        // Only a new piece gives an id. The others mean something that is there.
        for wrong in [
            r#"{"do":"remove","id":"p2"}"#,
            r#"{"do":"rename","id":"p2","name":"A"}"#,
            r#"{"do":"swap","id":"p2","part":"Go"}"#,
            r#"{"do":"connect","id":"p2","from":"p1"}"#,
        ] {
            let after = json!({ "do": "rename", "of": "p2", "name": "A" }).to_string();
            assert_eq!(left(&[wrong.into(), after]), (vec![json!("rename")], 1), "{wrong}");
        }
        // A piece that comes after all under that id is what the later changes mean.
        let lost = r#"{"do":"add","id":"n1","part":"Go","near":"p9"}"#;
        let again = [lost.into(), connect("p1", "n1"), add("n1", "Go"), connect("p1", "n1")];
        assert_eq!(left(&again), (vec![json!("add"), json!("connect")], 2));
    }

    #[test]
    fn changes_are_counted_one_by_one_and_not_by_the_line() {
        let two = (json!([{ "do": "remove", "of": "p1" }, { "do": "remove", "of": "p2" }]), 0);
        let (p1, p2, p9) = (remove("p1"), remove("p2"), remove("p9"));
        for line in [format!("{p1} {p2}"), format!("[{p1}, {p2}],"), format!("- {p1}{p2}")] {
            assert_eq!(read(&[&line]), two, "{line}");
        }
        assert_eq!(read(&[&format!("[{p9},{p1},{{}},{p9}]"), &p2]), (two.0, 3));
        assert_eq!(read(&[&vec![p1; 14].join(",")]).1, 2, "at most twelve, also on one line");
    }

    #[test]
    fn a_change_may_be_set_out_in_lines() {
        let raw = "<changes>\n{\n \"do\":\"remove\",\n \"of\":\"p1\"\n}\n\nBye.";
        let edits = vec![bare(Edit::Remove { of: "p1".into() })];
        assert_eq!(split(raw, Ended::Whole, &board()), ("Bye.".into(), Some(Proposal { edits, dropped: 0 })));
        let half = "<changes>\n{\n \"do\":\"remove\",\n \"of\":\"p1\"\n\nBye.";
        assert_eq!(split(half, Ended::Whole, &board()), ("Bye.".into(), Some(Proposal { edits: vec![], dropped: 1 })));
        let named = r#"{"do":"rename","of":"p1","name":"a } \" {"}"#.replace(',', ",\n  ");
        assert_eq!(read(&[&named]), (json!([{ "do": "rename", "of": "p1", "name": "a } \" {" }]), 0));
    }

    #[test]
    fn an_id_has_to_be_of_the_kind_that_the_change_is_for() {
        let of = |line: &str| proposed(&[line]).unwrap().edits.len();
        for (line, ids) in [
            (r#"{"do":"add","id":"n1","part":"Go","kind":"service","group":"ID"}"#, &["g1"][..]),
            (r#"{"do":"add","id":"n1","part":"Go","kind":"service","near":"ID"}"#, &["p1", "g1", "b1", "c1"]),
            (r#"{"do":"connect","from":"ID","to":"p2"}"#, &["p1", "g1", "b1"]),
            (r#"{"do":"connect","from":"p2","to":"ID"}"#, &["p1", "g1", "b1"]),
            (r#"{"do":"remove","of":"ID"}"#, &["p1", "b1", "c1"]),
            (r#"{"do":"rename","of":"ID","name":"a"}"#, &["p1", "g1", "b1", "c1"]),
            (r#"{"do":"swap","of":"ID","part":"Go","kind":"service"}"#, &["p1"]),
        ] {
            for id in ["p1", "g1", "b1", "c1"] {
                assert_eq!(of(&line.replace("ID", id)), usize::from(ids.contains(&id)), "{line} with {id}");
            }
            // A new piece is a piece.
            let add = r#"{"do":"add","id":"n7","part":"Go","kind":"service"}"#;
            let with_new = proposed(&[add, &line.replace("ID", "n7")]).unwrap().edits.len();
            assert_eq!(with_new, 1 + usize::from(ids.contains(&"p1")), "{line} with a new piece");
        }
    }

    #[test]
    fn a_new_piece_takes_no_id_that_there_is() {
        let add = |id: &str| json!({ "do": "add", "id": id, "part": "Go", "kind": "service" }).to_string();
        let count = |ids: &[&str]| {
            let lines: Vec<_> = ids.iter().map(|id| add(id)).collect();
            let Proposal { edits, dropped } = proposed(&lines.iter().map(String::as_str).collect::<Vec<_>>()).unwrap();
            (edits.len(), dropped)
        };
        assert_eq!(count(&["n1", "n2", "cache1"]), (3, 0));
        assert_eq!(count(&["n1", "n1"]), (1, 1));
        for wrong in ["p1", "g1", "b1", "c1", "", "1", "n 1", "n-1", "__proto__", "\u{e9}1", &"n".repeat(61)] {
            assert_eq!(count(&[wrong]), (0, 1), "{wrong:?}");
        }
    }

    #[test]
    fn at_most_twelve_changes_count() {
        let rename = |n: usize| json!({ "do": "rename", "of": "p1", "name": format!("{n}") }).to_string();
        let count = |lines: &[String]| {
            let Proposal { edits, dropped } = proposed(&lines.iter().map(String::as_str).collect::<Vec<_>>()).unwrap();
            let last = to_value(edits.last().unwrap()).unwrap()["name"].as_str().unwrap().to_owned();
            (edits.len(), dropped, last)
        };
        let lines: Vec<_> = (1..=14).map(rename).collect();
        assert_eq!(count(&lines[..12]), (12, 0, "12".into()));
        assert_eq!(count(&lines[..13]), (12, 1, "12".into()));
        assert_eq!(count(&lines), (12, 2, "12".into()));
        // One that was left out takes no place.
        assert_eq!(count(&[vec![remove("p9")], lines[..13].to_vec()].concat()), (12, 2, "12".into()));

        // All blocks of an answer count together, in their order.
        let block = |lines: &[String]| format!("<changes>\n{}\n</changes>", lines.join("\n"));
        let raw = format!("a\n{}\nb\n{}\nc", block(&lines[..7]), block(&lines[7..]));
        let (text, proposal) = split(&raw, Ended::Whole, &board());
        let Proposal { edits, dropped } = proposal.unwrap();
        assert_eq!((text.as_str(), edits.len(), dropped), ("a\n\nb\n\nc", 12, 2));
        let names: Vec<_> = edits.iter().map(|edit| to_value(edit).unwrap()["name"].clone()).collect();
        assert_eq!(names, (1..=12).map(|n| json!(n.to_string())).collect::<Vec<_>>());
    }

    #[test]
    fn words_are_one_short_line() {
        let of = |typed: &str| {
            let add = json!({ "do": "add", "id": "n1", "part": typed, "kind": typed, "name": typed }).to_string();
            let connect = json!({ "do": "connect", "from": "p1", "to": "n1", "label": typed }).to_string();
            let edits = proposed(&[&add, &connect]).unwrap().edits;
            let [add, connect] = edits.as_slice() else { panic!("{edits:?}") };
            let Edit::Add { part, kind, name, .. } = &add.edit else { panic!("{add:?}") };
            let Edit::Connect { label, .. } = &connect.edit else { panic!("{connect:?}") };
            assert!([kind, name, label].into_iter().all(|each| each == part), "{edits:?}");
            part.clone()
        };
        assert_eq!(of("  Hot\n\tlinks\u{0}\u{1b}\u{2028} here\u{85}"), "Hot links here");
        assert_eq!(of(&"\u{e9}".repeat(61)), "\u{e9}".repeat(60));
        assert_eq!(of(&format!("{} b", "a".repeat(59))), "a".repeat(59));
        // The rules ask for a link wherever something on the board is named.
        assert_eq!(of("read [[p2|Clicks]] first"), "read Clicks first");
        assert_eq!(of("a \"b\" </changes> <c>"), "a \"b\" </changes> <c>");
    }

    /// What a solution proposes that has these lines in its block.
    fn solved(lines: &[&str]) -> Proposal {
        proposed_about(lines, Some((4, Aim::Solve)))
    }

    /// What an answer about this proposes that has these lines in its block.
    fn proposed_about(lines: &[&str], about: Option<(u8, Aim)>) -> Proposal {
        super::split(&format!("<changes>\n{}\n</changes>", lines.join("\n")), Ended::Whole, &board(), about).proposal.unwrap()
    }

    /// A drawn stage lost most of its arrows at the limit of a question: the pieces had taken the places.
    #[test]
    fn a_solution_of_a_drawn_stage_comes_through_whole() {
        let add = |n: usize| json!({ "do": "add", "id": format!("n{n}"), "part": "Redis", "kind": "cache" }).to_string();
        let connect =
            |from: usize, to: usize| json!({ "do": "connect", "from": format!("n{from}"), "to": format!("n{to}") }).to_string();
        let pieces = (1..=9).map(add);
        let arrows = (1..=8).map(|n| connect(n, n + 1)).chain((1..=3).map(|n| connect(n, n + 4)));
        let design: Vec<String> = pieces.chain(arrows).collect();
        let long: Vec<String> = (1..=41).map(|n| json!({ "do": "write", "text": n.to_string() }).to_string()).collect();
        let names: Vec<String> =
            (1..=41).map(|n| json!({ "do": "rename", "of": "p1", "name": n.to_string() }).to_string()).collect();
        let count = |lines: &[String], about| {
            let lines: Vec<_> = lines.iter().map(String::as_str).collect();
            let Proposal { edits, dropped } = proposed_about(&lines, about);
            (edits.len(), dropped)
        };
        for stage in 5..=8 {
            let about = Some((stage, Aim::Solve));
            assert_eq!(count(&design, about), (20, 0), "{stage}");
            assert_eq!(count(&long[..40], about), (40, 0), "{stage}");
            assert_eq!(count(&long, about), (40, 1), "{stage}");
        }
        // A written stage has lines only, and a question is no solution.
        for stage in [1, 2, 3, 4, 9] {
            assert_eq!(count(&long, Some((stage, Aim::Solve))), (12, 29), "{stage}");
        }
        for about in [None, Some((6, Aim::Ask))] {
            assert_eq!(count(&names, about), (12, 29), "{about:?}");
        }
    }

    /// The remarks beside the pieces of a solution, as the screens get them after its other changes, and how many were dropped.
    fn remarks(lines: &[&str], about: Option<(u8, Aim)>) -> (Value, u32) {
        let Proposal { edits, dropped } = proposed_about(lines, about);
        let edits = edits.into_iter().map(|change| to_value(change).unwrap()).filter(|change| change["do"] == "comment");
        (edits.collect(), dropped)
    }

    #[test]
    fn a_drawn_solution_has_at_most_four_short_comments_and_the_rest_goes_without_a_word() {
        let add = |n: usize| json!({ "do": "add", "id": format!("n{n}"), "part": "Redis", "kind": "cache" }).to_string();
        let comment = |of: &str, text: &str| json!({ "do": "comment", "of": of, "text": text }).to_string();
        let given = |of: &str, text: &str| json!({ "do": "comment", "of": of, "text": text, "why": "" });
        let pieces: Vec<String> = (1..=6).map(add).collect();
        let of = |comments: &[String]| {
            let lines: Vec<_> = pieces.iter().chain(comments).map(String::as_str).collect();
            remarks(&lines, Some((6, Aim::Solve)))
        };
        let five: Vec<_> = (1..=5).map(|n| comment(&format!("n{n}"), "keeps no data itself")).collect();
        let four: Value = (1..=4).map(|n| given(&format!("n{n}"), "keeps no data itself")).collect();
        assert_eq!(of(&five), (four, 0));

        let eight = "one two three four five six seven eight";
        let fine = json!([given("n1", eight)]);
        // One word too many, letters without end, no words, and pieces, groups and arrows that are not meant.
        let wrong = [
            comment("n2", &format!("{eight} nine")),
            comment("n2", &"a".repeat(81)),
            comment("n2", " \n"),
            comment("n9", "is not there"),
            comment("g1", "a group"),
            comment("c1", "an arrow"),
            comment("b1", "drawn by hand"),
            r#"{"do":"comment","of":"n2"}"#.into(),
            // One piece has one.
            comment("n1", "a second one"),
        ];
        assert_eq!(of(&[&[comment("n1", eight)], &wrong[..]].concat()), (fine, 0));
        // A reason of its own is not kept, and the words are plain ones on one line.
        let odd = r#"{"do":"comment","of":"p1","text":" keeps [[p2|the counts]]\n </changes>","why":"because"}"#;
        assert_eq!(of(&[odd.into()]), (json!([given("p1", "keeps the counts </changes>")]), 0));
    }

    /// They go with the pieces, and take the place of none.
    #[test]
    fn comments_come_after_the_changes_and_take_no_place_of_theirs() {
        let mut lines = vec![r#"{"do":"comment","of":"p1","text":"keeps no data itself"}"#.to_owned()];
        lines.extend((1..=40).map(|n| json!({ "do": "write", "text": n.to_string() }).to_string()));
        lines.push(r#"{"do":"comment","of":"p2","text":"may lose a click"}"#.into());
        let lines: Vec<_> = lines.iter().map(String::as_str).collect();
        let Proposal { edits, dropped } = proposed_about(&lines, Some((6, Aim::Solve)));
        assert_eq!((edits.len(), dropped), (42, 0));
        let forms: Vec<_> = edits.iter().map(|change| to_value(change).unwrap()["do"].clone()).collect();
        assert_eq!(forms.iter().position(|form| form == "comment"), Some(40));
    }

    #[test]
    fn a_comment_belongs_to_a_drawn_solution_and_never_comes_alone() {
        let lines =
            [r#"{"do":"rename","of":"p1","name":"Links"}"#, r#"{"do":"comment","of":"p1","text":"keeps no data itself"}"#];
        for about in [None, Some((6, Aim::Ask)), Some((3, Aim::Solve))] {
            assert_eq!(remarks(&lines, about), (json!([]), 0), "{about:?}");
        }
        let alone = format!("<changes>\n{}\n</changes>", lines[1]);
        assert_eq!(super::split(&alone, Ended::Whole, &board(), Some((6, Aim::Solve))).proposal, None);
    }

    #[test]
    fn a_change_keeps_its_reason() {
        let why = |typed: Value| {
            let Proposal { edits, dropped } =
                proposed(&[&json!({ "do": "remove", "of": "p1", "why": typed }).to_string()]).unwrap();
            assert_eq!((edits.len(), dropped), (1, 0), "{typed}: a reason is worth less than its change");
            assert_eq!(edits[0].edit, Edit::Remove { of: "p1".into() });
            edits[0].why.clone()
        };
        assert_eq!(why(json!("  It is slow.\n\tAnd [[p2|Clicks]] has\u{2028} it all. ")), "It is slow. And Clicks has it all.");
        assert_eq!(why(json!("\u{e9}".repeat(300))), "\u{e9}".repeat(300));
        assert_eq!(why(json!("\u{e9}".repeat(301))), format!("{}...", "\u{e9}".repeat(297)));
        assert_eq!(why(json!("It is. ".repeat(50))), format!("{}It...", "It is. ".repeat(42)));
        for none in [json!(""), json!(" \n"), json!(null), json!(7), json!(["It is slow."])] {
            assert_eq!(why(none.clone()), "", "{none}");
        }
        let kept = to_value(proposed(&[r#"{"do":"remove","of":"p1","why":"It is slow."}"#]).unwrap()).unwrap();
        assert_eq!(kept, json!({ "edits": [{ "do": "remove", "of": "p1", "why": "It is slow." }], "dropped": 0 }));
        assert_eq!(to_value(serde_json::from_value::<Proposal>(kept.clone()).unwrap()).unwrap(), kept);
    }

    /// Claude forgets to escape one now and then, and the plan has paid for the change.
    #[test]
    fn a_quotation_mark_in_a_reason_takes_nothing_away() {
        let add = |why: &str| format!(r#"{{"do":"add","id":"n1","part":"Kafka","kind":"event-log","near":"p1","why":"{why}"}}"#);
        let connect = r#"{"do":"connect","from":"p1","to":"n1","why":"It is needed."}"#;
        for (typed, why) in [
            (r#"A 5" disk."#, r#"A 5" disk."#),
            (r#"The "hot" links."#, r#"The "hot" links."#),
            (r#""Hot" links"#, r#""Hot" links"#),
            (r#"They are "hot""#, r#"They are "hot""#),
            (r#"A \"5\" disk", or 6" of them \\"#, r#"A "5" disk", or 6" of them \"#),
            (r#"Use "{id}" and "[x]"."#, r#"Use "{id}" and "[x]"."#),
            // What else is wrong with it costs the reason only.
            (r#"C:\data"#, ""),
            ("A\ttab", ""),
        ] {
            let Proposal { edits, dropped } = solved(&[&add(typed), connect]);
            assert_eq!((edits.len(), dropped), (2, 0), "{typed}: {edits:?}");
            let Change { edit: Edit::Add { id, part, near, .. }, why: said } = &edits[0] else { panic!("{edits:?}") };
            assert_eq!((id.as_str(), part.as_str(), near.as_deref(), said.as_str()), ("n1", "Kafka", Some("p1"), why), "{typed}");
            assert_eq!(edits[1].why, "It is needed.");
        }
        // On several lines too, and as the last thing in the block.
        let Proposal { edits, dropped } =
            solved(&["{", r#"  "do": "remove","#, r#"  "of": "p1","#, r#"  "why" : "A 5" disk.""#, "}"]);
        assert_eq!((edits, dropped), (vec![Change { edit: Edit::Remove { of: "p1".into() }, why: r#"A 5" disk."#.into() }], 0));
    }

    /// A change that is lost is told to the learner. A wrong one would look like what Claude meant.
    #[test]
    fn a_line_is_read_without_its_reason_only_when_all_else_is_clear() {
        for unclear in [
            // The quotation mark is in another text.
            r#"{"do":"rename","of":"p1","name":"The 5" disk","why":"It is one."}"#,
            r#"{"do":"rename","of":"p1","name":"The "hot" links","why":"They are."}"#,
            r#"{"do":"rename","of":"p1","name":"The "why" log","why":"It has reasons."}"#,
            r#"{"do":"rename","of":"p1","name":"The 5" disk","why":"A 5" disk."}"#,
            // `why` is a word in another text, and no field.
            r#"{"do":"write","text":"Ask yourself "why": it is slow"}"#,
            r#"{"do":"write","text":"Ask, "why": "it" is slow"}"#,
            r#"{"do":"write","text":"The \"why\": a 5" disk","kind":"x"}"#,
            // Something else comes after the reason, which may be what counts.
            r#"{"do":"connect","from":"p1","to":"p2","why":"A 5" disk.","later":true}"#,
            r#"{"do":"add","id":"n1","part":"Redis","why":"A 5" disk.","group":"g1"}"#,
            r#"{"do":"add","id":"n1","part":"Redis","why":"A 5" disk.", "group" : "g1"}"#,
            r#"{"why":"A 5" disk.","do":"remove","of":"p1"}"#,
            r#"{"do":"remove","of":"p1","why":"A 5" disk."},{"do":"remove","of":"p2","why":"So."}"#,
            // Two reasons, no reason, or one that has no end.
            r#"{"do":"remove","of":"p1","why":"A 5" disk.","why":"So."}"#,
            r#"{"do":"remove","of":"p1","why":A 5" disk.}"#,
            r#"{"do":"remove","of":"p1","why":"A 5" disk.}"#,
            r#"{"do":"remove","of":"p1","x":{"why":"A 5" disk."}}"#,
        ] {
            assert_eq!(solved(&[unclear]), Proposal { edits: vec![], dropped: 1 }, "{unclear}");
        }
        // A reason that is escaped as it should be is read as it always was, whatever stands in it.
        let right = r#"{"do":"rename","of":"p1","name":"The \"why\": log","why":"Not \"later\": \"now\"."}"#;
        let edit = Edit::Rename { of: "p1".into(), name: r#"The "why": log"#.into() };
        assert_eq!(solved(&[right]), Proposal { edits: vec![Change { edit, why: r#"Not "later": "now"."#.into() }], dropped: 0 });
    }

    #[test]
    fn a_line_for_the_document_is_one_line_of_words() {
        let of = |typed: &str| {
            let Proposal { edits, dropped } = solved(&[&json!({ "do": "write", "text": typed, "why": "Why" }).to_string()]);
            let edits: Vec<_> =
                edits.iter().map(|change| to_value(change).unwrap()["text"].as_str().unwrap().to_owned()).collect();
            (edits.concat(), dropped)
        };
        assert_eq!(of("  Reads:\n40 a second, from [[p2|Clicks]]\u{0} "), ("Reads: 40 a second, from Clicks".into(), 0));
        assert_eq!(of(&"\u{e9}".repeat(500)), ("\u{e9}".repeat(500), 0));
        // One that is too long says so, and ends after a whole word.
        for (word, fit) in [("four ", 99), ("sixth, ", 71), ("a ", 249)] {
            let kept = format!("{}...", word.repeat(fit).trim_end());
            assert_eq!(of(&word.repeat(300)), (kept.clone(), 0), "{word}");
            assert!(kept.chars().count() <= 500 && kept.chars().count() + word.len() > 500, "{word}");
        }
        assert_eq!(of(&"\u{e9}".repeat(501)), (format!("{}...", "\u{e9}".repeat(497)), 0));
        // Where the last space is far from the end, the cut goes through what follows it, and not all of that is lost.
        for (before, sign) in [("Reads: ", "\u{8aad}"), ("See ", "x")] {
            let kept = |limit: usize| format!("{before}{}...", sign.repeat(limit - 3 - before.len()));
            let long = format!("{before}{} for it", sign.repeat(620));
            assert_eq!(of(&long), (kept(500), 0), "{before}");
            let reason = json!({ "do": "write", "text": "Reads", "why": long }).to_string();
            assert_eq!(solved(&[&reason]).edits[0].why, kept(300), "{before}");
        }
        assert_eq!((of(" \n"), of("")), ((String::new(), 1), (String::new(), 1)), "nothing to write");
        assert_eq!(solved(&[r#"{"do":"write"}"#, r#"{"do":"write","text":7}"#]), Proposal { edits: vec![], dropped: 2 });
        // It is about nothing on the board, and an id in it that is not asked for means no new piece.
        let rename = r#"{"do":"rename","of":"p1","name":"Links"}"#;
        let Proposal { edits, dropped } = solved(&[r#"{"do":"write","id":"p1","text":""}"#, rename]);
        assert_eq!((edits.len(), dropped), (1, 1));
        assert_eq!(Edit::Write { text: "p1".into() }.named().count(), 0);
        // It counts among the twelve.
        let line = r#"{"do":"write","text":"Reads: 40 a second"}"#;
        let Proposal { edits, dropped } = solved(&[&[line; 12][..], &[rename]].concat());
        assert_eq!((edits.len(), dropped), (12, 1));
    }

    #[test]
    fn an_answer_without_a_change_has_no_proposal() {
        for raw in
            ["", "Use a cache.", "`<changes>` holds them.", "So.\n<changes>\n</changes>", "So.\n<changes>\nNothing.\n</changes>"]
        {
            assert_eq!(split(raw, Ended::Whole, &board()).1, None, "{raw}");
        }
    }

    #[test]
    fn changes_that_are_all_left_out_are_still_told() {
        assert_eq!(proposed(&[&remove("p9"), &remove("g1")]), Some(Proposal { edits: vec![], dropped: 2 }));
    }

    #[test]
    fn an_answer_cut_in_a_block_counts_its_whole_lines() {
        let whole = remove("p1");
        for half in ["", "{\"do\":\"rem", "{\"do\":\"remove\",\"of\":\"p2\"", "</chan"] {
            let raw = format!("So.\n\n```\n<changes>\n{whole}\n{half}");
            let (text, proposal) = split(&raw, Ended::Cut, &board());
            assert_eq!(text, "So.");
            assert_eq!(proposal, Some(Proposal { edits: vec![bare(Edit::Remove { of: "p1".into() })], dropped: 0 }), "{half}");
        }
        // Its last line may be whole without the line break after it.
        let raw = format!("<changes>\n{whole}\n{}", remove("p2"));
        assert_eq!(split(&raw, Ended::Cut, &board()).1.unwrap().edits.len(), 2);
        assert_eq!(split("So.\n<changes>\n{\"do\":", Ended::Cut, &board()), ("So.".into(), None));
        // A whole answer that forgot the end of its block meant what stands there.
        let raw = format!("<changes>\n{whole}\n{{\"do\":\"rem");
        assert_eq!(split(&raw, Ended::Whole, &board()).1.map(|it| (it.edits.len(), it.dropped)), Some((1, 1)));
    }

    #[test]
    fn a_stopped_answer_proposes_nothing() {
        let block = format!("So.\n<changes>\n{}\n{}", remove("p1"), remove("p9"));
        for raw in [block.clone(), format!("{block}\n</changes>"), "So.\n<chan".into()] {
            let (text, proposal) = split(&raw, Ended::Stopped, &board());
            assert_eq!((text.trim_end(), proposal), ("So.", None), "{raw}");
        }
    }

    #[test]
    fn an_edit_tells_what_it_is_about() {
        let lines = [
            r#"{"do":"add","id":"n1","part":"Go","kind":"service","group":"g1","near":"b1"}"#,
            r#"{"do":"connect","from":"n1","to":"p2"}"#,
            r#"{"do":"remove","of":"c1"}"#,
            r#"{"do":"rename","of":"g1","name":"a"}"#,
            r#"{"do":"swap","of":"p1","part":"Go","kind":"service"}"#,
        ];
        let edits = proposed(&lines).unwrap().edits;
        let named: Vec<_> = edits.iter().map(|change| change.edit.named().collect::<Vec<_>>()).collect();
        assert_eq!(named, [vec!["g1", "b1"], vec!["n1", "p2"], vec!["c1"], vec!["g1"], vec!["p1"]]);
    }
}
