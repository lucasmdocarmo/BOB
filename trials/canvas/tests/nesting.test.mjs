import { test } from "node:test";
import assert from "node:assert/strict";
import { alone, contentsOf, groupOf, pressed } from "../src/nesting.ts";

const bob = (role, owner) => ({ bob: { v: 1, role, owner, kind: "service", name: owner } });
const el = (id, type, x, y, width, height, more = {}) => ({ id, type, x, y, width, height, isDeleted: false, groupIds: [], ...more });

const group = (id, x, y, width, height) => [
  el(id, "rectangle", x, y, width, height, { groupIds: [`${id}-parts`], customData: bob("group", id) }),
  el(`${id}-tag`, "rectangle", x + 8, y + 8, 60, 20, { groupIds: [`${id}-parts`], customData: bob("tag", id) }),
];
const piece = (id, x, y, gid = `${id}-parts`, prefix = id) => [
  el(`${prefix}-icon`, "image", x + 24, y, 48, 48, { groupIds: [gid], customData: bob("icon", id) }),
  el(`${prefix}-caption`, "text", x + 20, y + 56, 56, 16, { groupIds: [gid], customData: bob("caption", id) }),
  el(`${prefix}-body`, "rectangle", x, y, 96, 104, { groupIds: [gid], customData: bob("body", id) }),
];
const arrow = (id, from, to) =>
  el(id, "arrow", 0, 0, 10, 10, { startBinding: from && { elementId: from }, endBinding: to && { elementId: to } });

/** Region > Services > (a, b), Region > Data > c, loose d. */
const scene = () => [
  ...group("region", 0, 0, 1000, 800),
  ...group("services", 50, 50, 500, 300),
  ...group("data", 50, 400, 500, 300),
  ...piece("a", 80, 100),
  ...piece("b", 300, 100),
  ...piece("c", 80, 450),
  ...piece("d", 1200, 100),
  arrow("ab", "a-body", "b-body"),
  arrow("ac", "a-body", "c-body"),
  arrow("ad", "a-body", "d-body"),
  arrow("half", "a-body", null),
];
const at = (all, id) => all.find((e) => e.id === id);
const without = (all, ...ids) => all.map((e) => (ids.includes(e.id) ? { ...e, isDeleted: true } : e));
const sorted = (set) => [...set].sort();
const parts = (...owners) => owners.flatMap((o) => [`${o}-body`, `${o}-caption`, `${o}-icon`]);

test("a piece belongs to the smallest group around its centre", () => {
  const all = scene();
  assert.equal(groupOf(at(all, "a-body"), all), "services");
  assert.equal(groupOf(at(all, "a-icon"), all), "services", "a part answers for its piece");
  assert.equal(groupOf(at(all, "d-body"), all), null);

  // Services ends at x 550: this body's centre is at 548, and nearly half of it is outside.
  const edge = [...all, ...piece("e", 500, 100)];
  assert.equal(groupOf(at(edge, "e-body"), edge), "services");
  const past = [...all, ...piece("e", 504, 100)];
  assert.equal(groupOf(at(past, "e-body"), past), "region");
});

test("groups belong to larger groups, never to themselves", () => {
  const all = scene();
  assert.equal(groupOf(at(all, "services"), all), "region");
  assert.equal(groupOf(at(all, "region"), all), null);

  const twins = [...group("one", 0, 0, 200, 200), ...group("two", 10, 10, 200, 200)];
  assert.equal(groupOf(at(twins, "one"), twins), null);
  assert.equal(groupOf(at(twins, "two"), twins), null);
});

test("a group's contents go all the way down", () => {
  const all = scene();
  const inside = contentsOf("region", all);
  assert.deepEqual(sorted(inside), ["ab", "ac", "data", "data-tag", "services", "services-tag", ...parts("a", "b", "c")].sort());
  assert.ok(![...inside].some((id) => id.startsWith("d-")), "nothing of the loose piece");
  assert.ok(!inside.has("region"), "a group is not inside itself");
});

test("an arrow goes along when both its ends do", () => {
  const all = scene();
  assert.ok(contentsOf("services", all).has("ab"));
  assert.ok(!contentsOf("services", all).has("ac"));
  assert.ok(contentsOf("region", all).has("ac"));
  assert.ok(!contentsOf("region", all).has("ad"), "one end is outside");
  assert.ok(!contentsOf("region", all).has("half"), "one end is on nothing");
});

test("pressing a piece inside a group takes the piece alone", () => {
  const all = scene();
  assert.equal(pressed(at(all, "a-body"), all), null);
  assert.equal(pressed(null, all), null);
  const services = ["ab", "services", "services-tag", ...parts("a", "b")].sort();
  assert.deepEqual(sorted(pressed(at(all, "services"), all)), services);
  assert.deepEqual(sorted(pressed(at(all, "services-tag"), all)), services);
});

test("a piece pressed while its group is still selected leaves the group behind", () => {
  // Moving Services leaves it selected with everything in it, and Excalidraw drags whatever is selected.
  const all = scene();
  const selected = pressed(at(all, "services"), all);
  assert.deepEqual(sorted(alone(at(all, "a-body"), all, selected)), parts("a").sort());
  assert.deepEqual(sorted(alone(at(all, "ab"), all, selected)), ["ab"], "an arrow too");
  assert.equal(alone(at(all, "services"), all, selected), null, "a group is not a piece");
  assert.equal(alone(at(all, "a-body"), all, new Set(parts("a", "b"))), null, "pieces chosen together stay together");
  assert.equal(alone(null, all, selected), null);
});

test("erased elements count for nothing", () => {
  const noServices = without(scene(), "services", "services-tag");
  assert.equal(groupOf(at(noServices, "a-body"), noServices), "region");
  assert.equal(pressed(at(noServices, "services"), noServices), null);

  const noB = without(scene(), "b-icon", "b-caption", "b-body");
  assert.deepEqual(sorted(contentsOf("services", noB)), parts("a").sort(), "neither the piece nor the arrow to it");
  const noArrow = without(scene(), "ab");
  assert.ok(!contentsOf("services", noArrow).has("ab"));
});

test("a copy of a piece is a piece of its own", () => {
  // Excalidraw gives a copy new element and group ids, and keeps its customData, owner included.
  const all = [...scene(), ...piece("a", 1200, 400, "copied", "copy")];
  assert.ok(!contentsOf("region", all).has("copy-body"));
  assert.deepEqual(sorted(alone(at(all, "a-body"), all, new Set(["region"]))), parts("a").sort());
});
