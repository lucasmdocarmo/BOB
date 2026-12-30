//! The steps by which Claude teaches a stage. It writes them at the end of its answer, in the block that has the changes in any
//! other one, each a line of JSON with `"do":"step"`. The library keeps them by board and stage in a table of their own, so they
//! are asked for once and played as often as the learner likes, also when the chat is cleared.

use rusqlite::{OptionalExtension, Transaction, params};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::proposal::sentences;
use crate::{Db, Design, Error, Result};

/// The fewest good steps that make a lesson, and the most that one has. The rules for Claude ask for 4 at least.
const FEWEST: usize = 2;
pub(crate) const MOST: usize = 8;
/// The most characters of each text of a step. The rules are written with these numbers, and with those of a scene.
pub(crate) const TITLE_LIMIT: usize = 80;
pub(crate) const WHAT_LIMIT: usize = 400;
pub(crate) const WHY_LIMIT: usize = 300;
pub(crate) const THEORY_LIMIT: usize = 200;
pub(crate) const IF_NOT_LIMIT: usize = 300;
/// The most characters of each text in a scene, and the most things, fields of a thing, and lines.
pub(crate) const SCENE_TEXT_LIMIT: usize = 60;
pub(crate) const SCENE_LIMIT: usize = 6;

/// One step. Of its texts only `title` and `what` are never empty.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Step {
    pub title: String,
    /// What happens, why it is so here, and one line of theory.
    pub what: String,
    pub why: String,
    pub theory: String,
    /// What would go wrong without it, or what else could be taken.
    pub if_not: String,
    /// The elements on the canvas that it is about, by their own ids. A dot travels along the first connection among them.
    pub show: Vec<String>,
    /// What the window draws, for a stage without a drawing.
    pub scene: Option<Scene>,
}

/// What the window draws of a step.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "is", rename_all = "snake_case")]
pub enum Scene {
    /// Cards with their fields, and how two of them belong together. `link` can name one that has no card.
    Things { things: Vec<Thing>, link: Option<Tie> },
    /// A call and its answer, which is empty where Claude gave none.
    Call {
        from: String,
        to: String,
        asks: String,
        #[serde(default)]
        gets: String,
    },
    /// One step between two participants.
    Flow {
        from: String,
        to: String,
        #[serde(default)]
        words: String,
    },
    /// Text or a sum that builds up line by line.
    Lines { lines: Vec<String> },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Thing {
    pub name: String,
    #[serde(default)]
    pub fields: Vec<String>,
}

/// How one thing of a scene belongs to another.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Tie {
    pub from: String,
    pub to: String,
    #[serde(default)]
    pub words: String,
}

/// The steps that the library has for a stage of an attempt.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Teaching {
    pub stage: u8,
    /// Stands for the work that was taught, as the screen made it. So the screen can tell whether anything has changed since.
    pub print: Option<String>,
    pub steps: Vec<Step>,
    pub made_at: i64,
}

/// The step that these fields of a line say, or nothing without a title or what happens. Only a stage that `is_drawn` shows
/// something on the board, and only what is in `design`, the board that was sent.
pub(crate) fn step(mut fields: Map<String, Value>, design: &Design, is_drawn: bool) -> Option<Step> {
    let text =
        |name: &str, limit| fields.get(name).and_then(Value::as_str).map(|text| sentences(text, limit)).unwrap_or_default();
    let step = Step {
        title: text("title", TITLE_LIMIT),
        what: text("what", WHAT_LIMIT),
        why: text("why", WHY_LIMIT),
        theory: text("theory", THEORY_LIMIT),
        if_not: text("if_not", IF_NOT_LIMIT),
        show: if is_drawn { shown(fields.get("show"), design) } else { Vec::new() },
        scene: fields.remove("scene").and_then(Scene::read),
    };
    (!step.title.is_empty() && !step.what.is_empty()).then_some(step)
}

/// The steps of a whole answer as a lesson: none when there are too few, and the first ones when there are too many.
pub(crate) fn lesson(mut steps: Vec<Step>) -> Vec<Step> {
    if steps.len() < FEWEST {
        return Vec::new();
    }
    steps.truncate(MOST);
    steps
}

/// The elements behind these ids of the design, each once.
fn shown(ids: Option<&Value>, design: &Design) -> Vec<String> {
    let mut elements: Vec<String> = Vec::new();
    for id in ids.and_then(Value::as_array).into_iter().flatten().filter_map(Value::as_str) {
        if let Some(element) = design.element(id.trim())
            && !elements.iter().any(|known| known == element)
        {
            elements.push(element.to_owned());
        }
    }
    elements
}

/// A short text of a scene.
fn short(text: &str) -> String {
    sentences(text, SCENE_TEXT_LIMIT)
}

/// Makes texts of the numbers in a scene and takes out what is `null`: such a fault is not worth the scene.
fn tidy(value: &mut Value) {
    match value {
        Value::Object(fields) => {
            fields.retain(|_, value| !value.is_null());
            fields.values_mut().for_each(tidy);
        }
        Value::Array(values) => {
            values.retain(|value| !value.is_null());
            values.iter_mut().for_each(tidy);
        }
        Value::Number(_) | Value::Bool(_) => *value = Value::String(value.to_string()),
        Value::String(_) | Value::Null => {}
    }
}

/// The first of these texts that say something.
fn few(texts: &[String]) -> Vec<String> {
    texts.iter().map(|text| short(text)).filter(|text| !text.is_empty()).take(SCENE_LIMIT).collect()
}

impl Scene {
    /// The scene that Claude wrote, within its limits. Nothing when it has another form, or lacks what it is about.
    fn read(mut scene: Value) -> Option<Self> {
        tidy(&mut scene);
        let is_said = |texts: &[&String]| texts.iter().all(|text| !text.is_empty());
        let (scene, is_whole) = match serde_json::from_value(scene).ok()? {
            Self::Things { things, link } => {
                let cards = things.iter().map(|Thing { name, fields }| Thing { name: short(name), fields: few(fields) });
                let things: Vec<_> = cards.filter(|thing| !thing.name.is_empty()).take(SCENE_LIMIT).collect();
                let link = link.map(|Tie { from, to, words }| Tie { from: short(&from), to: short(&to), words: short(&words) });
                let is_whole = !things.is_empty();
                (Self::Things { things, link: link.filter(|link| is_said(&[&link.from, &link.to])) }, is_whole)
            }
            Self::Call { from, to, asks, gets } => {
                let [from, to, asks, gets] = [from, to, asks, gets].map(|text| short(&text));
                let is_whole = is_said(&[&from, &to, &asks]);
                (Self::Call { from, to, asks, gets }, is_whole)
            }
            Self::Flow { from, to, words } => {
                let [from, to, words] = [from, to, words].map(|text| short(&text));
                let is_whole = is_said(&[&from, &to]);
                (Self::Flow { from, to, words }, is_whole)
            }
            Self::Lines { lines } => {
                let lines = few(&lines);
                let is_whole = !lines.is_empty();
                (Self::Lines { lines }, is_whole)
            }
        };
        is_whole.then_some(scene)
    }
}

/// Keeps the steps of a stage in place of those that it had.
pub(crate) fn keep(tx: &Transaction<'_>, board_id: &str, stage: u8, print: Option<&str>, steps: &[Step], now: i64) -> Result<()> {
    let steps = serde_json::to_string(steps).map_err(|why| Error::Invalid(format!("BOB could not keep these steps: {why}")))?;
    tx.execute(
        "INSERT OR REPLACE INTO teachings (board_id, stage, print, steps, made_at) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![board_id, stage, print, steps, now],
    )?;
    Ok(())
}

impl Db {
    /// The steps that were kept for a stage of a board. Nothing when there are none, also for a board that is not there, and
    /// when they cannot be read: then the learner can ask for new ones.
    ///
    /// # Errors
    ///
    /// [`Error::Db`] when the library cannot be read.
    pub fn teaching(&self, board_id: &str, stage: u8) -> Result<Option<Teaching>> {
        let sql = "SELECT print, steps, made_at FROM teachings WHERE board_id = ?1 AND stage = ?2";
        let kept = self
            .conn
            .query_row(sql, params![board_id, stage], |row| Ok((row.get(0)?, row.get::<_, String>(1)?, row.get(2)?)))
            .optional()?;
        Ok(kept.and_then(|(print, steps, made_at)| {
            let steps: Vec<Step> = serde_json::from_str(&steps).ok()?;
            (!steps.is_empty()).then_some(Teaching { stage, print, steps, made_at })
        }))
    }
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;
    use crate::saving::drawing::library;
    use crate::{Aim, Ended, NewAnswer, Role, answered};

    const DRAWN: &str = include_str!("../tests/stand-in/teach.jsonl");
    const WRITTEN: &str = include_str!("../tests/stand-in/teach-written.jsonl");

    /// Two pieces in a group, and an arrow between them.
    fn board() -> Design {
        let piece = |id: &str, element: &str| json!({ "id": id, "element": element, "label": id, "technology": null, "part": "Cache", "note": "", "group": "g1" });
        serde_json::from_value(json!({
            "groups": [{ "id": "g1", "element": "region", "label": "EU", "kind": "Region", "note": "", "group": null }],
            "pieces": [piece("p1", "links"), piece("p2", "counts")],
            "drawn": [],
            "links": [{ "id": "c1", "element": "add", "from": "p1", "to": "p2", "label": "", "heads": "end", "later": false }],
            "selected": [],
        }))
        .unwrap()
    }

    /// The whole text of a recorded answer.
    fn recorded(answer: &str) -> String {
        let result: Value = serde_json::from_str(answer.lines().last().unwrap()).unwrap();
        result["result"].as_str().unwrap().to_owned()
    }

    fn block(lines: &[Value]) -> String {
        let lines: Vec<_> = lines.iter().map(Value::to_string).collect();
        format!("Look.\n\n<changes>\n{}\n</changes>", lines.join("\n"))
    }

    fn line(title: &str) -> Value {
        json!({ "do": "step", "title": title, "what": "It is read.", "why": "Because.", "theory": "A cache.", "if_not": "Slow." })
    }

    /// A step with one field more, or with another value in it.
    fn with(field: &str, value: impl Into<Value>) -> Value {
        let mut line = line("First");
        line[field] = value.into();
        line
    }

    fn taught(lines: &[Value], stage: u8) -> Vec<Step> {
        let NewAnswer { steps, text, proposal, .. } = answered(&block(lines), Ended::Whole, &board(), Some((stage, Aim::Teach)));
        assert_eq!((text.as_str(), proposal), ("Look.", None));
        steps
    }

    /// The step of this line, which needs a second one beside it to be read.
    fn one(line: Value, stage: u8) -> Step {
        taught(&[line, self::line("Second")], stage).swap_remove(0)
    }

    fn scene(scene: Value) -> Option<Value> {
        one(with("scene", scene), 3).scene.map(|scene| json!(scene))
    }

    #[test]
    fn a_step_is_read_with_all_that_it_says() {
        let mut whole = with("show", json!(["p1", "p2", "c1"]));
        whole["scene"] = json!({ "is": "flow", "from": "Client", "to": "Gateway", "words": "Is chunk 7 missing?" });
        let step = one(whole.clone(), 6);
        whole["show"] = json!(["links", "counts", "add"]);
        whole.as_object_mut().unwrap().remove("do");
        assert_eq!(json!(step), whole, "with the elements' own ids, in their order");
        assert_eq!(serde_json::from_value::<Step>(whole).unwrap(), step, "as the library reads it");
    }

    #[test]
    fn each_text_has_its_limit_and_a_title_and_what_happens_are_needed() {
        let long = "\u{e9}".repeat(500);
        for (field, limit) in [("title", 80), ("what", 400), ("why", 300), ("theory", 200), ("if_not", 300)] {
            let step = json!(one(with(field, long.as_str()), 1));
            let text = step[field].as_str().unwrap();
            assert_eq!((text.chars().count(), text.ends_with("...")), (limit, true), "{field}");
            let exact = "a".repeat(limit);
            assert_eq!(json!(one(with(field, exact.as_str()), 1))[field], exact.as_str(), "{field}");
            // A text stands outside of the chat, so there are neither links nor lines in it.
            let step = json!(one(with(field, " The [[p1|link service]]\n answers. "), 6));
            assert_eq!(step[field], "The link service answers.", "{field}");

            for nothing in [json!(""), json!(" \n"), Value::Null, json!(7)] {
                let steps = taught(&[with(field, nothing.clone()), line("Second"), line("Third")], 1);
                let is_needed = matches!(field, "title" | "what");
                assert_eq!(steps.len(), if is_needed { 2 } else { 3 }, "{field} {nothing}");
                assert!(is_needed || json!(steps[0])[field] == "", "{field} {nothing}");
            }
        }
    }

    #[test]
    fn one_step_is_no_lesson_and_more_than_eight_are_too_many() {
        let lines = |count: usize| (1..=count).map(|number| line(&format!("Step {number}"))).collect::<Vec<_>>();
        for (given, kept) in [(0, 0), (1, 0), (2, 2), (4, 4), (8, 8), (9, 8), (20, 8)] {
            let steps = taught(&lines(given), 6);
            assert_eq!(steps.len(), kept, "{given}");
            assert!(steps.iter().zip(1..).all(|(step, number)| step.title == format!("Step {number}")), "{given}");
        }
        // What is no good step does not count, also not towards the most.
        let mut mixed = vec![json!({ "do": "step", "title": "Nothing happens" }), json!({ "do": "remove", "of": "p1" })];
        mixed.extend(lines(1));
        assert_eq!(taught(&mixed, 6), []);
        mixed.extend(lines(8));
        assert_eq!(taught(&mixed, 6).len(), 8);
    }

    #[test]
    fn a_step_shows_only_what_is_in_the_design() {
        let show = |show: Value, stage| one(with("show", show), stage).show;
        assert_eq!(show(json!(["p9", "c1", " p1 ", "links", "c1", 7, null, "", "g1"]), 6), ["add", "links", "region"]);
        assert_eq!(show(json!(["p9"]), 6), [""; 0]);
        for nothing in [json!("p1"), json!({ "p1": true }), Value::Null] {
            assert_eq!(show(nothing.clone(), 6), [""; 0], "{nothing}");
        }
        for stage in 1..=9 {
            let shown = if (5..=8).contains(&stage) { vec!["links"] } else { vec![] };
            assert_eq!(show(json!(["p1"]), stage), shown, "{stage}");
        }
    }

    #[test]
    fn each_kind_of_scene_is_read() {
        for whole in [
            json!({ "is": "things", "things": [{ "name": "File", "fields": ["id", "owner"] }, { "name": "Version", "fields": [] }],
                    "link": { "from": "File", "to": "Version", "words": "has many" } }),
            json!({ "is": "things", "things": [{ "name": "File", "fields": ["id"] }], "link": null }),
            json!({ "is": "call", "from": "Client", "to": "Server", "asks": "POST /uploads", "gets": "201, upload id" }),
            json!({ "is": "flow", "from": "Client", "to": "Gateway", "words": "Is chunk 7 missing?" }),
            json!({ "is": "lines", "lines": ["100 M changes a day", "/ 86,400 s", "= 1,160 a second"] }),
        ] {
            assert_eq!(scene(whole.clone()), Some(whole));
        }
        // What does not matter may be left out.
        assert_eq!(
            scene(json!({ "is": "things", "things": [{ "name": "File" }] })),
            Some(json!({ "is": "things", "things": [{ "name": "File", "fields": [] }], "link": null }))
        );
        assert_eq!(
            scene(json!({ "is": "call", "from": "Client", "to": "Server", "asks": "DELETE /files/7", "gets": null })),
            Some(json!({ "is": "call", "from": "Client", "to": "Server", "asks": "DELETE /files/7", "gets": "" }))
        );
    }

    #[test]
    fn a_scene_keeps_its_limits() {
        let (long, cut) = ("\u{e9}".repeat(61), format!("{}...", "\u{e9}".repeat(57)));
        let thing = json!({ "name": long, "fields": vec![long.as_str(); 7] });
        let link = |words: &str| json!({ "from": words, "to": words, "words": words });
        assert_eq!(
            scene(json!({ "is": "things", "things": vec![thing; 7], "link": link(&long) })),
            Some(
                json!({ "is": "things", "things": vec![json!({ "name": cut, "fields": vec![cut.as_str(); 6] }); 6], "link": link(&cut) })
            )
        );
        assert_eq!(
            scene(json!({ "is": "lines", "lines": vec![long.as_str(); 7] })),
            Some(json!({ "is": "lines", "lines": vec![cut.as_str(); 6] }))
        );
        assert_eq!(
            scene(json!({ "is": "call", "from": long, "to": long, "asks": long, "gets": long })),
            Some(json!({ "is": "call", "from": cut, "to": cut, "asks": cut, "gets": cut }))
        );
        assert_eq!(
            scene(json!({ "is": "flow", "from": long, "to": long, "words": long })),
            Some(json!({ "is": "flow", "from": cut, "to": cut, "words": cut }))
        );
    }

    #[test]
    fn a_scene_that_cannot_be_read_goes_and_its_step_stays() {
        for wrong in [
            json!("lines"),
            json!({}),
            json!({ "is": "dance" }),
            json!({ "is": "lines" }),
            json!({ "is": "lines", "lines": [] }),
            json!({ "is": "lines", "lines": ["", " "] }),
            json!({ "is": "lines", "lines": "= 1,160 a second" }),
            json!({ "is": "things", "things": [] }),
            json!({ "is": "things", "things": [{ "name": " ", "fields": ["id"] }] }),
            json!({ "is": "call", "from": "Client", "to": "Server", "asks": "" }),
            json!({ "is": "call", "from": "Client", "asks": "GET /files" }),
            json!({ "is": "flow", "from": "", "to": "Gateway", "words": "Go" }),
            json!({ "is": "flow", "from": "Client", "to": {}, "words": "Go" }),
        ] {
            let step = one(with("scene", wrong.clone()), 3);
            assert_eq!((step.title.as_str(), step.scene), ("First", None), "{wrong}");
        }
    }

    /// The rules ask for one line, but JSON is often set out in lines, and the plan has paid for the answer.
    #[test]
    fn a_step_may_be_spread_over_lines() {
        let scenes = [
            json!({ "is": "things", "things": [{ "name": "File", "fields": ["id"] }, { "name": "Version", "fields": ["id"] }],
                    "link": { "from": "File", "to": "Version", "words": "has many" } }),
            json!({ "is": "call", "from": "Client", "to": "Server", "asks": "POST /uploads", "gets": "201" }),
            json!({ "is": "flow", "from": "Client", "to": "Gateway", "words": "Is chunk 7 missing?" }),
            json!({ "is": "lines", "lines": ["100 M changes a day", "/ 86,400 s"] }),
        ];
        let lines = scenes.clone().map(|scene| with("scene", scene));
        let spread = lines.clone().map(|line| serde_json::to_string_pretty(&line).unwrap()).join("\n");
        let of = |raw: &str| answered(raw, Ended::Whole, &board(), Some((3, Aim::Teach)));
        let answer = of(&format!("Look.\n\n<changes>\n{spread}\n</changes>"));
        assert_eq!((answer.text.as_str(), &answer.steps), ("Look.", &taught(&lines, 3)));
        assert_eq!(answer.steps.iter().map(|step| json!(step.scene)).collect::<Vec<_>>(), scenes);
    }

    #[test]
    fn a_small_fault_does_not_take_the_scene() {
        assert_eq!(
            scene(json!({ "is": "lines", "lines": ["Peak", 3500, null, true] })),
            Some(json!({ "is": "lines", "lines": ["Peak", "3500", "true"] }))
        );
        assert_eq!(
            scene(json!({ "is": "things", "things": [{ "name": "File", "fields": ["id", 7] }],
                          "link": { "from": "File", "to": "Version", "words": null } })),
            Some(json!({ "is": "things", "things": [{ "name": "File", "fields": ["id", "7"] }],
                         "link": { "from": "File", "to": "Version", "words": "" } }))
        );
    }

    #[test]
    fn only_a_whole_answer_that_teaches_has_steps() {
        let raw = block(&[line("First"), line("Second"), line("Third")]);
        let steps = |ended, about| answered(&raw, ended, &board(), about).steps.len();
        assert_eq!(steps(Ended::Whole, Some((6, Aim::Teach))), 3);
        for ended in [Ended::Stopped, Ended::Cut] {
            assert_eq!(steps(ended, Some((6, Aim::Teach))), 0, "{ended:?}");
        }
        for aim in [Aim::Ask, Aim::Review, Aim::Solve, Aim::Compare] {
            assert_eq!(steps(Ended::Whole, Some((6, aim))), 0, "{aim:?}");
        }
        assert_eq!(steps(Ended::Whole, None), 0);
    }

    #[test]
    fn the_recorded_answers_teach() {
        let of = |raw: &str, stage| answered(&recorded(raw), Ended::Whole, &board(), Some((stage, Aim::Teach)));
        let (drawn, written) = (of(DRAWN, 6), of(WRITTEN, 4));
        for answer in [&drawn, &written] {
            assert!((4..=8).contains(&answer.steps.len()) && !answer.text.is_empty(), "{answer:?}");
            assert!(!answer.text.contains("step\"") && !answer.text.contains("changes>"), "{}", answer.text);
            for step in &answer.steps {
                assert!([&step.why, &step.theory, &step.if_not].iter().all(|text| !text.is_empty()), "{step:?}");
            }
        }
        assert!(drawn.steps.iter().all(|step| !step.show.is_empty() && step.scene.is_none()), "{drawn:?}");
        let kinds: std::collections::BTreeSet<_> =
            written.steps.iter().map(|step| json!(step.scene)["is"].as_str().unwrap().to_owned()).collect();
        assert_eq!(kinds.into_iter().collect::<Vec<_>>(), ["call", "flow", "lines", "things"]);
    }

    /// What the library keeps of an exchange about stage 6 or another one.
    fn teach(db: &mut Db, id: &str, stage: u8, titles: &[&str], print: Option<&str>, now: i64) -> Vec<Step> {
        let about = Some((stage, Aim::Teach));
        let lines: Vec<_> = titles.iter().map(|title| line(title)).collect();
        let answer = answered(&block(&lines), Ended::Whole, &board(), about);
        let steps = answer.steps.clone();
        db.add_exchange(id, "Teach me", answer, about, print, now).unwrap();
        steps
    }

    #[test]
    fn the_steps_are_kept_by_stage_and_the_exchange_as_a_question() {
        let (dir, mut db, id) = library();
        assert_eq!(db.teaching(&id, 6).unwrap(), None);
        let steps = teach(&mut db, &id, 6, &["One", "Two"], Some("6-1a2b3c"), 2000);
        let kept = Teaching { stage: 6, print: Some("6-1a2b3c".into()), steps, made_at: 2000 };
        let other = Db::open(&dir.path().join("bob.db")).unwrap();
        assert_eq!(other.teaching(&id, 6).unwrap(), Some(kept.clone()));
        assert_eq!((other.teaching(&id, 5).unwrap(), other.teaching("nobody", 6).unwrap()), (None, None));
        let chat = other.chat(&id).unwrap();
        let said: Vec<_> = chat.iter().map(|each| (each.role, each.stage, each.aim, each.text.as_str())).collect();
        assert_eq!(said, [(Role::Learner, Some(6), Aim::Ask, "Teach me"), (Role::Claude, Some(6), Aim::Ask, "Look.")]);

        // A new one takes the place of the old, and only of that.
        let steps = teach(&mut db, &id, 4, &["Of", "another"], None, 2100);
        let fourth = Teaching { stage: 4, print: None, steps, made_at: 2100 };
        assert_eq!((db.teaching(&id, 6).unwrap(), db.teaching(&id, 4).unwrap()), (Some(kept), Some(fourth.clone())));
        let steps = teach(&mut db, &id, 6, &["New", "ones", "now"], Some("6-ffffff"), 2200);
        let sixth = Teaching { stage: 6, print: Some("6-ffffff".into()), steps, made_at: 2200 };
        assert_eq!((db.teaching(&id, 6).unwrap(), db.teaching(&id, 4).unwrap()), (Some(sixth), Some(fourth)));
    }

    #[test]
    fn an_exchange_without_steps_leaves_the_old_ones() {
        let (_dir, mut db, id) = library();
        teach(&mut db, &id, 6, &["One", "Two"], Some("old"), 2000);
        let kept = db.teaching(&id, 6).unwrap();
        let raw = block(&[line("Other"), line("steps")]);
        for (ended, aim) in
            [(Ended::Stopped, Aim::Teach), (Ended::Cut, Aim::Teach), (Ended::Whole, Aim::Ask), (Ended::Whole, Aim::Solve)]
        {
            let about = Some((6, aim));
            db.add_exchange(&id, "Go on", answered(&raw, ended, &board(), about), about, Some("new"), 2100).unwrap();
            assert_eq!(db.teaching(&id, 6).unwrap(), kept, "{ended:?} {aim:?}");
        }
    }

    #[test]
    fn the_steps_and_the_messages_are_kept_together_or_not_at_all() {
        let (_dir, mut db, id) = library();
        db.conn.execute_batch("CREATE TRIGGER no_steps BEFORE INSERT ON teachings BEGIN SELECT RAISE(ABORT, 'no'); END").unwrap();
        let about = Some((6, Aim::Teach));
        let answer = answered(&block(&[line("One"), line("Two")]), Ended::Whole, &board(), about);
        assert!(matches!(db.add_exchange(&id, "Teach me", answer, about, None, 2000), Err(Error::Db(_))));
        assert_eq!((db.chat(&id).unwrap(), db.teaching(&id, 6).unwrap()), (vec![], None));
    }

    #[test]
    fn the_steps_outlive_the_chat_and_go_with_the_board() {
        let (_dir, mut db, id) = library();
        teach(&mut db, &id, 6, &["One", "Two"], None, 2000);
        db.clear_chat(&id).unwrap();
        assert_eq!(db.chat(&id).unwrap(), []);
        assert!(db.teaching(&id, 6).unwrap().is_some());
        db.trash_board(&id, 3000).unwrap();
        assert!(db.teaching(&id, 6).unwrap().is_some(), "it can be put back");
        db.empty_trash().unwrap();
        let rows: i64 = db.conn.query_row("SELECT count(*) FROM teachings", [], |row| row.get(0)).unwrap();
        assert_eq!(rows, 0);
    }

    /// Then the screen asks for new ones.
    #[test]
    fn steps_that_cannot_be_read_are_none() {
        let (_dir, mut db, id) = library();
        teach(&mut db, &id, 6, &["One", "Two"], None, 2000);
        for damaged in ["", "[]", "{}", "[{\"title\":7}]"] {
            db.conn.execute("UPDATE teachings SET steps = ?1", [damaged]).unwrap();
            assert_eq!(db.teaching(&id, 6).unwrap(), None, "{damaged}");
        }
        db.conn.execute("UPDATE teachings SET steps = '[{\"title\":\"Of an older BOB\"}]'", []).unwrap();
        assert_eq!(db.teaching(&id, 6).unwrap().unwrap().steps[0].title, "Of an older BOB");
    }
}
