# Step 0 results

**Status:** open. The canvas passed in a browser and in the Mac window. The iPad and Claude's speed are still to be tried by the learner.

Plan: [step 0 trials](../plans/2026-12-22-step-0-trials.md). What each result decides: [design](2026-12-22-system-design-trainer-design.md), section 15.

## The canvas in a browser

Tried on 2026-12-22 by the agent, with a mouse, in the Chromium browser of the Claude app, on the built page at 1320 by 840. This is not Safari's engine, which both the Mac window and the iPad use.

| Point | Result |
|---|---|
| 1. A group carries what is in it | Passed. Both inner groups, all pieces and all arrows moved with Region. |
| 2. One undo puts it back | Passed, also with 80 pieces, after a dropped piece, and when the drag ends outside the canvas. |
| 3. A piece moves alone | Passed. Its four arrows followed and found new routes. |
| 4. An arrow drawn by hand stays attached | Passed. Drawn from icon to icon, it ended at the edges of the pieces and followed. |
| 5. A piece from the palette joins its group | Passed. |
| 6. Badges and windows stay on their pieces | Passed while scrolling and zooming to 80%. They open on hover and on a click. |
| 7. Smooth with 80 pieces | 95th percentile 17.4 ms (limit 35), worst 17.6, over 150 frames. The pointer was moved by a script. |

The page fetched nothing from the internet.

What the real app has to do differently:

- Excalidraw's own style panel opens whenever something is selected and covers the left of the drawing. Hide it or move it.
- Badges keep their size when zoomed out and cover the icons at 40%. Make them smaller there.
- One tap with the arrow tool starts an arrow in Excalidraw 0.18.1, and undo does nothing until it is finished. Clear it when the tool changes, as the trial does now.
- A second arrow between two pieces lies exactly on the first. Give arrows between the same two pieces their own lanes.
- The content policy is not applied in the trial's Mac window (`tauri dev`). It was tried on the built page only.

## The Mac window

Tried on 2026-12-22 by the learner, in the trial's own window (`npm run mac`). The learner reports that all seven points work.

- The meter's reading for point 7 was not noted. The page calls a drag smooth when its 95th percentile is at most 35 ms.
- The Mac window uses Safari's engine, so this is the first pass outside Chromium.

## The iPad

To be filled in by the learner: `npm run ipad` in `trials/canvas`. Note the meter's reading for point 7.

## Claude's speed

To be filled in by the learner: `node trials/speed/run.mjs`, with the plan's usage before and after.

## What this decides

Settled for the Mac, and for the app as a whole if the iPad passes too:

- **The canvas stays Excalidraw.** Everything that must work does, so React Flow is not needed.
- **Right-angle arrows stay.** They were allowed to be given up, and did not have to be.
- **Groups:** two levels inside each other were tried (Region, then Services and Data). Deeper nesting is untested.

Open:

- **The iPad:** whether the canvas choice holds there.
- **Claude's speed:** the model, a new or an open session, the pause before a check, and the daily allowance. Nothing in step 1 (the canvas) depends on it. Steps 2 and 3 do.
