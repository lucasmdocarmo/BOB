// The arrow buttons on the four sides of a thing: what has them, where they lie, and where an arrow from one begins and ends.
import assert from "node:assert/strict";
import { test } from "node:test";
import { boxOf } from "../../src/pieces/bob.ts";
import { PIECE } from "../../src/pieces/piece.ts";
import { selectedOf } from "../../src/pieces/select.ts";
import { shapeSkeletons } from "../../src/pieces/shapes.ts";
import { OUT, SIZE, buttonsOn, followed, furtherOff, handlesOf, joining, joiningStraight, looseEnds, loosened, placeOf, portOf, selectedThing, shownFor, squared, straightened, targetAt, thingAt, thingsOn, tightened, wholeAround } from "../../src/pieces/reach.ts";
import { arrow, board, by, fixed, group, made, piece, shape } from "./help/elements.mjs";

/** The body is as large as what shows of a piece, so a test asks the piece itself. */
const bodyOf = (parts) => parts.at(-1);
const near = (a, b) => a.forEach((n, at) => assert.ok(Math.abs(n - b[at]) < 0.01, `[${a}] is not [${b}]`));
/** A shape from the palette, without the words in it. */
const drawn = (name, owner, x, y) => shapeSkeletons({ owner, shape: name, x, y, ink: "#fff" }).map(({ label, ...rest }) => made(rest)[0]);
const words = (id, x, y, width, height, more = {}) => shape(id, x, y, width, height, { type: "text", text: "Words", containerId: null, ...more });
const thing = (all, id) => thingsOn(all).find((each) => each.id === id);
const AT_100 = { scrollX: 0, scrollY: 0, zoom: 1 };
const sides = (all, id, view = AT_100, handle) => buttonsOn(thing(all, id), thingsOn(all), view, handle).map(({ side }) => side);
const ALL = ["top", "right", "bottom", "left"];

// --- What counts -------------------------------------------------------------------------------------------------------

test("pieces, groups, shapes, pictures and free words are things, each once", () => {
  const all = board(
    group("g", 0, 0, 400, 300), piece("p", 50, 80), drawn("cylinder", "c", 500, 0), shape("s", 700, 0, 80, 60),
    shape("round", 800, 0, 80, 60, { type: "ellipse" }), shape("tip", 900, 0, 80, 60, { type: "diamond" }),
    shape("photo", 1000, 0, 80, 60, { type: "image", fileId: "mine" }), words("w", 1100, 0, 80, 20),
  );
  assert.deepEqual(thingsOn(all).map(({ id }) => id), ["g-group", "p-body", "c-1", "s", "round", "tip", "photo", "w"]);
  assert.deepEqual(thing(all, "c-1").box, { x: 500, y: 0, width: 120, height: 140 }, "a shape of several parts is one");
});
test("arrows, lines and words in a shape are none", () => {
  const all = board(
    shape("s", 0, 0, 80, 60, { boundElements: [{ id: "in", type: "text" }] }), words("in", 10, 10, 40, 20, { containerId: "s" }),
    arrow("a", "s", null), shape("l", 200, 0, 50, 0, { type: "line", points: [[0, 0], [50, 0]] }), shape("pen", 300, 0, 50, 9, { type: "freedraw", points: [[0, 0], [50, 9]] }),
    shape("gone", 400, 0, 80, 60, { isDeleted: true }), shape("odd", null, 0, 80, 60),
  );
  assert.deepEqual(thingsOn(all).map(({ id }) => id), ["s"]);
});
test("nothing can be attached to what is only lines, locked, or written by a newer BOB", () => {
  const all = board(drawn("annotation", "n", 0, 0), shape("s", 200, 0, 80, 60, { locked: true }), piece("p", 400, 0, { customData: { bob: { v: 2, role: "body", owner: "p" } } }), drawn("cylinder", "c", 600, 0));
  assert.deepEqual(thingsOn(all).filter(({ holds }) => holds.length).map(({ id }) => id), ["c-1"]);
  assert.equal(thingsOn(all).length, 4, "but each still takes its place");
  // Only BOB locks a group, while the learner has the eraser in hand.
  const groups = group("g", 0, 0, 320, 200).map((e) => ({ ...e, locked: true }));
  assert.deepEqual(thingsOn(groups).map(({ holds }) => holds.map(({ id }) => id)), [["g-group"]]);
});
test("the parts of a shape that was ungrouped are things of their own, and so is a copy", () => {
  const parts = drawn("cylinder", "c", 0, 0);
  const copy = drawn("cylinder", "c", 300, 0).map((e) => ({ ...e, id: `${e.id}-copy`, groupIds: ["new"] }));
  assert.deepEqual(thingsOn([...parts, ...copy]).map(({ id }) => id), ["c-1", "c-1-copy"]);
  assert.deepEqual(thingsOn(parts.map((e) => ({ ...e, groupIds: [] }))).map(({ id }) => id), ["c-1"], "its lines are lines then");
});
test("every thing has a name to be read out", () => {
  const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80), drawn("cylinder", "c", 500, 0), shape("s", 700, 0, 80, 60), shape("photo", 1000, 0, 80, 60, { type: "image" }));
  assert.deepEqual(thingsOn(all).map(({ name }) => name), ["Group", "Cache", "the cylinder", "the rectangle", "the picture"]);
});

test("the innermost thing under the pointer counts", () => {
  const all = board(group("out", 0, 0, 600, 500), group("in", 50, 50, 400, 300), piece("p", 100, 100));
  const { x, y, width, height } = bodyOf(piece("p", 100, 100));
  const at = (...point) => thingAt(thingsOn(all), point)?.id;
  assert.equal(at(x + width / 2, y + height / 2), "p-body");
  assert.equal(at(400, 300), "in-group");
  assert.equal(at(500, 450), "out-group");
  assert.equal(at(700, 450), undefined);
});
test("what is filled hides what lies under it, and what is hollow does not", () => {
  const under = shape("under", 40, 40, 20, 20);
  const over = (more) => thingAt(thingsOn([under, shape("over", 0, 0, 100, 100, more)]), [50, 50])?.id;
  assert.equal(over({}), "under");
  assert.equal(over({ backgroundColor: "#ff0000" }), "over");
  assert.equal(over({ type: "image" }), "over");
});
test("a circle and a diamond have no corners, and what is turned lies where it is drawn", () => {
  const at = (more, ...point) => thingAt(thingsOn([shape("s", 0, 0, 100, 40, more)]), point)?.id;
  for (const type of ["ellipse", "diamond"]) {
    assert.equal(at({ type }, 3, 3), undefined, type);
    assert.equal(at({ type }, 50, 3), "s", type);
  }
  assert.equal(at({}, 3, 3), "s");
  assert.equal(at({ angle: Math.PI / 2 }, 3, 20), undefined);
  assert.equal(at({ angle: Math.PI / 2 }, 50, -20), "s");
});

// --- When they show ----------------------------------------------------------------------------------------------------

test("the buttons stay while the pointer goes from the thing to one of them", () => {
  const all = board(group("g", -100, -100, 900, 600), shape("s", 0, 0, 100, 60), shape("t", 130, 0, 100, 60));
  const things = thingsOn(all);
  const [s, t] = [thing(all, "s"), thing(all, "t")];
  const at = (was, ...point) => followed(things, point, was, 40)?.id;
  assert.equal(at(undefined, 50, 30), "s");
  assert.equal(at(s, 50, -30), "s", "the group around it does not take over");
  assert.equal(at(s, 50, -50), "g-group", "until it is too far off");
  assert.equal(at(undefined, 50, -30), "g-group", "nor has it the buttons for who comes from elsewhere");
  assert.equal(at(s, 135, 30), "t", "what lies beside it does");
  assert.equal(at(t, 125, 30), "t");
  assert.equal(followed(thingsOn([by(all, "s")]), [50, 90], s, 40)?.id, "s", "also over the empty board");
});
test("one thing that is selected alone has them, and several have none", () => {
  const all = board(
    group("g", 0, 0, 400, 300), piece("p", 50, 80), drawn("cylinder", "c", 500, 0),
    shape("s", 700, 0, 80, 60, { boundElements: [{ id: "in", type: "text" }] }), words("in", 710, 10, 40, 20, { containerId: "s" }), arrow("a", "s", null),
  );
  const of = (...ids) => {
    const chosen = new Set(ids);
    return selectedThing(selectedOf(chosen, all), chosen, thingsOn(all), all)?.id;
  };
  const p = ["p-icon", "p-caption", "p-body"];
  const cylinder = all.filter((e) => e.customData?.bob?.owner === "c").map((e) => e.id);
  assert.equal(of(...p), "p-body");
  assert.equal(of("g-group", "g-tag", "g-title", ...p), "g-group", "a group with what it holds is one thing");
  assert.equal(of(...cylinder), "c-1");
  assert.equal(of("s"), "s");
  assert.equal(of("s", "in"), "s");
  for (const ids of [[], ["a"], ["s", "a"], ["s", ...cylinder], [...p, "s"]]) assert.equal(of(...ids), undefined, ids.join());
});
test("the thing under the pointer goes before the one that is selected, but for a group around that", () => {
  const all = board(group("g", 0, 0, 600, 500), piece("p", 50, 80), piece("q", 300, 80), drawn("annotation", "n", 700, 0));
  const [g, p, q, n] = ["g-group", "p-body", "q-body", "n-1"].map((id) => thing(all, id));
  assert.equal(shownFor(q, p)?.id, "q-body");
  assert.equal(shownFor(undefined, p)?.id, "p-body");
  assert.equal(shownFor(g, p)?.id, "p-body", "or they would go away under a pointer that is on its way to them");
  assert.equal(shownFor(g, undefined)?.id, "g-group");
  assert.equal(shownFor(p, g)?.id, "p-body");
  assert.equal(shownFor(n, p)?.id, "p-body", "nothing can be attached to a note");
  assert.equal(shownFor(n, undefined), undefined);
});

// --- Where they lie ----------------------------------------------------------------------------------------------------

test("a button lies outside each side, as far off and as large at every zoom", () => {
  const all = [shape("s", 100, 100, 200, 100)];
  const off = OUT + SIZE / 2;
  const at = (view) => buttonsOn(thing(all, "s"), thingsOn(all), view).map(({ side, left, top }) => [side, left, top]);
  assert.deepEqual(at(AT_100), [["top", 200, 100 - off], ["right", 300 + off, 150], ["bottom", 200, 200 + off], ["left", 100 - off, 150]]);
  assert.deepEqual(at({ scrollX: 50, scrollY: -20, zoom: 2 }), [["top", 500, 160 - off], ["right", 700 + off, 260], ["bottom", 500, 360 + off], ["left", 300 - off, 260]]);
  assert.ok(OUT >= 14, "a group's grips are 12 beyond its sides");
});
test("beside a piece they stand at the middle of its icon, and above and below it at the middle across", () => {
  const all = piece("p", 0, 0);
  const { x, y, width, height } = bodyOf(all);
  const off = OUT + SIZE / 2;
  const at = (zoom) => buttonsOn(thing(all, "p-body"), thingsOn(all), { ...AT_100, zoom }).map(({ side, left, top }) => [side, left, top]);
  assert.ok(height > PIECE.icon, "the name is below it");
  const [across, down] = [x + width / 2, y + PIECE.icon / 2];
  assert.deepEqual(at(1), [["top", across, y - off], ["right", x + width + off, down], ["bottom", across, y + height + off], ["left", x - off, down]]);
  assert.deepEqual(at(2).map(([, left, top]) => [left, top]), [[across * 2, y * 2 - off], [(x + width) * 2 + off, down * 2], [across * 2, (y + height) * 2 + off], [x * 2 - off, down * 2]]);
});
test("they keep off the handle that turns a selected shape", () => {
  const above = (more, handle) => Object.fromEntries(buttonsOn(thing([shape("s", 0, 0, 100, 100, more)], "s"), [], AT_100, handle).map(({ side, left, top }) => [side, [left, top]]));
  assert.deepEqual(above({}, 40), { top: [50, -50], right: [126, 50], bottom: [50, 126], left: [-26, 50] });
  assert.deepEqual(above({ angle: Math.PI / 2 }, 40).right, [150, 50], "and that is turned with it");
});
test("things too small for them have none", () => {
  const all = [shape("s", 0, 0, 40, 40), words("w", 200, 0, 90, 20)];
  assert.deepEqual(sides(all, "s"), ALL);
  assert.deepEqual(sides(all, "s", { ...AT_100, zoom: 0.5 }), []);
  assert.deepEqual(sides(all, "s", { ...AT_100, zoom: 0.6 }), ALL, "24 px is enough");
  assert.deepEqual(sides(all, "w"), ALL, "a line of words is low, and long enough");
});
test("where a button would cover another thing it does not show", () => {
  const { width, height } = bodyOf(piece("p", 0, 0));
  for (const gap of [3, 6, 9, 30]) {
    const all = board(piece("p", 0, 0), piece("q", width + gap, 0), piece("r", 0, height + gap));
    assert.deepEqual(sides(all, "p-body"), ["top", "left"], `${gap} apart`);
    assert.deepEqual(sides(all, "q-body"), ["top", "right", "bottom"]);
  }
  const apart = board(piece("p", 0, 0), piece("q", width + OUT + SIZE + 1, 0));
  assert.deepEqual(sides(apart, "p-body"), ALL);
  assert.deepEqual(sides(apart, "p-body", { ...AT_100, zoom: 0.5 }), ["top", "bottom", "left"], "they are nearer to each other on the screen");
  assert.deepEqual(sides([shape("s", 0, 0, 80, 60), ...drawn("annotation", "n", 85, 0)], "s"), ["top", "bottom", "left"], "also what no arrow goes to");
});
test("what lies around a thing is not covered by its buttons, and an arrow that is there is none", () => {
  const all = board(group("g", 0, 0, 600, 500), shape("frame", 20, 20, 400, 400), piece("p", 150, 150), arrow("a", "p-body", null, { x: 250, y: 200, points: [[0, 0], [90, 0]] }));
  assert.deepEqual(sides(all, "p-body"), ALL);
});

// --- Where an arrow begins and ends ------------------------------------------------------------------------------------

test("an arrow begins 5 off the middle of the side", () => {
  const all = board(group("g", 0, 0, 400, 300), shape("round", 500, 0, 100, 50, { type: "ellipse" }), shape("tip", 700, 0, 100, 50, { type: "diamond" }));
  assert.deepEqual(portOf(thing(all, "g-group"), "right"), { id: "g-group", fixedPoint: [405 / 400, 0.5], at: [405, 150] });
  assert.deepEqual(portOf(thing(all, "round"), "top"), { id: "round", fixedPoint: [0.5, -0.1], at: [550, -5] });
  assert.deepEqual(portOf(thing(all, "tip"), "left"), { id: "tip", fixedPoint: [-0.05, 0.5], at: [695, 25] });
  assert.deepEqual(portOf(thing(all, "g-group"), "bottom", 0.3).at, [120, 305], "or in a lane");
});
test("beside a piece it begins at the middle of the icon, and an arrow without right angles aims at the middle of all of it", () => {
  const all = board(piece("p", 0, 0), piece("q", 400, 0));
  const [p, q] = ["p-body", "q-body"].map((id) => thing(all, id));
  const { x, y, width, height } = p.box;
  assert.deepEqual(portOf(p, "right"), { id: "p-body", fixedPoint: [(width + 5) / width, PIECE.icon / 2 / height], at: [x + width + 5, y + PIECE.icon / 2] });
  assert.deepEqual(portOf(p, "left", 0.3).at, [x - 5, y + PIECE.icon * 0.3], "a lane is a share of the icon");
  assert.deepEqual(portOf(p, "top").at, [x + width / 2, y - 5]);
  assert.deepEqual(portOf(p, "bottom").at, [x + width / 2, y + height + 5]);
  const { start, end } = joiningStraight(p, "right", q, [q.box.x + width / 2, y + height / 2]);
  assert.deepEqual([start.at, end.at], [[x + width + 5, y + height / 2], [q.box.x - 5, y + height / 2]]);
});
test("on what is turned it begins at the outline, straight out from the middle", () => {
  const all = [shape("s", 0, 0, 100, 40, { angle: Math.PI / 2 })];
  const port = portOf(thing(all, "s"), "top");
  near(port.at, [50, -35]);
  near(port.fixedPoint, [-0.05, 0.5]);
});
test("on a shape of several parts it begins at the outline of the whole, held by the part that is nearest", () => {
  const cylinder = thingsOn(drawn("cylinder", "c", 100, 100))[0];
  assert.deepEqual(portOf(cylinder, "top"), { id: "c-1", fixedPoint: [0.5, -5 / 30], at: [160, 95] });
  assert.deepEqual(portOf(cylinder, "right"), { id: "c-1", fixedPoint: [125 / 120, 70 / 30], at: [225, 170] });
  assert.deepEqual(portOf(cylinder, "bottom"), { id: "c-1", fixedPoint: [0.5, 145 / 30], at: [160, 245] });
  const user = thingsOn(drawn("user", "u", 0, 0))[0];
  assert.deepEqual(portOf(user, "left"), { id: "u-1", fixedPoint: [-20 / 30, 40 / 30], at: [-5, 40] });
  const box = thingsOn(drawn("container", "b", 0, 0))[0];
  assert.equal(portOf(box, "top").id, "b-1");
  assert.equal(portOf(box, "bottom").id, "b-2");
});
test("a shape of several parts is taken as it is turned", () => {
  // By a quarter round the middle of the whole, as Excalidraw turns a group.
  const turned = drawn("cylinder", "c", 0, 0).map((e) => {
    const { x, y, width, height } = boxOf(e);
    const [dx, dy] = [x + width / 2 - 60, y + height / 2 - 70];
    return { ...e, x: e.x - dx - dy, y: e.y - dy + dx, angle: Math.PI / 2 };
  });
  const [whole] = thingsOn(turned);
  near([whole.box.x, whole.box.y, whole.box.width, whole.box.height], [-10, 10, 140, 120]);
  const port = portOf(whole, "left");
  near(port.at, [-15, 70]);
  assert.equal(port.id, "c-1");
  near(port.fixedPoint, [0.5, 145 / 30]); // its bottom is on the left now
});

test("an arrow goes to the innermost thing under the pointer", () => {
  const all = board(group("g", 0, 0, 500, 400), piece("p", 50, 80), group("h", 600, 0, 500, 400), piece("q", 650, 80), drawn("annotation", "n", 900, 200));
  const things = thingsOn(all);
  const inside = (id) => {
    const { x, y, width, height } = by(all, id);
    return [x + width / 2, y + height / 2];
  };
  const to = (from, at) => targetAt(things, thing(all, from), at)?.id;
  assert.equal(to("p-body", inside("q-body")), "q-body");
  assert.equal(to("p-body", [1000, 380]), "h-group");
  assert.equal(to("g-group", inside("q-body")), "q-body");
  assert.equal(to("p-body", inside("p-body")), undefined, "not to itself");
  assert.equal(to("p-body", [480, 380]), undefined, "and inside its own group the board is empty");
  assert.equal(to("p-body", [550, 600]), undefined);
  assert.equal(to("p-body", [925, 260]), undefined, "nothing holds an arrow at a note, and the group behind it was not meant");
});

test("an arrow leaves by the side of its button and ends at the side that faces where it comes from", () => {
  const all = board(piece("p", 0, 0), piece("q", 400, 0), piece("r", 0, 400));
  const [p, q, r] = ["p-body", "q-body", "r-body"].map((id) => thing(all, id));
  const middle = ({ box }) => [box.x + box.width / 2, box.y + box.height / 2];
  const { start, end } = joining(p, "right", q, middle(q));
  assert.deepEqual(start, portOf(p, "right"));
  assert.deepEqual(end, portOf(q, "left"));
  assert.deepEqual(joining(p, "top", q, middle(q)), { start: portOf(p, "top"), end: portOf(q, "left") });
  assert.deepEqual(joining(p, "bottom", r, middle(r)).end, portOf(r, "top"));
  assert.deepEqual(joining(r, "top", p, middle(p)).end, portOf(p, "bottom"));
});
test("a second arrow between two pieces has a lane of its own, and begins in the middle of any other side", () => {
  const all = board(piece("p", 0, 0), piece("q", 400, 0));
  const [p, q] = ["p-body", "q-body"].map((id) => thing(all, id));
  const at = [q.box.x + 40, q.box.y + 40];
  assert.deepEqual(joining(p, "right", q, at, 0.3), { start: portOf(p, "right", 0.3), end: portOf(q, "left", 0.3) });
  assert.deepEqual(joining(p, "top", q, at, 0.3), { start: portOf(p, "top"), end: portOf(q, "left", 0.3) });
});
test("where another arrow between the same two pieces is already, an end takes the lane", () => {
  const all = board(piece("p", 0, 0), piece("q", 400, 0), piece("r", 800, 0));
  const [p, q] = ["p-body", "q-body"].map((id) => thing(all, id));
  // Beside the name of q, which is taken up to the lower end of its icon.
  const at = [q.box.x + 1, q.box.y + 66];
  const made = (id, { start, end }) => ({ ...arrow(id, start.id, end.id), startBinding: { elementId: start.id, fixedPoint: start.fixedPoint }, endBinding: { elementId: end.id, fixedPoint: end.fixedPoint } });
  const first = joining(p, "top", q, at, 0.5, all);
  near(first.start.at, [p.box.x + p.box.width / 2, p.box.y - 5]);
  near(first.end.at, [q.box.x - 5, q.box.y + PIECE.icon]);
  const second = joining(p, "top", q, at, 0.3, [...all, made("a", first)]);
  assert.deepEqual(second, { start: portOf(p, "top", 0.3), end: portOf(q, "left", 0.3) });
  assert.deepEqual(joining(q, "left", p, [p.box.x + 24, p.box.y - 1], 0.3, [...all, made("a", first)]).start, portOf(q, "left", 0.3), "also one that goes back");
  // Let go of elsewhere it stays there, and what is no arrow between these two is not in its way.
  near(joining(p, "top", q, [q.box.x + 1, q.box.y + 10], 0.3, [...all, made("a", first)]).end.at, [q.box.x - 5, q.box.y + 10]);
  assert.deepEqual(joining(p, "top", q, at, 0.3, [...all, { ...made("a", first), isDeleted: true }]), first);
  assert.deepEqual(joining(p, "top", q, at, 0.3, [...all, { ...made("a", first), startBinding: { elementId: "r-body", fixedPoint: [0.5, -0.1] } }]), first);
});
test("let go of on a side, it ends there", () => {
  const all = board(piece("p", 0, 0), group("g", 400, 0, 300, 200));
  const [p, g] = ["p-body", "g-group"].map((id) => thing(all, id));
  assert.deepEqual(joining(p, "right", g, [550, 100]).end, portOf(g, "left"));
  near(joining(p, "right", g, [475, 2]).end.at, [475, -5]);
  near(joining(p, "right", g, [698, 150]).end.at, [705, 150]);
});
test("an arrow without right angles meets the part of a shape that is nearest", () => {
  const all = [...drawn("cylinder", "c", 0, 0), shape("s", 400, 0, 100, 100)];
  const [c, s] = ["c-1", "s"].map((id) => thing(all, id));
  const { start, end } = joiningStraight(c, "bottom", s, [450, 50]);
  assert.deepEqual([start.id, start.at], ["c-1", [60, 35]]);
  assert.deepEqual(end, portOf(s, "left"));
  assert.deepEqual(joiningStraight(s, "left", c, [60, 100]).end.at, [125, 15]);
  assert.deepEqual(joiningStraight(s, "top", c, [60, 100]).start, portOf(s, "top"));
});

// --- Round the whole of a shape ----------------------------------------------------------------------------------------

// --- An arrow of another type ------------------------------------------------------------------------------------------

/** An arrow without right angles between two places, held by these. */
const straight = (id, [from, [x1, y1]], [to, [x2, y2]], focus = 0.2) => ({
  ...arrow(id, from, to), x: x1, y: y1, width: Math.abs(x2 - x1), height: Math.abs(y2 - y1), points: [[0, 0], [x2 - x1, y2 - y1]], elbowed: false,
  startBinding: from && { elementId: from, focus, gap: 5 }, endBinding: to && { elementId: to, focus, gap: 5 },
});
const elbow = (id, start, end) => ({ ...straight(id, [start.id, start.at], [end.id, end.at]), elbowed: true, startBinding: { elementId: start.id, fixedPoint: start.fixedPoint }, endBinding: { elementId: end.id, fixedPoint: end.fixedPoint } });

test("an arrow that gets right angles goes to the sides of two pieces that face each other", () => {
  const all = board(piece("p", 0, 0), piece("q", 400, 200));
  const [p, q] = ["p-body", "q-body"].map((id) => thing(all, id));
  // As a hand draws it, from the middle of one to the middle of the other.
  const line = straight("a", ["p-body", [80, 60]], ["q-body", [395, 210]]);
  assert.deepEqual(squared(line, [...all, line]), { start: portOf(p, "right"), end: portOf(q, "left") });
  assert.deepEqual(squared(line, [...all, line], 0.3), { start: portOf(p, "right", 0.3), end: portOf(q, "left", 0.3) }, "in its lane");
});
test("it keeps the side that it has from an arrow button", () => {
  const all = board(piece("p", 0, 0), piece("q", 400, 200), drawn("cylinder", "c", 0, 500));
  const [p, q, c] = ["p-body", "q-body", "c-1"].map((id) => thing(all, id));
  for (const [from, to] of [[p, q], [c, q], [q, c]])
    for (const side of ALL) {
      const { start, end } = joiningStraight(from, side, to, [to.box.x + to.box.width / 2, to.box.y + to.box.height / 2]);
      const line = straight("a", [start.id, start.at], [end.id, end.at]);
      const ends = squared(line, [...all, line]);
      near(ends.start.at, portOf(from, side).at);
      near(ends.end.at, joining(from, side, to, [to.box.x + to.box.width / 2, to.box.y + to.box.height / 2]).end.at);
      // And back.
      const bent = elbow("a", ends.start, ends.end);
      const back = straightened(bent, [...all, bent]);
      near(back.start.at, start.at);
      near(back.end.at, end.at);
      assert.deepEqual([back.start.id, back.end.id], [start.id, end.id]);
    }
});
test("on a group and on what is drawn by hand it stays where it was aimed, and goes to the middle when that was its aim", () => {
  const all = board(group("g", 0, 0, 400, 300), shape("s", 600, 0, 80, 300));
  const [g, s] = ["g-group", "s"].map((id) => thing(all, id));
  const line = straight("a", ["g-group", [405, 60]], ["s", [595, 240]]);
  const { start, end } = squared(line, [...all, line]);
  near(start.at, [405, 60]);
  near(end.at, [595, 240]);
  const aimed = { ...line, startBinding: { elementId: "g-group", focus: 0, gap: 5 }, endBinding: { elementId: "s", focus: 0, gap: 5 } };
  assert.deepEqual(squared(aimed, [...all, aimed]), { start: portOf(g, "right"), end: portOf(s, "left") });
});
test("an end that nothing holds stays loose, and one in the way of another arrow takes the lane", () => {
  const all = board(piece("p", 0, 0), piece("q", 400, 0));
  const [p, q] = ["p-body", "q-body"].map((id) => thing(all, id));
  const loose = straight("a", ["p-body", [80, 40]], [null, [300, 40]]);
  assert.deepEqual(squared(loose, [...all, loose]), { start: portOf(p, "right"), end: undefined });
  const other = elbow("b", portOf(p, "top"), portOf(q, "top"));
  const { start, end } = joiningStraight(p, "top", q, [q.box.x, q.box.y - 1]);
  const line = straight("a", [start.id, start.at], [end.id, end.at]);
  assert.deepEqual(squared(line, [...all, other, line], 0.3).start, portOf(p, "top", 0.3));
});
test("an arrow from a thing to itself keeps both its places, and one to nothing that BOB knows has none", () => {
  const all = board(piece("p", 0, 0));
  const { x, y, width } = thing(all, "p-body").box;
  const line = straight("a", ["p-body", [x + width + 5, y + 10]], ["p-body", [x + width / 2, y - 5]]);
  const { start, end } = squared(line, [...all, line]);
  near(start.at, [x + width + 5, y + 10]);
  near(end.at, [x + width / 2, y - 5]);
  assert.equal(squared({ ...line, endBinding: { elementId: "gone", focus: 0, gap: 1 } }, all), null);
});
test("an arrow that loses its right angles keeps its places, and aims at the middle of a piece where it was at that of its icon", () => {
  const all = board(piece("p", 0, 0), piece("q", 400, 200));
  const [p, q] = ["p-body", "q-body"].map((id) => thing(all, id));
  const middle = elbow("a", portOf(p, "right"), portOf(q, "left"));
  const plain = straightened(middle, [...all, middle]);
  assert.deepEqual(plain, { start: portOf(p, "right", 0.5, false), end: portOf(q, "left", 0.5, false) });
  const lane = elbow("a", portOf(p, "right", 0.3), portOf(q, "left", 0.3));
  const { start, end } = straightened(lane, [...all, lane]);
  near(start.at, portOf(p, "right", 0.3).at);
  near(end.at, portOf(q, "left", 0.3).at);
});

test("an arrow held far off a part goes by the whole shape", () => {
  const cylinder = drawn("cylinder", "c", 100, 100);
  const held = (side, more = {}) => {
    const { id, fixedPoint } = portOf(thingsOn(cylinder)[0], side);
    const line = arrow("a", id, null, more);
    return { ...line, startBinding: { ...line.startBinding, fixedPoint } };
  };
  const whole = { x: 100, y: 100, width: 120, height: 140, angle: 0 };
  assert.deepEqual(wholeAround(held("bottom"), "start", cylinder), { on: "c-1", whole, at: [160, 245], fixedPoint: [0.5, 145 / 140] });
  assert.deepEqual(wholeAround(held("right"), "start", cylinder), { on: "c-1", whole, at: [225, 170], fixedPoint: [125 / 120, 0.5] });
  assert.equal(wholeAround(held("top"), "start", cylinder), undefined, "there the part has the outline of the whole");
  assert.equal(wholeAround(held("bottom"), "end", cylinder), undefined, "a free end");
});
test("no other arrow does, however it was drawn", () => {
  const cylinder = drawn("cylinder", "c", 100, 100);
  const at = (fixedPoint, all = cylinder) => {
    const line = arrow("a", "c-1", null);
    return wholeAround({ ...line, startBinding: { ...line.startBinding, fixedPoint } }, "start", all);
  };
  assert.equal(at([1.04, 0.5]), undefined, "beside the part");
  assert.equal(at([0.5, 1.17]), undefined, "right under it");
  assert.equal(at([-0.1, 1.6]), undefined, "a little off it, where the hand let go");
  assert.equal(at([0.5, 145 / 30], cylinder.map((e) => ({ ...e, groupIds: [] }))), undefined, "in what is no shape any more");
  assert.equal(at([0.5, 145 / 30], [{ ...shape("c-1", 100, 100, 120, 30) }]), undefined, "on a shape of one part");
});

test("an end that goes a tiny bit further off is still at the middle of its side", () => {
  const all = [shape("s", 100, 200, 80, 60), ...drawn("cylinder", "c", 300, 100)];
  const moved = (id, side) => {
    const on = thing(all, id);
    const port = portOf(on, side);
    const line = arrow("a", null, port.id);
    return [on, port, furtherOff({ ...line, endBinding: { ...line.endBinding, fixedPoint: port.fixedPoint } }, "end", all)];
  };
  for (const [side, dx, dy] of [["top", 0, -1], ["right", 1, 0], ["bottom", 0, 1], ["left", -1, 0]]) {
    for (const id of ["s", "c-1"]) {
      const [on, { at }, share] = moved(id, side);
      const part = on.holds[0];
      const off = [part.x + share[0] * part.width - at[0], part.y + share[1] * part.height - at[1]];
      // Excalidraw takes an end for one at its place up to 0.01.
      near(off.map((by) => by * 200), [dx, dy]);
    }
  }
  assert.equal(furtherOff(arrow("a", null, null), "end", all), undefined, "a free end");
});

/** The shares of an arrow that something holds at its start, before a move and while it goes on. */
const looser = (on, fixedPoint, more = {}) => {
  const line = arrow("a", on.id, null, more);
  const all = [on, { ...line, startBinding: { ...line.startBinding, fixedPoint } }];
  const before = structuredClone(all);
  const [[, held] = []] = loosened(all);
  assert.deepEqual(all, before, "nothing is changed in place");
  return held?.startBinding.fixedPoint;
};
const isShare = (now, wanted) => now.forEach((share, n) => assert.ok(Math.abs(share - wanted[n]) < 1e-9, `${now} is not ${wanted}`));

test("while things move every end lies four thousandths further off what holds it", () => {
  const s = shape("s", 100, 200, 80, 50);
  isShare(looser(s, [0.5, -0.1]), [0.5, -5.004 / 50]);
  isShare(looser(s, [85 / 80, 0.3]), [85.004 / 80, 0.3]);
  isShare(looser(s, [0.5, 145 / 50]), [0.5, 145.004 / 50]);
  isShare(looser({ ...s, angle: Math.PI / 2 }, [0.5, -0.1]), [0.5, -5.004 / 50]);
  isShare(looser(s, [0.5001, -5.005 / 50]), [0.5001, -5.009 / 50]);
  isShare(looser(s, [0.4, 0.6]), [0.4, 0.6]);
});
test("one that is nearer than Excalidraw draws it goes to where it is drawn, and a bit further", () => {
  const s = shape("s", 100, 200, 80, 50);
  isShare(looser(s, [0.5, -2.5 / 50]), [0.5, -5.004 / 50]);
  // Beside a corner that may be round, or a circle, that is not known: it keeps its place, but for the bit.
  isShare(looser(s, [0.05, -4 / 50]), [0.05, -4.004 / 50]);
  isShare(looser({ ...s, type: "ellipse" }, [0.3, -1 / 50]), [0.3, -1.004 / 50]);
  isShare(looser({ ...s, type: "ellipse" }, [0.5, -2.5 / 50]), [0.5, -5.004 / 50]);
});
test("no two places of ends become one, or one of them would come back to the other's", () => {
  const s = shape("s", 100, 200, 80, 50);
  const places = [0.001, 1, 2.5, 4.999, 5, 5.001, 5.005, 5.01, 120].flatMap((off) => [[0.5, -off / 50], [0.5, 1 + off / 50], [-off / 80, 0.5], [1 + off / 80, 0.5]]);
  assert.equal(new Set(places.map((place) => String(looser(s, place)))).size, places.length);
});
test("only the ends of right-angle arrows do that Excalidraw leads anew", () => {
  const s = shape("s", 100, 200, 80, 50);
  assert.equal(looser(s, [0.5, -0.1], { elbowed: false }), undefined);
  assert.equal(looser(s, [0.5, -0.1], { isDeleted: true }), undefined);
  assert.equal(looser(s, [0.5, -0.1], { fixedSegments: [{ index: 2, start: [0, 0], end: [0, 9] }] }), undefined, "its way is kept");
  assert.deepEqual(loosened([s, arrow("a", null, null), arrow("b", "gone", null)]), []);
  const both = [s, shape("t", 400, 200, 80, 50), arrow("a", "s", "t")];
  assert.deepEqual(loosened(both).map(([e, held]) => [e.id, Object.keys(held)]), [["a", ["startBinding", "endBinding"]]]);
});

test("after the move an arrow is held where it was, and its line goes to there", () => {
  const s = shape("s", 100, 200, 80, 50);
  /** The arrow after a move, with its line from a place on the board, up, to the right and down. */
  const back = (on, fixedPoint, [x, y], more = {}) => {
    const [line, before] = [arrow("a", on.id, null, { x, y, points: [[0, 0], [0, -40], [100, -40], [100, 0]] }), fixedPoint];
    const now = looser(on, before);
    const { startBinding, ...rest } = tightened({ ...line, startBinding: { ...line.startBinding, fixedPoint: now }, ...more }, new Map([[String(now), before]]), new Map([[on.id, on]]));
    assert.deepEqual(startBinding, { ...line.startBinding, fixedPoint: before });
    return rest;
  };
  const { x, y, width, height, points } = back(s, [0.5, -0.1], [140, 194.996]);
  near([x, y, width, height].map((n) => n * 100), [14000, 19500, 10000, 4000.4]);
  near(points.flat().map((n) => n * 100), [0, 0, 0, -4000.4, 10000, -4000.4, 10000, -0.4]);
  assert.deepEqual(back(s, [0.5, -0.1], [140, 195]), {}, "Excalidraw has not led it");
  near([back(s, [0.5, -2.5 / 50], [140, 194.996]).y * 100], [19500], "one that is nearer than that is drawn 5 off");
  // Turned by a quarter its top looks to the right.
  near([back({ ...s, angle: Math.PI / 2 }, [0.5, -0.1], [170.004, 225]).x * 100], [17000]);
  assert.equal(tightened(arrow("a", "s", null), new Map(), new Map([["s", s]])), undefined, "none of its ends was further off");
});
test("for a flip the line goes off along with the ends, and all comes back", () => {
  const [s, t] = [shape("s", 100, 200, 80, 50), shape("t", 200, 200, 80, 50)];
  const [at, places] = [new Map([["s", s], ["t", t]]), [[0.5, -0.1], [0.5, 1.1]]];
  const line = arrow("a", "s", "t", { x: 140, y: 195, width: 100, height: 60, points: [[0, 0], [0, -40], [100, -40], [100, 60]] });
  const before = { ...line, startBinding: { ...line.startBinding, fixedPoint: places[0] }, endBinding: { ...line.endBinding, fixedPoint: places[1] } };
  const further = places.map((place, n) => looser([s, t][n], place));
  const off = { ...before, ...tightened(before, new Map(places.map((place, n) => [String(place), further[n]])), at) };
  assert.deepEqual([off.startBinding.fixedPoint, off.endBinding.fixedPoint], further);
  near([off.y, off.points.at(-1)[1], off.height].map((n) => n * 100), [19499.6, 6000.8, 10000.4]);
  const now = { ...off, ...tightened(off, new Map(further.map((place, n) => [String(place), places[n]])), at) };
  assert.deepEqual([now.startBinding, now.endBinding], [before.startBinding, before.endBinding]);
  near([now.y, ...now.points.flat()].map((n) => n * 100), [before.y, ...before.points.flat()].map((n) => n * 100));
});

test("an end that the eraser let go of comes back to the outline of the shape, when an undo brings that back", () => {
  const cylinder = drawn("cylinder", "c", 100, 100);
  // Excalidraw frees the end, and the ellipse still lists the arrow.
  const freed = (x, y) => [
    ...cylinder.map((e) => (e.id === "c-1" ? { ...e, boundElements: [{ id: "a", type: "arrow" }] } : e)),
    arrow("a", null, null, { x, y, width: 100, height: 60, points: [[0, 0], [0, 60], [100, 60]] }),
  ];
  const back = by(fixed(freed(160, 245)), "a");
  assert.equal(back.startBinding?.elementId, "c-1");
  near(back.startBinding.fixedPoint, [0.5, 145 / 30]);
  assert.equal(by(fixed(freed(160, 275)), "a").startBinding ?? null, null, "one that was pulled off stays free");
  assert.equal(by(fixed(freed(190, 245)), "a").startBinding ?? null, null, "and so does one that no button made");
});
test("something flat has no buttons, because no place along it can be kept as a share", () => {
  for (const [width, height] of [[100, 0], [0, 100]]) {
    const [flat] = thingsOn([shape("f", 0, 0, width, height)]);
    assert.equal(flat.holds.length, 0, `${width} by ${height}`);
    assert.equal(shownFor(flat, undefined), undefined);
  }
});

// --- Beside arrows -----------------------------------------------------------------------------------------------------

test("the one arrow or line that is selected has its handles on the board", () => {
  const words = { ...shape("w", 0, 0, 40, 20), type: "text", containerId: "a" };
  const way = (id, points, more = {}) => {
    const [xs, ys] = [0, 1].map((axis) => points.map((p) => p[axis]));
    return { ...arrow(id, null, null), x: 100, y: 200, points, width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys), ...more };
  };
  const all = [
    way("a", [[0, 0], [60, 0], [60, 3], [160, 3]]), words, way("b", [[0, 0], [100, 0]], { elbowed: false }), way("l", [[0, 0], [30, 0]], { type: "line", elbowed: undefined }),
    way("bent", [[0, 0], [80, 40], [160, 0]], { elbowed: false }), way("fast", [[0, 0], [100, 0]], { locked: true }), shape("s", 300, 0, 80, 60), ...drawn("annotation", "n", 500, 0),
  ];
  const at = (ids, zoom = 1) => handlesOf(new Set(ids), all, zoom).map((mark) => mark.at);
  // The corners of a right-angle arrow have none, and a stretch of less than 5 px on the screen has none in its middle.
  assert.deepEqual(at(["a"]), [[100, 200], [260, 203], [130, 200], [210, 203]]);
  assert.deepEqual(at(["a"], 2).length, 5, "the short stretch is long enough there");
  assert.deepEqual(at(["a", "w"]), at(["a"]), "with its words");
  assert.deepEqual(at(["b"]), [[100, 200], [200, 200], [150, 200]]);
  assert.deepEqual(at(["l"]), [[100, 200], [130, 200]], "a line of less than 40 px has no place to bend it");
  assert.deepEqual(at(["l"], 2).at(-1), [115, 200]);
  // With a bend it has a frame too, to stretch and to turn it.
  assert.deepEqual(at(["bent"]), [[100, 200], [180, 240], [260, 200], [88, 188], [272, 188], [88, 252], [272, 252], [180, 172]]);
  assert.deepEqual(at(["bent"], 2).at(-1), [180, 186], "as far off on the screen");
  for (const ids of [[], ["s"], ["a", "b"], ["a", "s"], ["fast"], all.filter((e) => e.id.startsWith("n-")).map((e) => e.id)]) assert.deepEqual(at(ids), [], ids.join());
});
test("while an arrow is selected only a button that would cover an end or a handle of it is left out", () => {
  const all = board(piece("p", 0, 0), piece("q", 400, 0), piece("r", 0, 400));
  const [p, q] = ["p-body", "q-body"].map((id) => thing(all, id));
  const { start, end } = joining(p, "right", q, [q.box.x + 20, q.box.y + 20]);
  const between = (from, to) => ({ ...arrow("a", "p-body", "q-body"), x: from[0], y: from[1], width: to[0] - from[0], height: 0, points: [[0, 0], [to[0] - from[0], 0]] });
  const sides = (line, id, zoom = 1) => buttonsOn(thing(all, id), thingsOn(all), { ...AT_100, zoom }, 0, handlesOf(new Set(["a"]), [...all, line], zoom)).map(({ side }) => side).join(" ");
  const drawnNow = between(start.at, end.at);
  for (const id of ["p-body", "q-body"]) for (const zoom of [0.5, 1, 1.5, 2]) assert.equal(sides(drawnNow, id, zoom), ALL.join(" "), `${id} at ${zoom}: a second arrow can be drawn`);
  assert.equal(sides(drawnNow, "p-body", 4), "top bottom left", "so near the end lies under it");
  // The place to bend it lies where the button would.
  const middleAt = start.at[0] + 21;
  assert.equal(sides(between([middleAt - 40, start.at[1]], [middleAt + 40, start.at[1]]), "p-body"), "top bottom left");
});
test("a button that would cover the loose end of an arrow is left out", () => {
  const at = (x, y, more = {}) => ({ ...arrow("a", null, "s"), x, y, width: 100, height: 0, points: [[0, 0], [100, 0]], ...more });
  const [box, far] = [shape("t", 0, 0, 80, 60), shape("s", 400, 0, 80, 60)];
  const sides = (line, view = {}) => {
    const all = [box, far, line];
    return buttonsOn(thing(all, "t"), thingsOn(all), { scrollX: 0, scrollY: 0, zoom: 1, ...view }, 0, looseEnds(all)).map(({ side }) => side).join(" ");
  };
  assert.equal(sides(at(106, 30)), "top bottom left", "in the middle of the right one");
  assert.equal(sides(at(120, 34)), "top bottom left", "under its edge");
  assert.equal(sides(at(126, 30)), "top right bottom left", "beside it");
  assert.equal(sides(at(106, 30, { startBinding: { elementId: "s", focus: 0, gap: 5 } })), "top right bottom left", "an end that is attached");
  assert.equal(sides(at(106, 30, { startBinding: { elementId: "gone", focus: 0, gap: 5 } })), "top bottom left", "to something that is not there");
  assert.equal(sides(at(93, 30), { zoom: 2 }), "top bottom left", "and it goes by the screen");
  assert.equal(sides(at(106, 30, { isDeleted: true })), "top right bottom left");
});
test("a thing lies where all of it is drawn, by any one of its elements", () => {
  const mark = { groupIds: ["s-parts"], customData: { bob: { v: 1, role: "shape", owner: "s", shape: "list" } } };
  const line = { ...arrow("a", null, null), x: 300, y: 50, width: 200, height: 80, points: [[0, 0], [-200, 0], [-200, 80]] };
  const all = [...board(piece("p", 50, 80), group("g", 0, 0, 400, 300), shape("s-1", 600, 300, 160, 32, mark), shape("s-2", 600, 332, 160, 30, mark)), line];
  assert.deepEqual(placeOf("p-body", all), { x: 74, y: 80, width: 48, height: 72 });
  assert.deepEqual(placeOf("g-group", all), { x: 0, y: 0, width: 400, height: 300 });
  for (const id of ["s-1", "s-2"]) assert.deepEqual(placeOf(id, all), { x: 600, y: 300, width: 160, height: 62 });
  // An arrow begins at x and y, and can lead to the left from there.
  assert.deepEqual(placeOf("a", all), { x: 100, y: 50, width: 200, height: 80 });
  assert.equal(placeOf("gone", all), null);
  assert.equal(placeOf("p-body", all.map((e) => ({ ...e, isDeleted: true }))), null);
});
