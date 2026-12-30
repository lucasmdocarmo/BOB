// Where BOB's bar, its windows, the name field and the marks lie over the canvas.
import assert from "node:assert/strict";
import { test } from "node:test";
import { barAt, fieldAt, freeRoom, hasWidthFor, marksOn, named, panelShows, scrollFor, selectedArea, showAll, shows, windowAt } from "../../src/canvas/floating.ts";
import { OUT, SIZE } from "../../src/pieces/reach.ts";
import { selectedOf } from "../../src/pieces/select.ts";
import { arrow, board, by, group, piece, shape } from "./help/elements.mjs";

/** What the layer hands over: a canvas of 1000 by 700 at 100%, without the palette and the style panel. */
const drawing = (elements, more = {}) => ({ elements, selected: new Set(), scrollX: 0, scrollY: 0, zoom: 1, width: 1000, height: 700, palette: null, panel: false, busy: false, drawn: null, ...more });
const area = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height });
const ROOM = area(8, 64, 984, 572);
const BAR = { width: 300, height: 36 };

test("the free room keeps clear of the tools, the palette and the style panel", () => {
  assert.deepEqual(freeRoom(drawing([]), false), ROOM);
  assert.deepEqual(freeRoom(drawing([], { palette: "left" }), false), { ...ROOM, left: 196 });
  assert.deepEqual(freeRoom(drawing([], { palette: "right" }), false), { ...ROOM, right: 804 });
  assert.deepEqual(freeRoom(drawing([], { palette: "free" }), false), ROOM, "a free palette takes no side");
  assert.ok(freeRoom(drawing([], { palette: "left" }), true).left > 400, "the panel lies beside the palette");
  assert.equal(freeRoom(drawing([], { palette: "right" }), true).left, freeRoom(drawing([]), true).left);
  assert.ok(freeRoom(drawing([]), true).left > 210, "and without the palette at the edge");
  assert.equal(freeRoom(drawing([], { width: 700 }), true).left, 8, "a narrow canvas has no panel at the side");
  assert.equal(freeRoom(drawing([], { width: 960, height: 490 }), true).left, 8, "nor has a low one");
  assert.ok(freeRoom(drawing([], { height: 490 }), true).left > 210, "but a low and wide one has");
  const phone = freeRoom(drawing([], { width: 700 }), true);
  assert.deepEqual([phone.right, phone.bottom], [659, 628], "in the phone layout Excalidraw has tools at the right edge, and a higher bar at the bottom");
});
test("the style panel shows at the side until the learner hides it, but in the phone layout", () => {
  const shows = (more) => panelShows(drawing([], more));
  assert.deepEqual([shows({ panel: true }), shows({ panel: false })], [true, false]);
  assert.deepEqual([shows({ panel: true, width: 729 }), shows({ panel: true, width: 999, height: 499 })], [false, false]);
  assert.deepEqual([shows({ panel: true, width: 730 }), shows({ panel: true, width: 1000, height: 499 })], [true, true]);
});
test("what lies under the chat is not free, and the canvas is as wide as it was", () => {
  const under = (more = {}) => drawing([], { covered: 340, ...more });
  assert.deepEqual(freeRoom(under(), false), { ...ROOM, right: 652 });
  assert.deepEqual(freeRoom(under({ palette: "right" }), false), { ...ROOM, right: 464 }, "a docked palette stands beside the chat");
  assert.equal(panelShows(under({ panel: true })), true, "Excalidraw goes by its own width");
  assert.deepEqual([shows(area(600, 300, 48, 72), under()), shows(area(660, 300, 48, 72), under())], [true, false]);
});
test("what lies under the document at the left is not free either, and what stands at that side stands beside it", () => {
  const under = (more = {}) => drawing([], { coveredLeft: 340, ...more });
  assert.deepEqual(freeRoom(under(), false), { ...ROOM, left: 348 });
  assert.deepEqual(freeRoom(under({ palette: "left" }), false), { ...ROOM, left: 536 });
  assert.equal(freeRoom(under(), true).left, freeRoom(drawing([]), true).left + 340, "the style panel too");
  assert.deepEqual(freeRoom(under({ covered: 340 }), false), { ...ROOM, left: 348, right: 652, top: 114 }, "with the chat at the other side, and the tools in three rows");
  assert.deepEqual([shows(area(300, 300, 48, 72), under()), shows(area(290, 300, 48, 72), under())], [true, false]);
});
test("a piece that shows whole in the free room stays where it is", () => {
  const box = { x: 200, y: 200, width: 48, height: 72 };
  const at = { scrollX: 0, scrollY: 0, zoom: 1 };
  assert.equal(scrollFor(box, at, ROOM, null), null);
  assert.equal(scrollFor({ x: 8, y: 64, width: 984, height: 572 }, at, ROOM, null), null, "also one that just fits");
  assert.equal(scrollFor(box, at, ROOM, area(400, 100, 176, 300)), null, "a palette beside it is in nobody's way");
});
test("a piece that does not show whole goes to the middle of the free room, at the same zoom", () => {
  const shownAt = (box, view, room, over) => {
    const to = scrollFor(box, view, room, over);
    const left = (box.x + to.scrollX) * view.zoom;
    const top = (box.y + to.scrollY) * view.zoom;
    return area(left, top, box.width * view.zoom, box.height * view.zoom);
  };
  const box = { x: 4000, y: -900, width: 48, height: 72 };
  for (const zoom of [0.5, 1, 2]) {
    const { left, top, right, bottom } = shownAt(box, { scrollX: 30, scrollY: -20, zoom }, ROOM, null);
    assert.deepEqual([(left + right) / 2, (top + bottom) / 2], [500, 350], `at ${zoom}`);
  }
  // Half under the tools.
  assert.equal(shownAt({ ...box, x: 100, y: 40 }, { scrollX: 0, scrollY: 0, zoom: 1 }, ROOM, null).top, 314);
  // Under a free palette: the middle of the larger part beside it.
  const over = area(300, 80, 176, 400);
  const beside = shownAt({ ...box, x: 350, y: 200 }, { scrollX: 0, scrollY: 0, zoom: 1 }, ROOM, over);
  assert.equal((beside.left + beside.right) / 2, (476 + 8 + 992) / 2);
  // Wider than the part at the side of the palette, and so under it or over it.
  const wide = shownAt({ x: 0, y: 200, width: 900, height: 60 }, { scrollX: 0, scrollY: 0, zoom: 1 }, ROOM, over);
  assert.ok(wide.top >= over.bottom && wide.left >= 8 && wide.right <= 992, JSON.stringify(wide));
});
test("what is larger than the room shows from its top left corner", () => {
  const to = scrollFor({ x: 1000, y: 2000, width: 3000, height: 100 }, { scrollX: 0, scrollY: 0, zoom: 1 }, ROOM, null);
  assert.deepEqual([1000 + to.scrollX, 2000 + to.scrollY], [8, 300]);
});
test("all that is new shows whole: the board is zoomed out as far as that takes, and never in", () => {
  const at = { scrollX: 0, scrollY: 0, zoom: 1 };
  /** Where the box shows then, and at which zoom. */
  const shownAt = (box, view, room = ROOM, over = null, least = 0.5) => {
    const to = showAll(box, view, room, over, least);
    return to && { ...area((box.x + to.scrollX) * to.zoom, (box.y + to.scrollY) * to.zoom, box.width * to.zoom, box.height * to.zoom), zoom: to.zoom };
  };
  assert.equal(shownAt({ x: 200, y: 200, width: 48, height: 72 }, at), null, "it shows already");
  const near = { x: 3000, y: 200, width: 900, height: 72 };
  assert.deepEqual([shownAt(near, at).zoom, shownAt(near, { ...at, zoom: 0.7 }).zoom], [1, 0.7], "there is room for it");
  // 984 of the board's 1500 show at 65%, in the middle of the room.
  const wide = shownAt({ x: 100, y: 200, width: 1500, height: 72 }, at);
  assert.equal(wide.zoom, 0.65);
  assert.ok(wide.left >= ROOM.left && wide.right <= ROOM.right && Math.abs(wide.left + wide.right - ROOM.left - ROOM.right) < 0.01, JSON.stringify(wide));
  assert.equal(shownAt({ x: 100, y: 200, width: 300, height: 1000 }, at).zoom, 0.57, "or as high as it is");
  // Not smaller than that: what does not fit then shows from its top left corner.
  const far = shownAt({ x: 100, y: 200, width: 4000, height: 72 }, at);
  assert.deepEqual([far.zoom, far.left], [0.5, 8]);
  assert.equal(shownAt({ x: 5000, y: 200, width: 4000, height: 72 }, { ...at, zoom: 0.3 }).zoom, 0.3, "the learner has it smaller already");
  // A free palette leaves the part beside it: here 484 to 992.
  const beside = shownAt({ x: 100, y: 200, width: 700, height: 500 }, at, ROOM, area(300, 80, 176, 500));
  assert.ok(beside.left >= 484 && beside.right <= 992 && beside.zoom === 0.72, JSON.stringify(beside));
  // Too wide for that part at any zoom, and the low one under the palette holds it at 66%.
  const low = shownAt({ x: 100, y: 200, width: 1200, height: 72 }, at, ROOM, area(300, 80, 176, 500));
  assert.ok(low.left >= 8 && low.right <= 992 && low.top >= 588 && low.bottom <= 636 && low.zoom === 0.66, JSON.stringify(low));
});
test("where a view has room for the box at the smallest zoom, it shows from side to side, wherever a free palette stands", () => {
  let tried = 0;
  for (const zoom of [0.4, 0.8, 1, 2])
    for (const [width, height] of [[300, 72], [700, 72], [1200, 72], [1200, 400], [1900, 72]])
      for (let left = 0; left <= 800; left += 100)
        for (const top of [70, 200, 330]) {
          const [box, palette] = [{ x: 5000, y: 200, width, height }, area(left, top, 176, 300)];
          if (!hasWidthFor(box, Math.min(zoom, 0.5), ROOM, palette)) continue;
          const to = showAll(box, { scrollX: 0, scrollY: 0, zoom }, ROOM, palette, 0.5);
          const at = [(box.x + to.scrollX) * to.zoom, (box.x + to.scrollX + width) * to.zoom];
          assert.ok(at[0] >= ROOM.left - 0.01 && at[1] <= ROOM.right + 0.01, JSON.stringify({ zoom, box, palette, to, at }));
          tried++;
        }
  assert.ok(tried > 300, `${tried}`);
});
test("a view has room for what is as wide on the screen as what is free there, beside a free palette too", () => {
  const box = { x: 900, y: 0, width: 984, height: 72 };
  assert.deepEqual([hasWidthFor(box, 1, ROOM, null), hasWidthFor(box, 1.01, ROOM, null), hasWidthFor({ ...box, width: 1500 }, 0.65, ROOM, null)], [true, false, true]);
  // No view is higher than another one, so what is too high changes nothing.
  assert.equal(hasWidthFor({ ...box, height: 5000 }, 1, ROOM, null), true);
  const palette = area(300, 80, 176, 500);
  assert.deepEqual([500, 520].map((width) => hasWidthFor({ ...box, width, height: 400 }, 1, ROOM, palette)), [true, false], "508 beside it");
  assert.equal(hasWidthFor({ ...box, width: 900, height: 40 }, 1, ROOM, palette), true, "a low one fits under it");
});
test("the bar lies above what is selected, in its middle", () => {
  assert.deepEqual(barAt(area(400, 300, 96, 104), BAR, ROOM), { left: 298, top: 252, side: "above" });
});
test("above a piece and a group the bar leaves room for the arrow button, and below too", () => {
  assert.deepEqual(barAt(area(400, 300, 96, 104), BAR, ROOM, true), { left: 298, top: 300 - OUT - SIZE - 6 - 36, side: "above" });
  assert.deepEqual(barAt(area(400, 130, 96, 104), BAR, ROOM, true), { left: 298, top: 234 + OUT + SIZE + 6, side: "below" });
  // With no room on either side it lies in the group, under the button that is there.
  assert.deepEqual(barAt(area(100, 120, 700, 500), BAR, ROOM, true), { left: 300, top: 132, side: "below" });
  assert.equal(barAt(area(-100, -100, 1300, 900), BAR, ROOM, true).top, 64);
});
test("the bar lies below when there is no room above", () => {
  assert.deepEqual(barAt(area(400, 100, 96, 104), BAR, ROOM), { left: 298, top: 216, side: "below" });
});
test("the bar stays inside the room at every edge", () => {
  assert.equal(barAt(area(-40, 300, 96, 104), BAR, ROOM).left, 8);
  assert.equal(barAt(area(950, 300, 96, 104), BAR, ROOM).left, 692);
  assert.deepEqual(barAt(area(400, 690, 96, 104), BAR, ROOM), { left: 298, top: 600, side: "above" });
  assert.deepEqual(barAt(area(400, -90, 96, 104), BAR, ROOM), { left: 298, top: 64, side: "below" });
});
test("the bar lies inside a group that fills the room", () => {
  assert.deepEqual(barAt(area(-100, -100, 1300, 900), BAR, ROOM), { left: 400, top: 64, side: "below" });
});
test("a window opens on the bar's far side when it fits there, else where there is more room", () => {
  const button = area(400, 400, 80, 36);
  const size = { width: 240, height: 320 };
  assert.deepEqual(windowAt(button, size, ROOM, "above"), { left: 320, side: "above", edge: 394, most: 320 });
  assert.deepEqual(windowAt(area(400, 200, 80, 36), size, ROOM, "above"), { left: 320, side: "below", edge: 242, most: 320 });
  assert.deepEqual(windowAt(area(400, 330, 80, 36), size, area(8, 64, 984, 500), "above"), { left: 320, side: "above", edge: 324, most: 260 }, "no higher than the room");
  assert.equal(windowAt(area(0, 400, 80, 36), size, ROOM, "above").left, 8);
});

test("the bar goes by where the selected things are now", () => {
  const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80), piece("q", 250, 80), arrow("a", "p-body", "q-body", { x: 150, y: 130, points: [[0, 0], [90, 20]] }), shape("s", 600, 0, 50, 50));
  const of = (...ids) => {
    const selected = new Set(ids);
    return selectedArea(selectedOf(selected, all), drawing(all, { selected, scrollX: 10, zoom: 2 }));
  };
  const p = ["p-icon", "p-caption", "p-body"];
  assert.deepEqual(of(...p), area(168, 160, 96, 144));
  assert.deepEqual(of("g-group", "g-tag", "g-title", ...p), area(20, 0, 800, 600));
  assert.deepEqual(of(...p, "s"), area(168, 0, 1152, 304));
  assert.deepEqual(of("a"), area(320, 260, 180, 40));
  assert.equal(of(), null);
  assert.equal(of("s"), null, "the style panel is for this one");

  const selected = new Set(p);
  const pressed = selectedOf(selected, all);
  by(all, "p-body").x = 500;
  assert.equal(selectedArea(pressed, drawing(all, { selected })).left, 500, "not where it was when it was selected");
});

test("the name field covers the caption, or the tag of a group", () => {
  const all = board(group("g", 0, 0, 400, 300, { customData: { bob: { v: 1, role: "group", owner: "g", group: "region", label: "Region", note: "" } } }), piece("p", 500, 200));
  const caption = by(all, "p-caption");
  Object.assign(caption, { text: "one\ntwo\nthree", height: 48 });
  const p = named(all, "p");
  assert.deepEqual([p.label, p.of, p.box], ["Cache", "piece", { x: 524, y: caption.y, width: 48, height: 48 }]);
  assert.deepEqual(fieldAt(p, drawing(all, { zoom: 2, scrollX: -300 })), { left: 448, top: caption.y * 2, width: 96, height: 96, font: 28 });

  const g = named(all, "g");
  const tag = by(all, "g-tag");
  assert.deepEqual([g.label, g.of, g.box], ["Region", "group", { x: 10, y: 10, width: tag.width, height: 22 }]);
  assert.equal(fieldAt(g, drawing(all, { scrollX: 100, scrollY: 100 })).width, 96, "never narrower, however narrow the tag");
});
test("a name can be typed at any zoom, and at every edge of the canvas", () => {
  const all = board(piece("p", 0, 0));
  const at = (more) => fieldAt(named(all, "p"), drawing(all, more));
  const far = at({ zoom: 0.25, scrollX: 1600, scrollY: 1200 });
  assert.deepEqual([far.left, far.width, far.font], [400 + 12 - 48, 96, 12], "still in the middle of its piece");
  assert.ok(far.height >= 20);
  assert.deepEqual([at({ scrollX: -50, scrollY: 300 }).left, at({ scrollX: -50, scrollY: 300, palette: "left" }).left], [8, 196]);
  assert.equal(at({ scrollX: 950, scrollY: 300, palette: "right" }).left, 804 - 96);
  assert.equal(at({ scrollX: -50, scrollY: 300, panel: true }).left, 230, "beside the style panel, not under it");
  assert.equal(at({ scrollX: 950, scrollY: 300 }).left, 992 - 96);
  assert.equal(at({ scrollX: 400, scrollY: -80 }).top, 64);
  const low = at({ scrollX: 400, scrollY: 680 });
  assert.equal(low.top + low.height, 636);
});
test("the name field grows with what is typed, up to 240 px, and stays in the middle of its piece", () => {
  const all = board(piece("p", 500, 100), group("g", 0, 200, 900, 300));
  const field = (owner, words, more) => fieldAt(named(all, owner), drawing(all, more), words);
  const p = (words, more) => field("p", words, more);
  assert.deepEqual([p(0).left, p(0).width], [500, 96]);
  assert.deepEqual([p(60).left, p(60).width], [500, 96], "never smaller than before");
  assert.deepEqual([p(150).left, p(150).width], [500 + 48 - 75, 150]);
  assert.deepEqual([p(151.3).width, p(700).width], [152, 240], "a longer name goes on inside it");
  assert.deepEqual([p(150, { zoom: 6 }).width, p(700, { zoom: 6 }).width], [288, 288], "a piece that shows larger than that has its field as before");
  const edge = p(700, { scrollX: 380 });
  assert.equal(edge.left + edge.width, 992, "whole on the canvas");
  assert.deepEqual([field("g", 0).left, field("g", 0).width, field("g", 200).left, field("g", 200).width], [10, 96, 10, 200], "a group's grows to the right");
});
test("there is no name to type for what is not on the board", () => {
  const all = board(piece("p", 0, 0));
  assert.equal(named(all, "q"), null);
  for (const e of all) e.isDeleted = true;
  assert.equal(named(all, "p"), null);
  const bare = board(piece("p", 0, 0)).filter((e) => e.id === "p-body");
  assert.deepEqual(named(bare, "p").box, { x: 24, y: 56, width: 48, height: 18 }, "a caption that is missing has its place");
});

test("a dot shows at everything with a note, a ring at every loose end", () => {
  const note = (role, more) => ({ customData: { bob: { v: 1, role, owner: "x", note: "slow", label: "A", ...more } } });
  const all = board(
    piece("p", 100, 200, note("body", { catalogue: "cache", kind: "cache", generic: null, technology: null })),
    group("g", 300, 100, 200, 200, note("group", { group: "vpc" })),
    piece("q", 600, 200),
    arrow("half", "p-body", null, { x: 200, y: 250, points: [[0, 0], [40, 0]] }),
  );
  const at = drawing(all, { zoom: 2, scrollX: 10 });
  assert.deepEqual(marksOn(at), {
    notes: [{ id: "p-body", of: "A", left: 364, top: 400 }, { id: "g-group", of: "A", left: 1020, top: 200 }],
    loose: [{ id: "half", of: "Arrow from A", left: 500, top: 500 }],
  });
  assert.deepEqual(marksOn({ ...at, drawn: "half" }).loose, [], "not while the arrow is drawn");
});
test("a loose arrow is called by what it still hangs on", () => {
  const at = { x: 200, y: 250, points: [[0, 0], [40, 0]] };
  const all = board(piece("p", 100, 200), shape("s", 300, 80, 50, 50), arrow("in", null, "p-body", at), arrow("out", "p-body", "gone", at), arrow("byHand", "s", null, at));
  assert.deepEqual(marksOn(drawing(all)).loose.map((ring) => ring.of), ["Arrow to Cache", "Arrow from Cache", "Arrow"]);
});
test("nothing is laid over an element whose place is no number", () => {
  const note = { customData: { bob: { v: 1, role: "body", owner: "p", catalogue: "cache", kind: "cache", generic: null, technology: null, label: "Cache", note: "slow" } } };
  for (const damage of [{ x: NaN }, { y: Infinity }, { x: undefined }]) {
    const all = board(piece("p", 100, 200, note), piece("q", 600, 200), arrow("half", "q-body", null, { x: 200, y: 250, points: [[0, 0], [40, 0]] }));
    const selected = new Set(["p-icon", "p-caption", "p-body"]);
    const pressed = selectedOf(selected, all);
    Object.assign(by(all, "p-body"), damage);
    Object.assign(by(all, "half"), damage);
    const at = drawing(all, { selected });
    assert.equal(selectedArea(pressed, at), null, "no bar");
    assert.equal(named(all, "p"), null, "no name field");
    assert.deepEqual(marksOn(at), { notes: [], loose: [] });
  }
});
test("the bar for many goes by those that have a place, and the name field by the body when the caption has none", () => {
  const all = board(piece("p", 100, 200), piece("q", 600, 200));
  const selected = new Set(all.map((e) => e.id));
  const pressed = selectedOf(selected, all);
  by(all, "p-body").x = by(all, "p-caption").x = by(all, "p-icon").x = NaN;
  assert.deepEqual(selectedArea(pressed, drawing(all, { selected })), area(624, 200, 48, 72));
  by(all, "q-caption").y = NaN;
  assert.deepEqual(named(all, "q").box, { x: 624, y: 256, width: 48, height: 18 });
});

test("where little of the canvas is seen its tools take more rows, and what floats keeps under them", () => {
  const top = (covered, more = {}) => freeRoom(drawing([], { width: 1320, coveredLeft: 340, covered, ...more }), false).top;
  assert.deepEqual([top(340), top(380), top(381), top(622), top(623)], [64, 64, 92, 92, 114]);
  assert.equal(freeRoom(drawing([], { width: 700 }), false).top, 64, "the phone layout has its own");
});
