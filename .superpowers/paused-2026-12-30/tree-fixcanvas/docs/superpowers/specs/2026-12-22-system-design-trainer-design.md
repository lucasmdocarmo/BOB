# BOB: a visual system design trainer

Written 2026-12-22. Status: approved by the learner on 2026-12-22, after a fresh reviewer checked it against Owl's and Excalidraw's code. Steps 1 (without the iPad), 2 and 5 are built. On 2026-12-26 the learner moved the challenges forward: see section 15.

"Owl" below is the existing app in the `TAO` folder. It is read-only for this project: parts are copied from it, and nothing in it changes.

Lines marked **(Call)** are decisions made for the learner while writing this, to be checked while reading. Everything else was asked for or agreed.

## 1. Intent

Learn system design and software architecture by drawing it, and be ready to talk about it in an interview.

The learner picks a question, gets a blank canvas, and builds a design from real parts: databases, gateways, queues, Kubernetes, cloud services. Claude watches the design all the time and says what is wrong, what is risky and why, on the part it concerns. It also turns the design into short stories that are easy to remember and to say aloud.

For now there is one learner, on their own Mac and iPad. Others may use it later, so nothing should make that impossible.

## 2. Goals

- **Continuous checking.** Claude judges every meaningful change. Findings show on the piece itself, with a hover window, at four levels: suggestion, warning, mistake, critical.
- **Guided challenges.** Each starts blank and moves in stages. Every stage asks the learner to think, ask, or let Claude solve and explain it.
- **A free canvas** with Excalidraw's tools, plus a palette of real components with real icons and nested groups, in the style of Eraser and draw.io.
- **Diagrams from a prompt.** Describe a system and get an editable diagram on the same canvas. Ask for changes the same way.
- **Interview stories.** Narrative texts with memory hooks and trade-offs, linked to the diagram, that come back later for recall.
- **Trade-offs as options** to explore, not only as text.
- **Mac and iPad,** from the start.
- **Only the plan the learner already has.** Never an API key, never credits.

## 3. Non-goals for the first version

- Interview mode with a clock, breaking the design on purpose, animated requests, and the weak-spot map. They are wanted later (section 17).
- Live drawing by two people at once.
- Sequence diagrams and entity-relationship diagrams. **(Call)** Architecture and flowcharts come first, because the other two need their own kinds of pieces and layout.
- A diagram-as-code text panel like Eraser's. **(Call)**
- Windows and Linux builds. Nothing should rule them out.
- Generating infrastructure code or deploying anything.

## 4. Anti-goals: failure even if it works

- Anything billed to an API key or to usage credits by the app's doing.
- Findings that flood the canvas, or that nag about parts the learner has not reached yet.
- A finding about a design that has already changed.
- Claude moving, deleting or redrawing the learner's work without being told to.
- Solving a stage before the learner had the chance to think.
- Losing a drawing.

## 5. Constraints

- **Plan only.** Claude is reached through the Claude Code program on the Mac, signed in with a claude.ai plan. Section 11 says how that is enforced.
- **Other users later.** Anthropic's pages say developers may not route requests through users' plan credentials on their behalf, and they do not say whether an app may start the user's own signed-in program. This must be settled with Anthropic before the app is given to anyone else.
- **Work rules (Brainiac).** The coding agent runs no git command without approval for that command, never runs Claude headless, and installs nothing outside the repo. So **the learner runs every live test of Claude**; automated tests use a stand-in program.
- **No emojis** in the app or in what Claude writes, as in Owl.
- **Speed.** Owl's notes quote published averages of about 7 to 11 seconds for a short Claude verdict, through the API. Starting the Claude Code program comes on top. The time on this plan has never been measured (section 15, step 0).
- **Versions.** The same as Owl: Tauri 2, React 19, Vite 8, TypeScript 7, Excalidraw pinned to 0.18.1. The Rust edition and toolchain follow what is installed (1.96).

## 6. Approaches considered

### Who judges the design
1. Built-in rules for each challenge, with Claude as tutor. Instant and free of plan use, but limited to what was written in advance.
2. **Claude judges everything, continuously. Chosen by the learner.** Works for any design and any question. Costs a wait of some seconds and plan use for each check.
3. A traffic simulator. Very visual, but by far the most work, and weak on questions like consistency.

What softens the cost of 2: checks run on pauses, identical designs are never checked twice, and each challenge carries a marking guide so that verdicts stay consistent.

### The canvas
1. **Owl's Excalidraw canvas. Chosen by the learner.** Already working on the Mac and the iPad, free drawing included.
2. React Flow. Made for node diagrams, but has no free drawing and would start from zero.
3. Embedding draw.io. Large, and hard to connect to continuous checking.

### Making diagrams from a prompt
1. **Claude describes the diagram, the app draws it (Call).** Claude returns a list of pieces, groups and connections. The app checks it, lays it out and places ordinary pieces. Reliable, tidy, and every piece is one the checker understands.
2. Claude writes Excalidraw's own format. Every coordinate is a guess, and the result is long, slow and often crooked.
3. A text language beside the canvas, like Eraser's. Good for people who like code, but it is one more thing to learn. Eraser's own help says a significant edit to the code resets the manual layout.

### Where it lives
1. **A new app in the BOB repo, with parts copied from Owl (Call).** Owl stays untouched and each app can change freely.
2. A new page inside Owl. Rejected: Owl is read-only here.
3. A library shared by both. Rejected for now for the same reason. It can be revisited if the copies drift apart.

## 7. The screen

```text
+--------------------------------------------------------------------------------+
| Boards  URL shortener            Saved   Chat   Earlier versions     Live: on  |
+--------------------------------------------------------------------------------+
| 1 2 3 (4) 5 6 7  Question?  Document|Both|Canvas  [Solve this stage] [Finish]  |
+----------------------+------------------------------------------+--------------+
| DOCUMENT             |  palette   +-- AWS REGION -------------+ | CHAT         |
| Brief                |  [search]  | +-- SERVICES -----------+ | | Coach / Tell |
| Requirements         |  Data      | | [api]--->[cache] (!)  | | |              |
| Numbers              |  Compute   | |   |                   | | | Claude: ...  |
| API and data         |  Messaging | |   +---->[postgres]    | | | You: ...     |
| Stage 4: your turn   |  Network   | +-----------------------+ | |              |
| ...                  |  ...       +---------------------------+ | [ask...]     |
+----------------------+------------------------------------------+--------------+
| 1 critical  2 warnings  1 suggestion                              [Generate]   |
+--------------------------------------------------------------------------------+
```

The sketch shows the whole plan. "Live", the badges and the line of findings come with step 3, "Generate" with step 4, and the story with step 6. "Finish" stands for "Finish stage".

- **Home** lists the challenges, the learner's own boards, and the stories due for recall today (step 6).
- **The row of stages** stands under the title bar on an attempt, and only there: the seven numbers, the question that opens the stage, "Document | Both | Canvas", "Solve this stage" and "Finish stage". A stage that Claude reviewed has a mark, a tick for ready and an open ring for not ready, told in words too. It is not there while an earlier version is looked at.
- **Left: the document** of an attempt. The brief, the learner's answers for each stage, and from step 6 the story. The switch in the row shows Document, Both or Canvas, as in Eraser. In a narrow window the document lies over the canvas.
- **Middle: the canvas,** with a palette that can be hidden, and that stands at the right, at the left or anywhere on the canvas. Excalidraw's drawing panel is at the left, with twelve shapes and lining up. Every thing has arrow buttons on its four sides, as in draw.io.
- **Right: the chat,** which can be hidden. Where the window has no room for it, it lies over the canvas.
- **Links between text and diagram.** A part named in the story, the chat or a finding is a link: hovering lights up the piece, clicking goes to it.
- **Look (Call).** A dark canvas by default, in the style of the learner's Eraser screenshots:
  - rounded groups with a tinted fill and a small title tag at the top left;
  - an icon with its caption underneath;
  - right-angle arrows, solid or dashed, with short labels.
- **A light look (Call)** can be picked for each board. It is saved with the board, so the Mac and the iPad show the same.
  - Both looks use real colours. Excalidraw's own dark theme is not used, because it only inverts the drawing with a filter.
  - The role of a colour is not written down. It is read from what a part is (a caption, a title tag, an arrow) and, for a group, from how deep it lies in others. So a group that is dragged into another one takes the inner colours by itself.
  - The look of a board follows the brightness of its background. "Light board" and "Dark board" change the background and recolour BOB's parts in one undo step. Colours the learner picked by hand stay, except the two inks of the looks themselves. Words on a fill picked by hand take the ink that can be read on it.

## 8. Pieces, groups and connections

Claude is sent a written description of the design, not a picture. So every part on the canvas has to say what it is.

### A piece
- One group of three Excalidraw elements: a **transparent rectangle** (the body), the icon as a picture, and the caption as text.
- The body carries the data in `customData`: catalogue id, kind, the generic part it stands for, technology, label, the learner's own note, and a format version. Kind and generic part are copies from the catalogue, for when an entry is gone. The icon's file is not stored: it is worked out from the entry.
- **The body decides.** The icon and the caption are laid out from it after every change. A part that was moved, turned or erased alone is put back, outside undo, so an undo never stops at a correction. What a newer version of the app wrote is left as it is.
- Arrows attach to the body.
  - Arrows made by the app can only attach this way: in the 0.18.1 code, the published conversion attaches arrows to rectangles, ellipses, diamonds and text, not to pictures.
  - Arrows drawn by hand can also catch the icon or the caption. The app then moves that end to the body. The canvas trial tests this.
- A piece is renamed in a field of the app's own (Enter, a double click, or the bar over it). The caption shows the name, and is put back when it is changed in another way.
- Icons keep their proportions and cannot be rotated or flipped, which Microsoft's terms require for Azure's.

### A group
- A rounded rectangle with a title tag: region, zone, VPC, subnet, cluster, node pool, service boundary, or a plain group. Groups nest. A zone is an availability zone: what fails together, which the questions about failure ask for.
- A piece belongs to the smallest group that contains its centre. Nothing about it is stored. While a copied group lies on its original, each keeps the pieces that lie in it as their twins lie in the other.
- **The app keeps contents together:** moving a group moves what is inside it, and deleting a group asks whether to keep the contents. It asks about one group; when more is selected, all of it goes, and one undo brings it back. Excalidraw's own frames cannot be used, because its code skips frames when adding to a frame, so they do not nest.

### A connection
- An arrow attached at both ends, with an optional label such as "HTTPS" or "reads, 10k/s".
- Solid means someone waits for the answer. Dashed means it happens later, or is telemetry.
- An arrow attached at one end only gets a quiet mark: "not connected, so Claude can't see it".

### Anything else
- Shapes with text drawn by hand are described to Claude as "a box labelled ...", so rough sketches count too.
- Freehand strokes and pictures are not described.

### The catalogue
- One data file. Each entry has an id, name, kind, vendor, icon, other names, and search words.
- **Generic parts** for thinking first: "Cache", "SQL database", "Queue". **Specific technologies** for deciding later: Redis, PostgreSQL, Kafka. A piece can be switched from one to the other without losing its arrows.
- Kinds:
  - clients and edge: browser, mobile, DNS, CDN, firewall
  - entry: API gateway, load balancer, reverse proxy, ingress
  - compute: service, worker, scheduled job, batch, function, container, Kubernetes parts
  - data: SQL, document, key-value, wide-column, graph, search, time-series, vector, object storage, warehouse
  - cache
  - messaging: queue, log, publish and subscribe
  - processing: stream, batch
  - observability: metrics, logs, traces, dashboards, alerts
  - security: sign-in, permissions, secrets, keys
  - flowchart: start, step, decision, data, document, note
- **Cloud services (Call).** The repo's catalogue names the common services of AWS, Azure and Google Cloud, about 40 each, with their kind and the ids of their icon in the packs. They can be used without a pack. A pack adds their pictures. `azure-rbac`, `gcp-managed-kafka`, lima, meshery and openfeature name no pack icon, and keep the icon of their kind.
- Cloud native tools come from the CNCF landscape's list, starting with its graduated and incubating projects. The list is Apache 2.0 or CC BY 4.0, except its Crunchbase data, which is not used.

### Icons
| Source | How it gets in |
|---|---|
| Generic parts | The app's own simple line icons, in the repo |
| Kubernetes | In the repo. Apache 2.0 or CC BY 4.0. |
| Well-known products | Simple Icons, in the repo. The project is CC0; each brand's trademark still applies. |
| AWS, Azure, Google Cloud, CNCF logos | **Icon packs added by the learner** |

- **Why packs (Call):** the vendors' pages allow their icons in diagrams, but none of the pages read says that an app may ship them. So the learner downloads each official pack once, and "Add icon pack" reads it into the app's own library file, so that a copy of that file has everything. Nothing from a pack goes into the repo.
- **The rest of a pack (Call):** every other icon that BOB reads from it can be found by search, named from its file (Google's core products and the CNCF: from its folder), and stays out of the palette's lists. It needs no kind, because Claude judges by the name.
- A piece whose pack is missing shows the generic icon for its kind and keeps its name. A piece that only a pack knows shows the unknown icon while its pack is missing; its name stays.
- Imported files are treated as untrusted: size and count limits, only SVG, and no file of a pack is written to the disk. Every SVG is written anew from what a filter knows, so scripts and outside references do not get through.
- **Ids:** `icon-<maker>-<slug>`, with the makers `aws`, `aws-res`, `azure`, `gcp` and `cncf`. The slug is the icon's name in small letters, without category, size, date or number. Boards never save these pictures.
- **Calls (part 1d):**
  - Packs are added and removed on Home. If Home is left while a pack is still being read, an open board gets the new icons at its next change.
  - One button takes the zip or the unpacked folder of any pack, and BOB says which pack it is.
  - An icon with written words or a photo in it is left out and counted. Home names the first five and says how many more.
  - Left out on purpose: the signs of AWS that are made for a dark or a light board only (AWS Marketplace too), the category icons of AWS and Google, and the 13 group signs of AWS: AWS Account, AWS Cloud logo, AWS Cloud, AWS IoT Greengrass Deployment, Auto Scaling group, Corporate data center, EC2 instance contents, Private subnet, Public subnet, Region, Server contents, Spot Fleet and Virtual private cloud (VPC).
  - CNCF logos stand on a white tile, because many would vanish on a dark board.
  - An entry that has an icon in the repo keeps it when a pack is there. Google's core icons go before the legacy ones.
  - "Open page" shows the maker's page in the browser. It is the only thing in the app that leads to the internet, and only when pressed.
- An icon is stored once in the catalogue, not copied into every board. Exports include the icons they use.

## 9. Continuous checking

### When a check runs
- A check follows a change in **meaning**: a piece, group or connection added, removed, renamed, switched or moved to another group; a label or note edited; a document answer edited. Moving a piece within its group, colours and freehand strokes do not count.
- It starts after two seconds without a change **(Call; tuned after the timing test)**, and never during a drag.
- **One check at a time for each board.** If the design changes meanwhile, the check is left to finish, and a new one follows. Stopping it would waste plan use, and steady building would mean no check ever finished.
- A finding is shown only if the pieces it concerns have not changed since the check began.
- The same design at the same stage is never checked twice: the stored answer is used. Undo costs nothing.
- **A daily allowance (Call).** Live checking stops for the day after a set number of checks, so it cannot use up the plan the learner needs for other work. The number is a setting and can be switched off. Its starting value comes from the trial in step 0. Chat, "Check now" and everything else the learner asks for are not held back by it.
- Checking pauses by itself when the app is hidden, when nothing has changed, and when the plan's limit is reached. The learner can switch it off, and "Check now" always works.

### What Claude is given
- The challenge, its marking guide and the current stage.
- The learner's document answers.
- The design as text, with short ids: `p3 Redis (cache) in g1`, `p1 -> p3 "read", waits`. Connections are read from the arrows themselves, never from the list a piece keeps of its arrows: that list can still name one that is gone (seen in part 1b).
- What changed since the last check, the findings still open, and what was settled by disagreement.

### What comes back
One finding per line, in a fixed form, so the first can show while the rest are still being written:

- **level**
- **on**: the ids it concerns (pieces, groups, connections or a document section)
- **title**: up to 60 characters
- **why**: one or two sentences
- **fix**
- **hook**: a short line to remember
- **state**: new, still true, or solved

A line that does not fit the form, or that names an id that does not exist, is left out. If nothing can be read, the status line says so and offers "Check again". The app does not retry by itself.

### The levels
| Level | Means |
|---|---|
| Suggestion | Fine as it is. Here is another option. |
| Warning | Works now, but has a cost or will hurt at the stated scale. |
| Mistake | The wrong part or connection for this need. |
| Critical | Breaks a stated requirement, loses data, or lets one failure stop everything. |

### Rules that keep it useful
- **Judge what is there.** What is still missing is not a finding while the learner works. It is raised at "Finish stage". At most one gentle "what comes next?" shows in the status line.
- At most three new findings per check, the most serious first **(Call)**.
- A piece that was checked and has no finding gets a small quiet tick.
- Several designs are usually right. Claude is told to accept any that meets the requirements, and to use "suggestion" for taste.

### The hover window
```text
[Kafka] (!)
+-------------------------------------------------+
| CRITICAL  The redirect can't wait for a queue   |
| Why   The user needs the link now               |
| Fix   Check the cache, then the database        |
| Hook  "Queue only what nobody is waiting for"   |
| [Explain] [Trade-offs] [Show fix] [I disagree] x |
+-------------------------------------------------+
```
- A badge sits on the piece. Its level shows by shape, colour and word, never by colour alone.
- Hover opens the window on the Mac, a tap opens it on the iPad. A click pins it. The x dismisses the finding for good.
- The badges and windows are drawn above the canvas and follow it while it scrolls and zooms. They are never part of the drawing or its exports.
- A list of all findings opens from the status line and works from the keyboard.
- **Explain** opens the chat about this finding. **Show fix** previews the change on the canvas, and nothing is applied until the learner accepts.

### "I disagree"
The learner writes why. Claude answers in one of three ways:
- **Concedes:** the finding goes away.
- **Partly:** its level drops, with the reason.
- **Holds:** it explains with a concrete situation in which the design fails.

The result is remembered and sent with later checks, so a settled point does not come back unless that part of the design changes.

## 10. Challenges

### The stages
1. **Requirements:** what it must do, what it must be good at, what is out of scope.
2. **Numbers:** users, requests per second, storage, reads against writes.
3. **API and data:** the main calls and the main records.
4. **High-level design:** the first complete drawing, with the read path and the write path.
5. **Deep dives:** the hard parts of this particular problem. One or two, looked into closely, are enough.
6. **Failure and growth:** what breaks, and what changes at ten times the load.
7. **Wrap-up:** the trade-offs, from step 6 the story, and a comparison with a strong answer.

Stages 1 to 3 are answered in the document, the rest mostly on the canvas. The canvas is open from the start.

### Working through a stage
- An attempt is a board with a document beside it. The question is copied into it when it starts, so a later change of the question changes no attempt. "Start again" makes a second attempt, and the first stays.
- The stage opens with one question to think about, not with instructions. The numbers can be pressed at any time.
- **Ask:** the chat, which knows the stage. Coach is the default in a challenge, kept for each attempt.
- **Solve this stage:** first asks for a one-line guess, which can be skipped. Claude then proposes its solution in parts of at most 12 changes, the most important first, each with a reason and a tick. The marks on the board follow the ticks, and what depends on an unticked new piece is unticked with it. "Apply" does the board in one undo step, and adds the ticked lines for the document below the learner's own words, which Cmd+Z does not take back. Pressed again, Claude goes on from what is there. In stages 1, 2, 3 and 7 a solution is mostly lines for the document, and can also propose changes to the board; in stages 4 to 6 it is changes to the board, with lines for what cannot be drawn.
- **Finish stage:** Claude does a fuller review, including what is missing, and names it without solving it. It says "Ready" or "Not ready yet" and offers the next stage. It never moves the learner, who can move on anyway and go back at any time. With nothing to judge, nothing is sent.
- **Compare with a strong answer** (stage 7) is in words, in the chat. From step 4 it opens Claude's own design on a second, separate board.

### What a challenge file holds
Title, difficulty, the brief, and for each stage: its opening question, what a good answer covers, common mistakes, and the deep dives. The last three are the **marking guide**. Claude sees it, and the learner does not until the end: in stage 7 it shows behind a button, and before that it is not sent to the screen.

### Which challenges
- Written for the first version, in English: **URL shortener, news feed, chat system**.
- **Your own question:** the learner types "Design Dropbox" or pastes a brief of up to 8,000 characters. Claude writes a challenge in the same format, the app checks its form, and it is kept under "My challenges". Half a question is not kept. It may have no common mistakes or fewer than two deep dives, because a question that the plan has paid for is worth more than a full form.
- A **blank board** with no challenge is always available, and it is checked too, without stages.

## 11. Claude on the plan

- **One request, one run of the program,** as Owl does it, with the learner's own setup, tools, connectors and web access switched off.
  - If the speed trial shows that only a session kept open is fast enough, **live checking alone** may use one: one session for each open board, started again after 20 checks or any error, so that old designs do not pile up in it **(Call)**.
- **Before every request** the app reads `claude auth status`, because the sign-in can change in a terminal meanwhile (step 2; first planned for each app start only). It goes on only when the sign-in method is `claude.ai`, the plan is Pro, Max or Team, and no API key lies beside it. What it does not know is not a plan. Enterprise seats are refused: they can be billed by use, and the status does not say so. Otherwise it explains how to sign in. This command answers locally and sends nothing to a model. It also returns the learner's email address, which is not stored or logged.
- **No way to use an API key.** Owl's key option is left out: no key setting, no stored key, no address of the API in the code. Any key or server setting in the environment is removed before the program starts. A test checks all of this. The program can still find a key in its own settings, so the app also reads in each answer who pays.
- **When something other than the plan pays,** credits or a key, or when the app cannot see who pays, the app ends that answer and every other one at once and asks nothing more until the learner says so. That one request may have been sent by then.
- **Usage credits** are a setting of the learner's Claude account, which the app cannot see. A note that stands first in the chat asks the learner to turn them off on Claude's usage page, so that Claude stops at the plan's limit.
- **At the limit** the app pauses live checking (step 3), says so plainly and keeps everything else working. Owl's message that suggests an API key at that point is not copied, and advice to pay is left out of what Claude Code says.
- **Models and effort** are settings, one for checking (step 3) and one for everything else. The default for checking is the fastest one in the trial that also finds the planted flaws. Sonnet, Opus and Haiku are offered; Fable is not, because Claude Code may pay for it with usage credits without asking.
- **Room for another plan.** The connection has files of its own (`claude.rs` and `asking.rs`), so Owl's ChatGPT-plan connection can be added later. A common interface comes with the second plan, not before.
- A small counter shows how many requests were made today. **(Call)**

### The chat
- It knows the design and the selected pieces, from step 3 on the open findings, and from step 5 on the challenge, the stage and the document.
- **Coach** answers with a question or a hint first. **Tell me** answers directly. Coach is the default in a challenge.
- It can propose changes to the canvas, always as a preview, each with a tick. A review and a comparison propose none.

### What Claude is given about a stage
Every message on an attempt is about the stage that was open when it was sent. Claude is given:
- **The question:** title, difficulty, brief, the stage and its opening question.
- **The marking guide:** what a good answer covers and the common mistakes of this stage, the deep dives in stage 5, and for a comparison what a good answer covers in all seven stages. Claude judges by it and is told not to quote it.
- **The document:** the answer of this stage whole (at most 10,000 characters), and of each other stage the first 3,000.
- **The board, the talk so far and the message,** as in any chat, and the language and tone of Settings.
- **The rules** for what was asked: a hint, a review, a solution or a comparison. A review ends with a verdict in a form that BOB reads and the learner does not see.

For a question of the learner's own, Claude is given only what they typed, the form and the limits of a question, and the language. Nothing goes out by itself: only "Send", "Finish stage", "Show me the answer" or "Skip the guess", "Compare with a strong answer", "Write it", an offer in the chat, and "Test the connection" in Settings.

## 12. Diagrams from a prompt

- **Generate** takes a description, or pasted text such as a README or code. Pictures as input come later.
- Claude returns pieces, groups, connections and a direction. The app checks it:
  - an unknown technology becomes the generic part of its kind, with its name kept;
  - a connection to a missing piece is left out, and the learner is told;
  - at most 80 pieces and five levels of groups **(Call)**.
- The app lays it out with groups inside groups and right-angle arrows, away from the screen's main thread. The arrows attach to the pieces, so they follow when pieces move.
- **Layout library (Call):** elkjs, which handles nested groups and right-angle routes. It is used unmodified under EPL 2.0 and listed among the licences.
- The result is made of **ordinary pieces**. It can be dragged, restyled and checked like anything else.
- **Changing by prompt:** "put the database in two regions". Claude returns only the changes. Pieces the learner placed stay where they are, and only new ones are positioned.
- **Every change by Claude is a preview:** additions and removals are marked, with Apply and Discard. Applying is one undo step.
- **Tidy up** lays out the whole board, only when asked.
- In a challenge, Generate asks "Try it yourself first?" once.
- **Export:** PNG, and PDF as in Owl.

## 13. Trade-offs, stories and recall

### Trade-off explorer
- On any piece: **What if?** Claude offers two or three alternatives, or the learner picks one from the palette.
- For each: what gets better, what gets worse, when to switch, and which neighbours are affected.
- The swap can be previewed on the canvas, then kept or undone. A kept decision goes into the story.

### The interview story
- Written when a stage is finished, or whenever the learner asks.
- **The script:** about two minutes to say aloud. It follows one request through the system, in the order an interviewer expects.
- **One memory hook for each decision:** a short image, contrast or rhyme.
- **The trade-off line:** "I chose X over Y because Z. I'd switch if W."
- **Likely follow-up questions,** each with a short answer.
- The learner can edit it. Writing it again makes a new version and keeps the old one.
- The story describes the learner's own design, not a model answer.

### Recall
- A finished story comes back after 1, 3, 7, 16 and 35 days **(Call)**.
- It shows with its key parts hidden. The learner tells it from memory, reveals it, and marks it Again, Hard or Good. "Again" starts the days over, and "Hard" repeats the same step. This uses no plan.
- **Check my telling** is optional: the learner types their version, and Claude says what was missing.

## 14. How it is built

### Parts
- `crates/bob-core`: the design as data, challenges, what is sent to Claude, reading what comes back, the icon packs, the library file. No Tauri in it.
- `src-tauri`: the window, commands, asking Claude, and from part 1c on the server for the iPad.
- `src`: the screens in React, and what BOB does on the canvas.
- `catalogue`: the pieces and their icons, one JSON file that the screens read.

### Taken from Owl
| Owl file | Becomes | Changes |
|---|---|---|
| `crates/owl-core/src/claude_app.rs` | the Claude connection | the API-key hints go; the sign-in check is added |
| the stream reading in `tutor.rs` | part of the above | only the few pieces `claude_app.rs` needs |
| `src/components/BoardCanvas.tsx`, `boardEditor`, `boardLogic`, `excalidrawAssets`, the build script | the canvas | pieces, groups, badges |
| `src/boardShapes.ts` | extra shapes | each shape says what kind of part it is |
| `crates/owl-core/src/boards.rs`, `board_pdf.rs`, `src-tauri/src/boards.rs`, and the saving part of `src/components/WhiteboardView.tsx` | saving, two screens, PDF | icons kept once; replaced versions kept |
| `src/useDrag.ts` | dragging from the palette | drops on the canvas |
| `src-tauri/src/remote.rs`, `src/transport.ts` | the iPad | BOB's own names, cookie and port range, so both apps can run at once. Owl lists the commands a device may **not** use; BOB lists the ones it **may**, so a new command is closed to the iPad until someone opens it. |

### Data
- One SQLite file in the app's data folder: boards, challenges, attempts, document answers, findings, disagreements, stored checks, chats, stories, recall dates and settings.
- **The tables of step 5** (version 4 of the library; a library of version 1, 2 or 3 keeps all it has):
  - `challenges`: the learner's own questions, each as JSON. The three written ones are part of the app.
  - `attempts`: one for a board that is an attempt, with its own copy of the question, the open stage, the mode, and when its stage or its answers were last changed; the drawing has its own time on the board. It goes when its board goes for good.
  - `attempt_stages`: seven rows for each attempt: the answer, its version, and what the last review said.
  - `chat_messages` has three columns more: the stage, what was asked for (`ask`, `review`, `solve`, `compare`), and the verdict.
- Of an answer in the document no earlier version is kept, and which changes of a proposal were unticked is not kept.
- Saving is automatic, about a second after a change, with Owl's version check: a board changed on two screens asks "Load theirs" or "Keep mine". An answer in the document does not ask yet: it is refused with a sentence, until step 1c.
- **Nothing drawn is lost by one choice (Call).** In Owl the version not chosen is gone, and deleting a board is final. Here the version not chosen is kept as an earlier version of the board, and a deleted board stays in a Trash for 30 days.
- Findings and settled disagreements belong to the board, so they are there again when it is reopened.

### iPad
- The same screens in Safari, paired by QR code on the same network. The Mac does the Claude work and must be on.
- Boards follow after each save, not stroke by stroke. Findings and chat arrive live.
- Icon packs, the Claude connection and pairing can only be changed on the Mac.
- As in Owl, traffic on the home network is not encrypted.

### When something goes wrong
| Situation | What the learner sees |
|---|---|
| Claude Code is missing or signed out | How to fix it. The canvas, documents and recall still work. |
| Not a plan sign-in, or an API key beside the plan | Claude stays off, with the reason and what to type in Terminal |
| Credits or a key were paying, or the app could not see who paid | Every answer is stopped. The question that met it goes back into the box, the other answers keep what came, and nothing is asked until "Try again" in Settings |
| The model is not in the plan | That the plan does not include it, and to choose another |
| Plan limit reached | The limit, with Claude's words on when it ends. Checking pauses, with "Resume" (step 3) |
| No network | "Can't reach Claude". Checks resume with the next change (step 3) |
| An answer that can't be read | That Claude Code sent something BOB could not read, and to ask again |

## 15. Order of work

Each step ends with something that can be used, and is tried on the Mac and the iPad. Each gets its own plan. **The first plan covers step 0 only,** because step 1 rests on its results.

**The order since 2026-12-26: 0, 1, 2, 5, 3, 4, 6.** Step 5 is built, before step 3, because the learner wants the guided questions first. The steps keep their numbers, so that older plans and notes stay right. What step 5 therefore does without, until the step that brings it:

- **Live findings** while drawing (step 3). Until then Claude judges a stage when the learner presses "Finish stage", or asks.
- **The strong answer on a second board** (step 4, with the automatic layout). Until then stage 7 compares with a strong answer in words.
- **The story** in the wrap-up stage (step 6). Until then the learner writes the trade-offs there.

0. **Two trials, thrown away afterwards.**
   - **Claude's speed,** run by the learner. One medium design with three planted flaws, checked by Sonnet and by Haiku, with a new run each time and with a session kept open, five times each: 20 requests.
     - Measured: the time to the first finding and to the last, how many planted flaws were found, and the plan's usage before and after, read by the learner in Claude's settings.
     - The best combination that reliably finds the flaws counts. A new run each time is preferred when it is fast enough, because it is simpler.
     - First finding within about 5 seconds: go on as designed.
     - Up to about 10 seconds: go on, with checks started a little later and in larger steps.
     - Slower: stop and decide together. The ChatGPT plan is one option.
   - **The canvas,** in the Mac window and in Safari on the iPad.
     - Must work: two nested groups that carry their contents, undo included; arrows that stay with their pieces, drawn by hand too; a hover window that stays on its piece while zooming and scrolling; dragging that feels smooth with 80 pieces.
     - May be given up: right-angle arrows, for straight ones; deeper nesting than two.
     - If something that must work does not: stop and decide together, with React Flow as the alternative.
1. **Canvas:** the app, the palette, pieces, groups, connections, saving, earlier versions and Trash, icon packs, the iPad.
2. **Claude:** the connection, the plan check, the chat.
3. **Continuous checking:** findings, hover windows, "I disagree", and previews of small changes for "Show fix". "Trade-offs" opens the chat for now.
4. **Diagrams from a prompt:** automatic layout, changes by prompt, and the trade-off explorer.
5. **Challenges:** stages, the document, solving a stage, the strong answer, the three written challenges, your own question.
6. **Stories and recall.** The wrap-up stage gains its story here.

Step 1 is built in [four parts](../plans/2026-12-22-step-1-canvas.md): 1a boards that are kept, 1b pieces, 1c the iPad, 1d icon packs. 1a, 1b and 1d are built; 1c is not.

## 16. Testing

- **A stand-in for Claude:** a small program that plays back recorded answers, whole and broken. Every automated test uses it, so tests never use the plan.
- **Core:** describing a design, group membership, reading findings, dropping late findings, stored checks, plan-only rules, icon pack import with hostile files, saving on two screens.
- **Screens:** placing badges while zooming and scrolling, moving nested groups, applying a preview as one undo step, layout results.
- **Claude's judgement:** a set of about a dozen saved designs with known flaws, and a few good ones. The learner runs it when the instructions to Claude change. It counts flaws found and false alarms.
- **By hand at each step:** the Mac window and the iPad.

## 17. Later

Interview mode (45 minutes, findings held to the end), breaking the design on purpose (a server dies, traffic grows tenfold), requests moving along the arrows, a map of weak spots that picks the next challenge, sequence and entity-relationship diagrams, pictures as input, the ChatGPT plan.

## 18. Left to the builder

- Exact spacing, sizes, colours and the look of the app's own icons, within section 7.
- Table and command names, and how the code is divided inside the three parts.
- The wording of the instructions to Claude, within the rules of sections 9 to 13.
- The exact written form in which designs and findings travel.
- Replacing elkjs, if the canvas trial shows a better fit.

## 19. Known risks

- **Speed and plan use** are unmeasured until step 0. Twenty requests give only a rough idea of plan use, so the daily allowance may need adjusting later.
- **Claude can be wrong with confidence.** The marking guide, "I disagree" and the judgement set reduce this. They do not remove it.
- **Moving nested groups** is the app's own work on top of Excalidraw. It is the least certain part of the canvas, so it is in the first trial.
- **Anthropic's rules or the program's options may change.** The connection is one small part for that reason.

## Sources

- Claude plan use: [support article](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan), [legal page](https://code.claude.com/docs/en/legal-and-compliance), [usage credits](https://support.claude.com/en/articles/12429409-manage-usage-credits-for-paid-claude-plans)
- Eraser: [architecture syntax](https://docs.eraser.io/architecture-diagram-syntax), [AI diagrams](https://docs.eraser.io/ai-diagrams), [moving things by hand](https://docs.eraser.io/draggable-edits-beta), [system design guide](https://www.eraser.io/guides/system-design-diagram)
- DiagramGPT and its alternatives: [Datadef's comparison](https://datadef.io/alternatives/diagramgpt), a competitor's page
- Icons: [AWS](https://aws.amazon.com/architecture/icons/), [Azure](https://learn.microsoft.com/en-us/azure/architecture/icons/), [Google Cloud](https://cloud.google.com/icons), [CNCF](https://github.com/cncf/artwork), [Kubernetes](https://github.com/kubernetes/community/tree/master/icons), [Simple Icons](https://github.com/simple-icons/simple-icons), [draw.io](https://github.com/jgraph/drawio)
- Learning: [ten learning techniques](https://www.doi.org/10.3389/feduc.2021.581216), a meta-analysis that rates practice testing highly
- Reference apps: [designed-to-scale](https://designed-to-scale.vercel.app/#/), [Protocol Explorer](https://protocol-explorer-alpha.vercel.app/)
