// The frame of a piece fits what shows of it. In these tests a letter is 7 wide and a line 16 high.
import { test } from "node:test";
import assert from "node:assert/strict";
import { aimed } from "../../src/pieces/aim.ts";
import { tip } from "../../src/pieces/bob.ts";
import { wrongs } from "../../src/pieces/check.ts";
import { contentsOf } from "../../src/pieces/nesting.ts";
import { tidy } from "../../src/pieces/tidy.ts";
import { AROUND, arrow, board, by, fixed, group, piece, shape, whole } from "./help/elements.mjs";

/** A piece as boards had it before: every body 96 by 104, with its corner at (x, y). */
function old(owner, x, y, label = "Cache") {
  const parts = named(fixed(piece(owner, x, y)), owner, label);
  Object.assign(by(parts, `${owner}-body`), { x, y, width: 96, height: 104 });
  return parts;
}
/** The same board with another name on one piece. */
const named = (all, owner, label) =>
  fixed(structuredClone(all).map((e) => (e.id === `${owner}-body` ? { ...e, customData: { bob: { ...e.customData.bob, label } } } : e)));
const boxOf = (all, id) => ["x", "y", "width", "height"].map((field) => by(all, id)[field]);
const near = (one, two, why) => assert.ok(one.length === two.length && one.every((value, n) => Math.abs(value - two[n]) < 0.02), `${why ?? ""} ${one} is not ${two}`);
const points = (a) => a.points.map(([x, y]) => [a.x + x, a.y + y]);

/** A right-angle arrow through these points of the board, between two bodies. */
function way(id, from, to, through, all, more = {}) {
  const [x, y] = through[0];
  const hold = (owner, [px, py]) => {
    const body = owner && by(all, `${owner}-body`);
    return body ? { elementId: body.id, fixedPoint: [(px - body.x) / body.width, (py - body.y) / body.height], focus: 0, gap: 0 } : null;
  };
  const local = through.map(([px, py]) => [px - x, py - y]);
  const span = (axis) => Math.max(...local.map((p) => p[axis])) - Math.min(...local.map((p) => p[axis]));
  return arrow(id, null, null, { x, y, points: local, width: span(0), height: span(1), startBinding: hold(from, through[0]), endBinding: hold(to, through.at(-1)), ...more });
}
const isSquare = (a) => a.points.every(([x, y], n) => n === 0 || x === a.points[n - 1][0] || y === a.points[n - 1][1]);

const NAMES = {
  "one line": ["Cache", [24, 0, 48, 72]],
  "two lines": ["Redirect service", [20, 0, 56, 88]],
  "three lines": ["Orders that wait for payment", [9, 0, 78, 104]],
  "wider than 96": ["Infrastructure", [-1, 0, 98, 72]],
  "a word that is cut": ["Internationalisation", [-12, 0, 120, 72]],
  "none, which is called Piece": ["  ", [24, 0, 48, 72]],
};
for (const [what, [label, box]] of Object.entries(NAMES)) {
  test(`a body is as large as what shows, and the icon stays: ${what}`, () => {
    for (const all of [old("p", 0, 0, label), named(piece("p", 0, 0), "p", label)]) {
      const now = fixed(all);
      assert.deepEqual(boxOf(now, "p-body"), box);
      assert.deepEqual(boxOf(now, "p-icon"), [24, 0, 48, 48]);
      const caption = by(now, "p-caption");
      assert.deepEqual([caption.x + caption.width / 2, caption.y], [48, 56]);
      assert.equal(caption.y + caption.height, box[1] + box[3], "nothing is left below the name");
      whole(now, AROUND);
    }
  });
}

test("a name there and back gives the same board, and another technology leaves the icon where it is", () => {
  const all = fixed([...piece("p", 0, 0), ...piece("q", 320, 0)]);
  const before = fixed(board(structuredClone(all), way("a", "p", "q", [[77, 24], [339, 24]], all)));
  whole(before, AROUND);
  const long = named(before, "p", "Orders that wait for payment");
  whole(long, AROUND);
  assert.deepEqual(boxOf(long, "p-body"), [9, 0, 78, 104]);
  near(points(by(long, "a"))[0], [92, 24], "only the side has moved");
  const back = named(long, "p", "Cache");
  for (const e of before) near(boxOf(back, e.id), boxOf(before, e.id), e.id);
  near(points(by(back, "a")).flat(), points(by(before, "a")).flat(), "the arrow");

  const redis = structuredClone(before);
  Object.assign(by(redis, "p-body").customData.bob, { catalogue: "redis", label: "Redis for the sessions" });
  const now = fixed(redis);
  assert.deepEqual([by(now, "p-icon").fileId, ...boxOf(now, "p-icon")], ["icon-redis", 24, 0, 48, 48]);
  whole(now, AROUND);
});

/** A piece in the middle and one on each side of it, all of the old size, with an arrow to or from each. */
function cross(label = "Cache", from = true) {
  const all = [...old("c", 300, 300, label), ...old("left", 0, 300), ...old("right", 600, 300), ...old("top", 300, 0), ...old("under", 300, 600)];
  const lines = {
    left: [[295, 352], [101, 352]],
    right: [[401, 352], [595, 352]],
    top: [[348, 295], [348, 109]],
    under: [[348, 409], [348, 595]],
  };
  const arrows = Object.entries(lines).map(([to, line]) => (from ? way(`to-${to}`, "c", to, line, all) : way(`to-${to}`, to, "c", [...line].reverse(), all)));
  return board(all, arrows);
}
test("the arrows on all four sides of a piece of the old size go to its new edges", () => {
  for (const from of [true, false]) {
    for (const what of ["one line", "two lines", "three lines", "wider than 96"]) {
      const [label, size] = NAMES[what];
      const now = fixed(cross(label, from));
      whole(now, AROUND);
      const [x, y, width, height] = boxOf(now, "c-body");
      assert.deepEqual([x, y, width, height], [size[0] + 300, 300, size[2], size[3]]);
      // They met the old body 52 below its top, in the middle of the icon and the name. Now that is the middle of the icon.
      const wanted = { left: [x - 5, y + 24], right: [x + width + 5, y + 24], top: [x + width / 2, y - 5], under: [x + width / 2, y + height + 5] };
      for (const [side, at] of Object.entries(wanted)) {
        const a = by(now, `to-${side}`);
        const end = from ? "start" : "end";
        const { x: px, y: py } = tip(a, end);
        near([px, py], at, `${label}, ${side}`);
        const { elementId, fixedPoint } = a[`${end}Binding`];
        assert.equal(elementId, "c-body");
        near([x + fixedPoint[0] * width, y + fixedPoint[1] * height], at, `${label}, ${side}, as Excalidraw keeps it`);
        assert.ok(isSquare(a), `${label}, ${side}: ${JSON.stringify(a.points)}`);
        assert.equal(a.points.length, 2, `${label}, ${side}: straight as it was`);
      }
    }
  }
});

test("a lane on an old body becomes the same lane on the icon, and an arrow with corners keeps them", () => {
  const all = [...old("p", 0, 0), ...old("q", 400, 200)];
  const [p, q] = [104 * 0.3, 200 + 104 * 0.3];
  const now = fixed(board(all, way("a", "p", "q", [[101, p], [230, p], [230, q], [395, q]], all), way("b", "p", "q", [[101, 52], [448, 52], [448, 195]], all)));
  whole(now, AROUND);
  const [a, b] = [by(now, "a"), by(now, "b")];
  // The step of an arrow stays where Excalidraw puts it: as far on as the two ends went, taken together.
  near(points(a).flat(), [77, 14.4, 230, 14.4, 230, 214.4, 419, 214.4]);
  near([a.startBinding.fixedPoint[1], a.endBinding.fixedPoint[1]], [0.2, 0.2], "as shares of the 72 that a body is high now");
  near(points(b).flat(), [77, 24, 448, 24, 448, 195]);
});

test("an arrow that was bent by hand keeps its bends while its ends can reach them", () => {
  const all = [...old("p", 0, 0), ...old("q", 400, 200)];
  const through = [[101, 52], [150, 52], [150, 252], [395, 252]];
  const bent = way("a", "p", "q", through, all, { fixedSegments: [{ index: 2, start: [49, 0], end: [49, 200] }], startIsSpecial: false, endIsSpecial: false });
  const now = fixed(board(all, bent));
  whole(now, AROUND);
  const a = by(now, "a");
  near(points(a).flat(), [77, 24, 150, 24, 150, 224, 419, 224]);
  assert.equal(a.fixedSegments.length, 1);
  assert.deepEqual([a.fixedSegments[0].index, a.fixedSegments[0].start, a.fixedSegments[0].end], [2, a.points[1], a.points[2]]);
});

/** An arrow whose middle stretch was put by hand, which is what Excalidraw notes in `fixedSegments`. */
const bentAt = (id, from, to, through, all) => {
  const [[x, y], second, third] = through;
  const local = ([px, py]) => [px - x, py - y];
  return way(id, from, to, through, all, { fixedSegments: [{ index: 2, start: local(second), end: local(third) }], startIsSpecial: false, endIsSpecial: false });
};
/** That the bend is still one made by hand, and the points are these. */
const isBentAt = (all, wanted, why) => {
  const a = by(all, "a");
  near(points(a).flat(), wanted.flat(), why);
  assert.equal(a.fixedSegments?.length, 1, `${why}: the bend is kept`);
  assert.deepEqual([a.fixedSegments[0].index, a.fixedSegments[0].start, a.fixedSegments[0].end], [2, a.points[1], a.points[2]], why);
  assert.ok(isSquare(a), why);
  whole(all, AROUND);
};

test("a bend made by hand goes along to just outside a wider name, and is still one made by hand", () => {
  const all = [...fixed(piece("p", 0, 0)), ...fixed(piece("q", 400, 200))];
  const line = (start, bend, end = 419) => [[start, 24], [bend, 24], [bend, 224], [end, 224]];
  for (const isBack of [false, true]) {
    const turned = (through) => (isBack ? [...through].reverse() : through);
    const [from, to] = isBack ? ["q", "p"] : ["p", "q"];
    const board1 = (bend) => fixed(board(structuredClone(all), bentAt("a", from, to, turned(line(77, bend)), all)));
    // 13 from the end, as it was. One that was further off stays 20 off, which is room for an arrowhead.
    for (const [bend, wanted] of [[90, 115], [97, 122], [110, 122], [123, 123], [300, 300]]) {
      const wide = named(board1(bend), "p", "Infrastructure");
      isBentAt(wide, turned(line(102, wanted)), `a bend at ${bend}, ${isBack ? "to" : "from"} the piece`);
      isBentAt(named(wide, "p", "Cache"), turned(line(77, wanted)), `a bend at ${bend}, and the old name again`);
    }
  }
});

test("a stretch made by hand that is a hair askew goes along whole", () => {
  const all = [...fixed(piece("p", 0, 0)), ...fixed(piece("q", 400, 200))];
  for (const askew of [0.05, -0.05, 0.9]) {
    const line = [[77, 24], [90, 24], [90 + askew, 224], [419, 224]];
    for (const isBack of [false, true]) {
      const [from, to, through] = isBack ? ["q", "p", [...line].reverse()] : ["p", "q", line];
      const wide = named(fixed(board(structuredClone(all), bentAt("a", from, to, through, all))), "p", "Infrastructure");
      const wanted = isBack ? 115 + askew : 115;
      const now = points(by(wide, "a"));
      assert.ok(isSquare(by(wide, "a")), `${askew}, ${isBack ? "to" : "from"} the piece: ${now.join(" ")}`);
      assert.ok(Math.abs(now[1][0] - wanted) < 1 && by(wide, "a").fixedSegments?.length === 1, `${now[1][0]}`);
    }
  }
});

test("a bend made by hand under a name goes down with it", () => {
  const all = [...fixed(piece("p", 0, 0)), ...fixed(piece("q", 200, 300))];
  const one = fixed(board(structuredClone(all), bentAt("a", "p", "q", [[48, 77], [48, 90], [248, 90], [248, 295]], all)));
  isBentAt(named(one, "p", "Orders that wait for payment"), [[48, 109], [48, 122], [248, 122], [248, 295]], "three lines");
});

test("an old board with a name wider than 96 keeps its bends too", () => {
  const all = [...old("p", 0, 0, "Internationalisation"), ...old("q", 400, 200)];
  const now = fixed(board(all, bentAt("a", "p", "q", [[101, 52], [108, 52], [108, 252], [395, 252]], all)));
  assert.deepEqual(boxOf(now, "p-body"), [-12, 0, 120, 72]);
  isBentAt(now, [[113, 24], [120, 24], [120, 224], [419, 224]], "as far off as it was");
  assert.deepEqual(tidy(now, AROUND), { fixes: [], order: null });
});

test("a bend made by hand between two pieces that come close stays between them, and is let go of when nothing is between", () => {
  const between = (x) => {
    const all = [...fixed(piece("p", 0, 0)), ...fixed(piece("q", x - 24, 200))];
    const line = [[77, 24], [90, 24], [90, 224], [x - 5, 224]];
    return named(fixed(board(structuredClone(all), bentAt("a", "p", "q", line, all))), "p", "Infrastructure");
  };
  isBentAt(between(123), [[102, 24], [110, 24], [110, 224], [118, 224]], "16 between the two ends");
  const none = between(106);
  whole(none, AROUND);
  assert.equal(by(none, "a").fixedSegments, null);
  assert.ok(isSquare(by(none, "a")), JSON.stringify(points(by(none, "a"))));
});

test("an arrow between two pieces in a row stays straight and at its height, whatever they are called", () => {
  // The five lanes, and the two ends of the icon's side.
  for (const y of [24, 14.4, 33.6, 7.2, 40.8, 0, 48]) {
    const all = fixed([...piece("p", 0, 0), ...piece("q", 320, 0)]);
    let now = fixed(board(structuredClone(all), way("a", "p", "q", [[77, y], [339, y]], all)));
    for (const [owner, what] of [["p", "two lines"], ["q", "three lines"], ["p", "wider than 96"], ["q", "one line"], ["p", "three lines"], ["p", "one line"]]) {
      now = named(now, owner, NAMES[what][0]);
      whole(now, AROUND);
      const [p, q] = [by(now, "p-body"), by(now, "q-body")];
      near(points(by(now, "a")).flat(), [p.x + p.width + 5, y, q.x - 5, y], `${owner} with ${what}`);
    }
  }
});

test("an old arrow that ended beside the name of a piece ends beside its icon", () => {
  const all = [...old("p", 0, 0, "Redirect service"), ...old("q", 400, 0)];
  const now = fixed(board(all, way("a", "p", "q", [[101, 104], [250, 104], [250, 78], [395, 78]], all)));
  whole(now, AROUND);
  near(points(by(now, "a")).flat(), [81, 48, 252, 48, 252, 36, 419, 36]);
});

test("an arrow of one stretch gets a step when its ends are no longer in line, and is straight again after that", () => {
  // Along the top and the bottom a lane is a share of the whole width, and one name can be wider than the other.
  const all = fixed([...piece("p", 0, 0), ...piece("q", 0, 300)]);
  const one = fixed(board(structuredClone(all), way("a", "p", "q", [[38.4, 77], [38.4, 295]], all)));
  assert.equal(by(one, "a").points.length, 2);
  const two = named(one, "p", "Infrastructure");
  near(points(by(two, "a")).flat(), [28.4, 77, 28.4, 186, 38.4, 186, 38.4, 295]);
  whole(two, AROUND);
  const both = named(two, "q", "Infrastructure");
  near(points(by(both, "a")).flat(), [28.4, 77, 28.4, 295]);
  whole(both, AROUND);
});

test("a right-angle arrow that is aslant by a hair does not get more so", () => {
  // Excalidraw leaves out a stretch of less than a pixel, and what is left is that much askew.
  const all = [...old("p", 0, 0), ...old("q", 0, 300, "Infrastructure")];
  const now = fixed(board(all, way("a", "p", "q", [[48.5, 109], [48, 295]], all)));
  assert.ok(isSquare(by(now, "a")), JSON.stringify(by(now, "a").points));
  const aside = [...old("p", 0, 0), ...old("q", -101.5, 300)];
  const beside = fixed(board(aside, way("a", "p", "q", [[-5, 50], [-0.5, 340]], aside)));
  assert.ok(isSquare(by(beside, "a")), JSON.stringify(by(beside, "a").points));
  const round = [...old("p", 100, 100), ...old("q", 280, 0)];
  const cornered = fixed(board(round, way("a", "p", "q", [[201, 152], [201.4, 52], [275, 52]], round)));
  assert.ok(isSquare(by(cornered, "a")), JSON.stringify(by(cornered, "a").points));
});

test("an arrow around two pieces stays as far out as it was", () => {
  // Out of the lower side of the one and into the lower side of the other, 40 below both.
  const all = [...old("p", 0, 0, "Orders that wait for payment"), ...old("q", 300, 0, "Orders that wait for payment")];
  const now = fixed(board(all, way("a", "p", "q", [[48, 109], [48, 144], [348, 144], [348, 109]], all)));
  const less = named(named(now, "p", "Cache"), "q", "Cache");
  near(points(by(less, "a")).flat(), [48, 77, 48, 112, 348, 112, 348, 77]);
  whole(less, AROUND);
});

test("an ordinary arrow ends as far off as before, on its way to where it aims", () => {
  for (const more of [{ elbowed: false }, { elbowed: false, roundness: { type: 2 } }]) {
    const all = [...old("p", 0, 0), shape("s", 400, 0, 100, 104, { type: "ellipse" })];
    const a = way("a", "p", null, [[106, 52], [390, 52]], all, { ...more, startBinding: { elementId: "p-body", focus: 0, gap: 10 }, endBinding: { elementId: "s", focus: 0, gap: 10 } });
    const now = fixed(board(all, a));
    whole(now, AROUND);
    const { x, y } = tip(by(now, "a"), "start");
    assert.equal(x, 82, "10 from the new edge at 72");
    const end = tip(by(now, "a"), "end");
    near([y], [36 + ((end.y - 36) * 34) / (end.x - 48)], "on its way from the other end to the middle");
    near([end.x, end.y], aimed([x, y], by(now, "s"), { focus: 0, gap: 10 }), "and the other end aims from there");
    assert.deepEqual(by(now, "a").startBinding, { elementId: "p-body", focus: 0, gap: 10 });
  }
});

test("the two ends of a straight arrow aim from each other, as Excalidraw has them after its next undo", () => {
  // Whichever of the two bodies gets its size first, and also when the thing at the other end has its size already.
  const [p, q] = [old("p", 0, 0), old("q", 300, 300, "Redirect service")];
  const s = shape("s", 302, 300, 92, 88);
  const onLine = ([x, y], [ax, ay], [bx, by]) => near([ay + ((x - ax) * (by - ay)) / (bx - ax)], [y], `at ${x} on the way from middle to middle`);
  for (const all of [[...p, ...q], [...q, ...p], [...p, s]]) {
    const to = all.includes(s) ? s : by(all, "q-body");
    const a = way("a", "p", null, [[101, 102], [295, 298]], all, { elbowed: false, startBinding: { elementId: "p-body", focus: 0, gap: 5 }, endBinding: { elementId: to.id, focus: 0, gap: 5 } });
    const now = fixed(board(structuredClone(all), a));
    whole(now, AROUND);
    const bodies = [by(now, "p-body"), by(now, to.id)];
    const [one, two] = bodies.map((e) => [e.x + e.width / 2, e.y + e.height / 2]);
    const off = ([x, y], e, [cx, cy]) => Math.max(Math.abs(x - cx) - e.width / 2, Math.abs(y - cy) - e.height / 2);
    const [from, end] = points(by(now, "a"));
    onLine(from, one, two);
    onLine(end, one, two);
    near([off(from, bodies[0], one), off(end, bodies[1], two)], [5, 5]);
  }
});

test("the far end of a straight arrow is right on every shape, so that an undo leaves it there", () => {
  for (const [type, angle] of [["ellipse", 0], ["diamond", 0], ["rectangle", 0.6]]) for (const focus of [0, 0.4]) {
    const s = shape("s", 302, 200, 120, 80, { type, angle });
    const all = [...old("p", 0, 0), s];
    const [startBinding, endBinding] = [{ elementId: "p-body", focus, gap: 5 }, { elementId: "s", focus: -focus, gap: 5 }];
    const now = fixed(board(all, way("a", "p", null, [[101, 102], [295, 230]], all, { elbowed: false, startBinding, endBinding })));
    whole(now, AROUND);
    const [from, end] = points(by(now, "a"));
    near(aimed(end, by(now, "p-body"), startBinding), from, `${type} ${focus}, the start:`);
    near(aimed(from, by(now, "s"), endBinding), end, `${type} ${focus}, the end:`);
  }
});

test("a straight arrow from a piece to itself keeps its two sides", () => {
  const all = old("p", 0, 0);
  const a = way("a", "p", "p", [[-5, 20], [101, 80]], all, { elbowed: false, startBinding: { elementId: "p-body", focus: 0.1, gap: 5 }, endBinding: { elementId: "p-body", focus: 0.1, gap: 5 } });
  const now = fixed(board(all, a));
  near(points(by(now, "a")).flat(), [19, (20 / 104) * 72, 77, (80 / 104) * 72]);
});

test("an ordinary arrow that aims beside the middle still does", () => {
  // Excalidraw's focus: the corner of a box as large as this share of the body, on the one or the other hand.
  // Seen from right on the line of that corner Excalidraw takes the far one, so it is a hair inside.
  for (const [focus, y] of [[0.5, 53.99], [-0.5, 18.01]]) {
    const all = [...old("p", 0, 0)];
    const from = [1000, y];
    const a = way("a", null, "p", [from, [101, 52]], all, { elbowed: false, endBinding: { elementId: "p-body", focus, gap: 5 } });
    const now = fixed(board(all, a));
    whole(now, AROUND);
    near([tip(by(now, "a"), "end").x, tip(by(now, "a"), "end").y], [77, y], `${focus}`);
  }
});

test("the words on an arrow stay on its middle", () => {
  const all = [...old("p", 0, 0), ...old("q", 320, 0, "Infrastructure")];
  const words = shape("w", 190, 40, 36, 24, { type: "text", containerId: "a", text: "asks" });
  const a = way("a", "p", "q", [[101, 52], [315, 52]], all);
  a.boundElements = [{ id: "w", type: "text" }];
  const now = fixed(board(all, a, words));
  const [from, to] = points(by(now, "a"));
  near([from[0], to[0]], [77, 314]);
  near([by(now, "w").x + 18, by(now, "w").y + 12], [(77 + 314) / 2, 24]);
  whole(now, AROUND);
});

test("a piece cannot be stretched, and its arrow comes back with it", () => {
  const all = fixed([...piece("p", 0, 0), ...piece("q", 320, 0)]);
  const right = fixed(board(structuredClone(all), way("a", "p", "q", [[77, 24], [339, 24]], all)));
  const pulled = structuredClone(right);
  Object.assign(by(pulled, "p-body"), { x: 0, width: 96, height: 300 });
  // Excalidraw keeps the end at a third of the height.
  Object.assign(by(pulled, "a"), way("a", "p", "q", [[101, 100], [220, 100], [220, 24], [339, 24]], pulled, { boundElements: [] }));
  const now = fixed(pulled);
  for (const e of right) near(boxOf(now, e.id), boxOf(right, e.id), e.id);
  whole(now, AROUND);
});

test("one tidying is enough, whatever the name and whatever is missing", () => {
  for (const [label, size] of Object.values(NAMES)) {
    for (const gone of [null, "p-caption", "p-icon"]) {
      const all = structuredClone(cross()).filter((e) => e.id !== gone);
      by(all, "c-body").customData.bob.label = label;
      for (const board of [all, all.map((e) => (e.id === "c-caption" ? { ...e, fontSize: 30, width: 300, height: 70 } : e)), all.filter((e) => e.id !== "c-caption")]) {
        const once = fixed(board);
        assert.deepEqual(tidy(once, AROUND), { fixes: [], order: null });
        assert.deepEqual(boxOf(once, "c-body").slice(1), [300, ...size.slice(2)]);
      }
    }
  }
});

test("a name decides neither which group holds a piece nor whether it is a copy", () => {
  // At each edge of the group, with the middle of the icon just inside or just outside.
  for (const [y, isIn] of [[-23, true], [-25, false], [275, true], [277, false]]) {
    for (const label of ["Cache", "Orders that wait for payment", "Infrastructure"]) {
      const all = named([...group("g", 0, 0, 400, 300), ...piece("p", 100, y)], "p", label);
      assert.equal(contentsOf("g-group", all).has("p-body"), isIn, `${label} at ${y}`);
    }
  }
});

test("one bad measurement does not stay", () => {
  const right = fixed(board(...piece("p", 0, 0), ...group("g", 200, 0, 300, 200), way("a", "p", null, [[77, 24], [200, 24]], piece("p", 0, 0))));
  const renamed = structuredClone(right);
  by(renamed, "p-body").customData.bob.label = "Redirect service";
  by(renamed, "g-group").customData.bob.label = "Orders";
  const wanted = fixed(renamed);
  for (const bad of [0, NaN, undefined, -1]) {
    const torn = fixed(renamed, { ...AROUND, measure: () => ({ width: bad, height: bad }) });
    for (const id of ["p-body", "p-icon", "p-caption", "g-tag", "g-title", "a"]) assert.ok(boxOf(torn, id).every(Number.isFinite), `${id} after ${bad}: ${boxOf(torn, id)}`);
    assert.equal(by(torn, "p-caption").text, "Redirect\nservice", "the new name shows");
    assert.ok(wrongs(torn, AROUND).some((words) => words.includes("p-caption")), "and that something is wrong is said");
    const again = fixed(torn);
    for (const e of wanted) near(boxOf(again, e.id), boxOf(wanted, e.id), `${e.id} after ${bad}`);
    near(points(by(again, "a")).flat(), points(by(wanted, "a")).flat(), `the arrow after ${bad}`);
    whole(again, AROUND);
  }
});

test("a caption and a title without a size are measured again", () => {
  const right = fixed(board(...piece("p", 0, 0), ...group("g", 200, 0, 300, 200)));
  for (const id of ["p-caption", "g-title"]) {
    for (const size of [{ width: 0, height: 0 }, { width: 0 }, { height: 0 }, { width: NaN }, { width: null, height: null }]) {
      const all = structuredClone(right);
      Object.assign(by(all, id), size);
      assert.ok(wrongs(all, AROUND).some((words) => words.includes(id)), `${id} with ${JSON.stringify(size)}`);
      const now = fixed(all);
      for (const e of right) near(boxOf(now, e.id), boxOf(right, e.id), `${e.id}, ${id} with ${JSON.stringify(size)}`);
    }
  }
});

test("a body without a size gets one, and its arrow keeps its way", () => {
  const all = fixed([...piece("p", 0, 0), ...piece("q", 320, 0)]);
  const right = fixed(board(structuredClone(all), way("a", "p", "q", [[77, 24], [339, 24]], all)));
  for (const size of [{ width: 0, height: 0 }, { width: 0 }, { height: 0 }, { width: -48, height: -72 }]) {
    const flat = structuredClone(right);
    Object.assign(by(flat, "p-body"), size);
    const now = fixed(flat);
    assert.deepEqual(boxOf(now, "p-body").slice(1), [0, 48, 72], JSON.stringify(size));
    near(points(by(now, "a")).flat(), [77, 24, 339, 24], JSON.stringify(size));
  }
});

test("a body that does not fit is said in words", () => {
  const all = board(piece("p", 0, 0));
  Object.assign(by(all, "p-body"), { x: 0, width: 96, height: 104 });
  assert.ok(wrongs(all, AROUND).some((words) => words === "p-body does not fit what shows"), wrongs(all, AROUND).join("; "));
  assert.deepEqual(wrongs(fixed(all), AROUND), []);
});
