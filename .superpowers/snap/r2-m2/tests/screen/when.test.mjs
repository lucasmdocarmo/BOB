import { test } from "node:test";
import assert from "node:assert/strict";
import { dayText, whenText } from "../../src/home/when.ts";

// The times are local, so the test makes them from local dates.
const at = (...parts) => Math.floor(new Date(...parts).getTime() / 1000);
const now = new Date(2026, 11, 22, 18, 30);
test("a time says no more than is needed", () => {
  assert.equal(whenText(at(2026, 11, 22, 9, 5), now), "Today, 09:05");
  assert.equal(whenText(at(2026, 11, 21, 23, 59), now), "Yesterday, 23:59");
  assert.equal(whenText(at(2026, 0, 3, 8, 0), now), "3 January");
  assert.equal(whenText(at(2025, 11, 31, 8, 0), now), "31 December 2025");
  assert.equal(whenText(at(2026, 11, 22, 18, 31), now), "Today, 18:31"); // a clock that was set back
});

test("a day is said without a time, and with its year only when that is not this year", () => {
  assert.equal(dayText(at(2026, 11, 30, 23, 59), now), "30 December");
  assert.equal(dayText(at(2027, 0, 21, 0, 0), now), "21 January 2027");
});
