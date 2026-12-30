// The drawings of a lesson: each can be read, and none jumps from step to step.
import assert from "node:assert/strict";
import { test } from "node:test";
import { asSteps, drawingOf } from "../../src/lesson/drawing.ts";
import { everySketch, sketchAt, stepsOf } from "../../src/lesson/lesson.ts";
import { bobOf, roleOf } from "../../src/pieces/bob.ts";
import { SAMPLE, near, throughOthers, wordsOnThings } from "./help/lesson.mjs";
import { measured } from "./help/elements.mjs";

test("every drawing of a lesson is there", () => assert.deepEqual(everySketch(SAMPLE).map(({ what }) => what),
  ["flow One ride", "step first", "step mail", "way look", "way once", "press Stop the service", "step one-write", "option Ask again and again"]));

for (const { what, sketch } of everySketch(SAMPLE)) {
  test(`${what} can be drawn`, () => {
    const { box, places, ways, words } = drawingOf(sketch, measured);
    assert.ok(box.width <= 900 && box.height <= 620, `${box.width} by ${box.height}`);
    assert.equal(places.size, sketch.pieces.length);
    assert.equal(ways.size, sketch.joints.length);
    assert.deepEqual(near(places, 16), []);
    assert.deepEqual(throughOthers(ways, places), []);
    assert.deepEqual(wordsOnThings(words, places), []);
  });
}

test("a piece does not move from step to step", () => {
  const all = stepsOf(SAMPLE).map(({ id }) => drawingOf(sketchAt(SAMPLE, id), measured).places);
  for (const [n, places] of all.slice(1).entries()) for (const [key, place] of all[n]) assert.deepEqual(places.get(key), place, key);
});

test("it is drawn, dark on white, with its lists", () => {
  const { elements } = drawingOf(sketchAt(SAMPLE, "mail"), measured);
  assert.equal(elements.filter((e) => roleOf(e) === "outline").length, 5);
  assert.equal(elements.filter((e) => roleOf(e) === "icon").length, 0);
  assert.equal(elements.find((e) => roleOf(e) === "kept" && bobOf(e).owner === "rent").text, "take a bike\nbring it back");
  const arrows = elements.filter((e) => e.type === "arrow");
  assert.deepEqual(arrows.map(({ strokeStyle }) => strokeStyle), ["solid", "solid", "dashed", "solid"]);
  assert.equal(new Set(elements.map(({ id }) => id)).size, elements.length);
});

test("for the learner's board it is the steps of a proposal, with the lists", () => {
  const steps = asSteps(sketchAt(SAMPLE, "first"));
  assert.deepEqual(steps.map(({ do: what }) => what), ["add", "add", "add", "connect", "connect"]);
  assert.deepEqual(steps[1].details, ["take a bike", "bring it back"]);
  assert.deepEqual(steps.map(({ by }) => by), [0, 1, 2, 3, 4]);
});
