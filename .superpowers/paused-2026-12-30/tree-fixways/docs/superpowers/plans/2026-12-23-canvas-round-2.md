# Canvas, round 2: what Lucas asked for after trying BOB

**Goal:** Owl's drawing panel in BOB, a pieces palette that can stand left, right or anywhere, align buttons that do what they show, arrow buttons on the four sides of every thing, and a selection frame that fits its piece.

**Spec:** Lucas's words of 2026-12-23, and `../specs/2026-12-22-system-design-trainer-design.md`.

**Architecture:** four parts, each built in a copy of the code of its own (base `t18`), then merged. Pure rules go into `src/pieces`, without React and Excalidraw. What reads or changes the drawing goes into `src/canvas`.

## What was found

- **Align.** Excalidraw shows its align buttons when more than one *element* is selected, and moves whole *groups*. A Cylinder is one group of four elements, so the buttons show and nothing can move. With two pieces they work, but BOB hides the panel. A BOB group is selected with what it holds, and to Excalidraw these are separate things: its align would shuffle the pieces inside the group.
- **Frame.** A piece's body is always 96 by 104, with room for three lines of a name. A name of one line leaves 30 px empty below it.
- **Panel.** Owl changes Excalidraw's panel while building (`keepStylesPanel` in TAO's `scripts/excalidraw-build.mjs`): always shown, with a section "Shapes" and a second row of colours.

## Rules for all four parts

- Work only in the copy named in your task, never in `/Users/lucasmariano/Documents/BOB/BOB` itself. `/Users/lucasmariano/Documents/TAO` (Owl) is read only.
- No git command, no install, no download, no request to anything but localhost. Never run `claude`. No `rm -rf`, no `pkill`; stop only what you started, by its id.
- Stay in your part. When something in another part's area must change for yours, make the smallest change there and name it in your report: the copies are merged with `diff3`.
- The repo's own style wins: strict TypeScript, small pure functions with tests in `tests/screen`, comments in plain English that say why and do not repeat the code, no emojis, no new dependency.
- A test is written first and seen failing. New bench scenarios go into a new file `src/bench/<part>.ts`, and are added to `SCENARIOS` with one import and one line.
- A change of BOB's own is one step for undo; what the rules put right is none. Boards stored before must open as they were, without a change being counted.
- Everything works with a pointer and with a finger, in the light and the dark look, in Excalidraw's phone layout (nothing broken there), and with the letters large. What a button does is in its name for a screen reader and in its tooltip.
- Check before you report: `npm run test:screen`, `npx tsc --noEmit`, and in WebKit your new scenarios and every old one that your change touches. Say what you did not check.

## Part 1: the frame fits the piece (pieces builder)

A piece's body is as large as what shows of it, for every number of lines, as draw.io's frame is.

- Height: the icon (48), the gap (8), and the caption's lines, with nothing below. Width: the wider of icon and caption, rounded up to an even number.
- The icon stays where it is on the screen when the body changes: the body keeps its middle across and its top. This holds for stored boards, for a rename and for another technology.
- Arrows that are attached to a piece go to the new edges, by the rules there are (facing sides, lanes). None comes loose, and no arrow that was bent by hand loses its bends without need.
- A piece that is placed has the middle of its *icon* where the pointer is: that is what the drag shows.
- What went by the fixed size is looked through: nesting, groups drawn around pieces, marks, the bar's place, the name field (which stays at least 96 wide), the bench's own helpers.
- A piece can still not be stretched.
- Files: `src/pieces/piece.ts`, `tidy.ts` and what they need there; the uses of `PIECE.width` and `PIECE.height` in `src/canvas/elements.ts` and `floating.ts`; the scenarios that count with the old size.
- Tests: one, two and three lines, a name wider than 96, an empty name, a stored board of the old size with arrows on all four sides, rename there and back.

## Part 2: Owl's drawing panel, and align that works (panel builder)

**The panel, as in Owl.** Bring `keepStylesPanel` with its tests, under names of BOB's own (`__bobStylesPanelExtra`, `__bobTopPicks`), for the build and for the pre-bundled copy of the dev server.

- The panel always shows at the left, and a button beside Excalidraw's menu button hides it and shows it again. That is remembered on the device under `bob.panel`. With nothing selected it says what the next shape will look like.
- A section "Shapes" at its end, with Owl's twelve in Owl's order and Owl's small drawings, and the names from `src/pieces/shapes.ts`. A press puts the shape in the middle of what shows, through `bob.place`. A shape gets the stroke, background, fill, width, line style, sloppiness and opacity that are picked. With nothing picked it looks as it does today. The palette's own section of shapes stays.
- The second row of colours for stroke and background, as in Owl.
- With something of BOB's selected (`selected.bob`) the panel stays, but shows only what is for it: Shapes, and Align when there is something to align. Colours, layers, opacity, link, duplicate and trash are not for pieces. Owl's note holds: a slider that is not laid out measures nothing, so check the opacity's number after such a selection.
- For arrows and the arrow tool the panel shows too. So the button "Style" in the arrows' bar has nothing left to do: it goes, with `view.style`, `bob.style` and what hangs on them. `panelShows` becomes whether the panel shows at the side now, and `freeRoom` goes by it.
- In the phone layout nothing changes, but that Shapes is in the panel there too.

**Align.** A section "Align" of BOB's own in place of Excalidraw's, with the same eight symbols.

- `src/pieces/align.ts`, pure: what is selected as separate things, each with its box and all that goes with it, and where each belongs. A piece is one thing. A group with all it holds is one, and what it holds is not one beside it. Shapes that are grouped are one, a drawn shape with its words is one. An arrow that is attached to something is none: it follows. Things that are locked stay.
- Left, middle, right, top, middle, bottom from two things on; the two that spread evenly from three on. The section does not show for fewer than two things, and the two buttons do not show for fewer than three. So no button is ever there that can do nothing by its nature.
- Names: "Line up the left edges", "Line up the middles, one above the other", "Line up the right edges", "Spread evenly from left to right", "Line up the top edges", "Line up the middles, side by side", "Line up the bottom edges", "Spread evenly from top to bottom".
- `bob.align(how)` is one step for undo, keeps the selection, and arrows follow by the rules. Excalidraw's keys for this (Cmd+Shift+arrow, Alt+H, Alt+V) lead to it too, through `src/pieces/keys.ts`, so that they cannot shuffle a group.
- Spreading evenly means equal gaps between the boxes, the outermost two staying. When the things are too wide for that, their middles are spread evenly.
- Tests: one shape of several parts, two and three pieces, pieces of one group, a group with contents beside a piece, arrows between them, undo.

## Part 3: the palette stands where you want (palette builder)

- The palette gets a top edge with the title "Pieces" and a handle to see. Dragged by it, the palette goes anywhere over the canvas. Let go of within 40 px of the left or the right side of the canvas it docks there, and an outline shows that while it is dragged. Escape gives the drag up.
- One button in the top edge puts it to the other side: "Move to the right side", "Move to the left side". So it works with the keyboard alone.
- `src/palette/dock.ts` has `export type Dock = "left" | "right" | "free"` and the pure rules: where it lands, where it docks, and how a free one is kept whole on the canvas when the window or the canvas changes its size. The place is remembered on the device under `bob.palette.place`, a free one as shares of the canvas, and read with care: anything that cannot be understood is as if nothing was kept.
- At first it stands at the **right**: Owl's drawing panel is at the left now.
- `Layer` and `Drawing.palette` get `Dock | null` in place of the boolean. `freeRoom` keeps 188 px free at the side where it is docked, and nothing for a free one. The panel's margin of 188 px (`board.css`) is only for a palette at the left. At the right it keeps clear of what Excalidraw has in that corner.
- A free palette ends 64 px above the canvas's lower edge at most, scrolls inside itself, and is never lower than 240 px of it can show.
- Dragging a row out of it, a drop over it, the search and Excalidraw's menu work as before, wherever it stands. In a window narrower than 730 px it is closed at first, as before.
- Files: `src/palette/*`, `src/styles/palette.css`, `src/board/Workspace.tsx`, and the smallest changes in `Layer.tsx`, `floating.ts`, `board.css`.

## Part 4: arrow buttons on every thing (canvas builder)

As in draw.io: an arrow button on each of the four sides of a thing.

- **When.** For the thing under the pointer, with the selection tool, while nothing is drawn, dragged, typed or asked. And for one thing that is selected alone, which is how a finger gets them. Otherwise nothing shows. They stay while the pointer goes from the thing to a button.
- **What counts.** Pieces, groups, shapes from the panel or the palette as a whole, drawn shapes, pictures and free words: whatever an arrow can be attached to. The innermost thing under the pointer counts.
- **Look.** Round, 20 px, with a small arrow that points away from the thing, faint; full under the pointer. They have one size at every zoom. They lie outside the frame, the grips, Excalidraw's handle for turning, and the bar, and where one would cover another thing it does not show. None shows for things smaller than 24 px on the screen. Tooltip: "Click, then click what it goes to. Or drag."
- **A press and a drag:** a line follows the pointer, what it would go to is outlined, and letting go over that makes the arrow. **A click:** the same without holding, and the next press chooses. Over the empty board, over the thing itself, with Escape, or when the window loses the focus, nothing is made. While this goes on the bar, the grips and the buttons are away, and the board can still be scrolled and zoomed.
- **The arrow** is the one that the arrow tool would have made between the two, begun at the middle of that side, with the pen that is picked: the same fields, attached at both ends, by BOB's rules for facing sides and lanes, one step for undo, and selected at the end, with the selection tool still on. It is made through `step`, not by playing the arrow tool.
- **Shapes of several parts** (Cylinder, User, Data store): the arrow meets the outline of the whole shape on its side, not the small part that Excalidraw attaches to. For a right-angle arrow a `fixedPoint` outside 0 to 1 may do this: find out first whether Excalidraw 0.18.1 keeps to it when the shape is moved and stretched. If it does not hold, say so, and attach to the part that is nearest.
- Files: `src/pieces/reach.ts` (pure: the thing at a point, the four places, which of them show), `src/canvas/Reach.tsx`, `src/styles/reach.css`, one line in `Layer.tsx`, `link(from, side, to, at)` in `bob.ts`.
- Tests: each side to each kind of thing, by click and by drag, close pieces (3 to 9 px apart), piece in a group to a piece outside, group to piece, zoomed and scrolled, Escape, undo and redo, and that a press on a piece beside a button still selects it.

## After the four

Merge with `diff3` against `t18`, review by the two reviewers, full check, all scenarios in WebKit, both apps built, tried in "BOB Dev". Then `README.md`, the design and `1b-decisions.md` say what changed.
