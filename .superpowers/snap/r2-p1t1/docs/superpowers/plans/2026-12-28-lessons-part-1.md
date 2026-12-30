# Lessons, part 1: The look and one lesson, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Boards look drawn by hand, and the learner can go through one whole lesson, ticket sales, from the needs to the wrap-up.

**Architecture:** A piece keeps its invisible body, which holds its data and its arrows. What shows of it is either its icon, as today, or a sketched outline with its name inside. The body says which. A lesson is one JSON file in the repo. Its drawings are made by the same code as the board's pieces, and shown as still pictures from Excalidraw's own export, not as a second editor. When a lesson is opened from a board, the board stays where it is underneath, so nothing of it can get lost.

**Tech Stack:** as before: React 19, TypeScript 7, Excalidraw 0.18.1, Rust 1.96, Tauri 2, `node --test`. No new crate and no new package.

**Spec:** [lessons](../specs/2026-12-27-lessons-design.md), sections 4, 5, 7, 9, 11 and 13, as far as part 1 of section 12 goes. [What the lessons cover](../specs/2026-12-27-lessons-topics.md), sections 5 to 8 and 11, for the lesson's content.

## What it looks like

Home:

```text
Challenges                                                             [Settings]
  Ticket sales       Hard     Sell the seats of a concert ...    [Learn] [Start]
  URL shortener      Medium   Turn long addresses into ...               [Start]
```

A lesson, at a step of chapter 4:

```text
| Back to my drawing   Ticket sales   1 2 3 (4) 5 6 7   High-level design          |
+--------------------------------+-------------------------------------------------+
| Step 3 of 10                   |                            Needs                |
| The buyer takes a seat         |                            [x] See an event     |
|                                |                            [ ] One seat, one    |
| New       ...                  |    the drawing                  owner           |
| Why       ...                  |                            [ ] 8 minutes to pay |
| Breaks    Two take one seat    |                                                 |
|                                |                                                 |
| 1 "Seat 4, for Mia"            |                                                 |
| 2 "Is it free?"                |                                                 |
| [ Where do the seats live? v ] |                      [Start from this drawing]  |
|        [Before]  [Next]        |                                [-]  [Fit]  [+]  |
+--------------------------------+-------------------------------------------------+
```

A hard part, after the guess. The marks were hidden until then:

```text
| Story, your turn, the sum      |  (Look, then write: Weak) (Lock: Good) (One write: Strong) |
| You said: "lock the seat"      |                                                 |
| How it works / What it costs / |     the drawing of the chosen way               |
| When it is right after all     |                                                 |
| Theory   Often heard           |-------------------------------------------------|
| [Freeze the buyer's program]   |  Two at once:  Ben starts [20 ms v]  later      |
|                                |  Will one or two be told yes?  [One] [Two]      |
```

## Calls to check while reading

Each was made for Lucas while planning. Say which you do not want.

1. **A lesson's drawing is a picture, not a canvas.** It can be made larger and moved, but nothing in it can be picked up. It looks the same, and your board and its Cmd+Z stay untouched behind it.
2. **New boards are white.** They were dark. "Dark board" still works, also with drawn pieces. Your old boards keep their colour and their icons.
3. **"Learn" shows only where a lesson exists:** for now at ticket sales, which is a new question and stands first in the list.
4. **"Solve this stage" stays for the questions that have no lesson yet,** also for your own. It goes for ticket sales. Else those questions would lose the only help they have.
5. **What a database keeps stands under it, not beside it.** Beside it, arrows from the side would run through the list.
6. **"What does Claude say to my guess?" comes in part 2.** Part 1 needs no Claude at all.
7. **Ten steps and four hard parts,** listed in Task 8. Four of the steps add no new part, only a better way to use one, and the lesson says why. Finding an event, for example, needs no search engine at this size.
8. **Eleven option cards,** one for each choice the lesson meets. They open in the lesson. On your own board they come in part 2.
9. **BOB remembers your place and your guesses in a lesson** on this Mac, also after quitting. "Begin again" forgets them.
10. **The texts of the lesson are not in this plan,** or it would give the answers away before you have guessed.

## Review Focus

What is most likely to hurt someone using this, and what the design does not spell out. Each is pinned in the task named.

1. **A key pressed in a lesson changes the board behind it:** Delete, Cmd+Z, Cmd+V, or Undo in the Edit menu. The board must not hear any of them. (Task 7)
2. **The lettering is not there yet when a name is measured.** Names would be cut or stick out. BOB waits for it, and measures again if it came too late. (Task 2)
3. **An old board, a copy between an old and a new board, and Cmd+Z after switching.** No piece ends half icon and half drawing. (Task 2)
4. **A long name, a name without a space, or other letters,** such as Japanese. The outline grows, and the words stay inside. (Task 1)
5. **The smallest window, 960 by 600.** The lesson's names are at least 11 pixels high, and the drawing scrolls instead of shrinking further. (Task 5)

## Global Constraints

- No git command. Nothing is installed, downloaded or published. `cargo` runs with `--offline`. Never `cargo clean`. The `TAO` folder and the learner's own folders are read-only.
- **The real `claude` is never started by whoever builds this.** Part 1 sends no new request to Claude.
- Drawn: roughness 1, no fill, font family 8 ("Comic Shanns"), names 16, small words 12. Icons: roughness 0, family 2, names 14, as today. Every text size is even.
- Colours have a meaning: one for new, one for what breaks. Each also has a word or a sign. All else is in the board's ink.
- A lesson's drawing is at most 900 by 620 on the board's measure, has at most 12 pieces, and each step adds at most two, or none and says why. Only the first step may have three.
- Own words only. No sentence, table, drawing or order of a page from a site, course, video or book. Test: no run of eight equal words. No names of real employers or customers.
- Each claim about a product has its maker's page and the date it was read.
- No emojis. Plain, short English, for a beginner who reads it as a second language.
- `unsafe_code = "forbid"`. No `unwrap`, `expect` or `panic!` outside tests. Nothing newer than Safari 16.4.
- Files tested by Node end in `.ts`, import with `.ts`, and never import Excalidraw's values or React.
- Files are written with the file tools, not by the shell. Real keys are pressed only by the silent test program in `.superpowers/sdd/2026-12-24-step-2-claude/bin/`: a refused key must not make the Mac beep.
- A test is written first and seen failing. "Every check" is `npm run check`: exit 0, and no fewer tests than before (937 screen, 460 Rust). Each task ends with every check and one line in `.claude/progress.log`.

## Files

```text
src/pieces/outline.ts        the shapes: which one a piece has, its size, its lines
src/pieces/style.ts          drawn or icons: whose word counts, and what a switch changes
src/canvas/lettering.ts      waits for the lettering
lessons/ticket-sales.json    the lesson
src/lesson/lesson.ts         what a lesson is, and what is wrong with one
src/lesson/drawing.ts        the drawing of a step or a way, from the lesson
src/lesson/twoAtOnce.ts      the model, worked out
src/lesson/going.ts          where the learner is, what they guessed, what shows by now
src/lesson/keys.ts           keeps keys from the board behind a lesson
src/lesson/{Lesson,Picture,Step,Hard,Card,Model,Practice}.tsx
src/styles/lesson.css
src/bench/lesson.ts, drawn.ts    their scenarios
crates/bob-core/challenges/ticket-sales.json
```

Tasks 1 to 3 are the look. Tasks 4 to 7 are the lesson screen, built with a small sample lesson. Task 8 writes the real one and needs only Task 4, so it can run beside 5 to 7.

---

### Task 1: The shapes

**Files:**
- Create: `src/pieces/outline.ts`; Test: `tests/screen/outline.test.mjs`
- Modify: `src/pieces/piece.ts`, `src/pieces/bob.ts`, `src/canvas/elements.ts` (`measure`); Test: `tests/screen/piece.test.mjs`

**Interfaces:**
- Produces:

```ts
// bob.ts. Without `shown` a body is one from before, and shows its icon. `alone`: it was chosen for this piece only.
type Shown = "drawn" | "icon";
type Body = { /* as today */ shown?: Shown; alone?: true; details?: string[] };
type Part = { v: 1; role: "icon" | "caption" | "outline" | "small"; owner: string };

// outline.ts
type Form = "person" | "box" | "dashed" | "cylinder" | "tube";
function formOf(of: { catalogue: string; kind: string; generic: string | null }): Form;
/** The product or the type, unless the name says it already. */
function smallLine(body: Body): string;
/** The line of an outline in one stroke, counted from the corner of its box. Null for a box, which is a rectangle. */
function strokeOf(form: Form, size: Size): Point[] | null;

// piece.ts
type Measure = (words: string, font: number, family?: number) => Size;   // family 2 when left out
const DRAWN = { family: 8, name: 16, small: 12, wrap: 18, lines: 3, pad: 12, least: { width: 120, height: 56 }, cap: 10 };
type Layout = { body: Size; outline: Place; name: Place; small: Place | null };   // places are inside the body
function layoutOf(body: Body, measure: Measure): Layout;   // for both ways to show a piece
function sizeOf(body: Body, measure: Measure): Size;       // takes the place of `sizeNamed`
```

- `pieceSkeletons` takes `shown` and `details`, and gives outline, caption, small words and body when drawn. `y` stays the middle of the icon for an icon, and is the middle of the outline when drawn.
- A person is laid out as an icon piece is: the figure 48 high, the name under it.

- [ ] **Step 1: Try one stroke.** On the bench, draw a cylinder, a tube with three compartments and a stick figure each as **one** Excalidraw `line` without roundness, 12 points to a half ellipse, going back over itself where it must. Look at them at zoom 1 and 0.7. If the double lines of a sketch look dirty, take 8 points, and then roughness 0.5 for these three. Write the result in the ledger. This settles the constants below, not the interfaces.
- [ ] **Step 2: Write the failing tests**

```js
test("the shape tells the type", () => {
  const form = (id) => { const e = entry(id); return formOf({ catalogue: e.id, kind: e.kind, generic: e.generic }); };
  assert.deepEqual(["user", "service", "worker", "api-gateway", "postgresql", "redis", "object-storage", "kafka", "queue", "stripe", "dns"].map(form),
    ["person", "box", "box", "box", "cylinder", "cylinder", "cylinder", "tube", "tube", "dashed", "box"]);
});
test("the product stands under the name, and once when both are the same", () => {
  assert.equal(smallLine(body({ catalogue: "postgresql", technology: "PostgreSQL", label: "Seats" })), "PostgreSQL");
  assert.equal(smallLine(body({ catalogue: "postgresql", technology: "PostgreSQL", label: "PostgreSQL" })), "");
  assert.equal(smallLine(body({ catalogue: "metrics", technology: null, label: "Sales watch" })), entry("metrics").name);
});
for (const label of ["Seats", "Booking service for all events of the year", "Averyveryverylongwordwithoutanyspace", "\u4e88\u7d04\u30b5\u30fc\u30d3\u30b9"])
  for (const catalogue of ["service", "postgresql", "kafka", "stripe", "user"])
    test(`the words of ${label} lie inside ${catalogue}, and apart`, () => {
      const { body: size, outline, name, small } = layoutOf(body({ catalogue, label }), measured);
      for (const words of [name, small].filter(Boolean)) assert.ok(isInside(words, { x: 0, y: 0, ...size }));
      if (catalogue !== "user") assert.ok(isInside(name, outline));
      if (small) assert.ok(small.y >= name.y + name.height);
      assert.equal(size.width % 2, 0);
    });
test("a stroke fills its box exactly", () => {
  for (const form of ["person", "cylinder", "tube"]) assert.deepEqual(boundsOf(strokeOf(form, { width: 140, height: 80 })), { x: 0, y: 0, width: 140, height: 80 });
});
test("a body from before is laid out as it was", () => {
  assert.deepEqual(sizeOf(body({ label: "Link cache" }), measured), { width: 70, height: 72 });
});
```

- [ ] **Step 3: Run them.** `node --test tests/screen/outline.test.mjs`. Expected: FAIL, no such module.
- [ ] **Step 4: Implement** the functions above. The name inside a cylinder keeps off its upper ellipse by `2 * cap`. In a tube the compartments are at its right end, and the name stands left of them. Dashed is a rectangle with `strokeStyle: "dashed"`. An outline's `seed` is worked out from its owner, so the same piece is always sketched the same way.
- [ ] **Step 5: Every check.** The old tests of pieces pass unchanged, but for `sizeNamed`'s new name.

---

### Task 2: Boards that look drawn

**Files:**
- Create: `src/pieces/style.ts`, `src/canvas/lettering.ts`, `src/bench/drawn.ts`; Test: `tests/screen/style.test.mjs`
- Modify: `src/pieces/{tidy,check,ink,group,shapes,proposed,propose,nesting,attach,icons}.ts`, `src/canvas/{elements,editor,bob,floating,linking,scene,proposing}.ts`, `src/canvas/{Preview,BarButtons}.tsx`, `src/board/BoardScreen.tsx`, `src/styles/board.css`, `crates/bob-core/src/saving.rs`; Test: `tidy.test.mjs`, `look.test.mjs`

**Interfaces:**
- Consumes: `layoutOf`, `sizeOf`, `strokeOf`, `formOf`.
- Produces:

```ts
// style.ts
/** That of the hindmost body that did not choose alone. A body from before counts as "icon". `empty` is for a board without one. */
function styleOf(all: readonly El[], empty: Shown): Shown;
/** The font and roughness that `to` wants. A value that neither look gives was picked by hand, and stays. */
function styled(to: Shown, e: El): Partial<El>;
// Around, for `tidy` and `wrongs`, gains `empty: Shown`.
// bob.ts
bob.show(to: Shown): void;                      // the whole board, one undo step
bob.showAlone(owner: string, to: Shown): void;  // one piece, one undo step
bob.view().style: Shown;
// lettering.ts
function lettering(): Promise<void>;            // never fails, and takes at most 3 seconds
```

- [ ] **Step 1: Write the failing tests**

```js
test("the hindmost piece that did not choose alone says how a board looks", () => {
  assert.equal(styleOf([], "drawn"), "drawn");
  assert.equal(styleOf(piece("old", 0, 0), "drawn"), "icon");
  assert.equal(styleOf([...drawn("a", 0, 0, { shown: "icon", alone: true }), ...drawn("b", 200, 0)], "icon"), "drawn");
});
test("a piece that comes from the other look takes the look of the board", () => {
  const all = applied(tidy([...drawn("a", 0, 0), ...piece("b", 300, 0)], AROUND));
  assert.equal(bodyOf(all, "b").shown, "drawn");
  assert.deepEqual(partsOf(all, "b"), ["body", "caption", "outline", "small"]);
  assert.deepEqual(wrongs(all, AROUND), []);
});
test("there and back leaves a board as it was", () => {
  const before = [...piece("a", 0, 0), ...piece("b", 300, 0), arrow("x", "a-body", "b-body"), ...group("g", -50, -50, 600, 300)];
  assert.deepEqual(plainOf(switched(switched(before, "drawn"), "icon")), plainOf(before));
});
test("a switch keeps every piece's middle, and its arrows on its edges", () => { /* middle of the icon = middle of the outline; no wrongs */ });
test("a colour, a font or a line that was picked by hand stays", () => {
  assert.deepEqual(styled("drawn", { ...shape("s", 0, 0, 9, 9), roughness: 2 }), {});
});
```

And in Rust, in `saving.rs`: `a_drawn_piece_counts_as_one_element`, with a body, an outline, a caption and small words, gives 1.

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement the rules.** `tidyPiece` makes the parts that the body's `shown` asks for and erases those of the other look. `outline` and `small` join `HELPER_ROLES`. All that BOB makes takes the board's style: groups, tags, arrows, words on arrows, the twelve shapes and the pen. Every use of `PIECE.icon`, `PIECE.font` and `PIECE.family` outside `piece.ts` goes through `layoutOf`; `grep -rn "PIECE\." src` shows which are left, and each has a reason in the report.
- [ ] **Step 4: Implement the lettering.** Excalidraw adds a font to the page only when it draws or exports with it. So `lettering()` exports one letter in family 8 with `exportToSvg`, waits for `document.fonts.load('16px "Comic Shanns"')`, and gives up after 3 seconds. The board screen waits for it before a canvas opens, together with the packs. When it comes later than that, the open board is measured again, outside undo.
- [ ] **Step 5: The buttons.** "Drawn" and "Icons" as two joined buttons beside "Dark board", as `VIEWS` in the stage bar. In the bar of a selected piece, "Show icon" or "Draw it". A new board, and one never drawn on, is white and drawn (`LOOKS.light.canvas` for `DARK`). A preview of Claude's proposal shows the outline when the board is drawn.
- [ ] **Step 6: Scenarios** `drawn`, `switch`, `alone`, `mixed` (copy from an old board) and `late` (the lettering comes after 4 seconds). Each ends with `bench.wrong()` empty. `switch` presses Cmd+Z once and has the board of before.
- [ ] **Step 7: Every check,** and all scenarios from before. Those that measure an icon open their board with icons. Look at a drawn board with 12 pieces, light and dark, at zoom 1 and 0.7, and put the pictures beside the report.

---

### Task 3: Duties, what is kept, and Redis as a store

**Files:**
- Modify: `src/pieces/{bob,piece,marks,design}.ts`, `src/canvas/{BarButtons,BarWindow,SelectionBar}.tsx`, `src/canvas/bob.ts`, `src/api/types.ts`, `crates/bob-core/src/design.rs`, `tests/contract/samples.ts`, `catalogue/catalogue.json`, `src/catalogue/catalogue.ts`
- Create: `src/canvas/Details.tsx`; Test: `piece.test.mjs`, `design.test.mjs`, `catalogue.test.mjs`

**Interfaces:**
- Produces: `cleanDetails(typed: string): string[]`: one line each, at most 3 in a box and a tube, 6 under a cylinder, each at most 40 characters, empty ones out. `bob.detail(owner, details)`, one undo step. `Design["pieces"][n].details: string[]`, and in Rust `pub details: Vec<String>` with `#[serde(default)]`. A catalogue entry may have `"also": ["key-value"]`; `typesOf(entry): string[]` gives its generic and those.

- [ ] **Step 1: Write the failing tests**

```js
test("details are cleaned, and a box has three at most", () => {
  assert.deepEqual(cleanDetails("  take a seat \n\n pay\nsend\nmore", "box"), ["take a seat", "pay", "send"]);
});
test("a list makes a drawn piece higher and keeps the middle of its outline", () => { /* cylinder: list under the outline; box: inside it */ });
test("an icon shows no details, and keeps them", () => { /* switch there and back: same details */ });
test("Redis is a cache and a key-value store, and still stands under Cache", () => {
  assert.deepEqual(typesOf(entry("redis")), ["cache", "key-value"]);
  assert.equal(entry("redis").kind, "cache");
});
```

```rust
#[test]
fn what_a_piece_does_is_told_to_claude() {
    let mut service = piece("p1", "Booking");
    service.details = vec!["take a seat".into(), "pay".into()];
    // the line ends with: , does or keeps: "take a seat", "pay"
}
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** In the bar of a selected piece, a window like "Note", with one line for each: "Duties" for a box, "Keeps" for a cylinder, a tube and storage. Not for a person. The details follow the rules for a note where Claude reads them: quoted, and within the limits of a label.
- [ ] **Step 4:** `npm run contract`, look at what changed in the samples, then every check.

---

### Task 4: What a lesson is

**Files:**
- Create: `src/lesson/lesson.ts`, `src/lesson/drawing.ts`, `src/lesson/twoAtOnce.ts`, `tests/screen/help/lesson.mjs` (a small sample with all seven chapters, one hard part, one card); Test: `lesson.test.mjs`, `lessonDrawing.test.mjs`, `twoAtOnce.test.mjs`

**Interfaces:**
- Consumes: `sizeOf`, `pieceSkeletons`, `waysOf`, `Step` from `propose.ts`, `typesOf`.
- Produces:

```ts
type PieceAt = { key: string; entry: string; name: string; x: number; y: number; details?: string[]; later?: string };  // later: the id of a hard part
type Joint = { from: string; to: string; says: string; later?: true };                                              // later: dashed
type Sketch = { pieces: PieceAt[]; joints: Joint[]; breaks?: string[] };                                             // keys that break
type Growth = { add?: PieceAt[]; join?: Joint[]; part?: { from: string; to: string }[]; settles?: string[] };        // settles: "later" marks that go
type Told = { from: string; to: string; says: string };                                                              // one stop of a request

type SumLine = { says: string; work: string; is: number; unit: string };   // work: "1000000 / 500"
type Sum = { title: string; lines: SumLine[]; settles: string };
type StepOf = { id: string; title: string; grows: Growth; isNew: string; why: string; breaks: string; path: Told[]; meets: string[]; loses?: string[]; cards: string[] };
type Way = { id: string; name: string; mark: "weak" | "good" | "strong"; sketch: Sketch; how: string; costs: string; rightWhen: string };
type Press = { button: string; asks: string; sketch: Sketch; works: string[]; fails: string[] };
type Hard = { id: string; title: string; story: string[]; yourTurn: string; sum?: Sum; ways: Way[]; presses: Press[]; model?: "two-at-once";
  theory: string; heard?: { says: string; right: string }; remember: string; again: string[]; interview: string; step: StepOf };
type Option = { type: string; fit: "fits" | "price" | "no"; why: string; take: string[]; leave?: { product: string; why: string }; sketch?: Sketch };
type Card = { id: string; choice: number; job: string; decides: string[]; options: Option[]; switchWhen: string; interview: string; sources: Source[] };
type Source = { says: string; page: string; read: string };                                                          // read: "2026-12-29"
type Part = { is: "words"; title: string; lines: string[] } | { is: "sum"; sum: Sum } | { is: "card"; card: string } | { is: "calls"; lines: { call: string; says: string }[] }
  | { is: "step"; step: StepOf } | { is: "hard"; hard: Hard } | { is: "needs" } | { is: "levels"; middle: string[]; senior: string[]; leading: string[] }
  | { is: "practice"; sayings: string[]; sums: { asks: string; sum: Sum }[] };
type Lesson = { v: 1; id: string; title: string; needs: { id: string; says: string }[]; chapters: Part[][]; cards: Card[] };

function wrongIn(lesson: unknown): string[];                               // in words, with the place; empty when all is well
function stepsOf(lesson: Lesson): StepOf[];                                // in their order, with those of the hard parts
function sketchAt(lesson: Lesson, step: string): Sketch;                   // all that grew until then, with that step
function needsAt(lesson: Lesson, step: string): Set<string>;               // met by then, without those lost again
// drawing.ts
type Drawing = { elements: Skeleton[]; box: Place; places: Map<string, Place>; ways: Map<string, readonly Point[]> };   // places by key, ways by "from to"
function drawingOf(sketch: Sketch, measure: Measure): Drawing;             // always drawn, dark on white
function asSteps(sketch: Sketch): Step[];                                  // for the learner's board
// twoAtOnce.ts
type Way2 = "two-steps" | "one-step";
type Run = { events: { at: number; who: "Ana" | "Ben"; does: "looks" | "writes" | "told"; says: string }[]; owners: string[] };
function run(later: number, way: Way2): Run;                               // Ana starts at 0; a write comes 40 after its look
```

- [ ] **Step 1: Write the failing tests** for the model. In one step nobody looks first: a write says itself whether the seat was free.

```js
test("whoever looks inside the gap is told yes as well", () => {
  for (const later of [10, 20, 30]) assert.deepEqual(run(later, "two-steps").owners, ["Ana", "Ben"]);
  for (const later of [50, 60]) assert.deepEqual(run(later, "two-steps").owners, ["Ana"]);
  for (const later of [10, 20, 30, 50, 60]) assert.deepEqual(run(later, "one-step").owners, ["Ana"]);
});
test("the same setting always gives the same run, in the order of time", () => {
  assert.deepEqual(run(20, "two-steps"), run(20, "two-steps"));
  assert.deepEqual(run(20, "two-steps").events.map(({ at, who, does }) => `${at} ${who} ${does}`),
    ["0 Ana looks", "20 Ben looks", "40 Ana writes", "40 Ana told", "60 Ben writes", "60 Ben told"]);
});
```

- [ ] **Step 2: Write the failing tests** for what is wrong in a lesson. Each takes the sample, spoils one thing, and expects one sentence that names the place: not seven chapters; a joint to a key that is not there; two joints from the same part to the same other one, which would share a place (their words go on one arrow); an unknown catalogue entry; a product under "take" that is not in the catalogue, or is not of that type (`typesOf`); a need that no step meets; a step after the first with three new pieces; a "later" mark that no hard part settles; ways without a weak one, or more than four; a `work` whose result is not `is` (within half a unit of its last digit); a card that no step, chapter or hard part opens; a source without `https://` or date; a text over its limit (title 80, story line 300, other lines 400, words on an arrow 40).
- [ ] **Step 3: Write the failing tests** for the drawings:

```js
for (const { what, sketch } of everySketch(SAMPLE)) test(`${what} can be drawn`, () => {
  const { box, places, ways } = drawingOf(sketch, measured);
  assert.ok(box.width <= 900 && box.height <= 620);
  assert.equal(ways.size, sketch.joints.length);
  assert.deepEqual(overlapping([...places.values()], 16), []);          // 16 between two pieces at least
  assert.deepEqual(throughOthers(ways, places), []);                     // no arrow through a piece that it does not join
});
test("a piece does not move from step to step", () => { /* same place for a key in all steps */ });
```

- [ ] **Step 4: Run them.** Expected: FAIL.
- [ ] **Step 5: Implement.** The arrows come from `waysOf` with `asSteps(sketch)` on an empty board, so they lie as they will on the learner's own. `work` is numbers, `+ - * / ( ) ^` and nothing else: a small reader of its own, no `eval`. `wrongIn` tells every fault, not the first.
- [ ] **Step 6: Every check.**

---

### Task 5: The lesson screen

**Files:**
- Create: `src/lesson/{Lesson,Picture,Step,Card}.tsx`, `src/lesson/going.ts`, `src/styles/lesson.css`, `src/bench/lesson.ts`; Test: `going.test.mjs`
- Modify: `src/App.tsx`, `src/home/Challenges.tsx`, `src/home/Home.tsx`

**Interfaces:**
- Consumes: all of Task 4.
- Produces:

```ts
// going.ts, kept in localStorage under "bob.lesson"; what cannot be read counts as nothing
type Going = { at: [chapter: number, part: number]; guesses: Record<string, string>; seen: string[] };   // seen: hard parts whose marks show
function goingIn(id: string): { get(): Going; watch(f: () => void): () => void; go(chapter: number, part: number): void; guess(of: string, text: string): void; show(hard: string): void; again(): void };
const LESSONS: Readonly<Record<string, () => Promise<Lesson>>>;   // by the id of its question
// Lesson.tsx
<LessonScreen id chapter? guess? onBack back="Boards" | "Back to my drawing" onStart? onCopy? />
```

- `<Picture sketch marks />` exports with `exportToSvg({ skipInliningFonts: true, exportPadding: 24 })` after `lettering()`, and lays the marks over it in percent of the picture: new, breaks, later, and the numbers of a path at a quarter of each arrow. A mark is a word or a sign with its colour.

- [ ] **Step 1: Write the failing tests** for `going`: the place and guesses are there again; a place that the lesson does not have is its beginning; damaged storage, and storage that refuses, do no harm; `again()` forgets all.
- [ ] **Step 2: Implement `going.ts`,** and see them pass.
- [ ] **Step 3: The picture.** It fits the width at first, but never smaller than 0.7 of the board's measure: then it scrolls. "-", "Fit" and "+" go from 0.7 to 2. The drawing that shows stays until the next one is ready, so it does not flash. Its text for a screen reader is a list: each piece with its product, each arrow with what it says.
- [ ] **Step 4: The screen.** Words at the left, 38 percent and at least 340 wide. The drawing at the right with the needs over its upper right corner; under 1,100 wide the needs stand above the words, in one row that opens. The page is light while a lesson shows, also over a dark board, and has its own look back afterwards. Chapters as the numbers of the stage bar. "Before" and "Next" go through all parts, and the arrow keys left and right too, when no field has the focus. A part without a drawing keeps the last one. Pressing a "later" mark says which hard part settles it.
- [ ] **Step 5: The cards.** Closed they are one line, the job. Open: what decides, a row for each option with **Fits**, **Works, at a price** or **Not here** in words, "Take", "Leave", "When I would switch", "To say", and the sources with their dates. An address is shown and can be copied, but BOB opens nothing.
- [ ] **Step 6: "Learn" on Home,** before "Start", only for an id in `LESSONS`. The app gets a third screen. The way back is "Boards", and "Start this question" stands at the end of the lesson.
- [ ] **Step 7: Scenarios** `lesson` (all parts of the sample, forward and back, no error in the console) and `small` (960 by 600: names at least 11 pixels high, nothing cut, nothing under another thing). Every check.

---

### Task 6: The hard part

**Files:**
- Create: `src/lesson/{Hard,Model,Practice}.tsx`; Modify: `src/lesson/Step.tsx`, `src/styles/lesson.css`, `src/bench/lesson.ts`; Test: `going.test.mjs`

**Interfaces:**
- Consumes: `Hard`, `run`, `Going`. Produces: `shows(hard, going): { marks: boolean; ways: boolean; theory: boolean }` in `going.ts`.

- [ ] **Step 1: Write the failing test:** before a guess, or "Go on without", nothing of the ways, their marks, the theory or the presses is on the page, not even for a screen reader. After it everything is, also after quitting. An empty guess does not count as one.
- [ ] **Step 2: Implement** the order: story, "Your turn" with one line and "Go on without", then "You said", the sum, the ways, the theory, "One often hears", the presses, the step that repairs the drawing.
- [ ] **Step 3: The ways** are buttons above the drawing, each with its name and its mark in words. The drawing changes in place, and what breaks is marked in it.
- [ ] **Step 4: The presses.** The button, then the question "What still works?" with "Show me". Then two lists: works, does not. The drawing shows what broke.
- [ ] **Step 5: The model.** The learner picks how much later Ben starts: 10, 20, 30, 50 or 60 thousandths of a second. "Run" stays off until they said "One" or "Two". Then two dots move, 40 units of time shown in 2 seconds, or "Next moment" goes from event to event. Under it stands who was told yes, and whether the learner was right. Then "The same with one write". With `prefers-reduced-motion` only "Next moment" is there.
- [ ] **Step 6: The last chapter.** The needs once more, each with the step that met it. What a middle, senior and leading engineer would say. The learner's guesses beside the strong way of each hard part. The sayings, only when every hard part was seen, and otherwise a line that says which is missing. Three sums with folded answers.
- [ ] **Step 7: Scenarios** `hard` (with a guess, and without), `twice` (the model in all five settings: the page says what `run` says), `still` (reduced motion). Every check.

---

### Task 7: From the board and back

**Files:**
- Modify: `crates/bob-core/src/challenge/attempts.rs`, `src-tauri/src/commands/challenges.rs`, `src/api/types.ts`, `tests/contract/samples.ts`
- Create: `src/lesson/keys.ts`; Modify: `src/board/{BoardScreen,Workspace}.tsx`, `src/canvas/{Canvas.tsx,bob.ts,proposing.ts}`, `src/challenge/StageBar.tsx`, `src/chat/Guess.tsx`, `src/bench/{lesson,solve}.ts`; Test: `lessonKeys.test.mjs`

**Interfaces:**
- Consumes: `LessonScreen`, `asSteps`, `applied`, `isEmpty`.
- Produces: `Attempt` gains `question`, the id of its question, in Rust, in the command and in the screen's type. The library has kept it since step 5, so there is no migration. Also `holdKeys(): () => void`; `isHeld(): boolean`; `bob.draw(steps: readonly Step[]): boolean`, one undo step, and false on a board that is not empty. `Step`'s "add" gains `details?: string[]`.

- [ ] **Step 1: Try it first.** With a throwaway button, lay a full-size layer over the board and make the board `inert` and `visibility: hidden`. Draw, type half a name, start an answer of the stand-in, open the layer, wait, close it. Cmd+Z must still go back through the drawing. Excalidraw must not have measured itself as empty. If it has, the board keeps `visibility: visible` under an opaque layer. The result goes in the ledger.
- [ ] **Step 2: Write the failing test** for the keys: while `holdKeys()` is on, a `keydown`, `keyup`, `cut`, `copy` or `paste` event that reaches the body goes no further to the document, and `isHeld()` is true. After its end all go through.
- [ ] **Step 3: Implement.** Excalidraw listens on the document, and the page's own React root lies below the body, so the lesson still hears its keys. `Canvas.tsx` listens on the window before that: each of its listeners returns at once while `isHeld()`. In a field of the lesson, the Edit menu's Undo is for the words. Elsewhere in the lesson it does nothing.
- [ ] **Step 4: The id of the question.** A Rust test first: `an_attempt_names_its_question`, also when that question was removed since. Then `npm run contract`.
- [ ] **Step 5: "Teach me this stage"** stands in the stage bar in place of "Solve this stage" when `question` is in `LESSONS`. It asks for a guess with the same line as now, ends what is being typed on the board, and opens that chapter. The guess stands at the end of the chapter: "Before, you said". The board screen stays mounted under the lesson. So the answer that comes, the words half typed in chat and document, the saver, and leaving the app work as before. A question about leaving shows over the lesson.
- [ ] **Step 6: "Start from this drawing"** under the drawing of a step, only in a lesson that was opened from a board. On an empty board it goes back and draws it there, with real pieces and arrows. On another it is off, and says: "Your board has a drawing already."
- [ ] **Step 7: Scenarios**
  - `behind`: with a piece selected, open the lesson and press Delete, Backspace, Cmd+Z, Cmd+D, Cmd+A, Cmd+X, Cmd+V, v, r and the arrow keys, and choose Undo in the menu. The board's elements are the same objects as before.
  - `return`: draw three things, half a text in the chat, half an answer in the document, an answer on its way. Go and come back: all there, the answer whole, and three times Cmd+Z empties the board.
  - `copy`: the drawing of a step lies on the empty board where the lesson had it, `bench.wrong()` is empty, and one Cmd+Z empties it.
- [ ] **Step 8: Every check,** and all scenarios of the guided questions again: "Solve this stage" still works for the other questions.

---

### Task 8: The question and the lesson "Ticket sales"

**Files:**
- Create: `crates/bob-core/challenges/ticket-sales.json`, `lessons/ticket-sales.json`; Test: `tests/screen/lessons.test.mjs`
- Modify: `crates/bob-core/src/challenge.rs` (`FILES`, first place, and the test of the ids), `src/lesson/going.ts` (`LESSONS`), `src/bench/questions.ts`

**Interfaces:**
- Consumes: Task 4. Whoever writes uses the skill `bob-write-lesson` and these sources: topics sections 5, 6, 7, 8 and 11; the draft `.superpowers/sdd/2026-12-26-step-5-guided-questions/drafts/ticket-sales-one-seat-one-owner.md`; the learner's own cases 19 and 23.

**What is decided:**

The needs, and the numbers that all sums use:

| Need | With its number |
|---|---|
| See an event and find one | An answer in half a second, 100,000 events |
| One seat, one owner | Never sold twice |
| Time to pay | A chosen seat is kept for 8 minutes |
| Paid means ticket | Each payment gives one booking, also when the news comes twice |
| A fair opening | A million people come, 500 are let in each second, and each sees their place |
| A true seat map | At most 2 seconds behind |

The ten steps:

| Step | Chapter | New | Then it breaks at |
|---|---|---|---|
| 1 See an event | 4 | Buyer, Booking service, Database | Nobody can find an event |
| 2 Find one | 4 | Nothing: an index in the database is enough for 100,000 events | Looking is not buying |
| 3 Take a seat | 4 | An arrow: look, then write | "Later": two take one seat |
| 4 Pay | 4 | Payment company, with its news back | "Later": the buyer who never pays |
| 5 One owner | 5 | Nothing: one write with a condition | The seat stays taken for ever |
| 6 A hold that ends | 5 | Nothing: an end time beside the seat, judged when somebody writes | A million people come at ten |
| 7 The opening | 5 | Waiting room | All of them reload the seat map |
| 8 A true map | 5 | Cache, Live line | The ticket mail is slow, and the buyer waits for it |
| 9 News of a sale | 6 | Queue, Ticket worker; the news is saved with the sale | One server and one database |
| 10 It goes on | 6 | Load balancer, Second database | What the lesson leaves out, said aloud |

The four hard parts are steps 5 to 8. The model "Two at once" belongs to the first. The presses:

- One owner: freeze the buyer's program.
- The hold: it runs out while the program sleeps, the seat goes to somebody else, and the program wakes up. And: send a false "paid".
- The opening: open without the waiting room.
- The map: stop what feeds it.

The eleven cards, by the numbers of the list: 1 where the sold seats live, 7 how an event is found, 14 how strict it must be, 5 where the hold lives, 20 how a hold ends on time, 21 what happens to the many at the opening, 2 what answers the same read again, 3 how the page hears of a seat, 24 how the cache hears of a change, 19 how a sale and its news stay together, 18 one service or several.

- [ ] **Step 1: Write the failing test.** For every lesson in `LESSONS`: `wrongIn` gives nothing, every sketch passes the tests of Task 4 with real letter widths, its id is one of the questions, the ten steps have the titles above, and each number in the model's sentences is one that `run` gives. In Rust, the ids are `ticket-sales`, `url-shortener`, `news-feed`, `chat-system`.
- [ ] **Step 2: The question.** Its marking guide in the form and limits of the three others, with 4 deep dives that are the four hard parts.
- [ ] **Step 3: Collect the facts first.** A list of every claim about a product that the cards need, each with its maker's page, read that day. What no maker's page says is not claimed.
- [ ] **Step 4: Write chapters 1 to 4,** then 5, then 6 and 7, and run the test after each.
- [ ] **Step 5: A fresh reader,** who did not write it, opens each address, works each sum again, and looks for: a repair before "Your turn", "never" or "always" said of a product, a number that differs between two places, a long sentence. A program looks for runs of eight equal words against the texts in the scratchpad, when they are still there. The faults go back to the writer.
- [ ] **Step 6: Every check.**

---

### Task 9: The whole of it, and Lucas's try

**Files:**
- Modify: `README.md`, `docs/superpowers/specs/2026-12-27-lessons-design.md` (what was built otherwise)

- [ ] **Step 1: Every check, and every scenario,** in one run.
- [ ] **Step 2: A review of all tasks together** by a fresh reader: the Review Focus above, and sections 4, 5, 7 and 13 of the design, line by line.
- [ ] **Step 3: Look at every step, way and card of the lesson** at 1320 by 840 and at 960 by 600, light, and the board in dark. Drawings that are hard to read are placed anew.
- [ ] **Step 4: Build BOB Dev** and check that it opens, with a copy of a library from before: old boards look as they did.
- [ ] **Step 5: Lucas tries it.** Ask before replacing the BOB Dev that is there. What to try: a new board drawn, "Icons" and back, an old board, the whole lesson from Home, "Teach me this stage" in the middle of a drawing, Cmd+Z after coming back, the smallest window.
- [ ] **Step 6: Decide with Lucas** whether "Two at once" was worth its work. The other 23 models wait for that.

## Left for the next parts

- Part 2: judging with marks, "Options" and "For my design" on the learner's board, the general cards, "What does Claude say to my guess?", and a new stand-in that answers about what is really on the board.
- Part 3: recap and cards that come back. It moves places and guesses from this Mac's small storage into the library, so that they are in its copies too.
