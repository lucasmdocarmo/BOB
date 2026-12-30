// The way of an arrow that no hand draws: how it is measured against what stands on the board, and how large its words get.
import assert from "node:assert/strict";
import { test } from "node:test";
import { liesOn, runsThrough, wayBetween, wordsOn } from "../../src/pieces/ways.ts";
import { measured } from "./help/elements.mjs";

const box = (x, y, width, height) => ({ x, y, width, height });

test("a way runs through a box when a part of it lies inside, and not when it only passes", () => {
  const level = [[0, 50], [300, 50]];
  assert.equal(runsThrough(level, box(100, 0, 40, 100)), true);
  assert.equal(runsThrough(level, box(100, 50, 40, 100)), false, "along the edge");
  assert.equal(runsThrough(level, box(320, 0, 40, 100)), false, "beyond its end");
  assert.equal(runsThrough([[0, 0], [0, 200], [300, 200]], box(100, 150, 40, 100)), true, "its second stretch");
  assert.equal(runsThrough([[0, 0], [0, 200], [300, 200]], box(100, 0, 40, 100)), false, "in the angle between them");
  // The box around a slanting line holds a lot that the line does not touch.
  assert.equal(runsThrough([[0, 0], [300, 300]], box(200, 20, 40, 40)), false);
  assert.equal(runsThrough([[0, 0], [300, 300]], box(130, 130, 40, 40)), true);
});

test("nearer than this to a box counts as through it", () => {
  assert.equal(runsThrough([[0, 50], [300, 50]], box(100, 53, 40, 100), 5), true);
  assert.equal(runsThrough([[0, 50], [300, 50]], box(100, 55, 40, 100), 5), false);
});

test("a way lies on another where the two are one line for the eye, and not where they cross", () => {
  const way = [[0, 0], [200, 0], [200, 100]];
  assert.equal(liesOn(way, [[150, 1], [400, 1]]), true);
  assert.equal(liesOn(way, [[400, 1], [150, 1]]), true, "also when that one leads the other way");
  assert.equal(liesOn(way, [[150, 10], [400, 10]]), false, "a lane beside it");
  assert.equal(liesOn(way, [[100, -50], [100, 50]]), false, "across it");
  assert.equal(liesOn(way, [[200, 0], [400, 0]]), false, "from its corner on");
  assert.equal(liesOn([[0, 0], [100, 50]], [[20, 10], [200, 100]]), true, "aslant");
  assert.equal(liesOn([[0, 0], [100, 50]], [[20, 10], [120, 10]]), false);
});

test("between facing sides a way is straight or has a step half way, and by the same sides it goes round both", () => {
  const [from, to] = [box(0, 0, 50, 80), box(400, 100, 50, 60)];
  assert.deepEqual(wayBetween([55, 24], [395, 25], "right", "left", from, to), [[55, 24], [395, 25]]);
  assert.deepEqual(wayBetween([55, 24], [395, 124], "right", "left", from, to), [[55, 24], [225, 24], [225, 124], [395, 124]]);
  assert.deepEqual(wayBetween([25, 85], [425, 95], "bottom", "top", from, to), [[25, 85], [25, 90], [425, 90], [425, 95]]);
  // Half way between the boxes: an end lies further in on a turned shape.
  assert.deepEqual(wayBetween([39, 24], [395, 124], "right", "left", from, to), [[39, 24], [225, 24], [225, 124], [395, 124]]);
  assert.deepEqual(wayBetween([395, 124], [39, 24], "left", "right", to, from), [[395, 124], [225, 124], [225, 24], [39, 24]]);
  // 40 beyond the one that reaches further.
  assert.deepEqual(wayBetween([25, 85], [425, 165], "bottom", "bottom", from, to), [[25, 85], [25, 200], [425, 200], [425, 165]]);
  assert.deepEqual(wayBetween([25, -5], [425, 95], "top", "top", from, to), [[25, -5], [25, -40], [425, -40], [425, 95]]);
  assert.deepEqual(wayBetween([55, 24], [455, 124], "right", "right", from, to), [[55, 24], [490, 24], [490, 124], [455, 124]]);
  assert.deepEqual(wayBetween([-5, 24], [395, 124], "left", "left", from, to), [[-5, 24], [-40, 24], [-40, 124], [395, 124]]);
});

test("words on an arrow are broken into lines of 176, and on a wide arrow into longer ones", () => {
  assert.equal(wordsOn("", measured), null);
  assert.deepEqual(wordsOn("reads", measured), { width: 35, height: 16 });
  const long = "checks and increments the counter for each key and minute";
  // 25 letters go into 176: "checks and increments the", "counter for each key and", "minute".
  assert.deepEqual(wordsOn(long, measured), { width: 176, height: 48 });
  assert.deepEqual(wordsOn(long, measured, 200), { width: 176, height: 48 });
  assert.deepEqual(wordsOn(long, measured, 400), { width: 280, height: 32 });
  assert.deepEqual(wordsOn("Donaudampfschifffahrtsgesellschaft", measured), { width: 176, height: 32 }, "one word goes on in the next line");
});
