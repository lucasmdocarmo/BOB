# BOB

BOB is a desktop app for learning system design by drawing it. What is built so far is step 1 without the iPad (parts 1a, 1b and 1d), step 2 and step 5. Part 1a, "boards that are kept": the Mac app, the list of boards, free drawing on a canvas, saving, safety copies and the Trash. Part 1b, "pieces, groups and connections": a palette of 379 pieces and technologies with icons, pieces that stay whole, groups in groups, arrows that attach, names and notes, and a dark and a light board. After the first try came Excalidraw's own drawing panel with twelve shapes and lining up, a palette that can stand anywhere, and arrow buttons on every side of a thing. Part 1d, "icon packs": the official icons of AWS, Azure, Google Cloud and the CNCF, from packs that you download. It was built from lists of the packs' file names and has not yet been tried with the real packs. There are four lists for five packs, none for Google's core products, so that pack is the least checked. Step 2, "Claude": a chat beside the canvas that knows the design on the board, on your own Claude plan and nothing else, and small changes that Claude proposes, BOB marks on the canvas, and you apply or discard. Step 5, "guided questions": a system design question that you work through in nine stages, in a document and on the canvas, with Claude giving hints, reviewing a stage, solving it with reasons or teaching it step by step. Lessons, part 1: boards that look drawn by hand, and a whole lesson on ticket sales with drawings that grow step by step. The iPad and Claude's checks while you draw come in later parts; the whole design is in [docs/superpowers/specs/2026-12-22-system-design-trainer-design.md](docs/superpowers/specs/2026-12-22-system-design-trainer-design.md).

## Run it

It needs macOS 13 or newer, Node 22.24 and Rust 1.96, the versions it was built with, or newer ones.

```bash
npm install        # once
npm run app        # the window, in development
npm run app:build  # the app itself: target/release/bundle/macos/BOB.app
```

`npm run app` must be the way a development build is started. A development build started any other way (`cargo run`, an editor's Run button) opens no library and says so in its window.

## Check it

```bash
npm run check
```

This runs, in order: the screen tests (`node --test`), the type check and the page build (`tsc`, `vite build`), `cargo fmt --all --check`, `cargo clippy` with warnings as errors, and every Rust test.

It also checks that the icons in the code are those of the `icons/` folder.

The screens and the Rust side agree on the commands through `tests/contract/samples.ts`. After a change to a command or to a type that crosses between them, run `npm run contract`: it writes that file again from the Rust types, and the type check of `npm run check` then fails where the screens no longer fit.

### The bench

The rules that keep pieces, groups and arrows whole are tested twice: as plain functions by `npm run test:screen`, and on the real canvas by the bench. The bench is a page of its own, without the app around it. It is not part of `npm run check` and never of the built app. **Run every scenario after any change in `src/canvas` or `src/pieces`:** undo, selection and what a press does are pinned nowhere else.

```bash
npm run dev        # then open http://localhost:1440/bench.html in Chrome
```

Each button at the top opens a board or runs a scenario, which moves the pointer and presses keys as a hand would. From the browser's console, `await window.bench.run("undo")` runs one, `window.bench.wrong()` lists what is not whole on the board that shows, and `window.bench.board()` gives the board to try things with. In a window that is hidden, open `/bench.html?raf=timer`: a hidden page gets no animation frames.

The bench runs in Chrome's engine and BOB's window in Safari's, so a change to the canvas is also tried by hand in the app. The Mac's menu, the time that an icon takes to show, and what a real double click does are seen only there.

## The pieces and their icons

- `catalogue/catalogue.json` holds every piece: its name, kind, vendor, icon, other names and search words. A new technology is one line there. Boards name an entry by its `id`, so an `id` is never changed or used again. A piece whose entry is gone still shows its name, with the icon of its kind.
- `icons/` holds the icons as they were fetched or drawn. `npm run icons` cleans them and writes `src/catalogue/icons.gen.ts`, which is never edited by hand. It refuses an SVG with scripts or outside references. Nothing is downloaded when the app is built or used.
- Product names and logos are trademarks of their owners. BOB shows them only to name the products in a drawing, and is not made, sponsored or endorsed by any of them. Where each icon comes from and under which licence is in [icons/NOTICE.md](icons/NOTICE.md).

## Lessons

- `lessons/<id>.json` is one whole lesson: its needs, nine chapters (one for each stage), drawings, hard parts, option cards and sources. The `id` is that of the question it belongs to, and `LESSONS` in `src/lesson/going.ts` names it. The first is on ticket sales.
- The JSON is made: change `lessons/make/<id>.mjs` and run `node lessons/make/<id>.mjs`. A test fails when the two differ.
- `node --test tests/screen/lessons.test.mjs` checks every lesson: its form, its sums, and that each drawing can be read. Nothing lies on anything else, no two arrows share a line, and no arrow runs through words.
- How a lesson is written and checked is in `.claude/skills/bob-write-lesson/SKILL.md`. Every sentence in it is BOB's own, and each fact about a product has the address and date of the page it was checked on.
- A lesson needs no Claude. Your place and your guesses are kept on this Mac, not in the library.
- New boards are drawn by hand in look. "Icons" in the bar of the board changes it, and "Drawn" changes it back.

## Icon packs

BOB does not ship the makers' icons. You download a pack from its maker's page and add it once; boards that were drawn before show the icons too.

| Pack | Page | What to download |
|---|---|---|
| AWS | [aws.amazon.com/architecture/icons](https://aws.amazon.com/architecture/icons) | "Icon package", not the PowerPoint toolkits |
| Azure | [learn.microsoft.com/azure/architecture/icons](https://learn.microsoft.com/azure/architecture/icons) | "Download SVG icons" |
| Google Cloud | [cloud.google.com/icons](https://cloud.google.com/icons) | "Core products" and "Legacy", two files. Not the category icons |
| CNCF projects | [github.com/cncf/artwork](https://github.com/cncf/artwork) | "Code", then "Download ZIP". It is large |

- On Home, open "Icon packs" below the Trash and press "Add icon pack". Choose the zip as you downloaded it, or the folder if your browser has unpacked it, as Safari does. BOB says which pack it is. Adding a pack again replaces it; "Remove" takes it away. After an update of BOB that reads packs better, add the pack again: the library keeps the drawings as they were cleaned.
- "Open page" shows the maker's page in your browser, only when you press it.
- An icon that BOB cannot take is left out. The common reasons: written words or a photo in it, more than 512 KB, or no size. So is one that cannot be read, is no whole SVG, has a style that could reach outside its file, would be too slow to draw, has an entity or a filter step that BOB does not know, or shows nothing. Home says how many were left out and names the first five. The rest of the pack is added, and a piece whose icon is missing keeps its name and shows the generic icon.
- A pack's icons that the palette does not list are found by its search. AWS's group signs, such as VPC, Region and Private subnet, are not taken from the pack.

To see what your packs give before BOB takes them, put only the packs (zips or unpacked folders) in one folder and run:

```bash
BOB_PACKS=/path/to/that/folder cargo test --offline -p bob-core the_real_packs -- --ignored --nocapture
```

It adds nothing to BOB. For each pack it prints the number of icons, their size, the time, each icon left out and why, and what in the icons is still to be looked at. Then it names the catalogue's entries and icons that no pack brought.

## Claude

BOB talks with Claude through the Claude Code program on your Mac, signed in with the Claude plan that you already have: Pro, Max or Team. There is no place in BOB for an API key.

**Set it up once:**

1. Install Claude Code. Settings (Cmd+comma), part "Claude", opens its page.
2. In Terminal, sign in with the account that has your plan:

   ```bash
   claude auth login
   ```

3. Turn usage credits off, on [claude.ai/settings/usage](https://claude.ai/settings/usage). Then Claude stops at your plan's limit and nothing is billed beyond it. BOB cannot see this setting.

Settings says whether steps 1 and 2 are in place and what is missing. "Test the connection" sends one short question, which counts toward your plan, and then says whether Claude Code confirmed that your plan paid for it.

**How BOB keeps to your plan:**

- Before every question it asks Claude Code how it is signed in. It goes on only with a Pro, Max or Team plan and with no API key beside it. What it does not know, it does not use. Enterprise seats are refused, because they can be billed by use and Claude Code does not say so.
- Keys and server settings in the environment are taken away before the program starts.
- While an answer comes, BOB reads who pays for it. BOB goes on only when Claude Code says that no API key is in use. When it says that a key or usage credits pay, or does not say it in a way that BOB knows, BOB stops that answer and every other one at once, and asks nothing more until you press "Try again" in Settings. That one question may have been sent by then. And if an update of Claude Code tells of credits in new words, BOB may miss it. Both are why usage credits should be off. If you press "Stop" before Claude Code has said who pays, BOB finds out with the next question.
- The model is Opus until you choose Sonnet or Haiku. Fable is not offered, because Claude Code may pay for it with usage credits without asking. A Pro plan may not have Opus; BOB says so when you ask.

**What Claude is given:** your question, up to 20 earlier messages of that board's chat, and the design as text: names, kinds, groups, connections with their labels, notes, BOB's comments and free words. With it go what you have selected, the language and tone from Settings, and whether you applied or discarded earlier changes. "Explain" adds the changes that it is about. On a board of a guided question, Claude also gets the question, the stage that your message is about, the marking guide for it and what you wrote in the document: that stage's answer whole, and of each other stage the first 3,000 characters. "Compare with a strong answer" takes what a good answer covers in all nine stages. "Write it" sends only what you typed into its box, with BOB's instructions and your language. BOB sends no picture, no file and nothing else from your Mac, and Claude Code's tools, connectors and web access are off. **Claude Code itself adds the email address of your Claude account** to what Claude reads, and BOB cannot switch that off. BOB does not store or show it, and asks Claude never to write it, but that is a request and no guarantee.

**What BOB cannot see:** a server address that somebody has put into Claude Code's own settings on this Mac. And if BOB is ended by force in the middle of an answer, the Claude Code program can run on until that answer is finished.

**The chat** stands right of the canvas; the button "Chat" shows and hides it. Ask for a hint and you get a hint, ask for the answer and you get the answer. When a question makes no sense, Claude is asked to say so, and why. What you have selected is named above the box, and the question is then about that. A part that an answer names is underlined: rest on it and the piece gets a ring, click it and the canvas goes there. "Stop" ends an answer and keeps the words that came, but no changes. Each board has its own chat.

**A change that Claude proposes** is only marked on the canvas until you press "Apply". Each change has a tick, so you can leave some out. Applying is one step: Cmd+Z takes all of it back. "Discard" takes the marks away. An older proposal has "Show these changes" in place of "Apply". When nothing of it fits any more, the card says "This no longer fits your drawing." and has only "Discard". Claude can add, connect, rename, swap and remove, at most 12 changes in one answer. The solution of a stage on the canvas can have 40. Whole diagrams from a description come in a later part.

**Explain** is a button on the card of a proposal, before and after "Apply". Claude says why it proposed this. The parts that the answer names light up on the canvas. It changes nothing on the board. A second press for the same card and drawing goes to the answer that is there.

### Trying BOB without Claude

A development build (`npm run app`, BOB Dev) takes a stand-in in place of the real program when there is one in its data folder. It sends nothing anywhere and plays recorded answers:

```bash
cp -R crates/bob-core/tests/stand-in "$HOME/Library/Application Support/study.bob.desktop.dev/stand-in"
```

The file `answer` in that folder names the recorded answer to play, and `auth.json` says how it is signed in; `claude` there explains the rest. **A development build never asks the real Claude.** Without the stand-in it says that Claude Code was not found. `BOB.app` never looks for a stand-in. All tests use the stand-in.

What you typed or drew makes no difference, and only `solve` and `teach` look at the button. In the repo `answer` says `whole`. These are the ones to try the buttons with:

| Write into `answer` | Press | It gives |
|---|---|---|
| `solve` | "Show me the Answer" | Changes to the board with reasons, and a line for the document |
| `solve` | "Show another way" | Another solution |
| `solve` or `teach` | "Teach Me" | Four steps. In stages 1, 2, 3, 4 and 9 they are others than on the canvas |
| `review` | "Submit Answer" | A review with "Not ready yet" |
| `whole` | "Submit Answer" | "Use a cache." and "Claude did not say whether this stage is ready." |
| `question` | "Write it" | A question about a parking garage |
| `odd` | "Send" in the chat | The warning "This question does not fit here" |

Use another question than Ticket sales for "Solve This Stage" and "Teach Me": that one has a lesson, and BOB takes the answer and the steps from there. The other recordings are for what can go wrong, such as `limit`, `cut` and `slow`.

## Guided questions

A question is a system design task, such as a URL shortener, that you work through as in an interview. Home lists them under "Challenges": four that come with BOB, in English (Ticket sales, URL shortener, News feed, Chat system), and under "My challenges" your own.

"Start" makes a board with a document beside it: an attempt. It is also in "Your boards", and you can rename it, put it in the Trash and put it back like any board. The attempt keeps its own copy of the question. "Continue" opens the attempt that you worked on last; it is "Open" once that is finished. "Start again" makes a second one, and the first stays. "Learn" opens the lesson of a question that has one.

**The nine stages:** Requirements, Back of The Envelope, Core Entities, API Design, Data Flow, System Design, Enhancements, Deep Dives, Any Questions? "Enhancements" is about failures, security and growth. Stages 1, 2, 3, 4 and 9 are answered in the document, 5 to 8 mostly on the canvas, with words for what a drawing cannot say. A row under the title bar has the nine stages with number and name, and the open one is filled there and marked in the document. You can press any stage at any time. Each question ends with how much is enough. The bottom row has "Document | Both | Canvas". In "Canvas" the question of the open stage stands there too.

**The two buttons** stand under the document, or in the bottom row when no document shows. They go by the state of the stage:

| The stage | Its mark | Buttons |
|---|---|---|
| Empty, or with your own work | | "Solve This Stage", "Submit Answer" |
| Has BOB's solution | "Solved" | "Teach Me", "Submit Answer" |
| Was reviewed | "Submitted" | "Teach Me", "Next Stage" |
| Was reviewed, and you changed it | "Submitted, changed since" | "Teach Me", "Submit Answer" |

Stage 9 has "Finish Question" as well, and no "Next Stage". Under the buttons is a small way to a solution: "Show me the Answer" after a review, or "Show another way" when the stage has BOB's solution.

**From an older BOB:** attempts with seven stages are brought over when this BOB opens the library for the first time. Your words, marks and chat go to the stage that they belong to, and "Core Entities" and "Data Flow" begin empty. The attempt keeps its old questions. Before that BOB puts a copy of the library beside it (see "Where the boards are").

**Hints:** ask in the chat. It knows the stage that is open.

**Submit Answer** asks Claude for a review. Your document and the board go along as text, with the question, the guide and the chat so far, as with every message about a stage. Pen lines, pictures, shapes without words and arrows that join nothing cannot go along. It says what is right, then what is wrong or missing, without solving it, and ends with "Ready" or "Not ready yet". The stage gets that as a mark in the row, a tick or an open ring. BOB never moves you on: under the review is a button "Go to stage" with the next one, also when this one is not ready. With no words for the stage, and in stages 5 to 8 nothing on the board that Claude can see, BOB says so and sends nothing. A review that you stop leaves the mark as it was. A whole one without a verdict counts as submitted, and the older verdict goes.

**The notes on the canvas:** after a review of a written stage, or with a solution's lines for it, the beginning of your answer stands as a note on the canvas. "more" in a note opens the document at that stage. Claude does not get the notes.

**Solve This Stage** asks you first what you would do. Type a line, or none, and press "Show me the Answer". "Check my Answer" has Claude look at your line and does not solve the stage. "Cancel" and Escape send nothing. Claude then proposes a solution, each change with a reason and a tick:

- The marks on the canvas follow the ticks. Point at a line to see its change. Press it and the canvas goes there, and shows alone when the change does not fit beside the document.
- If you untick a new piece, what depends on it goes too, and says which piece it needs.
- "Apply" changes the board in one step, which Cmd+Z takes back. Ticked lines for the document are added below your own words. Cmd+Z does not take those back. The card then has "Teach Me".
- When pieces have no arrow, the card names them. "Add the missing connections" asks Claude for those.
- A solution on the canvas can bring up to four comments, a few words beside a piece. "Hide comments" in the bar of the board hides them all, and "Show comments" brings them back.
- Where the question has a lesson (Ticket sales), "Show me the Answer" opens the chapter of that stage and asks Claude nothing. "Put this on my board" draws its answer in a frame "BOB's answer" beside your drawing. A later stage adds to that frame what is new, and takes away what BOB drew and the later stage no longer has. What you changed yourself stays.

**Teach Me** opens a window over the board that explains the answer of the stage in steps. The parts that a step is about light up on the canvas. "Back" and "Next" or the arrow keys turn the steps, and "Play" goes through them by itself. Drag the window by its upper edge, and make it larger at its corner. It changes nothing on the board. With a lesson the steps come from there. Else Claude writes them once and BOB keeps them. When your work has changed since, the window says so and offers "Make new steps". "Explain more", "Make it simpler" and "Give an example" ask about the step in the chat, each once for a step.

**A second press** does not ask Claude the same again:

- While a solution waits in the chat, BOB goes there and says "BOB's answer is waiting in the chat. Press Apply there."
- For a solution that brought nothing, BOB goes to that answer and says "Change something first to ask again." It forgets this when it quits.
- For a line that was checked, it says "Claude has checked this line already. Its answer is in the chat."
- For "Compare with a strong answer" on the same work, it says "Nothing has changed since you submitted this."

**Finish Question** in stage 9 ends the question and asks Claude nothing. A panel "Question finished" lists the stages: whether the answer is yours or BOB's or the stage was skipped, and the last verdict. "Go to stage" opens one, "Back to Boards" leaves, and "Start again" makes a new attempt. After "Close" you can go on working. "See Result" shows the panel again.

**Compare with a strong answer** is a button in stage 9 of the document. Claude holds your design against one strong answer, in words. It changes nothing.

**The marking guide** says what a good answer covers and what often goes wrong. "Show the marking guide" is in stage 9. Before that BOB does not even send it to the screen. Claude gets it with each message about a stage, to judge by, and is told not to quote it.

**A question of your own:** on Home, type what you want to design, such as "Design Dropbox", or paste a brief of up to 8,000 characters, and press "Write it". Claude writes the question and its guide in the language chosen in Settings, which can take a minute. A question that does not arrive whole is not kept, and your words stay in the box. "Remove", pressed twice, takes a question of your own away. Its attempts stay.

**What costs a request on your plan:** each of these presses is one request, unless BOB says that it did not ask.

- Sending a chat message, or one of the offered questions
- "Submit Answer"
- "Show me the Answer" where the question has no lesson, and "Show another way"
- "Check my Answer"
- "Add the missing connections"
- "Explain"
- "Teach Me" when there are no steps for the stage yet, and "Make new steps"
- "Explain more", "Make it simpler" and "Give an example"
- "Compare with a strong answer"
- "Write it"
- "Test the connection" in Settings

"Stop" does not give back what was asked. Nothing is sent by itself. These cost nothing: starting and continuing a question, moving between stages, writing and drawing, "Solve This Stage" before you answer it, a lesson and what it puts on your board, steps that are there already, ticks, "Apply", "Discard", "Go to stage", "Next Stage", "Finish Question", the marking guide, "Remove", and "Check again" and "Try again" in Settings.

**Where your answers lie:** in the library (see below), with the board they belong to: the words of each stage, the marks, the chat and the copy of the question. Your own questions are there too. An answer can have 10,000 characters. It is saved as a drawing is. Emptying the Trash removes a board with its document.

## Where the boards are

Everything BOB keeps is one SQLite library:

| Started with | Folder |
|---|---|
| `BOB.app` | `~/Library/Application Support/study.bob.desktop/` |
| `npm run app` | `~/Library/Application Support/study.bob.desktop.dev/` |

So trying things in development never touches the real boards. The icon packs that you added, the guided questions with your answers, the chats and the settings are in the library too. Once this BOB has opened a library, an older BOB refuses to open it. Before this BOB changes an older library, it puts a copy beside it, named after the form that comes next: `bob.before-7.db`, or `bob.before-7-2.db` when there is one already. Nothing removes these copies but you.

While BOB runs, the library is three files that belong together: `bob.db`, `bob.db-wal` and `bob.db-shm`. The newest strokes can be in `bob.db-wal` alone. To copy or back up the library, quit BOB first: it then folds everything into `bob.db` and removes the other two. Copy `bob.db`. Never put a `-wal` file beside another `bob.db`.

## What BOB keeps for you

- A drawing is saved one second after the last change, and at the latest ten seconds after the first one.
- Safety copies of the drawing, out of sight: one after every ten minutes of drawing (two minutes when something was erased), one before much is erased at once, and one whenever a drawing gives way to another. The newest 20 stay, and the last one of each day for 30 days.
- When a board was changed on another screen and you choose "Load theirs" or "Keep mine", the other drawing is set aside. "Bring it back" shows it again, and sets aside the one that was there. The button stays until you use it, close the line or leave the board. If you leave the board before you choose, your drawing is set aside too, and BOB offers it when you open the board again.
- When a board cannot be shown, "Bring back the last drawing" shows the newest safety copy, and then the ones before it.
- A board moved to the Trash stays there for 30 days.
- The words of a guided question are saved like the drawing. Safety copies are made of the drawing only.

## On the canvas

- **The palette** ("Pieces") stands at the right. Drag it by its upper edge to the left, back to the right, or to any place on the canvas; the button beside the name changes the side. BOB remembers where it stands.
- **The drawing panel** stands at the left: colours, lines, layers and twelve shapes. The button beside it hides it. For BOB's own pieces and groups it offers no colours, because those say what a piece is.
- **Colours by kind:** each kind of piece has its colour, the same on every board, such as one for databases and files and one for queues and logs. A list on the board says what the colours there mean. Its cross hides it, and "Show what the colours mean" in the menu at the top left brings it back. Pieces from before there were colours stay as they are until you choose "Colour by kind" in that menu.
- **Lining up** is in the drawing panel when two things or more are selected, and spreading out from three on. A shape made of several parts, a piece and a group each count as one thing, so with a single one there is nothing to line up.
- **Arrow buttons** show at the four sides of what the pointer is over, or of what is selected. Click one, then what the arrow goes to; or drag from the button. Escape or a click on the empty board gives up.

## Known and accepted in part 1a

- Quit from the Dock's menu, Cmd+Tab then Q, and logging out do not ask. BOB saves when its window loses the focus, so little is lost; if saving was failing, everything since the last save is. "Quit BOB" in the menu, Cmd+Q in the window and the red button do save first.
- A picture pasted in the last moment before leaving can come back as an empty box.
- After a single tap with the arrow tool, undo waits until the arrow is finished.
- While the question about another screen is open, new strokes are kept only on leaving. Part 1c looks at it again.

## Known and accepted in part 1b

- Excalidraw draws its own small handles just outside BOB's around a selected piece or group. They do nothing.
- "Delete" asks about one group with something in it. Everything selected, or several things together, go without a question. One undo brings them back.
- While a copied group still lies on its original, a single piece dragged out of one of them can change which group the piece left behind belongs to.
- A larger group always lies under a smaller one, also after "Bring forward".
- The eraser end of a pen can take a group with everything in it. One undo brings it back.
- A sixth arrow on the same side of a piece lies on the first. From the second on the arrowheads overlap.
- An end of an arrow dragged on to its own beginning leaves an arrow that nobody can see. One undo brings it back; leaving the board without that loses it, because such an arrow is never saved. A very quick drag near the corners of two pieces can, rarely, leave one too.
- With two pieces exactly 10 px apart, side by side or one below the other, an arrow dragged from the icon can end up attached to neither: Excalidraw fails there. Choose the selection tool and that arrow is gone; move one piece a little and draw it again.
- After one click on an icon with the arrow tool, with the pointer over a piece close by, Escape and Enter may not end the arrow: Excalidraw fails there too. Choosing the selection tool ends it.
- A plain line begun on a piece and dragged back to its start, or ended there with Escape after two clicks, leaves a line that nobody can see. It is never saved.
- Two clicks with the arrow tool that draw nothing still count as a change, so the board moves up in the list.
- A text started near the middle of a piece or a group is centred there by Excalidraw. It can be dragged away.
- An undo can change only what is selected: Excalidraw records that as a step of its own.
- Cloud services and CNCF projects show the icon of their kind until their pack is added. `azure-rbac`, `gcp-managed-kafka`, lima, meshery and openfeature name no pack icon, and keep the icon of their kind.
- Whether the palette shows is forgotten when a board is opened again. Where it stands is kept.
- A thing lined up on to a group becomes a member of it, as when it is dragged there. One undo brings it back.
- Straight and round arrows aim at the middle of a piece with its name, because Excalidraw keeps no other place for them. Between names of one and of two lines they are slightly aslant. Right-angle arrows meet the middle of the icon.
- An arrow from a button at a shape of several parts (Cylinder, User, Data store) can run through the shape while it is dragged. It is put right when the shape is let go of. With the straight and the round line it ends at the nearest part.
- After an undo of lining up or of another line type, a straight or round arrow can come back a few pixels beside its old place: one that was drawn by hand to a thing with rounded corners, and one at a diamond or a turned shape, there by up to 6 pixels.
- Between two pieces that stand less than about 45 pixels apart and a little out of line, Excalidraw leads a right-angle arrow through a loop while one of them is dragged. BOB takes the loop out when the board is opened or a name changes, and not before. Further apart there is none.
- A straight arrow that leaves by the side away from its goal is led to the near side by Excalidraw as soon as one of the two moves, and an undo does not bring the old side back.
- A box let go of exactly 10 pixels from another with the ends of their arrow in line makes Excalidraw fail, and the box goes on following the pointer.
- On a board from before this round, a piece on the upper or lower edge of a group can change its group when it is opened, because a piece now belongs where the middle of its icon is.
- An Excalidraw file dropped on the board in a browser replaces the drawing (one undo brings it back). The Mac window never passes a dropped file on. Part 1c decides what the iPad does.

## Known and accepted in part 1d

- A piece of an icon that only a pack knows, not the catalogue, shows the unknown icon after its pack is removed. Its name stays.
- When a newer pack gives an icon another name, a piece that used the old one shows the unknown icon, or its kind's, and keeps its name.
- While the picker of "Add icon pack" is open, "Quit BOB" does nothing, as macOS wants it: close the picker first.
- A drawing made to be slow, such as a filter that is used very often, can still hold the window for seconds. The makers' packs are not expected to have one.

## Known and accepted in step 2

- After Cmd+Z of a change that was applied, Claude is still told that it was applied. It sees the board as it is now with every question.
- When a board cannot be saved and you press "Leave without it", changes that you had applied since are lost with the rest, but the card still says "Applied". Ask Claude again.
- A new arrow that Claude proposes goes around what is in its way when any two free sides allow it. Between far or crowded pieces some still cross something. Drag them away, or move a piece.
- When you move a piece so that an arrow would run through it, BOB leads that arrow anew as you let go, also one that you had bent by hand. Cmd+Z brings the old way back. Its words can then touch another line, and an arrow whose piece ends up right at its bend can lose its head. Move the piece a little further.
- On a round arrow with a bend, the words of a proposal can stand up to 23 pixels off until it is applied.
- On a very large board, with well over a thousand things on it, dragging can be jerky while a proposal is marked. Apply or discard it first.
- Two connections between the same two pieces in one proposal become one arrow.
- If the disk is full at the moment an answer is complete, that answer is lost.
- Right after a question is sent, undoing and redoing what you type next can bring that question back into the box. Nothing is sent by it.

## Known and accepted in step 5

- The document has no safety copies. Cmd+Z brings back what you deleted only until you open another stage, hide the document, leave the board, or lines from Claude come in. After that it is gone.
- The document is not part of a safety copy: bringing a drawing back leaves your words as they are.
- What you typed in the chat, as a guess or for a question of your own, and did not send, is gone when BOB quits.
- BOB does not keep which changes you unticked. After a new start the card says "Applied" over the whole list.
- "Submitted, changed since" stands only at the open stage. Stages 5 to 8 share one drawing, and what you draw for one would mark the others.
- A question of your own can come with a thinner marking guide than the four of BOB: no common mistakes, or fewer than two deep dives.
- When what Claude writes for your own question cannot be read as a whole question, it is not kept, although your plan has paid for it. The same holds when you press "Stop" or quit BOB before it is done.
- A solution of a written stage can also propose a change to the board. You see it, and can untick it.
- In stage 8, one or two parts looked into closely are enough for "Ready".
- After you remove a question of your own, move the pointer before you press "Remove" or "Write it" again. A press on the very same spot does nothing, so that a slow second press costs nothing.
- While an answer comes, the Tab key goes from the chat's box to "Stop" and from there out of the chat. The next keys are for the drawing then.
- **The widths of the document and the chat:** pull the edge between a panel and the canvas, or go to it with the Tab key and use the arrow keys. A double click gives the usual width back. BOB remembers both. In a window with too little room a wide panel gets narrower, and in a larger one it has its width again.
- **Dark and light:** Settings, General, has the look of BOB itself ("App", dark at first) and of each new board ("New boards", white at first). A board that exists changes only by "Dark board" or "Light board" in its bar.
- In a narrow window the document lies over the canvas. Between two panels the drawing tools stand in two or three rows. At about 960 pixels a first design has no room between the panel of colors and the chat either: hide the chat to see all of it. The same holds in a wider window when Claude adds much to a board that already has pieces.
- BOB's window cannot be made smaller than 960 by 650. At that size, a message that something failed can turn the canvas of an attempt to Excalidraw's phone layout.

## Other things to know

- BOB itself opens no connection to the internet. Your questions go to Claude through the Claude Code program, and the buttons that open a page have your browser show it. The Rust crates and the npm packages are those of `Cargo.lock` and `package-lock.json`, and the `cargo` commands of `package.json` run with `--offline`.
- `trials/` holds the two throwaway trials of step 0. It is deleted after the iPad check of step 0.
- The plans are in `docs/superpowers/plans/`, the look of the screens in `docs/superpowers/mockups/2026-12-22-front-end.html`.
