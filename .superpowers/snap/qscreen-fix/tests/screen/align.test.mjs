// Lining things up and spreading them evenly: what counts as one thing, and how far each goes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ALIGNS, leastFor, shiftsFor, thingsIn } from "../../src/pieces/align.ts";
import { arrow, board, fixed, group, piece, shape } from "./help/elements.mjs";

const line = (id, x, y, points, more = {}) => ({ ...shape(id, x, y, 0, 0, more), type: "line", points });
const everything = (all) => new Set(all.map((e) => e.id));
const things = (all, ids = everything(all)) => thingsIn(new Set(ids), all);
/** The ids of each thing, each list in order. */
const idsOf = (all, ids) => things(all, ids).map((thing) => [...thing.ids].sort());
const shifts = (all, how, ids) => Object.fromEntries(shiftsFor(things(all, ids), how));

test("there are eight ways, four in a row, and each says what it does", () => {
  assert.deepEqual(ALIGNS.map(({ name }) => name), [
    "Line up the left edges",
    "Line up the middles, one above the other",
    "Line up the right edges",
    "Spread evenly from left to right",
    "Line up the top edges",
    "Line up the middles, side by side",
    "Line up the bottom edges",
    "Spread evenly from top to bottom",
  ]);
  assert.deepEqual(ALIGNS.map(({ how }) => leastFor(how)), [2, 2, 2, 3, 2, 2, 2, 3]);
});

test("a piece is one thing, and its place is its frame around icon and name", () => {
  const all = board(piece("p", 10, 20));
  assert.deepEqual(idsOf(all), [["p-body", "p-caption", "p-icon"]]);
  // The icon is 48 wide and high, and the name has one line under it.
  assert.deepEqual(things(all)[0].box, { x: 34, y: 20, width: 48, height: 72 });
  assert.deepEqual(idsOf(all, ["p-icon"]), idsOf(all), "also when only a part of it is selected");
});

test("side by side pieces are lined up by the middles of their icons, so that arrows between them are straight", () => {
  const named = (owner, label, x, y) => fixed(piece(owner, x, y).map((e) => (e.id === `${owner}-body` ? { ...e, customData: { bob: { ...e.customData.bob, label } } } : e)));
  const [low, high] = [named("p", "Cache", 0, 0), named("q", "Orders that wait for payment", 300, 0)];
  assert.notEqual(things(low)[0].box.height, things(high)[0].box.height);
  assert.deepEqual(shifts([...low, ...high], "middle"), {}, "in a row they are where they belong, whatever their names");
  const by = shifts([...low, ...high.map((e) => ({ ...e, y: e.y + 100 }))], "middle");
  assert.deepEqual([by["p-icon"], by["q-icon"]], [[0, 50], [0, -50]]);
  // A shape, a group and words go by the middle of all of them.
  const mixed = shifts([...low, shape("s", 300, 0, 80, 60), ...group("g", 500, 0, 300, 200)], "middle");
  assert.deepEqual([mixed["p-icon"], mixed.s, mixed["g-group"]], [[0, 76], [0, 70], undefined]);
});

test("the edges and the gaps go by what is seen of a piece, with its name", () => {
  const all = [...fixed(piece("p", 0, 0)), shape("s", 300, 0, 80, 60)];
  assert.deepEqual(shifts(all, "bottom"), { s: [0, 12] });
  assert.deepEqual(shifts(all, "centre")["p-icon"], [154, 0]);
  const three = [...fixed(piece("p", 0, 0)), shape("s", 0, 100, 80, 60), shape("t", 0, 200, 80, 60)];
  assert.deepEqual(shifts(three, "down"), { s: [0, 6] });
});

test("a group is one thing with all that it holds, by its rectangle", () => {
  const all = board(group("g", 0, 0, 400, 300), piece("p", 20, 50), piece("q", 220, 50), arrow("a", "p-body", "q-body"), group("inner", 200, 40, 150, 150), shape("s", 30, 200, 40, 40), piece("far", 600, 0));
  const [outer, far, ...more] = things(all);
  assert.deepEqual(more, []);
  assert.deepEqual(outer.box, { x: 0, y: 0, width: 400, height: 300 });
  assert.deepEqual([...outer.ids].sort(), all.map((e) => e.id).filter((id) => !id.startsWith("far")).sort());
  assert.ok(far.ids.has("far-body"));
  const rectangle = all.find((e) => e.customData?.bob?.role === "group" && e.customData.bob.owner === "g");
  assert.deepEqual(idsOf(all, [rectangle.id, "far-body"]), idsOf(all), "what it holds need not be selected");
});

test("two pieces of one group are two things while the group is not selected", () => {
  const all = board(group("g", 0, 0, 400, 300), piece("p", 20, 50), piece("q", 220, 90));
  assert.equal(things(all, ["p-body", "q-body"]).length, 2);
  assert.equal(things(all).length, 1);
});

test("shapes that are grouped are one thing, and so is a shape with its words", () => {
  const words = { ...shape("w", 305, 5, 20, 10), type: "text", containerId: "box" };
  const all = board(
    shape("one", 0, 0, 40, 40, { groupIds: ["low", "high"] }), shape("two", 60, 20, 40, 60, { groupIds: ["high"] }),
    shape("box", 300, 0, 80, 60, { boundElements: [{ id: "w", type: "text" }] }), words,
  );
  assert.deepEqual(idsOf(all), [["one", "two"], ["box", "w"]]);
  assert.deepEqual(things(all)[0].box, { x: 0, y: 0, width: 100, height: 80 });
  assert.deepEqual(idsOf(all, ["one"]), [["one", "two"]], "the whole of it, whichever part is selected");
});

test("an arrow that is attached is no thing, and one that is attached to nothing is", () => {
  const all = board(piece("p", 0, 0), piece("q", 300, 0), arrow("held", "p-body", "q-body"), arrow("half", "p-body", null), arrow("free", null, null));
  assert.deepEqual(idsOf(all).map((ids) => ids[0]), ["p-body", "q-body", "free"]);
  const gone = board(shape("s", 0, 0, 10, 10), { ...arrow("a", null, null), startBinding: { elementId: "erased", focus: 0, gap: 5 } });
  assert.equal(things(gone).length, 2, "what it was attached to is gone");
});

/** An arrow in a group made by hand, from the first of two places to the second, attached or not. */
const inHand = (id, from, to, [start, end], groupIds = ["hand"], more = {}) => ({
  ...arrow(id, start, end), x: from[0], y: from[1], width: Math.abs(to[0] - from[0]), height: Math.abs(to[1] - from[1]), points: [[0, 0], [to[0] - from[0], to[1] - from[1]]], groupIds, ...more,
});

test("an arrow in a group made by hand goes along with it, and counts for its place, when it is attached to nothing outside", () => {
  const one = shape("one", 0, 0, 80, 60, { groupIds: ["hand"] }), two = shape("two", 300, 200, 80, 60);
  const all = board(one, inHand("a", [85, 30], [180, 120], ["one", null]), two);
  assert.deepEqual(idsOf(all), [["a", "one"], ["two"]]);
  assert.deepEqual(things(all)[0].box, { x: 0, y: 0, width: 180, height: 120 });
  assert.deepEqual(shifts(all, "bottom"), { one: [0, 140], a: [0, 140] });
  assert.deepEqual(idsOf(all, ["a"]), [["a", "one"]], "also when only the arrow is selected");

  const words = { ...shape("w", 120, 70, 20, 10, { groupIds: ["hand"] }), type: "text", containerId: "a" };
  assert.deepEqual(idsOf(board(...all, words)), [["a", "one", "w"], ["two"]], "with its words");
  const both = board(one, shape("three", 0, 200, 80, 60, { groupIds: ["low", "hand"] }), inHand("a", [85, 30], [85, 230], ["one", "three"], ["low", "hand"]), two);
  assert.deepEqual(idsOf(both), [["a", "one", "three"], ["two"]], "attached at both ends, in a group in the group");
  assert.equal(things(both)[0].box.width, 85);
  assert.equal(things(board(one, inHand("a", [85, 30], [180, 120], ["one", null], ["hand"], { locked: true }), two)).length, 1, "locked, it keeps the group in its place");
});

test("an arrow in a group made by hand that is attached to something outside follows that", () => {
  const one = shape("one", 0, 0, 80, 60, { groupIds: ["hand"] }), two = shape("two", 300, 200, 80, 60);
  for (const ends of [["one", "two"], ["two", "one"], [null, "two"]]) {
    const all = board(one, inHand("a", [85, 30], [295, 230], ends), two);
    assert.deepEqual(idsOf(all), [["one"], ["two"]], ends.join());
    assert.equal(things(all)[0].box.width, 80);
  }
});

test("a group of BOB's takes such an arrow along with the group made by hand that it holds", () => {
  const all = board(group("g", 0, 0, 200, 200), shape("one", 20, 50, 80, 60, { groupIds: ["hand"] }), inHand("a", [105, 80], [400, 80], ["one", null]), piece("p", 600, 90));
  const [held] = things(all);
  assert.ok(held.ids.has("one") && held.ids.has("a"));
  assert.equal(held.box.width, 200, "its place is its rectangle's");
});

test("pieces in one group of Excalidraw's are things of their own, and an arrow between them goes with neither", () => {
  // Cmd+G does not make this one, but a board that was pasted can hold it.
  const grouped = (parts) => parts.map((e) => ({ ...e, groupIds: [...e.groupIds, "hand"] }));
  const all = board(grouped(piece("p", 0, 0)), grouped(piece("q", 300, 80)), inHand("a", [101, 52], [295, 132], ["p-body", "q-body"]));
  assert.deepEqual(things(all).map(({ ids }) => ids.has("a")), [false, false]);
});

test("what is locked stays and does not count", () => {
  const all = board(piece("p", 0, 0), piece("q", 300, 40), piece("fast", 600, 90, { locked: true }), shape("s", 0, 0, 10, 10, { locked: true }));
  assert.equal(things(all).length, 2);
  assert.ok(!Object.keys(shifts(all, "top")).some((id) => id.startsWith("fast") || id === "s"));
});

test("nothing that is erased, damaged or not selected counts", () => {
  const all = board(piece("p", 0, 0), piece("q", 300, 40), shape("gone", 9, 9, 9, 9, { isDeleted: true }), shape("odd", NaN, 0, 10, 10));
  assert.equal(things(all).length, 2);
  assert.deepEqual(things(all, []), []);
  assert.equal(things(all, ["p-body", "unknown"]).length, 1);
});

test("two pieces line up at each edge and at their middles", () => {
  const all = board(shape("a", 0, 0, 100, 40), shape("b", 300, 200, 60, 80));
  const at = (how) => {
    const all2 = shifts(all, how);
    return ["a", "b"].map((id) => all2[id] ?? null);
  };
  assert.deepEqual(at("left"), [null, [-300, 0]]);
  assert.deepEqual(at("right"), [[260, 0], null]);
  assert.deepEqual(at("centre"), [[130, 0], [-150, 0]], "to the middle of all of it");
  assert.deepEqual(at("top"), [null, [0, -200]]);
  assert.deepEqual(at("bottom"), [[0, 240], null]);
  assert.deepEqual(at("middle"), [[0, 120], [0, -100]]);
});

test("all the parts of a piece go as far as its body", () => {
  const all = board(piece("p", 0, 0), piece("q", 300, 40));
  assert.deepEqual(shifts(all, "top"), { "q-icon": [0, -40], "q-caption": [0, -40], "q-body": [0, -40] });
});

test("a group goes with its contents, beside a piece", () => {
  const all = board(group("g", 0, 0, 400, 300), piece("p", 20, 50), piece("far", 600, 120));
  const right = shifts(all, "bottom");
  const [far] = Object.entries(right).filter(([id]) => id === "far-body");
  assert.ok(far, "the piece goes down to the group's bottom");
  assert.ok(!Object.keys(right).some((id) => !id.startsWith("far")));
  const lower = shifts(board(group("g", 0, 200, 400, 300), piece("p", 20, 250), piece("far", 600, 120)), "top");
  assert.deepEqual(new Set(Object.values(lower).map(String)), new Set(["0,-80"]));
  assert.ok("p-body" in lower && "p-caption" in lower && !("far-body" in lower));
});

test("three things are spread with equal gaps, and the outermost two stay", () => {
  const all = board(shape("a", 0, 0, 100, 40), shape("b", 120, 0, 60, 40), shape("c", 500, 0, 40, 40));
  // 400 between the first and the last, 60 of it are the second's.
  assert.deepEqual(shifts(all, "across"), { b: [150, 0] });
  const down = board(shape("c", 0, 500, 40, 40), shape("a", 0, 0, 40, 100), shape("b", 0, 120, 40, 60));
  assert.deepEqual(shifts(down, "down"), { b: [0, 150] }, "in the order they lie in, not the board's");
  const four = board(shape("a", 0, 0, 10, 10), shape("d", 100, 0, 10, 10), shape("b", 15, 0, 10, 10), shape("c", 30, 0, 10, 10));
  const spread = shifts(four, "across");
  assert.deepEqual([spread.b[0].toFixed(4), spread.c[0].toFixed(4), spread.a, spread.d], ["18.3333", "36.6667", undefined, undefined]);
});

test("things that are too wide for gaps have their middles spread evenly", () => {
  const all = board(shape("a", 0, 0, 100, 40), shape("b", 10, 0, 100, 40), shape("c", 100, 0, 100, 40));
  assert.deepEqual(shifts(all, "across"), { b: [40, 0] });
  const inOne = board(shape("a", 0, 0, 40, 40), shape("b", 0, 100, 40, 40), shape("c", 0, 200, 40, 40));
  assert.deepEqual(shifts(inOne, "across"), {}, "a column has nothing to spread from left to right");
});

test("done twice, nothing moves any more", () => {
  const all = board(shape("a", 0.1, 3, 33, 40), shape("b", 77.7, 9, 60, 21), shape("c", 401, 40, 41, 40), shape("d", 200.3, 70, 13, 40));
  for (const { how } of ALIGNS) {
    const once = shifts(all, how);
    const next = all.map((e) => ({ ...e, x: e.x + (once[e.id]?.[0] ?? 0), y: e.y + (once[e.id]?.[1] ?? 0) }));
    assert.deepEqual(shifts(next, how), {}, how);
  }
});

test("too few things do not move", () => {
  const two = board(piece("p", 0, 0), piece("q", 300, 40));
  assert.deepEqual([shifts(two, "across"), shifts(two, "down")], [{}, {}]);
  assert.deepEqual(shifts(board(group("g", 0, 0, 400, 300), piece("p", 20, 50)), "left"), {});
});

test("a line is a thing, by the box that it is drawn in", () => {
  const all = board(line("l", 100, 100, [[0, 0], [-50, 20]]), shape("s", 0, 0, 10, 10));
  assert.deepEqual(shifts(all, "left"), { l: [-50, 0] });
});
