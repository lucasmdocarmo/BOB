// At the left and the right of a piece an arrow has its place along the icon, and not along the icon and the name.
// In these tests a letter is 7 wide and a line 16 high, so a body is 72, 88 or 104 high.
import { test } from "node:test";
import assert from "node:assert/strict";
import { OFF, besideOf, landOn, sideOf, toFacing } from "../../src/pieces/attach.ts";
import { LANES, lane } from "../../src/pieces/lanes.ts";
import { arrow, by, fixed, group, piece, shape } from "./help/elements.mjs";

/** A piece with the corner of its icon at (x, y), and this name. */
function called(owner, x, y, label = "Cache") {
  const parts = piece(owner, x - 24, y);
  by(parts, `${owner}-body`).customData.bob.label = label;
  return fixed(parts);
}
const NAMES = ["Cache", "Redirect service", "Orders that wait for payment", "Infrastructure"];
/** The place on the board that is these shares of a body. */
const spot = (all, id, [x, y]) => {
  const on = by(all, id);
  return [on.x + x * on.width, on.y + y * on.height];
};
const near = (one, two, why) => assert.ok(one.length === two.length && one.every((value, n) => Math.abs(value - two[n]) < 0.01), `${why ?? ""} ${one} is not ${two}`);
/** An arrow from p to q as Excalidraw leaves it when it is drawn from icon to icon: with both ends at the middle of the top. */
const drawn = (all, more = {}) => {
  const top = (id) => ({ elementId: id, fixedPoint: [0.5001, -OFF / by(all, id).height] });
  return { ...arrow("x", "p-body", "q-body"), startBinding: top("p-body"), endBinding: top("q-body"), ...more };
};

test("pieces whose icons stand in a row get straight arrows, whatever their names and however many", () => {
  for (const one of NAMES) {
    for (const other of NAMES) {
      const all = [...called("p", 0, 300, one), ...called("q", 400, 300, other)];
      const before = [];
      for (const share of LANES) {
        const x = drawn(all, { id: `x${share}` });
        assert.equal(lane(x.id, "p-body", "q-body", [...all, ...before]), share, `${before.length} there already`);
        const { start, end } = toFacing(x, all, share);
        const [p, q] = [by(all, "p-body"), by(all, "q-body")];
        near(spot(all, "p-body", start), [p.x + p.width + OFF, 300 + 48 * share], `${one}, ${share}`);
        near(spot(all, "q-body", end), [q.x - OFF, 300 + 48 * share], `${other}, ${share}`);
        // The next one can be drawn the other way round.
        const [from, to] = [{ ...x.startBinding, fixedPoint: start }, { ...x.endBinding, fixedPoint: end }];
        before.push({ ...x, ...(before.length % 2 ? { startBinding: to, endBinding: from } : { startBinding: from, endBinding: to }) });
      }
      assert.equal(lane("sixth", "p-body", "q-body", [...all, ...before]), 0.5, "a sixth lies on the first");
    }
  }
});

test("at the top and the bottom an arrow still has its place along the whole width", () => {
  const all = [...called("p", 0, 0, "Infrastructure"), ...called("q", 0, 400, "Redirect service")];
  for (const share of LANES) {
    const { start, end } = toFacing(drawn(all), all, share);
    near(start, [share, 1 + OFF / 72]);
    near(end, [share, -OFF / 88]);
  }
});

test("an end let go of beside the left or the right of a piece stays there, on the height of the icon", () => {
  for (const [label, height] of [["Cache", 72], ["Redirect service", 88], ["Orders that wait for payment", 104], ["Infrastructure", 72]]) {
    const all = [...called("p", 0, 0), ...called("q", 400, 0, label)];
    const q = by(all, "q-body");
    assert.equal(q.height, height);
    /** Where an end goes that was let go of so far below the top, `off` from the left side. Excalidraw takes what is near the middle of the side to the middle. */
    const at = (y, off) => {
      const held = Math.abs(y - height / 2) <= 5 ? 0.5001 : y / height;
      const x = drawn(all, { endBinding: { elementId: "q-body", fixedPoint: [-off / q.width, held] } });
      const { end } = toFacing(x, all, 0.5, { start: [24, 24], end: [q.x - off, y] });
      return spot(all, "q-body", end ?? x.endBinding.fixedPoint);
    };
    for (const off of [2, OFF, 14, 30]) {
      for (const [y, wanted] of [[0, 0], [8, 8], [18, 18], [20, 24], [24, 24], [28.5, 24], [30, 30], [33, 33], [36, 36], [41, 41], [44, 44], [48, 48], [52, 48], [60, 48], [height, 48]]) {
        near(at(y, off), [q.x - OFF, wanted], `${label}, let go ${y} below the top and ${off} off`);
      }
    }
  }
});

test("a release at the height of the name belongs to the piece like one on its icon", () => {
  const all = [...called("p", 0, 0), ...called("q", 400, 0, "Orders that wait for payment")];
  for (const y of [10, 50, 60, 90]) {
    const { end } = toFacing(drawn(all), all, 0.5, { start: [24, 60], end: [424, y] });
    near(spot(all, "q-body", end), [by(all, "q-body").x - OFF, 24], `let go ${y} below the top`);
  }
});

test("an end is brought to the icon's height without the pointer's place too, and one that is right stays", () => {
  const all = called("p", 0, 0, "Orders that wait for payment");
  const body = by(all, "p-body");
  const at = (x, y) => besideOf(body, [x, y / 104]);
  const [left, right] = [-OFF / body.width, 1 + OFF / body.width];
  for (const y of [0, 7.2, 14.4, 24, 33.6, 40.8, 48]) for (const x of [left, right]) assert.equal(at(x, y), undefined, `${x}, ${y}`);
  near(at(right, 80), [right, 48 / 104]);
  near(at(left, 26), [left, 24 / 104]);
  // At the top and the bottom nothing is new.
  assert.equal(besideOf(body, [0.9, 1 + OFF / 104]), undefined);
});

test("an end that was caught by the icon or the name goes to the middle of the icon's side", () => {
  for (const label of NAMES) {
    const body = by(called("p", 100, 100, label), "p-body");
    const from = (points, end = "end") => {
      const { x, y, points: to, binding } = landOn({ x: 0, y: 0, points, elbowed: true }, end, body);
      const [px, py] = end === "end" ? to.at(-1) : to[0];
      near([body.x + binding.fixedPoint[0] * body.width, body.y + binding.fixedPoint[1] * body.height], [x + px, y + py], "what Excalidraw keeps");
      return [x + px, y + py];
    };
    const [middle, right, bottom] = [body.x + body.width / 2, body.x + body.width, body.y + body.height];
    near(from([[0, 0], [60, 0], [60, 130], [119, 130]]), [body.x - OFF, 124], label);
    near(from([[153, 160], [300, 160]], "start"), [right + OFF, 124], label);
    near(from([[0, 0], [124, 0], [124, 95]]), [middle, 100 - OFF], label);
    near(from([[124, 153], [124, 400]], "start"), [middle, bottom + OFF], label);
  }
});

test("on a group and on a shape an arrow has its place along the whole side, as before", () => {
  const box = by(group("g", 100, 100, 400, 200), "g-group");
  assert.deepEqual([sideOf(box), sideOf(shape("s", 0, 0, 100, 60)), sideOf(by(piece("p", 0, 0), "p-body"))], [200, 60, 48]);
  const { x, y, points } = landOn({ x: 0, y: 0, points: [[0, 0], [60, 0], [60, 124], [119, 124]], elbowed: true }, "end", box);
  near([x + points.at(-1)[0], y + points.at(-1)[1]], [95, 200]);
  assert.equal(besideOf(box, [-OFF / 400, 0.8]), undefined);
});

test("an arrow from a piece to itself has its end at the icon too", () => {
  const all = called("p", 0, 0, "Redirect service");
  const on = (x, y) => ({ elementId: "p-body", fixedPoint: [x, y] });
  const [right, top] = [1 + OFF / 56, -OFF / 88];
  const made = toFacing({ ...arrow("x", "p-body", "p-body"), startBinding: on(right, 0.5001), endBinding: on(0.5001, top) }, all);
  near(made.start, [right, 24 / 88]);
  assert.equal(made.end, undefined);
});

/** The board with one more arrow between p and q, as Excalidraw holds one that is let go of beside them, and then as BOB puts it. */
const joined = (all, id, start, end, isBack = false) => {
  const held = (on, [x, y]) => ({ elementId: on, fixedPoint: [(x - by(all, on).x) / by(all, on).width, (y - by(all, on).y) / by(all, on).height] });
  const ends = [held("p-body", start), held("q-body", end)];
  const [from, to] = isBack ? ends.reverse() : ends;
  const line = { ...arrow(id, from.elementId, to.elementId), startBinding: from, endBinding: to };
  const at = isBack ? { start: end, end: start } : { start, end };
  const made = toFacing(line, all, lane(id, from.elementId, to.elementId, all), at);
  return [...all, { ...line, startBinding: { ...from, fixedPoint: made.start ?? from.fixedPoint }, endBinding: { ...to, fixedPoint: made.end ?? to.fixedPoint } }];
};
/** How far below the top of p and of q an arrow meets them. */
const heights = (all, id) => {
  const { startBinding, endBinding } = by(all, id);
  const at = (on) => spot(all, on, [startBinding, endBinding].find((e) => e.elementId === on).fixedPoint)[1] - by(all, on).y;
  return [at("p-body"), at("q-body")];
};

test("arrows let go of beside the names of the same two pieces do not lie on each other", () => {
  const start = [...called("p", 0, 0, NAMES[2]), ...called("q", 400, 0, NAMES[2])];
  const [right, left] = [by(start, "p-body").x + by(start, "p-body").width + 9, by(start, "q-body").x - 9];
  for (const isBack of [false, true]) {
    // Beside the names, then beside the upper corners, then beside the middle of the icons.
    for (const [ys, first] of [[[60, 75, 90, 60, 75], 48], [[-3, -4, -5, -3, -4], 0], [[24, 26, 22, 24, 26], 24]]) {
      let all = start;
      for (const [n, y] of ys.entries()) all = joined(all, `a${n}`, [right, y], [left, y], isBack && n % 2 === 1);
      const places = ys.map((_, n) => heights(all, `a${n}`));
      const wanted = [first, ...LANES.map((share) => 48 * share).filter((y) => y !== first)].slice(0, ys.length);
      places.forEach((place, n) => near(place, [wanted[n], wanted[n]], `arrow ${n + 1} at ${ys[n]}, ${isBack ? "every other one drawn back" : "all drawn one way"}`));
    }
  }
});

test("an end gives way only where another arrow between the same two pieces is, to a lane that is free at both of them", () => {
  const start = [...called("p", 0, 0, NAMES[2]), ...called("q", 400, 0, NAMES[2]), ...called("r", 800, 0)];
  const [right, left] = [by(start, "p-body").x + by(start, "p-body").width + 9, by(start, "q-body").x - 9];
  const other = { ...arrow("other", "r-body", "q-body"), endBinding: { elementId: "q-body", fixedPoint: [-OFF / by(start, "q-body").width, 48 / 104] } };
  near(heights(joined([...start, other], "a", [right, 60], [left, 60]), "a"), [48, 48], "one from another piece is not in its way");
  near(heights(joined([...start, { ...arrow("gone", "p-body", "q-body"), ...by(joined(start, "a", [right, 60], [left, 60]), "a"), id: "gone", isDeleted: true }], "a", [right, 60], [left, 60]), "a"), [48, 48], "nor is a deleted one");

  let all = joined(start, "a", [right, 60], [left, 24]);
  near(heights(all, "a"), [48, 24]);
  all = joined(all, "b", [right, 10], [left, 60]);
  near(heights(all, "b"), [10, 48]);
  all = joined(all, "c", [right, 35], [left, 70]);
  near(heights(all, "c"), [35, 14.4], "the middle is free at p alone");
});

test("arrows let go of beyond the corner of a side at the top do not lie on each other either", () => {
  const start = [...called("p", 0, 0), ...called("q", 0, 400)];
  const [p, q] = [by(start, "p-body"), by(start, "q-body")];
  let all = start;
  for (const id of ["a", "b"]) all = joined(all, id, [p.x - 3, p.y + p.height + 9], [q.x - 3, q.y - 9]);
  near(by(all, "a").startBinding.fixedPoint, [0, 1 + OFF / p.height]);
  near(by(all, "b").startBinding.fixedPoint, [0.5, 1 + OFF / p.height]);
  near(by(all, "b").endBinding.fixedPoint, [0.5, -OFF / q.height]);
});
