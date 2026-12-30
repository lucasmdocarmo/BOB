> **Notes for step 1b: The uncertain mechanisms, run in a browser.** Written on 2026-12-23 by a research agent that ran the scenarios it names in Chromium. Schemas, names and decisions here are proposals: the plan decides.

Scenarios S3, S4, S12, S11, S8, S5, S9 and S14. The others (S1, S2, S6, S7, S10) are in `spike-a.md`. `P:` = the plan `2026-12-23-step-1b-pieces.md`, `I:` = Excalidraw's `dist/dev/index.js`, `C:` = `chunk-4FTI6OG3.js`.

**How it was run.** Chromium 156 in the app's browser pane, a production build of Excalidraw 0.18.1. Events were made by the page (synthetic), except where "real key" is written. Frames arrived at 60 a second without help. The app's window uses Safari's engine: a result here is strong evidence, not proof. Pieces are the trial's `pieceSkeletons`, without the plan's `tidy` unless said.

## AGAINST THE PLAN

The plan was edited while this ran and took most of these findings from the first saves of this note. Compared with its text at 01:01 on that day, four things are left:

1. **Cut may erase without having copied.** P: Task 10, "Both are stopped before Excalidraw, copy with `document.execCommand("copy")`, and then call `erase`".
   - True: the call copies nothing and returns `false` when the browser sees no press or key behind it (seen, a synthetic key). With a real Cmd+X and the focus inside the canvas it returned `true` and raised a `copy` event, in Chromium. Safari is known for refusing it when no text is selected; that is from memory, not tried.
   - Smallest correction: erase only when the copy worked. Better: use Excalidraw's exported `exportToClipboard({ elements, appState, files, type: "json" })`, which tries the clipboard first and then a selected text field (C:21670 and `copyTextToSystemClipboard`), wait for it, then erase. Seen: it writes `excalidraw/clipboard` with the three parts. It writes the `files` it is given, icons too: hand it none that begin with `icon-`.
2. **"The eraser cannot erase a group" (call 9) has one exception.** A pen's eraser end (pointer button 5) switches the tool inside the same press, before the lock can be put on. The stroke took the group with everything in it. Smallest correction: name it under "Known and accepted". One undo brought everything back after every other eraser stroke; after this one it was not tried.
3. **The narrow layout keeps an "Edit" button.** P: Task 11 hides `.App-mobile-menu` and the Delete and Duplicate buttons. Beside them, `.App-toolbar-content` has a button labelled "Edit", which would open the invisible panel. Hide it in the same rule: `.App-toolbar-content [aria-label="Edit"]`.
4. **A press on a handle need not cost the selection.** P: Task 10 accepts that a corner moves the piece and the round handle lets go of the selection. That is what happens, and a plain press on a corner, without a drag, lets go of the selection too. A small cure was seen to work: a `pointerdown` listener in the capture phase on the canvas's wrapper that stops the event when one of BOB's parts is selected and `/resize|grab/.test(canvas.style.cursor)`. The press then does nothing. Keep the plan's two lines for a finger, which has no cursor.

Confirmed as the plan now has it: ends let go in the erasing step (`loosened`); a returned body takes its arrow back; Cmd+X as a key; the menu's own erase and cut with `labels.*`; selecting what `pressed` gives on a right click; Excalidraw's delete action left alone; lanes for right-angle arrows only.

## S3 Deleting asks

**Done.** Two pieces; an action `deleteSelectedElements` registered in the `excalidrawAPI` callback and in a `queueMicrotask` after it; every way to delete tried.

| Way | Calls the registered action |
|---|---|
| registered in the callback itself | no: Excalidraw registers its own after it, the built-in delete ran |
| Delete, Backspace, Shift+Delete | yes (from the microtask) |
| Cmd+Delete | no, and nothing was erased |
| trash button, wide and narrow layout | yes, if it has a `PanelComponent`; without one the button is not there |
| right-click menu, Delete | no: the built-in one erased |
| Cmd+X key | no: the built-in one erased, on the `keydown` alone (also with a real key) |
| `cut` event | no: the built-in one erased |

- `perform` returns `false`: nothing happens, no step for undo, **the selection stays** (10 of 10 ids), also while the focus is on a button outside the canvas.
- 0.7 s later `updateScene` with `IMMEDIATELY` erased all ten elements: one `onChange` round, **one undo step**. One undo brought back all ten, their arrow attached, and the selection. Redo erased them again.
- "Only the group": erasing the rectangle and tag and clearing the selection in the same call is one step too, and one undo brings back both.
- Excalidraw's Cut erases even when writing to the clipboard fails (seen: "Document is not focused", and the piece was gone).

**Arrows after an erase** (erase b, then move a, or move something else, then undo twice, redo twice, undo twice, then drag b):

| How b was erased | Arrow after undo | b dragged |
|---|---|---|
| BOB's erase, ends kept (the plan's first text) | detached when a was moved; attached otherwise | arrow stays behind |
| BOB's erase, ends freed in the same step | attached, every time | arrow follows |
| Excalidraw's own delete | attached, every time | arrow follows |
| eraser tool | detached when a was moved | arrow stays behind |
| eraser tool with the "takes it back" rule | attached, every time | arrow follows |

Registering an action named `cut` in the same way caught the key Cmd+X, but not the `cut` event.

**Rely on:** `return false` keeps everything, and one later `IMMEDIATELY` is one step. Replacing the action would also work for the keys, from the microtask, but no single hook covers every way: the plan's own keys, menu and `cut` listener are the right cut.

## S4 No resizing, no turning

**Done.** Selected a piece (and once its body alone), found the handles by the cursor, dragged them.

| | without the prop | with `isResizing = false; handleType = false` |
|---|---|---|
| corner handle, whole piece | all three scaled, body 196 by 212 | size kept, piece moved with the pointer |
| rotation handle, whole piece | all three turned by 1.55 | angle kept, nothing moved, selection lost |
| corner handle, body alone | body 199 by 209 | size kept, selection lost |
| rotation handle, body alone | not tried | angle kept, selection lost |

- The prop does see the press: `isResizing: true, handleType: "se"` (or `"rotation"`). Each of the two lines alone was enough for the corner handle.
- One undo gave back the old size. The next ordinary drag worked. No `selectionElement` or `resizingElement` was left behind.
- `down.hit.hasHitCommonBoundingBoxOfSelectedElements = true` in addition makes the rotation handle move the piece too, so the selection survives a drag. The capture-phase wall (point 4 at the top) is cleaner.
- The handles stay visible: Excalidraw draws them whenever one selected element is not locked (I:23177).

**Rely on:** a piece never changes size or angle through a handle.

## S12 The context menu

**Done.** Right click on a piece, a group and the empty canvas; `items` read and replaced in `onChange`.

- `appState.contextMenu` is `{ items, top, left }`. `items` holds the built-in actions as objects and the text `"separator"`: 31 actions on a piece, of which 21 show. Names on a piece: cut, copy, paste, selectAllElementsInFrame, removeAllElementsFromFrame, wrapSelectionInFrame, cropEditor, copyAsPng, copyAsSvg, copyText, copyStyles, pasteStyles, group, autoResize, unbindText, bindText, wrapTextInContainer, ungroup, addToLibrary, sendBackward, bringForward, sendToBack, bringToFront, flipHorizontal, flipVertical, toggleLinearEditor, hyperlink, copyElementLink, duplicateSelection, toggleElementLock, deleteSelectedElements.
- `updateScene({ appState: { contextMenu: { ...m, items } } })` shows the new list. It costs one more `onChange` round (3 instead of 2). The long list was never painted.
- It must happen once for each opening: remember the array you put in, and stop when `m.items` is that array.
- A custom item `{ name, label, trackEvent: false, perform }` is called on a click, the menu closes, and `return false` leaves drawing and selection alone.
- A press elsewhere closes it (`contextMenu` becomes `null`).
- An unknown `label`: "Delete it" came out as an empty row. By the code (I:815) a development build throws instead, and the bench is one. `"labels.delete"` and `"labels.cut"` exist.
- A right click does not call `onPointerDown`. On a group that is not selected it selects the rectangle and the tag only; on one selected with its contents it keeps all of them.

**Rely on:** replacing the items. Not on free text in `label`.

## S11 Double click and Enter

| Action on a piece | What happened |
|---|---|
| double click | `editingGroupId` = the piece's group, only the **body** selected, `selectedGroupIds` empty |
| then Delete | only the body goes; `editingGroupId` stays; the icon is selected |
| Cmd+click | the same as the double click |
| Enter, whole piece selected | nothing |
| Enter, body alone | a text **inside** the body: typed "hello" got `containerId: "a-body"`, the body lists it; its size stayed |
| Enter, icon alone | cropping starts (`croppingElementId`) |
| Text tool, click on a piece | a text bound to the body |

- **Putting it back works:** in `onChange`, `editingGroupId: null`, the three ids in `selectedElementIds` and the group in `selectedGroupIds`, with `NEVER`: one round, and Delete then removes all three.
- **Undo steps:** a double click left alone costs one undo press more than two plain clicks. Put back, or with `dblclick` stopped in the capture phase, it costs none.

**Rely on:** rule 5 of `reported` (complete the selection). Take Enter before Excalidraw, as `keyFor` does.

## S8 The eraser and groups

| Gesture | group not locked: gone | rectangle, tag and title locked: gone |
|---|---|---|
| stroke across the piece | piece and group, all 6 elements | the piece only |
| tap on the piece | piece and the group's rectangle; the tag stays | the piece only |
| stroke inside the group beside the piece | the group; the piece stays | nothing |
| stroke from outside across all | everything | the piece only |
| stroke over the tag | the group | nothing |

One undo gave everything back in each case.

- **The lock put on from `onChange` with `NEVER`** when the tool becomes the eraser (key E): one correction, in place before the first press, and one more when the tool changes back. Undo and redo of the erase still worked after both, so `NEVER` keeps the redo steps. After undo and redo the group was not locked.
- It does change `hashElementsVersion`, so BOB saves once, as call 9 of the plan says.
- **A pen's eraser end** (pointer button 5) switches the tool inside the same press. `onChange` corrects nothing while the pointer is down, so the group was not locked and the stroke took it with everything.

**Rely on:** the lock, for the eraser chosen by key or by button.

## S5 Icon and caption locked

Everything was tried twice, locked and not locked. **The same in both:** a click on the icon selects all three; a drag moves all three while dragging, without `tidy`; undo and redo; arrow keys; select all (Cmd+A) and dragging it; a selection box; Cmd+D (a copy keeps `locked`); Alt-drag; Delete; an eraser stroke. A hand-drawn arrow from icon to icon, right-angle or straight, takes **both bodies**, because the body lies on top.

The one difference is an eraser **tap**: locked, it takes the body alone; not locked, the body and the icon. `tidy` mends both.

**Rely on:** no lock is needed on icon and caption. The plan's "not locked" is right, and simpler.

## S9 Two arrows between the same two bodies

**Done.** Lanes 0.35 and 0.65, one body moved down by 200 and then below and to the left, undone, both moved.

- **Right-angle arrows:** ends stay 31 to 32 apart (y 236 and 268), `fixedPoint` is kept through drag, undo and moving both. With the pieces at one height the arrows are apart all the way. Bent, both have their middle stretch at the same x (598), and going round a piece at nearly the same y (422).
- **Straight arrows:** `fixedPoint` is ignored; both lie on one line at the first drag, and after moving both pieces `fixedPoint` is `null`. With `focus` 0.35 at one end and -0.35 at the other, and the reverse for the second arrow, they lie 38 to 51 apart through every drag.

**Rely on:** lanes for right-angle arrows, at the ends.

## S14 The style panel

- `.selected-shape-actions { visibility: hidden }` on a class of BOB's wrapper: the panel goes, the canvas keeps its size (1200 by 760 before and after), and a press where the panel was reaches the canvas. Take the class away and it is back for a hand-drawn shape.
- With nothing selected the panel is not in the page at all. Inside it: `.Island.App-menu__left`.
- **Narrow layout** (editor 700 px wide, `.excalidraw--mobile`): the panel is `.App-mobile-menu`, there only while `appState.openMenu` is `"shape"`. Hiding it keeps the size too. Edit, Duplicate, Delete, Undo and Redo are buttons in `.App-toolbar-content` and do not go with it: the "Edit" button would open an invisible panel for a piece.

```css
.bob-selected .selected-shape-actions, .bob-selected .App-mobile-menu,
.bob-selected .App-toolbar-content :is([aria-label="Edit"], [aria-label="Duplicate"], [aria-label="Delete"]) { visibility: hidden; }
```

The last line was not run; the three labels were read from the page.

## TRAPS

1. Every change of the selection is an undo step of its own in 0.18.1. After a drag and a click elsewhere, the first undo only selects again. A bench that says "one undo" must undo straight after the action, or press until the drawing changes.
2. An arrow test that undoes only once passes even when the ends are not let go, and proves nothing. Put another step between the erase and the undo.
3. An action registered in the `excalidrawAPI` callback is lost without a word.
4. The trash button disappears for all shapes when the replaced action has no `PanelComponent`.
5. The menu, Cmd+X and the `cut` event each use Excalidraw's own delete.
6. A right click selects without calling `onPointerDown`.
7. An unknown `label` is an empty row in a build and, by the code, an exception in development.
8. A press on a corner handle moves the piece, even with resizing stopped.
9. A pen's eraser end escapes a lock that is put on when the tool changes.
10. A real Cmd+X or Cmd+C on the bench overwrites the clipboard of the Mac. Replace `navigator.clipboard` in the page first.

## DECISIONS NEEDED

1. **How does BOB's Cut copy?** Recommend: `exportToClipboard` with `type: "json"`, and erase only after it succeeded.
2. **What does a press on Excalidraw's handles do?** Recommend: nothing, by the wall in the capture phase. Accepting it as the plan does costs a lost selection now and then, no drawing.
3. **A pen's eraser end?** Recommend: accept and write it down.
4. **Does the "takes it back" rule ask for the 10 px?** Recommend: yes, as the plan has it. It was tried with exactly that distance.
5. **Lock icon and caption?** Recommend: no. It changes nothing that `tidy` does not mend.

## UNCONFIRMED

- Safari's engine: nothing here was run in it. First to try there: Cmd+X, the Edit menu's Cut, `execCommand("copy")`, and the cursor over the handles.
- Whether a `cut` event follows a real Cmd+X once `keyFor` has taken the key: the browser tool's keys never raise `cut`, not even with Excalidraw kept from hearing the key. If it does follow, BOB would cut twice: the second time nothing is selected, so it should find nothing to erase.
- Pulling a **right-angle** arrow's bound end off a body by hand: in two synthetic tries the end stayed bound and stuck to the body's lower corner. A straight arrow's end came off, and the body then no longer listed it. Try by hand before trusting the half-attached mark for right-angle arrows.
- The exception for an unknown label in a development build: read in the code, not run.
- Touch: the long press that opens the menu, the double tap (it does not go through `dblclick`), and handles under a finger.
- A colour picker left open from the style panel when the panel is hidden.
- The scenarios ran without the plan's `tidy`; only the rules named here were tried, in small versions.

## The harness

`/private/tmp/claude-501/s/023024801558/scratchpad/plan1b/spike-b` (`src/main.tsx` the page and its helpers, `src/scenarios.ts` the scenarios). The folder does not outlive this session. To run one:

```text
cd /private/tmp/claude-501/s/023024801558/scratchpad/plan1b/spike-b
npx vite build --configLoader native
npx vite preview --configLoader native --port 4175 --strictPort      # in the background
open http://localhost:4175 in the browser pane, then: await window.spike.run("S3")
```

`--configLoader native` matters: `node_modules` is a link into the repo, and Vite would otherwise write there. Names: S0 (frames), S3, S3ask, S3b (arrows after an erase), S3c (right click on a group), S4, S4b, S4c (what a handle does), S5, S8, S9, S9b, S11, S11b (undo steps), S12, S14, S14b (narrow). Helpers for trying more by hand are on `window.spike`: `mount({elements, micro})`, `make`, `piece`, `group`, `arrow`, `drag`, `click`, `dbl`, `key`, `undo`, `redo`, `select`, `erase`, `el`, `live`, `selected`, `cfg.onChange`. A tab in the background that gets no frames: open the page with `?raf=timer`. An "Uncaught Error" when a scenario starts comes from replacing the editor, not from the scenario.
