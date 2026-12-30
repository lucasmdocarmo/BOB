> **Notes for step 1: Owl's iPad server.** Written on 2026-12-22 by a research agent that read the code and pages it names. Line numbers are of that day. Schemas, file trees and decisions here are proposals: the plans decide. Folders under `scratchpad` no longer exist.

# iPad server: report for the step 1 plan

`R` = `TAO/src-tauri/src/remote.rs`, `T` = `TAO/src/transport.ts`, `L` = `TAO/src-tauri/src/lib.rs`, `WV` = `TAO/src/components/WhiteboardView.tsx`. Facts come from the code unless marked. Section 9's macro and tests were compiled and passed in scratch (tauri 2.13.1, Rust 1.96, mock runtime).

## 1. Flow
- **Init:** `remote::init(app.handle(), &dir)` at L3703 → R853. Loads `app_data_dir/remote.json`, a `Kept { enabled, port, code, code_made, devices: Vec<Device{token,name,paired_at}>, known }` (R181-232). Registers `listen_any` for each entry of `EVENTS`, then starts if it was left on. A debug build using the release identifier never auto-starts (R866).
- **Start (R880):** binds `0.0.0.0`, IPv4 only. Port order: last used, `47826..47846` (20 ports), then 0 (any) (R40-41, R891). `TCP_NODELAY` (R913). Graceful shutdown by oneshot.
- **Addresses (R1029):** first the LAN IP, from an unsent UDP connect to 192.0.2.1:9 (R973). Then `<LocalHostName>.local` via `/usr/sbin/scutil` (R985).
- **Code:** 10 symbols of a 32-letter alphabet, shown `ABCDE-23456`. Lives 10 minutes, single use, remade after each pairing (R37-50, R572) and by `status()` when stale (R1021).
- **QR:** `http://ip:port/#pair=CODE` as SVG from `qrcodegen` (R997, R1038). The fragment never reaches the server, and `RemoteGate.tsx:28` strips it.
- **Pairing (R520):** 32-byte hex token. Sets `owl_session` (30 days) and `owl_device` (400 days, only so that pairing again isn't announced). Both are `HttpOnly; SameSite=Strict; Path=/`, with no `Secure` (R585-587).
- **Session life:** 30 days **from pairing, not sliding** (R52, R450). Max 20 devices, then 409 (R555).
- **Notice:** `device-paired` goes to the Mac only; it is left out of `EVENTS` (R65, R582; `App.tsx:92`).
- **Unpairing:** all devices only. `forget_remote_devices` (R1072) clears devices and known ids, makes a new code and ends the streams.
- **Settings UI (`DevicesSettings.tsx`):** polls `remote_status` every 3 s. QR, code and addresses stay hidden until asked for, then hide after 2 minutes or on blur (`pairingReveal.ts`). `setContentProtected(true)` meanwhile, which needs capability `core:window:allow-set-content-protected`.

## 2. Routes (R832-848)
| Route | Auth | Body limit |
|---|---|---|
| GET `/api/session` | cookie | – |
| POST `/api/pair` | `x-owl: 1` + code | 1 KB |
| POST `/api/invoke/{cmd}` | `x-owl: 1` + cookie, checked before the body is read | 48 MB, 30 s |
| GET `/api/events` (SSE) | cookie | 16 streams |
| GET `/pencil`, POST `/api/pencil-report` | cookie (POST also `x-owl`) | 64 KB |
| fallback GET/HEAD: screens' files | none, server on | – |

Statuses: 401 unpaired, 403 no header/denied/wrong code, 421 wrong Host, 429, 503 off/busy/window closed, 400 command error.

## 3. Command path and deny list
`invoke` (R607): `guard` → `allowed(cmd)` → read body → `InvokeRequest { url: "tauri://localhost", body: InvokeBody::Json, headers: empty, invoke_key: app.invoke_key() }` → `spawn_blocking(webview.on_message(..))` on the `main` webview → oneshot. JSON goes back as is, `Raw` as `application/octet-stream`. Tauri therefore sees the request as **local**, so its own permission system does not tell a device from the window.

`allowed` (R173): non-empty, only `a-z_`, not in `MAC_ONLY` (R106-149, 40 names). Anything unlisted passes. Of 286 registered commands, 246 are open, including `empty_trash`, `delete_board` and `timings`.

## 4. Events
`app.emit` → `listen_any` → `broadcast::channel(256)` → SSE (R670-705). `ended` (a `watch`) is polled first, so unpairing cuts even a lagging device. A lagged device silently skips events (R684). No event ids, no replay.

## 5. Front end
- `isRemote = !("__TAURI_INTERNALS__" in window)` (T10). `invoke`/`listen` switch on it.
- One `EventSource`; if closed, retried after 3 s (T78-89).
- `newId()` (T126), because `crypto.randomUUID` is missing on plain http.
- `main.tsx` wraps `<App>` in `<RemoteGate>` on devices.
- Device differences: Mac-only settings are filtered out (`SettingsDialog.tsx:28,41`), and a PDF is downloaded instead of using a save dialog (WV363).
- Home Screen metas: `index.html:7-9`.

## 6. Defences
- Host: IP literal, `localhost` or one-label `.local`, with the exact port (R292, R482).
- **No Origin check exists.** CSRF rests on `x-owl` (forces a preflight nobody answers) plus SameSite.
- Constant-time compare with no early exit (R373, R204, R447).
- Wrong codes: 8 a minute per address, 64 overall, checked and counted under one lock (R44-47, R535).
- 32 requests at once (R492).
- `nosniff`, `no-referrer`, `X-Frame-Options: DENY` (R499); `no-store` on API answers (R461).
- CSP copied from the window with `connect-src 'self'` (R319, R823).
- Paths: rejects `\ % :`, `.` and `..` (R312).
- `remote.json`: atomic write, mode 0600 (R751).

## 7. Must differ from Owl
| Owl | BOB |
|---|---|
| `owl_session`, `owl_device`, `tao_session` | `bob_session`, `bob_device`, drop the third |
| header `x-owl` | `x-bob` |
| ports 47826-47845 | 47926-47945 |
| dev port 1420 (trial: 1430) | 1440 |
| `study.owl.desktop` | `study.bob.desktop` (trial has `study.bob.trial`) |
| localStorage `owl.*` | `bob.*` |

Cookies ignore ports, so on one host each app receives the other's cookies; the names are what separate them. localStorage is per origin, so that rename is only tidiness. When I looked, Owl was listening on `*:47826` and a node process on `127.0.0.1:1430`.

## 8. What to cut
R has 1083 lines before its tests (870 of code) plus 424 of tests. Cut:
- pen test (R707-742, R788-796, `pencil.html`, `last_pen_test`, `DevicesSettings` 9-37 and 209-249)
- `OLD_COOKIE`, `MAC_ONLY`, most of `EVENTS`
- `changes_library` and its TypeScript twin (T49-71)

Estimates for BOB: about 750-800 code lines of Rust, 300 of tests, `transport.ts` 160, settings page 170, gate 100. Crates (`Cargo.toml:23-29`): `axum 0.8` (no defaults, `http1`,`tokio`), `tokio` (`macros,time,net,sync`), `futures-util`, `getrandom 0.3`, `subtle 2`, `qrcodegen 1`.

Emit from Rust inside each changing command, as `told()` does in Owl's `boards.rs:25`, never by name pattern. Step 1 events: `boards-changed`, `catalogue-changed`.

## 9. Allow list
One table makes both the handler and the list, so a command **cannot be registered without a decision**:

```rust
// src-tauri/src/commands.rs
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Reach { Mac, Devices }
macro_rules! commands {
    ($($reach:ident $module:ident :: $name:ident),+ $(,)?) => {
        pub const COMMANDS: &[(&str, Reach)] = &[$((stringify!($name), Reach::$reach)),+];
        pub fn handler() -> impl Fn(tauri::ipc::Invoke<tauri::Wry>) -> bool + Send + Sync + 'static {
            tauri::generate_handler![$(crate::$module::$name),+]
        }
    };
}
commands! {
    Devices boards::boards,
    Mac     remote::set_remote_enabled,
}
pub fn device_may(cmd: &str) -> bool {
    COMMANDS.iter().any(|(n, r)| *n == cmd && *r == Reach::Devices)
}
```
Use `.invoke_handler(commands::handler())`. Commands must sit one module deep, not in `lib.rs`. (I compiled it with `MockRuntime` in place of `Wry`.)

Tests:
1. Scan `src/*.rs` for `#[tauri::command`, take the next `fn` name, and assert the sorted list equals `COMMANDS`. Refuse `rename =`, which would make the table's name wrong. This catches a command written but never listed.
2. Pin the exact list of `Devices` names, so opening one takes a second deliberate edit.
3. `device_may` is false for `""`, `plugin:dialog|open`, `Boards`, `../boards` and unknown names.

## 10. Who may do what (names are suggestions)
- **Devices:** `boards`, `board`, `board_files`, `add_board`, `save_board` (also forced), `rename_board`, `delete_board` (to Trash), `board_versions`, `board_version`, `restore_board_version`, `trash`, `restore_board`, `catalogue`, `icon_files`, `icon_packs` (read).
- **Mac:** `import_icon_pack`, `remove_icon_pack`, `remote_status`, `set_remote_enabled`, `forget_remote_devices`, `empty_trash`, `delete_board_forever`.

The design settles packs and pairing (section 14). Emptying the Trash is open.

## TRAPS
1. **A 401 reloads the page at once (T39-42), losing unsaved drawing.** It happens on unpairing and on day 30. Show pairing over the still-mounted canvas, then save again.
2. **A failed save is not retried** until the next edit, hide or close (WV229, WV306). `fetch` has no timeout, and a hung save blocks later ones (WV207). Add a timeout, backoff, and a retry when the event stream reopens.
3. **A save whose answer is lost becomes a false conflict with oneself:** Owl's `save_board` has no save id (`owl-core/src/boards.rs:233-293`). Send one, and treat "the last save was mine" as saved.
4. **Events missed while the iPad sleeps never arrive.** On every stream reopen, and on `Lagged`, send or raise `resync` and refetch.
5. **In `tauri dev` the device gets the last `dist` from disk, without CSP** (Tauri `app.rs:367-393`). Run `npm run build` first; test CSP on a built app, or apply the config's policy when `csp_header` is `None`.
6. **In a built app a missing file returns `index.html` with 200.** Tauri falls back by itself (`manager/mod.rs:436`), so R812's check does nothing. A stale `/assets/x.js` comes back as HTML typed `text/javascript` (reproduced), and Owl caches it for a year. Check `asset_resolver().iter()` and answer 404.
7. **"Keep mine" sends every picture at once (WV216).** A board may hold 100 MB of pictures, but a request only 48 MB. Set BOB's board limit so scene plus base64 fits.
8. **Cookies belong to the host.** Pairing at the IP does not cover the `.local` name or a new DHCP address. A VPN may make `lan_ip()` choose the wrong address (UNCONFIRMED).
9. **Commands open to devices must not use `Channel`, raw bodies, request headers or the calling window.** Bodies are always JSON, headers empty, and the window is the Mac's (R630-638). They also run off the main thread.
10. `init` runs before `app.manage(AppState)` (L3703-3704), so an early request can find no state. Manage first.
11. `/api/pair` reads its body with no timeout, so 32 slow strangers can fill `MAX_AT_ONCE`. Use the timed reader there too.
12. Subscribe to `ended` before `guard` in `events`, or a device unpaired in between keeps its stream.
13. Switching off and on quickly can find the old port still bound and move to the next, changing the saved address.
14. `status()` starts `scutil` every 3 s. Cache the name.
15. Excalidraw's clipboard buttons depend on `navigator.clipboard`, normally absent on plain http. Try copy and paste on the iPad.
16. A Home Screen app may need its own pairing: [older reports](https://bugs.webkit.org/show_bug.cgi?id=181849) say storage is separate from Safari. UNCONFIRMED on current iPadOS.

macOS local network permission: [Apple's TN3179](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy) lists accepting incoming TCP as not needing it (read through a summarising tool). Whether the macOS firewall prompts is UNCONFIRMED.

## DECISIONS NEEDED
1. **Empty Trash or delete forever from the iPad?** Mac only: it cannot be undone, and traffic is unencrypted.
2. **Session: fixed or sliding 30 days?** Keep fixed once trap 1 is fixed: a copied key still dies.
3. **Address in the QR?** IP first as in Owl, `.local` shown as the one to bookmark: it survives address changes.
4. **Icons: own HTTP route or a command?** A batch command `icon_files(ids)` returning data URLs: one path for both screens, and no SVG served as a page on BOB's origin.
5. **Add an Origin check?** Yes: if present, it must equal `http://{Host}`. A few lines, a second lock.
6. **Unpair one device?** No, all only: one learner, one iPad.
7. **HTTP-level tests?** Owl has none. Put a small `Backend` trait (run a command, get a file, announce) between server and Tauri, so the router can be tested without a window. I did not build this.
8. **PDF/PNG export in step 1?** Leave out: step 1's list does not name it. Later, `board_pdf` for devices and `save_board_pdf` for the Mac.
9. **Pen test page?** Drop it.
