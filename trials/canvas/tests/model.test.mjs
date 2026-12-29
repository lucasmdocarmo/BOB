import { test } from "node:test";
import assert from "node:assert/strict";
import { arrowSkeleton, filling, groupSkeletons, pieceSkeletons, urlShortener } from "../src/model.ts";
import { contentsOf, groupOf } from "../src/nesting.ts";

const bobOf = (s) => s.customData?.bob;
/** Skeletons as the logic meets them on the canvas. */
const asElements = (skeletons) =>
  skeletons.map((s) => ({ isDeleted: false, groupIds: [], ...s, startBinding: s.start && { elementId: s.start.id }, endBinding: s.end && { elementId: s.end.id } }));
const drawn = (a) => a.points.map(([x, y]) => [a.x + x, a.y + y]);

test("the body is last, invisible and still solid", () => {
  const made = pieceSkeletons({ id: "p1", kind: "cache", name: "Link cache", x: 10, y: 20 });
  assert.deepEqual(made.map((s) => bobOf(s).role), ["icon", "caption", "body"]);
  const body = made.at(-1);
  assert.equal(body.type, "rectangle");
  assert.equal(body.backgroundColor, "#ffffff01");
  assert.equal(body.strokeColor, "transparent");
  assert.equal(body.fillStyle, "solid", "any other fill would let presses and arrows through");
  assert.deepEqual([body.x, body.y, body.width, body.height], [10, 20, 96, 104]);

  assert.equal(new Set(made.map((s) => s.groupIds.join())).size, 1);
  assert.equal(made[0].groupIds.length, 1);
  assert.deepEqual([...new Set(made.map((s) => bobOf(s).owner))], ["p1"]);
  assert.ok(made.every((s) => bobOf(s).v === 1 && bobOf(s).kind === "cache" && bobOf(s).name === "Link cache"));

  const icon = made[0];
  assert.deepEqual([icon.type, icon.x, icon.y, icon.width, icon.height], ["image", 34, 20, 48, 48]);
});

test("a group has a tag of its own, and its colours follow its level", () => {
  const [box, tag] = groupSkeletons({ id: "g1", name: "Region", x: 0, y: 0, width: 400, height: 300, level: 0 });
  assert.deepEqual([bobOf(box).role, bobOf(tag).role], ["group", "tag"]);
  assert.deepEqual([bobOf(box).owner, bobOf(tag).owner], ["g1", "g1"]);
  assert.deepEqual(box.groupIds, tag.groupIds);
  assert.deepEqual([box.strokeColor, box.backgroundColor], ["#b5762a", "#3a2f1c"]);
  assert.equal(box.fillStyle, "solid");
  const at = (level) => groupSkeletons({ id: "g", name: "G", x: 0, y: 0, width: 9, height: 9, level })[0];
  assert.deepEqual([at(1).strokeColor, at(1).backgroundColor], ["#5b3fd6", "#261d3d"]);
  assert.deepEqual([at(2).strokeColor, at(2).backgroundColor], ["#2f6fb0", "#1a2a35"]);
  assert.equal(at(5).strokeColor, "#2f6fb0", "deeper ones look like the deepest");
});

test("arrows start and end on bodies", () => {
  const body = (id, x, y) => pieceSkeletons({ id, kind: "service", name: id, x, y }).at(-1);
  const a = body("a", 0, 0);
  const beside = arrowSkeleton({ id: "x", from: a, to: body("b", 300, 0) });
  assert.deepEqual([beside.start.id, beside.end.id], [a.id, body("b", 0, 0).id]);
  assert.equal(beside.elbowed, true);
  assert.equal(beside.strokeStyle, "solid");
  assert.equal(beside.label, undefined);
  // Excalidraw keeps five pixels between a right-angle arrow and what it is attached to, and moves any other end.
  assert.deepEqual(drawn(beside), [[101, 52], [295, 52]]);

  const below = arrowSkeleton({ id: "y", from: a, to: body("c", 200, 300), label: "read", later: true });
  assert.equal(below.strokeStyle, "dashed");
  assert.equal(below.label.text, "read");
  assert.deepEqual(drawn(below), [[48, 109], [48, 202], [248, 202], [248, 295]]);

  assert.deepEqual(drawn(arrowSkeleton({ id: "z", from: body("d", 300, 40), to: a })), [[295, 92], [198, 92], [198, 52], [101, 52]]);
});

test("the first drawing nests as it looks", () => {
  const { skeletons, findings } = urlShortener("t");
  const all = asElements(skeletons);
  const named = (role, name) => all.find((e) => bobOf(e)?.role === role && bobOf(e).name === name);
  const region = named("group", "Region");
  assert.equal(groupOf(named("group", "Services"), all), region.id);
  assert.equal(groupOf(named("group", "Data"), all), region.id);
  const bodiesIn = (id) => [...contentsOf(id, all)].filter((i) => bobOf(all.find((e) => e.id === i))?.role === "body").length;
  assert.equal(bodiesIn(named("group", "Services").id), 3);
  assert.equal(bodiesIn(named("group", "Data").id), 2);
  assert.deepEqual(all.filter((e) => e.type === "arrow" && !contentsOf(region.id, all).has(e.id)), [], "Region holds every arrow");
  assert.equal(all.filter((e) => e.strokeStyle === "dashed").length, 1);
  assert.deepEqual(findings.map((f) => f.level).sort(), ["critical", "mistake", "warning"]);
  assert.ok(findings.every((f) => all.some((e) => e.id === f.bodyId && bobOf(e).role === "body")));
  assert.equal(new Set(all.map((e) => e.id)).size, all.length);
});

test("filling adds the pieces asked for, all inside the larger region", () => {
  const first = urlShortener("t").skeletons;
  const region = first.find((s) => bobOf(s)?.name === "Region");
  const { skeletons, width, height } = filling(region, 75, "f");
  const all = asElements([...first.map((s) => (s === region ? { ...s, width, height } : s)), ...skeletons]);
  const inside = contentsOf(region.id, all);
  assert.equal(all.filter((e) => bobOf(e)?.role === "body" && inside.has(e.id)).length, 80);
  assert.deepEqual(all.filter((e) => e.id !== region.id && !bobOf(e)?.owner.startsWith(region.id) && !inside.has(e.id)).map((e) => e.id), []);
  assert.equal(new Set(all.map((e) => e.id)).size, all.length);
  assert.equal(filling(region, 0, "f").skeletons.length, 0);
});
