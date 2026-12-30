//! The shell around `bob-core`: the window, the menu, and one command for each core function.

mod asking;
mod commands;
mod library;
mod menu;

use std::path::{Path, PathBuf};
use std::process::ExitCode;

use asking::{Asking, stand_in_for};
use bob_core::Room;
use library::Library;
use tauri::{Manager, RunEvent};

/// The folder of the library, or the reason why this build opens none.
///
/// A development build gets its own identifier, and with it its own folder, only from `npm run app`.
/// Started in another way (`cargo run`, the Run button of an editor, the binary itself) it has the
/// identifier of the released BOB, and would open and clean up the library that the learner draws in.
fn library_folder(development: bool, identifier: &str, folder: Result<PathBuf, String>) -> Result<PathBuf, String> {
    if development && !identifier.ends_with(".dev") {
        return Err("This development build was started without its development settings. Start it with npm run app.".into());
    }
    folder
}

/// The one way to Claude for this BOB. First it takes away what a BOB that crashed has left of its questions in
/// `temporary`. Without a `folder` it leaves that alone: this build may have the identifier of a BOB that runs beside it.
fn way_to_claude(identifier: &str, folder: Option<&Path>, temporary: &Path) -> Asking {
    let room = Room::new(temporary, identifier);
    if folder.is_some()
        && let Err(e) = room.empty()
    {
        eprintln!("BOB could not take away what is left of earlier questions: {e}");
    }
    Asking::new(stand_in_for(identifier, folder), room)
}

/// Builds the app and runs it until it ends. A failure to build it is printed and gives `ExitCode::FAILURE`.
pub fn run() -> ExitCode {
    let app = tauri::Builder::default()
        .menu(menu::build)
        .on_menu_event(|app, event| menu::chosen(app, &event))
        .setup(|app| {
            // Not `?`: Tauri turns an error of `setup` into a crash, and the window has to say why instead.
            let folder = app.path().app_data_dir().map_err(|e| e.to_string());
            let folder = library_folder(tauri::is_dev(), &app.config().identifier, folder);
            app.manage(way_to_claude(&app.config().identifier, folder.as_deref().ok(), &std::env::temp_dir()));
            app.manage(Library::open(folder, bob_core::now()));
            Ok(())
        })
        .on_web_content_process_terminate(|webview| {
            // First, because nobody hears these answers any more, and the new page shows what is kept of them.
            if let Some(asking) = webview.try_state::<Asking>() {
                asking.stop_questions();
            }
            if let Err(e) = webview.reload() {
                eprintln!("BOB could not load its page again: {e}");
            }
        })
        .invoke_handler(commands::handler())
        .build(tauri::generate_context!());
    match app {
        Ok(app) => {
            app.run(|app, event| {
                if let RunEvent::Exit = event {
                    app.state::<Asking>().close(&app.state::<Library>());
                }
            });
            ExitCode::SUCCESS
        }
        Err(e) => {
            eprintln!("BOB could not start: {e}");
            ExitCode::FAILURE
        }
    }
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use serde_json::{Value, json};

    use super::{Library, library_folder, way_to_claude};

    fn settings(text: &str) -> Value {
        serde_json::from_str(text).unwrap()
    }

    #[test]
    fn a_development_build_without_its_settings_opens_no_library() {
        let released = settings(include_str!("../tauri.conf.json"))["identifier"].as_str().unwrap().to_owned();
        let development = settings(include_str!("../tauri.dev.conf.json"))["identifier"].as_str().unwrap().to_owned();
        let dir = tempfile::tempdir().unwrap();
        let folder = || Ok::<PathBuf, String>(dir.path().join("library"));
        assert_eq!(library_folder(true, &development, folder()), folder());
        assert_eq!(library_folder(false, &released, folder()), folder());

        let refused = library_folder(true, &released, folder());
        assert!(refused.as_ref().is_err_and(|why| why.ends_with("Start it with npm run app.")), "{refused:?}");
        let library = Library::open(refused, 1);
        assert!(matches!(library.with(|db| db.boards()), Err(bob_core::Error::Closed(_))));
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0);
    }

    #[test]
    fn a_start_takes_away_what_a_crash_left_but_never_of_another_bob() {
        let dir = tempfile::tempdir().unwrap();
        let left = |identifier: &str| dir.path().join(format!("{identifier}.questions/left"));
        let crash = |identifier| std::fs::create_dir_all(left(identifier)).unwrap();
        let (released, development) = ("study.bob.desktop", "study.bob.desktop.dev");
        crash(released);
        crash(development);
        way_to_claude(development, Some(dir.path()), dir.path());
        assert!(!left(development).exists() && left(released).exists());
        // A development build without its settings has the identifier of the released BOB, which may be asking right now.
        way_to_claude(released, None, dir.path());
        assert!(left(released).exists());
        way_to_claude(released, Some(dir.path()), dir.path());
        assert!(!left(released).exists());
    }

    #[test]
    fn the_policy_for_styles_reaches_the_window_as_it_is_written() {
        let security = &settings(include_str!("../tauri.conf.json"))["app"]["security"];
        // Excalidraw sets styles by attribute, so the policy allows them. Left to itself Tauri adds a nonce
        // for a <style> element of the page, and a browser that sees a nonce ignores 'unsafe-inline'.
        assert!(security["csp"].as_str().unwrap().contains("style-src 'self' 'unsafe-inline';"));
        assert_eq!(security["dangerousDisableAssetCspModification"], json!(["style-src"]));
    }
}
