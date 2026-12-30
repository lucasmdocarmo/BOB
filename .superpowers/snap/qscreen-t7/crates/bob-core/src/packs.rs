//! The icon packs of the makers, which the learner downloads, and BOB reads and keeps in the library.

mod known;
mod source;
mod svg;

use std::path::Path;

use rusqlite::{OptionalExtension, TransactionBehavior, params};
use serde::Serialize;

use crate::{Db, Error, Result};
use known::{Found, Known, PACKS, recognised};
use source::Source;

/// The most icons of a pack.
const ICONS_LIMIT: usize = 3_000;
/// The most that the drawings of a pack take together, in bytes: the clean ones, and the refused ones as they were.
const DRAWINGS_LIMIT: usize = 16 * 1024 * 1024;

const UNUSABLE: &str = "BOB could not use the icons of this pack.";

/// An icon of a pack.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct PackIcon {
    pub id: String,
    pub name: String,
    /// The drawing, as the filter wrote it.
    pub svg: String,
}

/// One of the five packs, and whether the library has it.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct IconPack {
    pub id: String,
    pub name: String,
    /// How many icons of it the library has.
    pub icons: i64,
    /// When it was added, or nothing when it is not there.
    pub added_at: Option<i64>,
}

/// What became of a pack that was added.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct PackAdded {
    pub pack: IconPack,
    /// The names of the icons that were left out.
    pub skipped: Vec<String>,
}

/// A pack as it was read, not yet in the library.
#[derive(Debug)]
pub struct ReadPack {
    pub(crate) pack: &'static Known,
    /// By their ids.
    pub(crate) icons: Vec<PackIcon>,
    /// The names of the icons that were left out: they cannot be read, or the filter refuses them.
    pub(crate) skipped: Vec<String>,
}

/// Reads the zip or the folder that the learner chose. Nothing but names is read before it is known as a pack.
///
/// # Errors
///
/// [`Error::Invalid`], with the sentence for the learner, when it is not one of the five packs or cannot be used.
pub fn read_icon_pack(chosen: &Path) -> Result<ReadPack> {
    let mut source = Source::open(chosen)?;
    let (pack, found) = recognised(source.paths())?;
    if found.len() > ICONS_LIMIT {
        return Err(Error::Invalid(UNUSABLE.into()));
    }
    let mut icons = Vec::new();
    let mut skipped = Vec::new();
    let mut size = 0;
    for Found { at, id, name } in found {
        let file = source.read(at).unwrap_or_default();
        match svg::drawing(&file, pack.ground) {
            Ok(svg) => {
                size += svg.len();
                icons.push(PackIcon { id, name, svg });
            }
            // What is refused took its time too.
            Err(_) => {
                size += file.len();
                skipped.push(name);
            }
        }
        if size > DRAWINGS_LIMIT {
            return Err(Error::Invalid(UNUSABLE.into()));
        }
    }
    if icons.is_empty() {
        return Err(Error::Invalid(UNUSABLE.into()));
    }
    Ok(ReadPack { pack, icons, skipped })
}

/// The page on which the maker of a pack offers it.
///
/// # Errors
///
/// [`Error::NotFound`] when BOB knows no pack with this id.
pub fn icon_pack_page(id: &str) -> Result<&'static str> {
    PACKS.iter().find(|pack| pack.id == id).map(|pack| pack.page).ok_or(Error::NotFound("icon pack"))
}

impl Db {
    /// The five packs that BOB can read, in the order in which it shows them, with what the library has of each.
    ///
    /// # Errors
    ///
    /// [`Error::Db`] when the library cannot be read.
    pub fn icon_packs(&self) -> Result<Vec<IconPack>> {
        let mut stored = self.conn.prepare(
            "SELECT added_at, (SELECT count(*) FROM pack_icons WHERE pack_id = icon_packs.id) FROM icon_packs WHERE id = ?1",
        )?;
        let mut packs = Vec::new();
        for Known { id, name, .. } in &PACKS {
            let there = stored.query_row([id], |row| Ok((row.get(0)?, row.get(1)?))).optional()?;
            let (added_at, icons) = there.map_or((None, 0), |(added_at, icons)| (Some(added_at), icons));
            packs.push(IconPack { id: (*id).into(), name: (*name).into(), icons, added_at });
        }
        Ok(packs)
    }

    /// The icons of all packs in the library, by their ids. Where two packs have an icon with the same id, it is the
    /// one of the pack whose own id sorts first: `gcp-core`, with Google's new icons, before `gcp-legacy`.
    ///
    /// # Errors
    ///
    /// [`Error::Db`] when the library cannot be read.
    pub fn pack_icons(&self) -> Result<Vec<PackIcon>> {
        let mut icons = self
            .conn
            .prepare("SELECT id, name, svg FROM pack_icons ORDER BY id, pack_id")?
            .query_map([], |row| Ok(PackIcon { id: row.get(0)?, name: row.get(1)?, svg: row.get(2)? }))?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        icons.dedup_by(|later, first| later.id == first.id);
        Ok(icons)
    }

    /// Puts a pack in the library, added at `now`. If the pack is there already, the new one takes its place, and icons
    /// that only the old one had are gone. All of it happens in one transaction.
    ///
    /// # Errors
    ///
    /// [`Error::Db`] when the library cannot be written. Then the old pack stays as it was.
    pub fn put_icon_pack(&mut self, read: ReadPack, now: i64) -> Result<PackAdded> {
        let ReadPack { pack: &Known { id, name, .. }, icons, skipped } = read;
        let tx = self.conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        // The table's `ON DELETE CASCADE` takes the old icons along.
        tx.execute("DELETE FROM icon_packs WHERE id = ?1", [id])?;
        tx.execute("INSERT INTO icon_packs (id, added_at) VALUES (?1, ?2)", params![id, now])?;
        let mut add = tx.prepare("INSERT INTO pack_icons (pack_id, id, name, svg) VALUES (?1, ?2, ?3, ?4)")?;
        for icon in &icons {
            add.execute(params![id, icon.id, icon.name, icon.svg])?;
        }
        drop(add);
        tx.commit()?;
        let icons = i64::try_from(icons.len()).unwrap_or(i64::MAX);
        Ok(PackAdded { pack: IconPack { id: id.into(), name: name.into(), icons, added_at: Some(now) }, skipped })
    }

    /// Takes a pack and its icons out of the library.
    ///
    /// # Errors
    ///
    /// [`Error::NotFound`] when the library does not have the pack, and [`Error::Db`] when it cannot be written.
    pub fn remove_icon_pack(&mut self, id: &str) -> Result<()> {
        let gone = self.conn.execute("DELETE FROM icon_packs WHERE id = ?1", [id])?;
        if gone == 0 { Err(Error::NotFound("icon pack")) } else { Ok(()) }
    }
}

/// Packs for the tests: names as in the real ones, each with a square of ours.
#[cfg(test)]
pub(crate) mod packed {
    use std::fs;
    use std::io::{Cursor, Write};
    use std::path::Path;

    use zip::write::SimpleFileOptions;
    use zip::{CompressionMethod, ZipWriter};

    pub(crate) const SQUARE: &str =
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18"><path fill="#0078d4" d="M0 0h18v18H0z"/></svg>"##;

    /// Paths, each with what the file holds.
    pub(crate) type Files = Vec<(String, Vec<u8>)>;

    /// A pack of Azure with so many icons, "Thing 0" and on.
    pub(crate) fn azure(icons: usize) -> Files {
        (0..icons).map(|n| (azure_path(n), SQUARE.into())).collect()
    }

    pub(crate) fn azure_path(n: usize) -> String {
        format!("Azure_Public_Service_Icons/Icons/compute/{n:05}-icon-service-Thing-{n}.svg")
    }

    /// The files as a zip, packed or as they are.
    pub(crate) fn zipped(files: &Files, method: CompressionMethod) -> Vec<u8> {
        let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
        let options = SimpleFileOptions::default().compression_method(method);
        for (path, content) in files {
            zip.start_file(path.as_str(), options).unwrap();
            zip.write_all(content).unwrap();
        }
        zip.finish().unwrap().into_inner()
    }

    /// The files as Safari leaves them after a download.
    pub(crate) fn unpacked(files: &Files, folder: &Path) {
        for (path, content) in files {
            let file = folder.join(path);
            fs::create_dir_all(file.parent().unwrap()).unwrap();
            fs::write(file, content).unwrap();
        }
    }
}

#[cfg(test)]
mod tests {
    use std::collections::{BTreeMap, BTreeSet};
    use std::fs::{self, File};
    use std::path::PathBuf;
    use std::time::{Duration, Instant};

    use quick_xml::escape::resolve_predefined_entity;
    use quick_xml::events::Event;
    use quick_xml::{Reader, XmlVersion};
    use serde_json::{Value, json, to_value};
    use tempfile::TempDir;
    use zip::CompressionMethod;

    use super::packed::{Files, SQUARE, azure, azure_path, unpacked, zipped};
    use super::svg::Refused;
    use super::*;
    use crate::saving::drawing::library;

    const UNKNOWN: &str = "BOB does not know this pack. It reads the icon packs of AWS, Azure, Google Cloud (core products \
        and legacy) and the CNCF, as the zip or as the unpacked folder.";
    const TOO_MANY: &str = "This holds more than 20,000 files. Choose the pack itself.";
    const TOO_LARGE: &str = "This file is larger than 1 GB, which no icon pack is.";
    const NO_ZIP: &str = "BOB cannot read this file as a zip. Download it again.";
    const UNUSABLE: &str = "BOB could not use the icons of this pack.";

    /// A file `pack.zip` with these bytes, in a folder of its own.
    fn saved(bytes: &[u8]) -> (TempDir, PathBuf) {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("pack.zip");
        fs::write(&file, bytes).unwrap();
        (folder, file)
    }

    fn read_zip(files: &Files) -> Result<ReadPack> {
        let (_folder, file) = saved(&zipped(files, CompressionMethod::Deflated));
        read_icon_pack(&file)
    }

    fn refusal(chosen: &Path) -> String {
        read_icon_pack(chosen).unwrap_err().to_string()
    }

    /// Everything below a folder, by its path.
    fn all_below(folder: &Path) -> Vec<PathBuf> {
        let mut found = Vec::new();
        for entry in fs::read_dir(folder).unwrap() {
            let path = entry.unwrap().path();
            if path.is_dir() {
                found.extend(all_below(&path));
            }
            found.push(path);
        }
        found.sort();
        found
    }

    /// Changes every header of a zip that begins with `magic`.
    fn patched(mut zip: Vec<u8>, magic: &[u8; 4], change: impl Fn(&mut [u8])) -> Vec<u8> {
        let headers: Vec<usize> = (0..zip.len()).filter(|&at| zip[at..].starts_with(magic)).collect();
        assert!(!headers.is_empty());
        for at in headers {
            change(&mut zip[at..]);
        }
        zip
    }

    const LOCAL: &[u8; 4] = b"PK\x03\x04";
    const CENTRAL: &[u8; 4] = b"PK\x01\x02";

    #[test]
    fn a_zip_and_its_unpacked_folder_give_the_same_icons() {
        let mut files = azure(100);
        files.push(("Azure_Public_Service_Icons/Terms.pdf".into(), b"%PDF".to_vec()));
        files.push((azure_path(500), b"<svg".to_vec()));
        let zip = read_zip(&files).unwrap();
        assert_eq!((zip.pack.id, zip.icons.len(), &zip.skipped[..]), ("azure", 100, &["Thing 500".to_owned()][..]));

        let around = tempfile::tempdir().unwrap();
        unpacked(&files, around.path());
        let pack = around.path().join("Azure_Public_Service_Icons");
        for chosen in [pack.join("Icons"), pack, around.path().to_owned()] {
            let folder = read_icon_pack(&chosen).unwrap();
            assert_eq!(folder.pack.id, "azure");
            assert_eq!((folder.icons, folder.skipped), (zip.icons.clone(), zip.skipped.clone()));
        }
    }

    #[test]
    fn an_icon_is_its_id_its_name_and_a_clean_drawing() {
        let mut files = azure(100);
        files[3].1 =
            br##"<svg viewBox="0 0 18 18" onload="alert(1)"><script>alert(1)</script><path d="M0 0h9v9H0z"/></svg>"##.into();
        let read = read_zip(&files).unwrap();
        let icon = read.icons.iter().find(|icon| icon.id == "icon-azure-thing-3").unwrap();
        assert_eq!(icon.svg, svg::drawing(&files[3].1, known::PACKS[1].ground).unwrap());
        assert!(!icon.svg.contains("alert"));
        assert_eq!(to_value(icon).unwrap(), json!({ "id": "icon-azure-thing-3", "name": "Thing 3", "svg": icon.svg }));
    }

    #[test]
    fn an_icon_that_the_filter_refuses_is_named_and_the_others_stay() {
        let mut files = azure(100);
        files[41].1 = SQUARE.replace("<path", "<text>41</text><path").into();
        let read = read_zip(&files).unwrap();
        assert_eq!((read.icons.len(), read.skipped), (99, vec!["Thing 41".to_owned()]));
        assert!(read.icons.iter().all(|icon| icon.id != "icon-azure-thing-41"));
    }

    #[test]
    fn an_icon_that_cannot_be_read_is_named_and_the_others_stay() {
        // A byte of the first drawing is another one than when it was packed, as after a bad download.
        let mut zip = zipped(&azure(100), CompressionMethod::Stored);
        let blue = zip.windows(7).position(|bytes| bytes == b"#0078d4").unwrap();
        zip[blue + 1] = b'9';
        let (_folder, file) = saved(&zip);
        let read = read_icon_pack(&file).unwrap();
        assert_eq!((read.icons.len(), read.skipped), (99, vec!["Thing 0".to_owned()]));
    }

    #[test]
    fn a_zip_entry_never_becomes_a_file() {
        let mut files = azure(100);
        files.extend(["../../out.svg", "/etc/x.svg", "Icons/../../../up.svg"].map(|path| (path.to_owned(), SQUARE.into())));
        let folder = tempfile::tempdir().unwrap();
        let inside = folder.path().join("a/b/c");
        fs::create_dir_all(&inside).unwrap();
        let chosen = inside.join("pack.zip");
        let zip = zipped(&files, CompressionMethod::Deflated);
        for path in ["../../out.svg", "/etc/x.svg"] {
            assert!(zip.windows(path.len()).any(|bytes| bytes == path.as_bytes()), "the zip has no entry {path}");
        }
        fs::write(&chosen, zip).unwrap();

        let before = all_below(folder.path());
        assert_eq!(read_icon_pack(&chosen).unwrap().icons.len(), 100);
        assert_eq!(all_below(folder.path()), before);
        assert!(!Path::new("/etc/x.svg").exists());
    }

    #[test]
    fn an_entry_that_grows_is_stopped() {
        let mut files = azure(100);
        files.push((azure_path(777), vec![b' '; 100 * 1024 * 1024]));
        let (_folder, file) = saved(&zipped(&files, CompressionMethod::Deflated));
        assert!(fs::metadata(&file).unwrap().len() < 1024 * 1024);
        let start = Instant::now();
        let read = read_icon_pack(&file).unwrap();
        assert!(start.elapsed() < Duration::from_secs(1), "{:?}", start.elapsed());
        assert_eq!((read.icons.len(), read.skipped), (100, vec!["Thing 777".to_owned()]));
    }

    #[test]
    fn a_link_in_a_folder_is_not_followed() {
        let elsewhere = tempfile::tempdir().unwrap();
        unpacked(&azure(100), elsewhere.path());
        let folder = tempfile::tempdir().unwrap();
        std::os::unix::fs::symlink(elsewhere.path(), folder.path().join("linked")).unwrap();
        // A link to a folder around it has no end.
        std::os::unix::fs::symlink(folder.path(), folder.path().join("again")).unwrap();
        assert_eq!(refusal(folder.path()), UNKNOWN);

        unpacked(&azure(100), folder.path());
        std::os::unix::fs::symlink(elsewhere.path().join(azure_path(1)), folder.path().join(azure_path(900))).unwrap();
        let read = read_icon_pack(folder.path()).unwrap();
        assert_eq!((read.icons.len(), read.skipped.len()), (100, 0));
    }

    #[test]
    fn a_folder_with_too_many_files_is_refused() {
        let folder = tempfile::tempdir().unwrap();
        for n in 0..20_001 {
            File::create(folder.path().join(n.to_string())).unwrap();
        }
        let start = Instant::now();
        assert_eq!(refusal(folder.path()), TOO_MANY);
        assert!(start.elapsed() < Duration::from_secs(2), "{:?}", start.elapsed());
        fs::remove_file(folder.path().join("0")).unwrap();
        assert_eq!(refusal(folder.path()), UNKNOWN);
    }

    #[test]
    fn a_zip_with_too_many_files_is_refused() {
        let zip_of = |files: usize| {
            let files = (0..files).map(|n| (n.to_string(), Vec::new())).collect();
            saved(&zipped(&files, CompressionMethod::Stored))
        };
        assert_eq!(refusal(&zip_of(20_001).1), TOO_MANY);
        assert_eq!(refusal(&zip_of(20_000).1), UNKNOWN);
    }

    #[test]
    fn a_file_that_is_no_zip_is_refused() {
        let whole = zipped(&azure(100), CompressionMethod::Deflated);
        for bytes in [&b""[..], b"notes", SQUARE.as_bytes(), &whole[..whole.len() / 2], &whole[..whole.len() - 1]] {
            assert_eq!(refusal(&saved(bytes).1), NO_ZIP);
        }
        // A zip with nothing in it is one.
        assert_eq!(refusal(&saved(&zipped(&Vec::new(), CompressionMethod::Stored)).1), UNKNOWN);
    }

    #[test]
    fn a_zip_over_a_gigabyte_is_refused() {
        let (_folder, file) = saved(b"");
        // Nothing is written: the file only says that it is as large.
        File::options().write(true).open(&file).unwrap().set_len(1024 * 1024 * 1024 + 1).unwrap();
        assert_eq!(refusal(&file), TOO_LARGE);
        File::options().write(true).open(&file).unwrap().set_len(1024 * 1024 * 1024).unwrap();
        assert_eq!(refusal(&file), NO_ZIP);
    }

    #[test]
    fn a_zip_with_a_password_gives_a_sentence() {
        let zip = zipped(&azure(100), CompressionMethod::Stored);
        let zip = patched(zip, LOCAL, |header| header[6] |= 1);
        let zip = patched(zip, CENTRAL, |header| header[8] |= 1);
        assert_eq!(refusal(&saved(&zip).1), UNUSABLE);
    }

    #[test]
    fn a_pack_without_one_good_icon_is_refused() {
        let files = azure(100).into_iter().map(|(path, _)| (path, b"<svg".to_vec())).collect();
        assert_eq!(read_zip(&files).unwrap_err().to_string(), UNUSABLE);
    }

    #[test]
    fn a_pack_with_more_icons_than_any_has_is_refused() {
        assert_eq!(read_zip(&azure(3_001)).unwrap_err().to_string(), UNUSABLE);
        assert_eq!(read_zip(&azure(3_000)).unwrap().icons.len(), 3_000);
    }

    #[test]
    fn a_pack_with_more_drawing_than_any_has_is_refused() {
        // Drawings of 170 KB that stay as they are, but for the first tag.
        let long = format!(r#"<svg viewBox="0 0 9 9"><path d="M0 0{}"/></svg>"#, "h9v9h-9z".repeat(170 * 128));
        let with = |icons: usize| {
            let files = azure(100).into_iter().enumerate();
            files.map(|(n, (path, square))| (path, if n < icons { long.clone().into() } else { square })).collect::<Files>()
        };
        // 95 of them have 15.8 MB, and 97 have 16.1 MB.
        assert_eq!(read_zip(&with(95)).unwrap().icons.len(), 100);
        assert_eq!(read_zip(&with(97)).unwrap_err().to_string(), UNUSABLE);
    }

    #[test]
    fn large_icons_that_are_refused_end_the_reading_too() {
        // Each takes the filter some time, and a small zip can have 3,000 of them.
        let mut large = SQUARE.replace("<path", "<text/><path").into_bytes();
        large.resize(512 * 1024, b' ');
        let with = |refused: usize| {
            let files = azure(100).into_iter().enumerate();
            files.map(|(n, (path, square))| (path, if n < refused { large.clone() } else { square })).collect::<Files>()
        };
        let read = read_zip(&with(31)).unwrap();
        assert_eq!((read.icons.len(), read.skipped.len()), (69, 31));
        assert_eq!(read_zip(&with(33)).unwrap_err().to_string(), UNUSABLE);
    }

    /// A pack that was read, with these icons: the id and the name of each. The drawing says whose it is.
    fn read_of(id: &str, icons: &[(&str, &str)]) -> ReadPack {
        let pack = PACKS.iter().find(|pack| pack.id == id).unwrap();
        let icons = icons.iter().map(|&(icon, name)| PackIcon { id: icon.into(), name: name.into(), svg: drawn_by(id) });
        ReadPack { pack, icons: icons.collect(), skipped: Vec::new() }
    }

    fn drawn_by(pack: &str) -> String {
        format!("<svg><!-- {pack} --></svg>")
    }

    /// The pack in the list of all five.
    fn pack_of(db: &Db, id: &str) -> IconPack {
        db.icon_packs().unwrap().into_iter().find(|pack| pack.id == id).unwrap()
    }

    /// Of each icon that the screens get, its id and the pack that drew it.
    fn shown(db: &Db) -> Vec<(String, String)> {
        db.pack_icons().unwrap().into_iter().map(|icon| (icon.id, icon.svg)).collect()
    }

    #[test]
    fn icon_packs_names_all_five() {
        let (_dir, db, _) = library();
        let packs = db.icon_packs().unwrap();
        let none = |id: &str, name: &str| IconPack { id: id.into(), name: name.into(), icons: 0, added_at: None };
        assert_eq!(
            packs,
            [
                none("aws", "AWS"),
                none("azure", "Azure"),
                none("gcp-core", "Google Cloud, core products"),
                none("gcp-legacy", "Google Cloud, legacy"),
                none("cncf", "CNCF projects"),
            ]
        );
        assert_eq!(db.pack_icons().unwrap(), []);
    }

    #[test]
    fn a_pack_that_is_added_again_replaces_the_old_one() {
        let (_dir, mut db, _) = library();
        let mut files = azure(102);
        files[101].1 = b"<svg".to_vec();
        let first = db.put_icon_pack(read_zip(&files).unwrap(), 1000).unwrap();
        let azure_with = |icons, added_at| IconPack { id: "azure".into(), name: "Azure".into(), icons, added_at: Some(added_at) };
        assert_eq!(first, PackAdded { pack: azure_with(101, 1000), skipped: vec!["Thing 101".into()] });
        assert_eq!(pack_of(&db, "azure"), first.pack);
        assert!(db.pack_icons().unwrap().iter().any(|icon| icon.id == "icon-azure-thing-100"));

        let next = read_zip(&azure(100)).unwrap();
        let mut expected = next.icons.clone();
        expected.sort_by(|one, other| one.id.cmp(&other.id));
        let second = db.put_icon_pack(next, 2000).unwrap();
        assert_eq!(second, PackAdded { pack: azure_with(100, 2000), skipped: vec![] });
        assert_eq!(pack_of(&db, "azure"), second.pack);
        assert_eq!(db.pack_icons().unwrap(), expected);
    }

    #[test]
    fn googles_new_icon_wins_and_the_old_one_comes_back() {
        let (_dir, mut db, _) = library();
        let of = |icon: &str, pack: &str| (icon.to_owned(), drawn_by(pack));
        db.put_icon_pack(read_of("gcp-core", &[("icon-gcp-bigquery", "BigQuery"), ("icon-gcp-gke", "GKE")]), 1000).unwrap();
        let legacy = [("icon-gcp-access", "Access"), ("icon-gcp-bigquery", "Bigquery"), ("icon-gcp-zone", "Zone")];
        db.put_icon_pack(read_of("gcp-legacy", &legacy), 2000).unwrap();
        db.put_icon_pack(read_of("cncf", &[("icon-cncf-argo", "Argo")]), 3000).unwrap();
        let (argo, access, zone) =
            (of("icon-cncf-argo", "cncf"), of("icon-gcp-access", "gcp-legacy"), of("icon-gcp-zone", "gcp-legacy"));
        assert_eq!(
            shown(&db),
            [argo.clone(), access.clone(), of("icon-gcp-bigquery", "gcp-core"), of("icon-gcp-gke", "gcp-core"), zone.clone()]
        );
        assert_eq!((pack_of(&db, "gcp-core").icons, pack_of(&db, "gcp-legacy").icons), (2, 3));

        db.remove_icon_pack("gcp-core").unwrap();
        assert_eq!(shown(&db), [argo, access, of("icon-gcp-bigquery", "gcp-legacy"), zone]);
        assert_eq!((pack_of(&db, "gcp-core").icons, pack_of(&db, "gcp-core").added_at), (0, None));
        assert_eq!((pack_of(&db, "gcp-legacy").icons, pack_of(&db, "gcp-legacy").added_at), (3, Some(2000)));
    }

    #[test]
    fn a_failure_while_writing_leaves_the_old_pack() {
        let (_dir, mut db, _) = library();
        db.put_icon_pack(read_zip(&azure(100)).unwrap(), 1000).unwrap();
        let before = (db.icon_packs().unwrap(), db.pack_icons().unwrap());
        assert_eq!(before.1.len(), 100);
        db.conn
            .execute_batch(
                "CREATE TRIGGER full BEFORE INSERT ON pack_icons WHEN (SELECT count(*) FROM pack_icons) >= 9
                 BEGIN SELECT RAISE(FAIL, 'the disk is full'); END",
            )
            .unwrap();
        let why = db.put_icon_pack(read_zip(&azure(101)).unwrap(), 2000).unwrap_err();
        assert!(matches!(&why, Error::Db(_)) && why.to_string().contains("the disk is full"), "{why}");
        assert_eq!((db.icon_packs().unwrap(), db.pack_icons().unwrap()), before);
    }

    #[test]
    fn removing_a_pack_that_is_not_there_says_so() {
        let (_dir, mut db, _) = library();
        db.put_icon_pack(read_of("cncf", &[("icon-cncf-argo", "Argo")]), 1000).unwrap();
        for id in ["azure", "nobody", ""] {
            assert!(matches!(db.remove_icon_pack(id), Err(Error::NotFound("icon pack"))), "{id}");
        }
        assert_eq!(pack_of(&db, "cncf").icons, 1);
        db.remove_icon_pack("cncf").unwrap();
        assert_eq!(db.pack_icons().unwrap(), []);
        assert!(matches!(db.remove_icon_pack("cncf"), Err(Error::NotFound("icon pack"))));
    }

    #[test]
    fn what_is_not_there_gives_a_sentence_with_the_cause() {
        let folder = tempfile::tempdir().unwrap();
        let sentence = refusal(&folder.path().join("gone.zip"));
        assert!(sentence.starts_with("BOB could not read what was chosen: "), "{sentence}");
    }

    // The rest is for the packs that the learner downloaded, which are not in the repo.

    #[test]
    #[ignore = "needs the packs that Lucas downloaded"]
    fn the_real_packs() {
        let Some(folder) = std::env::var_os("BOB_PACKS") else {
            panic!("Set BOB_PACKS to the folder that holds the icon packs you downloaded, as zips or unpacked folders.");
        };
        let mut chosen: Vec<PathBuf> = fs::read_dir(folder)
            .expect("BOB_PACKS names no folder that can be read.")
            .map(|entry| entry.unwrap().path())
            .filter(|path| !path.file_name().unwrap().to_string_lossy().starts_with('.'))
            .filter(|path| path.is_dir() || path.extension().is_some_and(|end| end.eq_ignore_ascii_case("zip")))
            .collect();
        chosen.sort();
        assert!(!chosen.is_empty(), "BOB_PACKS holds no zip and no folder.");
        let (mut brought, mut seen, mut not_read) = (BTreeMap::new(), Vec::new(), Vec::new());
        for path in &chosen {
            match look_at(path, &mut brought) {
                Ok(pack) => seen.push((pack, path)),
                Err(why) => not_read.push(format!("{}: {why}", path.display())),
            }
        }

        let catalogue: Value = serde_json::from_str(include_str!("../../../catalogue/catalogue.json")).unwrap();
        let (mut named_at_all, mut unbrought) = (BTreeSet::new(), BTreeSet::new());
        eprintln!("\n== The catalogue. A pack that is not in BOB_PACKS brings none of its ids.");
        for entry in catalogue["entries"].as_array().unwrap() {
            let Some(named) = entry.get("pack") else { continue };
            let named: Vec<&str> = named.as_array().unwrap().iter().map(|id| id.as_str().unwrap()).collect();
            named_at_all.extend(named.iter().copied());
            unbrought.extend(named.iter().copied().filter(|&id| id != EARLIER_NAME && !brought.contains_key(id)));
            if named.iter().all(|id| !brought.contains_key(*id)) {
                eprintln!("no icon for the entry {}", entry["id"].as_str().unwrap());
            }
        }
        for id in &unbrought {
            eprintln!("no pack brought {id}");
        }
        spellings(&brought, &named_at_all, &unbrought);

        for pack in &PACKS {
            let copies: Vec<_> = seen.iter().filter(|(id, _)| *id == pack.id).map(|(_, path)| path.display()).collect();
            match copies.len() {
                0 => eprintln!("not read: {}", pack.name),
                1 => {}
                _ => eprintln!("{} is there more than once: {copies:?}", pack.name),
            }
        }
        assert!(not_read.is_empty(), "These were not read:\n{}", not_read.join("\n"));
    }

    /// AWS's earlier name for a service, which the catalogue keeps beside the new one.
    const EARLIER_NAME: &str = "icon-aws-amazon-quicksight";

    /// The maker in an id: `aws` for the services and for the parts of services.
    fn maker(id: &str) -> &str {
        id.split('-').nth(1).unwrap_or_default()
    }

    /// Where a maker's pack did not bring an id that the catalogue names, prints what it brought that no entry names, so
    /// that the right spelling can be read. Those that share a word with a missing id come first.
    fn spellings(brought: &BTreeMap<String, String>, named: &BTreeSet<&str>, unbrought: &BTreeSet<&str>) {
        // Words that half the ids of a maker have.
        let common = ["icon", "aws", "res", "amazon", "azure", "gcp", "google", "cloud", "cncf"];
        let words = |id: &str| id.split('-').filter(|word| !common.contains(word)).map(str::to_owned).collect::<Vec<_>>();
        let makers: BTreeSet<&str> = brought.keys().map(|id| maker(id)).collect();
        for of in makers {
            let missing: Vec<&str> = unbrought.iter().copied().filter(|id| maker(id) == of).collect();
            if missing.is_empty() {
                continue;
            }
            let wanted: BTreeSet<String> = missing.iter().flat_map(|id| words(id)).collect();
            let (near, rest): (Vec<_>, Vec<_>) = brought
                .iter()
                .filter(|(id, _)| maker(id) == of && !named.contains(id.as_str()))
                .partition(|(id, _)| words(id).iter().any(|word| wanted.contains(word)));
            eprintln!(
                "\n== {of}: missing {}. Brought and named by no entry, first those with a word of these:",
                missing.join(", ")
            );
            for (id, name) in near {
                eprintln!("  {id}  {name}");
            }
            eprintln!(" and the rest:");
            for (id, name) in rest {
                eprintln!("  {id}  {name}");
            }
        }
    }

    /// Prints what one zip or folder gives, and what of its icons the filter and the screens may have trouble with.
    /// Gives the id of the pack, or why it was not read.
    fn look_at(chosen: &Path, brought: &mut BTreeMap<String, String>) -> std::result::Result<&'static str, String> {
        eprintln!("\n== {}", chosen.display());
        let start = Instant::now();
        let read = read_icon_pack(chosen);
        let time = start.elapsed().as_secs_f64();
        let build = if cfg!(debug_assertions) { " (an unoptimised build)" } else { "" };
        match &read {
            Ok(read) => {
                let size: usize = read.icons.iter().map(|icon| icon.svg.len()).sum();
                let (name, icons, left_out) = (read.pack.name, read.icons.len(), read.skipped.len());
                let kb = size / 1024;
                eprintln!("{name}: {icons} icons, {kb} KB of drawings, {left_out} left out, read in {time:.1} s{build}");
                brought.extend(read.icons.iter().map(|icon| (icon.id.clone(), icon.name.clone())));
            }
            Err(why) => eprintln!("not added, after {time:.1} s{build}: {why}"),
        }
        let outcome = read.map(|read| read.pack.id).map_err(|why| why.to_string());

        let Ok(mut source) = Source::open(chosen) else { return outcome };
        let paths = source.paths().to_vec();
        let backslashes = paths.iter().filter(|path| path.contains('\\')).count();
        // The first two folders of each path: what stands at the top of the pack.
        let tops: BTreeSet<String> = paths
            .iter()
            .map(|path| {
                let parts: Vec<&str> = path.split('/').collect();
                parts[..(parts.len() - 1).min(2)].join("/")
            })
            .collect();
        eprintln!("{} files, {backslashes} with a \\ in their path. At the top:", paths.len());
        for top in tops.iter().take(12) {
            eprintln!("  {top:?}");
        }
        if tops.len() > 12 {
            eprintln!("  and {} more", tops.len() - 12);
        }
        let Ok((pack, found)) = recognised(&paths) else {
            for path in paths.iter().take(5) {
                eprintln!("  for example {path:?}");
            }
            return outcome;
        };

        let (all, mut left_out, mut other_units) = (found.len(), 0, 0);
        let mut traits: BTreeMap<&str, Vec<String>> = BTreeMap::new();
        for Found { at, name, .. } in found {
            let Some(file) = source.read(at) else {
                left_out += 1;
                eprintln!("left out: {name}: it cannot be read ({})", paths[at]);
                continue;
            };
            let seen = seen_in(&file);
            if let Err(why) = svg::drawing(&file, pack.ground) {
                left_out += 1;
                eprintln!("left out: {name}: {why:?}, {} ({})", plain(why), paths[at]);
                other_units += usize::from(why == Refused::NotSvg && seen.other_units);
            }
            for what in seen.traits {
                traits.entry(what).or_default().push(name.clone());
            }
        }
        let tenths = left_out * 1000 / all.max(1);
        let mark = if left_out * 20 > all { ". MORE THAN 5 IN 100: a rule may be wrong" } else { "" };
        eprintln!("left out: {left_out} of {all}, {}.{} per cent{mark}", tenths / 10, tenths % 10);
        eprintln!("left out for a size in mm, pt or % without a viewBox: {other_units}");
        for (what, names) in traits {
            eprintln!("{what} ({}): {}", names.len(), names.join(", "));
        }
        outcome
    }

    fn plain(why: Refused) -> &'static str {
        match why {
            Refused::TooLarge => "over 512 KB",
            Refused::NotSvg => "no SVG, not a whole one, or without a size",
            Refused::Unknown => "an entity or a filter step that BOB does not know",
            Refused::Style => "a style that could reach outside the file",
            Refused::Words => "words or a photo",
            Refused::TooMuch => "too slow to draw",
            Refused::Empty => "nothing to see",
        }
    }

    /// What the source of an icon has that is still open.
    struct Seen {
        /// No `viewBox`, and a width or a height in mm, pt or %.
        other_units: bool,
        traits: BTreeSet<&'static str>,
    }

    fn seen_in(file: &[u8]) -> Seen {
        let text = String::from_utf8_lossy(file);
        let mut root: Option<BTreeMap<String, String>> = None;
        let (mut style, mut in_style) = (String::new(), false);
        let mut reader = Reader::from_str(&text);
        // What is broken is read as far as it goes.
        while let Ok(event) = reader.read_event() {
            match event {
                Event::Start(tag) | Event::Empty(tag) => {
                    in_style = tag.name().into_inner() == "style";
                    root.get_or_insert_with(|| {
                        let all = tag.attributes().filter_map(std::result::Result::ok);
                        all.map(|one| {
                            let value = one.normalized_value(XmlVersion::Implicit1_0).unwrap_or_default();
                            (one.key.into_inner().to_owned(), value.into_owned())
                        })
                        .collect()
                    });
                }
                Event::End(tag) if tag.name().into_inner() == "style" => in_style = false,
                Event::Text(part) if in_style => style.push_str(&part),
                Event::CData(part) if in_style => style.push_str(&part),
                Event::GeneralRef(name) if in_style => style.push_str(resolve_predefined_entity(&name).unwrap_or_default()),
                Event::Eof => break,
                _ => {}
            }
        }
        let root = root.unwrap_or_default();

        let mut traits = BTreeSet::new();
        let has_percent = |rest: &str| {
            let target = rest.split(')').next().unwrap_or_default().trim_start_matches([' ', '"', '\'']);
            target.starts_with('#') && target.contains('%')
        };
        if text.split("url(").skip(1).any(has_percent) {
            traits.insert("a url(#..) with a % in it");
        }
        if style.contains('>') {
            traits.insert("a > in a <style> rule");
        }
        let mut css = String::new();
        let mut rest = style.as_str();
        while let Some((before, comment)) = rest.split_once("/*") {
            css.push_str(before);
            rest = comment.split_once("*/").map_or("", |(_, after)| after);
        }
        css.push_str(rest);
        for selectors in css.split('}').filter_map(|rule| Some(rule.split_once('{')?.0)) {
            for one in selectors.split(|c: char| ",>+~".contains(c) || c.is_whitespace()) {
                match one.split(['.', '#', ':', '[']).next().unwrap_or_default() {
                    "svg" => traits.insert("a <style> rule for svg"),
                    "rect" => traits.insert("a <style> rule for rect"),
                    "*" => traits.insert("a <style> rule for *"),
                    _ => false,
                };
            }
        }
        let in_root_style: Vec<String> = root
            .get("style")
            .map_or("", String::as_str)
            .split(';')
            .filter_map(|rule| Some(rule.split_once(':')?.0.trim().to_ascii_lowercase()))
            .collect();
        for (name, what) in [
            ("clip-path", "clip-path on the root"),
            ("mask", "mask on the root"),
            ("opacity", "opacity on the root"),
            ("filter", "filter on the root"),
            ("inline-size", "inline-size on the root"),
            ("block-size", "block-size on the root"),
        ] {
            if root.contains_key(name) || in_root_style.iter().any(|rule| rule == name) {
                traits.insert(what);
            }
        }

        let in_other_units = |name: &str| {
            let length = root.get(name).map(|length| length.trim().to_ascii_lowercase());
            length.is_some_and(|length| ["mm", "pt", "%"].iter().any(|unit| length.ends_with(unit)))
        };
        let other_units = !root.contains_key("viewBox") && (in_other_units("width") || in_other_units("height"));
        Seen { other_units, traits }
    }

    #[test]
    fn each_sign_that_the_real_packs_are_looked_over_for_is_seen() {
        let traits = |svg: &str| seen_in(svg.as_bytes()).traits.into_iter().collect::<Vec<_>>();
        assert_eq!(traits(SQUARE), [""; 0]);
        let drawing = |root: &str, inside: &str| traits(&format!("<svg {root}>{inside}</svg>"));
        for (inside, sign) in [
            (r#"<path fill="url(#%E5)"/>"#, "a url(#..) with a % in it"),
            ("<style>a{fill:url('#%61')}</style>", "a url(#..) with a % in it"),
            ("<style>g>path{}</style>", "a > in a <style> rule"),
            ("<style><![CDATA[g>path{}]]></style>", "a > in a <style> rule"),
            ("<style>g&gt;path{}</style>", "a > in a <style> rule"),
            ("<style>.a, svg.b:hover{}</style>", "a <style> rule for svg"),
            ("<style>g rect#a{}</style>", "a <style> rule for rect"),
            ("<style>/* a */ *{}</style>", "a <style> rule for *"),
        ] {
            assert_eq!(drawing("", inside), [sign], "{inside}");
        }
        // Neither a comment, a class of that name, nor a `%` elsewhere counts.
        let quiet = r#"<style>/* rect{} */ .rect{width:50%} #svg{}</style><path clip-path="url(#a)" width="5%"/>"#;
        assert_eq!(drawing("", quiet), [""; 0]);
        for name in ["clip-path", "mask", "opacity", "filter", "inline-size", "block-size"] {
            let sign = format!("{name} on the root");
            assert_eq!(drawing(&format!(r#"{name}="x""#), ""), [sign.as_str()]);
            assert_eq!(drawing(&format!(r#"style="fill:red; {name}: x""#), ""), [sign.as_str()]);
        }
        assert_eq!(drawing(r#"fill-opacity="0" style="stroke-opacity:0""#, ""), [""; 0]);

        let other_units = |root: &str| seen_in(format!("<svg {root}/>").as_bytes()).other_units;
        for root in ["width='10mm' height='10'", "width='10' height='7PT '", "width='100%' height='100%'"] {
            assert!(other_units(root), "{root}");
            assert!(!other_units(&format!("viewBox='0 0 1 1' {root}")), "{root}");
        }
        assert!(!other_units("width='10px' height='10'"));
    }
}
