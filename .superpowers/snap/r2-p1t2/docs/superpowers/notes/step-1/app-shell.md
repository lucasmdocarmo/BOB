> **Notes for step 1: The app shell, workspace and checks.** Written on 2026-12-22 by a research agent that read the code and pages it names. Line numbers are of that day. Schemas, file trees and decisions here are proposals: the plans decide. Folders under `scratchpad` no longer exist.

# Step 1: app shell, workspace and checks

**[T]** = I built and ran it in a throwaway workspace (`/private/tmp/claude-501/s/023024801558/scratchpad/plan1/bob`), always `--offline`. **[S]** = read in source. Crate paths are under `~/.cargo/registry/src/index.crates.io-*/`. The window was never opened.

## 1. File tree
What Owl shows:
- `src-tauri/src/lib.rs` (4692 lines) holds a state of about 40 fields (:61-137), about 200 command wrappers, prompts and tests. `run()` is only :3680-4048.
- Its later modules (`src-tauri/src/boards.rs`, 227 lines, thin wrappers over core) are the pattern to copy.
- On the screen side, `types.ts` (850+ lines), `styles.css` (2187) and `WhiteboardView.tsx` (list, saving and export together) grew the same way.

```
Cargo.toml Cargo.lock rustfmt.toml clippy.toml package.json package-lock.json tsconfig.json vite.config.ts index.html
crates/bob-core/src/  lib.rs error.rs ids.rs db.rs(open, migrations) boards.rs versions.rs trash.rs
                      design.rs catalogue.rs packs/{mod,zip,svg}.rs settings.rs
crates/bob-core/catalogue/*.json        tests/ (hostile packs, two-screen saving)
src-tauri/  build.rs tauri.conf.json tauri.dev.conf.json capabilities/main.json icons/
src-tauri/src/ main.rs lib.rs(run only, <100 lines) state.rs menu.rs events.rs
               commands/{mod(list),contract(test),boards,versions,packs,devices,settings}.rs
               remote/{mod,pairing,guard,invoke,events,assets}.rs
src/ main.tsx App.tsx  api/{types,commands,transport,events}.ts  styles/{tokens,base,home,canvas,palette}.css
     home/  devices/  ui/(icons, buttons, RenderGuard)
     canvas/ Canvas.tsx editor.ts excalidrawAssets.ts pieces.ts groups.ts attach.ts overlay.ts
     palette/ Palette.tsx useDrag.ts drop.ts     saving/ saving.ts(pure state machine) useSaving.ts closing.ts
scripts/ excalidraw-build.mjs(+.d.mts) csp.mjs     assets/icons/{generic,kubernetes,brands}/     tests/{screen,contract}/
```
`trials/canvas/src-tauri` has its own `[workspace]` (Cargo.toml:14), so the two do not clash.

## 2. Exact contents
**Cargo.toml [T]** (fmt, clippy `-D warnings` and tests pass)
```toml
[workspace]
members = ["crates/bob-core", "src-tauri"]
resolver = "3"
[workspace.package]
version = "0.1.0"
edition = "2024"
rust-version = "1.96"
license = "MIT"
publish = false
[workspace.dependencies]
bob-core = { path = "crates/bob-core" }
axum = { version = "0.8", default-features = false, features = ["http1", "tokio"] }
base64 = "0.23"
futures-util = { version = "0.3", default-features = false }
getrandom = "0.3"
qrcodegen = "1"
quick-xml = "0.42"
rusqlite = { version = "0.44", features = ["bundled"] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
sha2 = "0.11"
subtle = "2"
tauri = { version = "2", features = [] }
tauri-build = { version = "2", features = [] }
tauri-plugin-dialog = "2"
tempfile = "3"
thiserror = "2"
tokio = { version = "1", features = ["net", "sync", "time"] }
uuid = { version = "1", features = ["v4"] }
zip = { version = "9", default-features = false, features = ["deflate"] }
[workspace.lints.rust]
unsafe_code = "forbid"
unused_must_use = "deny"
[workspace.lints.clippy]
all = { level = "warn", priority = -1 }
unwrap_used = "warn"
expect_used = "warn"
panic = "warn"
indexing_slicing = "warn"
cast_possible_truncation = "warn"
cast_sign_loss = "warn"
dbg_macro = "warn"
todo = "warn"
print_stdout = "warn"
allow_attributes_without_reason = "warn"
[profile.release]
strip = true
```
- Each crate adds `[lints] workspace = true`. `forbid` survives `generate_context!` and `#[tauri::command]` [T].
- `clippy.toml`: `allow-unwrap-in-tests`, `allow-expect-in-tests`, `allow-panic-in-tests`, `allow-indexing-slicing-in-tests`, all `= true`.
- `rustfmt.toml`, as Owl: `max_width = 130`, `use_small_heuristics = "Max"`.

**tauri.conf.json [T: compiles]**
- `productName` and `mainBinaryName` "BOB"; `identifier` `study.bob.desktop`; `devUrl` `http://localhost:1440`; `beforeDevCommand` `npm run dev`; `beforeBuildCommand` `npm run build`; `frontendDist` `../dist`.
- Window: `main`, 1320x840, minimum 960x600 (Owl's).
- `security.capabilities: ["main"]`.
- Bundle: targets `["app"]`, category Education, macOS `minimumSystemVersion` 11.0, `signingIdentity` "-".
- CSP: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self' ipc: http://ipc.localhost; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
- Compared with Owl's CSP: `connect-src` gains `'self'`, because Excalidraw's `fetchFont` uses `fetch` (chunk-K2UTITRG.js); `media-src` goes. WebAssembly stays blocked; Excalidraw's font-subsetting chunk contains it. What SVG copy does then is UNCONFIRMED.
- `tauri.dev.conf.json`: `{"productName":"BOB Dev","identifier":"study.bob.desktop.dev"}`. It is a JSON merge patch, so any array in it replaces the whole array.

**capabilities/main.json [T]**: `windows: ["main"]`, `permissions: ["core:event:allow-listen", "core:event:allow-unlisten", "core:window:allow-destroy"]`.
- No dialog permission, because Rust opens the dialogs.
- BOB's own commands need no entry unless build.rs declares an app manifest (tauri-2.13.1/src/webview/mod.rs:2232).
- A misspelt permission fails the build.

**tsconfig**: the trial's, plus `erasableSyntaxOnly`, `verbatimModuleSyntax`, `noUncheckedIndexedAccess`; include `["src","tests/contract","vite.config.ts"]`. The trial's source passes all three unchanged [T].

**package.json scripts** (dependencies as in the trial; no `@tauri-apps/plugin-dialog`)
```json
"dev": "vite",
"build": "tsc --noEmit && vite build",
"app": "tauri dev --config src-tauri/tauri.dev.conf.json",
"app:build": "tauri build --bundles app",
"typecheck": "tsc --noEmit",
"test:screen": "node --test \"tests/screen/*.test.mjs\"",
"contract": "BOB_WRITE_CONTRACT=1 cargo test -p bob --locked contract",
"check": "npm run test:screen && npm run build && cargo fmt --all --check && cargo clippy --workspace --all-targets --locked -- -D warnings && cargo test --workspace --locked"
```
The cargo parts and the node test ran [T]. The npm chain as a whole did not.

**vite.config.ts**: port 1440, `strictPort`, and ignore `**/src-tauri/**`, `**/crates/**`, `**/target/**` (target is now at the root). Add `preview.headers` with the CSP read from tauri.conf.json, so the built page can be tried under it in a browser.

## 3. Crates: nothing to download
The whole workspace compiled `--offline` in 18 s, starting from a copy of TAO's `Cargo.lock`, which cargo trimmed to 413 packages [T]. Versions chosen:

tauri 2.13.1, tauri-build 2.8.1, tauri-plugin-dialog 2.9.0, serde 1.0.230, serde_json 1.0.157, rusqlite 0.44.0 (libsqlite3-sys 0.41.0), thiserror 2.0.21, uuid 1.29.3, zip 9.9.0, quick-xml 0.42.0, base64 0.23.1, sha2 0.11.3, axum 0.8.9, tokio 1.54.2, futures-util 0.3.34, getrandom 0.3.4, subtle 2.6.1, qrcodegen 1.8.0, tempfile 3.27.0.

- Owl uses base64 0.22 and sha2 0.10. The newer ones are already in Tauri's own tree. I tested only `STANDARD.encode` and `Sha256::digest` (hex written byte by byte).
- **Not cached:** tauri-plugin-single-instance, tauri-specta, specta, ts-rs.
- npm: start from the trial's `package-lock.json`. Whether npm's cache holds every package is UNCONFIRMED.
- Installed: Rust 1.96.0 with clippy and rustfmt, Node 22.24.0, npm 10.9.9, TypeScript 7.1.2.

## 4. Testing the screens without a browser
- `node --test` on `.mjs` files that import `.ts` works with no flag [T].
- Tested modules must be `.ts` (never `.tsx`), import with the `.ts` ending, use `import type`, and never import Excalidraw's values. Pass its functions in, as the trial does.
- **Testable:** saving state machine, group membership, attaching, drop position, badge position, catalogue search, transport with a fake `send`.
- **By hand, Mac and iPad:** real dragging, undo inside Excalidraw, Pencil and touch, closing and Cmd+Q, dialogs, the CSP in the built app, pairing.

## 5. Commands that cannot drift [T]
1. **One list in Rust.** The macro `commands![boards::save_board, ...]` in `commands/mod.rs` expands to both `tauri::generate_handler![...]` and a test-only `NAMES`. Take `$module:ident :: $name:ident`.
2. **One argument per command, named `ask`:** a struct deriving `Serialize, Deserialize` with `#[serde(deny_unknown_fields)]`. Fields stay snake_case on both sides.
3. **One map in TypeScript:** `type Commands = { save_board: { ask: SaveBoard; gives: BoardSave }; ... }`, with `call<K extends keyof Commands>(name, ask)`.
4. **A Rust test writes samples** of every command to `tests/contract/samples.ts`, as `export const samples: Samples = {...}`, where `Samples` is a mapped type over `Commands`. The test fails if a command has no sample or the file is stale. `tsc` fails on a renamed field or command; I tried both.

- Use a `.ts` file, not `.json`: imported JSON widens `"saved"` to `string`.
- Limit: each enum variant, and both `Some` and `None`, needs its own sample.
- The iPad's allow-list should be tested as a subset of `NAMES`.

## 6. Tauri facts
- **Drag and drop:** `dragDropEnabled` defaults to true (tauri-utils config.rs:2342). Its handler always returns true (tauri-runtime-wry lib.rs:4572-4600), so wry never passes the drop to WebKit (wkwebview/drag_drop.rs:68-128). HTML5 drag and drop therefore fails on macOS too. Owl's `useDrag.ts` uses pointer events and is unaffected. It also ignores `buttons`, which the Mac window can misreport mid-drag.
- **Closing:** a JS close listener makes Tauri hold the window (manager/window.rs:177-181). `onCloseRequested` awaits the handler, then calls `destroy()`. If the handler throws or hangs, the window never closes.
- **Cmd+Q skips this.** The default Quit item sends `terminate:` (muda mod.rs:972). tao implements only `applicationWillTerminate`, which leads to `RunEvent::Exit`, and that cannot be held. Fix: an own menu whose "Quit BOB" (`CmdOrCtrl+Q`) calls `window.close()`, which does raise CloseRequested (lib.rs:4022). It compiles [T]; its behaviour is untested. Keep the predefined Edit items. Dock > Quit and logout still bypass it, so up to a second of work can be lost there.
- Owl has no close handling and no single-instance guard, only `visibilitychange` (WhiteboardView.tsx:281).
- **Dialog:** in an `async` command, use `spawn_blocking`, then `app.dialog().file().add_filter("Icon pack", &["zip"]).blocking_pick_file()`, then `into_path()`. Never on the main thread (the plugin's docs). Rust then reads the file, so no fs permission is needed.
- **CSP in `tauri dev`:** never applied on desktop. The window loads `devUrl` directly, because `PROXY_DEV_SERVER = cfg!(all(dev, mobile))` (manager/webview.rs:43). `devCsp` does not help.
- **Data folder:** `app_data_dir()` = data dir + identifier (path/desktop.rs:251), so `~/Library/Application Support/study.bob.desktop`. Create it yourself.
- **Threads:** put `#[tauri::command(async)]` on save and load commands so they leave the main thread. It compiles [T].

## TRAPS
1. Cmd+Q loses the last change unless Quit is replaced.
2. The close handler needs try/catch, a time limit (about 3 s) and "Close anyway".
3. `tauri dev` proves nothing about the CSP. Try `app:build` before calling step 1 done.
4. Without the `.dev` identifier, development writes to the learner's real boards.
5. Owl's files import without `.ts`; copied modules that import values fail in node until the endings are added.
6. A build with `custom-protocol` panics if `dist` is missing; plain `cargo check` does not.
7. Without a seeded `Cargo.lock`, cargo may pick newer versions and download them.
8. `node --test` exits 0 when its pattern matches no file.
9. The iPad server runs commands through the `main` window, so it stops when that closes. For devices, `connect-src` must become `'self'` (Owl `for_devices`, remote.rs:319).
10. Edition 2024 may reformat code copied from Owl (2021). Run `cargo fmt` right after copying.

## DECISIONS NEEDED
1. **Edition 2024 or 2021?** 2024: new code, and it builds on 1.96.
2. **Identifier `study.bob.desktop`?** Yes: it matches Owl's form, and changing it later moves the data folder.
3. **Two BOBs at once?** Lock a file with `std::fs::File::try_lock` [T]: no new crate.
4. **Type generator?** No: the samples test covers it, and the generators need downloads.
5. **Clippy `pedantic`?** No: the picked lints cover the Rust rules without noise in copied code.
6. **`rust-toolchain.toml`?** No: `rust-version` is enough, and a pin can trigger rustup downloads.
7. **Minimum window 960x600?** Keep it: step 1 has no chat or document pane. Revisit in step 2.
