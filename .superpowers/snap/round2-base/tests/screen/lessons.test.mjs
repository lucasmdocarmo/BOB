// Every lesson that BOB has: its form, its sums, and drawings that can be read.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { drawingOf } from "../../src/lesson/drawing.ts";
import { STAGES } from "../../src/challenge/stages.ts";
import { answerOf } from "../../src/lesson/answer.ts";
import { isWritten } from "../../src/challenge/stages.ts";
import { LESSONS, stepBy } from "../../src/lesson/going.ts";
import { cardsIn, everySketch, hardsOf, sketchAt, stepsOf, wrongIn } from "../../src/lesson/lesson.ts";
import { GAP, run } from "../../src/lesson/twoAtOnce.ts";
import { runsThrough } from "../../src/pieces/ways.ts";
import { near, throughOthers, wordsOnThings } from "./help/lesson.mjs";

/** All letters of the drawn lettering, "Comic Shanns", are equally wide. */
const LETTER = 0.55;
const inLetters = (text, font) => {
  const lines = text.split("\n");
  return { width: LETTER * font * Math.max(...lines.map((line) => line.length)), height: 1.25 * font * lines.length };
};
const questions = [...readFileSync("crates/bob-core/src/challenge.rs", "utf8").matchAll(/include_str!\("\.\.\/challenges\/([a-z-]+)\.json"\)/g)].map(([, id]) => id);
/** Of an arrow something has to be left to see beside its words. */
const hidden = ({ ways, words }) => [...ways].filter(([pair, way]) => {
  const says = words.get(pair);
  const parts = way.slice(1).map(([x, y], n) => ({ across: Math.abs(x - way[n][0]), down: Math.abs(y - way[n][1]) }));
  const covered = parts.some(({ down }) => down > 60) ? says?.height : says?.width;
  return says && parts.reduce((sum, { across, down }) => sum + across + down, 0) - covered < 44;
}).map(([pair]) => pair);

/** Arrows that lie on one line for a while: then nobody sees which of them goes where. */
const sidesOf = (way) => way.slice(1).map(([x, y], n) => ({ x: [x, way[n][0]].sort((a, b) => a - b), y: [y, way[n][1]].sort((a, b) => a - b) }));
const along = (one, other) => Math.min(one[1], other[1]) - Math.max(one[0], other[0]);
const onOneLine = (ways) => [...ways].flatMap(([pair, way], n) => [...ways].slice(n + 1).filter(([, other]) => sidesOf(way).some((one) => sidesOf(other).some((two) => {
  const [across, down] = [along(one.x, two.x), along(one.y, two.y)];
  return Math.max(across, down) > 20 && Math.min(across, down) > -8;
}))).map(([other]) => `${pair} / ${other}`));

/** Arrows that go through the words of another. */
const throughWords = ({ ways, words }) => [...ways].flatMap(([pair, way]) => [...words].filter(([other, says]) => other !== pair && runsThrough(way, says, 2)).map(([other]) => `${pair} / ${other}`));

test("ticket sales is there", () => assert.ok("ticket-sales" in LESSONS));
test("ticket sales is what its generator makes: nobody changed the file by hand", async () => {
  const { asFile } = await import("../../lessons/make/ticket-sales.mjs");
  assert.equal(readFileSync("lessons/ticket-sales.json", "utf8"), asFile());
});

for (const [id, load] of Object.entries(LESSONS)) {
  const lesson = await load();
  test(`${id}: nothing is wrong in it, and it belongs to a question`, () => {
    assert.deepEqual(wrongIn(lesson), []);
    assert.equal(lesson.id, id);
    assert.ok(questions.includes(id), questions.join());
  });
  test(`${id}: every chapter has an answer to put on the board`, () => {
    for (let stage = 1; stage <= STAGES.length; stage++) {
      const { sketch, lines } = answerOf(lesson, stage);
      assert.equal(sketch === null, isWritten(stage), `${stage}`);
      assert.ok(lines.length >= 3 && lines.length <= 16, `${stage}: ${lines.length}`);
      assert.equal(new Set(lines).size, lines.length, `${stage}: a line twice`);
      // The library takes 10,000 characters for a stage, and most of them are the learner's.
      assert.ok(lines.join("\n- ").length <= 3_000, `${stage}: ${lines.join("\n- ").length}`);
    }
  });
  for (const { what, sketch } of everySketch(lesson)) {
    test(`${id}, ${what}: can be read`, () => {
      const drawn = drawingOf(sketch, inLetters);
      const { box, places, ways, words } = drawn;
      assert.ok(box.width <= 900 && box.height <= 620, `${box.width} by ${box.height}`);
      assert.ok(sketch.pieces.length <= 12);
      assert.equal(ways.size, sketch.joints.length);
      assert.deepEqual({ near: near(places, 16), through: throughOthers(ways, places), on: wordsOnThings(words, places), hidden: hidden(drawn), onOneLine: onOneLine(ways), throughWords: throughWords(drawn) }, { near: [], through: [], on: [], hidden: [], onOneLine: [], throughWords: [] });
    });
  }
  test(`${id}: no piece moves from step to step`, () => {
    const steps = stepsOf(lesson);
    const all = steps.map((step) => drawingOf(sketchAt(lesson, step.id), inLetters).places);
    for (const [n, places] of all.slice(1).entries()) {
      // One that gets a longer list with this step grows downwards, and stays where it is.
      const longer = new Set((steps[n + 1].grows.change ?? []).filter(({ details }) => details).map(({ key }) => key));
      for (const [key, place] of all[n]) {
        const now = places.get(key);
        assert.ok(now.height === place.height || (longer.has(key) && now.height > place.height), key);
        assert.deepEqual({ ...now, height: 0 }, { ...place, height: 0 }, key);
      }
    }
  });
}

test("ticket sales grows in ten steps", async () => {
  const lesson = await LESSONS["ticket-sales"]();
  assert.deepEqual(stepsOf(lesson).map(({ title }) => title), ["See an event", "Find one", "Take a seat", "Pay", "News of a sale", "It goes on", "One owner", "A hold that ends", "The opening", "A true map"]);
  assert.deepEqual(hardsOf(lesson).map(({ step }) => stepsOf(lesson).indexOf(step)), [6, 7, 8, 9]);
  assert.deepEqual(lesson.cards.map(({ choice }) => choice).sort((a, b) => a - b), [1, 2, 3, 5, 7, 14, 18, 19, 20, 21, 24]);
});
test("each need of ticket sales has its tick where it is met", async () => {
  const lesson = await LESSONS["ticket-sales"]();
  assert.deepEqual(Object.fromEntries(lesson.needs.map(({ id }) => [id, stepBy(lesson, id).id])),
    { find: "find", "one-owner": "one-owner", "time-to-pay": "hold", paid: "hold", opening: "opening", map: "map" });
});
test("ticket sales uses nothing of a deep dive before the deep dives", async () => {
  const lesson = await LESSONS["ticket-sales"]();
  const before = lesson.chapters.slice(0, STAGES.indexOf("Deep dives"));
  const cards = cardsIn(lesson, before.flat());
  assert.ok(cards.length > 0);
  const found = JSON.stringify([before, cards]).match(/waiting room|live line|\bpass\b|\bcache|condition|end time|\bcopy of the (seat )?map/gi);
  assert.equal(found, null);
});
test("ticket sales keeps its promise about money, in the drawing too", async () => {
  const lesson = await LESSONS["ticket-sales"]();
  const { path } = hardsOf(lesson).find(({ id }) => id === "hold").step;
  // The news can come twice at the same moment: what is written once decides, so it is written first.
  const [number, sold] = [/number of the payment/, /"Sold/].map((says) => path.findIndex((stop) => says.test(stop.says)));
  assert.ok(number >= 0 && number < sold, `${number}, ${sold}`);
  // A second payment for the same order must not sell the seat a second time.
  assert.match(path[sold].says, /not sold yet/);
  // It can also never come: then somebody asks. And it goes in by the same door as all other calls.
  for (const { id } of stepsOf(lesson).slice(stepsOf(lesson).findIndex((each) => each.id === "hold"))) {
    const { joints } = sketchAt(lesson, id);
    const has = (from, to) => joints.some((joint) => joint.from === from && joint.to === to);
    assert.deepEqual([has("job", "pay"), has("pay", "balancer"), has("pay", "booking")], [true, true, false], id);
  }
});
test("ticket sales names lost payment news and a limit of seats in chapter 7, also for the learner's own page", async () => {
  const { lines } = answerOf(await LESSONS["ticket-sales"](), 7);
  assert.equal(lines.filter((line) => /asks the company about each order that still waits/.test(line)).length, 1, lines.join("\n"));
  assert.equal(lines.filter((line) => /at most six seats/.test(line)).length, 1, lines.join("\n"));
});
test("ticket sales shows a mark and a table only once a step speaks of them", async () => {
  const lesson = await LESSONS["ticket-sales"]();
  const db = (step) => sketchAt(lesson, step).pieces.find(({ key }) => key === "db");
  assert.deepEqual(["see", "find", "take", "pay"].map((step) => db(step).later), [undefined, undefined, "one-owner", "one-owner"]);
  assert.deepEqual(["see", "find", "take", "pay"].map((step) => db(step).details.includes("orders")), [false, false, false, true]);
});
test("ticket sales says what its model shows", async () => {
  const [hard] = hardsOf(await LESSONS["ticket-sales"]());
  assert.equal(hard.model, "two-at-once");
  assert.ok(hard.sum.lines.some(({ work }) => work.includes(String(GAP / 1000))));
  assert.deepEqual([run(60, "two-steps"), run(20, "two-steps"), run(20, "one-step")].map(({ owners }) => owners.length), [1, 2, 1]);
});
