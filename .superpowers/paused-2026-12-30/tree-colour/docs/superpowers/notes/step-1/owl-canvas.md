> **Notes for step 1: Owl's canvas and autosave.** Written on 2026-12-22 by a research agent that read the code and pages it names. Line numbers are of that day. Schemas, file trees and decisions here are proposals: the plans decide. Folders under `scratchpad` no longer exist.

# Owl's canvas front end, for BOB step 1

Paths are under `TAO`. "EX" = `node_modules/@excalidraw/excalidraw/dist/dev/index.js`; "EXc" = `chunk-4FTI6OG3.js` beside it. Everything was read in code. The only thing run was a scratch copy of three pure tests. BOB's trial (`BOB/trials/canvas`) already holds cut-down copies of some files.

## 1. Exports

**src/components/BoardCanvas.tsx** (only importer of Excalidraw)
- `export default function BoardCanvas({ scene, files, library, name, onChange, onLibrary, onReady }: Props)` (:162)
- `Props` (:128, not exported) `= { scene: string; files: BoardFile[]; library?: string; name: string; onChange: (fingerprint: string) => void; onLibrary?: (items: string) => void; onReady: (tools: BoardTools) => void }`
- `export type BoardTools` (:113) `= { scene: (withPictures: boolean) => string; files: () => Record<string, ExcalidrawFile>; knownFiles: () => Set<string>; pages: () => Promise<string[]>; picture: () => Promise<string>; replace: (scene: string, files: BoardFile[]) => void }`
- `insertShape` (:191) is the pattern for adding elements: `convertToExcalidrawElements`, shared `groupIds`, `index: null`, then `updateScene({ elements: [...getSceneElementsIncludingDeleted(), ...placed], captureUpdate: IMMEDIATELY })`.

**src/components/WhiteboardView.tsx**
- `export function WhiteboardPage(props: Props)`; `export default function WhiteboardView({ marked, onOpenImage, onError }: Props)`: board list plus open board.
- `BoardWorkspace` (:162, not exported): all saving. This is the valuable part.

**src/boardEditor.ts**: re-exports `CaptureUpdateAction, Excalidraw, MainMenu, convertToExcalidrawElements, exportToBlob, hashElementsVersion, restore, serializeAsJSON`, after importing `./excalidrawAssets` and `index.css`.

**src/boardLogic.ts** (pure)
- `type BoardElement`; `type ExcalidrawFile = { id: string; mimeType: string; dataURL: string }`
- `framePages(elements: readonly BoardElement[]): { frames: string[]; whole: boolean }`: PDF pages
- `fitScale(width: number, height: number, wanted: number, maxPixels: number): number`
- `copyScale(width: number, height: number): number`: longest side 2400 px
- `newFiles(files: Readonly<Record<string, ExcalidrawFile>>, stored: ReadonlySet<string>): BoardFile[]`: pictures to send
- `filesInUse<F>(elements: readonly (BoardElement & { fileId?: string | null })[], files: Readonly<Record<string, F>>): Record<string, F>`
- `sceneFileIds(scene: string): string[]`

**src/boardShapes.ts** (pure)
- Types `ShapeKind` (12 kinds), `Part`, `ShapeStyle`, `Skeleton = Record<string, unknown> & { type: string }`
- `SHAPES: { kind: ShapeKind; label: string }[]`; `shouldGroup(parts: Part[]): boolean`; `shapeParts(kind: ShapeKind, cx: number, cy: number): Part[]`; `toSkeletons(parts: Part[], style: ShapeStyle): Skeleton[]`

**src/boardColors.ts**: `STROKE_MORE`, `BACKGROUND_MORE`, `CANVAS_MORE`, `withMorePicks(colors: readonly string[]): readonly string[]`.

**src/excalidrawAssets.ts**: side effects only (section 4).

**src/useDrag.ts**: `useDrag<S extends object>(options: { at: (id: string, x: number, y: number) => S | null; drop: (id: string, spot: S) => void }): { held: string | null; spot: S | null; start: (e: ReactPointer<HTMLElement>, id: string, name: string) => void }`

**scripts/excalidraw-build.mjs**: `mermaidStub: string`, `excalidrawFonts(): Plugin`, `keepStylesPanel(code: string): { code; shown; styles; extra; picks }`, `excalidrawStylesPanel(): Plugin`. Types are in the `.d.mts` beside it.

**Wire types** (src/types.ts:850-856)
- `BoardSummary = { id; chapter_id: string | null; title; version: number; position: number; updated_at: number }`; `Board = BoardSummary & { scene: string }`
- `BoardFile = { file_id: string; mime: string; data_url: string }`
- `BoardSave = { outcome: "saved"; version: number; kept_files: string[] } | { outcome: "changed_elsewhere"; version: number }`

**API** (src/api.ts:491-501): `boards()`, `addBoard(chapterId, title)`, `renameBoard(id, title)`, `deleteBoard(id)`, `board(id)`, `boardFiles(id)`, `saveBoard(id, scene, baseVersion, newFiles, force)`. Event `boards-changed` via `api.onBoardsChanged` (:259).

## 2. Imports to cut or replace

| File | Import | For BOB |
|---|---|---|
| BoardCanvas | `isWebLink` (bookmarksLogic.ts:79, one regex) | inline |
| | `openExternal` (transport.ts:119) | BOB's transport |
| | `SidebarIcon`, `withMorePicks` | own icon; drop |
| WhiteboardView | `ChapterList` (pulls PickBar, PickTools, ResizeHandle, Pickable), `usePickList`, `useBoardChapters`, `MoveTo` | drop; plain list on Home |
| | `SubtopicPicker`, `copyTo`, `onOpenImage` | drop |
| | `DeleteX`, `ConfirmButton` | copy (small, self-contained) |
| | `api`, `errorText` (api.ts:552), `isRemote` | BOB's own |
| useDrag | `edgeSpeed(y: number, top: number, bottom: number): number` (dragLogic.ts:43) | copy that function |

CSS: src/styles.css:1948-1949 (drag label), 2080-2087 (bar, canvas), 2106-2118 (accent colour), 2141-2148 (hides what would reach the network; keep). `BoardCopyEditor.tsx` is not needed.

## 3. Autosave, step by step (WhiteboardView.tsx)

1. **Load** (:189): `board`, `boardFiles` and `boardLibrary` together. Sets `version`, and `stored` = file ids the library has.
2. **What is a change** (:296): BoardCanvas sends the fingerprint `hashElementsVersion(elements):viewBackgroundColor:number of files` (BoardCanvas:306). The first is the baseline. A different one adds 1 to `edits`. Selecting, scrolling and zooming do not change it.
3. **Debounce**: 1000 ms after the last change (`SAVE_AFTER_MS`, :20).
4. **Save** (:204): waits for a running save, then checks again for deleted or nothing unsaved. Notes `upTo = edits`, sends `scene(false)`, `version`, new pictures, `force`. On success: takes the new version and `kept_files`, and sets `savedEdits = upTo`, so later strokes stay unsaved.
5. **Snapshot**: saves read `last.current` from the last `onChange` (BoardCanvas:171), never the editor. Excalidraw empties its scene on unmount, and Owl once saved an empty board that way. `closed` (:174) blocks reports while closing.
6. **Conflict**: the core refuses when `base_version != version` unless forced (crates/owl-core/src/boards.rs:269). Banner: "Load theirs" = `loadTheirs(false)`; "Keep mine" = `save(true)`, which resends every picture in use.
7. **Changed elsewhere** (:273): nothing unsaved, so taken over quietly; otherwise the banner. If drawing starts during the fetch, the banner shows (:254).
8. **Leaving or hiding** (:280): saves on `visibilitychange` to hidden and on unmount. No `pagehide` for boards, and no window-close handler in `src-tauri/src`.
9. **Failure**: "Not saved yet" plus the error. No retry until the next edit, hide or leave.
10. **Pictures**: scene JSON never holds them. Each is sent once, only if a live image element uses it. Every save deletes stored pictures the scene no longer uses (boards.rs:285). Limits: scene 32 MB, picture 4 MB, board 100 MB, iPad request 48 MB.

## 4. Loading Excalidraw

- `lazy(() => import("./BoardCanvas"))` inside `Suspense` (:15, :452). Chunk about 1.0 MB JS + 140 KB CSS.
- `excalidrawAssets.ts` must be imported first. It sets `window.EXCALIDRAW_ASSET_PATH = origin + "/excalidraw/"`; otherwise fonts come from esm.sh (EXc:4978). It also wraps `document.fonts.add` to skip Xiaolai, whose missing files leave text cut short.
- `excalidrawFonts()` serves `/excalidraw/fonts/` in dev and copies fonts into `dist` without Xiaolai (12 MB; 480 KB left).
- Mermaid: `resolve.alias` to `src/stubs/mermaidToExcalidraw.ts`, which throws.
- `excalidrawStylesPanel()` rewrites Excalidraw's code by regex so the style panel is **always** shown. It must also be in `optimizeDeps.rolldownOptions.plugins` (vite.config.ts:14).
- Window CSP: src-tauri/tauri.conf.json:25; the trial uses the same one.

## 5. useDrag

- Pointer events on `window`, because Tauri swallows HTML5 drops. Starts after 4 px. Escape, blur and pointercancel give up. It deliberately ignores `buttons` (the Mac window misreports it, :55).
- Touch works only because the grip has `touch-action: none` (styles.css:1945).
- For the canvas:
  - `at` uses `document.elementFromPoint(x, y)?.closest(".canvas")`, so a palette floating over the canvas is not a target.
  - `drop(id, spot)` gets no pointer position, and a spot holding x/y re-renders on every move. Change it to `drop(id, spot, x, y)`.
  - Convert with `viewportCoordsToSceneCoords({ clientX, clientY }, editor.getAppState())`, as Trial.tsx:203-211 does.
  - Replace the text label with the icon (trial `dragOut`, Trial.tsx:326).
  - `closest(".page-scroll")` (:33) is Owl's scroller; pass BOB's or drop it.

## 6. Copy or rewrite

- **Nearly as is:** `excalidrawAssets.ts`, the mermaid stub, `boardEditor.ts` (add `viewportCoordsToSceneCoords`, `newElementWith`, `mutateElement`), trial `scripts/excalidraw-build.mjs` (already without the panel patch), `newFiles`/`filesInUse`/`sceneFileIds`, `ConfirmButton`, `DeleteX`.
- **Adapt:** `BoardWorkspace` saving (move into a `useBoardSaving` hook), `BoardCanvas` (snapshot, `closed`, `tools`, Excalidraw props), `useDrag`, `boardShapes.ts` (add `customData` saying what each shape is).
- **Rewrite:** board list, palette, pieces, groups, arrows (start from the trial's `model.ts`, `attach.ts`, `nesting.ts`).
- **Leave out:** `boardColors.ts`, `keepStylesPanel`, `useDragToTopic.ts`, chapters, board copies.

## 7. Screen tests

- `"test:screen": "node --test tests/screen/*.test.mjs"`. Plain `.mjs` importing `../../src/x.ts`; no flag, test library or DOM. Copies of three passed 22/22 on Node 22.24.
- Node cannot load `.tsx`, nor a runtime import without its extension (both tried). Pure modules must import each other as `"./x.ts"`, with `allowImportingTsExtensions` in tsconfig (the trial has it).
- `board.test.mjs` covers boardLogic; `boardShapes`, `boardColors` and `excalidrawPatch` cover theirs. `drag.test.mjs:15` scans the source and fails on any HTML5 drag; copy that test.
- **Autosave, conflicts and `replace` have no automated test in Owl.**

## TRAPS

1. **StrictMode stops saving in dev.** `closed` becomes true in a layout-effect cleanup and is never reset (BoardCanvas:183). React's dev build runs cleanup and setup once extra on mount, and Owl uses StrictMode (main.tsx). By reading, not run. Set `closed.current = false` in the setup.
2. **Icons would be saved into every board.** `newFiles(files())` includes catalogue icons, and resends them if the core does not keep them. Give icon file ids a prefix and filter them out of sending, `stored` and `loadTheirs`.
3. **Adding an icon file counts as an edit**, because the fingerprint has the file count. Count only non-icon files.
4. **Earlier versions would lose their pictures** (boards.rs:285). Keep a picture while any version uses it.
5. **Both conflict buttons destroy work**, and leaving with the banner open silently drops this screen's strokes. Store the losing scene and its pictures as an earlier version first, in all three cases.
6. **`replace` ignores the background** (:281), so a look changed on another screen is not shown, and the next save here writes the old one back. Pass `appState.viewBackgroundColor` too.
7. **`replace` gives no `captureUpdate`**, so the other screen's changes join this screen's next undo step. Use `CaptureUpdateAction.NEVER`.
8. **Excalidraw switches to its phone layout when its container is under 730 px wide**, or under 1000 wide and 500 high (EX:25302). A side palette on an upright iPad triggers it. Float the palette over the canvas.
9. **Strokes drawn by hand are near-black on the dark canvas.** Only background and grid settings are saved with a scene (EXc:583-630). Set `currentItem*` at every open (Trial.tsx:258).
10. **An open editor never replaces a file with the same id** (EX:25909). After a pack import, the generic icon stays until the board reopens.
11. **A picture that fails to decode rewrites its elements** as `status: "error"` (EX:28654), which counts as an edit and is saved.
12. **The app's own fixes after a change** (arrow ends moved to the body) also count as edits. They must settle in one pass, or two screens could keep saving in turn.
13. **The last second can be lost** on quit, or when Safari drops the page. Whether `visibilitychange` fires on Mac quit is UNCONFIRMED.
14. **`touch-action: none` on whole palette rows** stops a finger scrolling the palette.

## DECISIONS NEEDED

1. **Style panel:** no build patch; hide `.selected-shape-actions` by CSS with a toggle. *Fewer things break, and the trial found it covers the drawing.* Use `visibility: hidden`; Excalidraw measures the panel.
2. **Excalidraw's shape library:** leave out, hide `.default-sidebar-trigger`. *The palette replaces it.*
3. **PDF and PNG export:** not in step 1's list; defer. *`pages()` and `picture()` can be copied later unchanged.*
4. **Where the look is kept:** a field of the board, not the scene. *Excalidraw strips unknown settings when saving.*
5. **Finger dragging from the palette:** `touch-action: pan-y` on rows. *Sideways drags, up and down scrolls; try it on the iPad.*
6. **Failed saves:** retry by timer, and add `pagehide` plus a Tauri close handler that waits for the save. *"Losing a drawing" is an anti-goal.*
7. **Chapters for boards:** none in step 1. *The design's Home only lists boards.*
8. **The 12 extra shapes:** include them as a palette section. *The design names them, and the code is pure and tested.*
