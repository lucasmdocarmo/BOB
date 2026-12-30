# BOB

BOB is a desktop app for learning system design while drawing it. Pick a question, work through it in nine stages, and build your answer on a drag-and-drop canvas. An AI tutor checks each stage, flags mistakes, explains trade-offs, and teach any step visually with theoretical explanations. 
Built with Rust, Tauri, React and a Excalidraw canvas basis. It runs on your own Claude plan, with no API keys.


## Installers





## Run it

It needs macOS 13 or newer, Node 22.24 and Rust 1.96, the versions it was built with, or newer ones.

```bash
npm install        # once
npm run app        # the window, in development
npm run app:build  # the app itself: target/release/bundle/macos/BOB.app
```

`npm run app` must be the way a development build is started. A development build started any other way (`cargo run`, an editor's Run button) opens no library and says so in its window.

## Check it

```bash
npm run check
```

## Icon packs

BOB does not ship the makers' icons. You can download a pack from its maker's page and add it at anytime; 

| Pack | Page | What to download |
|---|---|---|
| AWS | [aws.amazon.com/architecture/icons](https://aws.amazon.com/architecture/icons) | "Icon package" (Not the PowerPoint toolkits) |
| Azure | [learn.microsoft.com/azure/architecture/icons](https://learn.microsoft.com/azure/architecture/icons) | "Download SVG icons" |
| Google Cloud | [cloud.google.com/icons](https://cloud.google.com/icons) | "Core products" and "Legacy", two files.  |
| CNCF projects | [github.com/cncf/artwork](https://github.com/cncf/artwork) | "Code", then "Download ZIP".  |

- On Home, open "Icon packs" below the Trash and press "Add icon pack". Choose the zip as you downloaded it, or the folder if your browser has unpacked it.  BOB says which pack it is. Adding a pack again replaces it; "Remove" takes it away. After an update of BOB that reads packs better, add the pack again: the library keeps the drawings as they were cleaned. "Open page" shows the maker's page in your browser, only when you press it.

To see what your packs  wil ladd before BOB ingest them, put only the packs (zips or unpacked folders) in one folder and run the follwing command: 

```bash
BOB_PACKS=/path/to/that/folder cargo test --offline -p bob-core the_real_packs -- --ignored --nocapture
```

For each pack it prints the number of icons, their size, the time, each icon that will be left out and why( due to size, format or extension), and what in the icons is still to be looked at. Then it names the catalogue's entries and icons.


