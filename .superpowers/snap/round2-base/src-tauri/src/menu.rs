//! The menu. Tauri's own Quit item would end the app without asking the page, and its Undo, Redo and Select All know only
//! the words of the page, not the drawing: so BOB has its own.

use tauri::menu::{Menu, MenuEvent, MenuItemBuilder, SubmenuBuilder};
use tauri::{AppHandle, Emitter, Manager, Wry};

const QUIT: &str = "quit";

/// "Settings...", and the event that asks the page to show them.
pub const SETTINGS: &str = "open-settings";

/// The items that the page carries out: the name that it knows each by (`src/editMenu.ts`), the words and the keys.
const EDITS: [(&str, &str, &str); 3] =
    [("undo", "Undo", "CmdOrCtrl+Z"), ("redo", "Redo", "CmdOrCtrl+Shift+Z"), ("selectAll", "Select All", "CmdOrCtrl+A")];
/// The event that tells the page which of them was chosen.
pub const EDIT: &str = "edit";

/// The menu bar: BOB, Edit and Window.
///
/// # Errors
///
/// What Tauri gives when an item or a menu cannot be made.
pub fn build(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let quit = MenuItemBuilder::with_id(QUIT, "Quit BOB").accelerator("CmdOrCtrl+Q").build(app)?;
    let settings = MenuItemBuilder::with_id(SETTINGS, "Settings...").accelerator("CmdOrCtrl+,").build(app)?;
    let bob = SubmenuBuilder::new(app, "BOB").about(None).separator().item(&settings).separator();
    let bob = bob.hide().hide_others().separator().item(&quit).build()?;
    let [undo, redo, select_all] =
        EDITS.map(|(id, words, keys)| MenuItemBuilder::with_id(id, words).accelerator(keys).build(app));
    let (undo, redo, select_all) = (undo?, redo?, select_all?);
    let edit =
        SubmenuBuilder::new(app, "Edit").items(&[&undo, &redo]).separator().cut().copy().paste().item(&select_all).build()?;
    let window = SubmenuBuilder::new(app, "Window").minimize().maximize().fullscreen().separator().close_window().build()?;
    Menu::with_items(app, &[&bob, &edit, &window])
}

/// Does what an item of BOB's own is for. Tauri does the others itself.
pub fn chosen(app: &AppHandle, event: &MenuEvent) {
    if event.id() == QUIT {
        quit(app);
    } else if event.id() == SETTINGS {
        show_settings(app);
    } else if let Some(edit) = edit_of(event.id().as_ref()) {
        tell_page(app, edit);
    }
}

/// "Quit BOB" asks the window to close, so that the page can save first. Without a window there is nobody to ask.
fn quit(app: &AppHandle) {
    match app.get_webview_window("main") {
        Some(window) => {
            if let Err(e) = window.close() {
                eprintln!("BOB could not close its window: {e}");
            }
        }
        None => app.exit(0),
    }
}

/// Brings the window to the front first: the settings are a part of its page, and it may be minimised.
fn show_settings(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else { return };
    let shown = window.unminimize().and_then(|()| window.set_focus());
    if let Err(e) = shown.and_then(|()| window.emit_to(window.label(), SETTINGS, ())) {
        eprintln!("BOB could not show its settings: {e}");
    }
}

/// The name that the page knows an item by, for those that the page carries out.
fn edit_of(id: &str) -> Option<&'static str> {
    EDITS.iter().map(|(edit, ..)| *edit).find(|edit| *edit == id)
}

/// Only while the learner is in the window: not from "About BOB" in front of it, and not when it is minimised, where
/// nobody would see what goes.
fn tell_page(app: &AppHandle, edit: &str) {
    let Some(window) = app.get_webview_window("main") else { return };
    let told = window.is_focused().and_then(|focused| if focused { window.emit_to(window.label(), EDIT, edit) } else { Ok(()) });
    if let Err(e) = told {
        eprintln!("BOB could not tell its page of \"{edit}\": {e}");
    }
}

#[cfg(test)]
mod tests {
    use super::{EDITS, QUIT, SETTINGS, edit_of};

    #[test]
    fn the_page_is_told_of_its_own_items_and_of_no_other() {
        for (id, words, keys) in EDITS {
            assert_eq!(edit_of(id), Some(id));
            assert!(!words.is_empty() && keys.starts_with("CmdOrCtrl+"), "{id} shows its shortcut");
        }
        for other in [QUIT, SETTINGS, "", "Undo", "cut", "undo "] {
            assert_eq!(edit_of(other), None, "{other:?}");
        }
    }

    #[test]
    fn the_page_may_hear_of_the_menu_and_send_nothing_itself() {
        let rights = include_str!("../capabilities/main.json");
        assert!(rights.contains("\"core:event:allow-listen\""));
        assert!(!rights.contains("allow-emit") && !rights.contains("core:menu") && !rights.contains(":default"));
    }
}
