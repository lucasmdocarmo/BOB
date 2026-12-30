// Where the ends of an ordinary arrow go when what they are attached to has moved: as Excalidraw 0.18.1 brings them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { aimed, gapFor, reaimed } from "../../src/pieces/aim.ts";
import { shape } from "./help/elements.mjs";

const near = (found, wanted, why) => found.forEach((n, at) => assert.ok(Math.abs(n - wanted[at]) < 0.01, `${why ?? ""} ${found} and not ${wanted}`));
const on = (elementId, focus = 0, gap = 5) => ({ elementId, focus, gap });
const between = (points, startBinding, endBinding) => ({ ...shape("a", points[0][0], points[0][1], 0, 0), type: "arrow", points: points.map(([x, y]) => [x - points[0][0], y - points[0][1]]), startBinding, endBinding });

test("an end lies beside the outline of what it goes to", () => {
  const at = (type, from, more) => aimed(from, shape("s", 100, 100, 80, 40, { type, ...more }), on("s"));
  near(at("rectangle", [0, 120]), [95, 120]);
  near(at("rectangle", [140, 400]), [140, 145]);
  near(at("ellipse", [0, 120]), [95, 120]);
  near(at("diamond", [140, 0]), [140, 95]);
  // On the way to a corner the three differ: 45 by 25 with the gap, seen from far along the diagonal.
  near(at("rectangle", [140 - 450, 120 - 250]), [95, 95], "rectangle");
  near(at("ellipse", [140 - 450, 120 - 250]), [140 - 45 / Math.SQRT2, 120 - 25 / Math.SQRT2], "ellipse");
  near(at("diamond", [140 - 450, 120 - 250]), [140 - 22.5, 120 - 12.5], "diamond");
});

test("an end goes to a shape as it is turned", () => {
  near(aimed([140, 0], shape("s", 100, 100, 80, 40, { angle: Math.PI / 2 }), on("s")), [140, 75]);
});

test("an arrow that was aimed beside the middle stays beside it", () => {
  const s = shape("s", 0, 0, 100, 100);
  // Half way to the corner that lies on the right of who comes from there, or on the left.
  const [right, left] = [aimed([-200, 50], s, on("s", 0.5)), aimed([-200, 50], s, on("s", -0.5))];
  assert.equal(Math.round(right[0]), -5);
  assert.ok(Math.abs(right[1] - 50) > 5 && Math.sign(right[1] - 50) === -Math.sign(left[1] - 50));
});

test("from inside the end lies on what it is aimed at", () => {
  for (const type of ["rectangle", "diamond"]) {
    const s = shape("s", 0, 0, 100, 100, { type });
    near(aimed([30, 60], s, on("s")), [50, 50], type);
    // Half way from the middle to a corner, as from outside.
    const [x, y] = aimed([52, 50], s, on("s", 0.5));
    assert.equal(Math.abs(x - 50) + Math.abs(y - 50), type === "diamond" ? 25 : 50, type);
  }
  // The gap counts as inside, and right beside it no more.
  near(aimed([-4, 50], shape("s", 0, 0, 100, 100), on("s")), [50, 50]);
  near(aimed([-6, 50], shape("s", 0, 0, 100, 100), on("s")), [-5, 50]);
  assert.equal(aimed([50, 50], shape("s", 0, 0, 100, 100), on("s")), null, "from the very point there is no way");
});

test("from inside an ellipse the end lies on its outline, at the nearer of the two places on the line", () => {
  // Excalidraw cuts an ellipse with the whole line, and so finds a place behind the start too.
  const s = shape("s", 0, 0, 100, 100, { type: "ellipse" });
  near(aimed([30, 50], s, on("s")), [-5, 50], "behind it");
  near(aimed([50, 62], s, on("s")), [50, 105], "from below the middle");
  // What it is aimed at lies in front of the start, and the outline is nearer behind that than ahead.
  near(aimed([52, 50], s, on("s", 0.5)).map((n, at) => Math.hypot(n - 50, aimed([52, 50], s, on("s", 0.5))[1 - at] - 50)), [55, 55], "on the outline");
  assert.equal(aimed([50, 50], s, on("s")), null);
  // Two of them, 2 px apart: neither end has gone to a middle.
  const [a, b] = [shape("a", 0, 0, 80, 60, { type: "ellipse" }), shape("b", 0, 62, 80, 60, { type: "ellipse" })];
  const [start, end] = reaimed(between([[85, 30], [295, 92]], on("a"), on("b")), { start: { on: a, was: a }, end: { on: b, was: { ...b, x: 300 } } });
  near(start, [40, 65]);
  near(end, [40, 57]);
});

test("an arrow of two points goes from the one middle to the other", () => {
  const [a, b] = [shape("a", 0, 0, 80, 40), shape("b", 0, 300, 80, 40)];
  const old = between([[85, 20], [295, 20]], on("a"), on("b"));
  const [start, end] = reaimed(old, { start: { on: a, was: a }, end: { on: b, was: { ...b, x: 300, y: 0 } } });
  near(start, [40, 45]);
  near(end, [40, 295]);
});

test("the corners of an ordinary arrow stay, and its ends are aimed at them", () => {
  const old = between([[85, 20], [200, 20], [200, 200]], on("a"), null);
  const points = reaimed(old, { start: { on: shape("a", 0, 100, 80, 40), was: shape("a", 0, 0, 80, 40) } });
  assert.equal(points.length, 3);
  near(points.flat(), [80, 95, 200, 20, 200, 200]);
});

test("where things lie on each other both ends lie on what they are aimed at", () => {
  const [a, b] = [shape("a", 0, 0, 80, 80), shape("b", 10, 10, 80, 80)];
  const old = between([[85, 40], [205, 50]], on("a"), on("b"));
  near(reaimed(old, { start: { on: a, was: a }, end: { on: b, was: { ...b, x: b.x + 200 } } }).flat(), [40, 40, 50, 50]);
});

test("near each other the two ends find each other on every shape", () => {
  const thing = (id, type, y) => shape(id, 0, y, 80, 60, { type });
  for (const one of ["rectangle", "ellipse", "diamond"]) for (const other of ["rectangle", "ellipse", "diamond"]) for (const apart of [-20, -4, 2, 6, 12, 40]) {
    const [a, b] = [thing("a", one, 0), thing("b", other, 60 + apart)];
    const old = between([[85, 30], [295, 90 + apart]], on("a"), on("b"));
    const [start, end] = reaimed(old, { start: { on: a, was: a }, end: { on: b, was: { ...b, x: 300 } } });
    near(aimed(end, a, old.startBinding), start, `${one} over ${other}, ${apart} apart, the start:`);
    near(aimed(start, b, old.endBinding), end, `${one} over ${other}, ${apart} apart, the end:`);
  }
});

test("each end is judged from where the other one lies, so that Excalidraw leaves both there", () => {
  // From far above each other to right on each other, by way of a few pixels between them, where only one end has room beside its
  // outline. Not for every focus: with some, of about one pair in 300 so near each other, Excalidraw's own rule goes back and forth.
  for (const focus of [0, 0.3]) for (let y = 0; y <= 160; y += 4) {
    const held = { start: { on: shape("a", 0, 0, 80, 60), was: shape("a", 0, 0, 80, 60) }, end: { on: shape("b", 0, y, 80, 60), was: shape("b", 300, y, 80, 60) } };
    const old = between([[85, 30], [295, y + 30]], on("a", focus), on("b", -focus));
    if (y === 0 && focus === 0) continue; // the same middle twice
    const [start, end] = reaimed(old, held);
    near(aimed(end, held.start.on, old.startBinding), start, `${focus} ${y}, the start:`);
    near(aimed(start, held.end.on, old.endBinding), end, `${focus} ${y}, the end:`);
  }
});

test("an end that is aimed at the very point it is seen from goes along with its own", () => {
  const [a, b] = [shape("a", 0, 0, 80, 80), shape("b", 0, 0, 80, 80)];
  const [start] = reaimed(between([[85, 40], [205, 40]], on("a"), on("b")), { start: { on: a, was: { ...a, y: -10 } }, end: { on: b, was: { ...b, x: 200 } } });
  near(start, [85, 50]);
});

test("an end at something of another size, that is seen from the very point it is aimed at, keeps its side", () => {
  const [was, on] = [shape("a", 0, 0, 80, 80), shape("a", 0, 0, 80, 40)];
  const b = shape("b", 0, 0, 80, 40);
  const [start] = reaimed(between([[85, 40], [205, 20]], { elementId: "a", focus: 0, gap: 5 }, { elementId: "b", focus: 0, gap: 5 }), { start: { on, was }, end: { on: b, was: b } });
  near(start, [85, 20]);
});

test("at a box with round corners the sides are nearer than the gap, as Excalidraw has them", () => {
  // Read off its canvas: it moves each side by the gap towards the corner.
  const s = shape("s", 280, 120, 180, 160, { roundness: { type: 3 } });
  near(aimed([900, 200], s, on("s")), [463.7262, 200], "right");
  near(aimed([370, 900], s, on("s")), [370, 283.334], "bottom");
  assert.equal(gapFor([465, 200], shape("s", 280, 120, 180, 160), 5), 5, "with sharp corners it is the distance");
  for (const at of [[465, 200], [370, 285], [275, 190], [380, 108]]) {
    const gap = gapFor(at, s, Math.max(280 - at[0], at[0] - 460, 120 - at[1], at[1] - 280));
    near(aimed([at[0] + (at[0] - 370) * 4, at[1] + (at[1] - 200) * 4], s, { elementId: "s", focus: 0, gap }), at, `the gap that puts it at ${at}`);
  }
  assert.deepEqual([[463, 123], [450, 200], [460, 200]].map((at) => gapFor(at, s, 3)), [3, 3, 3], "at a corner, inside and on the outline it is left as it was");
});
