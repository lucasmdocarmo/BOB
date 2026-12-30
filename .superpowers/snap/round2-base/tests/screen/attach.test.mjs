import { test } from "node:test";
import assert from "node:assert/strict";
import { landOn, leadsNowhere, toBodies, toFacing } from "../../src/pieces/attach.ts";
import { arrow, by, group, piece, shape } from "./help/elements.mjs";

test("an arrow caught by an icon or caption is moved to the body", () => {
  const all = [
    ...group("g", 0, 0, 96, 104),
    shape("sketch", 0, 0, 5, 5),
    ...piece("a", 0, 0),
    ...piece("b", 0, 0),
    arrow("both", "a-icon", "b-caption"),
    arrow("one", "a-body", "b-icon"),
    arrow("good", "a-body", "b-body"),
    arrow("other", "g-group", "sketch"),
    arrow("loose", null, null),
    arrow("erased", "a-icon", "b-icon", { isDeleted: true }),
  ];
  assert.deepEqual(toBodies(all), [
    { arrowId: "both", end: "start", bodyId: "a-body" },
    { arrowId: "both", end: "end", bodyId: "b-body" },
    { arrowId: "one", end: "end", bodyId: "b-body" },
  ]);
});

test("an arrow caught by a tag or its title is moved to the group's rectangle", () => {
  const all = [...group("g", 0, 0, 400, 300), ...group("h", 500, 0, 400, 300), arrow("x", "g-tag", "h-title")];
  assert.deepEqual(toBodies(all), [
    { arrowId: "x", end: "start", bodyId: "g-group" },
    { arrowId: "x", end: "end", bodyId: "h-group" },
  ]);
});

test("a piece without its body is left alone", () => {
  const all = [...piece("a", 0, 0), arrow("x", "a-icon", null)];
  by(all, "a-body").isDeleted = true;
  assert.deepEqual(toBodies(all), []);
});

test("an arrow caught by a copy's icon is moved to the copy", () => {
  const copy = piece("a", 300, 0).map((e) => ({ ...e, id: `copy-${e.id}`, groupIds: ["copied"] }));
  assert.deepEqual(toBodies([...piece("a", 0, 0), ...copy, arrow("x", null, "copy-a-icon")]), [{ arrowId: "x", end: "end", bodyId: "copy-a-body" }]);
});

test("an ordinary arrow's end inside its body is moved too, a right-angle one's is not", () => {
  // Both bodies are at 0,0 and 96 by 104: the first point is inside, the last one outside.
  const points = [[0, 0], [300, 0]];
  const ends = { x: 48, y: 24, points };
  const on = (more) => toBodies([...piece("a", 0, 0), ...piece("b", 0, 0), arrow("x", "a-body", "b-body", { ...ends, ...more })]);
  assert.deepEqual(on({ elbowed: false }), [{ arrowId: "x", end: "start", bodyId: "a-body" }]);
  assert.deepEqual(on({ elbowed: false, x: -252 }), [{ arrowId: "x", end: "end", bodyId: "b-body" }]);
  assert.deepEqual(on({ elbowed: false, x: 101 }), [], "five pixels off the edge is where it belongs");
  assert.deepEqual(on({ elbowed: true }), []);
  const inGroup = toBodies([...group("g", 0, 0, 96, 104), arrow("x", "g-group", null, { ...ends, elbowed: false })]);
  assert.deepEqual(inGroup, [], "an end inside a group stays where it was drawn");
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

/** Where Excalidraw draws the last point of a turned arrow (getPointAtIndexGlobalCoordinates): turned round the middle of all its points. */
function drawnEnd({ x, y, points, angle }) {
  const middle = (axis) => (Math.min(...points.map((p) => p[axis])) + Math.max(...points.map((p) => p[axis]))) / 2;
  const [cx, cy] = [middle(0), middle(1)];
  const [dx, dy] = [points.at(-1)[0] - cx, points.at(-1)[1] - cy];
  return [x + cx + dx * Math.cos(angle) - dy * Math.sin(angle), y + cy + dx * Math.sin(angle) + dy * Math.cos(angle)];
}
/** An ordinary arrow with a bend, turned, and laid so that its last point is drawn at `to`. */
function turnedTo(to, degrees) {
  const made = arrow("x", null, "p-body", { elbowed: false, angle: (degrees * Math.PI) / 180, points: [[0, 0], [150, -40], [290, 0]] });
  const [x, y] = drawnEnd(made);
  return { ...made, x: to[0] - x, y: to[1] - y };
}

test("a turned arrow whose end is right is left alone", () => {
  for (const degrees of [1, 5, 10, 30, 90, 180]) {
    for (const right of [[95, 152], [201, 152], [148, 95], [148, 209]]) assert.deepEqual(toBodies([...piece("p", 100, 100), turnedTo(right, degrees)]), [], `${degrees} degrees at ${right}`);
  }
});

test("a turned arrow whose end is drawn inside the body lands at the gap, where it was drawn", () => {
  for (const degrees of [5, 30, 90, 180]) {
    const inside = turnedTo([140, 150], degrees);
    assert.deepEqual(toBodies([...piece("p", 100, 100), inside]), [{ arrowId: "x", end: "end", bodyId: "p-body" }]);
    const landed = landOn(inside, "end", body);
    assert.equal(landed.angle, 0);
    const [x, y] = drawnEnd({ ...inside, ...landed });
    const off = Math.max(100 - x, x - 196, 100 - y, y - 204);
    assert.ok(Math.abs(off - 5) < 1e-9, `${degrees} degrees: ${off} from the edge`);
    assert.deepEqual(toBodies([...piece("p", 100, 100), { ...inside, ...landed }]), []);
  }
});

/** The size of a piece that is called Cache, and the middle of its icon as a share of its height. */
const [W, H] = [48, 72];
const ICON = 24 / H;
// Where Excalidraw 0.18.1 puts an end let go on an icon: the middle of the top.
const top = [0.499, -5 / H];
const both = { startBinding: { elementId: "a-body", fixedPoint: top }, endBinding: { elementId: "b-body", fixedPoint: top } };
/** The sides an arrow takes from a piece at `from` to one at `to`, each `null` for an end on nothing. */
const sides = (from, to, more = {}, ...lane) =>
  toFacing(arrow("x", from && "a-body", to && "b-body", { points: [[0, 0], [0, 0]], ...more }), [...piece("a", ...(from ?? [0, 0])), ...piece("b", ...(to ?? [0, 0]))], ...lane);

test("a right-angle arrow let go inside a piece meets the side that faces the other end", () => {
  const [left, right, bottom] = [[-5 / W, ICON], [1 + 5 / W, ICON], [0.5, 1 + 5 / H]];
  assert.deepEqual(sides([0, 0], [500, 60], both), { start: right, end: left });
  assert.deepEqual(sides([500, 60], [0, 0], both), { start: left, end: right });
  assert.deepEqual(sides([0, 0], [40, 300], both), { start: bottom, end: [0.5, -5 / H] });

  // From empty space below the piece: only the end on the piece moves.
  const loose = { endBinding: both.endBinding, x: 60, y: 600, points: [[0, 0], [0, -505]] };
  assert.deepEqual(sides(null, [0, 0], loose), { end: bottom });

  // Aimed at a spot on the top edge: that is the person's own choice.
  const aimed = { ...both, endBinding: { elementId: "b-body", fixedPoint: [0.18, -5 / H] } };
  assert.deepEqual(sides([0, 0], [500, 60], aimed), { start: right });
  assert.deepEqual(sides([0, 0], [500, 60], { ...both, elbowed: false }), {});

  // Both ends on one piece, as after a tap: turning them would draw a line through it.
  assert.deepEqual(sides([0, 0], null, { ...both, endBinding: both.startBinding }), {});
});

test("an arrow in a lane has both its ends in that lane", () => {
  assert.deepEqual(sides([0, 0], [500, 60], both, 0.3), { start: [1 + 5 / W, (0.3 * 48) / H], end: [-5 / W, (0.3 * 48) / H] });
  assert.deepEqual(sides([0, 0], [40, 300], both, 0.7), { start: [0.7, 1 + 5 / H], end: [0.7, -5 / H] });
});

test("a right-angle end held short of its piece comes up to it, where it was aimed", () => {
  const all = [...piece("p", 0, 0), ...piece("q", 420, 160)];
  const held = (start, end) => ({ ...arrow("a", "p-body", "q-body"), startBinding: { elementId: "p-body", fixedPoint: start, focus: 0, gap: 0 }, endBinding: { elementId: "q-body", fixedPoint: end, focus: 0, gap: 0 } });
  const near = [1 + 5 / W, 0.1];                                            // as Excalidraw holds an end let go beside the edge
  const ends = (start, end) => toFacing(held(start, end), all);
  assert.deepEqual(ends(near, near), {});
  // 30 short of the left side, as a quick hand leaves it: Excalidraw takes the place the pointer had one move before.
  assert.deepEqual(ends(near, [-30 / W, 0.12]), { end: [-5 / W, 0.12] });
  assert.deepEqual(ends([1 + 14 / W, 0.6], near), { start: [1 + 5 / W, 0.6] });
  assert.deepEqual(ends([0.2, 1 + 20 / H], [0.7, -16 / H]), { start: [0.2, 1 + 5 / H], end: [0.7, -5 / H] });
  assert.deepEqual(ends(near, [-20 / W, -8 / H]), { end: [-5 / W, 0] }, "off a corner: the side it is further from");
  // Excalidraw measures its 5 towards the middle of the piece, and that is less from the side.
  assert.deepEqual(ends(near, [-3 / W, 0.05]), { end: [-5 / W, 0.05] });
  assert.deepEqual(ends(near, [0, 0.6]), { end: [-5 / W, 0.6] }, "on the line");
});

test("an end let go beside the middle of a side stays at that side", () => {
  // Excalidraw takes what is beside the middle to the middle, and so it does with an end let go inside the piece.
  const at = (x, y) => toFacing(arrow("x", "a-body", "b-body", both), [...piece("a", 0, 0), ...piece("b", 500, 60)], 0.5, { end: [x, y] });
  const left = [-5 / W, ICON];
  assert.deepEqual(at(548, 56).end, undefined, "above the top");
  assert.deepEqual(at(548, 64).end, undefined, "hardly inside");
  assert.deepEqual(at(548, 80).end, left, "in the piece");
  assert.deepEqual(at(530, 110).end, left);
});

test("an end on a group comes to five pixels from the side it is at, and never to another", () => {
  const all = [...group("g", 100, 100, 400, 200), ...piece("p", 700, 150)];
  const at = (x, y, letGo) => toFacing({ ...arrow("a", "g-group", "p-body"), startBinding: { elementId: "g-group", fixedPoint: [x, y] } }, all, 0.5, letGo).start;
  const [across, down] = [5 / 400, 5 / 200];
  assert.equal(at(1 + across, 0.4), undefined, "right already");
  assert.deepEqual(at(1 + 24 / 400, 0.4), [1 + across, 0.4], "short of it");
  assert.deepEqual(at(1 - 10 / 400, 0.4), [1 + across, 0.4], "past it");
  assert.deepEqual(at(0.3, -20 / 200), [0.3, -down]);
  assert.deepEqual(at(0.3, 1 - 4 / 200), [0.3, 1 + down]);
  assert.deepEqual(at(-12 / 400, 0.5), [-across, 0.5], "the side that faces away from the piece");
  assert.equal(at(0.5, -down, { start: [300, 200] }), undefined, "let go in the middle of the group");
  // The corners are round: 32 pixels of a side are none.
  assert.deepEqual(at(1 + across, 0), [1 + across, 32 / 200]);
  assert.deepEqual(at(0.99, 1 + 20 / 200), [1 - 32 / 400, 1 + down]);
  // A small one has smaller corners, and one that a newer BOB wrote is not known.
  const small = [...group("g", 0, 0, 120, 80), ...piece("p", 700, 150)];
  const onSmall = (list) => toFacing({ ...arrow("a", "g-group", "p-body"), startBinding: { elementId: "g-group", fixedPoint: [1.2, 0] } }, list).start;
  assert.deepEqual(onSmall(small), [1 + 5 / 120, 0.25]);
  small[0].customData.bob.v = 2;
  assert.equal(onSmall(small), undefined);
});

test("the end on a piece faces the other end, also when that is on a group", () => {
  const all = [...group("g", 0, 0, 400, 200), ...piece("p", 700, 50)];
  const held = { x: 405, y: 80, points: [[0, 0], [290, 0]], startBinding: { elementId: "g-group", fixedPoint: [1 + 5 / 400, 0.4] }, endBinding: { elementId: "p-body", fixedPoint: top } };
  assert.deepEqual(toFacing(arrow("a", "g-group", "p-body", held), all), { end: [-5 / W, ICON] });
});

test("a line or an arrow leads nowhere when all its points are in one place, unless it joins two things or has words", () => {
  const still = { points: [[0, 0], [0, 0]] };
  for (const [from, to] of [["a-body", "a-body"], [null, null], ["a-body", null], [null, "a-body"]]) {
    assert.equal(leadsNowhere(arrow("x", from, to, still)), true, `${from} to ${to}`);
    assert.equal(leadsNowhere(arrow("x", from, to, { points: [[0, 0], [30, 0], [30, 40], [0, 0]] })), false, `${from} to ${to}, out and back`);
  }
  assert.equal(leadsNowhere(arrow("x", "a-body", "b-body", still)), false, "one piece lies over the other for now");
  assert.equal(leadsNowhere(arrow("x", null, null, { ...still, boundElements: [{ id: "words", type: "text" }] })), false);
  assert.equal(leadsNowhere(arrow("x", null, null, { points: [[0, 0]] })), true, "a first click");
  assert.equal(leadsNowhere(arrow("x", null, null, { points: [[0, 0], [0.4, -0.4], [0.1, 0]] })), true);
  assert.equal(leadsNowhere(arrow("x", null, null, { points: [[0, 0], [0, 3]] })), false);
  assert.equal(leadsNowhere(arrow("x", null, null, { type: "line", ...still })), true);
  assert.equal(leadsNowhere(arrow("x", null, null, { type: "freedraw", ...still })), false, "a dot of the pen shows");
  assert.equal(leadsNowhere(shape("s", 0, 0, 0, 0)), false);
  assert.equal(leadsNowhere(arrow("x", null, null, { ...still, customData: { bob: { v: 99, role: "arrow" } } })), false, "a newer BOB wrote it");
});
