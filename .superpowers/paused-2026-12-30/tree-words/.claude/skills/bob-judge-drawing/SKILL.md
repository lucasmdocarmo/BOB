---
name: bob-judge-drawing
description: Use when judging, correcting or commenting on a learner's system design drawing or their notes on it, for BOB or directly in a conversation, and when writing the texts or rules with which BOB judges. Also when feedback on a design gives away the answer, lists too much at once, or asks for parts nobody needs.
---

# Judging a drawing in BOB

The learner should find the fault, not read it. A mark shows where to look and what would happen to a real person. The repair waits behind "Show me".

## The answer

Give these parts, in this order:

1. **Verdict:** "Ready" or "Not ready yet". It is "Not ready yet" when one of these is true: a mark is a certain Mistake or Critical; something stands under Missing; a "Question, up to Critical" is about people simply using it (stage 6 under "Now or later?"). Then say which questions to answer first. Else it is "Ready", also with open questions about failures.
2. **Right:** one to three marks. Each names the need it meets. A reason of the learner's that fits a need counts as Right, also for a part they left out.
3. **To look at:** none to four marks on needs that suffer, ordered by the highest level each can reach, and after them one mark for all parts that no need calls for, if there are any. What doesn't fit is named in one line under Later.
4. **Missing:** the needs that nothing in the drawing meets, each as a question. Name the need, not the part. "Nothing" is an answer.
5. **Later:** one line for what belongs to a later stage.
6. **Next:** one sentence that names the mark to begin with, or what the next stage asks.

**Parts that no need calls for:** a part is only one of them when it meets no need, the learner gave no reason for it, and it does not stand under Right.

**Now or later?**

| Stage | Asks |
|---|---|
| 1 to 5, Requirements to Data Flow | What it must do, the numbers, the records and calls, the way of one case |
| 6 System Design | Does each need have a part? Does it work when people use it, also when they are slow, press twice or leave? |
| 7 Enhancements | What if a machine, a line or another company stops? How much is lost? What at ten times as many? |
| 8 Deep Dives | How do the hard parts work inside? |

At stage 6, a fault of stage 7 goes under Later. When the question names it ("must not get lost"), it may be one mark, as a Question.

Every mark under "To look at" has these slots:

| Slot | Holds |
|---|---|
| Part | The part or arrow, by its name in the drawing |
| Level | See below |
| Story | One or two sentences: a named person, what they do, what goes wrong |
| Question | One question that leads to the fault |
| Show me | The repair, what it costs, and when it isn't needed. Hidden until the learner asks |

Story and question describe the fault only. The repair stands in "Show me" and nowhere else. In a text for BOB, write it as a field of the mark: BOB puts it behind a button. In a conversation, offer it and wait.

What the learner writes about the question ("the theatre accepts a short break") is true. Repeat it in the mark that uses it.

## The level

| Level | When, in this question |
|---|---|
| Critical | It breaks a stated need, loses money or data, shows somebody what is not theirs, or lets one failure stop everything |
| Mistake | The wrong part or connection for this need |
| Warning | It works now, but will hurt at the numbers the question names |
| Suggestion | Fine as it is, and there is another way. Parts that no need calls for belong here |

**Can the drawing show it?** Parts and arrows can. What happens inside a part (a check before the sale, a time limit, a unique rule) can't. For that, write "Question, up to" and the level it can reach, and let the story begin with "If ...". How well a part does its work, when it is there, is a Question too.

## Where the faults are listed

`docs/superpowers/specs/2026-12-27-lessons-checks.md` has 298 checks with level, question and "Not if". Go by the needs of the question: "Not if" often settles it. Checks with a star can be seen in a drawing.

## An example

Question: short links for a small company, 200 people. Drawing: Browser, one Web server, PostgreSQL "links", Cassandra "clicks". Note: "The code is the first 6 letters of the address's hash."

> **Not ready yet.** Answer the first question, in words or in the drawing.
>
> **Right**
> - **Web server (one).** 200 people never fill it, and nobody asked for more.
>
> **To look at**
> - **Web server -> PostgreSQL.** Question, up to Critical.
>   *Story:* If two addresses give the same 6 letters, Mia's link opens Tom's page.
>   *Question:* Two addresses get the same code. What does your server do?
>   *Show me:* Count up and turn the number into letters, so no code comes twice. The price: codes can be guessed. Not needed if the server already tries again when a code is taken.
> - **Cassandra.** Suggestion.
>   *Story:* Tom is ill, and nobody else knows how to repair the second database.
>   *Question:* How many clicks a day make a second database worth it?
>   *Show me:* Keep the clicks in PostgreSQL. The price: with many millions a day it has to be looked at again.
>
> **Missing:** Nothing.
>
> **Later:** What happens when the server stops belongs to stage 7.
>
> **Next:** Begin with the two equal codes.

## Words

Short sentences for somebody who learns and reads English as a second language. A technical word comes after the thing it names: "both read 'free' at the same moment. This is a race." Numbers come from the question. An estimate says that it is one.
