import { test } from "node:test";
import assert from "node:assert/strict";
import { GOOD_MS, frames } from "../src/meter.ts";

const many = (n, ms) => Array(n).fill(ms);

test("the slow frames show", () => {
  const seen = frames([...many(5, 50), ...many(95, 10)]);
  assert.equal(seen.median, 10);
  assert.equal(seen.worst, 50);
  assert.equal(seen.p95, 10, "95 of 100 took 10 ms or less");
  assert.equal(frames([...many(6, 50), ...many(94, 10)]).p95, 50);
  assert.deepEqual(frames([]), { median: 0, p95: 0, worst: 0 });
  assert.deepEqual(frames([16]), { median: 16, p95: 16, worst: 16 });
});

test("the times given are left in their order", () => {
  const times = [30, 10, 20];
  frames(times);
  assert.deepEqual(times, [30, 10, 20]);
});

test("a steady 30 frames a second is good enough, the next slower step of a screen is not", () => {
  // Safari may round to whole milliseconds, so 33.3 can read as 34.
  assert.ok(Math.ceil(1000 / 30) <= GOOD_MS);
  assert.ok(1000 / 24 > GOOD_MS, "five steps of a 120 Hz screen");
});
