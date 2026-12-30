//! Saving a drawing: the check between two screens, and the pictures.

use std::collections::{BTreeSet, HashMap};
use std::fmt;

use rusqlite::{Connection, OptionalExtension, Transaction, TransactionBehavior, params};
use serde::de::{DeserializeSeed, Deserializer, IgnoredAny, MapAccess, SeqAccess, Visitor};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use serde_json::value::RawValue;

use crate::versions::{Kept, drop_unused_files, keep, last_kept_at, same_as_newest_set_aside};
use crate::{Db, Error, Reason, Result};

const MB: usize = 1024 * 1024;
/// The largest scene, in bytes of its text.
const SCENE_LIMIT: usize = 16 * MB;
/// The largest picture, in the bytes that its base64 text stands for.
const PICTURE_LIMIT: usize = 4 * MB;
/// The most that all the pictures of one scene take together. Those that only earlier versions show do not count.
const SCENE_PICTURES_LIMIT: usize = 24 * MB;
/// The longest id of a picture, in characters.
const FILE_ID_LIMIT: usize = 100;
/// How the id of an icon begins. Icons come with the app, so no board keeps them.
const ICON_PREFIX: &str = "icon-";
/// The roles of the elements that only dress up a piece or a group, and are not counted beside it.
const HELPER_ROLES: [&str; 7] = ["icon", "outline", "caption", "small", "kept", "tag", "title"];
/// A drawing with fewer elements than this may lose them without an earlier version.
const SHRUNK_FROM: i64 = 3;
/// The seconds between two automatic earlier versions.
const AUTO_AFTER: u64 = 600;
/// The same, when the save erases something that was there.
const AUTO_AFTER_ERASING: u64 = 120;

/// A picture on a board, as Excalidraw keeps it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct BoardFile {
    pub file_id: String,
    pub mime: String,
    /// The picture itself, as a `data:image/...` URL.
    pub data_url: String,
}

/// What to do with a save when another screen saved the board in between.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OnConflict {
    /// Write nothing, and say that the board changed.
    Ask,
    /// Write mine, and keep what was stored as an earlier version.
    KeepMine,
    /// Keep mine as an earlier version, and leave the board as it is.
    SetAside,
}

/// A drawing to save.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SaveBoard {
    pub id: String,
    /// Excalidraw's JSON without the pictures.
    pub scene: String,
    /// The version of the board that this drawing was made from.
    pub base_version: i64,
    /// The pictures of the scene that the library may not have yet.
    pub new_files: Vec<BoardFile>,
    pub on_conflict: OnConflict,
}

/// What became of a save.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "outcome", rename_all = "snake_case")]
pub enum BoardSave {
    /// The drawing is stored. `kept_files` are the pictures of this scene that are stored now, sorted.
    Saved { version: i64, kept_files: Vec<String> },
    /// Another screen saved the board in between, and nothing was written. `version` is the stored one.
    ChangedElsewhere { version: i64 },
    /// Mine is an earlier version now, and the board is as it was. `version` is the stored one.
    SetAside { version: i64 },
}

/// What a scene holds, without what was erased. BOB's helper elements and icons are left out, so that a
/// piece or a group counts as one element and an icon is no picture of the board.
#[derive(Default)]
pub(crate) struct Drawn {
    pub elements: i64,
    /// The ids of the elements, to tell which of them are in another scene too.
    pub ids: BTreeSet<String>,
    /// The ids of the pictures that the elements show.
    pub files: BTreeSet<String>,
}

/// The parts of a scene and of an element that the rules read, by their names in Excalidraw's JSON.
#[derive(Deserialize)]
#[serde(field_identifier, rename_all = "camelCase")]
enum Part {
    Elements,
    Id,
    IsDeleted,
    Type,
    FileId,
    CustomData,
    #[serde(other)]
    Other,
}

/// What the rules read of one element. Something in the list that is no object says none of it.
#[derive(Default)]
struct Element {
    id: Option<String>,
    erased: bool,
    /// Whether its type is `image`.
    picture: bool,
    file: Option<String>,
    /// Whether it is one of BOB's helpers, as its `customData` says.
    helper: bool,
}

/// The keys on the way to the role that BOB writes into an element: `customData.bob.role`.
#[derive(Deserialize)]
#[serde(field_identifier, rename_all = "camelCase")]
enum MarkKey {
    Bob,
    Role,
    #[serde(other)]
    Other,
}

/// Which value on that way is being read. Each gives whether the role is a helper's.
#[derive(Clone, Copy)]
enum Mark {
    CustomData,
    Bob,
    Role,
}

impl<'de> Visitor<'de> for Mark {
    type Value = bool;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("what an element says about itself")
    }

    fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> std::result::Result<bool, A::Error> {
        let mut helper = false;
        while let Some(key) = map.next_key()? {
            let next = match (self, key) {
                (Self::CustomData, MarkKey::Bob) => Self::Bob,
                (Self::Bob, MarkKey::Role) => Self::Role,
                _ => {
                    map.next_value::<IgnoredAny>()?;
                    continue;
                }
            };
            helper = map.next_value_seed(next)?;
        }
        Ok(helper)
    }

    fn visit_str<E>(self, text: &str) -> std::result::Result<bool, E> {
        Ok(matches!(self, Self::Role) && HELPER_ROLES.contains(&text))
    }

    fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> std::result::Result<bool, A::Error> {
        while seq.next_element::<IgnoredAny>()?.is_some() {}
        Ok(false)
    }

    fn visit_bool<E>(self, _: bool) -> std::result::Result<bool, E> {
        Ok(false)
    }

    fn visit_i64<E>(self, _: i64) -> std::result::Result<bool, E> {
        Ok(false)
    }

    fn visit_u64<E>(self, _: u64) -> std::result::Result<bool, E> {
        Ok(false)
    }

    fn visit_f64<E>(self, _: f64) -> std::result::Result<bool, E> {
        Ok(false)
    }

    fn visit_unit<E>(self) -> std::result::Result<bool, E> {
        Ok(false)
    }
}

impl<'de> DeserializeSeed<'de> for Mark {
    type Value = bool;

    fn deserialize<D: Deserializer<'de>>(self, deserializer: D) -> std::result::Result<bool, D::Error> {
        deserializer.deserialize_any(self)
    }
}

/// A text, and nothing for a value of any other kind.
fn text(value: Value) -> Option<String> {
    if let Value::String(text) = value { Some(text) } else { None }
}

/// Whether an element's `customData` says that it is a helper. It is read apart from the scene, because it
/// may hold anything, and what `serde_json` refuses to read there says nothing and does not refuse the scene.
fn is_helper(custom_data: &RawValue) -> bool {
    Mark::CustomData.deserialize(&mut serde_json::Deserializer::from_str(custom_data.get())).unwrap_or(false)
}

struct ElementVisitor;

impl<'de> Visitor<'de> for ElementVisitor {
    type Value = Element;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("an element")
    }

    fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> std::result::Result<Element, A::Error> {
        let mut element = Element::default();
        while let Some(part) = map.next_key()? {
            match part {
                Part::Id => element.id = text(map.next_value()?),
                Part::IsDeleted => element.erased = map.next_value::<Value>()? == Value::Bool(true),
                Part::Type => element.picture = map.next_value::<Value>()?.as_str() == Some("image"),
                Part::FileId => element.file = text(map.next_value()?),
                Part::CustomData => element.helper = is_helper(map.next_value()?),
                Part::Elements | Part::Other => {
                    map.next_value::<IgnoredAny>()?;
                }
            }
        }
        Ok(element)
    }

    fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> std::result::Result<Element, A::Error> {
        while seq.next_element::<IgnoredAny>()?.is_some() {}
        Ok(Element::default())
    }

    fn visit_bool<E>(self, _: bool) -> std::result::Result<Element, E> {
        Ok(Element::default())
    }

    fn visit_i64<E>(self, _: i64) -> std::result::Result<Element, E> {
        Ok(Element::default())
    }

    fn visit_u64<E>(self, _: u64) -> std::result::Result<Element, E> {
        Ok(Element::default())
    }

    fn visit_f64<E>(self, _: f64) -> std::result::Result<Element, E> {
        Ok(Element::default())
    }

    fn visit_str<E>(self, _: &str) -> std::result::Result<Element, E> {
        Ok(Element::default())
    }

    fn visit_unit<E>(self) -> std::result::Result<Element, E> {
        Ok(Element::default())
    }
}

impl<'de> Deserialize<'de> for Element {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> std::result::Result<Self, D::Error> {
        deserializer.deserialize_any(ElementVisitor)
    }
}

/// Reads the array `elements` of a scene.
struct Elements;

impl<'de> Visitor<'de> for Elements {
    type Value = Drawn;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("an array of elements")
    }

    fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> std::result::Result<Drawn, A::Error> {
        let mut drawn = Drawn::default();
        while let Some(element) = seq.next_element::<Element>()? {
            if element.erased {
                continue;
            }
            if element.picture
                && let Some(file) = element.file
                && !file.starts_with(ICON_PREFIX)
            {
                drawn.files.insert(file);
            }
            if element.helper {
                continue;
            }
            drawn.elements += 1;
            if let Some(id) = element.id {
                drawn.ids.insert(id);
            }
        }
        Ok(drawn)
    }
}

impl<'de> DeserializeSeed<'de> for Elements {
    type Value = Drawn;

    fn deserialize<D: Deserializer<'de>>(self, deserializer: D) -> std::result::Result<Drawn, D::Error> {
        deserializer.deserialize_seq(self)
    }
}

struct SceneVisitor;

impl<'de> Visitor<'de> for SceneVisitor {
    type Value = Drawn;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("an object with an array `elements`")
    }

    fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> std::result::Result<Drawn, A::Error> {
        let mut drawn = None;
        while let Some(part) = map.next_key()? {
            match part {
                Part::Elements => drawn = Some(map.next_value_seed(Elements)?),
                Part::Id | Part::IsDeleted | Part::Type | Part::FileId | Part::CustomData | Part::Other => {
                    map.next_value::<IgnoredAny>()?;
                }
            }
        }
        drawn.ok_or_else(|| serde::de::Error::missing_field("elements"))
    }
}

impl<'de> Deserialize<'de> for Drawn {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> std::result::Result<Self, D::Error> {
        deserializer.deserialize_map(SceneVisitor)
    }
}

/// Reads what a scene holds. Only the shape that the rules need is checked, an object with an array
/// `elements`, because Excalidraw's own format may grow.
///
/// The scene is not built as a whole first: `serde_json` refuses a text that holds one half of an emoji
/// (`"\ud83d"`, as JavaScript writes it) where it reads the text, and not where it skips it. So the
/// parts that no rule reads are skipped, and such a text does not stop every save of its board.
///
/// # Errors
///
/// [`Error::Invalid`] when the text is not such an object.
pub(crate) fn read_scene(scene: &str) -> Result<Drawn> {
    serde_json::from_str(scene).map_err(|_| Error::Invalid("This is not a drawing BOB can keep.".into()))
}

/// Every picture that is stored for a board.
fn all_files(conn: &Connection, board_id: &str) -> Result<BTreeSet<String>> {
    let all = conn
        .prepare("SELECT file_id FROM board_files WHERE board_id = ?1")?
        .query_map([board_id], |row| row.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    Ok(all)
}

/// A stored scene as [`read_scene`] gives it, and never refused: one that cannot be read has no element
/// that counts as still there, and counts as showing every picture of its board, so that none of them is
/// removed. A board that was never drawn on has the empty text for a scene, and shows nothing.
fn read_stored(conn: &Connection, board_id: &str, scene: &str) -> Result<Drawn> {
    if scene.is_empty() {
        return Ok(Drawn::default());
    }
    match read_scene(scene) {
        Ok(drawn) => Ok(drawn),
        Err(_) => Ok(Drawn { files: all_files(conn, board_id)?, ..Drawn::default() }),
    }
}

/// The pictures that a stored scene shows. A scene that cannot be read counts as showing every picture
/// of its board, so a spoiled scene never stops a save, going back or the clean-up.
///
/// # Errors
///
/// [`Error::Db`] when the library cannot be read.
pub(crate) fn stored_files(conn: &Connection, board_id: &str, scene: &str) -> Result<BTreeSet<String>> {
    Ok(read_stored(conn, board_id, scene)?.files)
}

/// The bytes that base64 text of this many characters, counted without its padding, stands for.
fn base64_bytes(characters: usize) -> usize {
    characters.saturating_mul(3) / 4
}

/// The size of a picture: the bytes that the base64 part of its data URL stands for.
fn picture_bytes(data_url: &str) -> usize {
    let encoded = data_url.split_once(',').map_or(data_url, |(_, encoded)| encoded);
    base64_bytes(encoded.trim_end_matches('=').len())
}

/// Checks a picture that arrives.
fn check_file(file: &BoardFile) -> Result<()> {
    let id_is_plain =
        !file.file_id.is_empty() && file.file_id.chars().count() <= FILE_ID_LIMIT && !file.file_id.contains(char::is_whitespace);
    if !id_is_plain || !file.mime.starts_with("image/") || !file.data_url.starts_with("data:image/") {
        return Err(Error::Invalid("A picture on the board is not one BOB can keep.".into()));
    }
    if picture_bytes(&file.data_url) > PICTURE_LIMIT {
        return Err(Error::Invalid(format!("A picture on the board is larger than {} MB.", PICTURE_LIMIT / MB)));
    }
    Ok(())
}

/// Stores the arriving pictures that the scene shows, in the order they arrive, for as long as the
/// pictures of the scene stay within their limit. One that is stored already is left as it is.
fn add_files(tx: &Transaction<'_>, ask: &SaveBoard, shown: &BTreeSet<String>, now: i64) -> Result<()> {
    // The same count as `picture_bytes`, made by SQLite so that the pictures themselves need not be read out.
    let mut stored: HashMap<String, usize> = tx
        .prepare(
            "SELECT file_id, length(rtrim(substr(data_url, instr(data_url, ',') + 1), '=')) FROM board_files WHERE board_id = ?1",
        )?
        .query_map([&ask.id], |row| {
            let characters: i64 = row.get(1)?;
            Ok((row.get(0)?, base64_bytes(usize::try_from(characters).unwrap_or(usize::MAX))))
        })?
        .collect::<rusqlite::Result<_>>()?;
    let mut total = shown.iter().filter_map(|file| stored.get(file)).fold(0_usize, |sum, size| sum.saturating_add(*size));
    let mut insert =
        tx.prepare("INSERT INTO board_files (board_id, file_id, mime, created_at, data_url) VALUES (?1, ?2, ?3, ?4, ?5)")?;
    for file in ask.new_files.iter().filter(|file| shown.contains(&file.file_id)) {
        let size = picture_bytes(&file.data_url);
        if stored.contains_key(&file.file_id) || total.saturating_add(size) > SCENE_PICTURES_LIMIT {
            continue;
        }
        insert.execute(params![ask.id, file.file_id, file.mime, now, file.data_url])?;
        stored.insert(file.file_id.clone(), size);
        total = total.saturating_add(size);
    }
    Ok(())
}

/// The board as it is stored when a save arrives.
struct Stored {
    version: i64,
    elements: i64,
    created_at: i64,
    updated_at: i64,
    scene: String,
}

/// Why an ordinary save keeps the stored drawing first, if it does. `was` are the ids of the stored
/// elements and `mine` those of the new scene.
fn reason_to_keep(
    tx: &Transaction<'_>,
    board_id: &str,
    stored: &Stored,
    was: &BTreeSet<String>,
    mine: &BTreeSet<String>,
    now: i64,
) -> Result<Option<Reason>> {
    if stored.elements == 0 {
        return Ok(None);
    }
    let still = i64::try_from(was.intersection(mine).count()).unwrap_or(i64::MAX);
    if stored.elements >= SHRUNK_FROM && still.saturating_mul(2) < stored.elements {
        return Ok(Some(Reason::Shrunk));
    }
    let after = if still < stored.elements { AUTO_AFTER_ERASING } else { AUTO_AFTER };
    let since = last_kept_at(tx, board_id)?.unwrap_or(stored.created_at);
    // The distance, not the difference: a clock that was set back must not stop the earlier versions.
    Ok((now.abs_diff(since) >= after).then_some(Reason::Auto))
}

impl Db {
    /// Saves a drawing to its board, also to one in the Trash, at `now`.
    ///
    /// A save made from the stored version is an ordinary one, whatever `on_conflict` says: it first keeps
    /// the stored drawing as an earlier version where the rules ask for one, then writes the scene and the
    /// pictures it shows, and raises the version by one. A save made from another version does what
    /// `on_conflict` says. Pictures past the limit of one scene are left out and are missing from
    /// `kept_files`. What arrives is checked before anything is written, and the stored version is read
    /// and written in one transaction.
    ///
    /// # Errors
    ///
    /// - [`Error::Invalid`] when the scene is larger than 16 MB or no drawing, or a picture is not one that
    ///   can be kept or is larger than 4 MB.
    /// - [`Error::NotFound`] when no board has this id.
    /// - [`Error::Db`] when the library cannot be read or written.
    pub fn save_board(&mut self, ask: &SaveBoard, now: i64) -> Result<BoardSave> {
        if ask.scene.len() > SCENE_LIMIT {
            return Err(Error::Invalid(format!("The drawing is larger than {} MB.", SCENE_LIMIT / MB)));
        }
        let mine = read_scene(&ask.scene)?;
        for file in &ask.new_files {
            check_file(file)?;
        }

        let tx = self.conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let stored = tx
            .query_row("SELECT version, elements, created_at, updated_at, scene FROM boards WHERE id = ?1", [&ask.id], |row| {
                Ok(Stored {
                    version: row.get(0)?,
                    elements: row.get(1)?,
                    created_at: row.get(2)?,
                    updated_at: row.get(3)?,
                    scene: row.get(4)?,
                })
            })
            .optional()?
            .ok_or(Error::NotFound("board"))?;

        let conflict = ask.base_version != stored.version;
        if conflict {
            match ask.on_conflict {
                OnConflict::Ask => return Ok(BoardSave::ChangedElsewhere { version: stored.version }),
                OnConflict::SetAside => {
                    if mine.elements > 0 && !same_as_newest_set_aside(&tx, &ask.id, &ask.scene)? {
                        add_files(&tx, ask, &mine.files, now)?;
                        let aside = Kept { scene: &ask.scene, elements: mine.elements, files: &mine.files, drawn_at: now };
                        keep(&tx, &ask.id, Reason::SetAside, aside, now)?;
                        tx.commit()?;
                    }
                    return Ok(BoardSave::SetAside { version: stored.version });
                }
                OnConflict::KeepMine => {}
            }
        }

        let was = read_stored(&tx, &ask.id, &stored.scene)?;
        let reason = if conflict {
            (stored.elements > 0).then_some(Reason::Replaced)
        } else {
            reason_to_keep(&tx, &ask.id, &stored, &was.ids, &mine.ids, now)?
        };
        if let Some(reason) = reason {
            let theirs = Kept { scene: &stored.scene, elements: stored.elements, files: &was.files, drawn_at: stored.updated_at };
            keep(&tx, &ask.id, reason, theirs, now)?;
        }

        add_files(&tx, ask, &mine.files, now)?;
        let version = stored.version.saturating_add(1);
        tx.execute(
            "UPDATE boards SET scene = ?2, elements = ?3, version = ?4, updated_at = ?5 WHERE id = ?1",
            params![ask.id, ask.scene, mine.elements, version, now],
        )?;
        drop_unused_files(&tx, &ask.id)?;
        let mut kept_files = Vec::new();
        for file in tx
            .prepare("SELECT file_id FROM board_files WHERE board_id = ?1 ORDER BY file_id")?
            .query_map([&ask.id], |row| row.get(0))?
        {
            let file: String = file?;
            if mine.files.contains(&file) {
                kept_files.push(file);
            }
        }
        tx.commit()?;
        Ok(BoardSave::Saved { version, kept_files })
    }
}

#[cfg(test)]
pub(crate) mod drawing {
    use serde_json::json;

    use crate::{BoardFile, Db, OnConflict, Reason, SaveBoard};

    /// A library with one board, made at 1000, and the id of that board.
    pub fn library() -> (tempfile::TempDir, Db, String) {
        let dir = tempfile::tempdir().unwrap();
        let mut db = Db::open(&dir.path().join("bob.db")).unwrap();
        let id = db.add_board("Board", 1000).unwrap().id;
        (dir, db, id)
    }

    /// A scene of `n` rectangles.
    pub fn scene(n: usize) -> String {
        let all: Vec<_> = (0..n).map(|i| json!({ "id": format!("r{i}"), "type": "rectangle", "isDeleted": false })).collect();
        json!({ "type": "excalidraw", "elements": all }).to_string()
    }

    /// One picture element that shows `file`.
    pub fn with_picture(file: &str) -> String {
        json!({ "elements": [{ "id": "p", "type": "image", "fileId": file, "isDeleted": false }] }).to_string()
    }

    pub fn picture(file: &str) -> BoardFile {
        BoardFile { file_id: file.into(), mime: "image/png".into(), data_url: "data:image/png;base64,AAAA".into() }
    }

    pub fn save(id: &str, base_version: i64, scene: String) -> SaveBoard {
        SaveBoard { id: id.into(), scene, base_version, new_files: vec![], on_conflict: OnConflict::Ask }
    }

    pub fn reasons(db: &Db, id: &str) -> Vec<Reason> {
        db.board_versions(id).unwrap().into_iter().map(|v| v.reason).collect()
    }

    /// How many rows each table holds: the boards, the pictures, the earlier versions, and the pictures
    /// that those show.
    pub fn stored_rows(db: &Db) -> [i64; 4] {
        ["boards", "board_files", "board_versions", "board_version_files"]
            .map(|table| db.conn.query_row(&format!("SELECT count(*) FROM {table}"), [], |row| row.get(0)).unwrap())
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;

    use serde_json::{from_value, json, to_value};

    use super::drawing::stored_rows;
    use super::drawing::{library, picture, reasons, save, scene, with_picture};
    use super::read_scene;
    use crate::Db;
    use crate::{BoardFile, BoardSave, Error, OnConflict, Reason, SaveBoard};

    fn saved(version: i64) -> BoardSave {
        BoardSave::Saved { version, kept_files: vec![] }
    }

    #[test]
    fn a_save_from_an_older_version_writes_nothing() {
        let (_dir, mut db, id) = library();
        assert_eq!(db.save_board(&save(&id, 0, scene(1)), 1000).unwrap(), saved(1));
        assert_eq!(db.save_board(&save(&id, 0, scene(2)), 1000).unwrap(), BoardSave::ChangedElsewhere { version: 1 });
        assert_eq!(db.board(&id).unwrap().scene, scene(1));
    }

    #[test]
    fn keeping_mine_keeps_theirs_too() {
        let (_dir, mut db, id) = library();
        db.save_board(&save(&id, 0, scene(3)), 1000).unwrap();
        let mine = SaveBoard { on_conflict: OnConflict::KeepMine, ..save(&id, 0, scene(4)) };
        assert_eq!(db.save_board(&mine, 1001).unwrap(), saved(2));
        assert_eq!(db.board(&id).unwrap().scene, scene(4));
        assert_eq!(reasons(&db, &id), [Reason::Replaced]);
        let theirs = db.board_versions(&id).unwrap()[0].id.clone();
        assert_eq!(db.board_version(&id, &theirs).unwrap().scene, scene(3));

        let empty = db.add_board("Empty", 1000).unwrap().id;
        db.save_board(&save(&empty, 0, scene(0)), 1000).unwrap();
        let mine = SaveBoard { on_conflict: OnConflict::KeepMine, ..save(&empty, 0, scene(4)) };
        assert_eq!(db.save_board(&mine, 1001).unwrap(), saved(2));
        assert_eq!(reasons(&db, &empty), []);
    }

    #[test]
    fn setting_mine_aside_leaves_the_board_as_it_was() {
        let (_dir, mut db, id) = library();
        db.save_board(&save(&id, 0, scene(3)), 1000).unwrap();
        let mine = SaveBoard {
            new_files: vec![picture("mine")],
            on_conflict: OnConflict::SetAside,
            ..save(&id, 0, with_picture("mine"))
        };
        for now in [1001, 1002] {
            assert_eq!(db.save_board(&mine, now).unwrap(), BoardSave::SetAside { version: 1 });
        }
        let empty = SaveBoard { scene: scene(0), ..mine.clone() };
        assert_eq!(db.save_board(&empty, 1003).unwrap(), BoardSave::SetAside { version: 1 });
        assert_eq!(db.board(&id).unwrap().scene, scene(3));
        assert_eq!(reasons(&db, &id), [Reason::SetAside]);
        let aside = db.board_versions(&id).unwrap()[0].clone();
        assert_eq!(aside.drawn_at, 1001);
        assert_eq!(db.board_version(&id, &aside.id).unwrap().files, [picture("mine")]);
    }

    #[test]
    fn choosing_what_to_do_changes_nothing_without_a_conflict() {
        let (_dir, mut db, id) = library();
        db.save_board(&save(&id, 0, scene(3)), 1000).unwrap();
        let aside = SaveBoard { on_conflict: OnConflict::SetAside, ..save(&id, 1, scene(4)) };
        assert_eq!(db.save_board(&aside, 1001).unwrap(), saved(2));
        let mine = SaveBoard { on_conflict: OnConflict::KeepMine, ..save(&id, 2, scene(5)) };
        assert_eq!(db.save_board(&mine, 1002).unwrap(), saved(3));
        assert_eq!(reasons(&db, &id), []);
    }

    #[test]
    fn a_picture_stays_while_an_earlier_version_shows_it() {
        let (_dir, mut db, id) = library();
        let first = SaveBoard { new_files: vec![picture("a")], ..save(&id, 0, with_picture("a")) };
        assert_eq!(db.save_board(&first, 1000).unwrap(), BoardSave::Saved { version: 1, kept_files: vec!["a".into()] });
        db.save_board(&save(&id, 1, scene(1)), 1600).unwrap();
        assert_eq!(db.board(&id).unwrap().files, []);
        assert_eq!(reasons(&db, &id), [Reason::Auto]);
        let before = db.board_versions(&id).unwrap()[0].id.clone();
        assert_eq!(db.board_version(&id, &before).unwrap().files[0].file_id, "a");
        let undone = SaveBoard { base_version: 2, ..first };
        assert_eq!(db.save_board(&undone, 1601).unwrap(), BoardSave::Saved { version: 3, kept_files: vec!["a".into()] });
    }

    #[test]
    fn a_picture_that_was_not_sent_is_not_said_to_be_kept() {
        let (_dir, mut db, id) = library();
        assert_eq!(db.save_board(&save(&id, 0, with_picture("b")), 1000).unwrap(), saved(1));
    }

    #[test]
    fn too_many_pictures_do_not_stop_a_save() {
        let (_dir, mut db, id) = library();
        // 3.5 MB of picture each: six are 21 MB, and the seventh would pass the 24 MB.
        let files: Vec<_> = (0..7)
            .map(|n| BoardFile {
                data_url: format!("data:image/png;base64,{}", "A".repeat(3584 * 1024 / 3 * 4)),
                ..picture(&n.to_string())
            })
            .collect();
        let all: Vec<_> = (0..7).map(|n| json!({ "id": format!("p{n}"), "type": "image", "fileId": n.to_string() })).collect();
        let scene = json!({ "elements": all }).to_string();
        let ask = SaveBoard { new_files: files, ..save(&id, 0, scene.clone()) };
        let kept_files = ["0", "1", "2", "3", "4", "5"].map(String::from).to_vec();
        assert_eq!(db.save_board(&ask, 1000).unwrap(), BoardSave::Saved { version: 1, kept_files });
        assert_eq!(db.board(&id).unwrap().scene, scene);
    }

    #[test]
    fn what_is_no_drawing_is_refused_and_nothing_changes() {
        let (_dir, mut db, id) = library();
        let mut large = scene(1);
        large.push_str(&" ".repeat(16 * 1024 * 1024 + 1 - large.len()));
        for bad in ["not json".into(), "{}".into(), "[]".into(), large] {
            assert!(matches!(db.save_board(&save(&id, 0, bad), 1000), Err(Error::Invalid(_))));
        }
        let long = "x".repeat(101);
        let huge = format!("data:image/png;base64,{}", "A".repeat(4 * 1024 * 1024 / 3 * 4 + 8));
        for bad in [
            BoardFile { mime: "text/html".into(), ..picture("a") },
            BoardFile { data_url: "https://x".into(), ..picture("a") },
            picture(&long),
            picture("a b"),
            BoardFile { data_url: huge, ..picture("a") },
        ] {
            let ask = SaveBoard { new_files: vec![bad.clone()], ..save(&id, 0, with_picture(&bad.file_id)) };
            assert!(matches!(db.save_board(&ask, 1000), Err(Error::Invalid(_))), "{} {}", bad.file_id.len(), bad.mime);
        }
        assert!(matches!(db.save_board(&save("nobody", 0, scene(1)), 1000), Err(Error::NotFound("board"))));
        let board = db.board(&id).unwrap();
        assert_eq!((board.version, board.scene.as_str()), (0, ""));
    }

    #[test]
    fn a_saved_board_moves_to_the_top_of_the_list() {
        let (_dir, mut db, drawn) = library();
        let later = db.add_board("Made later", 2000).unwrap().id;
        let order = |db: &crate::Db| db.boards().unwrap().into_iter().map(|b| b.id).collect::<Vec<_>>();
        assert_eq!(order(&db), [later.clone(), drawn.clone()]);
        assert_eq!(db.save_board(&save(&drawn, 0, scene(1)), 3000).unwrap(), saved(1));
        assert_eq!(order(&db), [drawn.clone(), later.clone()]);

        assert_eq!(db.save_board(&save(&later, 7, scene(1)), 4000).unwrap(), BoardSave::ChangedElsewhere { version: 0 });
        assert!(matches!(db.save_board(&save(&later, 0, "not json".into()), 4000), Err(Error::Invalid(_))));
        assert_eq!(order(&db), [drawn, later]);
    }

    #[test]
    fn the_screens_get_and_send_the_names_they_know() {
        let outcomes = [
            (
                BoardSave::Saved { version: 2, kept_files: vec!["a".into()] },
                json!({ "outcome": "saved", "version": 2, "kept_files": ["a"] }),
            ),
            (BoardSave::ChangedElsewhere { version: 2 }, json!({ "outcome": "changed_elsewhere", "version": 2 })),
            (BoardSave::SetAside { version: 2 }, json!({ "outcome": "set_aside", "version": 2 })),
        ];
        for (outcome, written) in outcomes {
            assert_eq!(to_value(&outcome).unwrap(), written);
        }
        let reasons = [
            (Reason::Auto, "auto"),
            (Reason::Shrunk, "shrunk"),
            (Reason::Replaced, "replaced"),
            (Reason::SetAside, "set_aside"),
            (Reason::BeforeRestore, "before_restore"),
        ];
        for (reason, name) in reasons {
            assert_eq!(to_value(reason).unwrap(), json!(name));
        }
        for (choice, name) in [(OnConflict::Ask, "ask"), (OnConflict::KeepMine, "keep_mine"), (OnConflict::SetAside, "set_aside")]
        {
            assert_eq!(from_value::<OnConflict>(json!(name)).unwrap(), choice);
            assert_eq!(to_value(choice).unwrap(), json!(name));
        }

        let sent = json!({
            "id": "b", "scene": "{}", "base_version": 3, "on_conflict": "keep_mine",
            "new_files": [{ "file_id": "a", "mime": "image/png", "data_url": "data:image/png;base64,AAAA" }],
        });
        let ask = SaveBoard { new_files: vec![picture("a")], on_conflict: OnConflict::KeepMine, ..save("b", 3, "{}".into()) };
        assert_eq!(from_value::<SaveBoard>(sent.clone()).unwrap(), ask);
        let mut more = sent.clone();
        more["force"] = json!(true);
        assert!(from_value::<SaveBoard>(more).is_err());
        let mut more = sent;
        more["new_files"][0]["size"] = json!(3);
        assert!(from_value::<SaveBoard>(more).is_err());
    }

    #[test]
    fn half_an_emoji_in_a_text_does_not_stop_a_save() {
        let (_dir, mut db, id) = library();
        // What `JSON.stringify` writes for a text that holds one half of a pair: in an element, and beside them.
        let half =
            r#"{"appState":{"name":"\udc00"},"elements":[{"id":"t","type":"text","text":"half \ud83d here","isDeleted":false}]}"#;
        assert_eq!(db.save_board(&save(&id, 0, half.into()), 1000).unwrap(), saved(1));
        assert_eq!(db.board(&id).unwrap().scene, half);
        assert_eq!(db.boards().unwrap()[0].elements, 1);
        assert_eq!(db.save_board(&save(&id, 1, half.into()), 1001).unwrap(), saved(2));
    }

    #[test]
    fn only_the_shape_of_a_scene_is_checked() {
        let (_dir, mut db, id) = library();
        // Whatever stands in the list counts as an element, unless it says that it was erased.
        let odd =
            r#"{"elements":[1,"x",null,true,[2],{"id":7},{"type":"image","fileId":5},{"isDeleted":true}],"more":{"a":[1]}}"#;
        assert_eq!(db.save_board(&save(&id, 0, odd.into()), 1000).unwrap(), saved(1));
        assert_eq!(db.boards().unwrap()[0].elements, 7);
        for bad in [r#"{"elements":{}}"#, r#"{"elements":null}"#, "[[]]", r#"{"elements":[1,]}"#, r#"{"elements":[]} x"#] {
            assert!(matches!(db.save_board(&save(&id, 1, bad.into()), 1001), Err(Error::Invalid(_))), "{bad}");
        }
    }

    #[test]
    fn a_picture_that_nothing_shows_any_more_is_removed() {
        let (_dir, mut db, id) = library();
        db.save_board(&SaveBoard { new_files: vec![picture("a")], ..save(&id, 0, with_picture("a")) }, 1000).unwrap();
        assert_eq!(stored_rows(&db), [1, 1, 0, 0]);
        db.save_board(&save(&id, 1, scene(1)), 1001).unwrap();
        assert_eq!(stored_rows(&db), [1, 0, 0, 0]);
    }

    #[test]
    fn a_drawing_is_set_aside_again_after_another_one_was() {
        let (_dir, mut db, id) = library();
        db.save_board(&save(&id, 0, scene(3)), 1000).unwrap();
        for (elements, now) in [(4, 1001), (5, 1002), (4, 1003)] {
            let mine = SaveBoard { on_conflict: OnConflict::SetAside, ..save(&id, 0, scene(elements)) };
            assert_eq!(db.save_board(&mine, now).unwrap(), BoardSave::SetAside { version: 1 });
        }
        let aside: Vec<_> = db.board_versions(&id).unwrap().iter().map(|v| (v.reason, v.elements)).collect();
        assert_eq!(aside, [(Reason::SetAside, 4), (Reason::SetAside, 5), (Reason::SetAside, 4)]);
    }

    #[test]
    fn a_save_that_fails_half_way_leaves_everything_as_it_was() {
        let (_dir, mut db, id) = library();
        db.save_board(&save(&id, 0, scene(12)), 1000).unwrap();
        let before = (stored_rows(&db), db.board(&id).unwrap());
        db.conn
            .execute_batch("CREATE TRIGGER refuse BEFORE UPDATE OF scene ON boards BEGIN SELECT RAISE(ABORT, 'refused'); END")
            .unwrap();
        // This save keeps the stored drawing, because most of it goes, and stores a picture, and only then writes the scene.
        let ask = SaveBoard { new_files: vec![picture("a")], ..save(&id, 1, with_picture("a")) };
        assert!(matches!(db.save_board(&ask, 1001), Err(Error::Db(_))));
        assert_eq!((stored_rows(&db), db.board(&id).unwrap()), before);
        db.conn.execute_batch("DROP TRIGGER refuse").unwrap();
        assert_eq!(db.save_board(&ask, 1002).unwrap(), BoardSave::Saved { version: 2, kept_files: vec!["a".into()] });
        assert_eq!(stored_rows(&db), [1, 1, 1, 0]);
        assert_eq!(reasons(&db, &id), [Reason::Shrunk]);
    }

    #[test]
    fn two_saves_from_one_version_at_once_one_is_stored_and_the_other_is_told() {
        for round in 0..60 {
            let dir = tempfile::tempdir().unwrap();
            let file = dir.path().join("bob.db");
            let mut one = Db::open(&file).unwrap();
            let id = one.add_board("Board", 1000).unwrap().id;
            one.save_board(&save(&id, 0, scene(5)), 1000).unwrap();
            let mut other = Db::open(&file).unwrap();
            let start = std::sync::Barrier::new(2);
            let outcomes = std::thread::scope(|scope| {
                let first = scope.spawn(|| {
                    start.wait();
                    one.save_board(&save(&id, 1, scene(6)), 1001)
                });
                let second = scope.spawn(|| {
                    start.wait();
                    other.save_board(&save(&id, 1, scene(7)), 1001)
                });
                [first.join().unwrap(), second.join().unwrap()]
            });
            let stored = outcomes.iter().filter(|o| matches!(o, Ok(BoardSave::Saved { version: 2, .. }))).count();
            let told = outcomes.iter().filter(|o| matches!(o, Ok(BoardSave::ChangedElsewhere { version: 2 }))).count();
            assert_eq!((stored, told), (1, 1), "round {round}: {outcomes:?}");
        }
    }

    /// The three elements that one piece is made of.
    fn piece(id: &str) -> String {
        format!(
            r#"{{"id":"{id}-icon","type":"image","fileId":"icon-cache","customData":{{"bob":{{"v":1,"role":"icon","owner":"{id}"}}}}}},
               {{"id":"{id}-caption","type":"text","customData":{{"bob":{{"v":1,"role":"caption","owner":"{id}"}}}}}},
               {{"id":"{id}-body","type":"rectangle","customData":{{"bob":{{"v":1,"role":"body","owner":"{id}","label":"Cache"}}}}}}"#
        )
    }

    fn scene_of(elements: &[String]) -> String {
        format!(r#"{{"elements":[{}]}}"#, elements.join(","))
    }

    #[test]
    fn a_piece_counts_as_one_element() {
        let drawn = read_scene(&scene_of(&[piece("a"), piece("b")])).unwrap();
        assert_eq!(drawn.elements, 2);
        assert_eq!(drawn.ids, BTreeSet::from(["a-body".to_string(), "b-body".to_string()]));
        assert!(drawn.files.is_empty());
    }

    #[test]
    fn a_drawn_piece_counts_as_one_element() {
        let parts = ["outline", "caption", "small", "kept", "body"].map(|role| {
            format!(r#"{{"id":"a-{role}","type":"line","customData":{{"bob":{{"v":1,"role":"{role}","owner":"a"}}}}}}"#)
        });
        assert_eq!(read_scene(&scene_of(&parts)).unwrap().elements, 1);
    }

    #[test]
    fn a_group_counts_as_one_element() {
        let parts = ["group", "tag", "title"].map(|role| {
            format!(r#"{{"id":"g-{role}","type":"rectangle","customData":{{"bob":{{"v":1,"role":"{role}","owner":"g"}}}}}}"#)
        });
        assert_eq!(read_scene(&scene_of(&parts)).unwrap().elements, 1);
    }

    #[test]
    fn an_icon_is_no_picture_of_the_board() {
        let loose = r#"{"id":"x","type":"image","fileId":"icon-si-redis"}"#.to_string();
        let photo = r#"{"id":"y","type":"image","fileId":"abc"}"#.to_string();
        let drawn = read_scene(&scene_of(&[loose, photo])).unwrap();
        assert_eq!(drawn.files, BTreeSet::from(["abc".to_string()]));
        assert_eq!(drawn.elements, 2);
    }

    #[test]
    fn odd_custom_data_does_not_stop_a_save() {
        let odd = [
            r#"5"#,
            r#""x""#,
            "null",
            "[]",
            r#"{"bob":7}"#,
            r#"{"bob":{"role":3}}"#,
            r#"{"bob":{"role":"body","label":"\ud83d"}}"#,
        ]
        .map(|custom| format!(r#"{{"id":"e","type":"rectangle","customData":{custom}}}"#));
        assert_eq!(read_scene(&scene_of(&odd)).unwrap().elements, 7);
    }

    #[test]
    fn custom_data_that_cannot_be_read_marks_no_helper() {
        // Half an emoji, either half, and a number that no float holds, wherever the mark is looked for.
        let mut odd = Vec::new();
        for bad in [r#""\ud83d""#, r#""\udc00""#, "1e400", "-1e400"] {
            odd.push(bad.to_string());
            odd.push(format!(r#"{{"bob":{bad}}}"#));
            odd.push(format!(r#"{{"bob":{{"role":{bad}}}}}"#));
        }
        for key in [r"\ud83d", r"\udc00"] {
            odd.push(format!(r#"{{"{key}":1}}"#));
            odd.push(format!(r#"{{"bob":{{"{key}":1}}}}"#));
        }
        let all: Vec<_> = odd
            .iter()
            .enumerate()
            .map(|(n, custom)| format!(r#"{{"id":"e{n}","type":"rectangle","customData":{custom}}}"#))
            .collect();
        for element in &all {
            let drawn = read_scene(&scene_of(std::slice::from_ref(element))).expect(element);
            assert_eq!((drawn.elements, drawn.ids.len()), (1, 1), "{element}");
        }

        let (_dir, mut db, id) = library();
        let stored = scene_of(&all);
        let count = i64::try_from(all.len()).unwrap();
        assert_eq!(db.save_board(&save(&id, 0, stored.clone()), 1000).unwrap(), saved(1));
        assert_eq!(db.boards().unwrap()[0].elements, count);
        // Read back, every element is still there, so saving it again loses nothing.
        assert_eq!(db.save_board(&save(&id, 1, stored.clone()), 1001).unwrap(), saved(2));
        assert_eq!(reasons(&db, &id), []);
        assert_eq!(db.save_board(&save(&id, 2, scene(0)), 1002).unwrap(), saved(3));
        assert_eq!(reasons(&db, &id), [Reason::Shrunk]);
        assert_eq!(db.board_versions(&id).unwrap()[0].elements, count);
    }

    #[test]
    fn an_icon_that_is_sent_is_not_stored() {
        let (_dir, mut db, id) = library();
        let ask = SaveBoard { new_files: vec![picture("icon-cache")], ..save(&id, 0, with_picture("icon-cache")) };
        assert_eq!(db.save_board(&ask, 1000).unwrap(), saved(1));
        assert_eq!(stored_rows(&db), [1, 0, 0, 0]);
    }

    #[test]
    fn losing_most_pieces_keeps_a_version() {
        let (_dir, mut db, id) = library();
        db.save_board(&save(&id, 0, scene_of(&["a", "b", "c", "d"].map(piece))), 1000).unwrap();
        db.save_board(&save(&id, 1, scene_of(&[piece("a")])), 1001).unwrap();
        assert_eq!(reasons(&db, &id), [Reason::Shrunk]);
        assert_eq!(db.board_versions(&id).unwrap()[0].elements, 4);
    }
}
