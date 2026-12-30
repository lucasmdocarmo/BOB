import { test } from "node:test";
import assert from "node:assert/strict";
import { LANES, lane } from "../../src/pieces/lanes.ts";
import { arrow, piece } from "./help/elements.mjs";

// At the right side a lane is a share of the icon's 48, and Excalidraw keeps it as a share of the 72 that the body is high.
const pieces = [...piece("p", 0, 0), ...piece("q", 300, 0), ...piece("r", 600, 0)];
const taken = (id, ...arrows) => lane(id, "p-body", "q-body", [...pieces, ...arrows]);
const right = (share) => ({ elementId: "p-body", fixedPoint: [1.05, (share * 48) / 72] });

test("a second arrow between the same two pieces takes the next lane", () => {
  const first = arrow("a1", "p-body", "q-body", { startBinding: right(0.5) });
  const back = arrow("a2", "q-body", "p-body", { endBinding: right(0.3) });
  const other = arrow("a3", "p-body", "r-body", { startBinding: right(0.7) });
  assert.equal(taken("new"), 0.5);
  assert.equal(taken("new", first), 0.3);
  assert.equal(taken("new", first, back, other), 0.7);
  assert.equal(taken("a1", first), 0.5);              // an arrow does not give way to itself
  assert.equal(taken("new", { ...first, isDeleted: true }), 0.5);
});

test("an arrow on the top or the bottom takes a lane along that side", () => {
  const below = (id, share) => arrow(id, "p-body", "q-body", { startBinding: { elementId: "p-body", fixedPoint: [share, 1.05] } });
  assert.equal(taken("new", below("a1", 0.3)), 0.5);
  assert.equal(taken("new", below("a1", 0.5), below("a2", 0.32)), 0.7, "near a lane is on it");
});

test("a sixth arrow lies on the first, and a straight one takes no lane", () => {
  const all = LANES.map((share, n) => arrow(`a${n}`, "p-body", "q-body", { startBinding: right(share) }));
  assert.equal(taken("new", ...all), 0.5);
  const straight = arrow("s", "p-body", "q-body", { elbowed: false, startBinding: { elementId: "p-body", focus: 0, gap: 5 } });
  assert.equal(taken("new", straight), 0.5);
});

test("a lane is free at both pieces when there is one, and at the first of them when there is none", () => {
  // Shares of the icon's side, in a body that is 72 high.
  const between = (n, p, q) => ({
    ...arrow(`a${n}`, "p-body", "q-body"),
    startBinding: { elementId: "p-body", fixedPoint: [1.1, (p * 48) / 72] },
    endBinding: { elementId: "q-body", fixedPoint: [-0.1, (q * 48) / 72] },
  });
  assert.equal(lane("new", "p-body", "q-body", [...pieces, between(1, 0.9, 0.5)]), 0.3);
  assert.equal(lane("new", "q-body", "p-body", [...pieces, between(1, 0.9, 0.5)]), 0.3);
  const three = [...pieces, between(1, 0.5, 0.15), between(2, 0.3, 0.85), between(3, 0.7, 0.7)];
  assert.equal(lane("new", "p-body", "q-body", three), 0.15);
  assert.equal(lane("new", "q-body", "p-body", three), 0.5);
});
