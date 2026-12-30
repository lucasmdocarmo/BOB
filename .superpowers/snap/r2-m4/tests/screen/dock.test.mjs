// Where the palette stands: at a side of the canvas, or free on it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { START, clickSpot, freeAt, landing, otherSide, readPlace, writePlace } from "../../src/palette/dock.ts";

const canvas = { width: 1000, height: 700 };

test("it stands at the right at first", () => {
  assert.deepEqual(START, { dock: "right" });
});

test("let go of within 40 px of a side it docks there, and further off it stays where it is", () => {
  const at = (left, top = 100) => landing({ left, top }, canvas);
  assert.deepEqual([at(12), at(40), at(-300)], Array(3).fill({ dock: "left" }));
  // Its right edge is 176 px further.
  assert.deepEqual([at(784), at(900), at(2000)], Array(3).fill({ dock: "right" }));
  assert.deepEqual(at(41), { dock: "free", x: 0.041, y: 100 / 700 });
  assert.deepEqual(at(783).dock, "free");
});

test("on a canvas with room for no free place it docks at the nearer side", () => {
  const narrow = { width: 230, height: 700 };
  assert.deepEqual([landing({ left: 10, top: 0 }, narrow), landing({ left: 40, top: 0 }, narrow)], [{ dock: "left" }, { dock: "right" }]);
});

test("a free place is kept whole on the canvas, with 240 px of it to show and 64 px under it", () => {
  assert.deepEqual(landing({ left: 300, top: -50 }, canvas), { dock: "free", x: 0.3, y: 0 });
  assert.deepEqual(landing({ left: 300, top: 690 }, canvas), { dock: "free", x: 0.3, y: 396 / 700 });
  assert.deepEqual(freeAt({ dock: "free", x: 0.5, y: 0.2 }, canvas), { left: 500, top: 140, most: 496 });
});

test("a smaller canvas moves a free palette in, and the larger one gives its place back", () => {
  const place = { dock: "free", x: 0.8, y: 0.5 };
  assert.deepEqual(freeAt(place, canvas), { left: 800, top: 350, most: 286 });
  assert.deepEqual(freeAt(place, { width: 800, height: 500 }), { left: 624, top: 196, most: 240 });
  assert.deepEqual(freeAt(place, canvas), { left: 800, top: 350, most: 286 });
  assert.deepEqual(freeAt(place, { width: 100, height: 200 }), { left: 0, top: 0, most: 136 }, "too small for it: at the top");
});

test("its button puts it to the other side, and a free one to the side it is further from", () => {
  assert.equal(otherSide({ dock: "left" }, 1000), "right");
  assert.equal(otherSide({ dock: "right" }, 1000), "left");
  assert.equal(otherSide({ dock: "free", x: 0.1, y: 0 }, 1000), "right");
  assert.equal(otherSide({ dock: "free", x: 0.7, y: 0 }, 1000), "left");
  // Its middle counts, not its left edge.
  assert.equal(otherSide({ dock: "free", x: 0.45, y: 0 }, 1000), "left");
});

test("the place is read back as it was kept", () => {
  for (const place of [{ dock: "left" }, { dock: "right" }, { dock: "free", x: 0.25, y: 0 }]) assert.deepEqual(readPlace(writePlace(place)), place);
});

test("anything that cannot be understood is as if nothing was kept", () => {
  const texts = [null, "", "{", "null", "3", '"left"', "[]", "{}", '{"dock":"top"}', '{"dock":"free"}', '{"dock":"free","x":"0.5","y":0}', '{"dock":"free","x":2,"y":0}', '{"dock":"free","x":0,"y":-0.1}', '{"dock":"free","x":1e999,"y":0}'];
  for (const text of texts) assert.deepEqual(readPlace(text), START, String(text));
});

const palette = (left, top = 100) => ({ left, top, right: left + 176, bottom: top + 500 });
/** How far a thing reaches on the screen from where it is placed: a piece with a wide name at 100 % and at 200 %, and a group. */
const piece = { side: 48, above: 24, below: 48 };
const doubled = { side: 96, above: 48, below: 96 };
const group = { side: 160, above: 100, below: 100 };

test("a click places in the middle of what shows, with room for the whole row of clicks", () => {
  const middle = { x: 500, y: 350, row: 8 };
  assert.deepEqual(clickSpot(canvas, null, piece), middle);
  // The eighth of a row reaches 168 further, and its right half 48 more.
  assert.deepEqual(clickSpot(canvas, palette(716), piece), middle);
  assert.deepEqual(clickSpot(canvas, palette(812), piece), middle);
});

test("a click goes beside a palette that would cover the first of the row or any after it", () => {
  // The first would be clear of it, and the second would not.
  assert.deepEqual(clickSpot(canvas, palette(560), piece), { x: 280, y: 350, row: 8 });
  assert.deepEqual(clickSpot(canvas, palette(715), piece), { x: 715 / 2, y: 350, row: 8 }, "only the last would be under it");
  assert.deepEqual(clickSpot(canvas, palette(300), piece), { x: (476 + 1000) / 2, y: 350, row: 8 }, "the wider part is at the right");
  // It lies under the middle, and the steps down run into it.
  assert.deepEqual(clickSpot(canvas, palette(420, 410), piece), { x: 210, y: 350, row: 7 });
});

test("what is larger on the screen needs more room", () => {
  assert.deepEqual(clickSpot(canvas, palette(740), piece), { x: 500, y: 350, row: 8 });
  assert.deepEqual(clickSpot(canvas, palette(740), doubled), { x: 370, y: 350, row: 8 });
  // A group: the row begins again before it runs under the palette.
  assert.deepEqual(clickSpot(canvas, palette(640), group), { x: 320, y: 350, row: 7 });
});

test("a part with no room for a second step, or for the thing at all", () => {
  assert.deepEqual(clickSpot({ width: 660, height: 700 }, palette(330), group), { x: 165, y: 350, row: 1 });
  assert.deepEqual(clickSpot({ width: 500, height: 700 }, palette(162), group), { x: 81, y: 350, row: 1 });
});

test("the lower edge of the canvas only makes the row shorter", () => {
  const low = { width: 1000, height: 400 };
  // The steps end above the edge, and none of them would run under the palette.
  assert.deepEqual(clickSpot(low, palette(800, 50), group), { x: 500, y: 200, row: 5 });
  assert.deepEqual(clickSpot(low, null, group), { x: 500, y: 200, row: 5 }, "without a palette too");
  assert.deepEqual(clickSpot({ width: 1000, height: 180 }, palette(800, 50), group), { x: 500, y: 90, row: 1 }, "one that is higher than the canvas");
  // Beside the palette it is the same.
  assert.deepEqual(clickSpot(low, palette(560, 50), group), { x: 280, y: 200, row: 5 });
  assert.deepEqual(clickSpot({ width: 1000, height: 180 }, palette(560, 0), group), { x: 280, y: 90, row: 1 });
});

test("a piece is placed by its icon, and reaches further down than up", () => {
  const above = { left: 400, top: 90, right: 576, bottom: 330 };
  assert.deepEqual(clickSpot(canvas, above, { side: 20, above: 20, below: 48 }), { x: 500, y: 350, row: 8 }, "it lies under the palette's lower edge");
  assert.notEqual(clickSpot(canvas, above, { side: 20, above: 48, below: 20 }).x, 500);
});

test("the drawing panel takes its own part of the left side", () => {
  assert.deepEqual(clickSpot(canvas, palette(500), piece, 222), { x: (676 + 1000) / 2, y: 350, row: 5 }, "the row ends at the canvas's edge");
  assert.deepEqual(clickSpot(canvas, palette(540), piece, 222), { x: (222 + 540) / 2, y: 350, row: 5 });
  assert.deepEqual(clickSpot(canvas, palette(716), piece, 222), { x: 500, y: 350, row: 8 });
});

test("a free palette keeps below the tools where they take the whole width, and has its own place again where they do not", () => {
  const place = { dock: "free", x: 0.2, y: 0 };
  assert.deepEqual(freeAt(place, { width: 360, height: 600 }, 92), { left: 72, top: 92, most: 444 });
  assert.deepEqual(freeAt(place, { width: 1000, height: 600 }), { left: 200, top: 0, most: 536 });
  assert.equal(freeAt({ ...place, y: 0.5 }, { width: 360, height: 600 }, 92).top, 296, "lower than that it stays");
});
