// No press goes through a button that has just become another one.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createSlip } from "../../src/challenge/slip.ts";

/** Stage 6 of nine, all of them empty, and a clock that stands. */
function at() {
  const now = { ms: 0, drawing: "d" };
  const slip = createSlip(() => now.drawing, () => now.ms);
  const shown = (presses, stage = 6, text = "") => ({ stage, texts: Array.from({ length: 9 }, (_, n) => (n === stage - 1 ? text : "")), presses });
  return { now, slip, shown };
}
const [OPEN, JUDGED] = [["solve", "submit"], ["teach", "next"]];

test("when the answer was judged a press on what comes in place of Submit waits", () => {
  const { now, slip, shown } = at();
  slip.changed(shown(OPEN), shown(JUDGED));
  now.ms = 1499;
  assert.equal(slip.isMeant("next", shown(JUDGED)), false);
  for (const press of ["solve", "teach", "result"]) assert.equal(slip.isMeant(press, shown(JUDGED)), true, press);
  assert.equal(slip.isMeant("submit", shown(OPEN, 3)), true, "another stage, opened from the bar");
  now.ms = 1500;
  assert.equal(slip.isMeant("next", shown(JUDGED)), true);
});

test("a second press on Next Stage submits nothing, and turns the page where there is one", () => {
  const { now, slip, shown } = at();
  assert.equal(slip.isMeant("next", shown(JUDGED)), true);
  now.ms = 200;
  assert.equal(slip.isMeant("next", shown(JUDGED, 7)), true);
  now.ms = 1600;
  assert.equal(slip.isMeant("submit", shown(OPEN, 8)), false, "it counts from the last one");
  now.ms = 1700;
  assert.equal(slip.isMeant("submit", shown(OPEN, 8)), true);
});

test("who types or draws goes on working, and can submit at once", () => {
  for (const work of ["words", "drawing"]) {
    const { now, slip, shown } = at();
    slip.isMeant("next", shown(JUDGED));
    now.ms = 100;
    assert.equal(slip.isMeant("submit", shown(OPEN, 7)), false);
    if (work === "drawing") now.drawing = "another";
    assert.equal(slip.isMeant("submit", shown(OPEN, 7, work === "words" ? "A cache" : "")), true, work);
  }
});

test("when a drawing turns Next Stage into Submit Answer there is a short wait, and none by typing", () => {
  const { now, slip, shown } = at();
  slip.changed(shown(JUDGED), shown(["teach", "submit"]));
  now.ms = 499;
  assert.equal(slip.isMeant("submit", shown(["teach", "submit"])), false);
  now.ms = 500;
  assert.equal(slip.isMeant("submit", shown(["teach", "submit"])), true);
  now.ms = 1000;
  slip.changed(shown(JUDGED), shown(["teach", "submit"], 6, "More"));
  assert.equal(slip.isMeant("submit", shown(["teach", "submit"], 6, "More")), true);
});

test("buttons that come for the first time have not changed", () => {
  const { slip, shown } = at();
  slip.changed(shown([]), shown(OPEN));
  assert.equal(slip.isMeant("submit", shown(OPEN)), true);
});

test("a stage that was left and opened again has no wait left over", () => {
  const { slip, shown } = at();
  slip.changed(shown(OPEN), shown(JUDGED));
  slip.changed(shown(JUDGED), shown(OPEN, 9));
  slip.changed(shown(OPEN, 9), shown(JUDGED));
  assert.equal(slip.isMeant("next", shown(JUDGED)), true);
});
