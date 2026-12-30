# The method and the question screen, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A question is worked through in nine clear stages, with two buttons, and each result ends on the canvas.

**Architecture:** The nine stages live in `STAGES` in Rust and are mirrored in `stages.ts`, as the seven do today. Old content is widened when it is read, and old rows are renumbered by one migration, so no attempt is lost. The screen keeps its three parts; what moves is where the buttons stand. Notes on the canvas are made by BOB from the document, without Claude.

**Tech Stack:** as before: React 19, TypeScript 7, Excalidraw 0.18.1, Rust 1.96, Tauri 2, `node --test`. No new crate, no new package.

**Spec:** [sections and method](../specs/2026-12-28-sections-and-method-design.md), sections 5, 6 and 9, and the text rules of section 4 for the questions. Sections 2, 3, 7 and 8 are later parts.

## What it looks like

```text
[Boards]  Ticket sales  Saved                      [Pieces] [Dark board] [Drawn|Icons] [Chat]
| 1 v          | 2 v      | 3        | 4   | 5    | (6)    | 7        | 8     | 9         |
| Requirements | Envelope | Entities | API | Flow | Design | Failures | Dives | Questions |
+---------------------------+--------------------------------+-----------------------------+
| Brief ...                 |                                | Ticket sales, stage 6:      |
| 1 Requirements   Ready    |                                | System design               |
|   See an event, buy ...   |        the canvas              |                             |
| ...                       |  [1 Requirements]              |   the chat                  |
|#6 System design ##########|  [2 Envelope    ]              |                             |
|# Can you draw the way ... |                                |                             |
|# [ your answer          ] |                                |                             |
| 7 Failures ...            |                                |                             |
+---------------------------+                                |                             |
| [Solve This Stage]        |                                | [ Ask about this stage    ] |
| [Submit Answer]           |                                |                      [Send] |
+---------------------------+--------------------------------+-----------------------------+
| [Document | Both | Canvas]                                                               |
```

With "Canvas" the left panel is hidden, and its two buttons stand in the row at the bottom, right of the three views.

## Global Constraints

- No git command. No download, no `npm install`, no new crate or package. `cargo` always `--offline`.
- Nobody starts the real `claude` program, not even for its version. Tests use the stand-in. No API address, no key.
- Libraries and boards of Lucas are never opened by a test. Work on copies in a temporary folder.
- A migration that has run never changes: this part adds one entry at the end of `MIGRATIONS`.
- Files that Node tests end in `.ts`, import with `.ts`, and import neither React nor Excalidraw's values. Nothing newer than Safari 16.4.
- The window is at least 960 x 650 (ruled in task 4; it was 600). All text sizes are even numbers of pixels.
- Words in BOB: short, plain English, no emoji. Marking guides are never shown to Lucas in a report.
- Programs that press real keys swallow the refused ones, so that macOS does not beep.
- Checks: `bash .superpowers/sdd/2026-12-28-lessons-part-1/bin/check.sh`. Scenarios: built once into a new folder, then `all.sh`, five at a time.
- In place of a commit, each task ends with a snapshot (`snap.sh`), a line in the ledger, and at the end of the part one line in `.claude/progress.log`.

## Review Focus

1. An attempt from the old BOB, with words in all seven stages, opens with every word, each in its right stage. (Task 1)
2. Two BOBs of different age: the older one refuses the newer library and changes nothing in it. (Task 1)
3. Submit or Solve pressed twice, or while an answer comes: one request goes out, not two. (Tasks 4 and 6)
4. The learner moved, changed or deleted a note on the canvas, then submits again. (Task 5)
5. A beginner's question, or one in poor English, is not called odd. (Task 3)

---

### Task 1: Nine stages in the core and in the library

**Files:**
- Modify: `crates/bob-core/src/challenge.rs`, `challenge/attempts.rs`, `challenge/writing.rs`, `chat/stage.rs`, `db.rs`
- Modify: `src/challenge/stages.ts`, `src/lesson/Lesson.tsx`, `src/lesson/lesson.ts`, `src-tauri/src/commands/challenges.rs`, `src/api/commands.ts` (comment)
- Modify: `crates/bob-core/tests/stand-in/question.jsonl` (nine stages), and the scenarios in `src/bench` that name a stage
- Test: the test modules of the files above, `tests/screen/attempt.test.mjs`

**Interfaces:**
- Produces, in Rust: `STAGES: [&str; 9]` = "Requirements", "Back of the envelope", "Core entities", "API and interfaces", "Data flow", "System design", "Failures, security, growth and resilience", "Deep dives", "Any questions?".
- Produces: `ON_THE_BOARD = 5..=8`, `DIVES = 8`, `fn widened(seven: Vec<StageGuide>) -> Vec<StageGuide>`, `const NOW: [u8; 7] = [1, 2, 4, 6, 8, 7, 9]` (where each old stage went).
- Produces, in `stages.ts`: `STAGES` as above, `SHORT` = "Requirements", "Envelope", "Entities", "API", "Data flow", "Design", "Failures", "Deep dives", "Questions?", and `isWritten` for 1, 2, 3, 4 and 9.
- Until Task 2 a lesson keeps its own names: `CHAPTERS` in `lesson.ts` has the old seven.

- [ ] **Step 1: Failing tests in Rust**
  - `a_question_of_seven_stages_is_widened`: stages 1 to 7 with `covers` "a" to "g" are read as "a", "b", general, "c", general, "d", "f", "e", "g".
  - `eight_stages_are_refused`, and so are 6 and 10.
  - `an_old_attempt_keeps_every_word` (library of version 4 made by the old statements, with words, `ready` and chat messages in all seven stages): the words of the old stage n are in `NOW[n - 1]`, stages 3 and 5 are empty, `ready` and the messages' stages went along, the open stage too.
  - `the_board_of_an_old_attempt_is_untouched`: scene, versions and pictures are byte for byte the same.
  - `the_library_is_copied_before_it_changes`: beside `bob.db` lies `bob.before-5.db`, opens as version 4 and has all rows. A new library, and one that is up to date, get no copy. If the copy cannot be written, `Db::open` fails and the library is as it was.
- [ ] **Step 2: Run them:** `cargo test --offline -p bob-core`. Expected: the new ones fail.
- [ ] **Step 3: The stages.** `Challenge::read` takes nine stages, or seven and widens them. The two general stages:
  - Core entities: "Which things does the system have to remember, and how do they belong together?" Covers: "Names the few things that the requirements speak of, each with what identifies it."; "Says how they belong together, such as one event with many seats."; "Leaves out what no requirement needs."
  - Data flow: "Follow one request from the user to the answer. What happens at each step?" Covers: "Follows the most important request step by step, from its start to the answer."; "Says at each step what is read, what is written, and who waits."; "Follows what happens afterwards, when nobody waits any more."
- [ ] **Step 4: The library.** Copy with `VACUUM INTO` before the first migration of an existing file. Then migration 5: `attempts`, `attempt_stages` and `chat_messages` are built anew with `CHECK (stage BETWEEN 1 AND 9)`, without the column `mode`, and `chat_messages` with `odd INTEGER NOT NULL DEFAULT 0 CHECK (odd IN (0, 1))` for Task 3. Order, because foreign keys are on: make the new tables, copy with the stage renumbered, drop `attempt_stages`, then `attempts`, then rename. The indexes come back.
- [ ] **Step 5: What Claude is told.** `reading`: nine stages, 1, 2, 3, 4 and 9 answered in the document, the others mostly on the board. For stage 1 the rules say that functional needs come before the others, and for stage 5 that a flow is drawn as steps with arrows. `writing.rs` asks for nine stages.
- [ ] **Step 6: The screens' names** in `stages.ts`. The scenarios follow by name, not by number, wherever they can.
- [ ] **Step 7: Run everything.** Expected: `check.sh` all `exit 0`; the scenarios of `challenge.ts`, `finish.ts`, `solve.ts`, `stop.ts`, `questions.ts`, `home.ts` are ok.

### Task 2: The ticket lesson in nine chapters

**Files:**
- Create: `lessons/make/ticket-sales.mjs` (the generator, from the scratch folder into the repo)
- Modify: `lessons/ticket-sales.json`, `src/lesson/lesson.ts`, `src/lesson/Lesson.tsx`, `src/bench/lesson.ts`, `src/bench/lessonBoard.ts`, `src/bench/sampleLesson.ts`, `.claude/skills/bob-write-lesson/SKILL.md`
- Test: `tests/screen/lesson.test.mjs`, `tests/screen/lessons.test.mjs`

**Interfaces:**
- Consumes: `STAGES` of Task 1.
- Produces: `Lesson` with `v: 2` and nine chapters, one for each stage; `CHAPTERS` is gone. A kept place in a lesson (`bob.lesson`) of the old form begins again, and its guesses stay.

- [ ] **Step 1: Failing tests:** a lesson has nine chapters; one with seven is named by `wrongIn`; the drawing of every chapter still meets all checks of `lessons.test.mjs` (nothing overlaps, no arrow through words, one line for one arrow).
- [ ] **Step 2: Run:** `node --test tests/screen/lesson.test.mjs tests/screen/lessons.test.mjs`. Expected: fails with "there are 7".
- [ ] **Step 3: The chapters.** Core entities: event, seat, hold, order, ticket, and how they belong together. Data flow: one purchase from "show me the event" to the ticket, as numbered steps. The failures now come before the deep dives, so each drawing in "Failures" stands on "System design" alone, and the first deep dive goes on from there. What the failures chapter took from a deep dive is said where it is first needed.
- [ ] **Step 4: Run again,** then look at a picture of each new or moved drawing in both sizes of the window. Expected: all pass, all readable.
- [ ] **Step 5: A fresh reader** who knows only the text checks facts and order. Their points are worked in.

### Task 3: One way to answer, and a warning for a question that makes no sense

**Files:**
- Modify: `crates/bob-core/src/chat.rs`, `chat/rules.rs`, `chat/kept.rs`, `proposal.rs`, `settings.rs`, `challenge/attempts.rs`, `src-tauri/src/asking.rs`, `src-tauri/src/commands/*.rs`
- Modify: `src/api/types.ts`, `src/api/commands.ts`, `src/chat/ChatPanel.tsx`, `src/chat/useAsking.ts`, `src/chat/words.ts`, `src/styles/chat.css`
- Create: `crates/bob-core/tests/stand-in/odd.jsonl`
- Test: the test modules of these files, `tests/screen/chatWords.test.mjs`, scenarios in `src/bench/talk.ts`

**Interfaces:**
- Produces: `Mode` is gone from Rust, from the wire (`Settings`, `Attempt`, `SendChat`, `ChatMessage`) and from the screen; `attempt_mode` is gone. `ChatMessage.odd: boolean`. `ClaudeStatus.recorded: boolean`, true only where the stand-in answers.
- Produces in `words.ts`: `subjectWords(title: string, stage: number | null): string`, such as "Ticket sales, stage 2: Back of the envelope".

- [ ] **Step 1: Failing tests**
  - Rules: no "Mode: Coach" and no "Mode: Tell me"; with "Answer directly, with the reason."; for an attempt also: "When they ask for a hint, give a hint and not the solution."
  - `{"do":"odd"}` in the block of an answer to a question sets `odd`; in a review, a solution or a comparison it does not count.
  - A setting "mode" in an old library is passed over in silence.
  - `subjectWords("Ticket sales", 2)` as above; without a stage only the title.
- [ ] **Step 2: Run.** Expected: they fail.
- [ ] **Step 3: The rule:** "If the message makes no sense, or has nothing to do with this design, this question or system design, say so in one friendly sentence with the reason, and give one better question they could ask. End with a block that holds only `{"do":"odd"}`. A beginner's question, a short one, one with mistakes in the language and one that rests on a wrong idea are not odd: answer them, and put the wrong idea right."
- [ ] **Step 4: The chat.** Over the box stands the subject. An odd answer has a warning's edge and the title "This question does not fit here". The two mode buttons go.
- [ ] **Step 5: The band.** While `recorded` is true, the chat says at its top: "Test copy: these are recorded answers. BOB Dev never asks Claude." It cannot be closed. BOB.app never shows it.
- [ ] **Step 6: Run everything.** Expected: all pass. The length of the rules stays under the limit that `chat.rs` tests.

### Task 4: The screen: stages, the left panel, the two buttons, the views

**Files:**
- Modify: `src/challenge/StageBar.tsx`, `src/challenge/Document.tsx`, `src/board/BoardScreen.tsx`, `src/styles/challenge.css`, `src/styles/board.css`
- Create: `src/challenge/Foot.tsx` (`StageButtons` and `ViewButtons`)
- Test: `src/bench/challenge.ts`, `src/bench/finish.ts`, `src/bench/dock.ts`, new scenario `method`

**Interfaces:**
- Produces: `StageButtons({ onSolve, onSubmit, canWork, solve })`, shown once: at the foot of `Document`, or in the bottom row when the document does not show. `ViewButtons({ onView })` in the bottom row.
- `Aim` keeps "review" and "solve" on the wire. Only the words change: "Submit Answer", "Solve This Stage".

- [ ] **Step 1: Scenario `method`, seen failing**
  - Nine stages with number and name, each on at most two lines at 960 px, none cut off.
  - A press on stage 8: it alone has `aria-current="step"` and the filled colour; its part in the left panel is marked with the same colour, lies in view, and has the focus in its field.
  - A press on a part in the left panel marks the stage at the top.
  - "Solve This Stage" and "Submit Answer" are there exactly once, in view, in each of the three views, at 1320 x 840 and at 960 x 650 (ruled in task 4; it was 600).
  - "Document, Both, Canvas" stand at the bottom left and cover nothing of the canvas's own controls.
  - The bar has no "Finish stage" and no "Teach me this stage".
  - Two quick presses on "Submit Answer" send one request.
  - Marks and colours reach a contrast of 4.5 to 1 for words, 3 to 1 for shapes.
- [ ] **Step 2: Build it.** The opening question goes from the bar into the panel, where it stands already. In stage 1 the empty field shows "Functional: what it must do" and "Non-functional: how well it must do it" on two lines.
- [ ] **Step 3: Focus and keys** as before: a press leaves the focus where it was, Tab goes from the stages to the panel, its two buttons, the canvas, the chat.
- [ ] **Step 4: Run** `method` and the scenarios of the four files. Then look at pictures: all three views, both sizes.

### Task 5: Every result on the canvas

**Files:**
- Create: `src/challenge/notes.ts` (what a note says and where it goes), `src/canvas/notes.ts` (puts it on the board)
- Modify: `src/canvas/bob.ts` (`note(stage, text)`), `src/pieces/design.ts`, `src/board/BoardScreen.tsx`
- Test: `tests/screen/notes.test.mjs`, scenario `notes`

**Interfaces:**
- Produces: `noteText(stage: number, answer: string): string` (the stage's name, then at most 8 lines and 400 characters, with "..." where it was cut); `placeOf(stage: number, others: readonly Box[], notes: readonly Box[]): Point`; `Bob.note(stage: number, text: string): boolean`.
- A note carries `customData.bob = { role: "note", stage }`. `designOf` leaves notes out: Claude has the document already.

- [ ] **Step 1: Failing tests**
  - Notes of stages 1, 2, 3, 4 and 9 stand in one column left of the drawing, by number, and touch nothing.
  - A second result of a stage changes the words of its note and leaves its place and colours, also after the learner moved it.
  - A note that the learner deleted comes back with the next result, and only then.
  - An empty answer makes no note.
  - One undo takes the note away, or its new words, and nothing else.
  - `designOf` of a board with notes is the same as without.
- [ ] **Step 2: Build it.** A note is written when a verdict comes for a written stage, and when lines of a solution are applied to it. Stages 5 to 8 are drawn by the learner or by the applied solution, and get no note.
- [ ] **Step 3: Run** `notes.test.mjs`, the scenario and `check.sh`.

### Task 6: Solving again, and solving from a lesson

**Files:**
- Modify: `src/board/BoardScreen.tsx`, `src/chat/Guess.tsx`, `src/chat/words.ts`, `src/chat/useAsking.ts`, `src/challenge/stages.ts` (`asked`), `src/lesson/Lesson.tsx`, `src/lesson/OverBoard.tsx`, `src/lesson/drawing.ts`
- Test: `tests/screen/asking.test.mjs`, `src/bench/solve.ts`, `src/bench/lessonBoard.ts`

**Interfaces:**
- Produces: `solvedIn(messages: readonly ChatMessage[], stage: number): boolean`; `asked("solve", stage, guess, "another")` = "Solve stage 6: System design in another way".
- Produces: `answerOf(lesson: Lesson, stage: number): { sketch: Sketch | null; lines: string[] }`, what the chapter gives to the board and to the document.

- [ ] **Step 1: Failing tests**
  - "Solve This Stage" on a stage that is solved sends nothing. It asks: "This stage has a solution already." with "Go on from it", "Show another way" and "Go to stage 7: Failures ...". Stage 9 has no third button.
  - When "Submit Answer" says that a stage is ready, the stage has its tick, and the answer ends with the button for the next stage. BOB does not turn the page by itself: the answer is still to be read.
  - "Show another way" tells Claude to give a really different solution, or to say that there is none worth it.
  - With a lesson, "Solve This Stage" asks for the guess, then opens the lesson at that stage, and Claude is asked nothing.
  - "Put this on my board" in the lesson writes the chapter's lines into the document, and its note or its drawing on the canvas. On a board with a drawing the lesson's drawing goes to the right of it, into a group "BOB's answer", and changes nothing of the learner's.
  - Pressed twice, it is there once.
- [ ] **Step 2: Build it.** `copy` in `BoardScreen` no longer needs an empty board.
- [ ] **Step 3: Run** the tests, the scenarios of `solve.ts` and `lessonBoard.ts`, and `check.sh`.

### Task 7: "Earlier versions" goes

**Files:**
- Delete: `src/board/VersionsPanel.tsx`
- Modify: `src/board/BoardScreen.tsx`, `src/chat/shown.ts`, `src/api/commands.ts`, `src/api/types.ts`, `src-tauri/src/commands/boards.rs`, `src/styles/board.css`, `src/styles/chat.css`, `README.md`
- Test: scenarios in `challenge.ts`, `finish.ts`, `talk.ts`, `dock.ts`; `tests/screen/look.test.mjs`; new scenario `aside`

**Interfaces:**
- Consumes: `board_versions` and `restore_board_version`, which stay. `board_version` goes, with `VersionContent`.
- The core goes on keeping versions exactly as before.

- [ ] **Step 1: Scenario `aside`, seen failing**
  - After "Load theirs" a line says "Your other drawing was set aside." with "Bring it back", which does so. So does "Keep mine" for the other one.
  - A board that cannot be shown offers "Bring back the last drawing". It takes the newest kept version, and where none is kept there is no button.
  - Nowhere on the screen stands "Earlier versions".
- [ ] **Step 2: Take the panel out,** with looking at a version, its strip, and its Escape.
- [ ] **Step 3: Run** all scenarios that named it, and `check.sh`.

### Task 8: The four questions in clear words

**Files:**
- Modify: `crates/bob-core/challenges/{url-shortener,news-feed,chat-system,ticket-sales}.json`
- Test: `the_written_questions_have_the_form`, new `the_words_are_easy`

- [ ] **Step 1: Failing test** `the_words_are_easy`: each written question has nine stages of its own; no sentence in a brief or a stage's question is over 20 words; no point is over 35 words.
- [ ] **Step 2: Rewrite,** with the humanizer skill and the skills for system design: one thought in a sentence, a term explained where it first stands, an example before the rule. Facts and numbers stay, unless the corrections in section 6 of the topics file apply.
- [ ] **Step 3: A fresh reader** gets only the briefs and the stages' questions, and says in their own words what is asked. Where that differs, the text is changed.
- [ ] **Step 4: Run** `cargo test --offline -p bob-core` and `check.sh`.

### Task 9: The whole, and the real Claude

- [ ] **Step 1:** `check.sh`, all scenarios, and pictures of every changed screen in both sizes.
- [ ] **Step 2:** One fresh reviewer for the whole part. Serious findings are fixed, each with a test that failed first.
- [ ] **Step 3:** README and the design say what was built.
- [ ] **Step 4:** Ask Lucas, then build BOB.app over the present one. A copy of its library is made first.
- [ ] **Step 5: Lucas's try in BOB.app,** because only there the real Claude answers. Before it: usage credits switched off, and "Test the connection" in the settings says "Claude Code confirmed that your plan paid for this." Then: stages 1 to 9 of one question, once with "Submit Answer" and once with "Solve This Stage"; one question that makes no sense, and one of a beginner; an old attempt.
