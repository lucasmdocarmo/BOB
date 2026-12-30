// What erasing takes with it, when BOB asks first, and which arrows are let go.
import assert from "node:assert/strict";
import { test } from "node:test";
import { pressed } from "../../src/pieces/nesting.ts";
import { loosened, removal } from "../../src/pieces/remove.ts";
import { arrow, board, by, group, piece, shape } from "./help/elements.mjs";

test("a press on a group that holds something asks", () => {
  const all = board(group("g", 0, 0, 400, 300, { customData: { bob: { v: 1, role: "group", owner: "g", group: "plain", label: "Services", note: "" } } }), piece("p", 50, 80), shape("s", 300, 200, 50, 50));
  const taken = removal(pressed(all[0], all), all);
  assert.deepEqual(taken.ask, { owner: "g", label: "Services", holds: 2 });
  assert.deepEqual([...taken.groupOnly].sort(), ["g-group", "g-tag", "g-title"]);
  assert.deepEqual([...taken.all].sort(), ["g-group", "g-tag", "g-title", "p-body", "p-caption", "p-icon", "s"]);
});
test("an empty group, and a selection made another way, do not ask", () => {
  const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80), piece("out", 900, 80), group("empty", 0, 500, 300, 200));
  assert.equal(removal(pressed(by(all, "empty-group"), all), all).ask, null);
  assert.equal(removal(new Set(all.map((e) => e.id)), all).ask, null);                   // select all
  assert.equal(removal(new Set(["p-body"]), all).ask, null);
  assert.deepEqual([...removal(new Set(["p-body"]), all).all].sort(), ["p-body", "p-caption", "p-icon"]);
});
test("a group inside the pressed one goes or stays with it, and the question names the outer one", () => {
  const all = board(group("out", 0, 0, 800, 600), group("in", 100, 100, 300, 250), piece("p", 150, 170));
  const taken = removal(pressed(all[0], all), all);
  assert.deepEqual([taken.ask.owner, taken.ask.holds], ["out", 2]);
  assert.deepEqual([...taken.groupOnly].sort(), ["out-group", "out-tag", "out-title"]);
});
test("a label goes with its arrow, and other arrows are not touched", () => {
  const all = board(piece("p", 50, 80), piece("q", 250, 80), arrow("a", "p-body", "q-body"), shape("label", 150, 120, 30, 16, { type: "text", containerId: "a" }), arrow("b", "p-body", "q-body"));
  assert.deepEqual([...removal(new Set(["a"]), all).all].sort(), ["a", "label"]);
  assert.deepEqual([...removal(new Set(["p-body"]), all).all].sort(), ["p-body", "p-caption", "p-icon"]);
});
test("erasing a piece lets go of its arrows at that end only", () => {
  const all = board(piece("p", 50, 80), piece("q", 250, 80), arrow("a", "p-body", "q-body"), arrow("b", "q-body", "p-body"), arrow("c", "p-body", null));
  const gone = new Set(["q-body", "q-icon", "q-caption", "b"]);
  assert.deepEqual(loosened(gone, all), [{ id: "a", set: { endBinding: null } }]);              // b is erased itself, c is not attached to q
});

// The tests above are the plan's. The ones below pin what they leave open.
test("a group whose contents are not selected goes alone, without a question", () => {
  // Both answers would erase the same three elements.
  const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80));
  const taken = removal(new Set(["g-group", "g-tag", "g-title"]), all);
  assert.equal(taken.ask, null);
  assert.deepEqual([...taken.all].sort(), ["g-group", "g-tag", "g-title"]);
});
test("a group with something selected outside it does not ask", () => {
  const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80), shape("s", 900, 0, 50, 50));
  assert.equal(removal(new Set([...pressed(all[0], all), "s"]), all).ask, null);
});
test("two groups of one size that lie on each other do not ask", () => {
  const all = board(group("g", 0, 0, 400, 300), group("h", 0, 0, 400, 300), piece("p", 50, 80));
  assert.equal(removal(new Set(all.map((e) => e.id)), all).ask, null);
});
test("an arrow between two erased pieces is let go at both ends, and an erased arrow is left as it is", () => {
  const all = board(piece("p", 50, 80), piece("q", 250, 80), arrow("a", "p-body", "q-body"), arrow("old", "p-body", "q-body", { isDeleted: true }));
  const gone = new Set(all.filter((e) => e.type !== "arrow").map((e) => e.id));
  assert.deepEqual(loosened(gone, all), [{ id: "a", set: { startBinding: null, endBinding: null } }]);
});
