# Second round after the first try with the real Claude

Status: approved by Lucas on 29 December 2026 ("Yes, build it"), with the pictures in `docs/superpowers/mockups/`. Where it differs from `2026-12-28-sections-and-method-design.md`, this one counts.

"Asked" is from Lucas's list. "Proposed" was filled in here and can be changed.

## 1. What the try showed

Read from a copy of the library: "Cloud File Storage and Sync (Dropbox)", 42 messages, every stage solved by Claude, then submitted.

| Seen | Cause |
|---|---|
| The design lost its arrows in stage 6 | Claude may propose at most 12 changes in one answer. It drew 9 pieces and 3 arrows, and wrote that the other connections are the "next part". No button leads to that part. |
| Arrows "came back" in stage 7 | They were other arrows: 3 in stage 7 and 3 in stage 8. The metadata service still has none to its database, its cache or the queue. |
| Stage 6 and 8 "Not ready yet" on BOB's own answer | The solution was cut (6), and left out half of what its question asks for (8). The learner is told off for a fault of BOB's. |
| A loop at the end | Stage 8 was submitted twice and stage 9 three times with nothing changed. Claude answered "Nothing has changed" each time, for one request each. Nothing says that the question is finished. |
| "Show on the board" does nothing | It moves the view to the marked pieces. When they are on the screen already, nothing is seen to happen. |
| Notes end in "..." | A note shows about 420 characters. |

## 2. One stage, one way forward (asked)

A stage is always in one of these states. The two buttons under the left panel follow it, so that no button offers again what was just done.

| State | Left button, blue | Right button, orange | Mark |
|---|---|---|---|
| Empty | Solve This Stage | Submit Answer | none |
| The learner has written or drawn | Solve This Stage | Submit Answer | none |
| BOB's answer was applied | Teach Me | Submit Answer | "Solved" |
| Submitted, nothing changed since | Teach Me | Next Stage | "Submitted", with "Ready" or "Not ready yet" |
| Changed after that | Teach Me | Submit Answer | "Submitted, changed since" |
| Stage 9, at any time | as above | Finish Question, beside Submit Answer | |

- Both buttons have the same shape, size and weight: bold, blue on the left, orange on the right. No white button any more.
- An unchanged answer never goes to Claude twice. BOB knows it by itself, and that costs no request.
- "Submit Answer" with nothing written and nothing drawn: a warning under the button, "Your answer is empty. Write or draw something first." Nothing is sent.
- A press shows on the right as something done: "Submitted Stage 6: System Design", "Solved Stage 6: System Design".
- "Another way" stays, as a small link in the chat card of a solved stage, not as a big button (proposed).

**The box before an answer:** "Show me the Answer" (blue), "Check my Answer" (orange), "Cancel" (red). Equal in design and always on.
"Check my Answer" has Claude check the line that was typed. With an empty box it warns under it. "Skip the guess" goes.

## 3. The end of a question (asked)

- Stage 9 can be skipped. "Finish Question" is there from the moment that stage 9 opens, empty or not.
- Then a card says "Question finished": the nine stages, which ones BOB solved, which ones the learner did, what is still "Not ready yet",
  with "Go to stage" for each, "Back to Boards" and "Start again".
- Home shows the question as finished. It can be opened and changed as before.

## 4. Whole solutions (proposed, repairs section 1)

- A solution of stages 5 to 8 may have up to 40 changes. Arrows are given right after the two pieces they join.
- BOB checks the answer before it shows it: a new piece without any arrow, or an arrow named in words only, is a gap. BOB then says
  "3 pieces have no connection yet" with the button "Add the missing connections". It is one request, and it is pressed, never sent by itself.
- Claude gets the "Enough: ..." line of the stage as the list its own solution has to meet, and each part's job goes into the document.
- A review of a stage that holds only BOB's answer says "BOB's answer lacks ..." and not "you".

## 5. Teach Me (asked)

It takes the place of "Show on the board", and stands on every proposal card and on each solved or submitted stage.

- A window at the side of the canvas, which can be moved and made larger. It goes step by step, 4 to 8 steps: Back, Next, Play, Pause.
- Each step has a title, what happens, why it is so, and one line of theory. "What if not?" opens the trade-off.
- **On the canvas** (stages 5 to 8) the parts of the step are lit, the others are dimmed, and a dot travels along the arrow in question.
- **In the window** for stages without a drawing:
  - 3, Core Entities: cards of the things with their fields. The link of the step is drawn as it is explained.
  - 4, API Design: client and server, the call travels over, the answer comes back.
  - 5, Data Flow: numbered steps between the participants, one after the other.
  - 1, 2 and 9: text and sums that build up line by line.
- With "reduce motion" in macOS nothing moves; the steps are the same.
- Where the question has a lesson, its steps are used and nothing is asked. Else it is one request; the steps are kept with the board,
  and opening them again costs nothing.
- From Owl's Guided Reading: one part at a time with stops, and under each step "Explain", "Make it simpler" and "Give an example".

**Explain** is a third button on every card with Apply: why BOB proposes this, what else was possible, what it costs. The parts that an
answer names light up on the canvas while it is read.

## 6. A drawing with colour (asked)

- Sloppiness at its highest, stroke width in the middle, for everything that BOB draws in the "Drawn" look.
- One colour for each family, the same on every board:

| Family | Colour |
|---|---|
| Clients and people | blue |
| Entry and network: gateway, load balancer, CDN, rate limiter | violet |
| Services, workers, jobs | green |
| Databases and file storage | orange |
| Cache | red |
| Queues, logs, topics | yellow |
| Monitoring | teal |
| Security | pink |
| Outside companies, everything else | grey |

- The kind stands in words under the name as before, so nobody depends on colour. The palette shows the same colours.
- **Comments:** short remarks of at most 8 words beside a part, with a thin line, at most 4 for each stage. They never lie on a piece or an
  arrow; one that finds no room is left out. One button hides them all. A review does not take them for the learner's words.
- Boards of today keep their look. A button "Colour by kind" does it for them, in one undo step (proposed).
- Notes of a stage show the whole first lines and end at a full sentence, with "more" that opens the stage (proposed).

## 7. The window (asked)

- Dark is the default for the app, and the canvas is white by default. Both can be changed in Settings, and the button for the board stays.
- The left and the right panel can be made wider and narrower by their edge, with mouse and keyboard. A double click gives the first size
  back. BOB remembers both. The canvas always keeps at least 360 pixels; below that a panel lies over it.
- Everything follows the window from 960 x 650 up to a large screen, text and buttons too.
- The row at the top: "1 - Requirements", "2 - Back of The Envelope", "3 - Core Entities", "4 - API Design", "5 - Data Flow", "6 - System Design",
  "7 - Enhancements", "8 - Deep Dives", "9 - Any Questions?". On one line where there is room, else on two.
- Stage 7 keeps its content: failures, security, growth and resilience. Only the name is new.
- Opus is the default model. Another choice made in Settings stays.

## 8. What stays

Only the plan: no key, no credits, nothing sent without a press. No new package. The learner's own pieces, words and colours are never changed
without a press. Old attempts and chats stay as they are; new names are only shown.

## 9. Order

1. Whole solutions, states and buttons, warning, end of a question (sections 2, 3, 4). It ends the loops.
2. The window (section 7).
3. Colours, lines, comments, notes (section 6).
4. Explain and Teach Me (section 5).

Each step is tried by all scenarios. Then BOB is replaced once, after Lucas's yes.
