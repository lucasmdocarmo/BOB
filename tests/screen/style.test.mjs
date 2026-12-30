// Boards that look drawn, and boards of icons: whose word counts, and what a switch changes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { bobOf, roleOf } from "../../src/pieces/bob.ts";
import { wrongs } from "../../src/pieces/check.ts";
import { changed } from "../../src/pieces/marks.ts";
import { figureOf } from "../../src/pieces/piece.ts";
import { shapeSkeletons } from "../../src/pieces/shapes.ts";
import { styleOf, styled } from "../../src/pieces/style.ts";
import { applied, tidy } from "../../src/pieces/tidy.ts";
import { AROUND, arrow, board, by, fixed, group, made, piece, shape, whole } from "./help/elements.mjs";

const DRAWN = { shown: "drawn" };
/** Another look for the whole board, as the switch does it. */
const switched = (all, shown) => applied(all, tidy(all, { ...AROUND, shown }), made);
const live = (all) => all.filter((e) => !e.isDeleted);
const partsOf = (all, owner) => live(all).filter((e) => bobOf(e)?.owner === owner).map(roleOf).sort();
const bodyOf = (all, owner) => bobOf(by(all, `${owner}-body`));
const middle = (all, owner) => {
  const { x, y, width, height } = figureOf(by(all, `${owner}-body`));
  return [x + width / 2, y + height / 2];
};
/** What shows, without what the erased parts of the other look left behind. */
const plain = (all) => live(all).map(({ boundElements, lineHeight, ...e }) => ({ ...e, bound: boundElements.length })).sort((a, b) => (a.id < b.id ? -1 : 1));

test("the hindmost piece that did not choose alone says how a board looks", () => {
  assert.equal(styleOf([], "drawn"), "drawn");
  assert.equal(styleOf([], "icon"), "icon");
  assert.equal(styleOf(piece("old", 0, 0), "drawn"), "icon");
  assert.equal(styleOf(piece("new", 0, 0, {}, DRAWN), "icon"), "drawn");
  const alone = piece("a", 0, 0);
  bobOf(alone.at(-1)).alone = true;
  assert.equal(styleOf([...alone, ...piece("b", 200, 0, {}, DRAWN)], "icon"), "drawn");
  assert.equal(styleOf(piece("gone", 0, 0).map((e) => ({ ...e, isDeleted: true })), "drawn"), "drawn");
});

test("a drawn piece is whole as it is made", () => {
  for (const [catalogue, kind] of [["service", "compute"], ["postgresql", "data"], ["kafka", "messaging"], ["user", "edge"]]) {
    const all = piece("a", 0, 0, {}, { ...DRAWN, catalogue, kind, label: "Seats of a hall" });
    assert.deepEqual(wrongs(all, AROUND), [], catalogue);
  }
});

test("a piece that comes from the other look takes the look of the board", () => {
  const all = fixed([...piece("a", 0, 0, {}, DRAWN), ...piece("b", 300, 0)]);
  assert.deepEqual(partsOf(all, "b"), ["body", "caption", "outline"]);
  assert.equal(bodyOf(all, "b").shown, "drawn");
  whole(all, AROUND);
  const back = fixed([...piece("a", 0, 0), ...piece("b", 300, 0, {}, DRAWN)]);
  assert.deepEqual(partsOf(back, "b"), ["body", "caption", "icon"]);
  whole(back, AROUND);
});

test("a piece that chose alone keeps its look, and the board its own", () => {
  const other = piece("b", 300, 0, {}, DRAWN);
  bobOf(other.at(-1)).alone = true;
  const all = [...piece("a", 0, 0), ...other];
  whole(all, AROUND);
  assert.deepEqual(partsOf(switched(all, "icon"), "b"), ["body", "caption", "outline"]);
});

/** An arrow of 242 between two icons in a row, 5 off either body. */
const held = (id, share) => ({ elementId: `${id}-body`, fixedPoint: [share, 1 / 3], focus: 0, gap: 0 });
const ALONG = { x: 77, y: 24, width: 242, points: [[0, 0], [242, 0]], startBinding: held("a", 1 + 5 / 48), endBinding: held("b", -5 / 48) };
const rounded = (value) => JSON.parse(JSON.stringify(value), (_, each) => (typeof each === "number" ? Math.round(each * 1000) / 1000 : each));

test("there and back leaves a board as it was", () => {
  const before = board(piece("a", 0, 0), piece("b", 300, 0, {}, { label: "Seats", catalogue: "postgresql", kind: "data", generic: "sql", technology: "PostgreSQL" }), arrow("x", "a-body", "b-body", ALONG), group("g", -100, -100, 700, 400), shape("s", 0, 500, 50, 50, { roughness: 0 }));
  const start = fixed(before);
  const drawn = switched(start, "drawn");
  whole(drawn, AROUND);
  assert.deepEqual(partsOf(drawn, "b"), ["body", "caption", "outline", "small"]);
  assert.equal(by(drawn, "s").roughness, 1);
  const [x, y] = [by(drawn, "x").x, by(drawn, "x").y];
  assert.deepEqual([x, y], [by(drawn, "a-body").x + by(drawn, "a-body").width + 5, 24], "its arrow is on the edge of the box");
  assert.equal(by(drawn, "g-title").fontFamily, 8);
  const back = switched(drawn, "icon");
  whole(back, AROUND);
  assert.deepEqual(rounded(plain(back)), rounded(plain(start)));
});

test("a switch keeps the middle of every piece", () => {
  const start = fixed([...piece("a", 0, 0), ...piece("b", 300, 40, {}, { catalogue: "user", kind: "edge", label: "Buyer" })]);
  const drawn = switched(start, "drawn");
  for (const owner of ["a", "b"]) assert.deepEqual(middle(drawn, owner), middle(start, owner));
});

test("another name leaves the middle of a drawn piece where it is", () => {
  const all = piece("a", 0, 0, {}, DRAWN);
  const at = middle(all, "a");
  Object.assign(bobOf(by(all, "a-body")), { label: "A much longer name for this cache, on three lines" });
  const next = fixed(all);
  assert.deepEqual(middle(next, "a"), at);
  whole(next, AROUND);
});

test("a piece of another type gets another outline", () => {
  const all = piece("a", 0, 0, {}, DRAWN);
  Object.assign(bobOf(by(all, "a-body")), { catalogue: "service", kind: "compute" });
  const next = fixed(all);
  assert.deepEqual(live(next).filter((e) => roleOf(e) === "outline").map((e) => e.type), ["rectangle"]);
  whole(next, AROUND);
});

test("what was picked by hand stays, and all else takes the look", () => {
  const box = shape("s", 0, 0, 9, 9, { roughness: 2 });
  assert.deepEqual(styled("drawn", box), {});
  assert.deepEqual(styled("drawn", { ...box, roughness: 0 }), { roughness: 1 });
  assert.deepEqual(styled("icon", { ...box, roughness: 1 }), { roughness: 0 });
  // The lines that BOB draws. Of others only what is a look's changes: how thick they are was picked by hand.
  assert.deepEqual(styled("drawn", { ...box, roughness: 0, strokeWidth: 1 }), { roughness: 2, strokeWidth: 2 });
  assert.deepEqual(styled("icon", { ...box, roughness: 2, strokeWidth: 2 }), { roughness: 0, strokeWidth: 1 });
  assert.deepEqual(styled("icon", { ...box, roughness: 1, strokeWidth: 2 }), { roughness: 0 });
  assert.deepEqual(styled("icon", { ...box, roughness: 2, strokeWidth: 1 }), {});
  const words = { ...box, type: "text", roughness: 1, fontFamily: 5 };
  assert.deepEqual(styled("drawn", words), {});
  assert.deepEqual(styled("drawn", { ...words, fontFamily: 2 }), { fontFamily: 8, lineHeight: 1.25 });
});

test("the outline turns with the look of the board", () => {
  const all = piece("a", 0, 0, {}, DRAWN);
  const light = applied(all, tidy(all, { ...AROUND, look: "light", turned: true }), made);
  assert.deepEqual([by(light, "a-outline").strokeColor, by(light, "a-caption").strokeColor], ["#c02f3c", "#1e1e1e"]);
  whole(light, { ...AROUND, look: "light" });
});

test("a part of a drawn piece that is lost comes back", () => {
  for (const lost of ["outline", "caption"]) {
    const all = piece("a", 0, 0, {}, DRAWN).filter((e) => roleOf(e) !== lost);
    whole(fixed(all), AROUND);
  }
});

test("one piece can look other than its board, and like it again", () => {
  const all = fixed([...piece("a", 0, 0), ...piece("b", 300, 0)]);
  const at = middle(all, "b");
  const chose = (alone, shown) => all.map((e) => (e.id === "b-body" ? { ...e, customData: { bob: changed(bobOf(e), { look: { shown, alone } }) ?? bobOf(e) } } : e));
  const next = fixed(chose(true, "drawn"));
  whole(next, AROUND);
  assert.deepEqual([partsOf(next, "b").includes("outline"), partsOf(next, "a").includes("icon")], [true, true]);
  assert.deepEqual(middle(next, "b"), at);
  assert.equal(changed(bodyOf(all, "b"), { look: { shown: "icon", alone: false } }), null);
});

test("lettering that came late has everything measured again, once", () => {
  const wider = (words, font, family) => { const size = AROUND.measure(words, font, family); return family === 8 ? { ...size, width: size.width + 40 } : size; };
  const all = fixed([...piece("a", 0, 0, {}, { ...DRAWN, label: "Seats of a big hall" }), shape("t", 0, 300, 70, 16, { type: "text", text: "a remark", originalText: "a remark", fontSize: 16, fontFamily: 8, containerId: null })]);
  const late = { ...AROUND, measure: wider };
  assert.deepEqual(tidy(all, late).fixes, [], "without a word nothing is measured again");
  const next = applied(all, tidy(all, { ...late, anew: true }), made);
  assert.equal(by(next, "a-caption").width, by(all, "a-caption").width + 40);
  assert.deepEqual([by(next, "t").x, by(next, "t").width], [0, wider("a remark", 16, 8).width]);
  assert.deepEqual(middle(next, "a"), middle(all, "a"));
  whole(next, late);
  assert.deepEqual(tidy(next, { ...late, anew: true }).fixes, []);
});

test("words that were given a width by hand keep it", () => {
  const all = [shape("t", 0, 0, 200, 48, { type: "text", text: "a remark", originalText: "a remark", fontSize: 16, fontFamily: 2, containerId: null, autoResize: false })];
  assert.equal(by(switched(all, "drawn"), "t").width, 200);
});

test("the words in a shape of the palette have the letters of the board", () => {
  const words = shapeSkeletons({ owner: "s", shape: "list", x: 0, y: 0, ink: "#000", shown: "drawn" }).filter((e) => e.type === "text" || e.label);
  assert.ok(words.length > 0);
  for (const e of words) assert.equal((e.label ?? e).fontFamily, 8);
});
