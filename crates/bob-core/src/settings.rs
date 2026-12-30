//! The settings, and the counter of the requests of a day.

use std::collections::BTreeMap;

use rusqlite::{OptionalExtension, TransactionBehavior, params};
use serde::Serialize;

use crate::{Db, Error, Payer, Result};

/// The id and the name of each choice of a setting. The first of a list is not always its default.
type Offered = [(&'static str, &'static str)];

/// Fable is left out on purpose: run this way, it may be paid for with usage credits without asking.
const MODELS: &Offered = &[("sonnet", "Sonnet"), ("opus", "Opus"), ("haiku", "Haiku")];
const EFFORTS: &Offered = &[("low", "Quick"), ("medium", "Standard"), ("high", "Deep"), ("xhigh", "Deeper"), ("max", "Max")];
const LANGUAGES: &Offered = &[("en", "English"), ("pt", "Portugu\u{ea}s")];
const TONES: &Offered = &[
    ("normal", "Normal"),
    ("academic", "Academic"),
    ("efficient", "Efficient"),
    ("professional", "Professional"),
    ("friendly", "Friendly"),
];
/// How the app itself looks.
const THEMES: &Offered = &[("dark", "Dark"), ("light", "Light")];
/// The ground that a new board gets. One that is there keeps its own.
const BOARDS: &Offered = &[("light", "White"), ("dark", "Dark")];
const YES_NO: &Offered = &[("false", "No"), ("true", "Yes")];

/// The key under which it is kept that something other than the plan may have paid. It is no setting.
const CREDITS_PAYING: &str = "credits_paying";

/// One thing that a setting can be.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Choice {
    pub id: String,
    pub name: String,
}

/// What the learner chose, and what there is to choose from.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Settings {
    pub model: String,
    pub effort: String,
    pub language: String,
    pub tone: String,
    pub theme: String,
    /// The look that a new board begins in.
    pub board: String,
    /// The learner has seen the note about usage credits.
    pub credits_noted: bool,
    pub models: Vec<Choice>,
    pub efforts: Vec<Choice>,
    pub languages: Vec<Choice>,
    pub tones: Vec<Choice>,
    pub themes: Vec<Choice>,
    pub boards: Vec<Choice>,
}

/// A language as every rule for Claude names it. One that is no choice counts as the default.
pub(crate) fn language_named(id: &str) -> &'static str {
    match id {
        "pt" => "Brazilian Portuguese (portugu\u{ea}s do Brasil)",
        _ => "English",
    }
}

/// What may be chosen for a setting, and what it is until something is. `None` for a key that is no setting.
fn setting(key: &str) -> Option<(&'static Offered, &'static str)> {
    match key {
        "model" => Some((MODELS, "opus")),
        "effort" => Some((EFFORTS, "medium")),
        "language" => Some((LANGUAGES, "en")),
        "tone" => Some((TONES, "normal")),
        "theme" => Some((THEMES, "dark")),
        "board" => Some((BOARDS, "light")),
        "credits_noted" => Some((YES_NO, "false")),
        _ => None,
    }
}

fn offers(offered: &Offered, value: &str) -> bool {
    offered.iter().any(|(id, _)| *id == value)
}

fn choices(offered: &Offered) -> Vec<Choice> {
    offered.iter().map(|&(id, name)| Choice { id: id.into(), name: name.into() }).collect()
}

impl Db {
    /// The settings. A stored value that is not among the choices counts as the default, so that a later
    /// BOB can drop a choice.
    ///
    /// # Errors
    ///
    /// [`Error::Db`] when the library cannot be read.
    pub fn settings(&self) -> Result<Settings> {
        let stored: BTreeMap<String, String> = self
            .conn
            .prepare("SELECT key, value FROM settings")?
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?
            .collect::<rusqlite::Result<_>>()?;
        let chosen = |key: &str| {
            let (offered, default) = setting(key).unwrap_or((&[], ""));
            stored.get(key).map(String::as_str).filter(|value| offers(offered, value)).unwrap_or(default).to_owned()
        };
        Ok(Settings {
            model: chosen("model"),
            effort: chosen("effort"),
            language: chosen("language"),
            tone: chosen("tone"),
            theme: chosen("theme"),
            board: chosen("board"),
            credits_noted: chosen("credits_noted") == "true",
            models: choices(MODELS),
            efforts: choices(EFFORTS),
            languages: choices(LANGUAGES),
            tones: choices(TONES),
            themes: choices(THEMES),
            boards: choices(BOARDS),
        })
    }

    /// Keeps a new value of one setting and gives the settings as they are then.
    ///
    /// # Errors
    ///
    /// [`Error::Invalid`] when there is no such setting or the value is not among its choices, and
    /// [`Error::Db`] when the library cannot be read or written.
    pub fn change_setting(&mut self, key: &str, value: &str) -> Result<Settings> {
        let (offered, _) = setting(key).ok_or_else(|| Error::Invalid("BOB has no such setting.".into()))?;
        if !offers(offered, value) {
            return Err(Error::Invalid("That is not one of the choices of this setting.".into()));
        }
        self.keep(key, value)?;
        self.settings()
    }

    fn keep(&mut self, key: &str, value: &str) -> Result<()> {
        self.conn.execute(
            "INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
            params![key, value],
        )?;
        Ok(())
    }

    /// Counts one request on the day of `now`, the learner's own day, and gives how many that day has.
    /// The counts of other days stay.
    ///
    /// # Errors
    ///
    /// [`Error::Db`] when the library cannot be written.
    pub fn count_request(&mut self, now: i64) -> Result<i64> {
        // The transaction is for the error: SQLite can fail as late as the commit, and a statement that
        // returns a row would commit where nobody hears of it.
        let tx = self.conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let count = tx.query_row(
            "INSERT INTO requests (day, count) VALUES (date(?1, 'unixepoch', 'localtime'), 1)
             ON CONFLICT (day) DO UPDATE SET count = count + 1 RETURNING count",
            [now],
            |row| row.get(0),
        )?;
        tx.commit()?;
        Ok(count)
    }

    /// How many requests were counted on the day of `now`.
    ///
    /// # Errors
    ///
    /// [`Error::Db`] when the library cannot be read.
    pub fn requests_today(&self, now: i64) -> Result<i64> {
        let count = self
            .conn
            .query_row("SELECT count FROM requests WHERE day = date(?1, 'unixepoch', 'localtime')", [now], |row| row.get(0))
            .optional()?;
        Ok(count.unwrap_or(0))
    }

    /// What paid in place of the plan, or may have, while the learner has not said to try again. Whatever is kept there and
    /// is not `false` counts: being wrong the other way could cost money.
    ///
    /// # Errors
    ///
    /// [`Error::Db`] when the library cannot be read.
    pub fn credits_paying(&self) -> Result<Option<Payer>> {
        let kept: Option<String> =
            self.conn.query_row("SELECT value FROM settings WHERE key = ?1", [CREDITS_PAYING], |row| row.get(0)).optional()?;
        Ok(match kept.as_deref() {
            None | Some("false") => None,
            Some("credits") => Some(Payer::Credits),
            Some("key") => Some(Payer::Key),
            Some(_) => Some(Payer::Unseen),
        })
    }

    /// Keeps what paid in place of the plan, or may have, so that a new start does not forget it.
    ///
    /// # Errors
    ///
    /// [`Error::Db`] when the library cannot be written.
    pub fn set_credits_paying(&mut self, paid_by: Option<Payer>) -> Result<()> {
        let value = match paid_by {
            None => "false",
            Some(Payer::Credits) => "credits",
            Some(Payer::Key) => "key",
            Some(Payer::Unseen) => "unseen",
        };
        self.keep(CREDITS_PAYING, value)
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;

    use serde_json::to_value;

    use super::{LANGUAGES, language_named};
    use crate::saving::drawing::library;
    use crate::{Db, Error, Payer, Settings};

    const NOON: i64 = 1_800_000_000 / 86_400 * 86_400 + 43_200;

    fn chosen(settings: &Settings) -> (&str, &str, &str, &str, bool) {
        let Settings { model, effort, language, tone, credits_noted, .. } = settings;
        (model, effort, language, tone, *credits_noted)
    }

    /// How the app looks, and how a new board does.
    fn looks(settings: &Settings) -> (&str, &str) {
        (&settings.theme, &settings.board)
    }

    const DEFAULTS: (&str, &str, &str, &str, bool) = ("opus", "medium", "en", "normal", false);

    #[test]
    fn a_new_library_has_the_defaults_and_names_the_choices() {
        let (_dir, db, _) = library();
        let settings = db.settings().unwrap();
        assert_eq!(chosen(&settings), DEFAULTS);
        assert_eq!(looks(&settings), ("dark", "light"));
        let sent = to_value(&settings).unwrap();
        assert_eq!(sent.get("mode"), None);
        let named = |key: &str| -> Vec<String> {
            let choice = |c: &serde_json::Value| format!("{} {}", c["id"].as_str().unwrap(), c["name"].as_str().unwrap());
            sent[key].as_array().unwrap().iter().map(choice).collect()
        };
        assert_eq!(named("models"), ["sonnet Sonnet", "opus Opus", "haiku Haiku"]);
        assert_eq!(named("efforts"), ["low Quick", "medium Standard", "high Deep", "xhigh Deeper", "max Max"]);
        assert_eq!(named("languages"), ["en English", "pt Português"]);
        assert_eq!(
            named("tones"),
            ["normal Normal", "academic Academic", "efficient Efficient", "professional Professional", "friendly Friendly"]
        );
        assert_eq!(named("themes"), ["dark Dark", "light Light"]);
        assert_eq!(named("boards"), ["light White", "dark Dark"]);
    }

    /// A new language needs a name for Claude too, or it would be answered in English.
    #[test]
    fn each_language_has_a_name_of_its_own_for_claude() {
        let names: BTreeSet<_> = LANGUAGES.iter().map(|(id, _)| language_named(id)).collect();
        assert_eq!(names.len(), LANGUAGES.len(), "{names:?}");
        assert_eq!((language_named("en"), language_named("fr")), ("English", "English"));
    }

    #[test]
    fn a_setting_takes_only_what_is_offered() {
        let (dir, mut db, _) = library();
        for (key, value) in [
            ("model", "fable"),
            ("model", "claude-fable-5-2"),
            ("model", "Sonnet"),
            ("effort", "ultracode"),
            ("language", "fr"),
            ("tone", "rude"),
            ("mode", "coach"),
            ("credits_noted", "yes"),
            ("theme", "system"),
            ("board", "white"),
            ("api_key", "x"),
            ("credits_paying", "false"),
        ] {
            assert!(matches!(db.change_setting(key, value), Err(Error::Invalid(_))), "{key} {value}");
        }
        let kept: i64 = db.conn.query_row("SELECT count(*) FROM settings", [], |row| row.get(0)).unwrap();
        assert_eq!(kept, 0);

        db.change_setting("model", "haiku").unwrap();
        db.change_setting("model", "opus").unwrap();
        db.change_setting("effort", "xhigh").unwrap();
        db.change_setting("language", "pt").unwrap();
        db.change_setting("tone", "friendly").unwrap();
        let changed = db.change_setting("credits_noted", "true").unwrap();
        let expected = ("opus", "xhigh", "pt", "friendly", true);
        assert_eq!(chosen(&changed), expected);
        assert_eq!(chosen(&Db::open(&dir.path().join("bob.db")).unwrap().settings().unwrap()), expected);
        assert!(!chosen(&db.change_setting("credits_noted", "false").unwrap()).4);
        db.change_setting("theme", "light").unwrap();
        assert_eq!(looks(&db.change_setting("board", "dark").unwrap()), ("light", "dark"));
    }

    /// The default was another one once. Who chose it keeps it.
    #[test]
    fn a_model_that_was_chosen_stays() {
        let (_dir, db, _) = library();
        db.conn.execute("INSERT INTO settings (key, value) VALUES ('model', 'sonnet')", []).unwrap();
        assert_eq!(db.settings().unwrap().model, "sonnet");
    }

    #[test]
    fn a_stored_value_that_is_not_offered_counts_as_the_default() {
        let (_dir, db, _) = library();
        db.conn
            .execute_batch(
                "INSERT INTO settings (key, value) VALUES ('model', 'fable'), ('effort', 'ultracode'), ('language', 'fr'),
                 ('tone', ''), ('mode', 'coach'), ('credits_noted', '1'), ('something_newer', 'x'),
                 ('theme', 'system'), ('board', 'blue')",
            )
            .unwrap();
        let settings = db.settings().unwrap();
        assert_eq!((chosen(&settings), looks(&settings)), (DEFAULTS, ("dark", "light")));
    }

    #[test]
    fn that_credits_were_paying_is_still_known_after_a_new_start() {
        let (dir, mut db, _) = library();
        assert_eq!(db.credits_paying().unwrap(), None);
        for payer in [Payer::Credits, Payer::Key, Payer::Unseen] {
            db.set_credits_paying(Some(payer)).unwrap();
            assert_eq!(Db::open(&dir.path().join("bob.db")).unwrap().credits_paying().unwrap(), Some(payer));
            db.set_credits_paying(None).unwrap();
            assert_eq!(db.credits_paying().unwrap(), None);
        }
        // It costs money to be wrong here: what cannot be read does not say that they are not paying. "true" is a mark of
        // before the causes were kept.
        for value in ["true", "x", ""] {
            db.conn.execute("UPDATE settings SET value = ?1 WHERE key = 'credits_paying'", [value]).unwrap();
            assert_eq!(db.credits_paying().unwrap(), Some(Payer::Unseen), "{value}");
        }
    }

    #[test]
    fn the_counter_starts_again_each_day() {
        let (_dir, mut db, _) = library();
        assert_eq!(db.requests_today(NOON).unwrap(), 0);
        assert_eq!(db.count_request(NOON).unwrap(), 1);
        assert_eq!(db.count_request(NOON).unwrap(), 2);
        assert_eq!(db.requests_today(NOON).unwrap(), 2);
        assert_eq!(db.requests_today(NOON + 2 * 86_400).unwrap(), 0);
        assert_eq!(db.count_request(NOON + 2 * 86_400).unwrap(), 1);
        // The earlier day stays: a clock set back finds its count again.
        assert_eq!(db.requests_today(NOON).unwrap(), 2);
    }

    #[test]
    fn two_libraries_that_count_at_once_count_every_request() {
        const EACH: i64 = 25;
        let (dir, db, _) = library();
        let start = std::sync::Barrier::new(2);
        std::thread::scope(|scope| {
            for _ in 0..2 {
                scope.spawn(|| {
                    let mut db = Db::open(&dir.path().join("bob.db")).unwrap();
                    start.wait();
                    for _ in 0..EACH {
                        db.count_request(NOON).unwrap();
                    }
                });
            }
        });
        assert_eq!(db.requests_today(NOON).unwrap(), 2 * EACH);
    }
}
