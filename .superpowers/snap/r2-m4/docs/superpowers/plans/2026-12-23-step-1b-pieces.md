# Step 1b: Pieces, Groups and Connections, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The learner draws a real system design by dragging: pieces from a searchable palette that stay whole, groups that nest and carry what is inside them, arrows that stay attached, in a dark or a light look.

**Architecture:** Every rule about pieces is a pure function over plain element data in `src/pieces`, tested by Node without Excalidraw. One file, `src/canvas/bob.ts`, lets those rules meet Excalidraw: after every finished change it asks `tidy` what is wrong and applies the answer outside undo. The rule is **the body decides**: a piece's invisible body holds its data and its place, and its icon and caption follow. `tidy` reads only the present state, so it holds after undo, redo, paste and a reload alike. The catalogue is one JSON file, the icons are files in the repo that a script packs into one module, and Rust learns two things only: an icon is not a picture of the board, and a piece counts as one element.

**Tech Stack:** as part 1a: Rust 1.96 (edition 2024), Tauri 2, React 19, Vite 8, TypeScript 7, Excalidraw 0.18.1, `node --test`. No new npm package and no new crate.

**Spec:** [design](../specs/2026-12-22-system-design-trainer-design.md), sections 7, 8, 14, 16 and 18. Part of [step 1](2026-12-22-step-1-canvas.md): its list "What 1b has to solve" and its calls 3, 4 and 7 bind this plan. Facts with line numbers: [the trial and Excalidraw](../notes/step-1/trial-and-excalidraw.md), [icons](../notes/step-1/icons.md), [Owl's canvas](../notes/step-1/owl-canvas.md), and the notes of this part in [`notes/step-1b`](../notes/step-1b/).

## Before building

Two things are the learner's, and nothing is built until both are settled.

1. **The iPad check of step 0** (ten minutes, with `npm run ipad` in `trials/canvas`). The overview puts it before 1b. If the iPad failed and another canvas were needed, `src/canvas/bob.ts`, the layer over the canvas and the bench would be written again. The catalogue, the icons, the palette and every rule in `src/pieces` would stay. The learner may also say: build without it.
2. **The downloads.** Approving this plan approves exactly these, fetched once with `curl` into the repo, and nothing else:
   - 62 SVG files and one JSON list from Simple Icons 16.41.0 (CC0), from `cdn.jsdelivr.net/npm/simple-icons@16.41.0/`: `icons/<slug>.svg` (109 KB together) and `data/simple-icons.json`, of which only the 62 entries are kept.
   - 41 SVG files and the licence text from `raw.githubusercontent.com/kubernetes/community/5c5109934243081f6f271eb3fa5619ccfde4136d/`, the state of 2026-12-22 (Apache 2.0 or CC BY 4.0): `icons/svg/...` and `LICENSE`, 312 KB together: 31 resources and 4 infrastructure parts without labels, 6 control plane parts with labels.
   - Nothing for the CNCF projects and the cloud services: their names and kinds were read from public pages while planning and are in the notes.

## Global Constraints

- The `TAO` folder (Owl) is read-only. Copy from it, never write, build or run in it. Below, `TAO/` means `/Users/lucasmariano/Documents/TAO/`.
- No git command. Nothing is installed outside the repo, nothing is published, and the `claude` program is never started.
- Downloads: only those listed above. Rust crates come from the cache: build with `--offline`. `npm install` is not run again: `package.json` and `package-lock.json` do not change.
- Excalidraw stays at `0.18.1`. Only `src/canvas/editor.ts` imports its values. `Canvas.tsx` and `bob.ts` take them from there.
- Files tested by Node end in `.ts`, import with the `.ts` ending, use `import type` for types, and never import Excalidraw's values. Everything in `src/pieces` and `src/catalogue` is such a file.
- `unsafe_code = "forbid"`. No `unwrap`, `expect`, `panic!` or unchecked index outside tests. Clippy warnings are errors.
- The app loads nothing from the internet. Icons are shown from data inside the app.
- No emojis. Texts in the app are plain, short English.
- **Icon ids** begin with `icon-` and hold only letters, digits, `-` and `_`. An icon is never saved into a board, never sent to the library and never counted as a picture.
- **A piece has one size:** body 96 by 104, icon 48, caption 13 px Helvetica (Excalidraw's font 2) from 8 below the icon. It cannot be stretched, turned or flipped.
- **Everything BOB writes into an element** is `customData.bob`, with `v: 1`. What carries a higher `v` is left exactly as it is.
- **Corrections never enter undo** (`CaptureUpdateAction.NEVER`), and the learner's own actions always do, as one step each (`IMMEDIATELY`).
- Every step that ends in "run every check" runs `npm run check`, which must end without a failure, and with no fewer tests than before.

## Calls to check while reading

Each was made for the learner while planning. Say which you do not want.

1. **Icons are white line drawings on a coloured tile,** as in the trial and the mockup. One file serves the dark and the light board. Product icons are the brand's mark in white or dark on a tile of the brand's colour.
2. **The whole window turns light with a light board,** as the mockup shows. Home stays dark.
3. **A piece is renamed only through BOB's own field** (Enter, a double click, or "Rename"). The caption always shows the piece's name.
4. **Cmd+G on pieces makes a group around them** in place of Excalidraw's own grouping, which would break pieces.
5. **Delete asks only after a press on a group,** which selects the group with its contents. A selection made another way (select all, or a box drawn around things) is deleted without a question. Undo brings everything back in both cases.
6. **The arrows of a deleted piece stay** and get the mark of an arrow attached at one end only.
7. **A copy gets its own identity from `tidy`,** not from Excalidraw's `onDuplicate` hook as the overview said. Tried in a browser: for Cmd+D, Alt-drag, paste and the menu, the rule alone gives every copy its own identity, also after undo and redo.
8. **A piece counts as one element** on Home, in Earlier versions, and in the rule that keeps a version when more than half of a board disappears.
9. **The eraser cannot erase a group.** Groups are locked while the eraser is chosen. (The eraser end of a pen gets past this, because it changes the tool in the middle of a press.) Choosing the eraser on a board with groups therefore counts as a change, and BOB saves once.
10. **Groups have two colours that take turns:** the outermost in one, a group inside it in the other, a group inside that in the first again. A service boundary has a dashed line, because it is no place where things run. A group type "Zone" is added to the seven of the design.
11. **A name is at most 60 characters,** and a caption shows at most three lines of it.
12. **The palette lists the generic parts by kind.** A generic part opens to its technologies ("Cache" to Redis and Memcached). Kubernetes and the three clouds are folded sections of their own, and everything, CNCF projects too, is found by search.
13. **A bench page for trying things** (`npm run dev`, then `/bench.html`): the canvas and the palette without a library. Dragging cannot be tried in the background on the real window, so this is where the builder tries it. It is not part of the built app.
14. **The twelve extra shapes are free shapes that say what they are,** not pieces: they can be stretched and coloured like anything drawn by hand.
15. **Colours are recognised, not written down.** The design says every part records its colour role. The plan reads the role from what a part is (caption, arrow, group) and how deep a group lies, so it holds for copies and after undo. What you draw by hand in the standard pen colour turns with the look. A colour you pick stays, with one exception: black picked by hand turns light when you change to the dark board.
16. **`trials/` is deleted at the end** only if the iPad check is done and the learner says yes.

## Review Focus

The five things most likely to hurt someone using this, which the design does not spell out. Each is pinned by a test, or by a named check on the bench or in the window, in the tasks given.

1. **Undo and redo after BOB corrected something.** At no step is a piece half there: an icon without its body, a body without its caption, a caption in another place. (Tests in Task 6, bench in Task 8)
2. **A copy passes for the original:** duplicate, Alt-drag, paste on the same board and on another, and a redo of each. Every copy is a piece of its own, and the one that stays in place keeps its arrows. (Tests in Task 6, bench in Task 8)
3. **A board that BOB did not leave whole, or that a newer BOB wrote:** a body without its icon, a catalogue id that no longer exists, `v: 2`. It opens, shows the generic icon, loses nothing, and what is newer is not touched. (Tests in Tasks 2 and 6)
4. **Icons count as the learner's pictures.** Then every piece would be saved into its board, placing one would be reported as "1 picture is not saved", and opening a board would count as a change. (Tests in Tasks 1 and 8, window in Task 13)
5. **A group disappears and takes its contents along without a word:** by Delete, Backspace, the right-click menu, Cut or the eraser. (Tests in Task 7, bench in Task 10)

---

## Files

```text
catalogue/catalogue.json            the catalogue: kinds, group types, entries
icons/own/<id>.svg                  BOB's own drawings, 24 by 24
icons/brands/<slug>.svg  brands.json     Simple Icons 16.41.0, as fetched
icons/kubernetes/<name>.svg  LICENSE     as fetched
icons/NOTICE.md                     sources, licences, trademarks
scripts/icons.mjs                   packs icons/ into src/catalogue/icons.gen.ts
bench.html                          the bench page (development only)
crates/bob-core/src/saving.rs       changed: icons are no pictures, a piece counts as one
src/
  catalogue/catalogue.ts  search.ts  icons.ts  icons.gen.ts (written by the script)
  pieces/bob.ts        what BOB writes into an element, and the few fields the rules read
  pieces/piece.ts  group.ts  shapes.ts      a piece, a group and the twelve shapes as descriptions
  pieces/nesting.ts  attach.ts  overlay.ts  from the trial: what is in a group, arrows on bodies, places on the screen
  pieces/lanes.ts      a second arrow between the same two pieces
  pieces/marks.ts      which arrows hang loose, and a piece switched to another technology
  pieces/look.ts       the two looks and which a background means
  pieces/tidy.ts       the body decides
  pieces/check.ts      what is not whole on a board, for the tests and the bench
  pieces/select.ts  remove.ts  menu.ts  keys.ts  grips.ts    decisions, each a pure function
  canvas/bob.ts        the one place where the rules meet Excalidraw
  canvas/Canvas.tsx  editor.ts  scene.ts    changed
  canvas/Layer.tsx     what BOB draws over the canvas: grips, marks, the name field
  canvas/SelectionBar.tsx  AskDelete.tsx
  palette/Palette.tsx  useDrag.ts  dragLogic.ts
  board/Workspace.tsx  canvas, palette, bar and layer together; BoardScreen and the bench show it
  bench/main.tsx  scenarios.ts
  styles/pieces.css    board.css and base.css changed
tests/screen/*.test.mjs   tests/screen/help/elements.mjs
```

`src/pieces` never imports from `src/canvas`, `src/palette` or `src/board`. `trials/` is only read.

---

### Task 1: Rust: an icon is no picture, and a piece counts as one

**Files:**
- Modify: `crates/bob-core/src/saving.rs` (`Part`, `Element`, `ElementVisitor`, `Elements::visit_seq`)
- Test: in the file's `#[cfg(test)] mod tests`

**Interfaces:**
- Produces: no new name outside the file. `read_scene` gives a `Drawn` in which `elements` and `ids` leave out BOB's helper elements, and `files` leaves out icons. Everything built on `Drawn` follows: the number on Home and in Earlier versions, the rule that keeps a version when more than half disappears, the pictures that are kept, `kept_files`, and the clean-up.
- A **helper** is an element whose `customData.bob.role` is `"icon"`, `"caption"`, `"tag"` or `"title"`. An **icon** is a file id that begins with `icon-`.

- [ ] **Step 1: Write the failing tests,** in `mod tests` of `saving.rs`. (`scene_of`, because that module already uses a `scene`. It needs `use std::collections::BTreeSet;` and `read_scene`.)

```rust
fn piece(id: &str) -> String {
    format!(
        r#"{{"id":"{id}-icon","type":"image","fileId":"icon-cache","customData":{{"bob":{{"v":1,"role":"icon","owner":"{id}"}}}}}},
           {{"id":"{id}-caption","type":"text","customData":{{"bob":{{"v":1,"role":"caption","owner":"{id}"}}}}}},
           {{"id":"{id}-body","type":"rectangle","customData":{{"bob":{{"v":1,"role":"body","owner":"{id}","label":"Cache"}}}}}}"#
    )
}
fn scene_of(elements: &[String]) -> String { format!(r#"{{"elements":[{}]}}"#, elements.join(",")) }

#[test] fn a_piece_counts_as_one_element() {
    let drawn = read_scene(&scene_of(&[piece("a"), piece("b")])).unwrap();
    assert_eq!(drawn.elements, 2);
    assert_eq!(drawn.ids, BTreeSet::from(["a-body".to_string(), "b-body".to_string()]));
    assert!(drawn.files.is_empty());
}
#[test] fn a_group_counts_as_one_element() {
    let parts = ["group", "tag", "title"].map(|role| format!(r#"{{"id":"g-{role}","type":"rectangle","customData":{{"bob":{{"v":1,"role":"{role}","owner":"g"}}}}}}"#));
    assert_eq!(read_scene(&scene_of(&parts)).unwrap().elements, 1);
}
#[test] fn an_icon_is_no_picture_of_the_board() {
    let loose = r#"{"id":"x","type":"image","fileId":"icon-si-redis"}"#.to_string();
    let photo = r#"{"id":"y","type":"image","fileId":"abc"}"#.to_string();
    let drawn = read_scene(&scene_of(&[loose, photo])).unwrap();
    assert_eq!(drawn.files, BTreeSet::from(["abc".to_string()]));
    assert_eq!(drawn.elements, 2);
}
#[test] fn odd_custom_data_does_not_stop_a_save() {
    let odd = [r#"5"#, r#""x""#, "null", "[]", r#"{"bob":7}"#, r#"{"bob":{"role":3}}"#, r#"{"bob":{"role":"body","label":"\ud83d"}}"#]
        .map(|custom| format!(r#"{{"id":"e","type":"rectangle","customData":{custom}}}"#));
    assert_eq!(read_scene(&scene_of(&odd)).unwrap().elements, 7);
}
```

Two more, written with the helpers the file's tests already have:

- `an_icon_that_is_sent_is_not_stored`: a save whose scene shows `icon-cache` and whose `new_files` holds a file with that id answers with `kept_files` that does not name it, and `board_files` has no row for it.
- `losing_most_pieces_keeps_a_version`: a board of four pieces (twelve elements in the scene) is saved, then saved again with one piece. The second save keeps an earlier version with the reason `Shrunk`.

- [ ] **Step 2: Run them to see them fail.** Run: `cargo test -p bob-core --offline saving`. Expected: the first four fail on the numbers (6, 3, two files, and the last one passes or fails on a refused scene).

- [ ] **Step 3: Implement.** `Part` gains `CustomData`. `Element` gains `helper: bool`. `customData` is read the way `ElementVisitor` reads an element: a visitor that takes a map, looks only at the key `bob`, and in it only at the key `role` when it is a text. Any other kind of value says nothing, and no other text inside is read, because `serde_json` refuses half an emoji only where it reads a text. In `Elements::visit_seq`, after the erased elements: a picture's file is kept unless it begins with `icon-`, and a helper is neither counted nor added to `ids`.

- [ ] **Step 4: Run every check.** Run: `npm run check`. Expected: all pass, with six more Rust tests than before.

---

### Task 2: The catalogue

**Files:**
- Create: `catalogue/catalogue.json`, `src/catalogue/catalogue.ts`, `src/catalogue/search.ts`, `tests/screen/catalogue.test.mjs`
- Modify: `tsconfig.json` (`"resolveJsonModule": true`)
- Copy from: `docs/superpowers/notes/step-1b/catalogue.json`, which is the finished file: 379 entries, 59 of them generic parts, made while planning. A throwaway version of this task passed the tests below on it.
- Read first: `docs/superpowers/notes/step-1b/catalogue-generic.md`

**Interfaces, produces:**

```ts
// catalogue/catalogue.json
{ "v": 1,
  "kinds":  [{ "id": "data", "name": "Data", "fallback": "database" }, ...],      // ten, in the order of the design's section 8
  "groups": [{ "id": "region", "name": "Region", "aka": ["data center"] }, ...],  // region, zone, vpc, subnet, cluster, node-pool, boundary, plain
  "entries": [{ "id": "redis", "name": "Redis", "kind": "cache", "vendor": null, "generic": "cache", "icon": "icon-si-redis", "aka": ["remote dictionary server"], "words": ["in-memory", "key value"] }, ...] }

// src/catalogue/catalogue.ts
export type Entry = { id: string; name: string; kind: string; vendor: "aws" | "azure" | "gcp" | "cncf" | "kubernetes" | null; generic: string | null; icon: string | null; aka: string[]; words: string[] };
export const KINDS: readonly { id: string; name: string; fallback: string }[];
export const GROUPS: readonly { id: string; name: string; aka: string[] }[];
export const ENTRIES: readonly Entry[];
/** A catalogue read from JSON, checked. It throws, naming the entry, when the file is not whole. `ENTRIES` and the rest come from it. */
export function checked(data: unknown): { kinds: typeof KINDS; groups: typeof GROUPS; entries: readonly Entry[] };
export function entry(id: string): Entry | undefined;
/** What a piece remembers of its entry, so that it still says what it is when the entry is gone. */
export type Known = { catalogue: string; kind: string; generic: string | null };
/** The generic part and then its technologies: products by name, then CNCF projects, Kubernetes and cloud services. For an entry that is gone: the family of what the piece remembers. */
export function family(of: Known): Entry[];
/** The file id of the icon a piece shows: the first there is of its entry's, its generic part's and its kind's fallback's, or "icon-unknown". While the entry is found, the catalogue counts and not what the piece remembers. */
export function iconOf(of: Known): string;
/** The palette without a search: one section for each kind, holding its generic parts only, the first six open; then Kubernetes, AWS, Azure and Google Cloud, folded. */
export function sections(): { id: string; title: string; folded: boolean; entries: Entry[] }[];

// src/catalogue/search.ts
/** The entries a typed text finds, best first, at most `limit`. Capitals, accents and signs do not matter. */
export function search(text: string, limit?: number): Entry[];   // limit 30
```

- An id is lower case letters, digits and `-`, and never changes once a board may hold it. `generic` names the generic part a technology belongs to, and is `null` for a generic part. `icon` is `null` for an entry that shows its generic part's icon: every cloud service and CNCF project until part 1d, and products without a logo in Simple Icons, such as Memcached.
- Icon ids: `icon-<id>` for BOB's own, `icon-si-<slug>` for Simple Icons, `icon-k8s-<name>` for Kubernetes.
- The ten kind ids are `edge`, `entry`, `compute`, `data`, `cache`, `messaging`, `processing`, `observability`, `security`, `flowchart`. Their names: "Clients and edge", "Entry", "Compute", "Data", "Cache", "Messaging", "Processing", "Observability", "Security", "Flowchart". Each names one of its generic parts as its `fallback`, for a piece whose entry is gone: `client`, `api-gateway`, `service`, `database`, `cache`, `queue`, `batch-processing`, `metrics`, `permissions`, `flow-step`.
- The ids of cloud services and Kubernetes parts begin with their vendor (`aws-`, `azure-`, `gcp-`, `k8s-`), because names meet across vendors.
- `catalogue.ts` reads the file with `import data from "../../catalogue/catalogue.json" with { type: "json" }`. Node needs the attribute, and Vite and `tsc` take it. The import types every text as `string`, so the file passes through `checked` once. Step 2 of the design reads the same file from Rust with `include_str!`. The file is kept outside `crates/`, because Vite does not watch that folder.

- [ ] **Step 1: Write the failing tests**

```js
// catalogue.test.mjs
test("the catalogue is whole", () => {
  const ids = ENTRIES.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(KINDS.map((k) => k.id), ["edge", "entry", "compute", "data", "cache", "messaging", "processing", "observability", "security", "flowchart"]);
  assert.deepEqual(GROUPS.map((g) => g.id), ["region", "zone", "vpc", "subnet", "cluster", "node-pool", "boundary", "plain"]);
  for (const e of ENTRIES) {
    assert.match(e.id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(e.name.trim() === e.name && e.name.length > 0 && e.name.length <= 60, e.id);
    assert.ok(KINDS.some((k) => k.id === e.kind), e.id);
    if (e.generic === null) assert.ok(e.icon, `${e.id} is a generic part and needs an icon`);
    else assert.equal(entry(e.generic)?.generic, null, `${e.id} names a generic part that is none`);
    if (e.icon !== null) assert.match(e.icon, /^icon-[A-Za-z0-9_-]{1,90}$/);
  }
  for (const k of KINDS) assert.deepEqual([entry(k.fallback)?.generic, entry(k.fallback)?.kind], [null, k.id], k.id);
});
test("a catalogue that is not whole is refused, with the entry's name", () => {
  const good = { v: 1, kinds: [{ id: "cache", name: "Cache", fallback: "cache" }], groups: [], entries: [{ id: "cache", name: "Cache", kind: "cache", vendor: null, generic: null, icon: "icon-cache", aka: [], words: [] }] };
  assert.equal(checked(good).entries.length, 1);
  const bad = (change) => ({ ...good, entries: [{ ...good.entries[0], ...change }] });
  for (const change of [{ kind: "nope" }, { vendor: "ibm" }, { generic: "missing" }, { icon: "picture.svg" }, { id: "Cache" }, { aka: "redis" }]) assert.throws(() => checked(bad(change)), /cache/i);
  assert.throws(() => checked({ ...good, entries: [...good.entries, ...good.entries] }), /cache/);
  assert.throws(() => checked("text"));
});

test("it holds what the design names", () => {
  const parts = ["browser", "mobile", "dns", "cdn", "firewall", "api-gateway", "load-balancer", "reverse-proxy", "ingress", "service", "worker", "scheduled-job", "batch-job", "function", "container",
    "sql", "document-db", "key-value", "wide-column", "graph-db", "search", "time-series", "vector-db", "object-storage", "warehouse", "cache", "queue", "event-log", "pubsub",
    "stream-processing", "batch-processing", "metrics", "logs", "traces", "dashboards", "alerts", "sign-in", "permissions", "secrets", "keys",
    "flow-start", "flow-step", "flow-decision", "flow-data", "flow-document", "flow-note"];
  for (const id of parts) assert.equal(entry(id)?.generic, null, id);
  for (const vendor of ["aws", "azure", "gcp"]) {
    const count = ENTRIES.filter((e) => e.vendor === vendor).length;
    assert.ok(count >= 35 && count <= 50, `${vendor}: ${count}`);
    assert.ok(ENTRIES.filter((e) => e.vendor === vendor).every((e) => e.icon === null && e.generic !== null), vendor);
  }
  assert.equal(ENTRIES.filter((e) => e.vendor === "kubernetes").length, 41);
  assert.ok(ENTRIES.filter((e) => e.icon?.startsWith("icon-si-")).length >= 60);
  assert.ok(ENTRIES.filter((e) => e.vendor === "cncf").length >= 20);
});

test("a piece always has an icon to show", () => {
  assert.equal(iconOf({ catalogue: "redis", kind: "cache", generic: "cache" }), "icon-si-redis");
  assert.equal(iconOf({ catalogue: "memcached", kind: "cache", generic: "cache" }), "icon-cache");     // call 7 of the overview
  assert.equal(iconOf({ catalogue: "cache", kind: "cache", generic: null }), "icon-cache");
  assert.equal(iconOf({ catalogue: "gone", kind: "data", generic: "sql" }), "icon-sql");               // the entry is gone: what the piece remembers
  assert.equal(iconOf({ catalogue: "gone", kind: "data", generic: "gone too" }), "icon-database");     // the fallback of its kind
  assert.equal(iconOf({ catalogue: "gone", kind: "no such kind", generic: null }), "icon-unknown");
  assert.equal(iconOf({ catalogue: "redis", kind: "wrong", generic: "wrong" }), "icon-si-redis");      // the catalogue counts while the entry is found
});

test("a piece can be switched within its family", () => {
  assert.equal(family({ catalogue: "redis", kind: "cache", generic: "cache" })[0].id, "cache");
  assert.ok(family({ catalogue: "cache", kind: "cache", generic: null }).some((e) => e.id === "redis"));
  assert.equal(family({ catalogue: "gone", kind: "data", generic: "sql" })[0].id, "sql");
  assert.deepEqual(family({ catalogue: "gone", kind: "no such kind", generic: null }), []);
});

test("the palette shows the generic parts by kind and folds the long lists", () => {
  const all = sections();
  assert.deepEqual(all.map((s) => [s.id, s.folded]), [["edge", false], ["entry", false], ["compute", false], ["data", false], ["cache", false], ["messaging", false],
    ["processing", true], ["observability", true], ["security", true], ["flowchart", true], ["kubernetes", true], ["aws", true], ["azure", true], ["gcp", true]]);
  assert.ok(all.slice(0, 10).every((s) => s.entries.every((e) => e.generic === null && e.kind === s.id)));
  assert.deepEqual(all.find((s) => s.id === "cache").entries.map((e) => e.id), ["cache"]);
});

// search
test("search finds by name, other names and words", () => {
  assert.equal(search("redis")[0].id, "redis");
  assert.equal(search("REDIS")[0].id, "redis");
  assert.equal(search("postgres")[0].id, "postgresql");
  assert.equal(search("s3")[0].vendor, "aws");
  assert.ok(search("queue").slice(0, 3).some((e) => e.id === "queue"));
  assert.ok(search("key value").some((e) => e.id === "key-value"));
  assert.equal(search("pub/sub")[0].id, search("pubsub")[0].id);
  const cache = search("cache").map((e) => e.id);
  assert.equal(cache[0], "cache");
  assert.ok(cache.includes("redis"));                                // the name of its generic part finds a technology
  assert.ok(search("amazon").every((e) => e.vendor === "aws") && search("amazon").length > 0);
});
test("search takes anything typed", () => {
  for (const typed of ["", "   ", "(", "[a-z", "\\", "*", "é", "a".repeat(500)]) assert.ok(Array.isArray(search(typed)));
  assert.deepEqual(search(""), []);
  assert.ok(search("a").length <= 30 && search("a", 5).length === 5);
});
```

- [ ] **Step 2: Run them to see them fail.** Run: `npm run test:screen`. Expected: `catalogue.ts` is missing.

- [ ] **Step 3: Copy the catalogue** to `catalogue/catalogue.json`. Two generic parts were added to the 57 of the note, because 32 CNCF projects and tools and three registries fitted none: "Platform tool" (compute) and "Container registry" (data).

- [ ] **Step 4: Implement `catalogue.ts` and `search.ts`.** Search reads an entry's name, other names, search words and id, the names of its kind and of its generic part, and its vendor's names ("aws" and "amazon", "azure" and "microsoft", "gcp" and "google", "kubernetes" and "k8s", "cncf"). Text is compared in lower case without accents (`normalize("NFD")` without the marks), once with every sign read as a space and once with only letters and digits left, so that "pub/sub", "pub sub" and "pubsub" meet. Every typed word must begin a word of the entry. Order: the name begins with the text; a word of the name begins with it; another name; a search word; the rest. Within one rank: generic parts, products, CNCF projects, Kubernetes, cloud services, each by name. No regular expression is built from what was typed.

- [ ] **Step 5: Run every check.** Expected: all pass, with eight more screen tests.

---

### Task 3: The icons

**Files:**
- Create: `icons/own/<id>.svg` (60: one for each generic part, and `unknown.svg`), `icons/brands/<slug>.svg`, `icons/brands/brands.json`, `icons/kubernetes/<name>.svg`, `icons/kubernetes/LICENSE`, `icons/NOTICE.md`, `scripts/icons.mjs`, `src/catalogue/icons.ts`, `src/catalogue/icons.gen.ts` (written by the script), `tests/screen/icons.test.mjs`
- Modify: `package.json`: a script `"icons": "node scripts/icons.mjs"`, and `check` runs `node scripts/icons.mjs --check` after the screen tests
- Read first: `docs/superpowers/notes/step-1b/catalogue-brands.md` (addresses, licences, the tile), `catalogue-generic.md` (what each own icon shows), `trials/canvas/src/icons.ts` (the five icons the learner has seen)

**Interfaces:**
- Consumes: `ENTRIES`, `KINDS` (Task 2).
- Produces:

```ts
// scripts/icons.mjs: also a module, so that its three readers are tested
export function own(svg: string, tile: string): string;        // BOB's drawing, 24 by 24, on a tile of this colour
export function brand(svg: string, hex: string): string;       // a Simple Icons file on a tile of the brand's colour
export function kubernetes(svg: string): string;                // a Kubernetes file, cleaned and made square
export function packed(root: string): string;                   // the whole text of icons.gen.ts for the repo at `root`
// run as a program: writes src/catalogue/icons.gen.ts; with --check it writes nothing and ends with 1 when the file differs

// src/catalogue/icons.gen.ts
export const ICONS: Readonly<Record<string, string>>;           // icon id -> SVG text, sorted by id

// src/catalogue/icons.ts
export function iconSvg(id: string): string;                    // the unknown icon for an id it does not have
export function iconUrl(id: string): string;                    // "data:image/svg+xml;base64,..."
export function iconFile(id: string): { id: string; mimeType: "image/svg+xml"; dataURL: string; created: number };   // as Excalidraw keeps a picture; created is 1
```

- Every packed icon begins with `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="`, is plain ASCII, and holds no script, no link and no reference outside itself. Excalidraw needs the width and height, and takes SVG pictures only as base64.
- **The tile** (own and brand icons): `viewBox="0 0 48 48"`, `<rect x="1" y="1" width="46" height="46" rx="11">` in the tile colour, with a hairline `stroke="#8a8a8a" stroke-opacity="0.7"`, so that a near-black tile shows on the dark board and a near-white one on the light board.
- **Own:** the drawing is scaled into the tile with `translate(9 9) scale(1.25)`, `fill="none" stroke="#ffffff" stroke-width="1.75"`, round caps and joins. Tile colours by kind, each computed to stand at least 3 to 1 against both boards and 4.5 to 1 under the white lines: edge `#5a6b7d`, entry `#6d4fd0`, compute `#3f63dc`, data `#2f7d46`, cache `#b0396f`, messaging `#9a6210`, processing `#a8501a`, observability `#23808a`, security `#8a4fa3`, flowchart `#6b6a66`. `unknown` is a dashed rounded square on `#6b6a66`. Nobody has looked at these ten side by side yet: Step 4 does.
- **Brand:** the mark is one path, scaled with `translate(10.8 10.8) scale(1.1)`, filled `#ffffff` when white stands at least 3 to 1 against the brand's colour, else `#1b1b1f`. Taking whichever contrasts more would turn 20 marks dark that people know as white, Redis and Docker among them.
- **Kubernetes:** no tile. `metadata`, Inkscape's own elements, every attribute with a prefix, every `id`, and every style that begins with `-inkscape` go. An `<a>` (there is one, in `cm.svg`) goes and what is in it stays. The `viewBox` is padded to a centred square.

- [ ] **Step 1: Fetch the files** (the downloads the learner approved). One `curl` for each file, `--fail --silent --show-error --max-filesize 200000` (600000 for `simple-icons.json`, which has 458,870 bytes), into `icons/brands/` and `icons/kubernetes/` under the names in the note. From `data/simple-icons.json` keep, in `icons/brands/brands.json`, only `title`, `slug`, `hex`, `source`, `guidelines` and `license` of the 62 slugs. Fetch the licence text of `kubernetes/community` as `icons/kubernetes/LICENSE`. Then write `icons/NOTICE.md`: for each of the three sources its address, version or branch, date, licence, and the sentence about trademarks from section 6 of the note. A file that cannot be fetched stops this step: report it, do not draw a stand-in.

- [ ] **Step 2: Write the failing tests**

```js
// icons.test.mjs
const START = /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="192" height="192" viewBox="[-0-9. ]+">/;
test("every icon the catalogue names is there", () => {
  for (const id of [...ENTRIES.map((e) => e.icon).filter(Boolean), "icon-unknown"]) assert.ok(ICONS[id], id);
});
test("every icon is a plain picture of 192 by 192", () => {
  for (const [id, svg] of Object.entries(ICONS)) {
    assert.match(id, /^icon-[A-Za-z0-9_-]{1,90}$/);
    assert.match(svg, START, id);
    assert.match(svg, /^[\x20-\x7e\n]*$/, id);
    assert.doesNotMatch(svg, /<script|<foreignObject|<image|<a[\s>]|<style|\son[a-z]+\s*=|href|@import|javascript:/i, id);
    assert.doesNotMatch(svg.replaceAll("url(#", ""), /url\(/i, id);
  }
});
test("all icons together stay small", () => {
  assert.ok(Object.values(ICONS).join("").length < 700_000);
});
test("the packed file is what the script writes", () => {
  assert.equal(readFileSync(new URL("../../src/catalogue/icons.gen.ts", import.meta.url), "utf8"), packed(fileURLToPath(new URL("../..", import.meta.url))));
});
test("an id without an icon shows the unknown one", () => {
  assert.equal(iconSvg("icon-nope"), ICONS["icon-unknown"]);
  assert.ok(iconUrl("icon-cache").startsWith("data:image/svg+xml;base64,"));
  assert.deepEqual(Object.keys(iconFile("icon-cache")), ["id", "mimeType", "dataURL", "created"]);
});
test("a file that is more than a drawing is refused", () => {
  const mark = '<svg role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><title>X</title><path d="M0 0h24v24H0z"/></svg>';
  assert.match(brand(mark, "DC382D"), START);
  assert.match(brand(mark, "DC382D"), /fill="#ffffff"/);
  assert.match(brand(mark, "FFDD00"), /fill="#1b1b1f"/);
  for (const bad of [mark.replace("<path", "<script>1</script><path"), mark.replace("<path", '<path onload="x()"'), mark.replace("M0 0", "M0 0<"), "not an svg"]) assert.throws(() => brand(bad, "DC382D"));
  assert.throws(() => brand(mark, "red"));
  assert.throws(() => own('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><image href="http://x/y.png"/></svg>', "#4263eb"));
  const k8s = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="0 0 18.04 17.5"><metadata>x</metadata><path inkscape:label="a" id="p" d="M0 0h1" style="fill:#326ce5"/></svg>';
  assert.doesNotMatch(kubernetes(k8s), /metadata|inkscape|id=/);
  assert.match(kubernetes(k8s), /viewBox="-?[0-9.]+ -?[0-9.]+ 18\.04 18\.04"/);
  assert.throws(() => kubernetes(k8s.replace("<path", '<use href="http://x/y.svg#a"/><path')));
});
```

- [ ] **Step 3: Run them to see them fail.** Expected: `scripts/icons.mjs` exports nothing yet.

- [ ] **Step 4: Draw BOB's own icons.** One file for each generic part of the catalogue, named by its id, and `unknown.svg`: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">` holding only `path`, `rect`, `circle`, `ellipse`, `line`, `polyline` and `polygon`, drawn as lines between 3 and 21, without colours. The table in section 2 of `catalogue-generic.md` says what each shows. Nine are drawn already in the mockup (`docs/superpowers/mockups/2026-12-22-front-end.html:193-206`): take them, except its `kafka`, which imitates a logo. Then open a page that shows all 60 at 24 px and at 48 px on `#121212` and on `#ffffff` (a scratch HTML file that reads `icons.gen.ts` will do), look at it in the browser pane, and redraw any two that pass for each other. "Platform tool" is a wrench across a cog, and "Container registry" a shelf with three boxes. Change a tile colour when two kinds cannot be told apart, keeping the contrast named above.

- [ ] **Step 5: Implement `scripts/icons.mjs` and `icons.ts`.** Each reader checks the whole text against what it allows and throws with the file's name otherwise. `own`: the root as above, the seven shape elements, and only the attributes `d x y width height rx ry cx cy r x1 y1 x2 y2 points transform`. `brand`: exactly Simple Icons' form, `<svg role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><title>…</title><path d="…"/></svg>`, with a path of digits, letters, spaces, `.`, `,` and `-` only, and a hex of six digits. `kubernetes`: the elements `svg g path rect circle ellipse polygon polyline line text tspan defs linearGradient stop`; `style` attributes are kept when they hold no `url(` other than `url(#`, no `@`, no `\` and no `expression`; anything else is refused. `packed` reads the catalogue for the kind of each own icon, and refuses an own icon without an entry and a brand without a line in `brands.json`.

- [ ] **Step 6: Pack and run every check.** Run: `npm run icons`, then `npm run check`. Expected: all pass, with six more screen tests, and `node scripts/icons.mjs --check` ends with 0.

---

### Task 4: A piece, a group and their arrows as data

**Files:**
- Create: `src/pieces/{bob,piece,group,nesting,attach,overlay,lanes}.ts`, `tests/screen/help/elements.mjs`, `tests/screen/{piece,group,nesting,attach,overlay,lanes}.test.mjs`
- Copy from: `trials/canvas/src/{model,nesting,attach,overlay}.ts` and `trials/canvas/tests/*.test.mjs` (not `meter`). `model.ts` divides into `bob.ts`, `piece.ts` and `group.ts`; its fixtures (`urlShortener`, `filling`, `Finding`, `Kind`) go to `src/bench/scenarios.ts` in Task 8.
- Read first: `docs/superpowers/notes/step-1b/trial.md`

**Interfaces:**
- Consumes: nothing of the earlier tasks. (`iconOf` is handed in by the caller.)
- Produces:

```ts
// bob.ts
export type Body  = { v: 1; role: "body"; owner: string; catalogue: string; kind: string; generic: string | null; technology: string | null; label: string; note: string };
export type Part  = { v: 1; role: "icon" | "caption"; owner: string };
export type Group = { v: 1; role: "group"; owner: string; group: string; label: string; note: string };
export type Tag   = { v: 1; role: "tag" | "title"; owner: string };
export type Shape = { v: 1; role: "shape"; owner: string; shape: string };
export type Bob = Body | Part | Group | Tag | Shape;
type Binding = { elementId: string; fixedPoint?: readonly number[] | null; focus?: number; gap?: number };
/** The fields of Excalidraw's elements that the rules read. */
export type El = {
  id: string; type: string; x: number; y: number; width: number; height: number; isDeleted: boolean; groupIds: readonly string[];
  angle?: number; locked?: boolean; strokeColor?: string; backgroundColor?: string; fillStyle?: string; strokeStyle?: string;
  fileId?: string | null; status?: string; scale?: readonly number[]; crop?: unknown;
  text?: string; fontSize?: number; containerId?: string | null;
  boundElements?: readonly { id: string; type: string }[] | null;
  startBinding?: Binding | null; endBinding?: Binding | null; elbowed?: boolean; points?: readonly (readonly number[])[];
  customData?: { bob?: unknown; [more: string]: unknown };
};
export type Box = Pick<El, "id" | "x" | "y" | "width" | "height">;
export type Skeleton = Box & { type: string; groupIds?: string[]; customData?: { bob: Bob }; [more: string]: unknown };
/** What BOB wrote into an element. Nothing for an element that is not BOB's, or whose `v` is not 1. */
export function bobOf(e: El): Bob | undefined;
export const roleOf: (e: El) => Bob["role"] | undefined;
export const isIcon: (id: unknown) => id is string;            // begins with "icon-"
export const NAME_LIMIT = 60;
export const NOTE_LIMIT = 500;
export function stamp(): string;                                // new for every piece: `${Date.now().toString(36)}-${count}`; the iPad has no crypto.randomUUID over http

// piece.ts
export const PIECE = { width: 96, height: 104, icon: 48, gap: 8, font: 13, family: 2, wrap: 14, lines: 3 } as const;
/** A body's fill. Excalidraw takes a shape without a fill for a hollow one: presses and arrows would pass through. */
export const HOLLOW = "#ffffff01";
/** A name as the caption shows it: a word joins a line while the line stays within 14 characters, a longer word is cut at 14, and at most three lines show. Whatever is cut ends in "...". */
export function captionLines(label: string): string;
/** What was typed as a name: trimmed, one space between words, at most NAME_LIMIT characters; `instead` when nothing is left. */
export function cleanName(typed: string, instead: string): string;
/** Where a body's icon belongs, and its caption's middle and top. */
export function under(body: Omit<Box, "id">): { icon: Omit<Box, "id">; middle: number; top: number };
/** A piece, its body last and so on top: presses and arrows drawn by hand meet the body first. Ids are `${owner}-icon`, `-caption`, `-body`, and the three share the group `${owner}-parts`. */
export function pieceSkeletons(p: { owner: string; catalogue: string; kind: string; generic: string | null; technology: string | null; label: string; note?: string; icon: string; ink: string; x: number; y: number }): Skeleton[];

// group.ts
export const GROUP = { width: 320, height: 200, minWidth: 120, minHeight: 80, pad: 24, padTop: 44, tagLeft: 10, tagTop: 10, tagHeight: 22, tagPad: 10, font: 12 } as const;
/** A group: its rectangle (`${owner}-group`), then its tag (`${owner}-tag`) with the title inside. A service boundary has a dashed line. */
export function groupSkeletons(g: { owner: string; group: string; label: string; x: number; y: number; width: number; height: number; fill: string; line: string; tagText: string }): Skeleton[];
/** The rectangle of a group drawn around these boxes: 24 to the sides and below, 44 above for the tag. */
export function around(boxes: readonly Omit<Box, "id">[]): Omit<Box, "id">;

// nesting.ts: as in the trial, with contentsOf changed
export function together(a: El, b: El): boolean;               // the same owner and the same first group id
export function groupOf(el: El, all: readonly El[]): string | null;
export function depthOf(group: El, all: readonly El[]): number;     // 0 for a group in no other
export function contentsOf(groupId: string, all: readonly El[]): Set<string>;
export function pressed(hit: El | null, all: readonly El[]): Set<string> | null;
export function partsOf(hit: El, all: readonly El[]): Set<string>;
export function alone(hit: El | null, all: readonly El[], selected: ReadonlySet<string>): Set<string> | null;

// attach.ts: as in the trial; toFacing takes the lane as a third argument (0.5 when left out)
// overlay.ts: badgeAt as in the trial, and
export function boxOnScreen(el: Omit<Box, "id">, view: { scrollX: number; scrollY: number; zoom: number }): { left: number; top: number; width: number; height: number };

// lanes.ts
export const LANES = [0.5, 0.3, 0.7, 0.15, 0.85] as const;
/** The share along a body's side for the arrow `arrowId` between the bodies `a` and `b`: the first lane that no other live arrow between the same two, in either direction, has taken. 0.5 when all five are taken. */
export function lane(arrowId: string, a: string, b: string, all: readonly El[]): number;
```

- **What a body remembers.** `catalogue` is the id of the entry the piece shows, a generic part or a technology. `kind` and `generic` are copies from that entry, read only when the entry is gone. `technology` is the technology's name, and `null` for a generic part. `label` is the piece's name, without line breaks. The icon's file is never written into the body: `tidy` works it out each time, so a pack added later can bring the real picture.
- **What a group holds** (`contentsOf`), by call 4 of the overview. A group holds a thing when the group is the smallest group around the thing's middle, or holds that smallest group.
  - A piece goes by its body's middle, with its icon and caption. A group goes by its rectangle's middle, with its tag and title, and only into a larger group.
  - Anything else that is no arrow goes by its own middle. Shapes the learner grouped by hand go together, by the middle of the box around all of them. A text inside a shape goes with its shape.
  - An arrow with both ends attached goes when both things it is attached to go. An arrow with one end attached goes when that thing goes and its free end lies in the group's rectangle. An arrow attached to nothing goes by the middle of its box. A label goes with its arrow.
- `tests/screen/help/elements.mjs` gives every later test its fixtures. `piece(owner, x, y, more?)` returns the three elements of a piece (`-icon`, `-caption`, `-body`) and `group(owner, x, y, width, height, more?)` the three of a group (`-group`, `-tag`, `-title`), as `pieceSkeletons` and `groupSkeletons` describe them, in the dark look; `more` changes the body or the rectangle. `arrow(id, fromId, toId, more?)` returns one right-angle arrow attached to those ids (`null` for a free end), and `shape(id, x, y, width, height, more?)` one rectangle that is not BOB's. `by(all, id)` finds an element. `made(skeleton)` turns one description into a **list** of elements the way Excalidraw would (a tag gives two, itself and its title): a text is 7 wide for each character of its longest line and 16 high for each line, placed by its middle when `textAlign` is `"center"`.

- [ ] **Step 1: Copy the trial's files and tests, with the names above.** Run: `npm run test:screen`. Expected: the copied tests fail only where a signature changed (`pieceSkeletons`, `groupSkeletons`).

- [ ] **Step 2: Write the failing tests** for what is new

```js
// piece.test.mjs
test("a caption wraps at 14 characters and shows three lines", () => {
  assert.equal(captionLines("Redirect service"), "Redirect\nservice");
  assert.equal(captionLines("Cache"), "Cache");
  assert.equal(captionLines("One two three four five six seven eight nine ten"), "One two three\nfour five six\nseven eight...");
  assert.equal(captionLines("Averyveryverylongwordwithoutanyspace"), "Averyveryveryl...");
});
test("a typed name is cleaned", () => {
  assert.equal(cleanName("  Link   cache \n", "Cache"), "Link cache");
  assert.equal(cleanName("   ", "Cache"), "Cache");
  assert.equal(cleanName("x".repeat(80), "Cache").length, 60);
});
test("a piece is an icon, a caption and a body on top, in one group", () => {
  const [icon, caption, body] = pieceSkeletons({ owner: "p1", catalogue: "redis", kind: "cache", generic: "cache", technology: "Redis", label: "Link cache", icon: "icon-si-redis", ink: "#e6e6e6", x: 100, y: 200 });
  assert.deepEqual([icon.id, caption.id, body.id], ["p1-icon", "p1-caption", "p1-body"]);
  assert.deepEqual([icon.groupIds, caption.groupIds, body.groupIds], [["p1-parts"], ["p1-parts"], ["p1-parts"]]);
  assert.deepEqual({ x: icon.x, y: icon.y, width: icon.width, height: icon.height, fileId: icon.fileId, status: icon.status }, { x: 124, y: 200, width: 48, height: 48, fileId: "icon-si-redis", status: "saved" });
  assert.deepEqual({ x: caption.x, y: caption.y, text: caption.text, fontSize: caption.fontSize, fontFamily: caption.fontFamily, textAlign: caption.textAlign, strokeColor: caption.strokeColor },
    { x: 148, y: 256, text: "Link cache", fontSize: 13, fontFamily: 2, textAlign: "center", strokeColor: "#e6e6e6" });
  assert.deepEqual({ width: body.width, height: body.height, strokeColor: body.strokeColor, backgroundColor: body.backgroundColor, fillStyle: body.fillStyle }, { width: 96, height: 104, strokeColor: "transparent", backgroundColor: "#ffffff01", fillStyle: "solid" });
  assert.deepEqual(body.customData.bob, { v: 1, role: "body", owner: "p1", catalogue: "redis", kind: "cache", generic: "cache", technology: "Redis", label: "Link cache", note: "" });
  assert.deepEqual(icon.customData.bob, { v: 1, role: "icon", owner: "p1" });
});
test("what a newer BOB wrote is not read as BOB's", () => {
  assert.equal(bobOf({ customData: { bob: { v: 2, role: "body", owner: "x" } } }), undefined);
  assert.equal(bobOf({ customData: { bob: "body" } }), undefined);
  assert.equal(bobOf({}), undefined);
  assert.ok(isIcon("icon-cache") && !isIcon("abc") && !isIcon(null));
});

// group.test.mjs
test("a group drawn around pieces leaves room for its tag", () => {
  assert.deepEqual(around([{ x: 100, y: 100, width: 96, height: 104 }, { x: 300, y: 150, width: 96, height: 104 }]), { x: 76, y: 56, width: 344, height: 222 });
});
test("a group is a rectangle and a tag with its title", () => {
  const [box, tag] = groupSkeletons({ owner: "g1", group: "vpc", label: "VPC", x: 0, y: 0, width: 320, height: 200, fill: "#deb85c14", line: "#8a7440", tagText: "#ffffff" });
  assert.deepEqual([box.id, tag.id, box.groupIds, tag.groupIds], ["g1-group", "g1-tag", ["g1-parts"], ["g1-parts"]]);
  assert.deepEqual(box.customData.bob, { v: 1, role: "group", owner: "g1", group: "vpc", label: "VPC", note: "" });
  assert.deepEqual({ x: tag.x, y: tag.y, height: tag.height, backgroundColor: tag.backgroundColor, text: tag.label.text, colour: tag.label.strokeColor }, { x: 10, y: 10, height: 22, backgroundColor: "#8a7440", text: "VPC", colour: "#ffffff" });
});

// nesting.test.mjs, added to the trial's
test("a group carries loose shapes, text and half-attached arrows that lie in it", () => {
  const all = [...group("g", 0, 0, 400, 300), ...piece("p", 50, 80),
    shape("box", 200, 100, 80, 40), shape("words", 210, 110, 40, 20, { type: "text", containerId: "box" }),
    arrow("half", "p-body", null, { x: 150, y: 130, points: [[0, 0], [40, 0]] }), shape("far", 900, 900, 50, 50)];
  assert.deepEqual([...contentsOf("g-group", all)].sort(), ["box", "half", "p-body", "p-caption", "p-icon", "words"]);
});
test("an arrow that leaves the group stays behind, however it leaves", () => {
  const all = [...group("g", 0, 0, 400, 300), ...piece("in", 50, 80), ...piece("out", 600, 80),
    arrow("across", "in-body", "out-body"), arrow("loose", "in-body", null, { x: 150, y: 130, points: [[0, 0], [400, 0]] })];
  assert.deepEqual([...contentsOf("g-group", all)].sort(), ["in-body", "in-caption", "in-icon"]);
});
test("shapes grouped by hand go together, by the middle of their box", () => {
  const a = shape("a", 350, 100, 40, 40, { groupIds: ["hand"] });
  const all = [...group("g", 0, 0, 400, 300), a, shape("b", 420, 100, 40, 40, { groupIds: ["hand"] })];
  assert.deepEqual([...contentsOf("g-group", all)].sort(), []);           // the middle of both is at x 405
  a.x = 300;                                                              // now 300 to 460: the middle is at 380
  assert.deepEqual([...contentsOf("g-group", all)].sort(), ["a", "b"]);
});
test("a group inside a group is carried with all it holds", () => {
  const all = [...group("out", 0, 0, 800, 600), ...group("in", 100, 100, 300, 250), ...piece("p", 150, 170)];
  assert.deepEqual([...contentsOf("out-group", all)].sort(), ["in-group", "in-tag", "in-title", "p-body", "p-caption", "p-icon"]);
  assert.equal(depthOf(all.find((e) => e.id === "in-group"), all), 1);
});

// lanes.test.mjs
test("a second arrow between the same two pieces takes the next lane", () => {
  const at = (share) => ({ fixedPoint: [1.05, share] });
  const first = arrow("a1", "p-body", "q-body", { startBinding: { elementId: "p-body", ...at(0.5) } });
  const back = arrow("a2", "q-body", "p-body", { endBinding: { elementId: "p-body", ...at(0.3) } });
  const other = arrow("a3", "p-body", "r-body", { startBinding: { elementId: "p-body", ...at(0.7) } });
  assert.equal(lane("new", "p-body", "q-body", []), 0.5);
  assert.equal(lane("new", "p-body", "q-body", [first]), 0.3);
  assert.equal(lane("new", "p-body", "q-body", [first, back, other]), 0.7);
  assert.equal(lane("a1", "p-body", "q-body", [first]), 0.5);              // an arrow does not give way to itself
  assert.equal(lane("new", "p-body", "q-body", [{ ...first, isDeleted: true }]), 0.5);
});
```

- [ ] **Step 3: Run them to see them fail.** Expected: the new names are missing.

- [ ] **Step 4: Implement.** `nesting.ts` keeps the trial's `groupOf`, `pressed`, `partsOf` and `alone` word for word; `contentsOf` follows the rules above. `lane` reads, of every other live arrow between the same two bodies, the share along the side at the body `a`: the second number of its `fixedPoint` there when the first lies outside 0 to 1, else the first. A lane counts as taken within 0.05.

- [ ] **Step 5: Run every check.** Expected: all pass. The trial's 30 or so tests are now the app's.

---

### Task 5: The two looks

**Files:**
- Create: `src/pieces/look.ts`, `tests/screen/look2.test.mjs` (`look.test.mjs` exists and tests the app's CSS)
- Modify: `tests/screen/help/elements.mjs` (`contrast`)

**Interfaces, produces:**

```ts
export type Look = "dark" | "light";
export type Colours = { canvas: string; ink: string; outer: { fill: string; line: string }; inner: { fill: string; line: string }; tagText: string };
export const LOOKS: Readonly<Record<Look, Colours>> = {
  dark:  { canvas: "#121212", ink: "#e6e6e6", outer: { fill: "#deb85c14", line: "#8a7440" }, inner: { fill: "#7e8eff17", line: "#5b67b8" }, tagText: "#ffffff" },
  light: { canvas: "#ffffff", ink: "#1e1e1e", outer: { fill: "#be922817", line: "#8a6d2c" }, inner: { fill: "#5060d212", line: "#5f6bc4" }, tagText: "#ffffff" },
};
/** The look a board's background means: dark when the background is darker than both inks can be read on equally well, a relative luminance under 0.18. Anything that is no hex colour means light, which is Excalidraw's own. */
export function lookOf(background: unknown): Look;
/** A group's colours at a depth: outer at 0, 2 and 4, inner at 1 and 3. */
export function groupColours(look: Look, depth: number): { fill: string; line: string };
/** A stroke colour as `look` wants it: the look's ink when it is the other look's ink, else itself. */
export function inkFor(look: Look, colour: string): string;
/** Whether a colour is one of the eight that BOB gives a group in either look. A group's colour that is none of them was picked by hand. */
export function isGroupColour(colour: string): boolean;
```

- The values are the mockup's (`docs/superpowers/mockups/2026-12-22-front-end.html:28-37`), with its `rgba` fills written as hex with alpha. The dark ink is the pen that every board of 1a already has. The light ink is Excalidraw's own default.
- Colours are compared without regard to capitals.

- [ ] **Step 1: Write the failing tests**

```js
test("a background says which look a board has", () => {
  assert.deepEqual(["#121212", "#1e1e2e", "#12121280", "#000", "#555555"].map(lookOf), ["dark", "dark", "dark", "dark", "dark"]);
  assert.deepEqual(["#ffffff", "#FFF", "#f4f3ef", "#808080", "transparent", "red", "", undefined, null, 5].map(lookOf), Array(10).fill("light"));
});
test("groups take turns in two colours", () => {
  assert.deepEqual([0, 1, 2, 3].map((depth) => groupColours("dark", depth).line), ["#8a7440", "#5b67b8", "#8a7440", "#5b67b8"]);
  assert.deepEqual(groupColours("light", 1), { fill: "#5060d212", line: "#5f6bc4" });
});
test("only the other look's ink changes", () => {
  assert.equal(inkFor("light", "#e6e6e6"), "#1e1e1e");
  assert.equal(inkFor("light", "#E6E6E6"), "#1e1e1e");
  assert.equal(inkFor("dark", "#1e1e1e"), "#e6e6e6");
  assert.equal(inkFor("dark", "#e6e6e6"), "#e6e6e6");
  assert.equal(inkFor("light", "#ff0000"), "#ff0000");
  assert.ok(isGroupColour("#DEB85C14") && isGroupColour("#5f6bc4") && !isGroupColour("#ff0000") && !isGroupColour("transparent"));
});
test("every text can be read", () => {
  // White on a tag, and the ink on its canvas: at least 4.5 to 1.
  for (const look of ["dark", "light"]) {
    assert.ok(contrast(LOOKS[look].ink, LOOKS[look].canvas) >= 4.5);
    for (const group of [LOOKS[look].outer, LOOKS[look].inner]) assert.ok(contrast(LOOKS[look].tagText, group.line) >= 4.5, `${look} ${group.line}`);
  }
});
```

`contrast(a, b)` goes into `tests/screen/help/elements.mjs`, from the definition of relative luminance. Task 12 uses it too.

- [ ] **Step 2: Run them to see them fail.** Expected: `look.ts` is missing.
- [ ] **Step 3: Implement.** `lookOf` reads `#rgb`, `#rrggbb` and `#rrggbbaa`, and leaves the alpha out.
- [ ] **Step 4: Run every check.** Expected: all pass, with four more screen tests.

---

### Task 6: Tidy: the body decides

**Files:**
- Create: `src/pieces/tidy.ts`, `src/pieces/check.ts`, `tests/screen/tidy.test.mjs`
- Modify: `tests/screen/help/elements.mjs` (`board`, `whole`, `AROUND`, `fixed`)

**Interfaces:**
- Consumes: everything of Tasks 4 and 5.
- Produces:

```ts
export type Fix =
  | { id: string; set: Record<string, unknown> }   // plain fields of an element that is there
  | { id: string; text: string }                   // a text whose words change: its size must be measured again
  | { make: Skeleton };                            // an element that is missing
/** What is wrong with a board. `order` is every id in the order the elements must have, or null when the order is right. */
export type Tidied = { fixes: Fix[]; order: string[] | null };
/** `turned`: the look has changed just now, so the drawing's own ink turns too. */
export type Around = { look: Look; tool: string; iconOf: (body: Body) => string; turned?: boolean };
export function tidy(all: readonly El[], around: Around): Tidied;
/** The elements with the fixes made, for the tests and the bench. `make` turns a description into elements. The canvas has its own, with Excalidraw's helpers. */
export function applied(all: readonly El[], tidied: Tidied, make: (s: Skeleton) => El[]): El[];

// check.ts
/** What is not whole on a board, in words with ids. Empty when all is well. */
export function wrongs(all: readonly El[], around: Around): string[];
```

**The rules.** Each reads what the ones before it have put right, so rule 8's colours come before a group's tag takes its line's colour. `tidy` reads only what is in the list now. It never reads what was there before, so it gives the same answer after an undo, a redo, a paste and a reload. It is done in one pass: `tidy` of a tidied board is empty.

1. **Only BOB's, and only `v: 1`.** An element whose `customData.bob` has another `v` is in no fix.
2. **One owner, one piece.** Parts belong together when they have the same owner and the same first group id. When two live bodies have one owner, the first in the list keeps it. Each other one takes its own element id as its owner, or that id with `-2`, `-3` and so on when a live body has that owner already, and the icon and caption of its group follow. (That happens: Cmd+D a piece, then Alt-drag the copy. The one that moves carries the element id that both have as their owner.) The same for two rectangles of groups. This is how a copy becomes a piece of its own, whichever way it was made.
3. **The body decides.**
   - An erased body: its icon and caption are erased.
   - A live body is 96 by 104, not turned, hollow (`strokeColor: "transparent"`, `backgroundColor: HOLLOW`, `fillStyle: "solid"`), not locked, and in a group (`[owner + "-parts"]` when it has none).
   - Its icon is there once and live, at `under(body).icon`, not turned, `scale: [1, 1]`, `crop: null`, `status: "saved"`, with `fileId: around.iconOf(body)`, not locked, in the body's groups. A second icon is erased. A missing one is made.
   - Its caption is there once and live, says `captionLines(label)`, has its middle at `under(body).middle` and its top at `under(body).top`, is not turned, 13 px, in the body's groups. A missing one is made in the look's ink.
4. **A group's rectangle decides** for its tag and title in the same way: the tag at 10 and 10 from the corner, 22 high and as wide as the title and 20; the title says the label, lies in the middle of the tag, and is stamped `{ v: 1, role: "title", owner }`. The rectangle is not turned, and its line is dashed for the type `boundary` and solid for every other. Rectangle, tag and title are locked exactly while `around.tool` is `"eraser"`.
5. **Arrows.**
   - **An end attached to an erased element is let go** (`null`). Otherwise Excalidraw no longer routes the arrow, and it goes slanted when its other piece is moved. What the erased element lists in its `boundElements` stays, for the next rule but one. BOB's own erasing lets go in its own undo step (`loosened`, Task 7); this is for the eraser.
   - An end attached to an icon or a caption is moved to the body, and one attached to a tag or a title to the rectangle (`toBodies`, `landOn`). An end of a straight arrow that lies inside its body is moved to the edge.
   - **An end that an undo left hanging is attached again.** An undo of the eraser brings the piece back but not the end, and the piece still lists the arrow. So: when a live body or group rectangle lists a live arrow that has a free end within 10 px of its edge, that end is attached where it lies (a right-angle arrow: `fixedPoint` from the end's place; any other: `focus: 0` and its distance as `gap`). An end that was pulled off by hand is no longer listed, so it stays off.
   - After that, both sides know: an element lists every live arrow that is attached to it, and no arrow that is not.
6. **A part that is made again** is made as it would be after a tidying: at its place, in this look's colours, and locked for a group while the eraser is chosen. Its id is the usual one (`p-caption`), with a number after it (`p-caption-2`) when an element, erased ones included, has that id.
7. **Words typed into a body or a group's rectangle are set free:** the text loses its `containerId`, and the body forgets it.
8. **Colours, and in this order.** First, a stroke in the other look's ink takes this look's ink (`inkFor`): always on a caption, and on an arrow that is attached to one of BOB's parts, with its label; on everything else **only when `around.turned`**. The light ink is Excalidraw's own black, and black that the learner picks for a drawing on a dark board must stay black. Then a group's line and fill that are BOB's (`isGroupColour`) are those of its depth in this look, and its tag follows the line as it is by then. Every other colour was picked by hand and stays.
9. **Order.** Groups lie under everything, the outer under the inner, each as rectangle, tag, title. Then everything else in the order it has. The parts of a piece lie together where its body is: icon, caption, body.

- [ ] **Step 1: Write the failing tests**

`board(...things)` in the helpers flattens what it is given and lists every arrow in the elements at its ends. `whole(all, around)` throws what `wrongs(all, around)` finds. That is in `src/pieces/check.ts`, because the bench asks the same (Task 8). It finds nothing when: every live body has exactly one live icon and one live caption of its owner and group, at their places; no icon or caption lives without its body; every live group rectangle has one live tag and one live title, and none lives without it; and `tidy(all, around)` is empty.

```js
// in help/elements.mjs, for the later tests too
export const AROUND = { look: "dark", tool: "selection", iconOf: (body) => `icon-${body.catalogue}` };
export const fixed = (all, around = AROUND) => applied(all, tidy(all, around), made);
```

```js
test("a whole board needs nothing", () => {
  const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80), piece("q", 250, 80), arrow("a", "p-body", "q-body"));
  assert.deepEqual(tidy(all, AROUND), { fixes: [], order: null });
});
test("icon and caption go when the body goes, and come back with it", () => {
  const all = board(piece("p", 50, 80));
  by(all, "p-body").isDeleted = true;
  const gone = fixed(all);
  assert.deepEqual(gone.map((e) => e.isDeleted), [true, true, true]);
  by(gone, "p-body").isDeleted = false;                          // what an undo gives back: the body alone
  assert.deepEqual(fixed(gone).map((e) => e.isDeleted), [false, false, false]);
});
test("a part that left its place goes back under its body", () => {
  const all = board(piece("p", 50, 80));
  Object.assign(by(all, "p-icon"), { x: 500, angle: 1, scale: [-1, 1] });
  by(all, "p-caption").y = 0;
  const back = fixed(all);
  assert.deepEqual([by(back, "p-icon").x, by(back, "p-icon").y, by(back, "p-icon").angle, by(back, "p-icon").scale], [74, 80, 0, [1, 1]]);
  assert.equal(by(back, "p-caption").y, 136);
  assert.equal(by(back, "p-caption").x + by(back, "p-caption").width / 2, 98);
});
test("a body keeps its size and stays hollow, where it is", () => {
  const all = board(piece("p", 50, 80));
  Object.assign(by(all, "p-body"), { width: 300, height: 20, angle: 2, backgroundColor: "#ff0000", locked: true });
  const body = by(fixed(all), "p-body");
  assert.deepEqual([body.x, body.y, body.width, body.height, body.angle, body.backgroundColor, body.locked], [50, 80, 96, 104, 0, "#ffffff01", false]);
});
test("a part that is missing is made again, and a second one goes", () => {
  const all = board(piece("p", 50, 80));
  const extra = { ...by(all, "p-icon"), id: "second" };
  const mended = fixed([...all.filter((e) => e.id !== "p-caption"), extra]);
  assert.equal(by(mended, "p-caption").text, "Cache");
  assert.equal(by(mended, "second").isDeleted, true);
  whole(mended, AROUND);
});
test("a piece shows the icon and the name its body holds", () => {
  const all = board(piece("p", 50, 80));
  Object.assign(by(all, "p-body").customData.bob, { catalogue: "redis", label: "Link cache for sessions" });
  const now = fixed(all);
  assert.equal(by(now, "p-icon").fileId, "icon-redis");
  assert.equal(by(now, "p-caption").text, "Link cache for\nsessions");
});
test("a copy is a piece of its own, and the first in the list keeps the name", () => {
  const copy = piece("p", 300, 80).map((e) => ({ ...e, id: `c-${e.id}`, groupIds: ["copied"] }));   // as Excalidraw copies: new ids, a new group, the same data
  assert.deepEqual(fixed(board(piece("p", 50, 80), copy)).map((e) => e.customData.bob.owner), ["p", "p", "p", "c-p-body", "c-p-body", "c-p-body"]);
  assert.deepEqual(fixed(board(copy, piece("p", 50, 80))).map((e) => e.customData.bob.owner), ["p", "p", "p", "p-body", "p-body", "p-body"]);   // Alt-drag: the copy stays in place
  const c = piece("c", 300, 80).map((e) => ({ ...e, customData: { bob: { ...e.customData.bob, owner: "c-body" } } }));                        // a copy already: its owner is its body's id
  const stays = c.map((e) => ({ ...e, id: `n-${e.id}`, groupIds: ["stays"] }));                                                             // Alt-drag: new ids stay in place, old ones move
  assert.deepEqual(fixed(board(stays, c)).map((e) => e.customData.bob.owner), ["c-body", "c-body", "c-body", "c-body-2", "c-body-2", "c-body-2"]);
  const boxes = group("g", 0, 0, 300, 200).map((e) => ({ ...e, id: `c-${e.id}`, groupIds: ["copied"] }));
  assert.equal(by(fixed(board(group("g", 0, 0, 300, 200), boxes)), "c-g-tag").customData.bob.owner, "c-g-group");
});
test("parts that lost their group are grouped again", () => {
  const all = board(piece("p", 50, 80)).map((e) => ({ ...e, groupIds: [] }));
  assert.deepEqual(fixed(all).map((e) => e.groupIds), [["p-parts"], ["p-parts"], ["p-parts"]]);
});
test("a group's tag and title follow its rectangle", () => {
  const all = board(group("g", 0, 0, 400, 300, { customData: { bob: { v: 1, role: "group", owner: "g", group: "boundary", label: "Payments team", note: "" } } }));
  Object.assign(by(all, "g-group"), { x: 100, y: 50 });
  const moved = fixed(all);
  assert.deepEqual([by(moved, "g-tag").x, by(moved, "g-tag").y, by(moved, "g-tag").height, by(moved, "g-title").text, by(moved, "g-group").strokeStyle], [110, 60, 22, "Payments team", "dashed"]);
  assert.equal(by(moved, "g-tag").width, by(moved, "g-title").width + 20);
  by(moved, "g-group").isDeleted = true;
  assert.deepEqual(fixed(moved).map((e) => e.isDeleted), [true, true, true]);
});
test("groups are locked exactly while the eraser is chosen", () => {
  const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80));
  const erasing = fixed(all, { ...AROUND, tool: "eraser" });
  assert.deepEqual(erasing.map((e) => e.locked === true), [true, true, true, false, false, false]);
  assert.ok(fixed(erasing).every((e) => !e.locked));
});
test("an arrow that caught an icon is moved to the body, and both sides know", () => {
  const all = board(piece("p", 50, 80), piece("q", 250, 80), arrow("a", "p-body", "q-icon"));
  by(all, "p-body").boundElements = [];                           // the body forgot the arrow
  const now = fixed(all);
  assert.equal(by(now, "a").endBinding.elementId, "q-body");
  assert.deepEqual(by(now, "p-body").boundElements, [{ id: "a", type: "arrow" }]);
  assert.deepEqual(by(now, "q-body").boundElements, [{ id: "a", type: "arrow" }]);
  assert.ok(!by(now, "q-icon").boundElements?.length);
});
test("an arrow lets go of a piece that the eraser took, and is attached again when it comes back", () => {
  const all = board(piece("p", 50, 80), piece("q", 250, 80), arrow("a", "p-body", "q-body", { x: 151, y: 132, points: [[0, 0], [94, 0]] }));
  const erase = (list, isDeleted) => list.map((e) => (e.id.startsWith("q-") ? { ...e, isDeleted } : e));
  const gone = fixed(erase(all, true));
  assert.deepEqual([by(gone, "a").endBinding, by(gone, "a").startBinding.elementId], [null, "p-body"]);
  assert.deepEqual(by(gone, "q-body").boundElements, [{ id: "a", type: "arrow" }]);
  assert.equal(by(fixed(erase(gone, false)), "a").endBinding.elementId, "q-body");
});
test("an end that an undo left hanging at its piece is attached again", () => {
  const all = board(piece("p", 50, 80), piece("q", 250, 80), arrow("a", "p-body", null, { x: 151, y: 132, points: [[0, 0], [94, 0]] }));
  const listed = () => (by(all, "q-body").boundElements = [{ id: "a", type: "arrow" }]);
  assert.equal(by(fixed(all), "a").endBinding, null);                 // q does not list it: it was pulled off by hand, or never attached
  listed();
  const back = by(fixed(all), "a");
  assert.equal(back.endBinding.elementId, "q-body");
  assert.deepEqual(back.endBinding.fixedPoint.map((n) => +n.toFixed(3)), [-0.052, 0.5]);
  by(all, "a").points = [[0, 0], [40, 0]];                            // too far away
  assert.equal(by(fixed(all), "a").endBinding, null);
  assert.deepEqual(by(fixed(all), "q-body").boundElements, []);
});
test("words typed into a body are set free", () => {
  const all = board(piece("p", 50, 80), shape("typed", 60, 100, 40, 20, { type: "text", text: "hello", containerId: "p-body" }));
  by(all, "p-body").boundElements = [{ id: "typed", type: "text" }];
  const now = fixed(all);
  assert.equal(by(now, "typed").containerId, null);
  assert.deepEqual(by(now, "p-body").boundElements, []);
});
test("colours follow the board, and a colour picked by hand stays", () => {
  const all = board(group("out", 0, 0, 800, 600), group("in", 100, 100, 300, 250), piece("p", 150, 170),
    shape("pen", 500, 400, 50, 50, { strokeColor: "#e6e6e6" }), shape("mine", 600, 400, 50, 50, { strokeColor: "#ff0000" }),
    group("own", 500, 100, 200, 150, { backgroundColor: "#00ff0020" }));
  const light = fixed(all, { ...AROUND, look: "light" });
  assert.deepEqual([by(light, "p-caption").strokeColor, by(light, "pen").strokeColor, by(light, "mine").strokeColor], ["#1e1e1e", "#e6e6e6", "#ff0000"]);
  const turned = fixed(all, { ...AROUND, look: "light", turned: true });                                                       // the learner has just changed the look
  assert.deepEqual([by(turned, "pen").strokeColor, by(turned, "mine").strokeColor], ["#1e1e1e", "#ff0000"]);
  const black = board(piece("p", 50, 80), shape("s", 300, 80, 50, 50, { strokeColor: "#1e1e1e" }), arrow("a", "p-body", null, { strokeColor: "#1e1e1e" }));
  assert.deepEqual([by(fixed(black), "s").strokeColor, by(fixed(black), "a").strokeColor], ["#1e1e1e", "#e6e6e6"]);          // black by hand stays, an arrow of the design is seen
  assert.deepEqual([by(light, "out-group").backgroundColor, by(light, "out-group").strokeColor, by(light, "out-tag").backgroundColor], ["#be922817", "#8a6d2c", "#8a6d2c"]);
  assert.deepEqual([by(light, "in-group").backgroundColor, by(light, "in-group").strokeColor], ["#5060d212", "#5f6bc4"]);     // one deeper: the other colour
  assert.equal(by(light, "own-group").backgroundColor, "#00ff0020");
  whole(light, { ...AROUND, look: "light" });
});
test("groups lie under everything, the outer under the inner", () => {
  const all = board(piece("p", 150, 170), group("in", 100, 100, 300, 250), shape("s", 500, 400, 50, 50), group("out", 0, 0, 800, 600));
  assert.deepEqual(tidy(all, AROUND).order, ["out-group", "out-tag", "out-title", "in-group", "in-tag", "in-title", "p-icon", "p-caption", "p-body", "s"]);
  const apart = board(piece("p", 50, 80));
  assert.deepEqual(tidy([apart[2], shape("s", 500, 400, 50, 50), apart[0], apart[1]], AROUND).order, ["p-icon", "p-caption", "p-body", "s"]);
});
test("what a newer BOB wrote is left alone", () => {
  const all = board(piece("p", 50, 80));
  for (const e of all) e.customData.bob.v = 2;
  by(all, "p-icon").x += 500;
  by(all, "p-body").isDeleted = true;
  assert.deepEqual(tidy(all, AROUND), { fixes: [], order: null });
});
test("undo and redo of anything leave every piece whole", () => {
  // An undo gives back only the fields that one action changed, on only the elements it touched. So: break one thing on
  // one element, and then two things on two elements, in every way. One tidying must mend each of them.
  const breaks = [(e) => (e.isDeleted = !e.isDeleted), (e) => (e.x += 40), (e) => (e.y -= 30), (e) => (e.angle = 1), (e) => (e.groupIds = []),
    (e) => Object.assign(e, { width: e.width * 2, height: e.height * 2 }), (e) => (e.locked = true), (e) => (e.strokeColor = "#1e1e1e")];
  const fresh = () => board(group("out", 0, 0, 800, 600), group("in", 100, 100, 300, 250), piece("p", 150, 170), piece("q", 500, 170), arrow("a", "p-body", "q-body"));
  const ids = fresh().map((e) => e.id);
  let tried = 0;
  for (const first of ids) for (const a of breaks) for (const second of ids) for (const b of breaks) {
    const all = fresh();
    a(by(all, first));
    if (second !== first) b(by(all, second));
    whole(fixed(all), AROUND);
    tried += 1;
  }
  assert.equal(tried, ids.length * ids.length * breaks.length * breaks.length);
});
```

- [ ] **Step 2: Run them to see them fail.** Expected: `tidy.ts` is missing.

- [ ] **Step 3: Implement `tidy` and `applied`,** the rules in the order given. A fix names an element once: gather what changes for each id and write one `set`. `tidy` never returns a `set` whose fields the element already has, or the canvas would bump the element's version and save for nothing. Sort the parts by owner once, into a `Map`, and look them up there: the throwaway version searched the whole list for each piece, and needed 12 ms for a board of 200 pieces and 69 ms for one of 500.

- [ ] **Step 4: Run every check.** Expected: all pass, with eighteen more screen tests. The last test tries 10,816 broken boards in about two seconds. A throwaway version of these rules passed all of them while this plan was written.

---

### Task 7: Decisions: what is selected, erasing, the menu, the keys, the grips

**Files:**
- Create: `src/pieces/{select,remove,menu,keys,grips}.ts`, `tests/screen/{select,remove,menu,keys,grips}.test.mjs`
- Read first: `docs/superpowers/notes/step-1b/excalidraw-actions.md` (the names of Excalidraw's actions and keys)

**Interfaces:**
- Consumes: `El`, `Body`, `Group`, `roleOf`, `partsOf`, `contentsOf`, `pressed` (Task 4).
- Produces:

```ts
// select.ts
/** What must be selected when these ids are: every part of each piece and group that one of them belongs to. Null when the selection is whole already. */
export function whole(selected: ReadonlySet<string>, all: readonly El[]): Set<string> | null;
/** What a selection is, for the bar and the layer. `bob` says whether one of BOB's parts is in it: then Excalidraw's style panel hides. */
export type Selected =
  | { what: "nothing"; bob: false }
  | { what: "piece"; bob: true; owner: string; body: Body; box: Box }
  | { what: "group"; bob: true; owner: string; group: Group; box: Box; holds: number }   // one group, alone or with what it holds
  | { what: "many"; bob: true; pieces: number }                                          // more of BOB's, or BOB's among other things
  | { what: "arrows"; bob: false; later: boolean | "mixed" }                             // arrows and their labels only
  | { what: "other"; bob: false };                                                       // drawn by hand
export function selectedOf(selected: ReadonlySet<string>, all: readonly El[]): Selected;

// remove.ts
export type Removal = {
  /** The question to ask first: the group that was pressed, and how many things it holds. Null when there is nothing to ask. */
  ask: { owner: string; label: string; holds: number } | null;
  /** The ids to erase for "everything": what is selected, whole, with the text inside each shape and arrow. */
  all: string[];
  /** The ids to erase for "only the group": its rectangle, tag and title. */
  groupOnly: string[];
};
export function removal(selected: ReadonlySet<string>, all: readonly El[]): Removal;
/** The arrow ends that must be let go in the same step in which these ids are erased. */
export function loosened(erased: ReadonlySet<string>, all: readonly El[]): { id: string; set: { startBinding?: null; endBinding?: null } }[];

// menu.ts
/** Excalidraw's actions that a selection with one of BOB's parts must not offer. */
export const NOT_FOR_BOB: readonly string[];
/** The right-click menu for a selection with one of BOB's parts. `items` are Excalidraw's: an action with a `name`, the text "separator", or nothing. BOB's own erase and cut take the places of Excalidraw's, which would not ask. */
export function menuFor<T extends { name: string }>(items: readonly (T | string | null | undefined | false)[], own: { erase: T; cut: T }): (T | string)[];

// keys.ts
export type Key = { key: string; code: string; meta: boolean; shift: boolean; alt: boolean };   // meta: Cmd or Ctrl
/** What BOB does with a key in place of Excalidraw. Null lets Excalidraw have it. */
export function keyFor(key: Key, on: { bob: boolean; one: "piece" | "group" | null; typing: boolean }): "stop" | "rename" | "wrap" | "erase" | "cut" | null;

// grips.ts
export type Grip = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
/** A group's rectangle after a grip was dragged by dx and dy. The opposite side stays, and it gets no smaller than 120 by 80. */
export function resized(box: Omit<Box, "id">, grip: Grip, dx: number, dy: number): Omit<Box, "id">;
```

- **When BOB asks.** Only when the selection is one group and nothing outside it: there is one selected group that no other selected group holds, everything selected is that group or held by it, and it holds something. That is what a press on a group selects. `holds` counts pieces, groups, arrows and loose shapes, not their parts.
- **Erasing also lets go of arrows, in the same step.** Tried in a browser: when a right-angle arrow keeps its hold on an erased piece, and the piece at its other end is then moved, two undos leave it detached for good. When the end is let go together with the erasing, as Excalidraw's own delete does, every order of undo and redo brings it back attached.
- **`NOT_FOR_BOB`,** by their names in Excalidraw 0.18.1: `flipHorizontal`, `flipVertical`, `group`, `ungroup`, `toggleElementLock`, `unlockAllElements`, `copyStyles`, `pasteStyles`, `addToLibrary`, `hyperlink`, `copyElementLink`, `wrapSelectionInFrame`, `cropEditor`, `wrapTextInContainer`, `bindText`, `unbindText`.
- **Keys.** While typing in a text field: always `null`. With one of BOB's parts selected: Cmd+G is `"wrap"`; Enter is `"rename"` for one piece or one group, and `"stop"` otherwise; Delete and Backspace are `"erase"`; Cmd+X is `"cut"`; and these are `"stop"`: Cmd+Shift+G, Shift+H, Shift+V, Alt+H, Alt+V, Cmd+Shift+L, Cmd+Alt+C, Cmd+Alt+V, Cmd+K, S, G and I (they open Excalidraw's colour pickers), Shift+S, Shift+G and Shift+F (fonts), Cmd+Shift with `,` `<` `.` or `>` (the size of text), and Cmd with an arrow key, with Shift or without. With any selection: `?`, F, K, Cmd+F, Cmd+Shift+S, Cmd+Shift+E and Alt+/ (a panel in which sizes can be typed) are `"stop"`. A letter counts in either case. With Alt held, a Mac puts another sign in `key`, so the letter is then read from `code`.

- [ ] **Step 1: Write the failing tests**

```js
// select.test.mjs
test("a lone part selects its whole piece", () => {
  const all = board(piece("p", 50, 80), group("g", 0, 0, 400, 300), shape("s", 300, 200, 50, 50));
  assert.deepEqual([...whole(new Set(["p-body"]), all)].sort(), ["p-body", "p-caption", "p-icon"]);
  assert.deepEqual([...whole(new Set(["g-tag", "s"]), all)].sort(), ["g-group", "g-tag", "g-title", "s"]);
  assert.equal(whole(new Set(["p-body", "p-caption", "p-icon", "s"]), all), null);
  assert.equal(whole(new Set(), all), null);
});
test("the bar knows what is selected", () => {
  const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80), piece("q", 250, 80), arrow("a", "p-body", "q-body", { strokeStyle: "dashed" }), arrow("b", "p-body", "q-body"), shape("s", 600, 0, 50, 50));
  const of = (...ids) => selectedOf(new Set(ids), all);
  assert.deepEqual(of(), { what: "nothing", bob: false });
  assert.deepEqual([of("p-icon", "p-caption", "p-body").what, of("p-body").owner], ["piece", "p"]);
  assert.deepEqual({ ...of(...pressed(all[0], all)), group: undefined, box: undefined }, { what: "group", bob: true, owner: "g", holds: 4, group: undefined, box: undefined });
  assert.deepEqual(of("p-icon", "p-caption", "p-body", "q-icon", "q-caption", "q-body"), { what: "many", bob: true, pieces: 2 });
  assert.deepEqual(of("p-icon", "p-caption", "p-body", "s"), { what: "many", bob: true, pieces: 1 });
  assert.deepEqual([of("a").later, of("b").later, of("a", "b").later], [true, false, "mixed"]);
  assert.deepEqual(of("s"), { what: "other", bob: false });
});

// remove.test.mjs
test("a press on a group that holds something asks", () => {
  const all = board(group("g", 0, 0, 400, 300, { customData: { bob: { v: 1, role: "group", owner: "g", group: "plain", label: "Services", note: "" } } }), piece("p", 50, 80), shape("s", 300, 200, 50, 50));
  const taken = removal(pressed(all[0], all), all);
  assert.deepEqual(taken.ask, { owner: "g", label: "Services", holds: 2 });
  assert.deepEqual([...taken.groupOnly].sort(), ["g-group", "g-tag", "g-title"]);
  assert.deepEqual([...taken.all].sort(), ["g-group", "g-tag", "g-title", "p-body", "p-caption", "p-icon", "s"]);
});
test("an empty group, and a selection made another way, do not ask", () => {
  const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80), piece("out", 900, 80), group("empty", 0, 500, 300, 200));
  assert.equal(removal(pressed(by(all, "empty-group"), all), all).ask, null);
  assert.equal(removal(new Set(all.map((e) => e.id)), all).ask, null);                   // select all
  assert.equal(removal(new Set(["p-body"]), all).ask, null);
  assert.deepEqual([...removal(new Set(["p-body"]), all).all].sort(), ["p-body", "p-caption", "p-icon"]);
});
test("a group inside the pressed one goes or stays with it, and the question names the outer one", () => {
  const all = board(group("out", 0, 0, 800, 600), group("in", 100, 100, 300, 250), piece("p", 150, 170));
  const taken = removal(pressed(all[0], all), all);
  assert.deepEqual([taken.ask.owner, taken.ask.holds], ["out", 2]);
  assert.deepEqual([...taken.groupOnly].sort(), ["out-group", "out-tag", "out-title"]);
});
test("a label goes with its arrow, and other arrows are not touched", () => {
  const all = board(piece("p", 50, 80), piece("q", 250, 80), arrow("a", "p-body", "q-body"), shape("label", 150, 120, 30, 16, { type: "text", containerId: "a" }), arrow("b", "p-body", "q-body"));
  assert.deepEqual([...removal(new Set(["a"]), all).all].sort(), ["a", "label"]);
  assert.deepEqual([...removal(new Set(["p-body"]), all).all].sort(), ["p-body", "p-caption", "p-icon"]);
});
test("erasing a piece lets go of its arrows at that end only", () => {
  const all = board(piece("p", 50, 80), piece("q", 250, 80), arrow("a", "p-body", "q-body"), arrow("b", "q-body", "p-body"), arrow("c", "p-body", null));
  const gone = new Set(["q-body", "q-icon", "q-caption", "b"]);
  assert.deepEqual(loosened(gone, all), [{ id: "a", set: { endBinding: null } }]);              // b is erased itself, c is not attached to q
});

// menu.test.mjs
test("the menu of a piece offers nothing that would break it, and BOB's own cut and erase", () => {
  const action = (name) => ({ name });
  const own = { erase: { name: "bob-erase" }, cut: { name: "bob-cut" } };
  const items = [action("cut"), action("copy"), "separator", action("flipHorizontal"), action("flipVertical"), "separator", action("group"), action("ungroup"), null, false, "separator",
    action("toggleElementLock"), "separator", action("duplicateSelection"), action("deleteSelectedElements")];
  assert.deepEqual(menuFor(items, own).map((i) => i.name ?? i), ["bob-cut", "copy", "separator", "duplicateSelection", "bob-erase"]);
  assert.deepEqual(menuFor(["separator", action("group"), "separator"], own), []);
});

// keys.test.mjs
test("keys that would break a piece do something else or nothing", () => {
  const k = (key, more = {}) => ({ key, code: /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key, meta: false, shift: false, alt: false, ...more });
  const piece = { bob: true, one: "piece", typing: false }, many = { bob: true, one: null, typing: false }, hand = { bob: false, one: null, typing: false };
  assert.equal(keyFor(k("g", { meta: true }), many), "wrap");
  assert.equal(keyFor(k("G", { meta: true, shift: true }), many), "stop");
  assert.deepEqual([keyFor(k("Enter"), piece), keyFor(k("Enter"), many), keyFor(k("Enter"), hand)], ["rename", "stop", null]);
  assert.deepEqual([keyFor(k("Delete"), piece), keyFor(k("Backspace"), many), keyFor(k("Delete"), hand)], ["erase", "erase", null]);
  assert.deepEqual([keyFor(k("x", { meta: true }), piece), keyFor(k("x", { meta: true }), hand)], ["cut", null]);
  for (const key of [k("H", { shift: true }), k("V", { shift: true }), k("l", { meta: true, shift: true }), k("k", { meta: true }), k("ArrowRight", { meta: true }), k("ArrowUp", { meta: true, shift: true }), k("s"), k("g"), k("i"), k("S", { shift: true }), k("G", { shift: true }), k("F", { shift: true }), k("<", { meta: true, shift: true }), k(".", { meta: true, shift: true }),
    { ...k("\u221a"), code: "KeyV", meta: true, alt: true }, { ...k("\u00e7"), code: "KeyC", meta: true, alt: true }, { ...k("\u02d9"), code: "KeyH", alt: true }]) {
    assert.equal(keyFor(key, piece), "stop", key.code);
    assert.equal(keyFor(key, hand), null, key.code);
  }
  for (const key of [k("?", { shift: true }), k("f"), k("k"), k("f", { meta: true }), k("s", { meta: true, shift: true }), k("e", { meta: true, shift: true }), { ...k("\u00f7"), code: "Slash", alt: true }]) assert.equal(keyFor(key, hand), "stop", key.key);
  for (const key of [k("z", { meta: true }), k("d", { meta: true }), k("c", { meta: true }), k("a", { meta: true }), k("ArrowRight"), k("Escape"), k("r")]) assert.equal(keyFor(key, piece), null, key.key);
  assert.equal(keyFor(k("Delete"), { ...piece, typing: true }), null);
  assert.equal(keyFor(k("f"), { ...hand, typing: true }), null);
});

// grips.test.mjs
test("a grip moves its own sides and stops at the smallest group", () => {
  const box = { x: 0, y: 0, width: 320, height: 200 };
  assert.deepEqual(resized(box, "se", 50, -20), { x: 0, y: 0, width: 370, height: 180 });
  assert.deepEqual(resized(box, "nw", 20, 10), { x: 20, y: 10, width: 300, height: 190 });
  assert.deepEqual(resized(box, "nw", 500, 500), { x: 200, y: 120, width: 120, height: 80 });
  assert.deepEqual(resized(box, "e", -1000, 99), { x: 0, y: 0, width: 120, height: 200 });
  assert.deepEqual(resized(box, "n", 99, -40), { x: 0, y: -40, width: 320, height: 240 });
});
```

- [ ] **Step 2: Run them to see them fail.** Expected: the five files are missing.
- [ ] **Step 3: Implement.** Each function is a few lines over `partsOf`, `contentsOf` and `roleOf`.
- [ ] **Step 4: Run every check.** Expected: all pass, with ten more screen tests.

---

### Task 8: The rules meet Excalidraw, and the bench

**Files:**
- Create: `src/canvas/bob.ts`, `src/canvas/Layer.tsx`, `src/board/Workspace.tsx`, `bench.html`, `src/bench/main.tsx`, `src/bench/scenarios.ts`, `src/styles/pieces.css`
- Modify: `src/canvas/editor.ts`, `src/canvas/scene.ts` (`forDrawing`), `src/canvas/Canvas.tsx`, `src/board/BoardScreen.tsx`, `src/styles/board.css`, `tests/screen/scene.test.mjs`
- Read first: `docs/superpowers/notes/step-1b/spike-a.md` and `spike-b.md` (what was seen in a browser), and `trials/canvas/src/Trial.tsx` (`make`, `turn`, `settle`, `NOT_DRAWING`, `onPointerDown`, `place`)

**Interfaces:**
- Consumes: everything in `src/pieces`; `iconOf`, `entry` (Task 2); `iconFile` (Task 3).
- Produces:

```ts
// scene.ts
export function picturesInUse(...): BoardFile[];                 // as before, without icons
/** The ids of the pictures that are the learner's own. */
export const ownFiles: (ids: readonly string[]) => string[];     // those that are no icon

// bob.ts
/** What BOB's own parts of the screen show. A new object whenever one of these changes. */
export type View = { look: Look; selected: Selected; ask: Removal["ask"]; naming: string | null; tool: string };
export type Bob = {
  view(): View;
  /** Calls back after every change of the view; returns how to stop. For React's useSyncExternalStore. */
  watch(changed: () => void): () => void;
  /** Every report of Excalidraw goes through here first. True: BOB has corrected the drawing, another report follows, and this one is not a change to save. */
  reported(report: Report): boolean;
  /** Excalidraw's onPointerDown. */
  pressed(tool: { type: string }, down: PointerDownState, shift: boolean): void;
  /** A key, before Excalidraw hears of it. True: BOB took it. */
  key(event: KeyboardEvent): boolean;
  // What the learner does through BOB's own controls. Each is one step for undo, and does nothing on an earlier version.
  place(what: New, at: { clientX: number; clientY: number } | null): void;   // a piece here, groups and shapes in Task 9; null: the middle of what shows
  wrap(type: string): void;                                                  // Task 10
  resize(owner: string, box: Omit<Box, "id">): void;                         // Task 10
  erase(): void;                                                             // asks when removal() says so
  answer(choice: "everything" | "group" | "cancel"): void;
  change(owner: string, to: { label?: string; note?: string; catalogue?: string; group?: string }): void;   // the label here, the rest in Task 11
  name(owner: string | null): void;                                          // opens and closes the name field
  later(on: boolean): void;                                                  // Task 11
  duplicate(): void;                                                         // Task 11
  look(look: Look): void;                                                    // Task 12
};
export type New = { piece: string } | { group: string } | { shape: string };   // ids of the catalogue or of a shape
export function bobFor(editor: Editor): Bob;
/** Excalidraw's elements from descriptions: the trial's `make`. */
export function make(skeletons: Skeleton[]): Elements;

// Workspace.tsx: the canvas with everything of BOB's around it. BoardScreen and the bench show it.
export default function Workspace(props: ComponentProps<typeof Canvas> & { palette: boolean; onBob?: (bob: Bob | null) => void }): ReactNode;
```

- [ ] **Step 1: Write the failing tests** in `scene.test.mjs`

```js
test("an icon is not a picture of the board", () => {
  const files = { "icon-cache": { id: "icon-cache", mimeType: "image/svg+xml", dataURL: "data:," }, abc: { id: "abc", mimeType: "image/png", dataURL: "data:," } };
  const elements = [{ type: "image", fileId: "icon-cache" }, { type: "image", fileId: "abc" }];
  assert.deepEqual(picturesInUse(elements, files).map((f) => f.file_id), ["abc"]);
  assert.deepEqual(ownFiles(["icon-cache", "abc", "icon-si-redis"]), ["abc"]);
});
```

- [ ] **Step 2: Run it to see it fail.** Expected: `ownFiles` is missing and two pictures come back.

- [ ] **Step 3: Implement `scene.ts` and `editor.ts`**
  - `fingerprint` counts `ownFiles(Object.keys(files)).length`. Otherwise the icons that arrive with the first piece would count as an edit of their own.
  - `opened` adds the icon files the scene needs: for each live body `iconFile(iconOf(body))`, and for every other picture whose id is an icon `iconFile(id)`. The pen takes its ink from `LOOKS[lookOf(viewBackgroundColor)]` instead of a fixed colour.
  - `editor.ts` also exports what `bob.ts` needs of Excalidraw: `convertToExcalidrawElements`, `mutateElement`, `newElementWith`, `viewportCoordsToSceneCoords`, `CaptureUpdateAction`.

- [ ] **Step 4: Implement `bob.ts`.** `reported` does these in order and stops at the first that changed something:
  1. An arrow left unfinished for the selection tool goes (the trial's `NOT_DRAWING`).
  2. While something is being drawn, typed, dragged or resized (`newElement`, `multiElement`, `editingTextElement`, or `cursorButton` is `"down"`): nothing.
  3. An arrow just drawn turns to the facing sides (`turn`), with `lane(...)` as the share along the side when both its ends are on pieces. Lanes are for right-angle arrows: Excalidraw ignores the share for straight ones.
  4. `tidy(all, { look, tool, iconOf })`. Its fixes become elements in one `updateScene` with `NEVER`: `set` through `newElementWith`, `make` and `text` through `make()`, which measures. When `order` is not null, the array is put in that order and every element that moved gets `index: null`. Always hand Excalidraw copies: an element changed in place makes the next `IMMEDIATELY` step disappear from undo. Icon files that the editor lacks go in with `addFiles` before that.
  5. `whole(selected, all)`: when parts of a piece are selected without the rest, the selection is completed, and `editingGroupId` goes back to null.
  - `tidy` is asked only when something changed since it last found nothing: the elements' `hashElementsVersion` over all elements with the erased ones, the background, or the tool.
  - **No frames.** A piece dropped into one of Excalidraw's frames would be erased with it, and BOB's groups do what frames are for. Task 7 stops the F key; here `.canvas [data-testid="toolbar-frame"]` joins the hidden buttons in `board.css`.
  - **A brake:** after five corrections in a row without a pointer or a key in between, `reported` returns false and corrects nothing until the next pointer or key, and writes one line to the console. Two rules that disagree must not freeze the window.
  - `pressed` is the trial's `onPointerDown`. In addition, when one of BOB's parts is selected, `down.resize.isResizing = false` and `down.resize.handleType = false`: a piece and a group are not scaled by Excalidraw's handles.
  - `key` asks `keyFor`. `"wrap"` and `"rename"` come alive in Tasks 10 and 11: until then BOB takes the key and nothing happens.
  - Of what the learner does, this task builds `place({ piece })`, `change(owner, { label })`, `erase` and `answer`, which the bench needs. `wrap`, `resize`, `name`, `later`, `duplicate`, `look`, and the other forms of `place` and `change`, do nothing until the task named beside them.
  - `erase` asks `removal`. With a question, `view().ask` is set and nothing is erased. Without one, or after `answer`, the ids are marked erased and the ends of `loosened` are let go, in one `updateScene` with `IMMEDIATELY`, and nothing is selected.

- [ ] **Step 5: Implement `Canvas.tsx`, `Layer.tsx`, `Workspace.tsx`.** `Canvas` makes `bobFor(editor)` when the editor arrives, unless `viewOnly`. Its `onChange` calls `bob.reported(report)` first: when true, `last.current` is kept as it was and `onChange` is not called. The key listener that 1a added asks `bob.key` too, but **only when the key is meant for the drawing**: `forDrawing(e.target)`, new in `scene.ts` beside `inTextField`, is true for the page's body and for anything inside `.excalidraw`. That listener hears every key before BOB's own buttons do, so without this Enter on "Delete everything" would open the name field, and Delete in the "Not saved" question would erase the drawing behind it. When `bob.key` answers true: `preventDefault()` **and** `stopPropagation()`. Without the first, the browser follows Cmd+X with a `cut` event, and Enter with a keypress that lands in the field that has just opened. `Layer`, `SelectionBar` and `AskDelete` carry `onKeyDown={keepKeys}`, as 1a's strips do. `Layer` is an empty overlay (`position: absolute; inset: 0; pointer-events: none`) that writes positions straight to the page on every report and every scroll, as the trial's `place`, and passes the wheel on to the canvas. `BoardScreen` shows `Workspace` in place of `Canvas` for the board, and `Canvas` alone for an earlier version.

- [ ] **Step 6: Build the bench.** `bench.html` is a page like `index.html` that loads `src/bench/main.tsx`. It shows `Workspace` with a scene from `scenarios.ts` (the trial's URL shortener, its 80 pieces, two nested groups), buttons for them, and the last snapshot's element and picture counts. It puts on `window.bench`:

```ts
/** Runs a scenario by sending pointer and key events to the canvas, as a hand would. */
run(name: string): Promise<{ ok: boolean; saw: string[] }>;
/** What is on the canvas now, found by `wrongs` (`src/pieces/check.ts`), as in the tests. Empty when all is well. */
wrong(): string[];
```

  Scenarios for this task, each starting from a fresh board and checking `wrong()` after **every** step:
  - `undo`: place three pieces, move one, erase one, rename one from code, then undo everything and redo everything. Then: two pieces with an arrow, erase one, drag the other, undo twice: the arrow is attached at both ends and follows. The same with the eraser.
  - `copies`: Cmd+D, Alt-drag, copy and paste. Every copy has its own owner, the piece that stayed keeps its arrows, and undo and redo of each leaves this true.
  - `break`: the toolbar's menu of more tools offers no frame. On a piece, try Cmd+Shift+G, Shift+H, Cmd+Shift+L, a resize handle, a double click followed by a drag, and Cmd+click followed by Delete.
  - `arrows`: an arrow from a caption to an icon, a second between the same two pieces, and an arrow to nothing.
  - `icons`: placing a piece leaves `snapshot().files` empty and is one change, not two.

- [ ] **Step 7: Run every check, then the bench.** Run: `npm run check`. Then `npm run dev`, and open `http://localhost:1440/bench.html` in the browser pane.
Expected: each of the five scenarios returns `ok: true`. By hand: drag the outer group, and everything in it moves; the pointer never outruns the pieces with 80 on the board. `dist/` holds nothing of the bench.

---

### Task 9: The palette

**Files:**
- Create: `src/palette/{Palette.tsx,useDrag.ts,dragLogic.ts}`, `src/pieces/shapes.ts`, `tests/screen/shapes.test.mjs`
- Copy from: `TAO/src/useDrag.ts`, `TAO/src/dragLogic.ts` (only `edgeSpeed`), `TAO/src/boardShapes.ts`
- Modify: `src/canvas/bob.ts` (`place`), `src/board/Workspace.tsx`, `src/board/BoardScreen.tsx`, `src/styles/{pieces.css,board.css}`, `src/bench/scenarios.ts`

**Interfaces:**
- Consumes: `sections`, `family`, `search`, `GROUPS`, `entry`, `iconUrl`, `Bob.place`, `pieceSkeletons`, `groupSkeletons`.
- Produces:

```ts
// shapes.ts, from Owl
export const SHAPES: readonly { id: string; name: string; means: string | null }[];   // twelve
/** A shape's elements in one Excalidraw group. Each carries { v: 1, role: "shape", owner, shape }. */
export function shapeSkeletons(s: { owner: string; shape: string; x: number; y: number; ink: string }): Skeleton[];
// Palette.tsx
export function Palette(props: { onPlace: (what: New, at: { clientX: number; clientY: number } | null) => void }): ReactNode;
// useDrag.ts: Owl's, with one change: drop(id, spot, x, y) also gets the place where it was let go
```

- [ ] **Step 1: Write the failing tests**

```js
test("there are twelve shapes, and each says what it is", () => {
  assert.equal(SHAPES.length, 12);
  for (const { id, means } of SHAPES) {
    const parts = shapeSkeletons({ owner: "s1", shape: id, x: 10, y: 20, ink: "#e6e6e6" });
    assert.ok(parts.length > 0, id);
    assert.ok(parts.every((p) => p.customData.bob.role === "shape" && p.customData.bob.shape === id && p.customData.bob.owner === "s1"), id);
    assert.equal(new Set(parts.map((p) => p.groupIds?.[0])).size, 1, id);
    if (means) assert.ok(entry(means), `${id} means ${means}`);
  }
  assert.deepEqual(SHAPES.filter((s) => ["container", "hcontainer"].includes(s.id)).map((s) => s.name), ["Titled box", "Lane"]);
});
test("the rules leave a shape alone", () => {
  const parts = shapeSkeletons({ owner: "s1", shape: "cylinder", x: 0, y: 0, ink: "#e6e6e6" }).flatMap(made);
  parts[0].width *= 3;
  assert.deepEqual(tidy(parts, AROUND), { fixes: [], order: null });
});
```

- [ ] **Step 2: Run them to see them fail.** Expected: `shapes.ts` is missing.

- [ ] **Step 3: Implement**
  - `shapes.ts` keeps Owl's twelve kinds and sizes, with the names "Titled box" for `container` and "Lane" for `hcontainer`, so that nobody takes them for groups. What each `means` is in section 4 of `catalogue-generic.md`. Owl keeps a mark of its own in `customData` while it places texts: BOB's data is written after that step.
  - The palette floats over the canvas: `top: 64px; left: 12px; width: 176px`, and it scrolls inside itself above Excalidraw's zoom buttons. A search field, then `sections()`, then "Groups" (the eight types) and "Shapes" (the twelve), both folded. A row is the icon at 24 px and the name, 29 px high. A group type shows a small rounded outline in place of an icon (dashed for a service boundary), and a shape its name alone.
  - Excalidraw's style panel, which shows for hand-drawn shapes, opens at the same place. While the palette shows, `.excalidraw .App-menu__left` gets `margin-left: 188px`. Look at it on the bench with a hand-drawn shape selected.
  - A generic part with technologies has a small arrow that opens them under it.
  - Typing shows one list in place of the sections: entries (`search`), and the group types and shapes whose names match ("VPC" is a group type). A row names its vendor when the name does not begin with it already: "Pod, Kubernetes", but not "Amazon S3, AWS". With nothing found: "Nothing found. Try another word." *(Changed after the trial in the window: what has exactly the typed name comes first, parts before groups and shapes; the other groups and shapes come last.)*
  - A row is a button. Dragging it shows its icon under the pointer, and letting go over the canvas places it with its middle there. A click, Enter or Space places it in the middle of what shows, 24 px further right and down for each click after that. Letting go over the palette, the bar or outside places nothing. Escape gives up a drag.
  - `place` adds the icon file, then the elements, in one `IMMEDIATELY` step, chooses the selection tool, and selects what was placed. A group from the palette is 320 by 200.
  - Which sections are open is remembered on the device (`localStorage`, key `bob.palette`; a value that cannot be read counts as none).
  - The bar gets a button "Hide pieces" and "Pieces". Below a canvas of 730 px the palette starts hidden.
  - Every key without Cmd stays in the palette (`keepKeys`).

- [ ] **Step 4: Run every check, then the bench.** New scenario `palette`: drag "Cache" onto the canvas, drag one into a group, click "Queue" twice, drag one and let go over the bar, drag one and press Escape.
Expected: `ok: true`, and one undo takes back one piece. By hand on the bench: search "s3", "postgres", "pub/sub" and "(". Place one of the twelve shapes and stretch it. Read every section once, looking for a wrong icon.

---

### Task 10: Groups on the canvas

**Files:**
- Create: `src/canvas/AskDelete.tsx`
- Modify: `src/canvas/{bob.ts,Canvas.tsx,Layer.tsx}`, `src/styles/pieces.css`, `src/bench/scenarios.ts`
- Read first: `docs/superpowers/notes/step-1b/spike-b.md`, S3, S8 and S12

**Interfaces:**
- Consumes: `around`, `groupSkeletons`, `resized`, `boxOnScreen`, `removal`, `menuFor`, `keyFor`.
- Produces: `Bob.wrap`, `Bob.resize`, `Bob.erase` and `Bob.answer` on every route.

- [ ] **Step 1: Write the bench scenarios first,** and see them fail
  - `delete`: for a group with two pieces, press on it and then delete it by Delete, by Backspace, by the right-click menu, by Cmd+X and by a `cut` event. **Each asks.** "Cancel" changes nothing. "Only the group" leaves both pieces where they are. "Delete everything" takes all. One undo brings back what one answer took. An empty group, and select all followed by Delete, do not ask. Enter on "Only the group" gives that answer and opens no name field.
  - `eraser`: a stroke across a piece in a group erases the piece and not the group. After choosing the selection tool the group can be moved again.
  - `wrap`: select two pieces, Cmd+G: a group lies around them, and the arrow between them goes along when it is dragged. Select nothing, Cmd+G: nothing happens.
  - `grips`: drag each of the eight grips. The contents stay where they are, a group gets no smaller than 120 by 80, and Escape gives the old size back. One undo takes back one drag.
  - `nest`: drag a group into another and drag the outer one: both move. Drag a piece out: it stays when the group moves. The group always lies under the pieces.

- [ ] **Step 2: Implement**
  - **Delete, on every route.** Excalidraw's own delete stays as it is, and BOB steps in before it whenever one of BOB's parts is selected. (Replacing Excalidraw's action was tried: it reaches neither the menu nor Cut, takes the trash button away, and would break deleting one point of a line.)
    - The keys go through `keyFor`.
    - The trash button lies in Excalidraw's style panel, which is hidden while one of BOB's parts is selected. This task brings that rule for `.selected-shape-actions`; Task 11 completes it.
    - The right-click menu: when `contextMenu` appears in a report, one `updateScene` puts `menuFor(items, own)` in its place. It is shown at once, never the long list first. A right click does not call `onPointerDown`, and on a group it selects only the rectangle and its tag, so the same update selects what `pressed` gives. `own` holds two actions as Excalidraw's menu wants them: `{ name: "deleteSelectedElements", label: "labels.delete", trackEvent: false, perform }` and the same with `cut` and `labels.cut`; `perform` calls BOB's own and returns `false`. (The name makes Excalidraw show the row in red. A label goes through its translations, and words of BOB's own would show as an empty row.)
    - Cut: Cmd+X as a key, and the page's `cut` event, which the Mac's Edit menu sends. Both are stopped before Excalidraw. BOB copies first, with Excalidraw's own `exportToClipboard({ elements, appState, files, type: "json" })`, where `files` leaves out every id that begins with `icon-`, waits for it, and calls `erase` **only when the copy worked**. Otherwise nothing is erased and a message says "That could not be copied, so nothing was cut." (Excalidraw's own Cut erases even when the copy failed. Seen.) `exportToClipboard` comes through `editor.ts`.
  - **The question** (`AskDelete`) stands over the group: "Delete Services and the 4 things in it?" with "Delete everything", "Only the group" and "Cancel". Escape and a press elsewhere are "Cancel". The focus starts on "Delete everything" and goes back to the canvas.
  - **Grips.** When `selected.what` is `"group"`, `Layer` draws eight grips of 10 px, each with a press area of 24 px, on the group's rectangle. A drag shows an outline (`resized`) and commits once on release. They follow scroll and zoom.
  - **`wrap`** draws a plain group around the boxes of the selected pieces, groups and shapes, selects it and opens its name field (Task 11 shows it). Groups of which only some contents are selected are not changed.
  - Excalidraw still draws its own small handles around a piece or a group. Its code gives no way to hide them while the body can be moved. A press on one does nothing: a `pointerdown` listener in the capture phase stops it while one of BOB's parts is selected and the canvas shows a resize or grab cursor (`/resize|grab/.test(canvas.style.cursor)`). A finger has no cursor, so what `pressed` does (Task 8) stays for it: with a finger, a press on a corner moves the piece and a press on the round one lets go of the selection.

- [ ] **Step 3: Run every check, then the bench.** Expected: the five scenarios return `ok: true`, and those of Task 8 still do.

---

### Task 11: The selection bar, names, notes, technologies, and the mark on loose arrows

**Files:**
- Create: `src/canvas/SelectionBar.tsx`, `src/pieces/marks.ts`, `tests/screen/marks.test.mjs`
- Modify: `src/canvas/{bob.ts,Layer.tsx}`, `src/board/BoardScreen.tsx` (`leave`), `src/styles/pieces.css`, `src/bench/scenarios.ts`

**Interfaces:**
- Consumes: `Bob.change`, `Bob.name`, `Bob.later`, `Bob.duplicate`, `Selected`, `family`, `cleanName`, `GROUPS`.
- Produces:

```ts
// marks.ts
/** The arrows attached at exactly one end, and where their free end lies on the board. An end whose piece was erased, or is not there, is free. */
export function halfAttached(all: readonly El[]): { arrowId: string; x: number; y: number }[];
/** What a piece becomes when it is switched to another entry. The name follows only while it is still the old entry's own name. */
export function switched(body: Body, to: Entry, from: Entry | undefined): Body;
```

- [ ] **Step 1: Write the failing tests**

```js
test("an arrow attached at one end only is marked at its free end", () => {
  const all = board(piece("p", 50, 80), piece("q", 250, 80), arrow("both", "p-body", "q-body"), arrow("half", "p-body", null, { x: 150, y: 130, points: [[0, 0], [40, 10]] }), arrow("none", null, null));
  assert.deepEqual(halfAttached(all), [{ arrowId: "half", x: 190, y: 140 }]);
  for (const id of ["q-icon", "q-caption", "q-body"]) by(all, id).isDeleted = true;
  assert.deepEqual(halfAttached(all).map((m) => m.arrowId), ["both", "half"]);
  assert.deepEqual(halfAttached(all.filter((e) => !e.id.startsWith("q-"))).map((m) => m.arrowId), ["both", "half"]);   // after a reload the erased piece is not there at all
});
test("switching a piece keeps a name of the learner's own", () => {
  const cache = { v: 1, role: "body", owner: "p", catalogue: "cache", kind: "cache", generic: null, technology: null, label: "Cache", note: "hot links" };
  assert.deepEqual(switched(cache, entry("redis"), entry("cache")), { ...cache, catalogue: "redis", generic: "cache", technology: "Redis", label: "Redis" });
  assert.equal(switched({ ...cache, label: "Link cache" }, entry("redis"), entry("cache")).label, "Link cache");
  const back = switched({ ...cache, catalogue: "redis", generic: "cache", technology: "Redis", label: "Redis" }, entry("cache"), entry("redis"));
  assert.deepEqual([back.catalogue, back.generic, back.technology, back.label], ["cache", null, null, "Cache"]);
});
```

- [ ] **Step 2: Run them to see them fail.** Expected: `marks.ts` is missing.

- [ ] **Step 3: Implement**
  - **The bar** floats above what is selected, and below it when there is no room. It hides while something is dragged, drawn or typed.

    | Selected | Buttons |
    |---|---|
    | one piece | Rename, the technology's name (opens `family` as a list with icons, then a search field), Note, Duplicate, Delete |
    | one group | Rename, its type (opens the eight types), Note, Duplicate, Delete |
    | more, with one of BOB's parts | Group, Duplicate, Delete |
    | arrows only | "Waits" (solid) and "Later" (dashed), the one that holds is pressed; "Style" shows and hides Excalidraw's panel *(added after the trial in the window)* |
    | drawn by hand | no bar: Excalidraw's own panel shows |

  - Excalidraw's panel of colours and strokes is hidden while `selected.bob` is true: `.selected-shape-actions` with `visibility: hidden`, so that the canvas keeps its size. In Excalidraw's narrow layout the same goes for `.App-mobile-menu` and for the buttons labelled "Edit", "Duplicate" and "Delete" in `.App-toolbar-content`. *(Changed after the trial in the window: also while the arrow tool is chosen or only arrows are selected, because it covered the pieces beside the palette.)*
  - **A double click** on one of BOB's parts is stopped before Excalidraw hears it (`dblclick`, capture phase). Otherwise Excalidraw takes the piece apart: it selects the body alone.
  - **The name field** lies over the caption, or over the group's tag, as wide as its text up to 240 px, and at least as wide as the piece *(it was always as wide as the piece, and cut off longer names)*. Enter keeps the name, Escape drops it, and leaving the field keeps it. What was typed goes through `cleanName`; an empty one changes nothing. It opens by Enter, a double click, or "Rename", and right after a group was made with Cmd+G. The piece keeps its size however long the name is.
  - **Leaving the board while a name or a note is being typed keeps it.** `leave` in `BoardScreen.tsx` takes the focus from the field and saves in the same breath, but Excalidraw reports a change only after it has drawn it, so the save would see nothing new and the window would close without the name. After `focused.blur()`, `leave` waits one task (`await new Promise((done) => setTimeout(done))`) before it saves. Bench scenario `leaving`: type a name, take the focus away, wait the same way, and `snapshot()` holds the name. When one task is not enough there, wait 50 ms.
  - **The note** is a field of four rows at most `NOTE_LIMIT` characters long, in a small window at the piece. A piece with a note shows a small dot at its corner. Claude will read notes from step 2 on, but until then the field says only "Your note".
  - `change` writes `customData.bob` of the body, or of the group's rectangle, in one `IMMEDIATELY` step together with what `tidy` finds wrong afterwards. So one undo takes back the name on the body and the caption together.
  - **Labels on arrows** are Excalidraw's own: a double click on an arrow. An arrow's label may be written while it is dashed.
  - **The mark** is a small open ring at the free end of every arrow in `halfAttached`, with the tooltip "Not connected, so Claude can't see it". It takes no clicks and is not shown while the arrow is drawn.
  - `duplicate` sends Excalidraw its own Cmd+D, so there is one way of copying.

- [ ] **Step 4: Run every check, then the bench.** New scenario `bar`: rename by Enter, by a double click and by the button; switch "Cache" to "Redis" with an arrow attached, and the arrow stays; give a note; make an arrow dashed; duplicate a group with its contents; one undo for each. Expected: `ok: true`.
By hand: a name of 60 characters, a name with an emoji and one with Chinese letters. Type a name while the piece is near each edge of the window.

---

### Task 12: The light look

**Files:**
- Modify: `src/canvas/bob.ts` (`look`), `src/board/{Workspace.tsx,BoardScreen.tsx}`, `src/App.tsx`, `src/styles/{base.css,board.css,pieces.css}`, `tests/screen/look.test.mjs`, `src/bench/scenarios.ts`

**Interfaces:**
- Consumes: `LOOKS`, `lookOf`, `tidy`, `Bob.look`, `View.look`.

- [ ] **Step 1: Write the failing test** in `look.test.mjs`

```js
test("every colour of the dark look has its light one, and texts can be read in both", () => {
  const css = read("src/styles/base.css");
  const values = (selector) => Object.fromEntries([...rule(css, selector).matchAll(/(--[a-z]+):\s*(#[0-9a-f]{3,8})/g)].map((m) => [m[1], m[2]]));
  const [dark, light] = [values(":root"), values(":root.light")];
  assert.deepEqual(Object.keys(light).sort(), Object.keys(dark).sort());
  for (const look of [dark, light]) for (const ink of ["--ink", "--soft", "--critical"]) for (const ground of ["--bg", "--panel", "--raise"]) {
    assert.ok(contrast(look[ink], look[ground]) >= 4.5, `${ink} on ${ground}`);
  }
});
```

- [ ] **Step 2: Run it to see it fail.** Expected: there is no `:root.light`.

- [ ] **Step 3: Implement**
  - `Bob.look` changes the background to `LOOKS[look].canvas` and, in the **same** `updateScene` with `IMMEDIATELY`, everything `tidy` finds wrong in the new look with `turned: true`, and the pen. One undo brings back both (tried in a browser), but not the pen, which is no part of Excalidraw's undo: so whenever a report shows another look than the last one, `reported` asks `tidy` with `turned: true` once, and a pen that has the other look's ink takes this look's (`NEVER`).
  - The bar gets "Light board" and "Dark board". The look is no field of its own: it is `lookOf(background)`, which Excalidraw saves and undoes.
  - While a board with a light background is open, `document.documentElement` has the class `light` and `color-scheme: light`. While an earlier version is shown, the class follows that version's own background instead, read from its scene with `lookOf`. Leaving the board takes the class away. The values are the mockup's `.win.light`; correct a value that fails the test, not the test.
  - 1a's dark colours for Excalidraw's controls (`board.css`, the block that begins `.canvas .excalidraw.excalidraw`) apply under `:root:not(.light)`. In the light look Excalidraw's own light controls show, with BOB's `--island-bg-color`.
  - The window's first paint stays dark: Home is dark.

- [ ] **Step 4: Run every check, then the bench.** New scenario `look`: a board with nested groups, a line picked red by hand and a pasted picture; to light, undo, redo, back to dark. After each step every ink and group colour belongs to the look, and the red line is red. Expected: `ok: true`.
By hand: look at every icon on both boards, at Excalidraw's menus, colour picker and context menu in the light look, and at Earlier versions of a light board.

---

### Task 13: The real app, and the record

**Files:**
- Modify: `README.md`, `docs/superpowers/plans/2026-12-22-step-1-canvas.md` (1b done), `docs/superpowers/specs/2026-12-22-system-design-trainer-design.md` (section 7: a colour's role is read from what a part is and how deep it lies, not written down; section 8: what a body remembers, who decides, the group type Zone), `.claude/progress.log`

- [ ] **Step 1: Try it in the window.** Run: `npm run app`, on the test library.
  1. Open a board made in 1a: it looks as before, and its time on Home does not change by opening it.
  2. Place "Redis", wait for "Saved". The state never says a picture is not saved. Home shows one element.
  3. Close BOB, open the board again: the piece is whole, and nothing is saved again.
  4. Type a new name for a piece and close the window with the field still open. Open BOB again: the name is there.
  5. Switch to the light board, go to Home (dark), and back (light). Earlier versions shows the older drawing in its own look.
  6. With `sqlite3` on a **copy** of the test library, look at the stored scene: it names `icon-si-redis` and holds no `data:image/svg+xml`, and `board_files` has no row for it.
  7. In that copy, take the icon element out of one scene and change a catalogue id to `gone`. BOB opens the board whole, with the generic icon.

- [ ] **Step 2: Build it and try the built app.** Run: `npm run app:build`. Only here does the content policy apply. In `BOB.app`: search, drag, group, delete a group with each answer, switch to light, quit within a second of a change, open again. Zoom to 200% and look whether icons are sharp. Drag the outer group with 80 pieces in it.

- [ ] **Step 3: Write it down.** `README.md`: the catalogue file, `npm run icons`, the bench, and the sentence about trademarks from `icons/NOTICE.md`. The overview: 1b done. The design's sections 7 and 8.

- [ ] **Step 4: Run `npm run check` a last time,** and add one line to `.claude/progress.log`.

- [ ] **Step 5: Hand over to the learner** with points 2, 4 and the list of Step 2, to be tried in `BOB.app`, and with one question: may `trials/` be deleted? Only when the iPad check is done.

Known and accepted in 1b:

- Excalidraw draws its handles around a selected piece or group. They change no size and turn nothing.
- A piece copied into another program's text field arrives as Excalidraw's own text.
- Cloud services and CNCF projects show the generic icon of their kind until part 1d.
- A sixth arrow between the same two pieces lies on the first. Two arrows that bend between the same two pieces lie apart at the pieces and share the stretch in the middle.
- The eraser end of a pen can take a group with everything in it. Undo brings it back.
- Pulling the end of a right-angle arrow off a piece by hand was not settled while planning: in two tries in a browser the end stayed on. Try it by hand in Task 13.
- In a browser (the bench today, the iPad from 1c on), an Excalidraw file that is dropped on the board replaces it, and one undo brings the board back. BOB's Mac window never passes a dropped file on. Part 1c decides what the iPad does.
- Excalidraw records a change of the selection as an undo step of its own, as it does in 1a. An undo can therefore only change what is selected.
- The trial's browser and the bench run in Chrome's engine. BOB's window uses Safari's, and is tried by hand in Task 13.
