# Lessons: BOB teaches, then judges

Written 2026-12-27, after the learner tried the guided questions. Status: **approved by the learner on 28 December 2026. Nothing of it is built yet.** It changes sections 7, 8, 10 and 13 of [the design of BOB](2026-12-22-system-design-trainer-design.md), and all else there stays. [What the lessons cover](2026-12-27-lessons-topics.md) lists the choices and the lessons, and [the checks](2026-12-27-lessons-checks.md) what BOB looks for when it judges.

Extended the same evening, after reading the learner's course, books, own cases and the functions of the Hello Interview app. New are the slots of a hard part (section 4), the questions in a judgement (section 6), practice afterwards (section 9) and the two skills (section 10). Later the same evening the learner filled the folder with 69 saved lessons and 24 videos. From them come the look (section 7), the marks "later" and the list of needs (section 4), eight more choices and 76 more checks. Then came their AlgoMaster folder: small models that move (section 4), a lesson on the basics and a later group on the design inside one program (section 8), two more choices and 17 more checks. Then came the pages and videos on their list of links: the basics in parts (section 8), the boxes "One often hears" (section 4), two more choices, six more models and 21 more checks. Last, on 28 December, came four more videos and 16 more books: a third part of the basics, on the shape of an API (section 8), the order in which BOB examines a drawing (section 6), a first lesson on how a whole program is cut, four more choices, eight more models and 41 more checks. All these parts have not been checked against the code by a second reader. The plan for each part does that.

Lines marked **(Call)** were decided for the learner while writing. Everything else was asked for.

## 1. Intent

The learner pressed "Solve this stage" and got a list of changes. They expected to be taught: several ways to solve the problem, drawn step by step, then the theory. When they draw it themselves, BOB should say what is wrong or right and why. For every choice, such as the type of database, it should show the options with real products that should or should not be used. And it should look drawn by hand, with icons as an extra.

The aim stays the same: understand system design well enough to talk about it in an interview.

## 2. Goals, non-goals, anti-goals

**Goals**
- A lesson for each question: a drawing that grows step by step, several ways for each hard part, then the theory.
- An **option card** for every choice.
- A judgement of the learner's own drawing, shown on the drawing, with the reason for right and wrong.
- A hand-drawn look by default.
- Practice that makes it stay: sayings, short recaps, and cards that come back.

**Non-goals for now**
- Judging while the learner draws. It is step 3 of the design and needs the speed test first.
- Video, sound, scores, points and daily streaks.

**Anti-goals**
- A lesson that changes the learner's own drawing.
- "Never use X." A product is right or wrong for a job, not in itself.
- The same answer added twice.
- Texts or drawings copied from another site. BOB's lessons are written for BOB.

## 3. Approaches

| | How | For | Against |
|---|---|---|---|
| A | All lessons are written ahead and come with BOB | Open at once, cost nothing, checked | Only for the questions of BOB |
| B | Claude writes each lesson when it is asked for | Works for any question | Slow, uses the plan each time, differs each time, can be wrong |
| **C** | **Both, in one form:** written ahead for BOB's questions, by Claude for the learner's own | The best of each, one screen | Two sources to keep in step |

**C is the proposal (Call).** The learner was shown it with a sketch and asked for the option cards on top.

## 4. The lesson

### Where it is
- Each question on Home has **"Learn"** beside "Start". "Learn" opens the lesson, "Start" an attempt, as now.
- In an attempt, **"Teach me this stage"** takes the place of "Solve this stage". It opens the chapter of that stage. First it asks what the learner would do, in one line that can be skipped, as now. **(Call)** The guess then stands at the end of the chapter, beside the ways, so the learner can compare it. "What does Claude say to my guess?" is a button there and one request.
- The lesson has a canvas of its own that cannot be changed. It takes the place of the learner's board, not a place beside it, because two canvases do not fit in the window. The learner's board is never touched. "Back to my drawing" returns to it.
- Going to a lesson and back loses nothing: not the drawing, not the words, not an answer of Claude's that is still coming, and not the steps of Cmd+Z. Earlier versions, which open in the same place, do lose the last two today, so this is tried first.
- **Changed on 28 and 29 December 2026:** the button is "Put this on my board". It works on any board, in a frame "BOB's answer" that grows from stage to stage; see `2026-12-28-sections-and-method-design.md`. The next point is how it was planned first.
- **"Start from this drawing" (Call)** copies a step to the learner's board, only when that board is empty, in one undo step.

### The chapters
They are the seven stages, so a lesson and an attempt go side by side.

| Stage | Its chapter |
|---|---|
| 1 Requirements | What it must do, what is left out, and why these few matter most |
| 2 Numbers | The sums, one line at a time, and which decision each number settles |
| 3 API and data | The calls and records, with the option card for the database |
| 4 High-level design | One step for each requirement. The drawing grows |
| 5 Deep dives | The hard parts. Two to four ways for each, then the theory |
| 6 Failure and growth | What breaks first, and what is added |
| 7 Wrap-up | The whole drawing, the decisions in one line each, the needs gone through once more, and what a middle, senior and leading engineer would be expected to say ([the signs](2026-12-27-lessons-topics.md)) |

### The needs stay in sight
**(Call)** A short list of the needs stands beside the drawing through the whole lesson. Each quality in it has an object and a number: "search answers in half a second", not "fast". A need gets its tick in the step that meets it. So the learner sees at any time what the drawing can't do yet.

### A step
- One drawing grows through the whole lesson, in about ten small steps, each with one or two new parts **(Call)**.
- The drawing. What is new stands out, by colour and by a mark, not by colour alone.
- **What is new, why, and where it breaks.** The last one leads to the next step, or leaves a small mark **"later"** on the part **(Call)**. The deep dives take these marks one by one.
- The path of one request, as numbers on the arrows with a line of text for each.
- The option cards of the choices made in it.

### The ways of a hard part
- **First a story.** Two people with names use the simple drawing, and it breaks in front of the learner.
- **Then "Your turn".** One question, before any repair is shown. The learner can type an answer or go on. **(Call)**
- **A sum,** when it settles which way to take.
- Two to four ways, each marked **Weak**, **Good** or **Strong**. Weak ones are there on purpose: they are what most people try first. The marks show only after the learner has guessed or gone on, because before that they give the answer away **(Call)**.
- Each has its own drawing, how it works, what goes wrong or what it costs, and when it is the right one after all.
- The learner switches between them, and the drawing changes in place.
- **Then the theory:** the general idea in a few sentences with its proper name, one line to remember, two other questions in which it comes back, and the sentence to say in an interview.
- **Failures to press (Call).** Where it fits, the drawing has a button such as "Lose the answer" or "Freeze the worker". The learner says what still works, then BOB shows it. For ticket sales it is this one: a buyer's hold runs out while the program is frozen, the seat goes to somebody else, and the program wakes up. The checks list 48 of them.

### One often hears
**(Call)** Some sentences on system design are said everywhere and are too simple, such as "pick two of three". Where one of them fits, the hard part has a small box with two lines: what one often hears, and what is right. There are 16 so far ([the list](2026-12-27-lessons-topics.md), section 11). The box is optional, and a hard part has one at most.

### Small models that move
**(Call)** for this whole part. Some faults don't show in a drawing that stands still: a line that grows, a server that falls because another one fell, two buyers a moment apart. A hard part can have one small model for this, in a field of its own below the drawing.

- Dots are requests, bars fill up, and one number says what is lost.
- **The learner changes one thing,** and says first what will happen.
- It is worked out and not filmed. The same setting always shows the same. It can run, or go on step by step.
- What it showed stands below it in one sentence. When the Mac is set to reduce motion, nothing moves, and the steps stay.
- 24 are planned ([the list](2026-12-27-lessons-topics.md)). The first lesson gets **one, "Two at once"**. It shows whether they are worth the work, before the others are made.

## 5. Option cards

A **choice** is a place in the design where more than one type of part could do the job: where data lives, what carries messages, how a page hears of news, who gets a seat that two people want.

### What a card says
1. **The job,** as a question: "Where do the sold seats live?"
2. **What decides it here:** two or three needs of this question.
3. **The options by type,** each with a mark for this job (**Fits**, **Works, at a price**, **Not here**), the reason in one sentence, and products: which to take, which to leave, and why.
4. **When I would switch:** what would have to change for another option to win.
5. **To say in an interview:** "I chose X over Y because Z. I'd switch if W."

### An example
It shows the form. The facts are checked again when the lesson is written.

**Ticketmaster: where do the sold seats live?** What decides it: a seat is sold once, seat and booking change together, and there are far more reads than sales.

| Type | For this job | Take | Leave |
|---|---|---|---|
| SQL | **Fits.** One transaction changes the seat and the booking, or neither | PostgreSQL, MySQL | SQLite: it is one file for one machine, and many servers sell at once |
| Key-value | **Works, at a price.** A write can be tied to "only if the seat is free", but each new question about the data needs a key or an index planned for it | DynamoDB | Redis as the only store: a sale it has just confirmed can be lost when a server stops. It is a good place for short holds |
| Document | **Works, at a price.** Good for event pages, which differ. For a sale it needs transactions across documents, and then has little over SQL | MongoDB | |
| Wide-column | **Not here.** Made for very many writes. "Only if it is free" is possible, but slow, and most of its strengths go unused | | Cassandra for the sale. It would fit a log of every click |
| Search | **Not here** as the store. It answers a little behind, so a sold seat could still look free | | Elasticsearch for the sale. It fits finding events by words |

The same form without a database, **"How does the page hear that a seat is gone?"**: asking again every few seconds, one open line from the server (SSE), or a line in both directions (WebSocket).

### Where they show
- **In a lesson,** at the step where the choice is made.
- **On the learner's own board:** a selected piece has a button **"Options"**. BOB goes by the type of the piece: a database leads to "Where does the main data live?".
  - When the question has a card for it, that one shows. When it has several, such as one for the seats and one for the short holds, BOB asks which job this piece has and keeps the answer with the piece **(Call)**.
  - Otherwise the **general card** of that choice shows: the same types side by side, with what each is good at, what it is bad at, and products, but without marks for this job.
  - Both are written ahead and use no plan.
- **"For my design"** on a general card asks Claude to mark the options for this question. One request on the plan, and it says so.
- **"Use this"** on a product changes the selected piece and keeps its arrows. A name that the learner gave stays, and otherwise the piece takes the name of the product. BOB can already do that. A card about ways, such as SSE against WebSocket, has no "Use this".
- **In the judgement:** a wrong choice links to its card.

### How they are made
- Types and products are those of BOB's catalogue, which ties each product to its type. Two to four products for a type are enough. A product that is not in the catalogue can be named, but not used from the card. The catalogue has to learn that a product can have two types: Redis is only a cache in it today, and here also a key-value store.
- **One general card for each of the 35 choices** that come back in one design after another ([the list](2026-12-27-lessons-topics.md)). A lesson adds only its marks and reasons. So a new lesson costs less, and the learner meets the same choice again with another answer.
- Some choices are between ways and not between types, such as when a list is put together. Their cards show a small drawing for each way, and name the products in the reason.
- Every fact about a product is checked against its maker's own pages, and the card keeps the address and the date. A card says "for this job", never "in general".

## 6. Judging the learner's drawing

"Finish stage" stays, and its answer is no longer only words in the chat:

- **The order of a good examiner (Call),** the same each time, so that the learner takes it over:
  1. Which need matters most, and what is its number?
  2. Follow its way through the drawing, from the person to the data and back.
  3. At each choice on this way: what is it known to be weak at, and what here takes care of that?
  4. Which other need pays for this choice?
  5. Say what is right, and why.
  6. For each risk: repair it, or accept it aloud. "We accept that" is a good answer when it comes with a reason and breaks nothing that the question demands.
- **A wish becomes a test.** "It has to be quick" can't be judged. BOB helps with six blanks: who, does what, when (on a quiet day, on the busiest, or with something broken), with which part, what should happen, and how it is measured. If the learner has no number, BOB offers a silly one, "Is a day later fine?", and goes down from there.
- **Marks on the drawing,** on the piece or arrow concerned. They have the levels of section 9 of the design, **Suggestion, Warning, Mistake, Critical**, and one more: **Right**. A level shows by shape and word, not by colour alone. Judging while the learner draws will use the same marks later.
- **Story and question first (Call).** A mark that is not Right tells in one or two sentences what happens to a person, and asks the question that leads to the fault. The repair, its price, and when it is not needed stand behind "Show me".
- **What a drawing can't show is asked, not claimed (Call).** Whether the sale checks the hold again can't be seen. Such a mark says "Question" and how serious it can get, for example "Question, up to Critical".
- **A reason counts.** "No load balancer, because a short break is fine" is Right when it fits the needs. What the learner says about the question is taken as true.
- The 298 [checks](2026-12-27-lessons-checks.md) say what to look for. Claude gets only those that fit the question and the stage, not all of them **(Call)**.
- Each mark says **why it is right or wrong for this question**. When the approach is one of the lesson's ways, it is called by its name: "This is 'look, then sell'."
- For a wrong choice: what happens to a real user, what would fit better, and its option card or way.
- **What is missing** has no place on the drawing. It stands in a list above the answer in the chat, the most serious first, as the need that nothing meets and not as the part to add **(Call)**. What Claude is given no id for, such as an arrow that joins only one piece, is spoken of there too.
- At least one thing that is right, when there is one, and at most five that are wrong or missing.
- "Ready" or "Not ready yet" stays, and BOB still moves nobody.
- What was written in the document is judged in the same way, with the mark at the stage.
- Marks are kept with the answer and are there again when the board is opened. A mark goes when the learner changes the part it is about, also when that happened while Claude was still judging. They are not part of the drawing or its exports.
- One press is one request on the plan.

## 7. The look

- **Drawn by default** for new boards and all lessons: sketched dark lines on white, no fill, and the lettering "Comic Shanns" **(Call)**. That is the look of the drawings the learner showed. They were made with the same canvas that BOB uses, and the lettering already comes with BOB. It reads better when small than Excalidraw's handwriting does.
- **Colour has a meaning (Call).** One colour for what is new in a step, one for what breaks. Everything else stays dark on white.
- BOB draws everything flat and in a plain font today, so this is new work for pieces, groups, arrows and the twelve shapes. The lettering has to be loaded before a name is measured.
- The shape tells the type:

| What | Shape |
|---|---|
| People | A stick figure |
| Services, workers, gateways | A box |
| Databases, caches, storage | A cylinder |
| Queues and logs | A lying tube with compartments |
| Outside systems | A box with a dashed edge |
| Anything else | A box with the type under the name |

- The name stands inside the shape, and the product under it in small letters: "Seats", then "PostgreSQL". When both are the same, it is there once.
- **Words belong to the drawing (Call).** An arrow carries its call, such as "hold seat 14 for Mia". Beside a database stands a short list of what it keeps. A box can name up to three duties. The learner can write all three on their own board as well, and "Finish stage" reads them.
- **"Drawn | Icons"** is a switch of each board. With "Drawn", a single piece can still show its icon. Cloud makers' icons show only when the learner chooses "Icons" or that piece.
- Boards from before keep their icons until the learner switches. Switching is one undo step. A drawn piece is larger than an icon, because its name is inside. It keeps its middle, so on a crowded board two can touch, and the learner moves them **(Call)**.
- Claude is told the same about a board in either look.

## 8. Where lessons come from

**BOB's own questions:** URL shortener, news feed, chat system, and new: **ticket sales**, in the manner of Ticketmaster. Their lessons lie in the repo beside the questions. They open without Claude. Twelve more follow, in the order of [the list](2026-12-27-lessons-topics.md): six that each teach a choice still missing, then six for practice. After the first four come three short ones on the basics **(Call)**. **"One shop grows"** follows a single tap first, and then each repair shows the next thing that is full. **"The shop stays open"** is about what goes wrong. **"The shop opens its door"** is about how other programs talk to it, and how to keep strangers out.

**A later group (Call):** the design inside one program, with boxes for classes. It is the way to software architecture, and it needs another kind of drawing, so it gets a plan of its own. [The list](2026-12-27-lessons-topics.md) has a first lesson on cutting a whole program into parts, and then ten designs in their order.

**The learner's own questions:** Claude writes the lesson.
- Chapter by chapter, when one is opened, so nobody waits for all seven. Each is one request, and BOB says so before it goes out.
- The drawing grows from chapter to chapter, so chapters 4 to 7 need the ones from 4 before them. When one is missing, BOB says so and how many requests it takes **(Call)**.
- A chapter is kept. Opening it again costs nothing. "Write it again" makes a new one, and the later ones then say that they were written for the drawing before.
- BOB checks the form. What does not arrive whole is not kept.
- It says "Written by Claude", because its facts are not checked.
- Its drawings are placed as BOB places proposals today, so they can be less tidy than the written ones until step 4 brings the automatic layout. A step has at most 12 changes and no regions or zones.

## 9. Practice afterwards

A lesson that is read once is forgotten. All of this comes with the lesson, written ahead, and uses no plan unless it says so. **(Call)** for the whole section: the learner asked to get more out of the app and their notes, and this is the proposal.

- **Sayings.** Five to seven short lines at the end of a lesson, each one decision or one trap: "A lock waits for you. A lease runs out." They show only after the learner has been through the hard parts.
- **Recap in 30 seconds.** The learner writes the design in a few sentences, in the order of a request. BOB shows its own beside it. "What did I miss?" asks Claude, and is one request.
- **Three sums or changes,** each harder: the same sum with new numbers, a number that turns the choice around, and something that fails. The answer is folded.
- **Cards that come back.** Each saying, choice and sum becomes a card. BOB shows it again after 1, 3, 7, 14 and 30 days. "Didn't know" starts it again from the first day. Home says how many are due, without a reminder or a streak. The learner's 70 exercises become cards of this kind.
- **Choices.** A page with the 35 general option cards, to look something up without opening a lesson.
- **Ask about this mark.** Below each mark there is a line to ask back. It is one request, and Claude knows which mark is meant.

Seen in the Hello Interview app and left out for now: spoken answers, a mock interview by voice, reading aloud, points and streaks. A mock interview in writing fits later: the seven stages against the clock, judged at the end and not in between.

## 10. The two skills

They lie in the repo, in `.claude/skills/`, and hold how BOB teaches. Each was tried with fresh readers, with and without it.

- **`bob-write-lesson`** has the slots of a hard part, of an option card and of a step, and the rules for facts and words. Who writes a lesson, a person, a builder or Claude inside BOB, fills these slots. For the learner's own questions, BOB sends the same rules with the request.
- **`bob-judge-drawing`** has the order of a judgement, the slots of a mark and the levels. Its rules go into what BOB sends with "Finish stage" **(Call)**, in place of the shorter ones of today.

Without the judging skill, three readers gave seven or eight faults at once, each with its repair, and asked almost nothing. With it, three readers gave five each, four of them the same, with a story and a question, and the repair folded away. A second test with a nearly right drawing showed that the skill made the judge too strict, so it now says when a drawing is ready, and what waits for a later stage. With that rule, readers called this drawing ready and the faulty one not ready. After the 76 new checks and the new slots for lessons, each skill was tried once more. The judge came to the same verdict with five marks, and the trial lesson filled all the new slots. After the third round they were tried again: the nearly right drawing was still called ready, one lesson rightly left the model out, and the one on two buyers for one seat used it as planned. After the fourth round only the lesson skill was tried again, with the piece "Who is Ben?" from the basics: all slots were filled, and the new box "One often hears" fitted.

## 11. What goes

- "Solve this stage" with its list of ticks. "Teach me this stage" replaces it, and with it goes the fault that one answer could be added again and again. Attempts that have such answers keep them.
- "Compare with a strong answer" becomes the chapter of stage 7. For the learner's own drawing, "Finish stage" there says how it differs.
- Proposals in the chat stay as they are.
- The trade-off explorer of section 13, "What if?" on a piece, becomes "Options". Its preview of a swap on the canvas goes to step 4 with the rest of it.

## 12. Order of work

Each part ends with a try in BOB Dev.

1. **The look and one lesson:** drawn pieces, the lesson screen, and the whole lesson for ticket sales with its option cards, its failures to press, the model "Two at once", sayings and three sums. It needs no Claude, so what is seen there is the real thing. Only the choices that this lesson uses get their cards here.
2. **Judging:** marks on the drawing with their questions, "Options" with the 35 general cards on the learner's own board, and the page "Choices".
3. **Cards that come back,** and the recap. Small, because the texts are there by then.
4. **More lessons:** the three for the questions that BOB has, the three on the basics, then the other twelve, a few at a time. Each brings its models, if "Two at once" was worth it.
5. **Lessons for the learner's own questions,** by Claude. **(Call)** It can come before the twelve, because by then the form has proved itself on four lessons.

The group on the design inside one program comes after these. After that the order of the design goes on with step 3, judging while the learner draws. It uses the marks of part 2.

## 13. Testing

- As before: the real Claude is only run by the learner, and all tests use the stand-in.
- For every lesson: each step and way can be drawn, nothing overlaps, every arrow joins two parts, every product in "Take" is in the catalogue, and no text is longer than its place. For every model: the numbers it shows are those of the sum in the text.
- A fresh reader checks the facts of each lesson against its sources before it goes in.
- The stand-in is written anew for this: it answers about the parts that are really on the board, and does not give one answer twice. The recorded answers of today cannot do that.
- Going to a lesson and back, with an answer still coming, with words half typed, and with steps to undo.

## 14. Risks

- **Writing good lessons is most of the work.** One is written and tried first, before the other three.
- **Facts about products age.** Hence the address and the date on each.
- **Sketched lines and lettering at small sizes** can be hard to read. The first part tries both at the smallest window.
- **Claude's option cards can be wrong.** They are marked as Claude's.

## 15. Left to the builder

The file format, the drawing of the shapes within Excalidraw's limits, how arrows meet them, the exact words of buttons beyond those named here, sizes and colours within section 7 of the design, and how kept chapters lie in the library.

## 16. What part 1 built otherwise

Built on 28 December 2026. Where this differs from the sections above, this holds.

- The needs stand in a strip above the words and the drawing, not beside the drawing. There they hid parts of it. The strip can be folded, and is folded at first in a small window.
- A drawing is never shown smaller than 0.875 of its size on a board. In a small place it scrolls.
- The guess before "Teach me this stage" is asked in a small window over the board, not in the chat, so it works without Claude.
- When BOB asks about leaving a board, the lesson steps aside and comes back after "Stay".
- "Our drawing now" is a button of its own beside the ways of a hard part.
- In the lesson on ticket sales, the card on the kind of database comes after the first hard part, because it would give that answer away. The four hard parts have no box "Often heard": none of the sentences collected belongs to them.

## Sources

- The learner's messages of 27 December 2026, and their board "Ticketmaster" in BOB Dev.
- For how a lesson can be built up, named by the learner: [Hello Interview](https://www.hellointerview.com/learn/system-design/). Their folder holds 69 saved lessons and 24 videos. The lessons were read in full as text, and the videos by the words spoken in them. Of the drawings, only the look was studied. The letter in the folder still asks the site for permission, so everything was read for facts and ways of teaching: no sentence, table, drawing or order of a page is used, and a program looked for runs of eight equal words.
- Where a lesson of the site was wrong or doubtful, BOB doesn't follow it. Whatever a card says about a product is checked on its maker's page first.
- The learner's AlgoMaster folder: 14 lessons with the words of their videos, 14 newsletters, a handbook and 33 small designs. The letter in that folder asks for permission too, and the small designs and programs are under the GPL. So the same rule holds: facts and ways of teaching, and no sentence, drawing or line of code. The moving pictures of that site were not in the folder. BOB's models are its own.
- The learner's list of links: two pages of GeeksforGeeks, two single videos, and nine walkthroughs from Hello Interview's playlist, by the words spoken in them. The words were read on the page and not kept, so no program could compare BOB's sentences with them. The same rule holds. InterviewBit refuses to be read by a program. On 28 December four more videos were read in the same way.
- The Hello Interview app was looked at from outside for its functions only. Its lessons were not looked for, and nothing was taken out of it.
- The learner's course on system design, machine learning and generative AI, 27 books, 25 own cases and 70 exercises. What was read, what was not, and which page a check comes from, is in [the checks](2026-12-27-lessons-checks.md).
