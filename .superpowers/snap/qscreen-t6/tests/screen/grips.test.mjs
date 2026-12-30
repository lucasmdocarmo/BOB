// A group's rectangle while one of its grips is dragged.
import assert from "node:assert/strict";
import { test } from "node:test";
import { resized } from "../../src/pieces/grips.ts";

test("a grip moves its own sides and stops at the smallest group", () => {
  const box = { x: 0, y: 0, width: 320, height: 200 };
  assert.deepEqual(resized(box, "se", 50, -20), { x: 0, y: 0, width: 370, height: 180 });
  assert.deepEqual(resized(box, "nw", 20, 10), { x: 20, y: 10, width: 300, height: 190 });
  assert.deepEqual(resized(box, "nw", 500, 500), { x: 200, y: 120, width: 120, height: 80 });
  assert.deepEqual(resized(box, "e", -1000, 99), { x: 0, y: 0, width: 120, height: 200 });
  assert.deepEqual(resized(box, "n", 99, -40), { x: 0, y: -40, width: 320, height: 240 });
});

// The test above is the plan's. This one pins what it leaves open.
test("the opposite side stays where it was, from every grip", () => {
  const box = { x: 10, y: 20, width: 320, height: 200 };
  for (const grip of ["n", "s", "e", "w", "ne", "nw", "se", "sw"]) {
    for (const by of [-900, -30, 30, 900]) {
      const now = resized(box, grip, by, by);
      if (!grip.includes("w")) assert.equal(now.x, 10, grip);
      if (!grip.includes("e")) assert.equal(now.x + now.width, 330, grip);
      if (!grip.includes("n")) assert.equal(now.y, 20, grip);
      if (!grip.includes("s")) assert.equal(now.y + now.height, 220, grip);
      assert.ok(now.width >= 120 && now.height >= 80, grip);
    }
  }
});
