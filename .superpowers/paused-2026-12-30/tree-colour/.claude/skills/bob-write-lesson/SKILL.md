---
name: bob-write-lesson
description: Use when writing, changing or checking teaching material for BOB: a lesson, a chapter, a step, the ways of a hard part, an option card, a recall card, or a new system design question. Also when such a text explains only one solution, starts with the answer, names products without a reason, or has facts without a source.
---

# Writing a lesson for BOB

A lesson lets the learner see a simple design fail, guess the repair, and then compare several. What they compared, they can defend in an interview.

## The nine chapters

A lesson has one chapter for each stage of a question, in this order. `wrongIn` in `src/lesson/lesson.ts` holds it to that.

| | Chapter | Holds |
|---|---|---|
| 1 | Requirements | What it must do, how well, and what is left out |
| 2 | Back of the envelope | The assumed numbers, and sums that each settle something |
| 3 | Core entities | A small example first, then the things, what is kept of each, and how they belong together |
| 4 | API and interfaces | The calls, why they look like this, and what we ask of others |
| 5 | Data flow | One case from start to end as a `flow`: numbered steps on a drawing in which our system is a single box |
| 6 | System design | The first drawing, step by step, until the whole way works |
| 7 | Failures, security, growth and resilience | What stops, who may do what, what breaks first when it grows. It stands on chapter 6 **alone** |
| 8 | Deep dives | The hard parts. The first goes on from the last drawing of chapter 7 |
| 9 | Any questions? | The whole in a minute, what to defend and to change, what is open, practice |

A part, word or choice that only a deep dive brings may not stand in chapters 1 to 7, nor in a card that opens there. A need gets its tick at the step where all of it holds, also when an earlier step did half of it.

The drawings of the chapters are one design. A part has the same `key` in all of them, also when a later chapter calls it something else, and the last drawing has every key: "Put this on my board" adds to the learner's board only the keys that are not there yet, and takes away the arrows and parts that the later chapter no longer has, unless the learner has touched them.

Words right after a `flow` keep its drawing and its numbers in view, so they may speak of "step 5". A `words` part may also stand between two hard parts, for a question that needs only a few sentences. `answers` in a `words` part has the numbers, from 1, of the lines that are an answer to the stage: "Put this on my board" takes those along, and leaves the lines that only speak to the reader. Every chapter needs something for the board.

Where money or a place in a line is at stake, read each step again as if the same news came twice at the same moment, came late, and never came. "Look, then write" is wrong there too: what may count only once is written first. And for each thing that can get lost, name the part that asks again, and draw it.

A lesson is made by `lessons/make/<id>.mjs`. Change that file and run it; never change the JSON by hand. A test compares the two.

## Hard part: the slots

A hard part has all of these, in this order. Only "Model" and "Often heard" may be missing:

| Slot | Holds |
|---|---|
| Story | Two or three sentences with named people. The simple drawing breaks in front of the reader |
| Your turn | One question. It stands **before** any repair |
| Sum | One calculation with the numbers of chapter 2, and the decision it settles. Where a number is missing, assume one and say so |
| Ways | Two to four, each marked **Weak**, **Good** or **Strong** (a mark may come twice). BOB shows the marks only after the learner's guess. The first is what most people try. Each has its drawing, how it works, what goes wrong or what it costs, and when it is right after all |
| Press | One thing that stops, comes late or comes twice, as the text of a button: "Freeze the buyer's program". Then what still works and what does not, for the strongest way |
| Model | Only when the fault shows in motion or over time. What moves, the **one** thing the learner changes, the question before it runs, and the numbers for two settings: one that holds and one that breaks. Else leave it out |
| Theory | The general idea in at most three sentences, with its proper name |
| Often heard | Only when one of the too simple sentences (topic list, section 11) belongs to this very fault. The sentence, and what is right, in one line each. Else leave it out |
| Remember | One line, best as a contrast |
| Comes back in | Two other questions with the same problem |
| Say it | "I chose X over Y because Z. I'd switch if W." |

## Option card: the slots

| Slot | Holds |
|---|---|
| Job | A question: "Where does the hold live?" |
| What decides it here | Two or three needs, with numbers |
| Options | By type. Each: **Fits**, **Works, at a price** or **Not here**, the reason in one sentence, and with "at a price" also the price. **Take:** products, or "nothing". **Leave:** a product that people often take for this job, and why it fails. Leave this out when there is none |
| When I would switch | What has to change for another option to win |
| Say it | One sentence as above |

At least one option is "Not here". The marks are for this job, never in general.

When the options are ways and not products (when a list is put together, how a double is noticed), each gets a small drawing in place of "Take" and "Leave", and the reason names a product that can do it.

## Step of a growing drawing

What is new, which need or fault called for it, and where the drawing breaks now. The last leads to the next step, or stays on the part as a small mark "later" that names the hard part which settles it. A part without such a call stays out. About ten steps make a whole lesson, each with one or two new parts.

Each need stands in the lesson with its object and a number ("search answers in half a second"), and names the step that meets it. When a sum shows that a part is not needed, say so in the step: that teaches as much as a part.

## Facts

- **Products:** each claim about a product carries the address of its maker's page and the date it was read. Without one, write `(to check)` behind it.
- **Sums:** work each one again, in small steps the reader can follow.
- **Words and drawings:** BOB's own. Books, courses and other sites give facts, never sentences, tables or the order of a page. Test with a search for runs of eight equal words.
- **People:** no names of real employers or customers.

What the learner wrote themselves may be used as it is: 25 worked cases with 103 drawings and 70 exercises. `docs/superpowers/specs/2026-12-27-lessons-topics.md` says which fits which lesson, and which of their numbers are wrong. It also has the 35 choices with their options, which lesson teaches which, a sketch of each lesson (first answer, hard parts, one sum, what to press), 24 models with their numbers, and 16 sentences that are too simple, with what is right.

## An example of ways

Hard part "The code of a short link", 100 million links a year:

> **Story.** Mia and Tom each shorten a page. Both get the code `a7Kp2x`. Now Mia's friends see Tom's page.
> **Your turn.** How would you make sure that no code comes twice?
> **Sum.** 6 letters from 62 signs give 62^6, about 57 billion codes. 100 million a year fill less than 2 in 1,000 of them. So there is room enough. But by chance, about 88,000 new codes in that first year are already taken. So the design needs an answer to it.
> **Ways.** *Weak:* cut the code from a hash, and hope. Right for 100 links. *Good:* the same, and the database refuses a code it already has; then try again. It costs a second try now and then. *Strong:* count up and write the number with 62 signs. Never twice, but codes can be guessed, and the counter must not stand still.
> **Remember.** A hash is probably different. A counter is certainly different.
> **Comes back in** order numbers, and names of uploaded files.
> **Say it.** "I chose a counter over a hash because it never repeats. I'd switch if codes must not be guessed."

## Common faults

| Fault | Repair |
|---|---|
| The story is followed at once by the solution | Put "Your turn" between them |
| Only one repair | Add the way that most people try first, and what it costs |
| "Choose it when: traffic is high" | Give the number from this question |
| A list of products | Say which to take, which not, and why for this job |
| Code before the idea | A sentence and a drawing first. Code only when it is the idea |

## Words

For a beginner who reads English as a second language: short sentences, one idea in each, everyday words, a technical name only after its thing was shown. No emojis.
