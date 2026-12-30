// The mark on an arrow that hangs loose, and what a piece becomes when it is switched to another part.
import assert from "node:assert/strict";
import { test } from "node:test";
import { entry } from "../../src/catalogue/catalogue.ts";
import { changed, halfAttached, switched } from "../../src/pieces/marks.ts";
import { arrow, board, by, piece, shape } from "./help/elements.mjs";

test("an arrow attached at one end only is marked at its free end", () => {
  const all = board(piece("p", 50, 80), piece("q", 250, 80), arrow("both", "p-body", "q-body"), arrow("half", "p-body", null, { x: 150, y: 130, points: [[0, 0], [40, 10]] }), arrow("none", null, null));
  assert.deepEqual(halfAttached(all), [{ arrowId: "half", x: 190, y: 140 }]);
  for (const id of ["q-icon", "q-caption", "q-body"]) by(all, id).isDeleted = true;
  assert.deepEqual(halfAttached(all).map((m) => m.arrowId), ["both", "half"]);
  assert.deepEqual(halfAttached(all.filter((e) => !e.id.startsWith("q-"))).map((m) => m.arrowId), ["both", "half"]);   // after a reload the erased piece is not there at all
});
test("switching a piece keeps a name of the learner's own", () => {
  const cache = { v: 1, role: "body", owner: "p", catalogue: "cache", kind: "cache", generic: null, technology: null, label: "Cache", note: "hot links" };
  assert.deepEqual(switched(cache, entry("redis"), entry("cache")), { ...cache, catalogue: "redis", generic: "cache", technology: "Redis", label: "Redis" });
  assert.equal(switched({ ...cache, label: "Link cache" }, entry("redis"), entry("cache")).label, "Link cache");
  const back = switched({ ...cache, catalogue: "redis", generic: "cache", technology: "Redis", label: "Redis" }, entry("cache"), entry("redis"));
  assert.deepEqual([back.catalogue, back.generic, back.technology, back.label], ["cache", null, null, "Cache"]);
});

// The tests above are the plan's. The ones below pin what they leave open.
test("the mark lies where the free end is drawn, whichever end that is", () => {
  const more = { x: 150, y: 130, points: [[0, 0], [40, 0]] };
  const all = board(piece("p", 50, 80), arrow("start", null, "p-body", more), arrow("turned", "p-body", null, { ...more, elbowed: false, angle: Math.PI / 2 }));
  const [start, turned] = halfAttached(all);
  assert.deepEqual(start, { arrowId: "start", x: 150, y: 130 });
  // Excalidraw keeps the points as they were before the turn, and turns them round their middle at (170, 130).
  assert.deepEqual([turned.arrowId, Math.round(turned.x), Math.round(turned.y)], ["turned", 170, 150]);
});
test("an erased arrow has no mark, and one attached to a shape drawn by hand is attached", () => {
  const all = board(piece("p", 50, 80), shape("s", 300, 80, 50, 50), arrow("gone", "p-body", null, { isDeleted: true }), arrow("toShape", "p-body", "s"));
  assert.deepEqual(halfAttached(all), []);
  by(all, "s").isDeleted = true;
  assert.deepEqual(halfAttached(all).map((m) => m.arrowId), ["toShape"]);
});
test("a piece whose old entry is gone is still switched, and a technology's own name goes with it", () => {
  const old = { v: 1, role: "body", owner: "p", catalogue: "gone-db", kind: "cache", generic: "cache", technology: "GoneDB", label: "GoneDB", note: "" };
  assert.equal(switched(old, entry("redis"), undefined).label, "Redis");
  assert.equal(switched({ ...old, label: "Sessions" }, entry("redis"), undefined).label, "Sessions");
  const generic = { ...old, generic: null, technology: null };
  assert.equal(switched(generic, entry("redis"), undefined).label, "GoneDB", "nothing says that this name was not the learner's");
});
test("the name follows also when the catalogue has renamed the old entry since", () => {
  const old = { v: 1, role: "body", owner: "p", catalogue: "redis", kind: "cache", generic: "cache", technology: "Redis Cache", label: "Redis Cache", note: "" };
  assert.equal(switched(old, entry("valkey"), entry("redis")).label, entry("valkey").name, "the name that it had then");
  assert.equal(switched({ ...old, label: "Redis" }, entry("valkey"), entry("redis")).label, entry("valkey").name, "the name that it has now");
  assert.equal(switched({ ...old, label: "Sessions" }, entry("valkey"), entry("redis")).label, "Sessions");
});
test("switching a piece to another kind takes that kind, and leaves the old data as it was", () => {
  const cache = { v: 1, role: "body", owner: "p", catalogue: "cache", kind: "cache", generic: null, technology: null, label: "Cache", note: "hot links" };
  const before = structuredClone(cache);
  const queue = switched(cache, entry("queue"), entry("cache"));
  assert.deepEqual([queue.kind, queue.label, queue.note, queue.owner], [entry("queue").kind, "Queue", "hot links", "p"]);
  assert.notEqual(queue.kind, cache.kind);
  assert.deepEqual(cache, before);
});

const PIECE = { v: 1, role: "body", owner: "p", catalogue: "cache", kind: "cache", generic: null, technology: null, label: "Cache", note: "" };
const GROUP = { v: 1, role: "group", owner: "g", group: "region", label: "Region", note: "" };
test("a piece and a group take a name and a note, and nothing else changes on them", () => {
  assert.deepEqual(changed(PIECE, { label: "  Hot   links " }), { ...PIECE, label: "Hot links" });
  assert.deepEqual(changed(GROUP, { note: "Dublin" }), { ...GROUP, note: "Dublin" });
  assert.deepEqual(changed(PIECE, { catalogue: "redis" }), switched(PIECE, entry("redis"), entry("cache")));
});
test("a group takes the name of its new type only while it is still called after the old one", () => {
  assert.deepEqual(changed(GROUP, { group: "vpc" }), { ...GROUP, group: "vpc", label: "VPC" });
  assert.deepEqual(changed({ ...GROUP, label: "Dublin" }, { group: "vpc" }), { ...GROUP, group: "vpc", label: "Dublin" });
});
test("what makes no difference is no change", () => {
  const same = [[PIECE, { label: "Cache" }], [PIECE, { label: "   " }], [PIECE, { note: "" }], [PIECE, { catalogue: "cache" }], [GROUP, { group: "region" }], [GROUP, {}]];
  for (const [bob, to] of same) assert.equal(changed(bob, to), null, JSON.stringify(to));
  // Nor is a part or a type that there is not, or one of the other kind.
  for (const [bob, to] of [[PIECE, { catalogue: "gone-db" }], [GROUP, { group: "gone" }], [PIECE, { group: "vpc" }], [GROUP, { catalogue: "redis" }]]) assert.equal(changed(bob, to), null, JSON.stringify(to));
});
