// What is selected, for the bar and the layer, and which parts must be selected along with it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { pressed } from "../../src/pieces/nesting.ts";
import { ledTo, selectedOf, whole } from "../../src/pieces/select.ts";
import { arrow, board, group, piece, shape } from "./help/elements.mjs";

test("a lone part selects its whole piece", () => {
  const all = board(piece("p", 50, 80), group("g", 0, 0, 400, 300), shape("s", 300, 200, 50, 50));
  assert.deepEqual([...whole(new Set(["p-body"]), all)].sort(), ["p-body", "p-caption", "p-icon"]);
  assert.deepEqual([...whole(new Set(["g-tag", "s"]), all)].sort(), ["g-group", "g-tag", "g-title", "s"]);
  assert.equal(whole(new Set(["p-body", "p-caption", "p-icon", "s"]), all), null);
  assert.equal(whole(new Set(), all), null);
});
test("the bar knows what is selected", () => {
  const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80), piece("q", 250, 80), arrow("a", "p-body", "q-body", { strokeStyle: "dashed" }), arrow("b", "p-body", "q-body"), shape("s", 600, 0, 50, 50));
  const of = (...ids) => selectedOf(new Set(ids), all);
  assert.deepEqual(of(), { what: "nothing", bob: false });
  assert.deepEqual([of("p-icon", "p-caption", "p-body").what, of("p-body").owner], ["piece", "p"]);
  assert.deepEqual({ ...of(...pressed(all[0], all)), group: undefined, box: undefined }, { what: "group", bob: true, owner: "g", holds: 4, group: undefined, box: undefined });
  assert.deepEqual(of("p-icon", "p-caption", "p-body", "q-icon", "q-caption", "q-body"), { what: "many", bob: true, pieces: 2 });
  assert.deepEqual(of("p-icon", "p-caption", "p-body", "s"), { what: "many", bob: true, pieces: 1 });
  assert.deepEqual([of("a").later, of("b").later, of("a", "b").later], [true, false, "mixed"]);
  assert.deepEqual(of("s"), { what: "other", bob: false });
});

// The tests above are the plan's. The ones below pin what they leave open.
test("a copy put on the board is whole by itself", () => {
  // A copy keeps the owner until `tidy` gives it one of its own. Excalidraw gives it a group id of its own at once.
  const copy = piece("p", 300, 80).map((e) => ({ ...e, id: `copy-${e.id}`, groupIds: ["copied"] }));
  const all = board(piece("p", 50, 80), copy);
  assert.deepEqual([...whole(new Set(["copy-p-body"]), all)].sort(), ["copy-p-body", "copy-p-caption", "copy-p-icon"]);
});
test("one part of a shape from the palette can be selected by itself, and is not one of BOB's", () => {
  const mark = { groupIds: ["s-parts"], customData: { bob: { v: 1, role: "shape", owner: "s", shape: "list" } } };
  const all = board(shape("s-1", 0, 0, 160, 32, mark), shape("s-2", 0, 32, 160, 30, mark));
  assert.equal(whole(new Set(["s-1"]), all), null);
  assert.deepEqual(selectedOf(new Set(["s-1"]), all), { what: "other", bob: false });
});
test("whoever is led to a thing has selected what a press on it selects", () => {
  const mark = { groupIds: ["s-parts"], customData: { bob: { v: 1, role: "shape", owner: "s", shape: "list" } } };
  const all = board(
    group("g", 0, 0, 400, 300), piece("p", 50, 80), piece("q", 600, 80), arrow("a", "p-body", "q-body"),
    shape("s-1", 600, 300, 160, 32, mark), shape("s-2", 600, 332, 160, 30, mark), shape("box", 900, 0, 50, 50),
  );
  const led = (id) => [...(ledTo(id, all) ?? ["nothing"])].sort().join(" ");
  assert.equal(led("q-body"), "q-body q-caption q-icon");
  assert.equal(led("g-group"), "g-group g-tag g-title p-body p-caption p-icon", "a group with what it holds");
  assert.equal(led("s-1"), "s-1 s-2", "all of a shape of several parts");
  assert.equal(led("a"), "a");
  assert.equal(led("box"), "box");
  assert.equal(led("gone"), "nothing");
  assert.equal(ledTo("box", all.map((e) => ({ ...e, isDeleted: true }))), null);
});
test("the bar counts things, not their parts", () => {
  const mark = { groupIds: ["s-parts"], customData: { bob: { v: 1, role: "shape", owner: "s", shape: "list" } } };
  const all = board(group("g", 0, 0, 800, 600), piece("p", 50, 80), shape("s-1", 300, 100, 160, 32, mark), shape("s-2", 300, 132, 160, 30, mark), shape("words", 310, 105, 40, 16, { type: "text", containerId: "s-1" }));
  assert.equal(selectedOf(pressed(all[0], all), all).holds, 2, "the piece and the list");
  assert.equal(selectedOf(new Set(["g-group"]), all).holds, 2, "the same when only the group is selected");
});
test("an arrow with its label is an arrow, and one among shapes is not", () => {
  const all = board(piece("p", 50, 80), arrow("a", "p-body", null), shape("label", 150, 120, 30, 16, { type: "text", containerId: "a" }), shape("s", 600, 0, 50, 50));
  assert.deepEqual(selectedOf(new Set(["a", "label"]), all), { what: "arrows", bob: false, later: false });
  assert.deepEqual(selectedOf(new Set(["a", "s"]), all), { what: "other", bob: false });
});
test("the bar gets the piece and its box, and nothing for what was erased", () => {
  const all = board(piece("p", 50, 80));
  const { body, box } = selectedOf(new Set(["p-icon"]), all);
  assert.deepEqual([body.label, box], ["Cache", { id: "p-body", x: 74, y: 80, width: 48, height: 72 }]);
  assert.deepEqual(selectedOf(new Set(["p-icon"]), all.map((e) => ({ ...e, isDeleted: true }))), { what: "nothing", bob: false });
});
test("a part that lost its body stops nothing", () => {
  const all = board(piece("p", 50, 80).slice(0, 1), shape("s", 600, 0, 50, 50));
  assert.deepEqual(selectedOf(new Set(["p-icon", "s"]), all), { what: "many", bob: true, pieces: 0 });
});
