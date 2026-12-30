# Step 1d: Icon Packs, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The learner adds the official icon packs of AWS, Azure, Google Cloud and the CNCF once, and from then on every board, old and new, shows the real icons.

**Architecture:** Rust reads a chosen zip or folder, knows the pack by the shape of its paths, and passes every SVG through a filter that writes a new, small SVG from an allow-list. The clean icons go into a table of the app's own library file, in one transaction. The screens read them all once at the start into a small store that `iconOf`, `iconSvg` and `search` ask. An icon has one id everywhere, `icon-<maker>-<slug>`, which boards already treat as "never saved with the drawing".

**Tech Stack:** as before: Rust 1.96 (edition 2024), Tauri 2, React 19, TypeScript 7, Excalidraw 0.18.1, `node --test`. New crates, all from this Mac's cargo cache: `zip` 9.9.0, `quick-xml` 0.42.0, `rfd` 0.18.0.

**Spec:** [design](../specs/2026-12-22-system-design-trainer-design.md), section 8 "Icons", and sections 14 and 16. Part of [step 1](2026-12-22-step-1-canvas.md), whose list "What 1d has to solve" binds this plan. Facts: [icons and icon packs](../notes/step-1/icons.md), [what was checked for this plan](../notes/step-1d/packs.md).

## Before building

**The downloads are Lucas's.** Each maker has terms of its own, and Microsoft's page asks to agree to them. Tasks 1 to 6 need none of the files; Task 7 needs at least AWS and Azure.

| Pack | Page | What to download |
|---|---|---|
| AWS (14 MB) | aws.amazon.com/architecture/icons | "Icon package" (not the PowerPoint toolkits) |
| Azure (1 MB) | learn.microsoft.com/azure/architecture/icons | "Download SVG icons" |
| Google Cloud | cloud.google.com/icons | "Core products" and "Legacy", two files |
| CNCF (large, 514 MB unpacked) | github.com/cncf/artwork | Code, then "Download ZIP". Can wait: only 62 entries need it |

## Global Constraints

- The `TAO` folder (Owl) is read-only. No git command. Nothing is installed or published, and the `claude` program is never started.
- **No download by Claude.** `cargo` runs with `--offline`, `npm install` is not run. `Cargo.lock` gets the ten names in the notes and changes nothing else.
- **Nothing of a pack goes into the repo,** its tests or its notes: file names only, never a picture.
- Limits: a zip 1 GB, 20,000 entries (zip or folder), 512 KB for an SVG, 3,000 icons and 16 MB of clean SVG for a pack.
- An icon's id is `icon-<maker>-<slug>` and matches `^icon-[A-Za-z0-9_-]{1,90}$`. Makers: `aws`, `aws-res`, `azure`, `gcp`, `cncf`. The slug is the name in lower case, every run of other characters one `-`, none at the ends. It never holds a category, a size, a date or Azure's number.
- An icon's name is what its file says, with spaces for `-` and `_`, at most 60 characters, cut at a space.
- Icons keep their proportions and are never turned, flipped or recoloured.
- `unsafe_code = "forbid"`. No `unwrap`, `expect`, `panic!` or unchecked index outside tests. Clippy warnings are errors.
- Nothing newer than Safari 16.4. No emojis. Texts in the app are plain, short English.
- Files tested by Node end in `.ts`, import with `.ts`, and never import Excalidraw's values.
- A test is written first and seen failing. A step that says "every check" runs `npm run check`: exit 0, and no fewer tests than before (480 screen, 64 Rust).

## Calls to check while reading

Each was made for Lucas while planning. Say which you do not want.

1. **Packs are added on Home, not inside a board.** A board that is open can never show half old and half new icons, and nothing has to be drawn again.
2. **One button for all packs.** "Add icon pack" takes the zip or the folder, and BOB says which pack it is. The folder matters: Safari unpacks a zip by itself after the download.
3. **The icons live in the library file** (about 8 MB for all packs), not as loose files. A backup of that file has everything.
4. **An icon that holds written words or a photo inside is left out,** counted and named. Without its words the logo would be damaged.
5. **Left out on purpose:** AWS's black and white general signs (user, server, document), which vanish on one of the two boards, and the category icons of AWS and Google.
6. **CNCF logos stand on a white tile.** Many are partly black and would vanish on the dark board. The other packs need none.
7. **What BOB already has stays:** Argo, Envoy, Prometheus and eleven more keep their tile when the CNCF pack is there.
8. **Google's new icons win over the legacy ones** where both exist.
9. **"Open page" shows the maker's page in your browser.** It is the only thing in BOB that leads to the internet, and only when pressed.
10. **An icon that is not in the catalogue has no kind,** as the design says: search finds it after everything else, and it is not in the palette's lists.
11. **draw.io's sets come after this,** see the end. I need one real file to know their format.

## Review Focus

What is most likely to hurt someone using this, and what the design does not spell out. Each is pinned in the task named.

1. **The chosen thing is not the zip as downloaded:** Safari's unpacked folder, a folder inside it, or one that holds it. It works, or says which pack to choose. (Task 2)
2. **Boards drawn before the pack was there** open with the real icons, every piece, name and arrow where it was, and opening them does not count as a change. The same after a pack is removed. (Task 5)
3. **The wrong file:** another zip, Google's category pack, a damaged download, the whole Downloads folder. A sentence says what is wrong within a moment, and the packs there were stay. (Tasks 2 and 3)
4. **The library of today's BOB** gets the new tables with every board, version and picture kept. (Task 3)
5. **A board opened at once after the start,** before the icons are read, or when they cannot be read: it waits for them, and opens in any case. (Task 5)

## Files

```text
crates/bob-core/src/packs.rs           reading a pack, the types, what the library does with packs
crates/bob-core/src/packs/svg.rs       the filter: one SVG in, a clean one out, or why not
crates/bob-core/src/packs/source.rs    a zip or a folder as a list of paths, each read within limits
crates/bob-core/src/packs/known.rs     the five packs: how each is known, and which files are its icons
crates/bob-core/tests/names/*.txt      file names of the real packs, moved from the notes
crates/bob-core/src/db.rs              the second migration
src-tauri/src/commands/packs.rs        five commands, the file picker, the maker's page
catalogue/catalogue.json               `pack` at the entries that have an icon in a pack
src/catalogue/packs.ts                 the store of the packs' icons
src/catalogue/packLoader.ts            reads them, and says when a board may open
src/catalogue/{catalogue,icons,search}.ts   ask the store
src/pieces/icons.ts                    the icon each piece of a stored board shows now
src/home/IconPacks.tsx, packWords.ts   the section on Home, and its sentences
src/bench/packs.ts                     scenarios on the real canvas
```

---

### Task 1: One SVG in, a clean one out

**Files:**
- Create: `crates/bob-core/src/packs.rs` (only `mod svg;` for now), `crates/bob-core/src/packs/svg.rs` with its tests
- Modify: `Cargo.toml`, `crates/bob-core/Cargo.toml` (`quick-xml = "0.42"`), `crates/bob-core/src/lib.rs`

**Interfaces:**
- Produces: `pub(crate) fn drawing(file: &[u8], ground: Ground) -> Result<String, Refused>` (std's `Result`), `pub(crate) enum Ground { None, White }`, `pub(crate) enum Refused { TooLarge, NotSvg, Unknown, Style, Words, TooMuch, Empty }`

It writes a new file from what it knows, and never passes on what it read. Traps, all tried: `<path/>` arrives as `Event::Empty`, an open element at the end gives no error, and `&x;` in a text is an `Event::GeneralRef` ([notes](../notes/step-1d/packs.md)).

**What is kept.** Elements without a prefix: `svg g defs path rect circle ellipse line polyline polygon linearGradient radialGradient stop clipPath mask pattern symbol use style switch filter feColorMatrix feOffset feGaussianBlur feComposite feFlood feBlend feMerge feMergeNode feMorphology feComponentTransfer feFuncR feFuncG feFuncB feFuncA feDropShadow`. Any other goes with all it holds, but one inside a `filter` whose name begins with `fe` refuses the icon (`Unknown`), because a filter without one of its steps can hide what it is used on. Attributes without a prefix, and `xlink:href`; never one that begins with `on`, and no `xmlns`: the root gets its own. Values are read with `normalized_value` and written escaped.

- [x] **Step 1: Write the tests.** `ok(svg)` and `why(svg)` call `drawing(.., Ground::None)`.

```rust
const ROOT: &str = r#"<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="192" height="192" viewBox="0 0 18 18">"#;

#[test] fn a_plain_drawing_keeps_its_shapes_gradients_and_styles() {
    let inside = r##"<defs><linearGradient id="a"><stop offset="0" stop-color="#0078d4"/></linearGradient></defs><style>.b{fill:#4285f4;}</style><path class="b" d="M0 0h18v18z"/><path style="fill:url(#a)" d="M1 1h2"/><use xlink:href="#p"/>"##;
    assert_eq!(ok(&format!(r#"<svg viewBox="0 0 18 18">{inside}</svg>"#)), format!("{ROOT}{inside}</svg>"));
}
#[test] fn what_is_no_drawing_is_dropped_with_all_it_holds() {
    for extra in ["<script>1</script>", "<foreignObject><path d=\"M9 9\"/></foreignObject>", "<metadata><path d=\"M9 9\"/></metadata>",
        "<sodipodi:namedview/>", "<animate attributeName=\"x\"/>", "<!-- M9 9 -->", "<title>M9 9</title>", "<a><path d=\"M9 9\"/></a>"] { /* the same text as without it */ }
    for extra in ["onload=\"x()\"", "ONCLICK=\"x()\"", "inkscape:label=\"a\"", "xml:base=\"http://x/\"", "href=\"http://x/y.svg#a\"",
        "xlink:href=\"&#106;avascript:1\"", "fill=\"url(http://x/a)\"", "xmlns:x=\"http://x/\""] { /* on the path: the same text as without it */ }
}
#[test] fn a_style_that_reaches_outside_refuses_the_icon() {
    for css in ["@import 'a.css';", ".a{fill:url(http://x/a)}", ".a{fill:\\75rl(x)}", ".a{fill:image-set('//x/a' 1x)}"] {
        /* as <style> and as style="..": Refused::Style */
    }
}
#[test] fn words_and_photos_refuse_the_icon() { /* <text>, <tspan>, <image>: Refused::Words */ }
#[test] fn a_file_that_is_not_whole_is_refused() {
    /* NotSvg: "", "text", "<svg><g>", "<svg><g></svg>", "<html/>", UTF-16; no viewBox and no size; viewBox "0 0 0 10", "0 0 NaN 1", "0 0 -4 4", "0 0 4"
       Unknown: "<svg viewBox='0 0 1 1'>&x;</svg>", and fill="&x;" with a DOCTYPE that declares x
       Empty: "<svg viewBox='0 0 1 1'/>", and one that holds only <defs> or a <script> */
}
#[test] fn an_icon_that_is_too_much_is_refused() {
    /* TooLarge: 512 * 1024 + 1 bytes. TooMuch: 5,001 elements; depth 33; 65 `use`; a `use` inside what a `use` shows; 5 `filter`; 41 elements whose name begins with `fe`. One less of each passes. */
}
#[test] fn it_is_made_square_and_never_stretched() {
    /* viewBox "0 0 40 20" gives "0 -10 40 40"; width="64px" height="64px" without a viewBox gives "0 0 64 64" */
}
#[test] fn a_white_ground_is_a_tile_like_bobs_own() {
    // An eighth of the side around it, and corners as round as those of BOB's tiles, 11 of 48.
    /* Ground::White on viewBox "0 0 100 100": viewBox "-12.5 -12.5 125 125", and first in it
       <rect x="-12.5" y="-12.5" width="125" height="125" rx="28.65" style="fill:#ffffff;fill-opacity:1;stroke:none"/>, also when the icon has a stroke on its root or a rule for `rect` */
}
#[test] fn what_comes_out_is_plain_ascii_and_passes_again_unchanged() {
    /* id="é" comes out as id="&#xE9;"; drawing(drawing(x)) == drawing(x) for every sample above that passes */
}
```

- [x] **Step 2:** `cargo test --offline -p bob-core svg` fails: `drawing` is not there.
- [x] **Step 3: Write `drawing`.** Numbers with at most two decimals. Where the box changes (not square, or a white ground), the drawing stands in an inner `<svg x y width height viewBox>` with its old numbers: the box is also what `%` is measured against, what a `use` of a `symbol` fills, and where the picture is cut off. The rules for a style, in `<style>` and in `style=""`: refused with `@`, `\`, `<`, `//`, `image(`, `image-set(` or a `url(` that is not `url(#id)`, with or without quotes. An attribute whose value has such a `url(` is dropped alone. The targets of `use` are looked at after the whole file is read.
- [x] **Step 4:** the same command passes. Then every check. Nothing but the tests calls `drawing` yet, which Clippy refuses: `#[cfg_attr(not(test), expect(dead_code, reason = "Task 2 calls it"))]` stands on `mod svg;` until Task 2, which must take it away. Task 2 does the same for what only Task 3 reads.

---

### Task 2: A pack is known and read

**Files:**
- Create: `crates/bob-core/src/packs/source.rs`, `crates/bob-core/src/packs/known.rs`
- Move: `docs/superpowers/notes/step-1d/names/*.txt` to `crates/bob-core/tests/names/` (the notes then name the new place)
- Modify: `crates/bob-core/src/packs.rs`, `lib.rs`, `Cargo.toml` (`zip = { version = "9", default-features = false, features = ["deflate"] }`)

**Interfaces:**
- Consumes: `svg::drawing`, `Ground`
- Produces:

```rust
// source.rs. A path has `/` between its parts. In a folder it begins with the folder's own name, so that a folder from inside a pack is known too.
pub(crate) struct Source;
impl Source {
    pub(crate) fn open(chosen: &Path) -> Result<Source>;
    pub(crate) fn paths(&self) -> &[String];                 // files only, sorted
    pub(crate) fn read(&mut self, at: usize) -> Option<Vec<u8>>; // at most 512 KB + 1 byte; None when it cannot be read
}
// known.rs
pub(crate) struct Known { pub id: &'static str, pub name: &'static str, pub page: &'static str, pub ground: Ground }
pub(crate) const PACKS: [Known; 5];
pub(crate) struct Found { pub at: usize, pub id: String, pub name: String }
pub(crate) fn recognised(paths: &[String]) -> Result<(&'static Known, Vec<Found>)>;
// packs.rs, public
pub struct PackIcon { pub id: String, pub name: String, pub svg: String }
pub struct ReadPack { /* the pack, its icons, the names of those left out */ }
pub fn read_icon_pack(chosen: &Path) -> Result<ReadPack>;
```

| `id` | `name` | Known by at least | An icon is | Maker, name from |
|---|---|---|---|---|
| `aws` | AWS | 100 services | `Architecture-Service-Icons_*/*/64/Arch_<Name>_64.svg`, and `Resource-Icons_*/*/Res_<Name>_48.svg` | `aws` and `aws-res`, `<Name>` |
| `azure` | Azure | 100 | `Icons/*/<digits>-icon-service-<Name>.svg` | `azure`, `<Name>` |
| `gcp-core` | Google Cloud, core products | 10 | `Unique Icons/<Name>/SVG/*.svg`, the first by path | `gcp`, `<Name>` |
| `gcp-legacy` | Google Cloud, legacy | 100, and `bigquery/bigquery.svg` | `<name>/<name>.svg` | `gcp`, `<name>` with a capital at each word |
| `cncf` | CNCF projects | 50 | `projects/**/<name>/icon/color/*.svg`, one that ends in `-icon-color.svg` before others, then the first by path | `cncf`, `<name>` with a capital at each word |

Any folders may stand before these. `Unique Icons`, `Category Icons` and `Icons` may end in a blank and a number, as Safari names a second copy. A `<Name>` of AWS that ends in `_Dark` or `_Light` is no icon. `__MACOSX`, `.DS_Store`, `Thumbs.db` and what begins with `._` do not count. An id that comes twice: the first by path. Pages: those of the table under "Before building", with `https://`. `cncf` has `Ground::White`, the others `Ground::None`.

| What was chosen | The sentence (`Error::Invalid`) |
|---|---|
| Nothing that is known | "BOB does not know this pack. It reads the icon packs of AWS, Azure, Google Cloud (core products and legacy) and the CNCF, as the zip or as the unpacked folder." |
| More than one pack, or AWS folders of two dates | "This holds more than one icon pack. Choose the file or the folder of one." |
| `Category Icons/*/SVG/*.svg`, ten or more, and nothing else | "These are Google's category icons, which BOB does not use. Add the core products and the legacy icons." |
| Over 20,000 entries | "This holds more than 20,000 files. Choose the pack itself." |
| A zip over 1 GB | "This file is larger than 1 GB, which no icon pack is." |
| No zip, or a broken one | "BOB cannot read this file as a zip. Download it again." |
| A pack without one good icon, over 3,000, or over 16 MB clean | "BOB could not use the icons of this pack." |

- [x] **Step 1: Write the tests** for `recognised`, with the name lists: `aws-2026-07` gives 720 icons, `azure-v18` 581, `gcp-legacy` 216, `cncf` 231, each known as its own pack.

```rust
assert_eq!(name_of("icon-aws-amazon-simple-storage-service"), "Amazon Simple Storage Service");
assert_eq!(name_of("icon-aws-res-amazon-cloudwatch-logs"), "Amazon CloudWatch Logs");
assert_eq!(name_of("icon-gcp-access-context-manager"), "Access Context Manager");
```

  Also: a core pack made of ten paths; no id twice within a pack; every id matches the pattern; every name has 1 to 60 characters; no `_Dark`, `_Light`, category or group icon is taken; the paths with any folder, or none, before them give the same ids; two lists together, the category paths, and `["notes.txt"]` give their sentences.
- [x] **Step 2: Write the tests** for `Source` and `read_icon_pack`, with packs built in a temporary folder (100 Azure paths, one small SVG each):
  - `a_zip_and_its_unpacked_folder_give_the_same_icons`, also when the folder `Icons` inside it is chosen, or the folder around it
  - `an_icon_that_the_filter_refuses_is_named_and_the_others_stay`: 99 icons, and the name of the one with `<text>`
  - `a_zip_entry_never_becomes_a_file`: a zip with `../../out.svg` and `/etc/x.svg` beside the pack: it is read, and the folder around it holds what it held
  - `an_entry_that_grows_is_stopped`: 100 MB of blanks named as an icon: left out
  - `a_link_in_a_folder_is_not_followed`, `a_folder_with_too_many_files_is_refused` (20,001 empty files, within 2 seconds), `a_file_that_is_no_zip_is_refused`, `a_zip_with_a_password_gives_a_sentence` (the names can be read and no file can, so it is the last sentence of the table; the test sets the mark for "encrypted" in the bytes by hand)
  - an icon that cannot be read at all counts as left out, with its name
- [x] **Step 3:** `cargo test --offline -p bob-core packs` fails.
- [x] **Step 4: Write the three files.** Paths are compared part by part, without a crate for patterns. The walk through a folder stops at the first entry over the limit.
- [x] **Step 5:** the tests pass. Then every check.

---

### Task 3: The library keeps packs, and the window can ask for them

**Files:**
- Modify: `crates/bob-core/src/db.rs` (`MIGRATIONS`, and the tests that count tables: now `(6, 2)`), `packs.rs`, `lib.rs`
- Modify: `crates/bob-core/src/packs/known.rs` (one test)
- Create: `src-tauri/src/commands/packs.rs`
- Modify: `src-tauri/src/commands/{mod,contract}.rs`, `src-tauri/Cargo.toml` (`rfd = { version = "0.18", default-features = false }` under `[target.'cfg(target_os = "macos")'.dependencies]`), `src/api/{types,commands}.ts`, `tests/contract/samples.ts` (by `npm run contract`)

**Interfaces:**
- Consumes: `read_icon_pack`, `ReadPack`, `PackIcon`, `PACKS`
- Produces (`IconPack`, `PackAdded` and `PackIcon` derive `Debug, Clone, PartialEq, Serialize`, as `BoardSummary` does; what a command asks for derives as in `commands/boards.rs`):

```rust
pub struct IconPack { pub id: String, pub name: String, pub icons: i64, pub added_at: Option<i64> } // null: not added
pub struct PackAdded { pub pack: IconPack, pub skipped: Vec<String> }
impl Db {
    pub fn icon_packs(&self) -> Result<Vec<IconPack>>;   // all five, in the order of PACKS
    pub fn pack_icons(&self) -> Result<Vec<PackIcon>>;   // by id; of an id in two packs, the one of the pack that sorts first
    pub fn put_icon_pack(&mut self, read: ReadPack, now: i64) -> Result<PackAdded>;
    pub fn remove_icon_pack(&mut self, id: &str) -> Result<()>; // Error::NotFound("icon pack")
}
pub fn icon_pack_page(id: &str) -> Result<&'static str>;
```

```ts
icon_packs: { ask: null; gives: IconPack[] };
pack_icons: { ask: null; gives: PackIcon[] };
add_icon_pack: { ask: null; gives: PackAdded | null }; // null: nothing was chosen
remove_icon_pack: { ask: { id: string }; gives: null };
open_pack_page: { ask: { id: string }; gives: null };
```

The second migration, a new entry at the end. The key holds the pack, because Google's two packs share ids:

```sql
CREATE TABLE icon_packs (
    id       TEXT PRIMARY KEY NOT NULL,
    added_at INTEGER NOT NULL
) STRICT;
CREATE TABLE pack_icons (
    pack_id TEXT NOT NULL REFERENCES icon_packs(id) ON DELETE CASCADE,
    id      TEXT NOT NULL,
    name    TEXT NOT NULL,
    svg     TEXT NOT NULL,
    PRIMARY KEY (pack_id, id)
) STRICT;
```

- [x] **Step 1: Write the tests** in the core:
  - `a_library_of_the_first_bob_gets_the_new_tables_and_keeps_everything`: a file made with `MIGRATIONS[0]` alone, `user_version` 1, the mark of a BOB library, one board with a picture and an earlier version; after `Db::open` all three read as before
  - `a_pack_that_is_added_again_replaces_the_old_one`: the second has one icon less, and that one is gone
  - `googles_new_icon_wins_and_the_old_one_comes_back`: `icon-gcp-bigquery` in both; then `gcp-core` is removed
  - `a_failure_while_writing_leaves_the_old_pack`: with a trigger on `pack_icons` that fails at the tenth row
  - `icon_packs_names_all_five` in a new library, each with `icons: 0, added_at: None`; `removing_a_pack_that_is_not_there_says_so`
  - in `known.rs`, so that both sides agree: `every_icon_that_the_catalogue_names_is_in_a_pack` reads `catalogue/catalogue.json`, whose `pack` lists come from Task 4, and the four name lists. The entries with a `pack` of which no icon is in a list are exactly `azure-documentdb`, `azure-web-pubsub` and `gcp-alloydb`
- [x] **Step 2: Write the tests** in `commands/packs.rs`: `add_from` with a file that is no pack gives the sentence, and the packs there were stay; a page is known for each of the five ids, begins with `https://`, and `icon_pack_page("--help")` is an error. The samples of the five commands go into `contract.rs`.
- [x] **Step 3:** `cargo test --offline --workspace` fails.
- [x] **Step 4: Write it.** `add_icon_pack` opens the picker itself, so that the page never names a path: `rfd::FileDialog::new().set_title("Add an icon pack").add_filter("Icon pack", &["zip"]).pick_file_or_folder()`. It then calls

```rust
/// Reads before it takes the library: a large zip takes seconds, and a save must not wait for it.
fn add_from(library: &Library, chosen: &Path, now: i64) -> Result<PackAdded>
```

  `open_pack_page` runs `/usr/bin/open` with the page from `icon_pack_page` as its only argument.
- [x] **Step 5:** `npm run contract`, then every check.

---

### Task 4: The catalogue knows the packs

**Files:**
- Create: `src/catalogue/packs.ts`, `tests/screen/packs.test.mjs`
- Modify: `catalogue/catalogue.json`, `src/catalogue/{catalogue,icons,search}.ts`, `src/canvas/elements.ts:84`, `src/pieces/marks.ts:28`, `src/api/types.ts` (`PackIcon` alone: `{ id: string; name: string; svg: string }`), `tests/screen/catalogue.test.mjs`

**Interfaces:**
- Consumes: `PackIcon` from `src/api/types.ts`
- Produces:

```ts
// packs.ts: imports nothing but the type
export function setPackIcons(icons: readonly PackIcon[]): void;
export function packIcons(): readonly PackIcon[];            // the same list until the next `setPackIcons`
export function packIcon(id: string): PackIcon | undefined;
// catalogue.ts
export type Entry = { /* as before */ pack: readonly string[] }; // icon ids, newest first; [] when the file has none
export const isExtra: (id: string) => boolean;               // a part that only a pack knows: its id begins with "pack-"
export function extras(): readonly Entry[];                  // the packs' icons that no entry names
export const technologyOf: (e: Entry) => string | null;      // null for a generic part alone
```

**In `catalogue.json`,** `pack` is written only where there is one:
- AWS, Azure, Google Cloud: from `pack` in [catalogue-cloud.json](../notes/step-1b/catalogue-cloud.json), `icon-` before it and `-` for the colon: `aws:amazon-ec2` becomes `icon-aws-amazon-ec2`. The two empty ones (`azure-rbac`, `gcp-managed-kafka`) get none.
- The 65 CNCF entries: `icon-cncf-<id>`, but `crio` for cri-o, `artifacthub`, `chaosmesh`, `cloudcustodian`, `metal3-io` for metal3, `notary` for notary-project, `operatorframework`. None for lima, meshery and openfeature.
- `argo envoy etcd fluentd flux helm istio jaeger keycloak kubernetes linkerd nats opentelemetry prometheus` keep their `icon` and get `icon-cncf-<id>` too, so that search does not show them twice.

**An extra** is `{ id: "pack-aws-amazon-braket", name, kind: "unknown", vendor: "aws", generic: null, icon: "icon-aws-amazon-braket", pack: [], aka: [], words: [] }`. No entry of the file may have an id that begins with `pack-`. When its pack is gone the piece keeps its name and shows `icon-unknown`.

- [x] **Step 1: Write the tests.** `packs.test.mjs`, with `setPackIcons([])` after each:

```js
const icon = (id, name) => ({ id, name, svg: `<svg id="${id}"/>` });
const S3 = { catalogue: "aws-s3", kind: "data", generic: "object-storage" };
test("a service shows its own icon while its pack is there", () => {
  assert.equal(iconOf(S3), "icon-object-storage");
  setPackIcons([icon("icon-aws-amazon-simple-storage-service", "Amazon Simple Storage Service")]);
  assert.equal(iconOf(S3), "icon-aws-amazon-simple-storage-service");
  assert.match(atob(iconUrl(iconOf(S3)).split(",")[1]), /amazon-simple-storage-service/);
  setPackIcons([]);
  assert.equal(iconOf(S3), "icon-object-storage");
});
test("the first icon there is counts", () => { /* aws-cloudwatch-logs: with only icon-aws-amazon-cloudwatch that one, with icon-aws-res-amazon-cloudwatch-logs too the latter */ });
test("what BOB has of its own stays", () => { /* argo with icon-cncf-argo; iconSvg("icon-cache") with a pack icon of that id */ });
test("an icon that no entry names is found by search, after the entries, and once", () => {
  // Amazon Braket and Amazon Simple Storage Service in the pack
  /* search("braket") is [pack-aws-amazon-braket]; every entry in search("amazon", 100) stands before it;
     search("simple storage") has aws-s3 and no "pack-"; no list of sections() has an extra; after setPackIcons([]) search("braket") is [] */
});
test("a piece of such an icon says what it is, also when the pack is gone", () => {
  /* technologyOf is "Amazon Braket"; iconOf is icon-unknown without the pack; switched() to it and on to aws-s3 takes the name along;
     technologyOf(entry("cache")) is null, of aws-s3 "Amazon S3"; family() of an extra is that extra alone */
});
```

  In `catalogue.test.mjs`: every `pack` id matches `/^icon-(aws|azure|gcp|cncf)-[a-z0-9-]+$/`; no two entries name the same first one; `checked` refuses `pack: "x"`, `pack: ["icon-cache"]` and the id `pack-x`; `/^icon-gcp-/` holds for every Google entry but `gcp-managed-kafka`.

  The Rust side of this is a test of Task 3.
- [x] **Step 2:** `npm run test:screen` fails.
- [x] **Step 3: Write it.** `iconOf`: the entry's `icon`, else the first of its `pack` that is in the store, else as before. `iconSvg`: BOB's own, else the store's, else the unknown one. `entry` finds an extra too. `search` lists all entries it finds, in their order, and after them the extras, best match first: an extra whose name begins with the typed word still comes after an entry that only its maker's name led to. `extras` and the index of `search` are made again only when `packIcons()` is another list. `described` and `switched` use `technologyOf`.
- [x] **Step 4:** the tests pass. Then every check.

---

### Task 5: Boards show them

**Files:**
- Create: `src/catalogue/packLoader.ts`, `src/api/packs.ts`, `src/pieces/icons.ts`, `src/bench/packs.ts`, `tests/screen/packLoader.test.mjs`, `tests/screen/pieceIcons.test.mjs`
- Modify: `src/main.tsx`, `src/board/BoardScreen.tsx` (both places that call `board`), `src/canvas/editor.ts` (`opened`), `src/palette/Palette.tsx` (`SECTIONS`), `src/bench/scenarios.ts` (one import, one line)

**Interfaces:**
- Consumes: `setPackIcons`, `iconOf`, the command `pack_icons`
- Produces:

```ts
// packLoader.ts
export type PackLoader = {
  load(): Promise<void>;   // reads the icons anew; rejects when that fails, and the icons there were stay
  ready(): Promise<void>;  // settles when no reading is on its way; never rejects
};
export function packLoader(ask: () => Promise<PackIcon[]>, set: (icons: readonly PackIcon[]) => void): PackLoader;
// api/packs.ts
export const packs: PackLoader; // of `call("pack_icons")` and `setPackIcons`
// pieces/icons.ts: a new list, in which only an icon that shows another file than `iconOf` says is a new object
export function withIcons<T extends El>(elements: readonly T[], iconOf: (body: Body) => string): T[];
```

- [x] **Step 1: Write the tests.**
  - Loader: `ready` before any `load` settles at once; `ready` waits for a `load` that is on its way; of two loads the newer answer stays, also when the older one arrives last; a failed `load` leaves what was set, and `ready` still settles.
  - `withIcons`: the icon of a body gets the file that `iconOf` names; an icon without a body, a picture of the learner's, an erased one and one with `v: 2` stay the same objects; nothing but `fileId` differs.
- [x] **Step 2:** `npm run test:screen` fails.
- [x] **Step 3: Write it.** `main.tsx` starts `packs.load()`; a failure there is for Home to show (Task 6). `BoardScreen` shows a board when both the board and `packs.ready()` are there. `opened` passes what it restored through `withIcons`, so an earlier version is right too, on which no rule works. The palette makes its sections when it is shown first on a board, no longer when its file is loaded.
- [x] **Step 4: Scenarios** in `src/bench/packs.ts`, with small SVGs made there, each through the real canvas:
  - `a board from before the pack`: stored with S3, Lambda, a group and three arrows; with the pack the pieces show `icon-aws-...`, every box and every arrow point is as stored, `onChange` was not called, and undo has nothing to take back
  - `the pack is gone again`: the same board, stored with the pack's icons, now with the generic ones, and `onChange` not called
  - `an icon from search`: "braket" placed, renamed, duplicated, switched to S3 and back by undo
  - `the same id with a new picture`: the board opened again after `setPackIcons` with another drawing shows the new one (the pixel in the middle of the icon)
  - `an earlier version`: view only, stored with a pack's icon that is gone: the generic one, not the unknown one
- [x] **Step 5:** the new scenarios and all older ones in WebKit. Then every check.

---

### Task 6: "Icon packs" on Home

**Files:**
- Create: `src/home/IconPacks.tsx`, `src/home/packWords.ts`, `tests/screen/packWords.test.mjs`
- Modify: `src/home/Home.tsx` (below the Trash), `src/styles/home.css`

**Interfaces:**
- Consumes: the five commands, `packs.load()`, `ConfirmButton`, `dayText`
- Produces: `packLine(pack: IconPack, now: Date): string`, `addedWords(added: PackAdded): string`

```text
Icon packs (2)
  Get a pack from its maker's page, then add what you downloaded: the zip, or the folder if your browser has
  unpacked it. The icons belong to their makers. They stay on this Mac.

  AWS                            722 icons, added on 24 December      Open page   Remove
  Azure                          Not added                            Open page
  Google Cloud, core products    Not added                            Open page
  Google Cloud, legacy           216 icons, added on 24 December      Open page   Remove
  CNCF projects                  Not added                            Open page

  [Add icon pack]   AWS: 722 icons added.
```

- [x] **Step 1: Write the tests.**

```js
assert.equal(packLine({ icons: 0, added_at: null }, now), "Not added");
assert.equal(packLine({ icons: 722, added_at: at }, now), "722 icons, added on 24 December");
assert.equal(addedWords({ pack: { name: "AWS", icons: 722 }, skipped: [] }), "AWS: 722 icons added.");
assert.equal(addedWords({ pack: { name: "AWS", icons: 721 }, skipped: ["A"] }), "AWS: 721 icons added. 1 was left out, because BOB cannot use it: A.");
assert.equal(addedWords({ pack: { name: "AWS", icons: 715 }, skipped: [..."ABCDEFG"] }), "AWS: 715 icons added. 7 were left out, because BOB cannot use them: A, B, C, D, E and 2 more.");
```

- [x] **Step 2:** `npm run test:screen` fails.
- [x] **Step 3: Write it,** folded like the Trash, with the count of the packs that are there.
  - While a pack is read the button says "Reading the pack" and is disabled, and so is every "Remove". `null` changes nothing and says nothing.
  - After adding or removing: `packs.load()`, then the list anew. The outcome is a `role="status"`, a failure a `role="alert"` with Rust's sentence. When the icons could not be read at the start, that shows here too, and the section is open.
  - "Remove" is a `ConfirmButton` with "Click again to remove it". Boards keep their pieces. The keyboard's focus then goes to "Add icon pack".
  - In a window of 480 px the line and the buttons go below the name.
- [x] **Step 4:** every check. Then "BOB Dev" is built and tried: the section, "Open page" for one pack, a wrong file, and an Azure pack made by a script with 100 drawn squares. "Open page" was not clicked, because it opens the learner's own browser: the learner tries it with the first download.

---

### Task 7: The real packs, the words, the apps

**Files:**
- Modify: `crates/bob-core/src/packs.rs` (one test), `README.md`, the design (sections 8 and 15), `2026-12-22-step-1-canvas.md`, the notes, `.claude/progress.log`

- [x] **Step 1: A test for the real files,** which nobody else needs: `#[ignore = "needs the packs that Lucas downloaded"] fn the_real_packs()` reads every zip and folder in the folder that `BOB_PACKS` names, and prints for each the pack, the number of icons, the size, the time, and the names left out. For each entry of the catalogue it prints when none of its icons came.

  Run: `BOB_PACKS=<folder that Lucas names> cargo test --offline -p bob-core the_real_packs -- --ignored --nocapture`
  Expected: AWS about 720 icons, Azure about 640, Google 19 and about 216, CNCF about 230, each within 10 seconds. No entry without an icon but `azure-rbac`, `gcp-managed-kafka`, lima, meshery, openfeature, and `azure-entra-id`, whose icon was only in Microsoft's older V18.
- [ ] **Step 2: Put right what differs:** a slug in `catalogue.json` that the real pack spells differently, and a rule of the filter that refuses good icons. More than 5 in 100 left out means that a rule is wrong, not the pack. Each correction gets a test with a drawing made for it.
- [ ] **Step 3: Look at them.** In "BOB Dev", with the packs added: ten services of each maker on the dark and on the light board, at 100 and at 50 percent. What cannot be told from the board gets `Ground::White` for its whole pack.
- [ ] **Step 4: Time it.** From the start of the app to an open board, with all packs and with none: no more than 0.3 seconds apart.
- [x] **Step 5: Write it down.** README: how to add a pack, and that "Open page" leads to the internet. Design: ids of the packs' icons, and the calls above. Step plan: 1d is built, and what 1c must know: a device asks for `pack_icons` once, and adding and removing are for the Mac alone. One line in the progress log.
- [ ] **Step 6:** every check, every scenario in WebKit, then both apps are built. `BOB.app` is not running while it is replaced. Lucas adds the packs to their own BOB.

---

## After this: draw.io's sets

[icons.diagrams.net](https://icons.diagrams.net/), named by Lucas on 2026-12-23, has over a thousand sets, each with its own licence. Their files are draw.io libraries: a JSON list inside XML. Task 1 and the table of Task 3 serve them as they are. What is missing is a reader for that list, and a way to name a set.

The public description leaves four things open (see the [notes](../notes/step-1d/packs.md)), and one real file answers them. **Needed from Lucas:** one set saved as a file, Tabler Outline for instance (MIT licence). Then it is a small plan of its own.
