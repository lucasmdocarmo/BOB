import { test } from "node:test";
import assert from "node:assert/strict";
import { wrongs } from "../../src/pieces/check.ts";
import { contentsOf } from "../../src/pieces/nesting.ts";
import { tidy } from "../../src/pieces/tidy.ts";
import { AROUND, arrow, board, by, fixed, group, piece, shape, whole } from "./help/elements.mjs";

test("a whole board needs nothing", () => {
  const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80), piece("q", 250, 80), arrow("a", "p-body", "q-body"));
  assert.deepEqual(tidy(all, AROUND), { fixes: [], order: null });
});
test("icon and caption go when the body goes, and come back with it", () => {
  const all = board(piece("p", 50, 80));
  by(all, "p-body").isDeleted = true;
  const gone = fixed(all);
  assert.deepEqual(gone.map((e) => e.isDeleted), [true, true, true]);
  by(gone, "p-body").isDeleted = false;                          // what an undo gives back: the body alone
  assert.deepEqual(fixed(gone).map((e) => e.isDeleted), [false, false, false]);
});
test("a part that left its place goes back under its body", () => {
  const all = board(piece("p", 50, 80));
  Object.assign(by(all, "p-icon"), { x: 500, angle: 1, scale: [-1, 1] });
  by(all, "p-caption").y = 0;
  const back = fixed(all);
  assert.deepEqual([by(back, "p-icon").x, by(back, "p-icon").y, by(back, "p-icon").angle, by(back, "p-icon").scale], [74, 80, 0, [1, 1]]);
  assert.equal(by(back, "p-caption").y, 136);
  assert.equal(by(back, "p-caption").x + by(back, "p-caption").width / 2, 98);
});
test("a body cannot be stretched or filled, and keeps its top and its middle across", () => {
  const all = board(piece("p", 50, 80));
  Object.assign(by(all, "p-body"), { width: 300, height: 20, angle: 2, backgroundColor: "#ff0000", locked: true });
  const body = by(fixed(all), "p-body");
  assert.deepEqual([body.x, body.y, body.width, body.height, body.angle, body.backgroundColor, body.locked], [200, 80, 48, 72, 0, "#ffffff01", false]);
});
test("a part that is missing is made again, and a second one goes", () => {
  const all = board(piece("p", 50, 80));
  const extra = { ...by(all, "p-icon"), id: "second" };
  const mended = fixed([...all.filter((e) => e.id !== "p-caption"), extra]);
  assert.equal(by(mended, "p-caption").text, "Cache");
  assert.equal(by(mended, "second").isDeleted, true);
  whole(mended, AROUND);
});
test("a piece shows the icon and the name its body holds", () => {
  const all = board(piece("p", 50, 80));
  Object.assign(by(all, "p-body").customData.bob, { catalogue: "redis", label: "Link cache for sessions" });
  const now = fixed(all);
  assert.equal(by(now, "p-icon").fileId, "icon-redis");
  assert.equal(by(now, "p-caption").text, "Link cache for\nsessions");
});
test("a copy is a piece of its own, and the first in the list keeps the name", () => {
  const copy = piece("p", 300, 80).map((e) => ({ ...e, id: `c-${e.id}`, groupIds: ["copied"] }));   // as Excalidraw copies: new ids, a new group, the same data
  assert.deepEqual(fixed(board(piece("p", 50, 80), copy)).map((e) => e.customData.bob.owner), ["p", "p", "p", "c-p-body", "c-p-body", "c-p-body"]);
  assert.deepEqual(fixed(board(copy, piece("p", 50, 80))).map((e) => e.customData.bob.owner), ["p", "p", "p", "p-body", "p-body", "p-body"]);   // Alt-drag: the copy stays in place
  const c = piece("c", 300, 80).map((e) => ({ ...e, customData: { bob: { ...e.customData.bob, owner: "c-body" } } }));                        // a copy already: its owner is its body's id
  const stays = c.map((e) => ({ ...e, id: `n-${e.id}`, groupIds: ["stays"] }));                                                             // Alt-drag: new ids stay in place, old ones move
  assert.deepEqual(fixed(board(stays, c)).map((e) => e.customData.bob.owner), ["c-body", "c-body", "c-body", "c-body-2", "c-body-2", "c-body-2"]);
  const boxes = group("g", 0, 0, 300, 200).map((e) => ({ ...e, id: `c-${e.id}`, groupIds: ["copied"] }));
  assert.equal(by(fixed(board(group("g", 0, 0, 300, 200), boxes)), "c-g-tag").customData.bob.owner, "c-g-group");
});
test("parts that lost their group are grouped again", () => {
  const all = board(piece("p", 50, 80)).map((e) => ({ ...e, groupIds: [] }));
  assert.deepEqual(fixed(all).map((e) => e.groupIds), [["p-parts"], ["p-parts"], ["p-parts"]]);
});
test("a group's tag and title follow its rectangle", () => {
  const all = board(group("g", 0, 0, 400, 300, { customData: { bob: { v: 1, role: "group", owner: "g", group: "boundary", label: "Payments team", note: "" } } }));
  Object.assign(by(all, "g-group"), { x: 100, y: 50 });
  const moved = fixed(all);
  assert.deepEqual([by(moved, "g-tag").x, by(moved, "g-tag").y, by(moved, "g-tag").height, by(moved, "g-title").text, by(moved, "g-group").strokeStyle], [110, 60, 22, "Payments team", "dashed"]);
  assert.equal(by(moved, "g-tag").width, by(moved, "g-title").width + 20);
  by(moved, "g-group").isDeleted = true;
  assert.deepEqual(fixed(moved).map((e) => e.isDeleted), [true, true, true]);
});
test("groups are locked exactly while the eraser is chosen", () => {
  const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80));
  const erasing = fixed(all, { ...AROUND, tool: "eraser" });
  assert.deepEqual(erasing.map((e) => e.locked === true), [true, true, true, false, false, false]);
  assert.ok(fixed(erasing).every((e) => !e.locked));
});
test("an arrow that caught an icon is moved to the body, and both sides know", () => {
  const all = board(piece("p", 50, 80), piece("q", 250, 80), arrow("a", "p-body", "q-icon"));
  by(all, "p-body").boundElements = [];                           // the body forgot the arrow
  const now = fixed(all);
  assert.equal(by(now, "a").endBinding.elementId, "q-body");
  assert.deepEqual(by(now, "p-body").boundElements, [{ id: "a", type: "arrow" }]);
  assert.deepEqual(by(now, "q-body").boundElements, [{ id: "a", type: "arrow" }]);
  assert.ok(!by(now, "q-icon").boundElements?.length);
});
test("an arrow lets go of a piece that the eraser took, and is attached again when it comes back", () => {
  const all = board(piece("p", 50, 80), piece("q", 250, 80), arrow("a", "p-body", "q-body", { x: 127, y: 116, points: [[0, 0], [142, 0]] }));
  const erase = (list, isDeleted) => list.map((e) => (e.id.startsWith("q-") ? { ...e, isDeleted } : e));
  const gone = fixed(erase(all, true));
  assert.deepEqual([by(gone, "a").endBinding, by(gone, "a").startBinding.elementId], [null, "p-body"]);
  assert.deepEqual(by(gone, "q-body").boundElements, [{ id: "a", type: "arrow" }]);
  assert.equal(by(fixed(erase(gone, false)), "a").endBinding.elementId, "q-body");
});
test("an end that an undo left hanging at its piece is attached again", () => {
  const all = board(piece("p", 50, 80), piece("q", 250, 80), arrow("a", "p-body", null, { x: 127, y: 116, points: [[0, 0], [142, 0]] }));
  const listed = () => (by(all, "q-body").boundElements = [{ id: "a", type: "arrow" }]);
  assert.equal(by(fixed(all), "a").endBinding, null);                 // q does not list it: it was pulled off by hand, or never attached
  listed();
  const back = by(fixed(all), "a");
  assert.equal(back.endBinding.elementId, "q-body");
  assert.deepEqual(back.endBinding.fixedPoint.map((n) => +n.toFixed(3)), [-0.104, 0.5]);
  by(all, "a").points = [[0, 0], [40, 0]];                            // too far away
  assert.equal(by(fixed(all), "a").endBinding, null);
  assert.deepEqual(by(fixed(all), "q-body").boundElements, []);
});
test("words typed into a body are set free", () => {
  const all = board(piece("p", 50, 80), shape("typed", 60, 100, 40, 20, { type: "text", text: "hello", containerId: "p-body" }));
  by(all, "p-body").boundElements = [{ id: "typed", type: "text" }];
  const now = fixed(all);
  assert.equal(by(now, "typed").containerId, null);
  assert.deepEqual(by(now, "p-body").boundElements, []);
});
test("colours follow the board, and a colour picked by hand stays", () => {
  const all = board(group("out", 0, 0, 800, 600), group("in", 100, 100, 300, 250), piece("p", 150, 170),
    shape("pen", 500, 400, 50, 50, { strokeColor: "#e6e6e6" }), shape("mine", 600, 400, 50, 50, { strokeColor: "#ff0000" }),
    group("own", 500, 100, 200, 150, { backgroundColor: "#00ff0020" }));
  const light = fixed(all, { ...AROUND, look: "light" });
  assert.deepEqual([by(light, "p-caption").strokeColor, by(light, "pen").strokeColor, by(light, "mine").strokeColor], ["#1e1e1e", "#e6e6e6", "#ff0000"]);
  const turned = fixed(all, { ...AROUND, look: "light", turned: true });                                                       // the learner has just changed the look
  assert.deepEqual([by(turned, "pen").strokeColor, by(turned, "mine").strokeColor], ["#1e1e1e", "#ff0000"]);
  const black = board(piece("p", 50, 80), shape("s", 300, 80, 50, 50, { strokeColor: "#1e1e1e" }), arrow("a", "p-body", null, { strokeColor: "#1e1e1e" }));
  assert.deepEqual([by(fixed(black), "s").strokeColor, by(fixed(black), "a").strokeColor], ["#1e1e1e", "#e6e6e6"]);          // black by hand stays, an arrow of the design is seen
  assert.deepEqual([by(light, "out-group").backgroundColor, by(light, "out-group").strokeColor, by(light, "out-tag").backgroundColor], ["#be922817", "#8a6d2c", "#8a6d2c"]);
  assert.deepEqual([by(light, "in-group").backgroundColor, by(light, "in-group").strokeColor], ["#5060d212", "#5f6bc4"]);     // one deeper: the other colour
  assert.equal(by(light, "own-group").backgroundColor, "#00ff0020");
  whole(light, { ...AROUND, look: "light" });
});
test("groups lie under everything, the outer under the inner", () => {
  const all = board(piece("p", 150, 170), group("in", 100, 100, 300, 250), shape("s", 500, 400, 50, 50), group("out", 0, 0, 800, 600));
  assert.deepEqual(tidy(all, AROUND).order, ["out-group", "out-tag", "out-title", "in-group", "in-tag", "in-title", "p-icon", "p-caption", "p-body", "s"]);
  const apart = board(piece("p", 50, 80));
  assert.deepEqual(tidy([apart[2], shape("s", 500, 400, 50, 50), apart[0], apart[1]], AROUND).order, ["p-icon", "p-caption", "p-body", "s"]);
});
test("what a newer BOB wrote is left alone", () => {
  const all = board(piece("p", 50, 80));
  for (const e of all) e.customData.bob.v = 2;
  by(all, "p-icon").x += 500;
  by(all, "p-body").isDeleted = true;
  assert.deepEqual(tidy(all, AROUND), { fixes: [], order: null });
});
test("undo and redo of anything leave every piece whole", () => {
  // An undo gives back only the fields that one action changed, on only the elements it touched. So: break one thing on
  // one element, and then two things on two elements, in every way. One tidying must mend each of them.
  const breaks = [(e) => (e.isDeleted = !e.isDeleted), (e) => (e.x += 40), (e) => (e.y -= 30), (e) => (e.angle = 1), (e) => (e.groupIds = []),
    (e) => Object.assign(e, { width: e.width * 2, height: e.height * 2 }), (e) => (e.locked = true), (e) => (e.strokeColor = "#1e1e1e")];
  const fresh = () => board(group("out", 0, 0, 800, 600), group("in", 100, 100, 300, 250), piece("p", 150, 170), piece("q", 500, 170), arrow("a", "p-body", "q-body"));
  const ids = fresh().map((e) => e.id);
  let tried = 0;
  for (const first of ids) for (const a of breaks) for (const second of ids) for (const b of breaks) {
    const all = fresh();
    a(by(all, first));
    if (second !== first) b(by(all, second));
    whole(fixed(all), AROUND);
    tried += 1;
  }
  assert.equal(tried, ids.length * ids.length * breaks.length * breaks.length);
});

test("what a tidying changes is named once, and nothing else is named", () => {
  const all = board(piece("p", 50, 80), piece("q", 250, 80));
  Object.assign(by(all, "p-icon"), { x: 500, y: 7 });
  by(all, "q-body").customData.bob.label = "Links";
  const before = structuredClone(all);
  assert.deepEqual(tidy(all, AROUND), { fixes: [{ id: "p-icon", set: { x: 74, y: 80 } }, { id: "q-caption", set: { text: "Links", originalText: "Links" } }], order: null });
  assert.deepEqual(all, before, "the board that is handed in stays as it is");
});
test("a text in another size is measured again", () => {
  const all = board(piece("p", 50, 80));
  Object.assign(by(all, "p-caption"), { fontSize: 26, width: 70, height: 32 });
  assert.deepEqual(tidy(all, AROUND).fixes, [{ id: "p-caption", set: { fontSize: 14, width: 35, height: 16 } }]);
  whole(fixed(all), AROUND);
});
test("other words are put in their place at once, with a body and a tag that fit them", () => {
  const all = board(piece("p", 50, 80), group("g", 0, 0, 400, 300));
  for (const id of ["p-body", "g-group"]) by(all, id).customData.bob.label = "Orders of today";
  const said = { text: "Orders of\ntoday", originalText: "Orders of\ntoday" };
  assert.deepEqual(tidy(all, AROUND).fixes, [
    { id: "p-caption", set: { ...said, width: 63, height: 32, x: 98 - 63 / 2 } },
    { id: "p-body", set: { x: 98 - 32, width: 64, height: 88 } },
    { id: "g-tag", set: { width: 7 * 15 + 20 } },
    { id: "g-title", set: { text: "Orders of today", originalText: "Orders of today", width: 7 * 15 } },
  ]);
});
test("words are measured only when they are new, or when nobody knows their size", () => {
  const asked = [];
  const around = { ...AROUND, measure: (...words) => (asked.push(words), AROUND.measure(...words)) };
  const all = board(piece("p", 50, 80), piece("q", 250, 80), group("g", 0, 0, 400, 300));
  assert.deepEqual([tidy(all, around).fixes, asked], [[], []]);
  by(all, "q-body").customData.bob.label = "Links";
  by(all, "g-title").width = NaN;
  tidy(all, around);
  assert.deepEqual(asked, [["Links", 14, 2], ["Group", 12, 2]]);
});
test("a part that is made again takes an id that is free", () => {
  // After an Alt-drag the copy in place is still called p, and the ids that begin with p- belong to the one that moved.
  const stays = piece("p", 50, 80).map((e) => ({ ...e, id: `n-${e.id}`, groupIds: ["stays"] }));
  const all = board(stays.filter((e) => e.id !== "n-p-caption"), piece("p", 300, 80));
  const mended = fixed(all);
  assert.deepEqual([by(mended, "p-caption-2").customData.bob.owner, by(mended, "p-caption").customData.bob.owner], ["p", "p-body"]);
  whole(mended, AROUND);
});
test("a tag without its title is made again with it, locked while the eraser is chosen", () => {
  const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80)).filter((e) => e.id !== "g-title");
  const around = { ...AROUND, tool: "eraser" };
  const mended = fixed(all, around);
  assert.deepEqual([by(mended, "g-tag").isDeleted, by(mended, "g-tag-2").locked, by(mended, "g-title").locked, by(mended, "g-title").containerId], [true, true, true, "g-tag-2"]);
  whole(mended, around);
});
test("two pieces never share a group", () => {
  // Excalidraw puts a copy into the same group when it was made while that group was being edited.
  const all = board(piece("p", 50, 80), piece("p", 300, 80).map((e) => ({ ...e, id: `c-${e.id}` })));
  const apart = fixed(all);
  assert.deepEqual(apart.filter((e) => !e.isDeleted).map((e) => e.groupIds[0]).sort(), ["c-p-body-parts", "c-p-body-parts", "c-p-body-parts", "p-parts", "p-parts", "p-parts"]);
  whole(apart, AROUND);
  // The usual name of a group can belong to another piece, as after an Alt-drag.
  const moved = piece("p", 300, 80).map((e) => ({ ...e, customData: { bob: { ...e.customData.bob, owner: "p-body" } } }));
  const lost = piece("p", 50, 80).map((e) => ({ ...e, id: `n-${e.id}`, groupIds: [] }));
  assert.equal(by(fixed(board(lost, moved)), "n-p-body").groupIds[0], "p-parts-2");
});
test("a straight end that is attached again inside a piece ends outside it, in its ink, at once", () => {
  const all = board(piece("p", 50, 80), arrow("a", null, null, { elbowed: false, strokeColor: "#1e1e1e", x: 400, y: 116, points: [[0, 0], [-300, 0]] }));
  by(all, "p-body").boundElements = [{ id: "a", type: "arrow" }];
  const now = fixed(all);
  const a = by(now, "a");
  assert.deepEqual([a.x + a.points.at(-1)[0], a.endBinding.elementId, a.strokeColor], [127, "p-body", "#e6e6e6"]);
  whole(now, AROUND);
});
test("an arrow on a tag is moved to the group's rectangle", () => {
  const all = board(group("g", 0, 0, 400, 300), piece("p", 600, 80), arrow("a", "p-body", "g-title", { x: 595, y: 132, points: [[0, 0], [-555, -112]] }));
  const now = fixed(all);
  assert.equal(by(now, "a").endBinding.elementId, "g-group");
  assert.deepEqual([by(now, "g-group").boundElements, by(now, "g-title").boundElements], [[{ id: "a", type: "arrow" }], []]);
});
test("an arrow's label takes the arrow's ink", () => {
  const all = board(piece("p", 50, 80), arrow("a", "p-body", null), shape("label", 0, 0, 30, 16, { type: "text", containerId: "a", strokeColor: "#1e1e1e" }), shape("words", 0, 0, 30, 16, { type: "text", strokeColor: "#1e1e1e" }));
  assert.deepEqual([by(fixed(all), "label").strokeColor, by(fixed(all), "words").strokeColor], ["#e6e6e6", "#1e1e1e"]);
});
test("what is erased turns with the look too, for an undo", () => {
  const all = board(shape("gone", 0, 0, 50, 50, { isDeleted: true }));
  assert.equal(by(fixed(all, { ...AROUND, look: "light", turned: true }), "gone").strokeColor, "#1e1e1e");
  assert.deepEqual(tidy(all, { ...AROUND, look: "light" }).fixes, []);
});
test("an erased group at the bottom does not put the board in another order", () => {
  const gone = group("gone", 0, 0, 50, 50).map((e) => ({ ...e, isDeleted: true }));
  assert.deepEqual(tidy(board(gone, group("g", 0, 0, 400, 300), piece("p", 50, 80)), AROUND), { fixes: [], order: null });
});
test("what a newer BOB wrote is in no fix, whatever is wrong around it", () => {
  const newer = (e) => Object.assign(e, { customData: { bob: { ...e.customData?.bob, v: 2 } } });
  const all = board(piece("p", 50, 80), piece("q", 250, 80), arrow("a", "p-icon", "q-body"), arrow("b", "gone", "p-body", { strokeColor: "#1e1e1e" }));
  for (const id of ["q-icon", "q-caption", "q-body", "b"]) newer(by(all, id));
  by(all, "q-body").boundElements = [];
  const named = tidy(all, { ...AROUND, turned: true }).fixes.map((fix) => fix.id);
  assert.deepEqual(named.sort(), ["a", "p-body", "p-icon"]);
});
test("what is not whole is said in words", () => {
  const all = board(piece("p", 50, 80), group("g", 0, 300, 400, 300), piece("q", 250, 80));
  assert.deepEqual(wrongs(all.slice(3).concat(all.slice(0, 3)), AROUND), []);
  by(all, "p-icon").x += 40;
  by(all, "q-body").isDeleted = true;
  by(all, "g-title").isDeleted = true;
  const said = wrongs(all, AROUND).join("\n");
  for (const words of ["p-icon is not in its place", "q-icon has no body", "q-caption has no body", "g-group has no title"]) assert.ok(said.includes(words), `${words} in:\n${said}`);
});
test("a board with a damaged body and a damaged group settles, and keeps their parts", () => {
  const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80));
  by(all, "p-body").customData = { bob: { v: 1, role: "body", owner: "p", label: 5 } };
  by(all, "g-group").customData = { bob: { v: 1, role: "group", owner: "g" } };
  const now = fixed(all);
  assert.deepEqual([by(now, "p-caption").text, by(now, "p-icon").fileId, by(now, "g-title").text], ["Piece", "icon-unknown", "Group"]);
  assert.ok(now.every((e) => !e.isDeleted));
  whole(now, AROUND);
});
test("an arrow from inside a group to its own tag keeps its way", () => {
  // The edge of the rectangle is on the far side: landing there would draw the arrow across the whole group.
  for (const elbowed of [true, false]) {
    const way = { x: 98, y: 145, points: [[0, 0], [0, -108]] };
    const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 150), arrow("a", "p-body", "g-tag", { elbowed, ...way }));
    const now = by(fixed(all), "a");
    assert.deepEqual({ x: now.x, y: now.y, points: now.points }, way);
    assert.deepEqual(now.endBinding, elbowed ? { elementId: "g-group", fixedPoint: [98 / 400, 37 / 300], focus: 0, gap: 0 } : { elementId: "g-group", focus: 0, gap: 14 });
    whole(fixed(all), AROUND);
  }
});
test("a tag that Excalidraw laid out again gets its size back", () => {
  // Around a title 13.8 high Excalidraw makes a tag 23.8 high, and it leaves 5 beside the title.
  const all = board(group("g", 0, 0, 400, 300));
  Object.assign(by(all, "g-title"), { height: 13.8, y: 15 });
  Object.assign(by(all, "g-tag"), { width: 45, height: 23.8 });
  const now = fixed(all);
  assert.deepEqual([by(now, "g-tag").width, by(now, "g-tag").height, by(now, "g-title").y], [55, 22, 14.1]);
  whole(now, AROUND);
});
test("an arrow without a second point leads nowhere and stops nothing", () => {
  for (const points of [[], [[0, 0]]]) {
    const all = board(piece("p", 50, 80), arrow("a", "p-icon", null, { points }));
    whole(fixed(all), AROUND);
  }
});
test("an erased part is not brought back while a live one is there", () => {
  // An undo or a paste can leave an erased icon of the same piece in the list, before the live one.
  const old = { ...piece("p", 50, 80)[0], id: "old-icon", isDeleted: true };
  const now = fixed(board([old], piece("p", 50, 80)));
  assert.deepEqual([by(now, "old-icon").isDeleted, by(now, "p-icon").isDeleted], [true, false]);
  whole(now, AROUND);
});

// The eraser takes an element, `tidy` lets go of its arrows, and an undo brings back the element alone.
const erasedAndBack = (all, isTaken) => {
  const flip = (list, isDeleted) => list.map((e) => (isTaken(e.id) ? { ...e, isDeleted } : e));
  return fixed(flip(fixed(flip(all, true)), false));
};
const straight = (from, to) => ({ elbowed: false, x: from[0], y: from[1], points: [[0, 0], [to[0] - from[0], to[1] - from[1]]] });
test("a shape drawn by hand gets its arrow back after the eraser and an undo", () => {
  // The last point is where Excalidraw leaves it: 5 from the drawn edge, which for the round and the slanted one lies in the box.
  const ends = { rectangle: [245, 132], text: [245, 132], ellipse: [260.5, 91.5], diamond: [270.3, 102.7] };
  for (const [type, end] of Object.entries(ends)) {
    for (const more of [straight([101, 20], end), { x: 101, y: 20, points: [[0, 0], [end[0] - 101, 0], [end[0] - 101, end[1] - 20]] }]) {
      const all = board(shape("t", 0, 0, 96, 104), shape("s", 250, 80, 96, 104, { type }), arrow("a", "t", "s", more));
      const now = erasedAndBack(all, (id) => id === "s");
      const { endBinding, points } = by(now, "a");
      assert.equal(endBinding?.elementId, "s", type);
      if (endBinding.fixedPoint) assert.deepEqual(endBinding.fixedPoint, [(end[0] - 250) / 96, (end[1] - 80) / 104]);
      assert.deepEqual(points, more.points, "it stays where it is");
      assert.deepEqual(by(now, "s").boundElements, [{ id: "a", type: "arrow" }]);
      whole(now, AROUND);
    }
  }
});
test("a turned shape gets its arrow back at the edge that is drawn", () => {
  // 200 by 20 and turned by a quarter: drawn from 340,0 to 360,200, while its box says 250,90 to 450,110.
  const all = board(shape("bar", 250, 90, 200, 20, { angle: Math.PI / 2 }), arrow("a", null, "bar", { x: 100, y: 20, points: [[0, 0], [235, 0]] }));
  const { endBinding } = by(erasedAndBack(all, (id) => id === "bar"), "a");
  assert.equal(endBinding?.elementId, "bar");
  assert.deepEqual(endBinding.fixedPoint.map((n) => +n.toFixed(3)), [0.1, 1.25], "counted as if it were not turned, as Excalidraw does");
});
test("a straight arrow is attached again as far off as Excalidraw holds one, and a right-angle one only close by", () => {
  const end = (gap, elbowed) => {
    const all = board(piece("p", 50, 80), piece("q", 350, 80), arrow("a", "p-body", "q-body", { ...straight([127, 116], [374 - gap, 116]), elbowed }));
    return by(erasedAndBack(all, (id) => id.startsWith("q-")), "a").endBinding;
  };
  for (const gap of [5, 11, 16, 32]) {
    assert.equal(end(gap, false)?.elementId, "q-body", `${gap} off`);
    assert.equal(end(gap, false).gap, gap === 32 ? 14 : gap, "a body this narrow holds an end up to 16 off, and Excalidraw stores 14 for any further");
  }
  assert.equal(end(33, false), null);
  assert.equal(end(10, true)?.elementId, "q-body");
  assert.equal(end(11, true), null);
});
test("of two free ends the nearer one is attached again", () => {
  // From q to p, which are 12 apart: the start lies 5 from q and 7 from p, and p comes first in the list.
  const all = board(piece("p", 50, 80), piece("q", 110, 80), arrow("a", "q-body", "p-body", { x: 129, y: 116, points: [[0, 0], [-2, 0]] }));
  const { startBinding, endBinding } = by(erasedAndBack(all, (id) => /^[pq]-/.test(id)), "a");
  assert.deepEqual([startBinding?.elementId, endBinding?.elementId], ["q-body", "p-body"]);
});
test("parts stay with a body or a rectangle that a newer BOB wrote", () => {
  // A newer BOB may well change what a body says and leave the marks on its icon and caption as they are.
  const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80));
  for (const id of ["p-body", "g-group"]) by(all, id).customData.bob.v = 2;
  assert.deepEqual(tidy(all, AROUND), { fixes: [], order: null });
  assert.deepEqual(wrongs(all, AROUND), []);
  for (const id of ["p-body", "g-group"]) by(all, id).isDeleted = true;
  assert.ok(fixed(all).every((e) => e.isDeleted), "without it they go");
});
test("a caption that was put into a shape by hand leaves it, and the shape stays as it is", () => {
  for (const label of ["Cache", "Links"]) {
    const all = board(piece("p", 50, 80), shape("box", 300, 300, 200, 100));
    by(all, "p-body").customData.bob.label = label;
    by(all, "p-caption").containerId = "box";
    by(all, "box").boundElements = [{ id: "p-caption", type: "text" }];
    const now = fixed(all);
    assert.deepEqual(by(now, "box"), { ...by(all, "box"), boundElements: [] });
    assert.deepEqual([by(now, "p-caption").containerId, by(now, "p-caption").text], [null, label]);
    whole(now, AROUND);
  }
});
test("a copy takes neither the owner nor the parts of a piece that a newer BOB wrote", () => {
  const copyOf = (list, more) => list.map((e) => ({ ...structuredClone(e), id: `copy-${e.id}`, groupIds: ["copied"], ...more }));
  // Both named p: the newer one keeps its icon and caption, and the copy has its own.
  const twins = board(piece("p", 50, 80), copyOf(piece("p", 300, 80)));
  by(twins, "p-body").customData.bob.v = 2;
  assert.deepEqual(tidy(twins, AROUND), { fixes: [], order: null });
  // The copy of p would be named after its body, but a newer piece has that name already.
  const named = piece("n", 550, 80);
  for (const e of named) e.customData.bob.owner = "copy-p-body";
  by(named, "n-body").customData.bob.v = 2;
  const now = fixed(board(piece("p", 50, 80), copyOf(piece("p", 300, 80)), named));
  assert.equal(by(now, "copy-p-body").customData.bob.owner, "copy-p-body-2");
  assert.ok(now.every((e) => !e.isDeleted));
  whole(now, AROUND);
});
test("a caption that is made again is not taken by a shape that still lists the old one", () => {
  const all = board(piece("p", 50, 80), shape("box", 300, 300, 200, 100)).filter((e) => e.id !== "p-caption");
  by(all, "box").boundElements = [{ id: "p-caption", type: "text" }];
  const now = fixed(all);
  assert.deepEqual([by(now, "p-caption").text, by(now, "box").boundElements], ["Cache", []]);
  whole(now, AROUND);
});
test("an arrow from a piece to itself gets both ends back", () => {
  const ways = { "right-angle": { points: [[0, 0], [40, 0], [40, 40], [0, 40]] }, curved: { elbowed: false, points: [[0, 0], [40, 20], [0, 40]] } };
  for (const [name, way] of Object.entries(ways)) {
    const all = board(piece("p", 50, 80), arrow("a", "p-body", "p-body", { x: 127, y: 100, ...way }));
    const { startBinding, endBinding } = by(erasedAndBack(all, (id) => id.startsWith("p-")), "a");
    assert.deepEqual([startBinding?.elementId, endBinding?.elementId], ["p-body", "p-body"], name);
  }
});
test("an end near two pieces waits for its own when they come back one after the other", () => {
  const all = board(piece("p", 50, 80), piece("q", 110, 80), arrow("a", "q-body", "p-body", { x: 129, y: 116, points: [[0, 0], [-2, 0]] }));
  const erased = (list, ...owners) => fixed(list.map((e) => (/^[pq]-/.test(e.id) ? { ...e, isDeleted: owners.includes(e.id[0]) } : e)));
  const held = (list) => [by(list, "a").startBinding?.elementId, by(list, "a").endBinding?.elementId];
  const first = erased(erased(all, "p", "q"), "q");
  assert.deepEqual(held(first), [undefined, "p-body"], "q is still erased, and still lists the arrow");
  assert.deepEqual(held(erased(first)), ["q-body", "p-body"]);
});
test("a piece that lost its group keeps its own parts beside a newer copy", () => {
  // The newer copy still has the owner p, and its own parts are in its group.
  const all = board(piece("p", 50, 80), piece("p", 300, 80).map((e) => ({ ...e, id: `copy-${e.id}`, groupIds: ["copied"] })));
  by(all, "copy-p-body").customData.bob.v = 2;
  by(all, "p-body").groupIds = [];
  const now = fixed(all);
  assert.deepEqual([now.length, now.filter((e) => e.isDeleted).length], [6, 0], "nothing is made and nothing erased");
  whole(now, AROUND);
});
test("a piece without a group does not move into the group of a newer one", () => {
  const all = board(piece("p", 50, 80));
  by(all, "p-caption").customData.bob.v = 2;
  by(all, "p-body").groupIds = [];
  const now = fixed(all);
  assert.deepEqual(by(now, "p-body").groupIds, ["p-parts-2"]);
  whole(now, AROUND);
});
/** What Excalidraw 0.18.1 does to a text: `normalizeText` when it makes one, and whole letters when it wraps one. */
const rewritten = (all) => all.map((e) => (e.type === "text" ? { ...e, text: e.text.replace(/\r?\n|\r/g, "\n").replace(/\t/g, "        ").normalize("NFC") } : e));
test("a name that Excalidraw would rewrite settles in one pass, on a piece and on a group", () => {
  const names = { "Pay\tments": "Pay ments", "Pay\r\nments": "Pay ments", "Pay\rments": "Pay ments", " Payments": "Payments", "Payments ": "Payments", "Cafe\u0301": "Caf\u00e9", " \t\r\n ": null };
  for (const [stored, shown] of Object.entries(names)) {
    // With their caption and title there, which get other words, and without, so that both are made again.
    for (const isThere of [true, false]) {
      const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80)).filter((e) => isThere || !/caption|title/.test(e.id));
      for (const id of ["g-group", "p-body"]) by(all, id).customData.bob.label = stored;
      const now = rewritten(fixed(all));
      const words = (role) => now.find((e) => !e.isDeleted && e.customData.bob.role === role).text;
      assert.deepEqual([words("title"), words("caption")], [shown ?? "Group", shown ?? "Piece"], JSON.stringify(stored));
      assert.deepEqual(wrongs(now, AROUND), []);
      assert.deepEqual([by(now, "g-group").customData.bob.label, by(now, "p-body").customData.bob.label], [stored, stored], "what is stored stays");
    }
  }
});

// Large shapes drawn by hand, 600 by 400, with things in them. The point on the edge is right of the middle, 5 inside of it.
const LARGE = { rectangle: [595, 200], ellipse: [595, 200], diamond: [592.9, 200] };
const FILLS = {
  "without a fill": [false, {}],
  "with a fill that shows nothing": [false, { backgroundColor: "#ffd8a800", fillStyle: "solid" }],
  "hatched": [false, { backgroundColor: "#ffd8a8", fillStyle: "hachure" }],
  "filled": [true, { backgroundColor: "#ffd8a8", fillStyle: "solid" }],
};
const large = (check) => {
  for (const [type, edge] of Object.entries(LARGE)) {
    for (const [name, [isFilled, fill]] of Object.entries(FILLS)) check(shape("R", 0, 0, 600, 400, { type, ...fill }), edge, isFilled, `${type} ${name}`);
  }
};
test("an end that was dragged on to another shape leaves the free one alone, unless that lies in a filled shape", () => {
  // Excalidraw takes an arrow off a shape's list when its end is dropped on nothing, and leaves it there when it is dropped on another shape.
  large((R, edge, isFilled, name) => {
    const all = board(R, shape("T", 800, 150, 90, 90), arrow("a", null, "T", straight([300, 200], [795, 200])));
    by(all, "R").boundElements = [{ id: "a", type: "arrow" }];
    const now = fixed(all);
    // In a filled shape an end lies on it everywhere: Excalidraw attaches one that is dropped there.
    assert.deepEqual([by(now, "a").startBinding?.elementId, by(now, "a").endBinding.elementId], [isFilled ? "R" : undefined, "T"], name);
    assert.deepEqual(by(now, "R").boundElements, isFilled ? [{ id: "a", type: "arrow" }] : [], name);
    whole(now, AROUND);
  });
});
test("an arrow between a shape and a thing in it gets both ends back where they were", () => {
  large((R, edge, isFilled, name) => {
    for (const isOutwards of [true, false]) {
      const [inner, outer] = [[285, 200], edge];
      const way = isOutwards ? arrow("a", "C", "R", straight(inner, outer)) : arrow("a", "R", "C", straight(outer, inner));
      for (const things of [[R, shape("C", 200, 160, 80, 80)], [shape("C", 200, 160, 80, 80), R]]) {
        const now = erasedAndBack(board(structuredClone(things), way), (id) => id === "R" || id === "C");
        const { startBinding, endBinding } = by(now, "a");
        assert.deepEqual([startBinding?.elementId, endBinding?.elementId], isOutwards ? ["C", "R"] : ["R", "C"], name);
        whole(now, AROUND);
      }
    }
  });
});
test("the gap to an ellipse or a diamond is counted from the line that is drawn", () => {
  // 20 off the line, straight away from it, at a place where the box is far from it.
  const { SQRT1_2 } = Math;
  const places = { ellipse: [200 + 220 * SQRT1_2, 200 + 220 * SQRT1_2], diamond: [300 + 20 * SQRT1_2, 300 + 20 * SQRT1_2] };
  for (const [type, end] of Object.entries(places)) {
    const all = board(shape("s", 0, 0, 400, 400, { type }), arrow("a", null, "s", straight([500, 600], end)));
    const { endBinding } = by(erasedAndBack(all, (id) => id === "s"), "a");
    assert.equal(endBinding?.elementId, "s", type);
    assert.ok(Math.abs(endBinding.gap - 20) < 0.01, `${type}: ${endBinding.gap}`);
  }
});
test("the gap of an end inside a shape is its distance to the edge", () => {
  // With no gap Excalidraw draws the arrow to the middle of the shape as soon as that moves. An end inside a piece is moved out.
  const things = { s: shape("s", 0, 0, 300, 200), "g-group": group("g", 0, 0, 300, 200) };
  for (const [id, thing] of Object.entries(things)) {
    for (const [inside, gap] of [[7, 7], [0, 1]]) {
      const all = board(structuredClone(thing), arrow("a", null, id, straight([500, 60], [300 - inside, 60])));
      const { endBinding } = by(erasedAndBack(all, (one) => one === id || one.startsWith(id.slice(0, 2))), "a");
      assert.deepEqual(endBinding, { elementId: id, focus: 0, gap }, `${id}, ${inside} inside`);
    }
  }
});
test("the end at a round corner of a large diamond gets back to it", () => {
  // Excalidraw draws diamonds with round corners, so the line passes 25 inside this corner of the box. The end is 5 off the line.
  const round = shape("s", 0, 0, 800, 800, { type: "diamond", roundness: { type: 2 } });
  const all = board(round, arrow("a", null, "s", { x: 1000, y: 400, points: [[0, 0], [-220, 0]] }));
  assert.equal(by(erasedAndBack(all, (id) => id === "s"), "a").endBinding?.elementId, "s");
});
test("the ends of an arrow at a long flat shape are told apart", () => {
  // The end lies near the line and far from the box; the start is deeper inside than the reach.
  for (const [type, end] of Object.entries({ ellipse: [150, 34], diamond: [150, 96] })) {
    const all = board(shape("s", 0, 0, 900, 180, { type }), arrow("a", null, "s", straight([450, 90], end)));
    const { startBinding, endBinding } = by(erasedAndBack(all, (id) => id === "s"), "a");
    assert.deepEqual([startBinding?.elementId, endBinding?.elementId], [undefined, "s"], type);
  }
});
test("a part that a newer BOB wrote is there, and its partner stays", () => {
  for (const newer of [["g-tag"], ["g-title"], ["g-tag", "g-title"], ["p-icon"], ["p-caption"], ["p-icon", "p-caption"]]) {
    const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80));
    for (const id of newer) by(all, id).customData.bob.v = 2;
    assert.deepEqual(tidy(all, AROUND), { fixes: [], order: null }, newer.join(" and "));
    assert.deepEqual(wrongs(all, AROUND), []);
  }
});
test("an erased part does not come back beside one that a newer BOB wrote", () => {
  const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80));
  const old = ["g-tag", "g-title", "p-icon"].map((id) => ({ ...by(all, id), id: `old-${id}`, isDeleted: true }));
  for (const id of ["g-tag", "g-title", "p-icon"]) by(all, id).customData = { bob: { ...by(all, id).customData.bob, v: 2 } };
  assert.deepEqual(tidy([...all, ...old], AROUND).fixes, []);
});
test("an end further off than a shape of its size holds one gets the gap that Excalidraw stores", () => {
  // The last number is how far off a shape holds an end: a quarter of its smaller side, but at least 16 and at most 32.
  const sizes = [[40, 40, "rectangle", 16], [100, 300, "rectangle", 25], [100, 100, "diamond", 17.67], [600, 400, "ellipse", 32], [600, 400, "rectangle", 32]];
  for (const [width, height, type, most] of sizes) {
    const gapOf = (off) => {
      const filled = shape("s", 0, 0, width, height, { type, backgroundColor: "#ffd8a8", fillStyle: "solid" });
      const all = board(filled, arrow("a", null, "s", straight([900, height / 2], [width + off, height / 2])));
      return by(erasedAndBack(all, (id) => id === "s"), "a").endBinding?.gap;
    };
    assert.ok(Math.abs(gapOf(most - 0.5) - (most - 0.5)) < 0.01, `${type} ${width} by ${height}: ${gapOf(most - 0.5)}`);
    if (most < 31) assert.equal(gapOf(most + 0.5), 14, `${type} ${width} by ${height}`);
  }
  const deep = board(shape("s", 0, 0, 600, 400, { backgroundColor: "#ffd8a8", fillStyle: "solid" }), arrow("a", null, "s", straight([900, 260], [300, 200])));
  assert.deepEqual(by(erasedAndBack(deep, (id) => id === "s"), "a").endBinding, { elementId: "s", focus: 0, gap: 14 });
});
test("nothing lies inside a shape without a width or a height", () => {
  for (const type of ["rectangle", "ellipse", "diamond"]) {
    for (const [width, height, far] of [[200, 0, [900, 0]], [0, 200, [0, 900]], [0, 0, [900, 300]]]) {
      const all = board(shape("s", 0, 0, width, height, { type, backgroundColor: "#ffd8a8", fillStyle: "solid" }), arrow("a", null, null, straight([900, 700], far)));
      by(all, "s").boundElements = [{ id: "a", type: "arrow" }];
      const { startBinding, endBinding } = by(fixed(all), "a");
      assert.deepEqual([startBinding, endBinding], [null, null], `${type} ${width} by ${height}`);
    }
  }
});
test("a right-angle end at something flat is let go", () => {
  // Its place would be a share of a width or a height that is 0.
  const way = { x: 400, y: 50, points: [[0, 0], [-195, 0], [-195, -50]] };
  const flat = board(shape("s", 0, 0, 200, 0), arrow("a", null, null, way));
  by(flat, "s").boundElements = [{ id: "a", type: "arrow" }];
  for (const all of [flat, board(group("g", 0, 0, 0, 100), arrow("a", null, "g-tag", way)), board(group("g", 0, 0, 200, 0), arrow("a", null, "g-title", way))]) {
    const now = fixed(all);
    const { endBinding, x, y, points } = by(now, "a");
    assert.deepEqual({ endBinding, x, y, points }, { endBinding: null, ...way });
    whole(now, AROUND);
  }
});
test("a piece or a group without a place is left alone, and the rest of the board is not", () => {
  const damages = ["x", "y"].flatMap((field) => [["p-body", field], ["g-group", field]]).concat([["g-group", "width"], ["g-group", "height"]]);
  for (const [id, field] of damages) {
    for (const value of [NaN, Infinity, -Infinity, undefined, null]) {
      for (const elbowed of [true, false]) {
        const way = { elbowed, x: 700, y: 130, points: [[0, 0], [-550, 0]] };
        const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80), piece("q", 500, 80), arrow("a", null, "p-icon", way), arrow("b", null, "g-tag", way));
        by(all, id)[field] = value;
        by(all, "q-icon").x += 40;
        const [now, name] = [fixed(all), `${id} ${field} ${value}`];
        const its = (list) => list.filter((e) => e.id.startsWith(id.slice(0, 2)));
        assert.deepEqual(its(now), its(all), name);
        const arrowTo = id === "p-body" ? "a" : "b";
        assert.deepEqual(by(now, arrowTo), by(all, arrowTo), name);
        assert.equal(by(now, "q-icon").x, by(all, "q-icon").x - 40, name);
        whole(now, AROUND);
      }
    }
  }
});
test("a body without a size gets its size back", () => {
  for (const value of [NaN, Infinity, undefined, null]) {
    const all = board(piece("p", 50, 80));
    Object.assign(by(all, "p-body"), { width: value, height: value });
    assert.deepEqual(fixed(all), piece("p", 50, 80));
  }
});
test("a caption or a title without a size is measured again", () => {
  for (const value of [NaN, Infinity, undefined, null]) {
    for (const field of ["width", "height"]) {
      const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80));
      const right = structuredClone(all);
      for (const id of ["p-caption", "g-title"]) by(all, id)[field] = value;
      assert.deepEqual(fixed(all), right, `${field} ${value}`);
    }
  }
});
test("an arrow without a place is let go and not held at a gap that is no number", () => {
  const all = board(group("g", 0, 0, 200, 100), arrow("a", null, "g-tag", { ...straight([400, 50], [204, 50]), x: "12" }));
  const now = fixed(all);
  assert.equal(by(now, "a").endBinding, null);
  whole(now, AROUND);
});

/** What Excalidraw 0.18.1 makes of a click with the text tool: the text takes the groups of the shape under it. */
const remark = (id, x, y, groupIds, more = {}) => shape(id, x, y, 60, 16, { type: "text", text: "a remark", originalText: "a remark", containerId: null, groupIds, ...more });
const groupsOf = (all, ...ids) => ids.map((id) => by(all, id).groupIds);
/** The same elements in other groups. */
const inGroups = (parts, ...groupIds) => parts.map((e) => ({ ...e, groupIds }));

test("what is written or drawn in a group is no part of its frame, and stays where it is", () => {
  const way = { type: "line", points: [[0, 0], [60, 0]] };
  const strangers = [remark("t", 200, 200, ["g-parts"]), shape("r", 60, 60, 40, 40, { groupIds: ["g-parts"] }), shape("l", 60, 150, 60, 0, { ...way, groupIds: ["g-parts"] }), shape("i", 60, 200, 40, 40, { type: "image", groupIds: ["g-parts"] }), arrow("a", "r", null, { groupIds: ["g-parts"] })];
  const all = board(group("g", 0, 0, 400, 300), strangers);
  const now = fixed(all);
  assert.deepEqual(now, all.map((e) => (e.customData ? e : { ...e, groupIds: [] })));
  assert.equal(tidy(all, AROUND).order, null, "they lie over the frame already");
  assert.deepEqual([...contentsOf("g-group", now)].sort(), ["a", "i", "l", "r", "t"], "they are in the group by their place");
  whole(now, AROUND);
});
test("a remark on a piece is no part of it", () => {
  const all = board(piece("p", 50, 80), remark("t", 60, 90, ["p-parts"]));
  assert.deepEqual(fixed(all), [...piece("p", 50, 80), remark("t", 60, 90, [])]);
});
test("a group that the learner made stays when the frame's goes", () => {
  const all = board(inGroups(group("g", 0, 0, 400, 300), "g-parts", "hand"), remark("t", 200, 200, ["g-parts", "hand"]), shape("r", 60, 60, 40, 40, { groupIds: ["small", "g-parts", "hand"] }), arrow("a", null, null, { groupIds: ["hand"] }));
  const now = fixed(all);
  assert.deepEqual(groupsOf(now, "t", "r", "a", "g-group", "g-tag", "g-title"), [["hand"], ["small", "hand"], ["hand"], ["g-parts", "hand"], ["g-parts", "hand"], ["g-parts", "hand"]]);
  whole(now, AROUND);
});
test("a remark in a copied group is no part of it, whatever name Excalidraw gave the copy's group", () => {
  const all = board(group("g", 0, 0, 400, 300), inGroups(group("g", 500, 0, 400, 300), "xK3").map((e) => ({ ...e, id: `c-${e.id}` })), remark("t", 600, 200, ["xK3"]));
  Object.assign(by(all, "c-g-title"), { containerId: "c-g-tag" });
  by(all, "c-g-tag").boundElements = [{ id: "c-g-title", type: "text" }];
  const now = fixed(all);
  assert.deepEqual(groupsOf(now, "t", "c-g-group", "c-g-tag", "c-g-title"), [[], ["xK3"], ["xK3"], ["xK3"]]);
  whole(now, AROUND);
});
test("a part carries no other piece's group", () => {
  const both = () => board(piece("p", 50, 80), piece("q", 300, 80));
  const right = both();
  for (const groupIds of [["q-parts"], ["p-parts", "q-parts"], ["q-parts", "p-parts"]]) {
    for (const ids of [["p-caption"], ["p-icon"], ["p-body"], ["p-icon", "p-caption", "p-body"]]) {
      const all = both();
      for (const id of ids) by(all, id).groupIds = groupIds;
      assert.deepEqual(fixed(all), right, `${ids} in ${groupIds}`);
    }
  }
  const all = board(piece("p", 50, 80), group("g", 0, 0, 400, 300));
  by(all, "g-group").groupIds = ["p-parts", "hand"];
  assert.deepEqual(groupsOf(fixed(all), "p-body", "g-group", "g-tag"), [["p-parts"], ["g-parts", "hand"], ["g-parts", "hand"]]);
});
test("a piece whose parts lost their own group stays in the learner's", () => {
  const all = board(inGroups(piece("p", 50, 80), "hand"), inGroups(piece("q", 300, 80), "q-parts", "hand"), remark("t", 200, 20, ["hand"]));
  const now = fixed(all);
  assert.deepEqual(groupsOf(now, "p-body", "p-icon", "q-body", "t"), [["p-parts", "hand"], ["p-parts", "hand"], ["q-parts", "hand"], ["hand"]]);
  whole(now, AROUND);
});
test("a rectangle that lost its own group leaves the learner's to the others in it", () => {
  const all = board(group("g", 0, 0, 400, 300), remark("t", 200, 200, ["hand"]), shape("r", 60, 60, 40, 40, { groupIds: ["hand"] }));
  by(all, "g-group").groupIds = ["hand"];
  const now = fixed(all);
  assert.deepEqual(groupsOf(now, "g-group", "g-tag", "g-title", "t", "r"), [["g-parts", "hand"], ["g-parts", "hand"], ["g-parts", "hand"], ["hand"], ["hand"]]);
  whole(now, AROUND);
});
test("what a newer BOB wrote keeps its groups, and a remark on it does not", () => {
  const all = board(inGroups(piece("n", 50, 80), "n-parts", "q-parts"), piece("q", 300, 80), remark("t", 60, 90, ["n-parts", "hand"]));
  by(all, "n-body").customData.bob.v = 2;
  const now = fixed(all);
  assert.deepEqual(now, all.map((e) => (e.id === "t" ? { ...e, groupIds: ["hand"] } : e)));
  whole(now, AROUND);
});
test("a shape from the palette keeps its group, and what is written in it too", () => {
  const mark = { groupIds: ["s-parts"], customData: { bob: { v: 1, role: "shape", owner: "s", shape: "list" } } };
  const label = remark("w", 65, 65, ["s-parts"], { containerId: "s-1" });
  const all = board(shape("s-1", 60, 60, 80, 40, { ...mark, boundElements: [{ id: "w", type: "text" }] }), shape("s-2", 60, 100, 80, 40, mark), label, remark("t", 62, 105, ["s-parts"]));
  const now = fixed(all);
  assert.deepEqual(groupsOf(now, "s-1", "s-2", "w", "t"), [["s-parts"], ["s-parts"], ["s-parts"], []]);
  whole(now, AROUND);
});
test("a remark that an undo gave the frame's group again loses it once more", () => {
  const all = board(group("g", 0, 0, 400, 300), remark("t", 200, 200, ["g-parts"]));
  const first = fixed(all);
  assert.deepEqual(groupsOf(first, "t"), [[]]);
  const undone = first.map((e) => (e.id === "t" ? { ...e, groupIds: ["g-parts"] } : e));
  assert.deepEqual(fixed(undone), first);
  // Erased it is left alone, and it comes back as it was.
  const gone = undone.map((e) => (e.id === "t" ? { ...e, isDeleted: true } : e));
  assert.deepEqual(tidy(gone, AROUND), { fixes: [], order: null });
  assert.deepEqual(fixed(gone.map((e) => ({ ...e, isDeleted: false }))), first);
});
test("words typed at the middle of a group or a piece keep their place and their lines", () => {
  // Close to the middle Excalidraw also writes them into the shape, and breaks them to its width.
  const lines = { text: "a remark\non it", originalText: "a remark on it" };
  for (const [id, groupIds, parts] of [["g-group", ["g-parts"], group("g", 0, 0, 400, 300)], ["p-body", ["p-parts"], piece("p", 50, 80)]]) {
    const all = board(parts, remark("t", 80, 120, groupIds, { ...lines, containerId: id }), remark("one", 80, 160, groupIds, { containerId: id }));
    by(all, id).boundElements = [{ id: "t", type: "text" }, { id: "one", type: "text" }];
    const now = fixed(all);
    // Without `autoResize: false` Excalidraw would put them on one line when they are opened again.
    assert.deepEqual([by(now, "t"), by(now, "one")], [remark("t", 80, 120, [], { ...lines, autoResize: false }), remark("one", 80, 160, [])]);
    assert.deepEqual(by(now, id).boundElements, []);
    whole(now, AROUND);
  }
});
test("a stranger in a family is said in words", () => {
  const all = board(group("g", 0, 0, 400, 300), piece("p", 50, 80), remark("t", 200, 200, ["g-parts"]));
  by(all, "p-icon").groupIds = ["p-parts", "g-parts"];
  const found = wrongs(all, AROUND).filter((words) => words.includes("is no part of"));
  assert.deepEqual(found, ["p-icon is no part of g-parts", "t is no part of g-parts"]);
});
test("a caption of wide letters is laid out anew in one pass, and the name stays as it was typed", () => {
  const family = "\u{1F468}\u200d\u{1F469}\u200d\u{1F467}";
  const names = { "支付服务网关管理平台系统": "支付服务网关管\n理平台系统", "결제 서비스 관리자": "결제 서비스\n관리자", [`支付服务网关台${family}`]: `支付服务网关台\n${family}`, ["支".repeat(60)]: `${"支".repeat(7)}\n${"支".repeat(7)}\n${"支".repeat(7)}...` };
  for (const [label, shown] of Object.entries(names)) {
    // As a board from before has it: all in one line.
    const all = board(piece("p", 50, 80), piece("q", 200, 80));
    by(all, "p-body").customData.bob.label = label;
    Object.assign(by(all, "p-caption"), { text: label, width: 14 * label.length, x: 98 - 7 * label.length });
    const now = fixed(all);
    assert.equal(by(now, "p-caption").text, shown);
    assert.equal(by(now, "p-body").customData.bob.label, label);
    const others = (list) => list.filter((e) => !["p-caption", "p-body"].includes(e.id));
    assert.deepEqual(others(now), others(all));
    whole(now, AROUND);
  }
});
test("a stored name of a million letters does not hold up the board", () => {
  const letters = "支付服务网关管理平台".repeat(100_000);
  const all = board(piece("p", 50, 80), group("g", 0, 300, 400, 300));
  for (const id of ["p-body", "g-group"]) by(all, id).customData.bob.label = letters;
  const began = performance.now();
  const now = fixed(all);
  whole(now, AROUND);
  const took = performance.now() - began;
  assert.deepEqual([by(now, "p-caption").text, by(now, "g-title").text], ["支付服务网关管\n理平台支付服务\n网关管理平台支...", letters.slice(0, 60)]);
  assert.ok(took < 1000, `${Math.round(took)} ms`);
});
