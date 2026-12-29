import { test } from "node:test";
import assert from "node:assert/strict";
import { landOn, toBodies, toFacing } from "../src/attach.ts";

const bob = (role, owner) => ({ bob: { v: 1, role, owner, kind: "service", name: owner } });
const el = (id, type, role, owner, more = {}) => ({ id, type, x: 0, y: 0, width: 96, height: 104, isDeleted: false, groupIds: [owner], customData: bob(role, owner), ...more });
const piece = (id) => [el(`${id}-icon`, "image", "icon", id), el(`${id}-caption`, "text", "caption", id), el(`${id}-body`, "rectangle", "body", id)];
const arrow = (id, from, to, more = {}) => ({
  id, type: "arrow", x: 0, y: 0, width: 10, height: 10, isDeleted: false, groupIds: [],
  startBinding: from && { elementId: from }, endBinding: to && { elementId: to }, ...more,
});

test("an arrow caught by an icon or caption is moved to the body", () => {
  const all = [
    el("g", "rectangle", "group", "g"),
    { id: "sketch", type: "rectangle", x: 0, y: 0, width: 5, height: 5, isDeleted: false, groupIds: [] },
    ...piece("a"),
    ...piece("b"),
    arrow("both", "a-icon", "b-caption"),
    arrow("one", "a-body", "b-icon"),
    arrow("good", "a-body", "b-body"),
    arrow("other", "g", "sketch"),
    arrow("loose", null, null),
    arrow("erased", "a-icon", "b-icon", { isDeleted: true }),
  ];
  assert.deepEqual(toBodies(all), [
    { arrowId: "both", end: "start", bodyId: "a-body" },
    { arrowId: "both", end: "end", bodyId: "b-body" },
    { arrowId: "one", end: "end", bodyId: "b-body" },
  ]);
});

test("a piece without its body is left alone", () => {
  const all = [...piece("a").map((e) => (e.id === "a-body" ? { ...e, isDeleted: true } : e)), arrow("x", "a-icon", null)];
  assert.deepEqual(toBodies(all), []);
});

test("an ordinary arrow's end inside its body is moved too, a right-angle one's is not", () => {
  // Both bodies are at 0,0 and 96 by 104: the first point is inside, the last one outside.
  const points = [[0, 0], [300, 0]];
  const ends = { x: 48, y: 24, points };
  const on = (more) => toBodies([...piece("a"), ...piece("b"), arrow("x", "a-body", "b-body", { ...ends, ...more })]);
  assert.deepEqual(on({ elbowed: false }), [{ arrowId: "x", end: "start", bodyId: "a-body" }]);
  assert.deepEqual(on({ elbowed: false, x: -252 }), [{ arrowId: "x", end: "end", bodyId: "b-body" }]);
  assert.deepEqual(on({ elbowed: false, x: 101 }), [], "five pixels off the edge is where it belongs");
  assert.deepEqual(on({ elbowed: true }), []);
  const group = toBodies([el("g", "rectangle", "group", "g"), arrow("x", "g", null, { ...ends, elbowed: false })]);
  assert.deepEqual(group, [], "an end inside a group stays where it was drawn");
});

const body = { x: 100, y: 100, width: 96, height: 104 };
/** The arrow's points on the canvas. */
const drawn = (a) => a.points.map(([x, y]) => [a.x + x, a.y + y]);
const square = (points) => points.slice(1).every(([x, y], i) => Math.abs(x - points[i][0]) < 1e-9 || Math.abs(y - points[i][1]) < 1e-9);

test("a right-angle arrow ends five pixels off the middle of the side it comes from, still square", () => {
  // From the left, caught by the icon (whose left edge is at x 124).
  const fromLeft = landOn({ x: 0, y: 0, points: [[0, 0], [60, 0], [60, 124], [119, 124]], elbowed: true }, "end", body);
  assert.deepEqual(drawn(fromLeft).at(-1), [95, 152]);
  assert.deepEqual(drawn(fromLeft)[0], [0, 0], "the other end stays");
  assert.ok(square(drawn(fromLeft)), JSON.stringify(fromLeft.points));
  assert.deepEqual(fromLeft.binding, { fixedPoint: [-5 / 96, 0.5], focus: 0, gap: 0 });

  // One straight piece has nowhere to bend, so it gets a step.
  const straight = landOn({ x: 0, y: 124, points: [[0, 0], [119, 0]], elbowed: true }, "end", body);
  assert.deepEqual(drawn(straight).at(-1), [95, 152]);
  assert.deepEqual(drawn(straight)[0], [0, 124]);
  assert.ok(square(drawn(straight)), JSON.stringify(straight.points));

  // The start, leaving downwards: x and y move with it, because points count from the first one.
  const down = landOn({ x: 150, y: 177, points: [[0, 0], [0, 100], [200, 100]], elbowed: true }, "start", body);
  assert.deepEqual(drawn(down), [[148, 209], [148, 277], [350, 277]]);
  assert.deepEqual(down.points[0], [0, 0]);
  assert.deepEqual([down.width, down.height], [202, 68]);
});

test("an ordinary arrow points at the body's centre and stops just outside it", () => {
  const made = landOn({ x: 0, y: 152, points: [[0, 0], [119, -28]], elbowed: false }, "end", body);
  assert.deepEqual(drawn(made), [[0, 152], [95, 152]]);
  assert.deepEqual(made.binding, { focus: 0, gap: 5 });

  const start = landOn({ x: 148, y: 90, points: [[0, 0], [0, -90]], elbowed: false }, "start", body);
  assert.deepEqual(drawn(start), [[148, 95], [148, 0]]);
});

test("an ordinary arrow that comes from the body's very centre still leaves it", () => {
  // Without a direction to take, the end would stay inside and be moved again on every change.
  const made = landOn({ x: 148, y: 152, points: [[0, 0], [10, 10]], elbowed: false }, "end", body);
  assert.deepEqual(drawn(made), [[148, 152], [95, 152]]);
});

test("a right-angle arrow let go inside a piece meets the side that faces the other end", () => {
  // Where Excalidraw 0.18.1 puts an end let go on an icon: the middle of the top.
  const top = [0.499, -5 / 104];
  const at = (id, x, y) => piece(id).map((e) => ({ ...e, x, y }));
  const sides = (from, to, more = {}) =>
    toFacing({ ...arrow("x", from && "a-body", to && "b-body"), x: 0, y: 0, points: [[0, 0], [0, 0]], elbowed: true, ...more }, [...at("a", ...(from ?? [0, 0])), ...at("b", ...(to ?? [0, 0]))]);
  const both = { startBinding: { elementId: "a-body", fixedPoint: top }, endBinding: { elementId: "b-body", fixedPoint: top } };
  const [left, right, bottom] = [[-5 / 96, 0.5], [1 + 5 / 96, 0.5], [0.5, 1 + 5 / 104]];

  assert.deepEqual(sides([0, 0], [500, 60], both), { start: right, end: left });
  assert.deepEqual(sides([500, 60], [0, 0], both), { start: left, end: right });
  assert.deepEqual(sides([0, 0], [40, 300], both), { start: bottom, end: [0.5, -5 / 104] });

  // From empty space below the piece: only the end on the piece moves.
  const loose = { endBinding: both.endBinding, x: 60, y: 600, points: [[0, 0], [0, -505]] };
  assert.deepEqual(sides(null, [0, 0], loose), { end: bottom });

  // Aimed at a spot on the top edge: that is the person's own choice.
  const aimed = { ...both, endBinding: { elementId: "b-body", fixedPoint: [0.18, -5 / 104] } };
  assert.deepEqual(sides([0, 0], [500, 60], aimed), { start: right });
  assert.deepEqual(sides([0, 0], [500, 60], { ...both, elbowed: false }), {});

  // Both ends on one piece, as after a tap: turning them would draw a line through it.
  assert.deepEqual(sides([0, 0], null, { ...both, endBinding: both.startBinding }), {});
});
