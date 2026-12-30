// What a piece does or keeps: a short list in its outline, or under it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { entry, typesOf } from "../../src/catalogue/catalogue.ts";
import { bobOf, roleOf } from "../../src/pieces/bob.ts";
import { designOf } from "../../src/pieces/design.ts";
import { cleanDetails } from "../../src/pieces/details.ts";
import { changed } from "../../src/pieces/marks.ts";
import { figureOf, layoutOf } from "../../src/pieces/piece.ts";
import { applied, tidy } from "../../src/pieces/tidy.ts";
import { AROUND, by, fixed, made, measured, piece, whole } from "./help/elements.mjs";

const BOX = { shown: "drawn", catalogue: "service", kind: "compute", label: "Booking" };
const STORE = { shown: "drawn", catalogue: "postgresql", kind: "data", generic: "sql", label: "Seats" };
const looks = (own) => ({ technology: null, generic: null, ...own });

test("details are cleaned, and a box has three at most", () => {
  assert.deepEqual(cleanDetails("  take a seat \n\n pay\nsend\nmore", "box"), ["take a seat", "pay", "send"]);
  assert.equal(cleanDetails("a\nb\nc\nd\ne\nf\ng", "cylinder").length, 6);
  assert.equal(cleanDetails("a\nb\nc\nd", "tube").length, 3);
  assert.deepEqual(cleanDetails("a", "person"), []);
  assert.equal(cleanDetails("x".repeat(90), "box")[0].length, 40);
});

test("the list of a box is in its outline, and that of a store under it", () => {
  const details = ["seat", "order", "hold"];
  const [box, store] = [BOX, STORE].map((own) => layoutOf({ ...looks(own), details }, measured));
  assert.ok(box.kept.y + box.kept.height <= box.outline.height && box.kept.y >= box.name.y + box.name.height);
  assert.equal(box.outline.height, box.body.height);
  assert.ok(store.kept.y >= store.outline.height);
  assert.equal(store.outline.height, layoutOf(looks(STORE), measured).outline.height);
});

test("a list makes a drawn piece higher and keeps the middle of its outline", () => {
  for (const own of [BOX, STORE]) {
    const all = piece("a", 0, 0, {}, own);
    const at = (e) => { const { x, y, width, height } = figureOf(e); return [x + width / 2, y + height / 2]; };
    const bob = changed(bobOf(by(all, "a-body")), { details: ["take a seat", "pay"] });
    const next = fixed(all.map((e) => (e.id === "a-body" ? { ...e, customData: { bob } } : e)));
    assert.ok(by(next, "a-body").height > by(all, "a-body").height);
    assert.deepEqual(at(by(next, "a-body")), at(by(all, "a-body")));
    assert.equal(by(next, "a-kept").text, "take a seat\npay");
    whole(next, AROUND);
    const none = fixed(next.map((e) => (e.id === "a-body" ? { ...e, customData: { bob: changed(bob, { details: [] }) } } : e)));
    assert.equal(by(none, "a-kept").isDeleted, true);
    assert.equal(by(none, "a-body").height, by(all, "a-body").height);
    whole(none, AROUND);
  }
});

test("an icon shows no details, and keeps them", () => {
  const all = piece("a", 0, 0, {}, { ...STORE, details: ["seat", "order"] });
  const to = (from, shown) => applied(from, tidy(from, { ...AROUND, shown }), made);
  const icon = to(all, "icon");
  assert.ok(!icon.some((e) => !e.isDeleted && roleOf(e) === "kept"));
  whole(icon, AROUND);
  const back = to(icon, "drawn");
  assert.deepEqual(bobOf(by(back, "a-body")).details, ["seat", "order"]);
  assert.ok(back.some((e) => !e.isDeleted && roleOf(e) === "kept"));
  whole(back, AROUND);
});

test("a damaged list counts as none", () => {
  for (const details of ["seat", [1], null]) {
    const [body] = piece("a", 0, 0, {}, BOX).slice(-1);
    body.customData.bob.details = details;
    assert.equal(bobOf(body).details, undefined);
  }
});

test("Claude is told what a piece does or keeps", () => {
  const all = [...piece("a", 0, 0, {}, { ...BOX, details: ["pay"] }), ...piece("b", 300, 0)];
  assert.deepEqual(designOf(all, new Set()).pieces.map((each) => each.details), [["pay"], []]);
});

test("Redis is a cache and a key-value store, and still stands under Cache", () => {
  assert.deepEqual(typesOf(entry("redis")), ["cache", "key-value"]);
  assert.deepEqual(typesOf(entry("cache")), ["cache"]);
  assert.equal(entry("redis").kind, "cache");
});
