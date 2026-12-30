> **Notes for step 1b: The uncertain mechanisms, run in a browser.** Written on 2026-12-23 by a research agent that ran the scenarios it names in Chromium. Schemas, names and decisions here are proposals: the plan decides.

Run: S1, S2, S13, S6, S10, S7. The rest belongs to `spike-b.md`. Excalidraw 0.18.1, production build, Chrome 156 in the app's built-in browser. **BOB's own window uses Safari's engine: a result here is strong evidence, not proof.** Pointer, key, copy and paste events were made by script on Excalidraw's own canvas, not by a hand.

## AGAINST THE PLAN

The plan was being changed while this was written, so lines are named by their words. When this note was finished it had taken up all three points below. They stay here as the evidence for its wording; **nothing found here still contradicts it.**

1. **Task 6, rule 2: "Each other one takes its own element id as its owner."** Not always free. Cmd+D a piece: the copy's owner becomes its body's id, X. Alt-drag that copy: the new piece stays in place and keeps owner X, and the one that moves, whose body **is** X, "takes its own element id" and gets X again. Two live pieces keep one owner for good, also after undo and redo, and `tidy` thinks it is done.
   - Evidence: `S2again` with `false`, and random run `S1g` seed 2.
   - Smallest correction: "takes its own element id, or, while a live body has that owner, the id with `-2`, `-3` and so on after it." With that: `S2again` right, seeds 2, 4, 5, 6, 7, 8 clean. The same for rectangles of groups (not run). A test: a body with `id: "x"` and owner `x`, and before it in the list a copy with owner `x`.
2. **Task 12, `Bob.look`: the pen is changed in the same step, and "one undo brings back both".** True for the background and the colours, not for the pen. After the undo the board was dark again and `currentItemStrokeColor` still the light look's `#1e1e1e`: the next stroke is dark on dark. Undo covers the background and the selection, not the pen.
   - Smallest correction: `reported` sets the pen whenever it is the other look's ink (`inkFor`), with `NEVER`. (The mechanism of the correction itself was not run.)
3. Already corrected in the plan while this was written: the reason given in call 7 (redo brought every copy back with its **new** owner, not its old data), letting go of arrow ends in the erasing step (`loosened`), attaching again after an undo, and handing in copies when the order changes. The last three were then run and hold (S13, S6).

## S1. The body decides, with undo: it holds

- **(a)** The body alone erased with `IMMEDIATELY`; `tidy` erased icon and caption with `NEVER`. Cmd+Z: all three back. Cmd+Shift+Z: all three gone. Twice over, the same. One undo step.
- **(b)** A `NEVER` update after an undo **keeps** the redo stack (1 before, 1 after), also when it changes the same element. An `IMMEDIATELY` update that changes an element clears it (1 to 0).
- **(c)** A drag moves all three while dragging. `tidy` finds nothing. One step. Undo, redo, undo: together each time. The body moved alone by code: icon and caption follow in one round, also after undo and redo.
- **(d)** Eleven mixed actions (place, move, rename, erase, Cmd+D), 13 undo steps. Every undo and redo showed exactly an earlier picture, and no piece was broken at any step.
- **(e)** One round mends, one more finds nothing: two `onChange` calls for a correction, one when nothing is wrong.
- Random runs: 5 without undo in between (386 pictures compared, undo all and redo all twice): no difference. With undo and redo in between, on a board with a group, with Alt-drag, Cmd+D and "Bring to front": the hole in rule 2 in one run of three; after the correction, six runs without a fault.
- **A press that selects is an undo step of its own** in Excalidraw. After "click, Delete", the second Cmd+Z only takes the selection back.

The builder can rely on: `tidy` in `onChange` with `NEVER`, gated on `hashElementsVersion`, across long chains of undo and redo.

## S2. The identity of copies: rule 2 alone is enough

Pieces p and q, an elbow arrow between them. Each way was run with `tidy` and no hook. Cmd+D, Alt-drag and paste were also run with the hook and no `tidy`. Copy and paste were events made by hand on a real `DataTransfer`, which Excalidraw filled and read itself.

| Way | `onDuplicate` | Place of the copy in the list | Who has the arrow | Owner with rule 2 |
|---|---|---|---|---|
| Cmd+D, menu "Duplicate" | once | right after the original | the original | copy gets its own |
| Alt-drag | once, while dragging | **new ids** where the original was; the old ids go last | the one that stays (new ids) | stays: `p`. Under the pointer: its own |
| Paste, twice | once for each | last | the original | each its own |
| Paste on another board, twice | once for each | last | none | first keeps `p`, second its own |

- `onDuplicate(next, prev)`: new element ids, one new group id for each piece, the **old owner** on all three parts. Its return value is used. Writing into the fresh objects and returning new ones both held, through undo and redo.
- `onPaste(data, event)` gets `{elements, files, text, programmaticAPI}`, with the old ids and `icon-cache` in `files`. Returning `false` stops the paste, and `onDuplicate` is not called. A board without the icon got it from the clipboard.
- After undo of an Alt-drag the original has owner `p`, its place and its arrow again.
- Both pieces and their arrow copied together: the copied arrow joins the copied pieces, by Cmd+D and by Alt-drag.
- Without `tidy`, a copy made by Cmd+D or Alt-drag still **lists** the arrow in `boundElements`, though the arrow is not attached to it. Rule 5 puts this right.

## S13. An arrow whose piece is gone

Pieces p and q, an arrow from p to q, q erased.

**(a)** Excalidraw changes nothing by itself. Drag p: the arrow follows p, the far end stays where q was, `endBinding` still names q. Nothing throws.

**(b)** Undo, by how q was erased (elbow arrow):

| How | Undo at once | Erase, drag p, undo, undo |
|---|---|---|
| `updateScene`, end left as it is | attached, follows | **detached for good** |
| `updateScene`, end set to `null` in the same step | attached, follows | attached, follows |
| Excalidraw's Delete (sets `null` itself) | attached, follows | attached, follows |
| Eraser (leaves the end as it is) | attached, follows | **detached for good** |
| Eraser, with the plan's "attached again" rule | attached, follows | attached, follows |

- Why: undo of the drag frees any end that names an erased element. An elbow arrow's binding is part of every step that touches the arrow. A **straight** arrow came back attached in every case.
- After the last undo q still lists the arrow. That is what "attached again" reads, so it must run **before** "both sides know", which removes the entry.
- Redo of the erasing sets the end to `null` in every case; undo gives it back.
- Letting go of the ends in a microtask after the eraser's pointer-up did not work: it missed the eraser's undo step, and the end was lost at the first undo.
- An end of a **straight** arrow pulled off by hand: q no longer lists the arrow, and the rule left it off. For an elbow arrow my drag did not get the end off (see UNCONFIRMED).

**(c)** Saved without the erased elements and opened again: `restore` as `opened` calls it keeps the dangling end. Then **Excalidraw's own start clears it** (it runs `restore` with `repairBindings: true`, `index.js:25262`). The arrow draws, p can be dragged, undo and redo work, no error. Elbow and straight alike. An end that names an unknown id, put in later by `updateScene`, did no harm either.

The builder can rely on: no crash from a dangling end. For undo, let go of the ends in the erasing step.

## S6. Order

- New elements put **first in the array with `index: null`** get indices below the others (`Zx`, `Zy`, `Zz` before `a0`). A press on a piece inside then hits the piece's body. Undo and redo keep the order. Appended, the group lands on top.
- "Bring to front" from the menu on a group, then `tidy` with `NEVER`: back below in one round. It holds through undo and redo of the front, and through `serializeAsJSON` and `restore`.
- `hashElementsVersion` changes when only the order changes.
- **Hand in copies.** With the scene's own objects in a new order, Excalidraw writes the new `index` into them. The next `IMMEDIATELY` change to those elements then made **no undo step at all**: a move of 50 px could not be undone, and the move of a second element neither. Three ways that work: a copy of every element; `newElementWith(e, { index: null })` on each element whose place changed; the same on the group alone, which changes the fewest.

## S10. Renaming from code

- Only `text` and `originalText`: width and height stay those of "Cache" (37.6 by 15).
- With `width`, `height` and `x = middle - width / 2` as well: right (75.1 by 29.9, middle 348, top 256). One step, undo and redo exact.
- Ways to measure, all with the same result: `convertToExcalidrawElements` with one text (0.14 ms each); `restore(..., { repairBindings: true, refreshDimensions: true })`, which keeps the middle too, but does nothing without `repairBindings`; a canvas of one's own with `13px Helvetica`, line height 1.15.
- Name on the body with `IMMEDIATELY`, caption by `tidy` with `NEVER`, also works: one undo takes back both.

## S7. The look

- Background and stroke colours in **one** `updateScene` with `IMMEDIATELY`: one undo step, both back, both again on redo. A colour picked by hand was not touched.
- Only the background with `IMMEDIATELY` and the colours following in `onChange` with `NEVER`: also one step, also right on undo and redo, and across a second step in between.
- The pen is not in undo (AGAINST THE PLAN, 2).

## TRAPS

1. **Every undo step of a piece carries its whole `customData`,** changed or not: Excalidraw compares nested objects by reference. A note written with `NEVER` after a move was wiped by undoing the move. So what the learner writes must be `IMMEDIATELY`, and `NEVER` is only for what `tidy` can work out again.
2. An element changed in place makes the next `IMMEDIATELY` step on it vanish from undo, without an error (S6).
3. After Alt-drag the piece under the pointer keeps its element ids but gets a new owner. What the app remembers by owner (an open name field, a finding) belongs to the one that stayed.
4. "Both sides know" (rule 5) should read only live elements. Excalidraw needs what an erased body lists, to attach the arrow again on undo.
5. A background tab in the built-in browser may stop giving frames although `document.hidden` is false. Dragging then hangs. It did here after some minutes.

## DECISIONS NEEDED

1. Owner of a copy whose own id is taken: recommend the id with a number after it. The plan now says so.
2. The pen after an undo of the look: recommend that `reported` corrects it. The plan now says so.
3. `onDuplicate`: recommend leaving it out. Rule 2 covers every way that was tried.

## UNCONFIRMED

- All of this in Safari's engine, and with real mouse, finger and keyboard input.
- Real Cmd+C and Cmd+V. The hidden window refused Excalidraw's extra write to the system clipboard; the paste worked without it.
- Groups: a copied group (rule 2 for rectangles), tag and title. The page's `tidy` kept only a tag's place and the order.
- An elbow arrow's end pulled off by hand: whether the body stops listing it. If it does not, the "attached again" rule could attach it when it lies within 10 px.
- The correction of the pen with `NEVER` after an undo of the look: decided, not run.
- The speed of `tidy` on a large board. Captions with emoji or Chinese letters.
- S3, S4, S5, S8, S9, S11, S12: not tried here (the other worker's).

## The harness

In `/private/tmp/claude-501/s/023024801558/scratchpad/plan1b/spike-a` (a temporary folder: copy it to keep it). `src/pieces.ts` is the quick `tidy`, `src/Spike.tsx` the page and the gestures, `src/scenarios.ts` the scenarios.

1. `cd` there, `npx vite build --configLoader native`, then `npx vite preview --configLoader native --port 4174 --strictPort`.
2. Open `http://localhost:4174/?raf=timer` (`raf=timer` gives frames from a timer, for a tab in the background). S1a to S1d and the first five random runs used real frames, everything later used the timer.
3. In the page: `await window.spike.run("S1a")`. A scenario with a wrong name lists all names. With arguments: `run("S2", "Alt-drag", "none")`, `run("S13", "elbow", "eraser", false)`, `run("S1g", 2, 24)` (seed, actions), `run("S2again", false)`.
4. By hand: `window.spike` has `fresh`, `drag`, `click`, `key`, `undo`, `redo`, `change`, `edit`, `stacks`, `problems` and `api`.
