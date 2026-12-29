//! A bare window around the page: no commands and no plugins.

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("the window of the canvas trial could not open");
}
