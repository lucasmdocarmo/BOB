// What a lesson must be, and that every fault is said with its place.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cardsIn, flowBy, needsAt, sketchAt, stepsOf, valueOf, wrongIn } from "../../src/lesson/lesson.ts";
import { answerOf, isThere, notIn } from "../../src/lesson/answer.ts";
import { STAGES } from "../../src/challenge/stages.ts";
import { SAMPLE } from "./help/lesson.mjs";

test("the sample is whole", () => assert.deepEqual(wrongIn(SAMPLE), []));

test("a lesson has a chapter for each of the nine stages of a question", () => {
  assert.equal(SAMPLE.v, 2);
  assert.equal(SAMPLE.chapters.length, STAGES.length);
});

const step = (l, n = 0) => l.chapters[5][n].step;
const hard = (l) => l.chapters[7][0].hard;
const flow = (l) => l.chapters[4][0];
/** What is spoiled, and what the sentence must say. */
const FAULTS = {
  "seven chapters": [(l) => l.chapters.splice(2, 2), /chapters: there are 7, .* 9\./],
  "the old form": [(l) => (l.v = 1), /^v: 1 is none of 2/],
  "a flow along no arrow": [(l) => (flow(l).path[0].to = "pay"), /Flow One ride.*rider to pay/],
  "a flow with an unknown part": [(l) => (flow(l).sketch.pieces[0].entry = "nothing"), /Flow One ride.*"nothing".*catalogue/],
  "a flow with no step": [(l) => (flow(l).path = []), /chapters\[4\]\[0\]\.path/],
  "a joint to nothing": [(l) => (step(l).grows.join[0].to = "gone"), /first.*"gone"/],
  "two joints between the same two": [(l) => step(l).grows.join.push({ from: "rider", to: "rent", says: "again" }), /first.*rider.*rent.*one arrow/],
  "two joints in a way": [(l) => hard(l).ways[0].sketch.joints.push({ from: "ana", to: "rent", says: "again" }), /look.*ana.*rent.*one arrow/],
  "a key twice": [(l) => step(l, 1).grows.add.push({ ...step(l).grows.add[0] }), /mail.*"rider".*already/],
  "an unknown part": [(l) => (step(l).grows.add[0].entry = "nothing"), /first.*"nothing".*catalogue/],
  "an unknown product": [(l) => l.cards[0].options[0].take.push("nothing"), /where.*"nothing".*catalogue/],
  "a product of another type": [(l) => l.cards[0].options[0].take.push("redis"), /where.*"redis".*sql/],
  "a product for a way": [(l) => l.cards[0].options[2].take.push("redis"), /where.*"Ask again and again".*type/],
  "a need that is never met": [(l) => l.needs.push({ id: "more", says: "More" }), /needs.*"more"/],
  "a need that is none": [(l) => step(l).meets.push("none"), /first.*"none"/],
  "a need lost that was not met": [(l) => (step(l).loses = ["one"]), /first.*"one".*lose/],
  "a need lost for good": [(l) => (hard(l).step.loses = ["mail"]), /needs.*"mail"/],
  "three new pieces": [(l) => step(l, 1).grows.add.push({ key: "third", entry: "service", name: "Third", x: 800, y: 0 }), /mail.*3 new/],
  "a later mark for nothing": [(l) => (step(l).grows.add[0].later = "never"), /first.*"never"/],
  "a later mark that stays": [(l) => (hard(l).step.grows = {}), /"one-bike".*settle/],
  "an arrow taken away that is not there": [(l) => (step(l, 1).grows.part = [{ from: "bikes", to: "rent" }]), /mail.*bikes.*rent/],
  "a path along no arrow": [(l) => (step(l).path[0].to = "bikes"), /first.*path.*rider.*bikes/],
  "no weak way": [(l) => (hard(l).ways[0].mark = "good"), /one-bike.*weak/],
  "one way": [(l) => hard(l).ways.pop(), /one-bike.*two to four/],
  "five ways": [(l) => hard(l).ways.push(...["a", "b", "c"].map((id) => ({ ...structuredClone(hard(l).ways[0]), id }))), /one-bike.*two to four/],
  "a wrong sum": [(l) => (l.chapters[1][0].sum.lines[1].is = 3.34), /10 \/ 3.*3\.34/],
  "a sum that is none": [(l) => (l.chapters[1][0].sum.lines[1].work = "alert(1)"), /alert\(1\)/],
  "a card that nothing opens": [(l) => l.cards.push({ ...structuredClone(l.cards[0]), id: "lost" }), /"lost"/],
  "a card that is not there": [(l) => step(l).cards.push("gone"), /first.*"gone"/],
  "a page without https": [(l) => (l.cards[0].sources[0].page = "http://example.com"), /where.*https/],
  "a page without a date": [(l) => (l.cards[0].sources[0].read = "today"), /where.*date/],
  "a title too long": [(l) => (step(l).title = "x".repeat(81)), /step\.title.*80/],
  "a story line too long": [(l) => (hard(l).story[0] = "x".repeat(301)), /story.*300/],
  "a line too long": [(l) => (l.chapters[0][0].lines[0] = "x".repeat(401)), /lines.*400/],
  "words on an arrow too long": [(l) => (step(l).grows.join[0].says = "x".repeat(41)), /says.*40/],
  "too many duties": [(l) => step(l).grows.add[1].details.push("three", "four"), /first.*rent.*list/],
  "a missing field": [(l) => delete step(l).why, /step\.why/],
  "a field too many": [(l) => (step(l).whom = "me"), /step\.whom/],
  "what breaks is not there": [(l) => (hard(l).ways[0].sketch.breaks = ["gone"]), /look.*"gone"/],
  "an answer that is no line": [(l) => (l.chapters[0][0].answers = [3]), /chapters\[0\]\[0\].*line 3/],
  "one id for two steps": [(l) => (step(l, 1).id = "first"), /"first".*twice/],
};
for (const [what, [spoil, says]] of Object.entries(FAULTS)) {
  test(`${what} is found`, () => {
    const lesson = structuredClone(SAMPLE);
    spoil(lesson);
    const found = wrongIn(lesson);
    assert.ok(found.some((each) => says.test(each)), `${says} is not in: ${found.join(" | ") || "nothing"}`);
  });
}

test("a flow stays in view with the words that follow it, and with nothing else", () => {
  const lesson = structuredClone(SAMPLE);
  const [flowing, words] = lesson.chapters[4];
  assert.deepEqual([flowing.is, words.is], ["flow", "words"]);
  lesson.chapters[4] = [words, flowing, words, words, { is: "needs" }, words];
  assert.deepEqual(lesson.chapters[4].map((_, n) => flowBy(lesson.chapters[4], n)), [null, flowing, flowing, flowing, null, null]);
});

test("the cards of some parts are those of their steps, of their hard parts, and those that stand alone", () => {
  assert.deepEqual(cardsIn(SAMPLE, SAMPLE.chapters[3]).map(({ id }) => id), ["where"]);
  const lesson = structuredClone(SAMPLE);
  lesson.cards.push({ ...structuredClone(lesson.cards[0]), id: "other" });
  step(lesson).cards = ["other"];
  hard(lesson).step.cards = ["where"];
  assert.deepEqual([5, 7].map((n) => cardsIn(lesson, lesson.chapters[n]).map(({ id }) => id)), [["other"], ["where"]]);
});

test("all faults are told, not the first alone", () => {
  const lesson = structuredClone(SAMPLE);
  lesson.cards[0].sources[0].read = "today";
  hard(lesson).ways[0].mark = "good";
  assert.equal(wrongIn(lesson).length, 2);
});

test("what is no lesson at all is said and does not throw", () => {
  for (const each of [null, 7, [], {}, { v: 1 }, { v: 2 }]) assert.ok(wrongIn(each).length > 0);
});

test("the drawing grows step by step, and a later mark goes with the hard part that settles it", () => {
  assert.deepEqual(stepsOf(SAMPLE).map(({ id }) => id), ["first", "mail", "one-write"]);
  const keys = (id) => sketchAt(SAMPLE, id).pieces.map(({ key, later }) => key + (later ? "*" : ""));
  assert.deepEqual(keys("first"), ["rider", "rent", "bikes*"]);
  assert.deepEqual(keys("mail"), ["rider", "rent", "bikes*", "line", "mailer"]);
  assert.deepEqual(keys("one-write"), ["rider", "rent", "bikes", "line", "mailer"]);
  assert.equal(sketchAt(SAMPLE, "mail").joints.length, 4);
});

test("a step can give a piece another list or a later mark, and changes nothing else of it", () => {
  const lesson = structuredClone(SAMPLE);
  const { step } = lesson.chapters[5].filter(({ is }) => is === "step")[1];
  step.grows.change = [{ key: "bikes", details: ["bike, rider", "rides"], later: "one-bike" }];
  const at = (id) => sketchAt(lesson, id).pieces.find(({ key }) => key === "bikes");
  assert.deepEqual(at(step.id), { ...at("first"), details: ["bike, rider", "rides"], later: "one-bike" });
  assert.deepEqual(wrongIn(lesson), []);
  step.grows.change = [{ key: "nobody", later: "nothing" }];
  assert.deepEqual(wrongIn(lesson), [`Step ${step.id}: it changes "nobody", which is not there.`, `Step ${step.id}: "nothing" is to come later, and is no hard part.`]);
});
test("a stop of a path has an arrow that points its way: its number would stand on one that points the other", () => {
  const lesson = structuredClone(SAMPLE);
  const { step } = lesson.chapters[5].find(({ is }) => is === "step");
  const [first] = step.path;
  step.path.push({ from: first.to, to: first.from, says: "And back." });
  assert.deepEqual(wrongIn(lesson), [`Step ${step.id}: its path goes from ${first.to} to ${first.from}, where no arrow is.`]);
});
test("a need is met from its step on, until a step loses it", () => {
  assert.deepEqual([...needsAt(SAMPLE, "first")], []);
  assert.deepEqual([...needsAt(SAMPLE, "one-write")].sort(), ["mail", "one"]);
  const lesson = structuredClone(SAMPLE);
  hard(lesson).step.loses = ["mail"];
  assert.deepEqual([...needsAt(lesson, "one-write")], ["one"]);
});

test("sums are read as one learns them at school", () => {
  for (const [work, is] of [["1 + 2 * 3", 7], ["(1 + 2) * 3", 9], ["2 ^ 3 ^ 2", 512], ["10 - 2 - 3", 5], ["-2 ^ 2", -4], ["100 / 10 / 5", 2], ["2 * -3", -6], [".5 * 4", 2]]) assert.equal(valueOf(work), is, work);
  for (const work of ["", "1 +", "1 2", "(1", "1)", "a", "1,000", "1..2", "1 / 0", "2 ** 3"]) assert.equal(valueOf(work), null, work);
});
test("an arrow that only says something new keeps its place among the arrows, and so its way", () => {
  const lesson = structuredClone(SAMPLE);
  const pair = { from: "rider", to: "rent" };
  lesson.chapters[5][1].step.grows = { ...lesson.chapters[5][1].step.grows, part: [pair], join: [...lesson.chapters[5][1].step.grows.join, { ...pair, says: "bring it back" }] };
  assert.deepEqual(sketchAt(lesson, "mail").joints.map(({ from, to, says }) => `${from} ${to} ${says}`),
    ["rider rent bring it back", "rent bikes bike 7, rider Ana", "rent line ride began", "line mailer next mail"]);
});

test("each chapter gives its answer to the document, and its last drawing to the board", () => {
  const lines = (stage) => answerOf(SAMPLE, stage).lines;
  assert.deepEqual(lines(1), ["A rider takes a bike and brings it back.", "A bike has one rider", "The rider gets a mail within a minute"], "what is only said to the reader stays out");
  assert.deepEqual(lines(2), ["Rides each second: 86,400 ÷ (24 × 60 × 60) = 1 rides", "With a busy hour: 10 ÷ 3 = 3.33 rides"]);
  assert.deepEqual(lines(3), ["A bike, a rider, and a ride, which joins the two."]);
  assert.deepEqual(lines(4), ["POST /rides: takes a bike"]);
  assert.deepEqual(lines(5), ["Step 1: Ana asks for bike 7.", "Step 2: The shop asks for 5 euros.", "Step 3: The money is there.", "Step 4: \"The bike is yours.\"", "The rider waits from step 1 to step 4."]);
  assert.deepEqual(lines(6), ["One service, one store: A service and its store.", "The mail comes later: A queue and a worker."]);
  assert.deepEqual(lines(8), ["One write: The write itself asks."]);
  for (const stage of [1, 2, 3, 4, 7, 9]) assert.equal(answerOf(SAMPLE, stage).sketch, null, `${stage}`);
  assert.equal(answerOf(SAMPLE, 5).sketch, flow(SAMPLE).sketch);
  assert.deepEqual(answerOf(SAMPLE, 6).sketch, sketchAt(SAMPLE, "mail"));
  assert.deepEqual(answerOf(SAMPLE, 8).sketch, sketchAt(SAMPLE, "one-write"));
  assert.deepEqual(answerOf(SAMPLE, 9), { sketch: null, lines: [] }, "what there is only to look at again is no answer");
});
test("only the lines go into the document that are not there", () => {
  const lines = ["One.", "Two."];
  assert.deepEqual(notIn("", lines), lines);
  assert.deepEqual(notIn("Mine\n- One.\n", lines), ["Two."]);
  assert.deepEqual(notIn("- One.\r\n  Two.  ", lines), []);
  assert.deepEqual(notIn("One. Two.", lines), lines, "words inside others are others");
});
test("the lesson's answer is there by its drawing, or without one by any of its lines", () => {
  const [drawn, written] = [answerOf(SAMPLE, 6), answerOf(SAMPLE, 1)];
  assert.deepEqual([isThere(drawn, "", true), isThere(drawn, "", false)], [true, false]);
  assert.equal(isThere(drawn, drawn.lines.join("\n"), false), false, "the drawing was erased: a press brings it back");
  assert.deepEqual([isThere(written, "Mine", false), isThere(written, `Mine\n- ${written.lines[1]}`, false)], [false, true]);
  assert.equal(isThere(answerOf(SAMPLE, 9), "", false), false);
});
