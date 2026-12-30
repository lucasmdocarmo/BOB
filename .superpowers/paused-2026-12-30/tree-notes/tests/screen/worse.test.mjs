import { test } from "node:test";
import assert from "node:assert/strict";
import { canBeLost, isSafe, worse } from "../../src/saving/worse.ts";

// From the best to the worst.
const STATES = [
  { name: "saved", missing: 0 },
  { name: "saved", missing: 2 },
  { name: "unsaved" },
  { name: "saving" },
  { name: "conflict", aside: false, missing: 0 },
  { name: "failed", why: "The disk is full." },
];

test("of the drawing and the document the worse state shows, whichever of them has it", () => {
  for (const [i, one] of STATES.entries()) {
    for (const [j, other] of STATES.entries()) assert.equal(worse(one, other), STATES[Math.max(i, j)], `${one.name} and ${other.name}`);
  }
});

test("of two failures the first one's reason shows", () => {
  const drawing = { name: "failed", why: "The disk is full." };
  assert.equal(worse(drawing, { name: "failed", why: "This answer is too long to be saved." }), drawing);
});

test("only what is saved without a picture missing is safe", () => {
  assert.deepEqual(STATES.map(isSafe), [true, false, false, false, false, false]);
});

test("leaving loses what is not safe, but not a drawing that is set aside with all its pictures", () => {
  assert.deepEqual(STATES.filter(({ name }) => name !== "conflict").map(canBeLost), [false, true, true, true, true]);
  const conflict = (aside, missing = 0, why) => canBeLost({ name: "conflict", aside, missing, why });
  assert.deepEqual([conflict(false), conflict(false, 0, "The folder is gone."), conflict(true), conflict(true, 1)], [true, true, false, true]);
  assert.equal(conflict(true, 0, "The disk is full."), false, "an answer to the question failed, and the drawing was set aside before");
});
