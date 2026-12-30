// Where the learner is in a lesson, what they guessed, and what may show.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { drawnBy, goingIn, placeIn, shows, stepBy } from "../../src/lesson/going.ts";
import { SAMPLE } from "./help/lesson.mjs";

const kept = new Map();
let refuses = false;
globalThis.localStorage = {
  getItem: (key) => { if (refuses) throw new Error("no"); return kept.get(key) ?? null; },
  setItem: (key, value) => { if (refuses) throw new Error("no"); kept.set(key, value); },
};
beforeEach(() => { kept.clear(); refuses = false; });
const START = { at: [0, 0], guesses: {}, seen: [] };

test("the place and the guesses are there again", () => {
  const going = goingIn("bikes");
  let told = 0;
  const stop = going.watch(() => told++);
  going.go(4, 0);
  going.guess("one-bike", "  lock it ");
  going.show("one-bike");
  assert.equal(told, 3);
  stop();
  going.show("one-bike");
  assert.equal(told, 3);
  assert.deepEqual(goingIn("bikes").get(), { at: [4, 0], guesses: { "one-bike": "lock it" }, seen: ["one-bike"] });
  assert.deepEqual(goingIn("other").get(), START);
});
test("a place in a lesson of the old form begins again, and the guesses stay", () => {
  // As BOB kept it while a lesson had seven chapters.
  kept.set("bob.lesson", '{"bikes":{"at":[4,0],"guesses":{"one-bike":"lock it"},"seen":["one-bike"]},"other":{"at":[1,0],"guesses":{},"seen":[]}}');
  const going = goingIn("bikes");
  assert.deepEqual(going.get(), { at: [0, 0], guesses: { "one-bike": "lock it" }, seen: ["one-bike"] });
  going.go(7, 0);
  assert.deepEqual(goingIn("bikes").get(), { at: [7, 0], guesses: { "one-bike": "lock it" }, seen: ["one-bike"] });
  assert.deepEqual(goingIn("other").get(), START);
});
test("a place that the lesson does not have is its beginning", () => {
  assert.deepEqual(placeIn(SAMPLE, [5, 1]), [5, 1]);
  for (const at of [[5, 2], [9, 0], [-1, 0], [0.5, 0]]) assert.deepEqual(placeIn(SAMPLE, at), [0, 0]);
});
test("damaged storage counts as nothing, and one that refuses does no harm", () => {
  for (const text of ["{", "7", "null", '{"bikes":7}', '{"bikes":{"at":"x","guesses":[1],"seen":{}}}', '{"bikes":{"at":[1],"guesses":{"a":1},"seen":[3]}}']) {
    kept.set("bob.lesson", text);
    assert.deepEqual(goingIn("bikes").get(), START, text);
  }
  refuses = true;
  const going = goingIn("bikes");
  going.go(2, 0);
  assert.deepEqual(going.get().at, [2, 0]);
});
test("again() forgets all of this lesson, and nothing of another", () => {
  goingIn("other").go(1, 0);
  const going = goingIn("bikes");
  going.go(4, 0);
  going.show("one-bike");
  going.again();
  assert.deepEqual(goingIn("bikes").get(), START);
  assert.deepEqual(goingIn("other").get().at, [1, 0]);
});
test("nothing of the answer shows before a guess, or before the learner goes on without one", () => {
  const hard = SAMPLE.chapters[7][0].hard;
  const none = { marks: false, ways: false, theory: false };
  const going = goingIn("bikes");
  assert.deepEqual(shows(hard, going.get()), none);
  going.guess("one-bike", "   ");
  assert.deepEqual(going.get().guesses, {});
  going.guess("one-bike", "lock it");
  assert.deepEqual(shows(hard, going.get()), none);
  going.show("one-bike");
  assert.deepEqual(shows(hard, going.get()), { marks: true, ways: true, theory: true });
});
test("a part without a drawing keeps the last one, and an unseen hard part shows the one before it", () => {
  const at = (chapter, part, seen = []) => drawnBy(SAMPLE, [chapter, part], seen)?.id;
  assert.equal(at(0, 0), undefined);
  assert.equal(at(4, 0), undefined);
  assert.equal(at(5, 1), "mail");
  assert.equal(at(6, 0), "mail");
  assert.equal(at(7, 0), "mail");
  assert.equal(at(7, 0, ["one-bike"]), "one-write");
  assert.equal(at(8, 0), "one-write");
  assert.equal(stepBy(SAMPLE, "one").id, "one-write");
});
test("what is typed and not yet given waits for the learner, in each lesson by itself", () => {
  const going = goingIn("bikes");
  going.type("one-bike", "half a th");
  assert.equal(goingIn("bikes").draft("one-bike"), "half a th");
  assert.equal(goingIn("other").draft("one-bike"), "");
  assert.deepEqual(going.get().guesses["one-bike"], undefined);
  going.again();
  assert.equal(going.draft("one-bike"), "");
});
