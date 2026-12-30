> **Notes for step 1: The canvas trial and Excalidraw 0.18.1.** Written on 2026-12-22 by a research agent that read the code and pages it names. Line numbers are of that day. Schemas, file trees and decisions here are proposals: the plans decide. Folders under `scratchpad` no longer exist.

# Canvas trial and Excalidraw 0.18.1

I read the code and ran nothing. `I:` = `dist/dev/index.js`, `C:` = `dist/dev/chunk-4FTI6OG3.js`, `T:` = `trials/canvas/src/Trial.tsx`, `types:` = `dist/types/excalidraw/types.d.ts`.

## 1. Trial exports

**`model.ts`**
| Export | Verdict |
|---|---|
| `type Part = "body"\|"icon"\|"caption"`; `type Bob`; `type El`; `type Box = Pick<El,"id"\|"x"\|"y"\|"width"\|"height">`; `type Skeleton` | move, `Bob` changed (section 2) |
| `PIECE = {width:96,height:104,icon:48}`, `OFF = 5`, `TEXT = "#e6e6e6"` | first two unchanged; `TEXT` becomes a look palette |
| `pieceSkeletons(p:{id:string;kind:string;name:string;x:number;y:number}): Skeleton[]` (icon, caption, body last) | changed: data, `fileId` |
| `groupSkeletons(g:{id;name;x;y;width;height;level:number}): Skeleton[]` (rectangle + tag with bound label) | changed: colour role, group type |
| `facing(from:Omit<Box,"id">, to:Omit<Box,"id">): {across:boolean;forward:boolean}` | unchanged |
| `arrowSkeleton(a:{id:string;from:Box;to:Box;label?:string;later?:boolean}): Skeleton` | changed: lanes, role |
| `type Kind`, `type Finding`, `urlShortener(stamp:string)`, `filling(region:Box,count:number,stamp:string)` | test fixtures only |

**Others**
- `attach.ts`: move unchanged, with tests.
  - `type End = "start"|"end"`
  - `toBodies(all:El[]): {arrowId:string;end:End;bodyId:string}[]`
  - `toFacing(arrow:El, all:El[]): {start?:Point;end?:Point}`
  - `landOn(arrow:{x;y;points;elbowed:boolean}, end:End, body:Omit<Box,"id">)` returns `{x,y,width,height,points,binding}`
- `nesting.ts`: `contentsOf` changes, the rest moves unchanged.
  - `groupOf(el:El, all:El[]): string|null`
  - `contentsOf(groupId:string, all:El[]): Set<string>`
  - `pressed(hit:El|null, all:El[]): Set<string>|null`
  - `partsOf(hit:El, all:El[])` returns a `Set` of ids
  - `alone(hit:El|null, all:El[], selected:ReadonlySet<string>): Set<string>|null`
- `overlay.ts`: `badgeAt(el:Omit<Box,"id">, view:{scrollX;scrollY;zoom:number}): {left;top}`. Unchanged.
- `meter.ts` (`GOOD_MS=35`, `frames(times:number[]): {median;p95;worst}`): development only.
- `icons.ts` (`PALETTE`, `iconFiles()`): do not move.
- Move: `excalidrawAssets.ts`, `stubs/mermaidToExcalidraw.ts`, `scripts/excalidraw-build.mjs` (`mermaidStub`, `excalidrawFonts()`).

**Not exported, but needed from `Trial.tsx`**
- `make` (42): restores arrow geometry after conversion and sets `index:null`.
- `turn` (88), `settle` (107), `dragOut` (326).
- The half-drawn arrow clean-up (`NOT_DRAWING` 33, 136-143).
- `onPointerDown` (153), `place` (70).
- `stamp()` (37): `crypto.randomUUID` is missing on the iPad over http.

## 2. Representation

**Today:** `customData.bob = {v:1, role:"piece"|"group"|"tag"|Part, owner, kind, name}`, identical on all three parts.
- `"piece"` is never used.
- Element ids are `${id}-icon|caption|body`; `groupIds` is `[${id}-parts]`; icon `fileId` is `icon-${kind}`.
- A group is a rectangle (id = group id) plus `${id}-tag`. The tag's bound text carries no `bob`.
- Arrows carry no `bob`.

**Suggested shape**
- Body: `{v:1, role:"body", owner, catalogue, kind, technology:string|null, label, note}`
- Icon and caption: `{v:1, role, owner, colour?}`
- Group: `{v:1, role:"group", owner, group:"region"|"vpc"|..., label, note, colour:"outer"|"inner"}`
- Tag: `{v:1, role:"tag", owner, colour}`
- Arrow, hand-drawn ones too: `{v:1, role:"arrow", colour:"arrow"}`

**Derive, do not store**
- Connection label: the arrow's bound text (`originalText`).
- Waits or later: `strokeStyle` solid or dashed.
- Half-attached: exactly one end bound to a live element. Draw the mark in the badge layer.
- Hand-picked colour: a colour that differs from the current look's colour for its role. No flag needed.

## 3 and 4. Facts, and what the app should do

**Core rule: the body decides.** Write one pure, idempotent `tidy(elements)`. Run it from `onChange` when the pointer is up, no text is being edited and the version hash changed. Apply it with `NEVER`.
1. Body deleted: delete icon and caption. Body live: restore or rebuild them from its data.
2. Icon and caption position, size, `angle:0`, `scale:[1,1]`, `crop:null` and font size follow the body. Body size, look and `groupIds[0]` are fixed.
3. The group rectangle decides for its tag in the same way.
4. Arrow bindings are two-sided.
5. Order: groups first, outer before inner, then everything else.
6. Text bound to a body or group rectangle is set free.

Because rule 1 depends only on state, it also holds after undo and redo.

| Action | Fact | App |
|---|---|---|
| Copy props | `onDuplicate(next, prev) => elements \| void` (types:431) and `onPaste(data, event) => boolean` (types:419) both exist. `false` cancels a paste. | Use both |
| Any copy | New element ids and `groupIds`; `customData` deep-copied, so `owner` is stale (C:15372, C:15396) | In `onDuplicate`, find ids not in `prev`, cluster by `groupIds[0]`, give each cluster a new `owner` |
| Cmd+D | Offset 10. Bindings fixed **before** `onDuplicate` (I:2044-2053, 1890). A copied arrow keeps pointing at an uncopied original, one-sided (C:11595). | Rule 4 |
| Alt-drag | The **new** ids stay in place and take over outside arrows; the original ids move and go to the top (I:31495-31595). Text is re-bound **after** `onDuplicate`, on the pre-mapped objects (31579). | Set `customData` in place on the fresh copies. Returning a replaced tag loses its title. |
| Paste, other board too | Ends on uncopied elements become `null` (C:15446-15461). Clipboard carries `files` (C:21279). Pasted pictures and mixed HTML return before `onPaste` (I:25475-25506). | In `onPaste`, drop `icon-*` from `data.files` and add them from the catalogue |
| Ungroup, Cmd+Shift+G | Strips selected `groupIds` (I:7161) | Block when BOB parts are selected |
| Resize, rotate | Handle chosen at I:27788-27798; `onPointerDown` prop runs after that and before the move listeners (27566-27586); only `resize.isResizing` is tested (31261) | In `onPointerDown`: `down.resize.isResizing=false; down.resize.handleType=false`. The inner fields are not readonly. Handles stay visible. |
| Flip, Shift+H / Shift+V | Mirrors positions and `scale` (I:8041-8087, C:24341) | Block; rule 2 as backstop |
| Double click | Sets `editingGroupId`, selects only the hit part, which is the body (I:26802-26820). iPad double tap calls the same function (25421). | Treat `editingGroupId` = a BOB group as "rename": reselect the whole piece, open BOB's own input |
| Then Delete | Deletes only the body. Cmd+click also selects one part (I:27885), and the trial skips that case (T:155). | Never leave a part selected; rule 1 |
| Double click or Enter on a lone icon | Starts cropping (I:26797, 26052) | Same |
| Enter or Text tool on a body | Creates text bound **inside** the body (I:26286, 27985, 26596) | Enter = rename; catch the Text tool in pointer-down capture; rule 6 |
| Cmd+arrow on a lone body | Creates a nameless rectangle and arrow (I:26062, 14820) | Block |
| Eraser | A stroke takes the outermost group of everything under it. A tap takes only what is under the point. Both include group rectangles (I:27301, 32206-32222). No binding clean-up (28363). Locked elements are skipped (30856). | Lock group rectangles and tags while the eraser is active; rule 1 |
| Lock, Cmd+Shift+L | Locked elements are not hit and take no new arrows (I:30856, C:1755) | Leave out for BOB parts |
| Paste styles, Cmd+Alt+V | Shortcut at I:6954 | Block; rule 2 |
| Send to back / bring to front | I:1652-1728 | Rule 5 |

**Deleting a group ("keep the contents?")**
- No prop exists. `api.registerAction` replaces an action by name (I:13906). That covers the keyboard (13912) and every trash button (13855).
- It does **not** cover the context menu (I:14134) or Cut (8257), which use the built-in objects.
- Register `{name:"deleteSelectedElements", label:"labels.delete", trackEvent:false, keyTest, perform}`. Return `false` while asking.
- The built-in delete is not exported, so BOB needs its own: mark deleted, include bound text, set arrow bindings to `null`, one `IMMEDIATELY`.
- Pressing a group already selects its contents (T:153), so today Delete removes everything.

**Context menu:** opens from right click and from a 500 ms touch press, both into `appState.contextMenu {items,top,left}` (I:28893, 27647). In `onChange`, replace `items` through `updateScene`: remove flip, group, ungroup, lock and styles, and swap in BOB's delete.

**Renaming**
- With Excalidraw's own editor, every keystroke reaches `onChange`, with `state.editingTextElement` set until done (I:30746-30782). Empty text deletes the element.
- With BOB's input: measure with `convertToExcalidrawElements`, then change caption and label in one `IMMEDIATELY`.

**`onChange(elements, appState, files)`**
- Runs in every `componentDidUpdate`, so also on hover and scroll (I:30535-30538).
- `elements` includes deleted ones and is changed in place, so comparing references fails. Gate on the exported `hashElementsVersion`.
- `files` is the whole map, icons included.

**`updateScene` `captureUpdate`** (C:16726)
- `IMMEDIATELY`: one undo step. `NEVER`: no undo step. `EVENTUALLY` or omitted: joins a later step.
- `IMMEDIATELY` leaves out elements that have earlier uncommitted changes (C:16812-16826).

**Files**
- `addFiles(BinaryFileData[])` skips an id it already has (I:25909) and rewrites the SVG object it is given (25921). Pass copies.
- Missing file on canvas and in PNG: grey `#E7E7E7` box with a picture symbol (C:8858). In SVG: nothing (C:17606 ff.).
- A picture that fails to load gets `status:"error"` written into the element (I:28654).

**Export**
- `exportToBlob({elements, appState, files, mimeType, quality, exportPadding, maxWidthOrHeight, getDimensions})` and `exportToSvg({elements, appState, files, exportPadding, ...})`.
- Pass `getSceneElements()`, all used icon files, `exportBackground:true` and `viewBackgroundColor`.

**View mode:** `viewModeEnabled` hides tools and drops paste and cut (I:30380). Dragging pans, and the `onPointerDown` prop does not fire (27446, 27678). Good for viewing earlier versions. Pass an explicit `false` otherwise, so Alt+R has no effect (25144).

**Theme:** dark is a CSS filter (`index.css` `--theme-filter`), and non-SVG pictures are inverted back (C:8723). Keep `theme="light"` with `toggleTheme:null`.

**Style panel**
- Desktop: `.selected-shape-actions` > `.App-menu__left` (I:21141-21151, absolute, 12.5rem). Mobile: `.App-mobile-menu` (15565).
- No prop hides it. `display:none` is safe.
- In the desktop layout it holds the only visible Delete and Duplicate buttons (I:12393).
- The mobile layout starts below 730 px of editor width (I:25301).

**What can be hidden**
- `UIOptions` covers only `canvasActions.*` and `tools.image` (types:475-492).
- By CSS: `.default-sidebar-trigger` (library), `.App-toolbar__extra-tools-trigger` (frame, embed, laser, Mermaid), `.help-icon`, `.HintViewer`.
- Keep a custom `MainMenu`.

**Keys to stop** in a `window` capture listener (Excalidraw listens on `document`, bubbling, I:30318): F, K, ?, Cmd+K, Cmd+G, Cmd+Shift+G, Cmd+Shift+L, Shift+H, Shift+V, Cmd+arrow, Cmd+Alt+V, Cmd+F, Cmd+Shift+S (saves a file whatever `UIOptions` says, 6761), Cmd+Shift+E, Cmd+Backspace (clear-canvas dialog, 26375).

## TRAPS
1. The `excalidrawAPI` callback runs before the built-in actions are registered (I:29454, 29465), so an override made there is lost. Use `queueMicrotask`. A parent `useEffect` is too early, because loading is asynchronous (I:911).
2. After a double click or Cmd+click, Delete removes only the body.
3. Groups are solid. A new group appended last, or one brought to the front, covers the pieces under it. Insert below; rule 5.
4. Pressing a group selects its contents, so its handles would scale every piece. Groups need their own resize grips.
5. An eraser stroke over one piece also removes the groups around it.
6. In `onDuplicate`, replacing the tag object breaks its title on Alt-drag.
7. Hiding the style panel leaves an iPad in landscape without Delete or Duplicate buttons.
8. The body must stay `fillStyle:"solid"` with `#ffffff01`. A transparent fill lets arrows through (C:1387).
9. `contentsOf` ignores loose shapes, text and half-attached arrows. The design says a group moves what is inside it.
10. An arrow dropped on empty space inside a group attaches to that group, so it never looks half-attached.
11. SVG export uses the file id in a CSS selector (C:17624). Use only letters, digits, `-` and `_`.
12. After a pack import, a placeholder under the same file id is never replaced. Remount the canvas.
13. Saving `files` as given stores the icons in every board. Strip `icon-*`.
14. A live resize through `EVENTUALLY` updates is not captured by the closing `IMMEDIATELY`. Preview in the overlay, commit once.
15. A second arrow between two pieces lies on the first. Offset the `fixedPoint` share from 0.5; `toFacing` leaves off-middle ends alone.

## DECISIONS NEEDED
1. **Identity:** element ids or `owner`? Recommend `owner`, renewed in `onDuplicate`: it survives lost `groupIds`.
2. **Alt-drag:** which one keeps its identity? Recommend the one that stays, since it keeps the arrows. Swap owners there.
3. **Piece size:** recommend fixed. It removes resize, rotate and flip together.
4. **Group resizing:** recommend BOB's own grips in the overlay; contents stay put.
5. **Eraser:** recommend keeping it with groups locked meanwhile, because free drawing is a goal. Hiding it is the cheap fallback.
6. **Style panel:** recommend hiding it for BOB parts and showing it for free shapes, plus a small selection bar (Rename, Duplicate, Delete, solid/dashed).
7. **Rename:** recommend BOB's own input. Excalidraw's editor is hard to reach under the body.
8. **Loose shapes in a group:** recommend they move with it, as the design says.
9. **Arrow ending on a group:** recommend it counts as attached; "service to cluster" is meaningful.
10. **Cmd+G and lock on pieces:** recommend blocking in step 1. The design does not ask for them.
11. **Dark toolbar:** recommend `theme="light"` with BOB's own CSS variables, to avoid the inverting filter.

**UNCONFIRMED:** how `tidy` with `NEVER` feels across long undo and redo chains; locking icon and caption permanently so arrows only meet the body (the code suggests it works); icon sharpness in Safari (the trial's SVGs are declared at 192 px, keep that). Try all three in the real app early.
