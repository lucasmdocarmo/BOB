# Step 1: the canvas, in four parts

Written 2026-12-22. Status: part 1a is built (2026-12-22) and waits for the learner's own try in `BOB.app`; part 1b is [built](2026-12-23-step-1b-pieces.md) (2026-12-23), tried in Chrome's and Safari's engine and by hand in the Mac window, and gone over once more after the learner's own try ([round 2](2026-12-23-canvas-round-2.md)); part 1d is [built](2026-12-24-step-1d-icon-packs.md) (2026-12-24) and not yet tried with the real packs; part 1c is not planned in detail yet. Design: [sections 7, 8, 14 and 15](../specs/2026-12-22-system-design-trainer-design.md). What the trial taught: [step 0 results](../specs/2026-12-22-step-0-results.md).

Step 1 is too large for one plan. It divides into four parts. Each ends with something that can be used, and each gets its own detailed plan when its turn comes, because it builds on the code of the part before.

| Part | What it adds | You can then |
|---|---|---|
| **1a. Boards that are kept** ([plan](2026-12-22-step-1a-boards.md)), built 2026-12-22 | The Mac app, the list of boards, free drawing, saving, earlier versions, Trash | Draw, quit, come back, and return to an earlier drawing |
| **1b. Pieces, groups and connections** ([plan](2026-12-23-step-1b-pieces.md)), built 2026-12-23 | The palette with built-in icons, pieces that stay whole, nested groups, arrows, the dark and light look | Draw a real system design by dragging |
| **1c. The iPad** | Pairing by QR code, the same boards in Safari, two screens on one board | Go on drawing on the sofa |
| **1d. Icon packs** ([plan](2026-12-24-step-1d-icon-packs.md)), built 2026-12-24 | Adding the official AWS, Azure, Google Cloud and CNCF packs | Use the real cloud icons |

**The iPad check of step 0 was to come before 1b,** not before 1a. The learner had 1b built without it, so it comes before 1c now. Little in 1a rests on it. If the iPad failed and another canvas were needed, `src/canvas` and the reading of a scene in Rust would be written again. The list, the versions, the Trash and the saving would stay. Claude's speed matters only from step 2.

## Why this order

- **Saving first.** Losing a drawing is the worst thing BOB could do, so everything later is built on saving that already works.
- **Pieces before the iPad.** They are the heart of the app. Until 1c, the trial's page can answer questions about touch.
- **Packs last.** The built-in icons already cover generic parts, Kubernetes and about 60 well-known products.

## Calls to check while reading

Each was made for the learner while planning.

1. **Earlier versions:** BOB keeps one after every 10 minutes of drawing, or after 2 minutes when something is erased. The newest 20 stay, and the last one of each day for 30 days. BOB also keeps one whenever more than half of a board disappears at once, and one whenever a choice such as "Load theirs" replaces a drawing. Those stay 30 days. A board with only one or two elements that is wiped right away keeps none.
2. **PDF and PNG export wait** until a later step. The design wants them, but not in step 1.
3. **Pieces have one size** (1b). They cannot be stretched, turned or flipped. The design already forbids the last two for icons.
4. **A group carries everything inside it** (1b), free shapes and arrows attached at one end only too. The trial moved only pieces, groups and arrows between them.
5. **Emptying the Trash is only possible on the Mac** (1c), because it cannot be undone.
6. **Packs are read as SVG only** (1d). The design allowed PNG too, but all four vendors ship SVG, and it means no hostile pictures to decode.
7. **Memcached gets the generic cache icon** (1b). It has no logo in Simple Icons, and drawing a look-alike invites trademark trouble.
8. **1a starts before the iPad has been tried,** although the design puts all of step 0 first.
9. **Describing the design as text waits for step 2,** where Claude first reads it.
10. **Pictures on one board may take 24 MB.** Past that the drawing is still saved, and BOB says how many pictures are not.

## What is downloaded

Approving a part approves its downloads. Nothing is installed outside the repo.

- **1a:** the same npm packages as the canvas trial, from npm. Rust needs none: every crate is already on this Mac.
- **1b:** about 62 icons from Simple Icons 16.41.0 (109 KB, CC0), 41 from Kubernetes (31 resources, 4 infrastructure parts, 6 control plane parts; Apache 2.0 or CC BY 4.0), and the CNCF landscape's list of projects, for names and kinds only (Apache 2.0 or CC BY 4.0, without its Crunchbase data).
- **1c:** nothing new.
- **1d:** the packs themselves, by the learner, from the vendors' own pages.

## What 1b has to solve

Facts and line numbers: [the trial and Excalidraw](../notes/step-1/trial-and-excalidraw.md), [icons](../notes/step-1/icons.md).

- **One rule: the body decides.** The body is the invisible rectangle under a piece's icon and caption. After every finished change, one function puts each piece right: its icon and caption follow its body, and go when it goes.
- **Every copy gets its own identity.** Excalidraw copies BOB's data as it is, so a duplicated piece would pass for the original. Its `onDuplicate` and `onPaste` hooks are the place to renew it.
- **Actions that would break a piece** are blocked or caught: ungroup, flip, resize, lock, paste styles, double click, Cmd+click, the eraser.
- **Deleting a group asks** whether to keep its contents. Three ways lead there: the keyboard and trash buttons, the right-click menu, and Cut.
- **Groups get their own resize grips,** and always lie below what they hold.
- **From the trial:** Excalidraw's style panel is hidden for pieces, a half-drawn arrow is cleared, and a second arrow between the same two pieces is drawn beside the first.
- **The look** (dark or light) follows the board's background colour, which Excalidraw already saves and undoes. No separate field.
- **Icons are never saved into boards.** Their ids begin with `icon-` and use only letters, digits, `-` and `_`.
- The twelve extra shapes from Owl come as a section of the palette.
- **Also in 1b, from sections 7 and 8 of the design:** renaming a piece on the canvas; the learner's own note on it; switching a piece to another technology with its arrows kept; solid and dashed arrows with labels; the quiet mark on an arrow attached at one end only; recolouring in one undo step when the look changes, without touching colours picked by hand; a palette that can be searched and hidden; and the catalogue with about 40 services each of AWS, Azure and Google, which show the generic icon until 1d.

## What 1c has to solve

Facts: [Owl's iPad server](../notes/step-1/owl-ipad.md).

- **One table of commands** says for each whether a device may use it. A new command cannot be added without that decision.
- **Pairing that has run out must not reload the page.** In Owl it does, and unsaved strokes are lost.
- **A save whose answer is lost** must not look like a conflict with oneself: each save carries an id.
- **After sleep the iPad asks for everything again,** because events it missed never arrive.
- Names, cookies, header and ports (47926 to 47945) differ from Owl's, so both can run at once.
- An open board takes over the other screen's drawing without losing its place on the canvas.
- A board that was put in the Trash on the Mac says so on the iPad. Its strokes are already kept (1a).
- **While the question about another screen is open,** strokes are only in memory. Set them aside from time to time, not only on leaving.
- One request must hold the largest board: 16 MB of drawing and 24 MB of pictures are about 52 MB when sent.
- Pairing can be started and ended only on the Mac.
- **Icon packs (1d is built):** a device asks for `pack_icons` once, when it starts, and a board waits for the answer (`src/catalogue/packLoader.ts`). With all packs that is several MB. Adding and removing a pack and "Open page" (`add_icon_pack`, `remove_icon_pack`, `open_pack_page`) are for the Mac alone.
- **The page for the iPad carries the same content policy as the window,** as a header. Excalidraw always names a website (esm.sh) as a second source for its fonts, and only the policy keeps the page away from it.
- **A drawing file dropped on the board replaces it** in a browser. Decide what the iPad does.
- **Tap a piece, tap another: no arrow comes.** Excalidraw takes the end of an arrow drawn by two presses from the last move of the pointer, and a finger or a pen sends none between two taps (seen in WebKit, 2026-12-23). A drag works. BOB must bring the end to where the second tap is. Since round 2 a tap on an arrow button and a tap on the other thing make an arrow; whether that is enough is to be seen on the iPad.

## What 1d has to solve

Facts: [icons and icon packs](../notes/step-1/icons.md), and [what was checked for the plan](../notes/step-1d/packs.md).

- **The importer knows each vendor by the shape of its folders,** and refuses anything else.
- **Every SVG passes a filter** that keeps only drawing elements. Styles are checked, not dropped, or most Google and CNCF icons would turn black.
- **Google's icons come in three packs.** The catalogue's services need the "legacy" one too.
- **An open board shows new icons only after it is drawn again,** because Excalidraw never replaces a picture it already has.
- Limits: 1 GB for a zip, 20,000 entries, 512 KB for an icon.
- Icons of a pack that are not in the catalogue are found by search only.
- A piece whose pack is missing keeps its name and shows the generic icon.
- Packs are added and removed only on the Mac.
- **draw.io's extra icon sets** (icons.diagrams.net, named by the learner on 2026-12-23): which of them BOB could ship and which only the learner may add is in section 6 of [the icon notes](../notes/step-1/icons.md). An importer that also reads a draw.io library file would take any of them.

## After approval

Section 15 of the design gets a line that step 1 has these four parts, and sections 8, 12 and 14 get the calls above.
