> **Notes for step 1b: The catalogue: its shape and the generic parts.** Written on 2026-12-23 by a research agent that read the code and pages it names. Line numbers are of that day. Schemas, names and decisions here are proposals: the plan decides.

# The catalogue: its shape and the generic parts

**How checked.** Code was read. Three things were run in a scratch folder with the repo's own `node_modules`, nothing installed: `tsc` 7.1.2, `node --test` (22.24.0) and Vite 8.4.5. `I:` = `node_modules/@excalidraw/excalidraw/dist/dev/index.js`, `C:` = `chunk-4FTI6OG3.js` beside it (0.18.1). `mock:` = `docs/superpowers/mockups/2026-12-22-front-end.html`. `Owl:` = `TAO/src`. `icons.ts` and `model.ts` are the trial's, in `trials/canvas/src`. Data: [catalogue-generic.json](catalogue-generic.json), 57 entries in the draft shape, checked by the script that wrote it.

## 1. The data model

**Today** there is no catalogue and no icon code. bob-core has six modules (`crates/bob-core/src/lib.rs:3-8`), the screens know 12 commands (`src/api/commands.ts:3-16`), and nothing in `src` or `crates` reads an id that begins with `icon-`.

**An entry.** The draft shape stays as it is, with these rules:

| Field | Rule |
|---|---|
| `id` | `^[a-z0-9]+(-[a-z0-9]+)*$`, at most 40 characters, unique. Never renamed, never used again. |
| `name` | Shown in the palette and as a new piece's caption. Not unique: the generic "Service" and the Kubernetes "Service". |
| `kind` | One of the ten ids. |
| `vendor` | `null`, `aws`, `azure`, `gcp`, `cncf`, `kubernetes`. |
| `generic` | `null`: the entry is a generic part. Otherwise the id of an entry whose own `generic` is `null`. One level, no chains. |
| `icon` | `null`, or `icon-` and a name of `a-z`, `0-9`, `-`. `_` is kept for the look (section 5). It may name a picture the app does not hold yet (a pack, 1d). |
| `aka` | Other names, written as people write them. Never the name again. |
| `words` | Search words in lower case. |

- **Prefixes in ids:** `k8s-`, `aws-`, `azure-`, `gcp-` for entries of those vendors, `flow-` for flowchart parts, none for products and CNCF projects. Without them Google's Pub/Sub takes `pubsub`, and the Kubernetes icons `user`, `secret` and `ing` (icons.md:48) meet the generic `user`, `secrets` and `ingress`.
- **The file:** one object. `version` (1); `kinds` (ten: `id`, `name`, `fallback`, which is a generic part's id); `groups` (section 2); `shapes` (section 4); `retired` (old id to new id, empty at first); `entries`, one per line, in the order the palette shows them.
- **Fallbacks of the kinds:** edge `client`, entry `api-gateway`, compute `service`, data `database`, cache `cache`, messaging `queue`, processing `batch-processing`, observability `metrics`, security `permissions`, flowchart `flow-step`.

**Which picture a piece shows** is worked out from the body each time the piece is put right, and never stored in the body. It is the first that the app holds of: the entry's `icon`, its generic part's `icon`, the icon of the kind's `fallback`, `icon-unknown`. So a cloud service shows its generic icon in 1b and its own once a pack is added, with no change to any board.

**Generic part and technology.** `generic` is the only link. Switching a piece changes the body's data and the icon's `fileId`. The body element and its id stay, so its arrows stay. The caption changes only if `label` is still the old entry's name. The menu offers the generic part, then the entries with the same `generic`, then search.

**What a piece stores** in `customData.bob` (`v`, `role` and `owner` are the trial's, model.ts:6). Icon and caption hold `{ v: 1, role, owner }`. The body holds `{ v: 1, role: "body", owner, catalogue, kind, generic, technology, label, note }`:

| Field | Holds |
|---|---|
| `catalogue` | The id of the entry the piece shows, a generic part or a technology. `null` for a pack icon that has no entry (1d). |
| `kind`, `generic` | Copies from that entry, made when the piece is placed or switched. `generic` is this note's addition to the design's list. |
| `technology` | The technology's name, `null` for a generic part. A name BOB has no entry for is allowed (design 12): `catalogue` is then the generic part. |
| `label` | The caption without its line breaks. The trial wraps at 14 characters (model.ts:56-64). |
| `note` | The learner's note, `""` when there is none. |

Rules that keep an old board open:
1. While `catalogue` is found, the catalogue's kind, generic part and icon count. The copies are read only when it is not found.
2. An id that is not found is left as it is. The piece keeps its caption and shows the icon of its `generic`, or of its `kind`.
3. `v` above 1: the element is not put right and not rewritten. Unknown fields are kept when data is rewritten.
4. Excalidraw keeps `customData` as given, on reading (`restore`, C:20484-20485) and on saving (`serializeAsJSON`, C:17928-17941, C:24610-24613).

**Where the file lives:** `crates/bob-core/catalogue/catalogue.json`. Design 14 puts the catalogue in bob-core, and app-shell.md:17 proposed the folder. Rust reads it with `include_str!` in a new `catalogue.rs`, with nothing new to depend on (`crates/bob-core/Cargo.toml:10-14`).

| How the screens get it | A command `catalogue` | Bundled by Vite (recommended for 1b) |
|---|---|---|
| Work | A line in `src-tauri/src/commands/mod.rs:17-30`, a sample (the test at `contract.rs:74-83` fails without one), types in `src/api/commands.ts` and `types.ts` | One import with `with { type: "json" }` |
| When it is there | After a round trip, once per start | Before the first paint. `opened` runs while React draws (`src/canvas/Canvas.tsx:18`) and will need the icons |
| Tests | Rust only | A Rust test and a screen test read the same file |
| iPad (1c) | One more command to allow | Nothing: the page comes from the Mac |
| Packs (1d) | Needed then anyway | A command is added then, for what a pack adds |
| Cost | Every screen waits for it or caches it | Two readers of one file, and trap 1 |

Tried: `tsc` accepts the import with and without the attribute, under the repo's `tsconfig.json`. `node --test` needs it (`ERR_IMPORT_ATTRIBUTE_MISSING` without). Vite builds it from a path under `crates/`, and builds `import.meta.glob("…/*.svg", { query: "?raw", import: "default", eager: true })`.
- **Rust:** `unwrap`, `expect` and `panic` are warnings (`Cargo.toml:26-37`) and `npm run check` refuses warnings (`package.json:14`). So reading the built-in file returns a `Result`, and a test reads it (tests may unwrap: `clippy.toml:1-4`).
- **Icons:** `assets/icons/{generic,kubernetes,brands}/<name>.svg` (app-shell.md:26). The file id is `icon-` and the file's name. Only the screens need them in 1b. The palette shows the same data URLs in `<img>`, which the policy allows (`src-tauri/tauri.conf.json:32`, `img-src 'self' data: blob:`).

## 2. The generic parts and the group types

57 generic parts: the 46 seed ids with one renamed, and 11 added. Other names and search words are in the JSON file. No caption needs more than two lines.

| Change | Reason |
|---|---|
| `log` becomes `event-log` | One letter from `logs`, and an id cannot change later. |
| `database` added | The part for "SQL or NoSQL is not decided yet", the first question of most interviews. |
| `user`, `client`, `external-service` added | The first box of every drawing, and payment, email and SMS providers. |
| `rate-limiter`, `realtime-gateway` added | Interview staples. The chat challenge (design 10) keeps connections open. |
| `vm`, `ml-model` added | EC2, Azure VM and Compute Engine need a generic part (icons.md:118-120). Ranking and LLM boxes, since `vector-db` is in. |
| `file-storage`, `coordination` added | EBS, EFS, disks, Filestore (icons.md:118-121). Locks, leader election and service discovery: etcd, Consul. |
| `workflow` added | Temporal, Airflow, Step Functions, Logic Apps, Workflows (icons.md:58, 118-121). |
| `flow-data` is named "Input or output" | "Data" is a palette section too, and reads as a database. |

Considered and left out, because an interview drawing does not show them as parts of their own: service mesh (for now another name of `reverse-proxy`), delivery tools (Helm, Argo, Flux, Terraform, registries), network gateways (NAT, VPN, transit), change data capture, a notification service, an id generator.

| Kind | Id | Name | Its icon shows |
|---|---|---|---|
| edge | `user` | User | head and shoulders |
| edge | `client` | Client | a monitor on a stand with a small phone beside it |
| edge | `browser` | Browser | a window with a title bar and two dots |
| edge | `mobile` | Mobile app | an upright phone with a home line |
| edge | `dns` | DNS | a signpost with two boards pointing opposite ways |
| edge | `cdn` | CDN | a globe with meridians |
| edge | `firewall` | Firewall | a brick wall of three rows |
| edge | `external-service` | External service | a box with an arrow leaving through its top right corner |
| entry | `api-gateway` | API gateway | an arch with an arrow rising through it |
| entry | `load-balancer` | Load balancer | one node above, lines fanning out to three nodes below |
| entry | `reverse-proxy` | Reverse proxy | an arrow into a slim box that stands in front of a larger box |
| entry | `ingress` | Ingress | an arrow entering a rounded frame through a gap in its left side |
| entry | `rate-limiter` | Rate limiter | a funnel with one drop leaving the spout |
| entry | `realtime-gateway` | Real-time gateway | two opposite arrows between two end bars |
| compute | `service` | Service | two stacked server units, each with a light and a line |
| compute | `worker` | Worker | a gear |
| compute | `scheduled-job` | Scheduled job | a clock |
| compute | `batch-job` | Batch job | a stack of three layers with a play triangle |
| compute | `function` | Function | a lambda sign |
| compute | `container` | Container | a cube seen from a corner |
| compute | `vm` | Virtual machine | a chip: a square with pins on all four sides |
| compute | `ml-model` | ML model | a large four-point sparkle with a small one |
| data | `database` | Database | a cylinder with two bands |
| data | `sql` | SQL database | a table grid: a header row over two columns |
| data | `document-db` | Document database | a sheet with a folded corner holding curly braces |
| data | `key-value` | Key-value store | two rows, each a small square and then a long bar |
| data | `wide-column` | Wide-column store | three rows of cells of unequal length |
| data | `graph-db` | Graph database | three circles joined in a triangle, a fourth hanging off |
| data | `search` | Search index | a magnifier over two text lines |
| data | `time-series` | Time-series database | a line of dots over an axis with ticks |
| data | `vector-db` | Vector database | an origin with three arrows fanning out |
| data | `object-storage` | Object storage | a bucket |
| data | `warehouse` | Data warehouse | a building with a pitched roof and a wide door |
| data | `file-storage` | File storage | a folder |
| data | `coordination` | Coordination service | three nodes on a ring, one of them doubled |
| cache | `cache` | Cache | a lightning bolt |
| messaging | `queue` | Queue | two boxes in a row and an arrow leaving to the right |
| messaging | `event-log` | Event log | a strip of four cells with a plus after the last |
| messaging | `pubsub` | Pub/sub topic | a dot with radio waves on both sides |
| processing | `stream-processing` | Stream processing | two wavy lines running through a ring |
| processing | `batch-processing` | Batch processing | three small squares whose lines meet in one square |
| processing | `workflow` | Workflow engine | three nodes joined in a path that turns one corner |
| observability | `metrics` | Metrics | three bars of rising height on a baseline |
| observability | `logs` | Logs | a sheet of four lines, the first with a chevron |
| observability | `traces` | Traces | three staggered bars, each starting further right |
| observability | `dashboards` | Dashboards | a panel of one wide tile over two small ones |
| observability | `alerts` | Alerts | a bell |
| security | `sign-in` | Sign-in | an arrow entering a door frame |
| security | `permissions` | Permissions | a shield with a tick |
| security | `secrets` | Secrets store | a padlock |
| security | `keys` | Key management | a key |
| flowchart | `flow-start` | Start or end | a pill |
| flowchart | `flow-step` | Step | a rectangle |
| flowchart | `flow-decision` | Decision | a diamond |
| flowchart | `flow-data` | Input or output | a parallelogram |
| flowchart | `flow-document` | Document | a rectangle with a wavy bottom edge |
| flowchart | `flow-note` | Note | a sheet with a folded corner and two lines |

**Group types.** Design 8 names seven. `zone` is added.

| Id | Name | Other names | Usually inside | Line |
|---|---|---|---|---|
| `region` | Region | data center, geography | nothing | solid |
| `zone` | Zone | availability zone, AZ, failure domain | a region | solid |
| `vpc` | VPC | virtual network, VNet, private network | a region | solid |
| `subnet` | Subnet | public subnet, private subnet, DMZ | a VPC or a zone | solid |
| `cluster` | Cluster | Kubernetes cluster, k8s | a VPC or a region | solid |
| `node-pool` | Node pool | node group, autoscaling group, instance group | a cluster | solid |
| `boundary` | Service boundary | bounded context, domain, team, trust boundary, namespace | anything | dashed |
| `plain` | Group | box, frame, section | anything | solid |

- **Data:** `{ v: 1, role: "group", owner, group, label, note, colour }`, the shape that trial-and-excalidraw.md proposed, where `group` is an id of this table. Nothing else differs between the types. `label` starts as the name.
- **Look:** one shape for all, the rounded rectangle with its title tag (design 7). The colours come from the colour role, and the role from the depth: `outer` at depths 0, 2 and 4, `inner` at 1 and 3. The mockup has two looks of groups (mock:136-137), the trial had three levels (model.ts:47-51). A type shows by its title, and `boundary` by a dashed line too, because it is no place where things run.
- **For Claude:** the type is a word of the description, as in `g2 subnet "Public" in g1`. "Usually inside" orders the palette and helps Claude judge. The app does not enforce it.

## 3. The palette

The mockup has a panel that floats over the canvas, 146 px wide and at most 596 px high, with rows of 29 px, 42 px on the iPad (mock:125-129, 158), a search field, five open sections of two rows and six closed ones (mock:247-248). The trial's palette had five rows (icons.ts:15-23).

| Sections, in this order | Rows | Open at first |
|---|---|---|
| Clients and edge, Entry, Compute, Data, Cache, Messaging | 8, 6, 8, 13, 1, 3 generic parts | yes |
| Processing, Observability, Security | 3, 5, 4 generic parts | no |
| Groups | 8 group types | no |
| Flowchart | 6 generic parts | no |
| Shapes | Owl's 12 | no |
| Kubernetes | 41, under the three folders of the icon set (31, 4, 6) | no |
| AWS, Azure, Google Cloud | about 40 each, under headings by kind | no |

- **A section shows generic parts only.** That is 57 rows in all and 39 in the six open sections: 1,131 px of rows in a panel of 596 px, so it scrolls and about 19 rows show.
- **Technologies are not rows of a section.** The row of a generic part opens to the entries that name it in `generic`: mostly none to four, about 15 under "SQL database" (6 products and about 9 cloud services, counted from icons.md:58, 118-121). They also come by search, and from a piece's own switch menu.
- **Hundreds of entries.** One flat list of about 345 would be 10,000 px long. Cloud services get one closed section for each vendor, and show under their generic part. CNCF projects get no section: they show under their generic part and by search. The icons of a pack that have no entry (1d) come by search only, as design 8 says.
- Open sections and a hidden palette are remembered on the device, as Owl remembers its hidden panel (`Owl: components/BoardCanvas.tsx:107`).

**Search** puts one list in place of the sections.
- It reads `name`, `aka`, `words`, `id`, the names of the kind and of the vendor ("aws", "amazon"; "gcp", "google"; "k8s"), and the name of the generic part. So "cache" finds Cache, and after it Redis.
- Text is compared in lower case, and again with only letters and digits left, so that `pub/sub`, `pub sub` and `pubsub` meet.
- Every word typed must be found somewhere in the entry, as in draw.io.
- Order: the name starts with it; a word of the name starts with it; `aka`; `words`; the rest. Within one rank: generic parts, products, Kubernetes, cloud services.
- 30 rows, then "N more". Group types and shapes are searched too.

**What the public pages say**
- Eraser, `docs.eraser.io/docs/icons`: 3,951 icons in flat lists by set. AWS 440, Google Cloud 250, Azure 702, Oracle 26, Kubernetes 40, networking 81, tech logos 665, general icons 1,747. A name carries its set: `aws-ec2`, `gcp-cloud-run`, `azure-cosmos-db`, `k8s-deploy`. A few end in `_dark` or `_light`. There are no generic parts: the general icons are plain line icons such as `user` and `server`.
- Eraser, `docs.eraser.io/docs/syntax`: a node takes `[icon: aws-ec2]`, groups nest, and the connections are `>`, `<`, `<>`, `-`, `--` and `-->`.
- draw.io, `drawio.com/blog/shape-libraries`: libraries are switched on under "More Shapes". Search goes through all of them, "even if you don't have the AWS shape libraries open", and "AWS beanstalk" finds the shapes that match both words.

## 4. Owl's twelve shapes

`Owl: boardShapes.ts`: the list `SHAPES` (:21-34), parts and sizes in `drawn` (:107-168), grouped when a shape has more than one part (:173-175).

| Kind | Label | Parts and size | Means | Flowchart part of design 8 |
|---|---|---|---|---|
| `container` | Container | title bar with text, body; 200 x 200 | a titled box | none |
| `hcontainer` | Container with its title at the side | side bar, body, turned text; 200 x 200 | a lane | none |
| `list` | List | title and four rows, all with text; 160 x 152 | a record with fields | none |
| `diamond` | Diamond | one diamond; 120 x 120 | `flow-decision` | decision |
| `process` | Process | rectangle and two inner lines; 160 x 80 | `flow-step`, one that is defined elsewhere | step |
| `cylinder` | Cylinder | ellipse, two lines, curve; 120 x 140 | `database` | not "data", which is a parallelogram |
| `user` | User | ellipse, curve, line; 60 x 80 | `user` | none |
| `datastore` | Data store | a cylinder with two more rims; 120 x 140 | `database` | as the cylinder |
| `annotation` | Annotation | bracket line and stem line; 50 x 120 | `flow-note` | note |
| `bracket` | Bracket | one line; 40 x 120 | nothing | none |
| `parallel` | Parallel mode | two lines, three yellow diamonds (:37); 160 x 50 | steps that run side by side | none |
| `transfer` | Transfer arrow | one closed line of 8 points; 120 x 70 | nothing: a drawn arrow, not a connection | none |

Start and document have no Owl shape. Three shapes come with text (`container`, `hcontainer`, `list`), nine without.

**Recommended**
- **The twelve stay free shapes that carry data,** as design 14 asks ("each shape says what kind of part it is"). Every element of a shape gets `{ v: 1, role: "shape", owner, shape }`, so a part still says what it was after ungrouping. They are placed as Owl places them: `shapeParts`, `toSkeletons`, one shared `groupIds`, `index: null`, one `IMMEDIATELY` (`Owl: components/BoardCanvas.tsx:191-225`). They keep Excalidraw's handles and its style panel. They are not pieces, because a container, a lane, a list and a bracket are only useful when stretched, and a piece has one size (call 3).
- **The six flowchart parts stay entries of the catalogue and are drawn as pieces.** One rule then holds for everything the catalogue names. The body says what a part is and the drawing follows the body, so drawing them later with the text inside would change no saved board.
- **In the file,** `shapes` holds `id`, `name`, `means` (an entry's id or `null`) and other names. The geometry stays code. Rust can then name a shape for Claude without knowing how it is drawn.

**What this does to "Anything else" (design 8).** Three steps where the design has one:
1. A piece is described from its body.
2. A shape with a tag is named by it: "a cylinder (database) labelled orders". Its label is the text bound to any of its elements. An arrow attached to one of its elements is a connection to the shape.
3. Any other shape with text stays "a box labelled ...".

What limits step 2: text can be bound only to a rectangle, a diamond, an ellipse or an arrow (C:1761). An arrow can attach to the first three, to pictures and to free text, and not to lines (C:1755). So `bracket`, `annotation` and `transfer` take neither, a cylinder takes both only at its top ellipse of 120 x 30 (boardShapes.ts:102), and the nine shapes without text have no name until the learner gives one.

## 5. BOB's own icons

**To draw: 58.** One for each generic part (the table in section 2) and `icon-unknown`, a dashed rounded square. Drafts exist for nine: browser, gateway, service, worker, cylinder, bolt, queue, balancer, globe (mock:193-206; five of them in icons.ts:7-13). The mockup's `kafka` glyph (mock:203) imitates a logo and must not ship as BOB's own (call 7). Group types and Owl's shapes need no picture: their palette rows are inline SVG, where `currentColor` works. Owl has the twelve (`Owl: components/BoardCanvas.tsx:25-78`).

| | Value | Taken from |
|---|---|---|
| Source file | The glyph alone: `viewBox="0 0 24 24"`, strokes only, round caps and joins, drawn between 3 and 21 | mock:193-206 |
| Picture given to Excalidraw | `width="192" height="192" viewBox="0 0 48 48"` | icons.ts:5 |
| Tile | `<rect x="1" y="1" width="46" height="46" rx="11">` in the kind's colour: 184 of the 192 px, corners of 44 px | icons.ts:5, mock:131 |
| Glyph on the tile | `translate(9 9) scale(1.25)`: 30 of 48 units, 120 px of 192 (62%) | mock:132 |
| Stroke | White, 1.75 on the 24 grid: 2.2 of 48 units, 8.75 px of 192. The trial has 2.4 of 48, the mockup about 2.1 | icons.ts:5, mock:132 |
| On the canvas | 48 units (`PIECE.icon`, model.ts:41), so 4 px a unit: sharp up to 200% on a screen with two pixels a point | |
| Elements allowed | path, rect, circle, ellipse, line, polyline, polygon: part of the pack filter's list (icons.md:81), so one checker serves both | |

**Dark and light.** Two facts decide:
- A picture cannot be recoloured. Excalidraw loads the data URL into an `Image` (C:17999-18010), and the theme stays light (`src/canvas/Canvas.tsx:67`), so nothing filters it.
- A file id keeps its first picture for as long as the editor lives: `addMissingFiles` passes over an id it has (I:25909-25911).

So either the picture brings its own background and serves both looks, or there are two files and the icon's `fileId` changes with the look.

**Recommended: the tile, one picture for both looks,** for all of BOB's own icons. A tile colour serves both boards when its relative luminance is between 0.118 and 0.183: at least 3 to 1 against `#121212` (`src/canvas/scene.ts:6`), and at least 4.5 to 1 for the white glyph and against a white board (computed). The mockup's kind colours are inside (3.0 to 4.0 against the dark board); `#55525c` is not (2.45), and two of the trial's five are just outside (`#2b8a3e`: 4.37 for the glyph; `#6741d9`: 2.97 against the dark board). Colours to start from, all inside: edge `#5a6b7d`, entry `#6d4fd0`, compute `#3f63dc`, data `#2f7d46`, cache `#b0396f`, messaging `#9a6210`, processing `#a8501a`, observability `#23808a`, security `#8a4fa3`, flowchart `#6b6a66`.

**File ids for two looks,** for pictures that cannot serve both: a dark logo without a tile, and AWS's resource icons in 1d, which come as `_Dark` and `_Light` (icons.md:21).
- `icon-<name>` serves both looks. `icon-<name>_dark` and `icon-<name>_light` are a pair, and `_dark` is the one for the dark board, as in AWS's and Eraser's names. A pair is whole, and has no plain `icon-<name>` beside it.
- `<name>` has no `_`, so `_` only ever stands before the look. The id stays valid in the selector that the SVG export builds from it (`#image-<file id>`, C:17612, C:17624).
- An entry names the base. One function picks the file for a look. When the look changes, the icons of paired pictures get their other `fileId` in the same `updateScene` as the colours. `fileId` is a field of the element, so one undo takes both back.
- If bare line icons are wanted after all, each is still drawn once: the loader makes both data URLs by replacing the stroke colour.

## 6. Sizes

| What | Number | Size |
|---|---|---|
| Generic parts, the file of this note | 57 | 15.1 KB without spaces, 265 bytes an entry |
| Kubernetes parts | 41 (overview) | |
| Products | about 62 (overview) | |
| CNCF projects | 79 on `cncf.io/projects` today (41 graduated, 38 incubating). 14 are among the products, so about 65 more | |
| Cloud services | about 120 | |
| **All entries** | **about 345** | **about 65 KB** of JSON, if an entry of the other sources takes 170 bytes |
| BOB's own icons | 58 | about 23 KB. The trial's five are 300 to 410 bytes each |
| Simple Icons | 62 | 109 KB (icons.md:58), and a tile around each |
| Kubernetes icons | 41 | 0.2 to 0.6 MB as they come, 5 to 14 KB each (icons.md:47) |
| **All pictures in 1b** | **161** | **0.35 to 0.75 MB** of SVG text, a third more as base64 |

For scale: the page that 1a builds is 5.0 MB (`dist`), and its canvas part 1,078,723 bytes. Cloud services and most CNCF projects bring no picture in 1b. Excalidraw parses every SVG it is given, a board's first files too (I:25914-25926, I:25135). So give a board the icons its scene shows, in `opened` (`src/canvas/editor.ts:33`), and add one more when a piece is dropped or switched.

## TRAPS

1. **A catalogue under `crates/` goes stale in `npm run dev`.** The watcher ignores `**/crates/**` (`vite.config.ts:15`). Tried: after an edit Vite went on serving the old JSON, while a file outside the pattern was fresh. Narrow the pattern to `**/crates/**/src/**`, or keep the file elsewhere.
2. **A JSON import without `with { type: "json" }`** passes `tsc` and Vite, and fails in `npm run test:screen`.
3. **A JSON import types `kind` and `vendor` as `string`.** It cannot be assigned to a type of the ten ids. Pass it through one checking function, which the tests use too.
4. **`import.meta.glob` exists only under Vite.** Keep the module that loads the SVG files apart from search and from picking an icon, or Node cannot test those.
5. **Ids meet across the sources** unless vendor entries carry their prefix (section 1). Names meet anyway, so a row must show the vendor.
6. **Writing the fallback icon into the body.** A pack added later could then not bring the picture back. Only the icon element's `fileId` holds the outcome.
7. **Icons would be saved as board pictures.** `picturesInUse` returns every picture's file (`src/canvas/scene.ts:12-18`), `read_scene` counts every picture's `fileId` (`crates/bob-core/src/saving.rs:197-201`) and `add_files` stores what arrives (`saving.rs:316-340`). Both sides must pass over `icon-`.
8. **An icon added after a board has opened counts as an edit,** because the fingerprint counts files (`src/canvas/editor.ts:44`). Count only the other files.
9. **`btoa` fails on a character outside Latin-1** (the trial uses it, icons.ts:23), for example in a logo's `<title>`. Excalidraw needs base64 (C:24815-24817) with a width and a height (C:18060-18095). Encode the bytes.
10. **Owl's `toSkeletons` uses `customData` for `owlMiddle`,** and the canvas clears it after placing the text (`Owl: boardShapes.ts:206`, `components/BoardCanvas.tsx:214-215`). Set BOB's tag after that step.
11. **Shapes take the pen's colour,** and the pen is `#e6e6e6` at every open, whatever the board's colour (`src/canvas/editor.ts:17`). On a white board that is 1.25 to 1. The pen must follow the look, and shapes need a colour role.
12. **"Container" looks like a group and carries nothing. "Transfer arrow" looks like a connection and is a line.** Claude sees neither as what it looks like.
13. **Half an emoji in a label or a note.** `serde_json` refuses such a text where it reads it (`saving.rs:247-249`). Today Rust skips these fields. Reading `label` in step 2 must not fail the whole scene.

## DECISIONS NEEDED

1. **The file and how it travels:** `crates/bob-core/catalogue/catalogue.json`, `include_str!` in Rust, a Vite import in the screens, no command in 1b. *The icons must be known before the first paint, and both test suites read the one file.*
2. **`generic` in the body,** beside the design's fields: yes. *A piece whose entry is gone still shows the right generic icon and tells Claude what it is.*
3. **What `catalogue` means in the body:** the entry shown, generic part or technology, with `technology` as its name. *The design's list does not say; one id finds the entry, and the name outlives it.*
4. **Tiles or bare line icons:** tiles. *One picture serves both looks, and the mockup and the trial already draw them so.*
5. **Names of look pairs:** `_dark` and `_light`, only where a picture needs them. *No own icon does; AWS's resource icons in 1d do.*
6. **`log` renamed `event-log`:** yes. *It cannot be renamed once a board uses it.*
7. **The 11 added generic parts:** accept. *Entries of the other two files need them as their generic part.*
8. **Service mesh, delivery tools, network gateways:** wait for the other two files. *Add one when three or more entries carry the same `generic_missing`.*
9. **Vendor prefixes in ids:** yes. *`pubsub` is wanted twice.*
10. **Group type `zone`:** add. *"Two zones" is the commonest answer to "what if this fails".*
11. **Flowchart parts as pieces, Owl's twelve as free shapes with a tag:** yes. *One rule for the catalogue, and shapes must stretch.*
12. **Owl's two containers:** keep them, named "Titled box" and "Lane". *The overview promises twelve, and the names stop them passing for groups.*
13. **Technologies in the palette:** under their generic part and by search, not as rows of a section. *"Data" alone would have 13 generic parts and about 20 products.*
14. **A caption for the nine shapes that come without text:** add one free text to the group when placing. *Otherwise Claude gets "a cylinder" without a name.*

## UNCONFIRMED

- **How sharp a 192 px SVG is in Safari's engine** when zoomed in. Not run. Look at 200% in `BOB.app` and on the iPad.
- **Whether a changed `fileId` shows the grey box** (C:8858) until the picture is loaded. The refresh is held back to once in 500 ms (C:286, I:25374). Change the look of a board with a paired picture.
- **The counts of the other two files** (products, Kubernetes, cloud, CNCF), and with them the total of about 345 and the rows under each generic part. Their files settle it.
- **The cost of parsing 161 SVGs** if all were given at once. Not measured.
- **Whether `tauri dev` builds Rust again** when the JSON changes. Not run. Edit the file while `npm run app` runs.
- **The ten tile colours** were computed for contrast only, never looked at. Entry and security, messaging and processing may be too alike.
- **Eraser's icon picker inside its canvas, and which draw.io libraries are open at first:** not on the pages read.
