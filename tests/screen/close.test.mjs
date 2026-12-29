// Pieces so close that the ends of an arrow between them had passed each other. In these tests a line is 16 high.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crossesItsPieces, overrun } from "../../src/pieces/follow.ts";
import { AROUND, arrow, board, by, fixed, group, piece, shape, whole } from "./help/elements.mjs";

const named = (all, owner, label) => structuredClone(all).map((e) => (e.id === `${owner}-body` ? { ...e, customData: { bob: { ...e.customData.bob, label } } } : e));
/** A piece as boards had it before: every body 96 by 104, with its corner at (x, y). */
const old = (owner, x, y, label = "Cache") => {
  const parts = named(fixed(piece(owner, x, y)), owner, label);
  Object.assign(by(parts, `${owner}-body`), { x, y, width: 96, height: 104 });
  return parts;
};
/** A right-angle arrow through these points of the board. */
const way = (from, to, through, all, more = {}) => {
  const [x, y] = through[0];
  const hold = (owner, [px, py]) => {
    const body = by(all, `${owner}-body`);
    return { elementId: body.id, fixedPoint: [(px - body.x) / body.width, (py - body.y) / body.height], focus: 0, gap: 0 };
  };
  const local = through.map(([px, py]) => [px - x, py - y]);
  const span = (axis) => Math.max(...local.map((p) => p[axis])) - Math.min(...local.map((p) => p[axis]));
  return arrow("a", null, null, { x, y, points: local, width: span(0), height: span(1), startBinding: hold(from, through[0]), endBinding: hold(to, through.at(-1)), ...more });
};
const points = (all) => by(all, "a").points.map(([x, y]) => [by(all, "a").x + x, by(all, "a").y + y]);
const goes = (all, wanted, why) => {
  const is = points(all);
  assert.ok(is.length === wanted.length && is.flat().every((n, at) => Math.abs(n - wanted.flat()[at]) < 0.02), `${why ?? ""} ${is.join(" ")} is not ${wanted.join(" ")}`);
  whole(all, AROUND);
};
const turned = (way, isBack) => (isBack ? [...way].reverse() : way);

test("a loop that the larger frames made necessary is gone when they shrink: Lucas's board", () => {
  const all = [...old("service", 572, 198, "Service"), ...old("worker", 573, 308, "Worker")];
  const [x, y] = [620.9679122892999, 306.9992792587539];
  const loop = [[0, 0], [0, 42], [2, 42], [2.041687710700103, -45.999279258753916], [0.0416877107001028, -45.999279258753916], [0.0416877107001028, -3.9992792587539157]];
  const now = fixed(board(all, way("service", "worker", loop.map(([dx, dy]) => [x + dx, y + dy]), all)));
  goes(now, [[620.504, 275], [620.504, 303]], "straight down");
  assert.equal(crossesItsPieces(by(now, "a"), now), false);
});

test("the same from below, from the left and from the right, and with a step where they do not stand in line", () => {
  for (const isBack of [false, true]) {
    const [from, to] = isBack ? ["q", "p"] : ["p", "q"];
    for (const [off, straight] of [[0, true], [30, false], [80, false]]) {
      const below = [...old("p", 0, 0), ...old("q", off, 110)];
      const [ax, bx] = [48, 48 + off];
      const down = [[ax, 109], [ax, 151], [ax + off / 2 + 2, 151], [ax + off / 2 + 2, 63], [bx, 63], [bx, 105]];
      goes(
        fixed(board(below, way(from, to, turned(down, isBack), below))),
        turned(straight ? [[ax, 77], [ax, 105]] : [[ax, 77], [ax, 91], [bx, 91], [bx, 105]], isBack),
        `below, ${off} off, ${isBack}`,
      );
      const beside = [...old("p", 0, 0), ...old("q", 102, off)];
      const [ay, by_] = [52, 52 + off];
      const across = [[101, ay], [143, ay], [143, ay + off / 2 + 2], [55, ay + off / 2 + 2], [55, by_], [97, by_]];
      goes(
        fixed(board(beside, way(from, to, turned(across, isBack), beside))),
        turned(straight ? [[77, 24], [121, 24]] : [[77, 24], [99, 24], [99, 24 + off], [121, 24 + off]], isBack),
        `beside, ${off} off, ${isBack}`,
      );
    }
  }
});

test("a loop is gone too when a name gets shorter by a line, and when it lay through a piece though the ends had room", () => {
  const all = [...fixed(named(piece("p", 0, 0), "p", "Redirect service")), ...fixed(piece("q", 0, 96))];
  const loop = [[48, 93], [48, 135], [50, 135], [50, 49], [48, 49], [48, 91]];
  goes(fixed(named(fixed(board(all, way("p", "q", loop, all))), "p", "Cache")), [[48, 77], [48, 91]], "one line less");

  const apart = [...old("p", 0, 0), ...old("q", 30, 130)];
  const long = [[48, 109], [48, 151], [63, 151], [63, 83], [78, 83], [78, 125]];
  goes(fixed(board(apart, way("p", "q", long, apart))), [[48, 77], [48, 101], [78, 101], [78, 125]], "16 between the ends before");
});

test("a way round that leads somewhere stays, and so does a loop that was made by hand", () => {
  // From the top of the one to the top of the other there is no end ahead.
  const all = [...old("p", 0, 0), ...old("q", 110, 0)];
  goes(fixed(board(all, way("p", "q", [[48, -5], [48, -47], [158, -47], [158, -5]], all))), [[48, -5], [48, -47], [158, -47], [158, -5]]);
  // Far enough around both pieces, although the end is ahead: Excalidraw leads some that way, and it is in nobody's way.
  const wide = [...old("p", 0, 0), ...old("q", 200, 130)];
  const round = fixed(board(wide, way("p", "q", [[48, 109], [48, 119], [148, 119], [148, 115], [248, 115], [248, 125]], wide)));
  assert.equal(points(round).length, 6);
  const close = [...old("p", 0, 0), ...old("q", 0, 110)];
  const loop = [[48, 109], [48, 151], [130, 151], [130, 63], [48, 63], [48, 105]];
  const local = ([x, y]) => [x - 48, y - 109];
  const bent = fixed(board(close, way("p", "q", loop, close, { fixedSegments: [{ index: 3, start: local(loop[2]), end: local(loop[3]) }] })));
  assert.equal(points(bent)[2][0], 130);
  assert.equal(by(bent, "a").fixedSegments.length, 1);
});

test("a way that lies through one of its two pieces is known, for Excalidraw to lead it", () => {
  const all = [...fixed(piece("p", 0, 0)), ...fixed(piece("q", 0, 120))];
  const now = fixed(board(all, way("p", "q", [[48, 77], [48, 115]], all)));
  assert.equal(crossesItsPieces(by(now, "a"), now), false);
  // 2 between them: the ends lie in each other's piece.
  const close = [...fixed(piece("p", 0, 0)), ...fixed(piece("q", 0, 90))];
  const long = fixed(named(fixed(board(close, way("p", "q", [[48, 77], [48, 85]], close))), "p", "Redirect service"));
  whole(long, AROUND);
  assert.equal(crossesItsPieces(by(long, "a"), long), true);
  assert.equal(crossesItsPieces({ ...by(long, "a"), fixedSegments: [{ index: 2 }] }, long), false, "one that was bent by hand stays with BOB");
  assert.equal(crossesItsPieces({ ...by(long, "a"), elbowed: false }, long), false);
});

/** Two things below each other, 200 apart and their right sides at `x` and `x2`, and an arrow round at the right with its stretch put at `out`. */
const bentAt = (out, x = 72, x2 = 72, { of = (id, right, y) => shape(`${id}-body`, right - 48, y, 48, 72), more = {} } = {}) => {
  const [ends, stretch] = [[[x + 5, 24], [x2 + 5, 224]], [[out, 24], [out, 224]]];
  const local = ([px, py]) => [px - ends[0][0], py - 24];
  const a = arrow("a", "p-body", "q-body", { x: ends[0][0], y: 24, points: [ends[0], ...stretch, ends[1]].map(local), fixedSegments: [{ index: 2, start: local(stretch[0]), end: local(stretch[1]) }], ...more });
  return board(of("p", x, 0), of("q", x2, 200), a);
};
const lost = (before, after) => overrun(before, after).map(({ id }) => id).join();

test("a stretch that stays at its place is overrun when a thing that the arrow is attached to is moved across it", () => {
  const was = bentAt(150);
  assert.equal(lost(was, bentAt(150, 212)), "a", "the upper one, by 140");
  assert.equal(lost(was, bentAt(150, 72, 212)), "a", "the lower one");
  assert.equal(lost(was, bentAt(150, 212, 212)), "a", "both");
  assert.equal(lost(was, bentAt(150, -68)), "", "away from it");
  assert.equal(lost(was, bentAt(150, 130)), "", "not as far as that");
  // The arrow would come to its end out of the piece, with nothing but the head to be seen.
  assert.equal(lost(was, bentAt(150, 147)), "a", "between the piece and the end beside it");
  assert.equal(lost(was, bentAt(150, 212, 72, { more: { fixedSegments: null } })), "", "one without such a stretch Excalidraw leads anew itself");
  assert.equal(lost(was, bentAt(150, 212, 72, { more: { isDeleted: true } })), "");
  assert.equal(lost(was.slice(0, 2), bentAt(150, 212)), "", "one that was not there before");
});

test("one that lay through it before stays, and so does one that a hand puts there now", () => {
  const through = bentAt(50);
  assert.equal(lost(through, bentAt(50, 100)), "");
  assert.equal(lost(through, bentAt(50, 72, 100)), "");
  // Nothing but the stretch is elsewhere, but for a hair that Excalidraw moves the ends by.
  assert.equal(lost(bentAt(150), bentAt(50)), "");
  assert.equal(lost(bentAt(150), bentAt(50, 72.01)), "");
});

test("the same for all that an arrow can be attached to: a drawn box, a group, and a shape of several parts as a whole", () => {
  const box = (id, right, y) => shape(`${id}-body`, right - 48, y, 48, 72);
  const frame = (id, right, y) => group(id, right - 160, y, 160, 120).map((e) => (e.id === `${id}-group` ? { ...e, id: `${id}-body` } : e));
  const parts = (id, right, y) => {
    const bob = { v: 1, role: "shape", owner: id, shape: "cylinder" };
    return [shape(`${id}-body`, right - 48, y, 48, 20, { groupIds: [id], customData: { bob } }), shape(`${id}-rest`, right - 48, y + 20, 48, 52, { groupIds: [id], customData: { bob } })];
  };
  for (const of of [box, frame, parts]) {
    assert.equal(lost(bentAt(150, 72, 72, { of }), bentAt(150, 212, 72, { of })), "a", of.name);
    assert.equal(lost(bentAt(150, 72, 72, { of }), bentAt(150, 100, 72, { of })), "", of.name);
  }
});
