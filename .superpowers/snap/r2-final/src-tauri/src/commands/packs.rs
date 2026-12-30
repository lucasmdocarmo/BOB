//! The icon packs: which there are, their icons, adding and removing one, and the page of its maker.

use std::path::Path;

use bob_core::{IconPack, PackAdded, PackIcon, Result, icon_pack_page, now, read_icon_pack};
use serde::{Deserialize, Serialize};
use tauri::State;

use super::open_in_browser;
use crate::library::Library;

/// One of the five packs.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct OnePack {
    pub id: String,
}

#[tauri::command(async)]
pub fn icon_packs(library: State<Library>) -> Result<Vec<IconPack>> {
    library.with(|db| db.icon_packs())
}

#[tauri::command(async)]
pub fn pack_icons(library: State<Library>) -> Result<Vec<PackIcon>> {
    library.with(|db| db.pack_icons())
}

/// Opens the picker itself, so that the page never names a path, and gives nothing when nothing was chosen.
/// The picker goes to the main thread by itself, and waits there for the learner: this must run on another.
#[tauri::command(async)]
pub fn add_icon_pack(library: State<Library>) -> Result<Option<PackAdded>> {
    let picker = rfd::FileDialog::new().set_title("Add an icon pack").add_filter("Icon pack", &["zip"]);
    picker.pick_file_or_folder().map(|chosen| add_from(&library, &chosen, now())).transpose()
}

/// Reads before it takes the library: a large zip takes seconds, and a save must not wait for it.
fn add_from(library: &Library, chosen: &Path, now: i64) -> Result<PackAdded> {
    let read = read_icon_pack(chosen)?;
    library.with(|db| db.put_icon_pack(read, now))
}

#[tauri::command(async)]
pub fn remove_icon_pack(library: State<Library>, ask: OnePack) -> Result<()> {
    library.with(|db| db.remove_icon_pack(&ask.id))
}

/// Opens the maker's page in the learner's browser. The page of the window names a pack, never an address.
#[tauri::command(async)]
pub fn open_pack_page(ask: OnePack) -> Result<()> {
    open_in_browser(icon_pack_page(&ask.id)?, "the page of this pack")
}

#[cfg(test)]
mod tests {
    use std::fs;

    use bob_core::Error;

    use super::*;

    /// A small pack of Azure as an unpacked folder: names as in the real one, each with a square of ours.
    fn small_pack(folder: &Path) {
        let icons = folder.join("Icons/compute");
        fs::create_dir_all(&icons).unwrap();
        for n in 0..100 {
            let square = r##"<svg viewBox="0 0 18 18"><path fill="#0078d4" d="M0 0h18v18H0z"/></svg>"##;
            fs::write(icons.join(format!("{n:05}-icon-service-Thing-{n}.svg")), square).unwrap();
        }
    }

    #[test]
    fn a_file_that_is_no_pack_gives_its_sentence_and_the_packs_that_were_there_stay() {
        let dir = tempfile::tempdir().unwrap();
        let library = Library::open(Ok(dir.path().join("library")), 1);
        let pack = dir.path().join("pack");
        small_pack(&pack);
        let azure = IconPack { id: "azure".into(), name: "Azure".into(), icons: 100, added_at: Some(1000) };
        assert_eq!(add_from(&library, &pack, 1000).unwrap(), PackAdded { pack: azure.clone(), skipped: vec![] });
        let there = || library.with(|db| Ok((db.icon_packs()?, db.pack_icons()?))).unwrap();
        let before = there();
        assert!(before.0.contains(&azure));
        assert_eq!(before.1.len(), 100);

        let notes = dir.path().join("notes.zip");
        fs::write(&notes, "notes").unwrap();
        let why = add_from(&library, &notes, 2000).unwrap_err().to_string();
        assert_eq!(why, "BOB cannot read this file as a zip. Download it again.");
        let why = add_from(&library, dir.path().join("library").as_path(), 2000).unwrap_err().to_string();
        assert!(why.starts_with("BOB does not know this pack. "), "{why}");
        assert_eq!(there(), before);
    }

    #[test]
    fn a_pack_is_read_before_the_library_is_taken() {
        let dir = tempfile::tempdir().unwrap();
        let library = Library::open(Err("no library".into()), 1);
        // What was chosen speaks first, so it was read without the library.
        let why = add_from(&library, &dir.path().join("gone.zip"), 1).unwrap_err().to_string();
        assert!(why.starts_with("BOB could not read what was chosen: "), "{why}");
        small_pack(dir.path());
        assert!(matches!(add_from(&library, dir.path(), 1), Err(Error::Closed(why)) if why == "no library"));
    }

    #[test]
    fn each_of_the_five_packs_has_a_page_and_nothing_else_has() {
        for id in ["aws", "azure", "gcp-core", "gcp-legacy", "cncf"] {
            assert!(icon_pack_page(id).unwrap().starts_with("https://"), "{id}");
        }
        for id in ["--help", "", "AWS", "https://example.com"] {
            assert!(matches!(icon_pack_page(id), Err(Error::NotFound("icon pack"))), "{id}");
        }
    }
}
