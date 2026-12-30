// The model of two buyers who want one seat.
import assert from "node:assert/strict";
import { test } from "node:test";
import { run } from "../../src/lesson/twoAtOnce.ts";

test("whoever looks inside the gap is told yes as well", () => {
  for (const later of [10, 20, 30]) assert.deepEqual(run(later, "two-steps").owners, ["Ana", "Ben"]);
  for (const later of [50, 60]) assert.deepEqual(run(later, "two-steps").owners, ["Ana"]);
  for (const later of [10, 20, 30, 50, 60]) assert.deepEqual(run(later, "one-step").owners, ["Ana"]);
});
test("the same setting always gives the same run, in the order of time", () => {
  const order = (later, way) => run(later, way).events.map(({ at, who, does }) => `${at} ${who} ${does}`);
  assert.deepEqual(run(20, "two-steps"), run(20, "two-steps"));
  assert.deepEqual(order(20, "two-steps"), ["0 Ana looks", "20 Ben looks", "40 Ana writes", "40 Ana told", "60 Ben writes", "60 Ben told"]);
  assert.deepEqual(order(50, "two-steps"), ["0 Ana looks", "40 Ana writes", "40 Ana told", "50 Ben looks", "50 Ben told"]);
  assert.deepEqual(order(20, "one-step"), ["0 Ana writes", "0 Ana told", "20 Ben writes", "20 Ben told"]);
});
