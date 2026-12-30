# Sections, a method of nine stages, and a clearer question screen

Status: approved by Lucas on 28 December 2026. Where it differs from the earlier designs, this one counts.

"Asked" marks what Lucas asked for. "Proposed" marks what was filled in here, and can be changed.

## 1. Why

- Stage 5 "looped" in BOB Dev. The library shows why: every answer in it begins with "A recorded answer from the test copy". BOB Dev
  never asks Claude. It plays a few recordings, so all stages sound alike and solving a stage again gives the same thing again.
  Only BOB.app asks the real Claude, and that has not been tried yet.
- Home is a list of boards and questions. Lucas wants a place to study: sections on the left, the text in the middle, the chat on the right.
- The texts are hard to understand, the open stage is hard to see, and two pairs of buttons seem to mean the same.

Goal: open BOB, choose a subject, read it, ask about it, and practise a question by one fixed method until the answer stands on the canvas.

Not a goal: a copy of another course. Sources give the list of subjects and the facts. Every text is BOB's own.

## 2. The window (asked)

Three symbols at the top left:

| Symbol | Left | Middle | Right |
|---|---|---|---|
| Academic hat | All sections | The page | Chat about this page |
| Folder, closed or open | Only the questions | The question, its breakdown, your attempts | Chat about this question |
| Canvas | Your boards | The canvas | Chat about this board |

- Left and right each have a button that hides them. BOB remembers it for each symbol (proposed).
- The folder is drawn open while its view is open.
- Settings, icon packs and the trash move to the bottom of the left panel (proposed). Nothing that is on Home today is lost.

## 3. Sections (asked)

1. **Core Concepts**: scaling, availability, networking, load balancing, APIs, ways to communicate, caching, databases, storage,
   distributed systems, transactions, data structures for scale, large amounts of data, release and running, observability, security.
2. **Questions & Breakdowns**: all system design questions, by group.
3. **Design Patterns**: creational, structural, behavioural, architectural. Concurrency has a group of its own here (proposed): processes,
   threads, talking between processes, sockets, locks, deadlock and its relatives, lock-free code, patterns, the classic problems.
   Code examples are in C++, Rust and Python.
4. **Cloud Native Patterns**: the 44 patterns of the linked catalogue, without the products of one cloud.
5. **Key Technologies**: what each is, when to take it, when not, and what else would do.
6. **Advanced Topics**: AI Engineering, then GenAI, ML, Agentic AI.

Each section and group has a small "+" and each page a small delete button.

- **"+"** opens the chat with the place already known. BOB asks what the page is for, proposes an outline, writes a draft, and saves it only
  when Lucas presses "Add page". Writing it without Claude is possible too.
- **Edit** works by hand, or through the chat, which shows the change before it is applied.
- **Delete** puts a page in the trash, also one that came with BOB. It can be put back (proposed).
- An update of BOB never writes over a page that Lucas has changed (proposed).

## 4. One form for every page (proposed)

1. The idea in one sentence.
2. A drawing.
3. How it works, in short steps.
4. When to take it, when not, and what it costs.
5. A real example.
6. What to say in an interview, and a sentence to remember.
7. Two or three questions to check yourself.

Rules for the text: one thought in a sentence; a term is explained where it first stands; an example comes before the rule; no paragraph
over four lines. The same rules hold for the texts of the questions and the stages, which are rewritten.

Every page is checked twice: facts against at least two sources, and then by a reader who has not seen how it was written. The writing
skills on this Mac (humanizer and the system design skills) are used for it. The page names its sources. No sentence, table, drawing or
code is taken over from a site, course, video or book.

## 5. The method (asked)

| New | Stage | Was |
|---|---|---|
| 1 | Requirements: functional, then non-functional | 1 |
| 2 | Back of the envelope | 2 |
| 3 | Core entities | first half of 3 |
| 4 | API and interfaces | second half of 3 |
| 5 | Data flow | new |
| 6 | System design | 4 |
| 7 | Failures, security, growth and resilience | 6 |
| 8 | Deep dives | 5 |
| 9 | Any questions? | 7 |

- Attempts that exist are kept. What was written under "API and data" goes to stage 4 whole, for BOB cannot know where to cut it.
- The questions that came with BOB get all nine stages. A question Lucas made keeps its text; stages 3 and 5 start with a general opening question.
- The library changes its form, so BOB makes a copy of it first.

## 6. The question screen (asked)

- **Stages at the top**: name and number, the open one filled with colour, finished ones with a tick. A press on one also marks and
  scrolls to its part in the left panel.
- **Left panel**: the nine parts, each with what is asked and what you wrote. At its foot stand the only two buttons:
  **Solve This Stage** and **Submit Answer**.
- **Right**: the chat alone. "Coach" and "Tell me" go. BOB answers what is asked directly.
- **Bottom left**: Document, Both, Canvas.
- **"Earlier versions" goes**, with its panel. BOB still keeps safety copies out of sight. If BOB itself has to set a drawing aside, the
  message has a button to bring it back (proposed).
- "Teach me this stage" goes as a button. Where BOB has a breakdown, "Solve This Stage" uses it, and asks Claude nothing (proposed).

What the buttons do:

- **Submit Answer**: what is right, what is wrong and why, what is missing. Good enough: the tick, and on to the next stage.
- **Solve This Stage**: the worked answer, with the reason for each part.
- Either way the result ends on the canvas. Stages 5 to 8 are drawn. For stages 1 to 4 and 9 a short note is put on the canvas, and the chat explains it.
- A stage that is already solved is not solved the same way again. BOB says so, and offers another way or the next stage.

## 7. The design in steps (asked)

Stage 6 is built one decision at a time. Before each part BOB asks, for example:

- "What stands at the way in: a load balancer or an API gateway?"
- "SQL or NoSQL here?"
- "Why a time-series database for this?"
- "Which pattern fits here? Which cloud native pattern?"

You choose, explain in your own words, or press "Skip". A wrong choice is marked, with what would break and the better way. A choice that also
works is called that, with its cost. Then the part is drawn. Each decision has a link to its page in the sections.

The questions of the breakdowns are written and checked in advance. For other questions Claude asks them, one at a time.

## 8. The calculator (asked)

A small calculator symbol stands under "Back of the envelope". It works without Claude.

- **In**: users a day, actions for each, reads to one write, how much busier the peak is, size of a thing, how long it is kept, copies, part that is read often, what one server does.
- **Out**: requests a second (average and peak, reads and writes), storage by day, year and in all, traffic in and out, memory for the cache, servers, open connections.
- Every result shows its sum in words and numbers, and what it means for the design, such as "one database can do this".
- "Use in my answer" writes the chosen lines into stage 2.
- "Ask about this" opens the chat with the question, the stage and the numbers.

## 9. What the chat knows (asked)

- A line over the box says what the chat is about: "Ticket sales, back of the envelope". Every question goes out with that.
- A question that makes no sense, or has nothing to do with it, gets a short, friendly warning that says why, and a better question to ask.
  A beginner's question is not such a question, and is always answered.
- BOB Dev says at all times, in a band over the chat, that its answers are recordings.
- As before: only the plan Lucas has. Never an API key, never credits.

## 10. Order of work (proposed)

| Part | What | Why there |
|---|---|---|
| 1 | The method and the question screen (5, 6, 9), texts of the present questions rewritten | Every later text is written for the nine stages |
| 2 | The window and the sections, with "+", edit and delete (2, 3), and one finished page in each section | The form is seen before hundreds of pages follow it |
| 3 | The calculator and the design in steps (7, 8) | They need part 1 |
| 4 | The pages, section by section (4) | The largest part, about 500 subjects by the lists |

Part 4 cannot be done at once: each page is written, checked and read. Proposed order: Core Concepts, Questions, Key Technologies, Cloud Native
Patterns, Design Patterns, Advanced Topics. Subjects without a page yet are shown in grey, so that the whole plan can be seen.

## 11. Other ways, and why not

- **Only repair stage 5.** There is nothing to repair in it, and the screen would stay unclear.
- **All pages first.** They would have to be written again when the form or the method changes.
- **Let Claude write each page when it is opened.** Quick, but nothing would be checked, it would use the plan each time, and it would fail without a connection.

## 12. Sources for the list of subjects

Lucas's pictures, the four AlgoMaster roadmaps, Refactoring Guru, GeeksforGeeks, Wikipedia, the Azure pattern catalogue and OpenCSF, as linked in
the message of 28 December, with the books, folders and notes read before (`2026-12-27-lessons-topics.md`). OpenCSF is under CC BY-NC 4.0.
Only names of subjects were gathered from the new links so far. Their pages are read when the subject is written.
