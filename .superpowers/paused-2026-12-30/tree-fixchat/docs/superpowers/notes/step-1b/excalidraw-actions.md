> **Notes for step 1b: Excalidraw 0.18.1: what a user can do to a piece.** Written on 2026-12-23 by a research agent that read the code and pages it names. Line numbers are of that day. Schemas, names and decisions here are proposals: the plan decides.

Read from the code; nothing was run. `I:` = `node_modules/@excalidraw/excalidraw/dist/dev/index.js`, `C:` = `chunk-4FTI6OG3.js` beside it, `types:` = `dist/types/excalidraw/types.d.ts`. "Seen (S3)" means `spike-b.md` or `spike-a.md` saw it in a browser. "Cmd" is `metaKey` on a Mac (C:7892).

## AGAINST THE PLAN

Against the plan as it stood at 01:00 on 2026-12-23. It was being edited while this was written, so it is cited by task, not by line.

| # | The plan | What is true | Smallest correction |
|---|---|---|---|
| 1 | Task 6, rule 5: "An end attached to an erased element is left as it is by `tidy`". That is the state after the **eraser** | A right-angle arrow with such an end is **not routed**: the bound id is not among the live elements, so when the other piece moves only the first and last point change and the middle stays (C:19595-19611, 14034, 22763). The arrow turns slanted (from the code, not seen). It is also what an undo sets to `null` (C:16479-16489, 11905-11915) | `tidy` sets an end on an erased element to `null`. The plan's own rule "attached again" still works: it reads the list of the piece that comes back, and `tidy` must not clean the lists of erased elements |
| 2 | Task 6, rule 5: a live body that lists an arrow with a free end within 10 px gets it attached | **Copies list arrows that are not theirs:** after Cmd+D the copy still lists the original's uncopied arrows (C:11578-11593; seen, S2), and after Alt-drag the moved original does. A free end of such an arrow near the copy would be attached to it | Do rule 2 first, and skip this rule in the round in which a body gets a new owner |
| 3 | Task 7, keys that are `"stop"` with BOB's parts: S, G and I | Missing: **Shift+S and Shift+G** (colour from the screen, I:26378-26385), **Shift+F** (font; opens for a caption, I:26352-26364) and **Cmd+Shift+`,` and `.`** (font size, I:4801, 4819). Rules 3 and 4 put back the caption's 13 px, but neither names the font family, nor the title's size | Add the five keys and a test for each. Let rules 3 and 4 fix `fontFamily` and the title's `fontSize` too |
| 4 | Task 7: "Shift+H" | The test has no Cmd check, so **Cmd+Shift+H flips as well** (I:8063) | Stop H with Shift, whatever else is held |
| 5 | Task 10: Cmd+X "as a key, and the page's `cut` event. Both are stopped" | The present listener only stops the event from travelling (`Canvas.tsx:40`). For Cmd+X that is not enough: Excalidraw prevented the key's default (I:13936), and without that a browser normally goes on to send a `cut` event, so BOB would cut **twice** (not seen, see UNCONFIRMED) | `preventDefault` as well, for every key that BOB takes |
| 6 | Task 7 stops F, for the frame tool | The tool is also in the toolbar's "more tools" menu (I:12487). A piece dropped into a frame gets a `frameId`, and the eraser on the frame takes it along (I:28366) | Hide `[data-testid="toolbar-frame"]` in `board.css`, beside `toolbar-embeddable` |
| 7 | Not mentioned | **Dropping a `.excalidraw` file, or a PNG or SVG with a scene inside, replaces the whole board**, with no hook (I:28763-28781, 28836) | Catch `drop` in the capture phase and refuse files that are not plain pictures |
| 8 | Task 7: `NOT_FOR_BOB` has `unlockAllElements` | It is only in the canvas menu, and only when nothing is selected (I:9193-9196, 29211), so it never meets `menuFor` | Take it out. `tidy` locks the groups again anyway |

**The code agrees with these, which the plan already has:** ends let go in the erase step (C:11604-11610); `code` in `Key`; Cmd+X, the `cut` event and the menu's Cut as three routes; labels only from Excalidraw's translations (I:807-821); a right click on a group selects only its own parts (I:27494, 28915-28931); no `registerAction` for delete (I:13857). One detail: the red text of the menu's Delete hangs on the **name** `deleteSelectedElements` (I:14142), so BOB's own item is red only with that name.

**Names to hide, checked one by one:** `flipHorizontal, flipVertical, group, ungroup, toggleElementLock, copyStyles, pasteStyles, addToLibrary, hyperlink, copyElementLink, wrapSelectionInFrame, cropEditor, bindText, unbindText, wrapTextInContainer`. Swapped, not hidden: `cut`, `deleteSelectedElements`.

## First: the earlier note, checked

| Row in "3 and 4" | Verdict |
|---|---|
| Copy props | CONFIRMED (types:419, 431; `false` cancels, I:25509) |
| Any copy | CONFIRMED (C:15372, 15396). One exception: with `editingGroupId` set, that group id is **kept** (C:12303-12311) |
| Cmd+D | CONFIRMED (I:1890, 2044-2053, C:11595) |
| Alt-drag | CONFIRMED (I:31495-31595, text re-bound at 31579) |
| Paste | CONFIRMED (C:15446-15461, 21279; early returns I:25475-25506). Add: pasted `<svg` text is a picture too (I:25484) |
| Ungroup | CONFIRMED (I:7162, key 7238) |
| Resize, rotate | CONFIRMED (I:27787-27798, 27566, 31261). Seen (S4): on a corner handle the press then moves the piece, on the rotation handle it starts a selection box |
| Flip | CONFIRMED (I:8042-8087, C:24340-24344). Add: the horizontal test has no Cmd check, so Cmd+Shift+H flips too (I:8063) |
| Double click, iPad double tap | CONFIRMED (I:26802-26820, 25421-25426) |
| Then Delete; Cmd+click | CONFIRMED (I:27885-27894) |
| Double click or Enter on a lone icon | CONFIRMED (I:26797, 26052) |
| Enter or Text tool on a body | CONFIRMED (I:26286-26300, 27990-28010) |
| Cmd+arrow on a lone body | CONFIRMED (I:26062-26070, 14820) |
| Eraser | CONFIRMED (I:27301, 32206-32222, 28363-28377). A stroke skips a locked element, but takes locked members of a group it hits through another member |
| Lock | CONFIRMED (I:30856, C:1755, 10984, 11022). Arrows already attached keep following |
| Paste styles | CONFIRMED (I:6954) |
| Send to back, bring to front | CONFIRMED (I:1639-1728) |
| Below the table: "covers the keyboard and **every trash button**" | WRONG without a `PanelComponent` (I:13857) |
| "does not cover the context menu or **Cut**, which use the built-in objects" | INCOMPLETE: the key Cmd+X does use the registered action "cut", so registering "cut" replaces it. The `cut` event and the menu do not |
| "null the arrow bindings" on delete | CONFIRMED (C:11604-11610) |

| Trap | Verdict | Trap | Verdict |
|---|---|---|---|
| 1 `queueMicrotask` | CONFIRMED (I:29454, 29465; seen S3) | 9 `contentsOf` | about the trial, not checked |
| 2 double click then Delete | CONFIRMED | 10 loose arrow in a group | CONFIRMED in principle (C:10979-11018) |
| 3 groups are solid | about the trial, not checked | 11 file id in a selector | CONFIRMED (C:17612, 17624) |
| 4 handles scale the contents | CONFIRMED (I:27787) | 12 placeholder never replaced | CONFIRMED (I:25909) |
| 5 stroke takes the groups | CONFIRMED, unless they are locked (I:27308) | 13 `files` as given | about the app, not checked |
| 6 replacing the tag on Alt-drag | CONFIRMED (I:31579 uses the older objects) | 14 `EVENTUALLY` then `IMMEDIATELY` | CONFIRMED (C:16812-16826) |
| 7 iPad landscape without buttons | CONFIRMED (I:12393-12394, 25301) | 15 second arrow lies on the first | about the trial, not checked |
| 8 body stays `solid` | CONFIRMED (C:1387) | | |

## 1. Every way to delete

| Way | Code path | Does `registerAction("deleteSelectedElements")` replace it? | Stop it by |
|---|---|---|---|
| Delete, Backspace (Shift too) | I:13912 to the registered action; test 1279 | yes | `keyFor` |
| Trash, style panel | I:12394, not in the mobile layout | yes, with a `PanelComponent` | same |
| Trash, mobile toolbar | I:15545 | yes, with a `PanelComponent` | same |
| Menu: Delete | built-in object, I:29266, run at 14134 | **no** | `menuFor` |
| Cmd+X | registered action "cut", I:8250-8259 | **no**; registering "cut" does | `keyFor` |
| `cut` event (the app's Edit menu) | document listener I:30393 to 25386-25396, built-in | **no** | capture listener |
| Menu: Cut | built-in object, I:29226 | **no** | `menuFor` |
| Eraser, tap | I:32206-32222: what is under the point | **no** | `tidy` |
| Eraser, stroke | I:27301-27374: the outermost group of everything touched; Alt takes back | **no** | groups locked, `tidy` |
| Pen's eraser button | switches to the eraser | **no** | `tidy` |
| Select all, then Delete | I:1743-1778 (skips locked and bound text), then as Delete | yes | `keyFor` |
| Emptied text | I:30752-30775 | **no** | `tidy` |
| Cmd+Backspace, Cmd+Delete | the clear dialog, I:26375 | no | already stopped, `Canvas.tsx:40` |

What the built-in delete does and BOB's must do too: erase the text bound to a selected shape or arrow, and free arrow ends and `boundElements` (C:11604-11610). While a line's points are edited it deletes points (I:1207-1262): BOB's must not run then. `perform` returning `false` changes nothing (I:25120; seen S3).

## 2. Every way to copy

| Way | `onDuplicate` | `onPaste` | Where the copies go | Arrows |
|---|---|---|---|---|
| Cmd+D, menu, panel, mobile button | yes, before the scene update (I:1890) | no | right after the original's group, offset 10 | a copied arrow keeps an uncopied end, one-sided (C:11595); a copied piece still lists uncopied arrows |
| Alt-drag | yes, once, at the first move (I:31573) | no | **new ids stay in place**, old ids go to the end of the list | the ones in place take over outside arrows |
| Cmd+V, menu Paste | yes (I:25616), before `replaceAllElements` | yes, first (I:25507) | end of the list | ends on uncopied things become `null` |
| Paste of a picture, `<svg` text, mixed HTML | no | **no** (I:25475-25506) | end | none |
| Plain text | no | yes | end | none |
| Library item (also inserted charts) | yes (I:24986 to 25589) | no | end | as paste |
| Dropped picture | no | no | end | none |
| Dropped scene file | no | no | **replaces the board**, ids kept | as in the file |

In each copy made by `duplicateElement`: `id` new; `groupIds` new, one per old group (but see `editingGroupId` above); `customData` deep-copied, so the **old owner**; `boundElements` rebuilt; `index` given anew; `frameId` mapped, or dropped on paste (C:15462); `link` and `locked` kept. The plan's rule 2 ("the first in the list keeps it") is right for all three: seen (S2). Paste needs the focus in Excalidraw and a canvas under the last pointer place, or it does nothing without a word.

## 3. Every way to change a shape or its look

Exact names. In the menu = M, in the style panel = P, key = K.

| Name (line in I) | M | P | K | For BOB's parts |
|---|---|---|---|---|
| `flipHorizontal` 8042, `flipVertical` 8066 | x | | Shift+H, Shift+V | hide, stop |
| `group` 7054, `ungroup` 7162 | x | x | Cmd+G, Cmd+Shift+G | hide, stop |
| `toggleElementLock` 9135 | x | | Cmd+Shift+L | hide, stop |
| `copyStyles` 6847, `pasteStyles` 6876 | x | | Cmd+Alt+C, Cmd+Alt+V | hide, stop |
| `addToLibrary` 7604 | x | | | hide |
| `hyperlink` 9093 (one element only) | x | x | Cmd+K | hide, stop |
| `copyElementLink` 12637 (one element or one group) | x | | | hide |
| `wrapSelectionInFrame` 21710 | x | | | hide |
| `cropEditor` 13541 (one picture only) | x | x | Enter, double click | hide |
| `bindText` 8560, `unbindText` 8509, `wrapTextInContainer` 8646 | x | | | hide |
| `sendBackward` 1639, `bringForward` 1665, `sendToBack` 1691, `bringToFront` 1716 | x | x | Cmd+[ ], Cmd+Alt+[ ] | may stay: `tidy` rule 9 |
| `alignTop` 7724, `alignBottom` 7756, `alignLeft` 7788, `alignRight` 7820, `alignVerticallyCentered` 7852, `alignHorizontallyCentered` 7881 | | x | Cmd+Shift+arrow (first four) | fine for pieces (groups move whole, C:12320); stop when a BOB group is selected |
| `distributeHorizontally` 7982, `distributeVertically` 8012 | | x | Alt+H, Alt+V | same |
| `changeStrokeColor` 4368, `changeBackgroundColor` 4417, `changeFillStyle` 4463, `changeStrokeWidth` 4531, `changeSloppiness` 4586, `changeStrokeStyle` 4639, `changeOpacity` 4691, `changeRoundness` 5269 | | x | S and G open the two colours | hide the panel, stop the keys |
| `changeFontSize` 4719, `changeFontFamily` 4825, `changeTextAlign` 5099, `changeVerticalAlign` 5185 | | x | Shift+F | same |
| `decreaseFontSize` 4785, `increaseFontSize` 4807 | | | Cmd+Shift+`,` and `.` | stop |
| `stats` 8487: its fields set place, size, angle, font size (I:19382-20367) | canvas menu | | Alt+/ | stop the key |

- There is no switch from one shape to another in 0.18.1.
- **Handles:** for more than one element, four corners and rotation are drawn (C:22987, I:23170-23185); the sides are not drawn on a Mac but the edge resizes (C:23263). They hide only while turning, or when every element is locked. Stop them in the `onPointerDown` prop, as the plan does.
- **Frame tool (F):** dropping a piece into a frame sets `frameId`. The tool is on F and in the "more tools" menu (`toolbar-frame`, I:12487).

## 4. The context menu

Opened by a right click or a 500 ms touch (I:28893-28938, 27647; C:288). Element list, in order (I:29224-29267): `cut, copy, paste | selectAllElementsInFrame, removeAllElementsFromFrame, wrapSelectionInFrame | cropEditor | copyAsPng, copyAsSvg, copyText | copyStyles, pasteStyles | group, autoResize, unbindText, bindText, wrapTextInContainer, ungroup | addToLibrary | sendBackward, bringForward, sendToBack, bringToFront | flipHorizontal, flipVertical | toggleLinearEditor | hyperlink, copyElementLink | duplicateSelection, toggleElementLock | deleteSelectedElements`. The list also starts with a separator.
Canvas list (I:29203-29218): `paste | copyAsPng, copyAsSvg, copyText | selectAll, unlockAllElements | gridMode, objectsSnapMode, zenMode, viewMode, stats`.

- **Removing or swapping in `onChange` works** (seen, S12). `updateScene({ appState: { contextMenu: { ...menu, items } } })` causes one more `onChange`: remember BOB's own `items` array and skip it, or it never ends.
- The menu filters `items` by each `predicate` when it draws (I:14077-14087), so `menuFor` sees items that will not show. It must drop double separators from what is left in the list, as the plan says, but the menu may still show two in a row when a predicate hides what lay between.
- The popover places itself once for the long list (its effect does not depend on `items`, I:14048-14054). Near the bottom edge a shortened menu stands too high. Passing `top` changed by a fraction makes it measure again.
- Any action's result closes the menu (I:25169).

## 5. `locked`

- Icon and caption locked, body not: a press hits the body (I:30856) and its group comes along, because group selection has no lock test (C:12168). Moving, arrow keys, Delete and copies take all three. A box selection too.
- An eraser tap takes only the body; a stroke takes all three.
- New arrows cannot attach to a locked element (C:10984, 11022). Attached ones keep following it (C:11080-11094).
- With the body filled and on top, arrows already meet the body only. **Locking the icon and caption gains nothing**, and "Unlock all" would appear in the canvas menu (I:9187-9196).
- That same item appears while the eraser is chosen and groups are locked. It unlocks them, and `tidy` locks them again.
- The lock item reads "unlock" as soon as one selected element is locked (I:9133).

## 6. Double click, Enter, `editingGroupId`

- **Set by:** double click on a selected group (I:26802-26820, which also records an undo step), iPad double tap (I:25421, straight from `touchstart`: a `dblclick` listener does not stop it), Cmd+click (I:27885), delete inside a group (I:1177), undo and redo.
- **Cleared by:** a press outside that group (I:27900, 32431), a box selection (31733), another tool (26518, 27748), Select all (1763), paste (25670), text editing (30804). Escape does **not** clear it. Enter on a group does nothing: it wants exactly one element.
- **Leaving it set is dangerous:** Cmd+D then puts the copied parts into the **same** group (C:12303-12311).
- Clear and select whole: `updateScene({ appState: { editingGroupId: null, selectedGroupIds: { [body.groupIds[0]]: true }, selectedElementIds: { icon, caption, body } } })`, with no `captureUpdate`. Do it in `onChange` whenever `editingGroupId` is a BOB group.
- On a Mac also catch `dblclick` in the capture phase, stop it, and open the name field. That saves the empty undo step.

## 7. Every keyboard shortcut

`handleKeyDown` looks only at `keyTest`, never at `predicate`, and runs nothing when two actions match (I:13912-13927). Stopping a key needs `stopPropagation` in a `window` capture listener, and `preventDefault`. **New** = missing from the earlier note's "Keys to stop".

| Keys | Does | Line in I | New | With BOB's parts |
|---|---|---|---|---|
| Delete, Backspace | delete | 1279 | new | `erase` |
| **Cmd+X** | cut | 8259 | new | `cut` |
| Cmd+G / Cmd+Shift+G | group / ungroup | 7147, 7238 | | `wrap` / stop |
| Enter | crop, line points, or text in the body | 26052, 26286 | new | `rename` or stop |
| Shift+H (also with Cmd), Shift+V, by `code` | flip | 8063, 8087 | | stop |
| Cmd+Shift+L | lock | 9180 | | stop |
| Cmd+Alt+C / Cmd+Alt+V, by `code` | copy / paste styles | 6873, 6954 | C is new | stop |
| Cmd+K | link | 9111 | | stop |
| Cmd+arrow | new shape and arrow | 26062 | | stop |
| **S, G** | open stroke, background colours | 26338-26350 | new | stop |
| **Shift+S, Shift+G, I** | pick a colour from the screen, recolours the selection | 26378-26385, 25096 | new | stop |
| **Shift+F** | open the fonts | 26352-26364 | new | stop |
| **Cmd+Shift+`,` `.` (`<` `>`)** | font size | 4801, 4819 | new | stop |
| **Alt+/** by `code` | number fields for place, size, angle | 8504 | new | stop |
| Cmd+Shift+arrow | align | 7739, 7771, 7803, 7835 | new | stop for a BOB group |
| Alt+H, Alt+V, by `code` | distribute | 7995, 8025 | new | stop for a BOB group |
| Cmd+[ ], Cmd+Alt+[ ], by `code` | order | 1652, 1678, 1703, 1728 | new | leave |
| Alt+arrow | jump along arrows, one element only | 26104 | new | leave |
| Cmd+D, Cmd+A, Cmd+C, Cmd+V | copy, select all | 1904, 1778 | new | leave |
| Arrows, Cmd+Z, Cmd+Shift+Z, Escape | move, undo, redo, end | 13762, 13801, 6301 | | leave |

With any selection:

| Keys | Does | Line in I | New | Advice |
|---|---|---|---|---|
| F, K, ?, Cmd+F, Cmd+Shift+S, Cmd+Shift+E | frame, laser, help, search, save file, export | 21707, 26367, 7027, 13535, 6761, 26183 | | stop, as planned |
| Cmd+Backspace, Cmd+Delete | clear dialog | 26375 | | stopped already |
| Alt+Z, Alt+S, Cmd+', Alt+R | zen, snapping, grid, view mode | 8455, 8482, 8428, 21594 | new | stop Alt+Z; Alt+R does nothing when `viewModeEnabled` is passed |
| Alt+Shift+D | dark theme | 6103 | new | off through `toggleTheme` |
| Alt+Shift+C | copy as PNG | 8373 | new | leave |
| Cmd+P | a message only | 26146 | new | leave |
| Cmd+S, Cmd+O | save, open | 6724, 6809 | | off through `UIOptions` (I:13915) |
| Letters and digits of the tools, E, H, Q, Space, Cmd+plus, minus, 0, Shift+1, 2, 3 | tools and zoom | 26312, 6138, 6174, 5856-6083 | new | leave |

## 8. Text bound to a container (arrow labels)

- The arrow has `boundElements: [{ type: "text", id }]`, the text has `containerId`. `originalText` is what was typed, `text` is wrapped to the larger of 0.7 of the arrow's width and 11 times the font size (C:14865-14870, 330-331).
- The text has the arrow's `groupIds` and **no `customData`**. It lies right after the arrow in the list.
- Delete and the eraser take it along (I:28366). All copies copy it and attach it again (C:14623).
- **Dashed:** `changeStrokeStyle` changes only what is selected and leaves the label alone (I:4638-4655, 4272). It also sets the style for the next shapes. So for "later", BOB should use `newElementWith(arrow, { strokeStyle: "dashed" })` in its own step.
- A label that is emptied is erased.

## TRAPS

1. A hanging arrow end survives only until the next undo or redo that touches the arrow's bindings, and a right-angle arrow with one does not route.
2. While Excalidraw has the key, Cmd+X never reaches a `cut` listener. Once BOB stops the key without `preventDefault`, it does. The menu's Cut reaches neither.
3. Option changes `event.key` on a Mac. Test `event.code`.
4. Keys ignore predicates: hiding an item in the menu does not stop its key. Two matching actions stop each other, so an extra action with a used key kills both.
5. S and G open popups that hang on the editor's container, not in the style panel (I:3226-3239): `display: none` on the panel does not hide them.
6. A right click skips the `onPointerDown` prop and does not select a group's contents.
7. Swapping menu items calls `onChange` again. Without a check it loops.
8. A menu label that is no translation key throws in dev and is empty in the built app.
9. `editingGroupId` left set plus Cmd+D puts two bodies in one group.
10. On Alt-drag, change the copies in place: replacing the tag loses its title.
11. A dropped scene file replaces the board without any hook.
12. BOB's layer must let the pointer through, or paste does nothing.

## DECISIONS NEEDED

1. **An arrow's end after the eraser.** Recommend that `tidy` frees it. Reason: right-angle arrows do not route with a hanging end, and the piece that comes back still lists the arrow.
2. **Dropped scene files.** Recommend refusing them in part 1b. Reason: they replace a board without asking.
3. **The frame tool.** Recommend hiding it. Reason: BOB's groups do its work, and a frame takes pieces along that BOB does not know of.
4. **Lock the icon and caption?** Recommend no. Reason: the body on top already catches everything (also seen, S5).
5. **Order keys and items.** Recommend leaving them. Reason: `tidy` rule 9 puts groups back under everything.
6. **Align and distribute for pieces.** Recommend leaving them stopped, as the plan has it. Reason: they are safe for pieces (groups move whole) but would move a BOB group without its contents.

## UNCONFIRMED

- `event.key` with Option in the app's window (WKWebView). Confirm: log it once there.
- Whether Cmd+X in the app goes to the page as a key or to the Edit menu as a `cut` event (`src-tauri/src/menu.rs:16`). Confirm: log both. Until then handle both, and only once for one press.
- The slanted arrow of row 1: erase a piece with the eraser, then drag the piece at the other end. And where the S and G popups appear with the panel hidden. Both are from the code only. Confirm: a bench run.
- How a shortened menu stands near the bottom edge. Confirm: a right click on a piece at the lower edge.
- Whether Tauri hands a dropped file to the page (no `dragDropEnabled` was found in `tauri.conf.json`). Confirm: drop a file on the built app.
- Traps 3, 9, 13 and 15 of the earlier note are about the trial and the app; they were not checked here.
