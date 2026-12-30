import { test } from "node:test";
import assert from "node:assert/strict";
import { alone, among, contentsOf, depthOf, groupOf, partsOf, pressed, together } from "../../src/pieces/nesting.ts";
import { arrow, by, group, piece, shape } from "./help/elements.mjs";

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
  arrow("half", "a-body", null, { points: [[0, 0], [1500, 0]] }),
];
const without = (all, ...ids) => all.map((e) => (ids.includes(e.id) ? { ...e, isDeleted: true } : e));
const sorted = (set) => [...set].sort();
const parts = (...owners) => owners.flatMap((o) => [`${o}-body`, `${o}-caption`, `${o}-icon`]);
const frame = (...owners) => owners.flatMap((o) => [`${o}-group`, `${o}-tag`, `${o}-title`]);

test("a piece belongs to the smallest group around its centre", () => {
  const all = scene();
  assert.equal(groupOf(by(all, "a-body"), all), "services-group");
  assert.equal(groupOf(by(all, "a-icon"), all), "services-group", "a part answers for its piece");
  assert.equal(groupOf(by(all, "d-body"), all), null);

  // Services ends at x 550: this body's centre is at 548, and nearly half of it is outside.
  const edge = [...all, ...piece("e", 500, 100)];
  assert.equal(groupOf(by(edge, "e-body"), edge), "services-group");
  const past = [...all, ...piece("e", 504, 100)];
  assert.equal(groupOf(by(past, "e-body"), past), "region-group");
});

test("groups belong to larger groups, never to themselves", () => {
  const all = scene();
  assert.equal(groupOf(by(all, "services-group"), all), "region-group");
  assert.equal(groupOf(by(all, "region-group"), all), null);

  const twins = [...group("one", 0, 0, 200, 200), ...group("two", 10, 10, 200, 200)];
  assert.equal(groupOf(by(twins, "one-group"), twins), null);
  assert.equal(groupOf(by(twins, "two-group"), twins), null);
});

test("a group's contents go all the way down", () => {
  const all = scene();
  const inside = contentsOf("region-group", all);
  assert.deepEqual(sorted(inside), ["ab", "ac", ...frame("data", "services"), ...parts("a", "b", "c")].sort());
  assert.ok(![...inside].some((id) => id.startsWith("d-")), "nothing of the loose piece");
  assert.ok(!inside.has("region-group"), "a group is not inside itself");
});

test("an arrow goes along when both its ends do", () => {
  const all = scene();
  assert.ok(contentsOf("services-group", all).has("ab"));
  assert.ok(!contentsOf("services-group", all).has("ac"));
  assert.ok(contentsOf("region-group", all).has("ac"));
  assert.ok(!contentsOf("region-group", all).has("ad"), "one end is outside");
  assert.ok(!contentsOf("region-group", all).has("half"), "one end is on nothing, and outside");
});

test("pressing a piece inside a group takes the piece alone", () => {
  const all = scene();
  assert.equal(pressed(by(all, "a-body"), all), null);
  assert.equal(pressed(null, all), null);
  const services = ["ab", ...frame("services"), ...parts("a", "b")].sort();
  assert.deepEqual(sorted(pressed(by(all, "services-group"), all)), services);
  assert.deepEqual(sorted(pressed(by(all, "services-tag"), all)), services);
});

test("a piece pressed while its group is still selected leaves the group behind", () => {
  // Moving Services leaves it selected with everything in it, and Excalidraw drags whatever is selected.
  const all = scene();
  const selected = pressed(by(all, "services-group"), all);
  assert.deepEqual(sorted(alone(by(all, "a-body"), all, selected)), parts("a").sort());
  assert.deepEqual(sorted(alone(by(all, "ab"), all, selected)), ["ab"], "an arrow too");
  assert.equal(alone(by(all, "services-group"), all, selected), null, "a group is not a piece");
  assert.equal(alone(by(all, "a-body"), all, new Set(parts("a", "b"))), null, "pieces chosen together stay together");
  assert.equal(alone(null, all, selected), null);
});

test("a press on one of several selected things takes them all, and what the groups among them hold", () => {
  const all = [...scene(), shape("box", 2000, 0, 80, 40)];
  const services = pressed(by(all, "services-group"), all);
  const both = new Set([...services, "box"]);
  assert.deepEqual(sorted(among(by(all, "box"), all, both)), sorted(both));
  assert.deepEqual(sorted(among(by(all, "a-body"), all, both)), sorted(both), "by a piece in the group");
  assert.deepEqual(sorted(among(by(all, "services-group"), all, new Set([...frame("services"), "box"]))), sorted(both), "the contents come along when only the group was selected");
  assert.equal(among(by(all, "d-body"), all, both), null, "something else is pressed");
  assert.equal(among(by(all, "a-body"), all, services), null, "one group with what it holds is one thing");
  assert.deepEqual(sorted(among(by(all, "a-body"), all, services, true)), sorted(services), "unless it was chosen with Cmd+A");
  assert.equal(among(by(all, "a-body"), all, pressed(by(all, "region-group"), all)), null, "also with groups in it");
  assert.equal(among(by(all, "a-body"), all, new Set(parts("a", "b"))), null, "without a group Excalidraw is right by itself");
  assert.equal(among(null, all, both), null);
});

test("erased elements count for nothing", () => {
  const noServices = without(scene(), ...frame("services"));
  assert.equal(groupOf(by(noServices, "a-body"), noServices), "region-group");
  assert.equal(pressed(by(noServices, "services-group"), noServices), null);
  assert.equal(contentsOf("services-group", noServices).size, 0);

  const noB = without(scene(), ...parts("b"));
  assert.deepEqual(sorted(contentsOf("services-group", noB)), parts("a").sort(), "neither the piece nor the arrow that led out of the group to it");
  const noArrow = without(scene(), "ab");
  assert.ok(!contentsOf("services-group", noArrow).has("ab"));
});

test("a copy of a piece is a piece of its own", () => {
  // Excalidraw gives a copy new element and group ids, and keeps its customData, owner included.
  const copy = piece("a", 1200, 400).map((e) => ({ ...e, id: `copy-${e.id}`, groupIds: ["copied"] }));
  const all = [...scene(), ...copy];
  assert.ok(!contentsOf("region-group", all).has("copy-a-body"));
  assert.deepEqual(sorted(alone(by(all, "a-body"), all, new Set(["region-group"]))), parts("a").sort());
  assert.deepEqual(sorted(partsOf(by(all, "copy-a-icon"), all)), ["copy-a-body", "copy-a-caption", "copy-a-icon"]);
  assert.ok(together(by(all, "a-body"), by(all, "a-icon")) && !together(by(all, "a-body"), by(all, "copy-a-body")));
});

test("a group carries loose shapes, text and half-attached arrows that lie in it", () => {
  const all = [...group("g", 0, 0, 400, 300), ...piece("p", 50, 80),
    shape("box", 200, 100, 80, 40), shape("words", 210, 110, 40, 20, { type: "text", containerId: "box" }),
    arrow("half", "p-body", null, { x: 150, y: 130, points: [[0, 0], [40, 0]] }), shape("far", 900, 900, 50, 50)];
  assert.deepEqual([...contentsOf("g-group", all)].sort(), ["box", "half", "p-body", "p-caption", "p-icon", "words"]);
});

test("an arrow that leaves the group stays behind, however it leaves", () => {
  const all = [...group("g", 0, 0, 400, 300), ...piece("in", 50, 80), ...piece("out", 600, 80),
    arrow("across", "in-body", "out-body"), arrow("loose", "in-body", null, { x: 150, y: 130, points: [[0, 0], [400, 0]] })];
  assert.deepEqual([...contentsOf("g-group", all)].sort(), ["in-body", "in-caption", "in-icon"]);
});

test("shapes grouped by hand go together, by the middle of their box", () => {
  const a = shape("a", 350, 100, 40, 40, { groupIds: ["hand"] });
  const all = [...group("g", 0, 0, 400, 300), a, shape("b", 420, 100, 40, 40, { groupIds: ["hand"] })];
  assert.deepEqual([...contentsOf("g-group", all)].sort(), []);           // the middle of both is at x 405
  a.x = 300;                                                              // now 300 to 460: the middle is at 380
  assert.deepEqual([...contentsOf("g-group", all)].sort(), ["a", "b"]);
});

test("a group inside a group is carried with all it holds", () => {
  const all = [...group("out", 0, 0, 800, 600), ...group("in", 100, 100, 300, 250), ...piece("p", 150, 170)];
  assert.deepEqual([...contentsOf("out-group", all)].sort(), ["in-group", "in-tag", "in-title", "p-body", "p-caption", "p-icon"]);
  assert.equal(depthOf(all.find((e) => e.id === "in-group"), all), 1);
});

test("the depth of a group counts the groups around it", () => {
  const all = [...group("a", 0, 0, 900, 700), ...group("b", 50, 50, 700, 500), ...group("c", 100, 100, 300, 200), ...group("apart", 2000, 0, 300, 200)];
  assert.deepEqual(["a", "b", "c", "apart"].map((g) => depthOf(by(all, `${g}-group`), all)), [0, 1, 2, 0]);
  by(all, "b-group").isDeleted = true;
  assert.equal(depthOf(by(all, "c-group"), all), 1);
});

test("a line goes by where it is drawn, also when it was drawn to the left", () => {
  // Excalidraw keeps the first point as x and y, and counts the others from there.
  const left = { points: [[0, 0], [-200, 0]] };
  const all = [...group("g", 0, 0, 400, 300), shape("line", 450, 100, 200, 0, { type: "line", ...left }), arrow("loose", null, null, { x: 450, y: 150, width: 200, ...left }),
    shape("away", 90, 200, 200, 0, { type: "freedraw", ...left })];
  assert.deepEqual(sorted(contentsOf("g-group", all)), ["line", "loose"], "those from 250 to 450, not the one from -110 to 90");
});

test("a turned arrow is asked for the end that is drawn", () => {
  // Turned by a quarter round its middle: drawn from 245,55 down to 245,245, while its points say 150,150 to 340,150.
  const turned = (x) => arrow("a", "p-body", null, { elbowed: false, x, y: 150, angle: Math.PI / 2, points: [[0, 0], [190, 0]] });
  const all = (x) => [...group("g", 0, 0, 300, 300), ...piece("p", 200, 0), turned(x)];
  assert.ok(contentsOf("g-group", all(150)).has("a"));
  assert.ok(!contentsOf("g-group", all(250)).has("a"), "drawn at x 345");
});

test("a turned shape in a group made by hand counts as it is drawn", () => {
  const hand = { groupIds: ["hand"] };
  const all = [...group("g", 0, 0, 400, 300), shape("bar", 100, 140, 400, 20, { angle: Math.PI / 2, ...hand }), shape("dot", 600, 140, 20, 20, hand)];
  assert.deepEqual(sorted(contentsOf("g-group", all)), [], "290 to 620, not 100 to 620");
});

test("a line that carries a binding still lies in a group", () => {
  const all = [...group("g", 0, 0, 400, 300), shape("line", 100, 100, 50, 0, { type: "line", points: [[0, 0], [50, 0]], startBinding: { elementId: "g-group", focus: 0, gap: 1 } })];
  assert.deepEqual(sorted(contentsOf("g-group", all)), ["line"]);
});

test("where two groups overlap, the smaller one holds what lies in both", () => {
  const all = [...group("large", 0, 0, 400, 300), ...group("small", 300, 0, 300, 200), shape("s", 340, 100, 20, 20), arrow("loose", null, null, { x: 345, y: 150 })];
  assert.deepEqual(sorted(contentsOf("large-group", all)), []);
  assert.deepEqual(sorted(contentsOf("small-group", all)), ["loose", "s"]);
});

test("an arrow from a piece to its own group goes along: both go", () => {
  // Excalidraw attaches an arrow let go on the empty space of a group to that group.
  const all = [...group("g", 0, 0, 400, 300), ...piece("p", 50, 80), arrow("a", "p-body", "g-group"), arrow("b", "g-group", null, { points: [[0, 0], [900, 0]] })];
  assert.deepEqual(sorted(contentsOf("g-group", all)), ["a", ...parts("p")].sort());
});

test("an arrow to an erased piece has a free end there", () => {
  const to = (x) => arrow("a", "p-body", "q-body", { x: 150, y: 130, points: [[0, 0], [x, 0]] });
  const board = (x) => without([...group("g", 0, 0, 400, 300), ...piece("p", 50, 80), ...piece("q", 250, 80), to(x)], ...parts("q"));
  assert.ok(contentsOf("g-group", board(100)).has("a"));
  assert.ok(!contentsOf("g-group", board(400)).has("a"));
});

test("a label goes with its arrow, and a free arrow with the shapes it was grouped with", () => {
  const label = (on) => shape(`${on}-label`, 900, 900, 30, 16, { type: "text", containerId: on });
  const all = [...group("g", 0, 0, 400, 300), ...piece("p", 50, 80), ...piece("q", 250, 80), arrow("a", "p-body", "q-body"), label("a"),
    shape("box", 300, 200, 60, 40, { groupIds: ["hand"] }), arrow("tail", null, null, { x: 360, y: 220, width: 60, points: [[0, 0], [60, 0]], groupIds: ["hand"] })];
  assert.deepEqual(sorted(contentsOf("g-group", all)), ["a", "a-label", "box", "tail", ...parts("p", "q")].sort());
});

test("what a newer BOB wrote is carried as a drawing, whole", () => {
  const newer = piece("p", 350, 80).map((e) => ({ ...e, customData: { bob: { ...e.customData.bob, v: 2 } } }));
  assert.deepEqual(sorted(contentsOf("g-group", [...group("g", 0, 0, 400, 300), ...newer])), parts("p").sort());
  assert.deepEqual(sorted(contentsOf("g-group", [...group("g", 0, 0, 390, 300), ...newer])), []);
});
