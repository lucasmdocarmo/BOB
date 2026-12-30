// What Claude proposes as steps on a drawing: which changes still fit, and where a new piece goes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { entry, iconOf, technologyOf } from "../../src/catalogue/catalogue.ts";
import { bobOf, boxOf, roleOf } from "../../src/pieces/bob.ts";
import { designOf } from "../../src/pieces/design.ts";
import { changed } from "../../src/pieces/marks.ts";
import { groupOf } from "../../src/pieces/nesting.ts";
import { pieceSkeletons } from "../../src/pieces/piece.ts";
import { planned } from "../../src/pieces/propose.ts";
import { shapeSkeletons } from "../../src/pieces/shapes.ts";
import { arrow, board, by, group, made, measured, piece, shape } from "./help/elements.mjs";

const add = (id, more = {}) => ({ do: "add", id, part: "Redis", kind: "cache", name: "", group: null, near: null, ...more });
const connect = (from, to, label = "", later = false) => ({ do: "connect", from, to, label, later });
const remove = (of) => ({ do: "remove", of });
const rename = (of, name) => ({ do: "rename", of, name });
const swap = (of, part, kind) => ({ do: "swap", of, part, kind });

/** The ids that Claude was given for a board, as they are kept with its answer. */
const partsOf = (all) => {
  const { pieces, groups, drawn, links } = designOf(all, new Set());
  return Object.fromEntries([...pieces, ...groups, ...drawn, ...links].map(({ id, element }) => [id, element]));
};
const plan = (all, edits, parts = partsOf(all)) => planned({ edits, dropped: 0 }, parts, all, measured);
const erased = (all, ...owners) => all.map((e) => (owners.some((o) => e.id === o || e.id.startsWith(`${o}-`)) ? { ...e, isDeleted: true } : e));
const says = (owner, bob) => ({ customData: { bob: { v: 1, role: "body", owner, catalogue: "cache", kind: "cache", generic: null, technology: null, label: "Cache", note: "", ...bob } } });
const redis = (owner, label = "Redis") => says(owner, { catalogue: "redis", generic: "cache", technology: "Redis", label });
const area = (owner, x, y, width, height, label) => group(owner, x, y, width, height, { customData: { bob: { v: 1, role: "group", owner, group: "plain", label, note: "" } } });
const words = (id, text, x, y, containerId = null) => shape(id, x, y, 7 * text.length, 16, { type: "text", text, originalText: text, containerId });
/** One stroke of the pen from corner to corner of this box. */
const pen = (id, x, y, width, height, more = {}) => shape(id, x, y, width, height, { type: "freedraw", points: [[0, 0], [width, height]], ...more });
const palette = (owner, id, x, y) => shapeSkeletons({ owner, shape: id, x, y, ink: "#e6e6e6" }).flatMap(made);

/** The middle of the icon of a piece. */
const middle = (all, owner) => [by(all, `${owner}-body`).x + by(all, `${owner}-body`).width / 2, by(all, `${owner}-body`).y + 24];
const places = ({ steps }) => steps.filter((s) => s.do === "add").map(({ x, y }) => [x, y]);
const from = ([x, y], dx, dy) => [x + dx, y + dy];

/** The board with the new pieces on it, as the canvas makes them. */
function put(all, { steps }) {
  const come = steps.filter((s) => s.do === "add").flatMap(({ key, entry: id, label, x, y }) => {
    const part = entry(id);
    const known = { catalogue: part.id, kind: part.kind, generic: part.generic };
    return pieceSkeletons({ ...known, owner: key, technology: technologyOf(part), label, icon: iconOf(known), ink: "#e6e6e6", measure: measured, x, y }).flatMap(made);
  });
  return [...all, ...come];
}
const touches = (a, b) => a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height;
/** What a new piece lies on, by ids: pieces, tags and all that was drawn, but for groups, arrows and strokes. */
function under(all, key) {
  const body = by(all, `${key}-body`);
  const solid = all.filter((e) => !e.isDeleted && !["group", "icon", "caption", "title"].includes(roleOf(e)) && !["arrow", "line", "freedraw"].includes(e.type));
  return solid.filter((e) => e !== body && touches(boxOf(e), body)).map((e) => e.id);
}

/** Services (p, q) and an empty Data beside it, with an arrow from p to q. */
const scene = () => board(
  area("services", 0, 0, 520, 300, "Services"), area("data", 600, 0, 320, 200, "Data"),
  piece("p", 60, 100, says("p", { catalogue: "service", kind: "compute", label: "Link service" })), piece("q", 340, 100, redis("q", "Click counts")),
  arrow("pq", "p-body", "q-body"), words("pq-words", "clicks", 230, 115, "pq"),
);

test("the five forms, as steps on the elements that their ids stand for", () => {
  const all = board(scene(), piece("old", 60, 400));
  const { steps, gone } = plan(all, [add("n1", { group: "g2", name: "Sessions" }), connect("p1", "n1", "reads", true), swap("p2", "Valkey", "cache"), rename("g1", "Core"), rename("c1", "counts"), remove("p3")]);
  assert.deepEqual(steps, [
    { do: "add", key: "n1", entry: "redis", label: "Sessions", x: 760, y: 100, inside: "data-group", outside: null, by: 0 },
    { do: "connect", from: "p-body", to: "n1", label: "reads", later: true, by: 1 },
    { do: "change", element: "q-body", to: { catalogue: "valkey" }, words: "Redis -> Valkey", by: 2 },
    { do: "change", element: "services-group", to: { label: "Core" }, words: "Services -> Core", by: 3 },
    { do: "change", element: "pq", to: { label: "counts" }, words: "clicks -> counts", by: 4 },
    { do: "remove", element: "old-body", by: 5 },
  ]);
  assert.equal(gone, 0);
  assert.deepEqual(plan(all, []), { steps: [], gone: 0 });
});
test("a line for the document is nothing for the board, and nothing that is gone", () => {
  const write = { do: "write", text: "Reads: 40 a second", why: "The cache has to stand them." };
  assert.deepEqual(plan(scene(), [write]), { steps: [], gone: 0 });
  const { steps, gone } = plan(scene(), [write, { ...remove("p9"), why: "" }, { ...rename("p1", "Links"), why: "It serves only links." }, write]);
  assert.deepEqual([steps, gone], [[{ do: "change", element: "p-body", to: { label: "Links" }, words: "Link service -> Links", by: 2 }], 1]);
});
test("each step says for which change it is there, by the place of that in the whole proposal", () => {
  const all = board(scene(), piece("r", 60, 400), arrow("rp", "r-body", "p-body"));
  const of = (edits) => plan(all, edits).steps.map(({ do: what, element, key, by, also }) => [what, element ?? key ?? "", by, ...(also ?? [])]);
  // A piece that goes takes two connections along, and all three are there for that one change. A line for the document has no step.
  const write = { do: "write", text: "Reads: 40 a second" };
  assert.deepEqual(of([write, add("n1"), remove("p1"), write, connect("n1", "p2"), rename("p2", "Counts")]), [["add", "n1", 1], ["remove", "p-body", 2], ["remove", "pq", 2], ["remove", "rp", 2], ["connect", "", 4], ["change", "q-body", 5]]);
  // An arrow that goes for itself, before its piece does.
  assert.deepEqual(of([remove("c1"), remove("p1")]), [["remove", "pq", 0], ["remove", "p-body", 1], ["remove", "rp", 1]]);
  // Of a proposal from which some were taken out, each has kept its place.
  const placed = [[4, add("n1", { near: "p1" })], [6, connect("p1", "n1", "reads")], [9, connect("p1", "n1", "writes")], [11, rename("n1", "Hot links")]].map(([at, edit]) => ({ ...edit, at }));
  assert.deepEqual(of(placed), [["add", "n1", 4, 11], ["connect", "", 6, 9]]);
});
test("nothing is changed on the board, nor in the proposal", () => {
  const frozen = (value) => {
    if (typeof value === "object" && value !== null) Object.values(Object.freeze(value)).forEach(frozen);
    return value;
  };
  const all = frozen(scene());
  const proposal = frozen({ edits: [add("n1", { near: "p1" }), rename("n1", "Hot links"), connect("n1", "p2", "reads"), connect("n1", "p2", "writes"), rename("p1", "Links"), swap("p1", "Kafka", "event-log"), connect("p1", "p2", "all"), remove("c1"), remove("p2")], dropped: 0 });
  assert.equal(planned(proposal, frozen(partsOf(all)), all, measured).steps.length, 5);
});

// --- Where a new piece goes ---------------------------------------------------------------------------------------------

test("a new piece stands beside its neighbour: right, below, left, above, and then once more that far", () => {
  const all = board(piece("p", 0, 0));
  const at = middle(all, "p");
  const near = [140, 280].flatMap((far) => [[far, 0], [0, far], [-far, 0], [0, -far]]).map(([dx, dy]) => from(at, dx, dy));
  const nine = Array.from({ length: 9 }, (_, n) => add(`n${n + 1}`, { near: "p1" }));
  const found = places(plan(all, nine));
  assert.deepEqual(found.slice(0, 8), near);
  // The ninth has no place left there, and stands right of everything, beside what is furthest right.
  assert.deepEqual(found[8], from(at, 420, 0));
});
test("without a neighbour it stands beside what it connects to, in either direction, and else right of everything", () => {
  const all = scene();
  assert.deepEqual(places(plan(all, [add("n1"), connect("n1", "p2")])), [from(middle(all, "q"), 0, 140)], "right of q it would stand on the frame of Services");
  assert.deepEqual(places(plan(all, [add("n1"), connect("p1", "n1")])), [from(middle(all, "p"), 0, 140)], "the words of the arrow are right of p");
  // Data ends at 920, and its middle is at 100. Two of them stand side by side.
  assert.deepEqual(places(plan(all, [add("n1"), add("n2")])), [[968, 100], [1108, 100]]);
  assert.deepEqual(places(plan([], [add("n1"), add("n2")])), [[0, 0], [140, 0]]);
});
test("a new piece lies in its group and on nothing", () => {
  const all = scene();
  for (const edits of [[add("n1", { group: "g2" })], [add("n1", { group: "g2", near: "p1" })], [add("n1", { group: "g1", near: "p1" })], [add("n1", { group: "g1" })], [add("n1", { group: "g2" }), connect("p2", "n1")]]) {
    const found = plan(all, edits);
    assert.equal(found.steps[0].outside, null);
    const now = put(all, found);
    assert.equal(groupOf(by(now, "n1-body"), now), edits[0].group === "g1" ? "services-group" : "data-group");
    assert.equal(found.steps[0].inside, groupOf(by(now, "n1-body"), now));
    assert.deepEqual(under(now, "n1"), []);
  }
  // In an empty group that is its middle, also when its neighbour is in another one.
  assert.deepEqual(places(plan(all, [add("n1", { group: "g2", near: "p1" })])), [[760, 100]]);
});
test("a full group gives `outside`, and the piece stands beside it", () => {
  const all = board(area("outer", -400, -400, 1400, 1400, "Region"), area("g", 0, 0, 200, 120, "Full"), piece("p", 52, 36), piece("beside", 230, 36));
  const parts = partsOf(all);
  assert.equal(parts.g2, "g-group");
  const found = plan(all, [add("n1", { group: "g2", near: "p1" }), add("n2", { group: "g2" })]);
  assert.deepEqual(found.steps.map((s) => [s.inside, s.outside]), [["outer-group", "g-group"], ["outer-group", "g-group"]]);
  // Right of the group stands another piece, so the first goes below it, 140 from its middle as from that of a piece.
  assert.deepEqual(places(found)[0], [100, 60 + 140]);
  const now = put(all, found);
  for (const key of ["n1", "n2"]) {
    assert.equal(groupOf(by(now, `${key}-body`), now), "outer-group");
    assert.deepEqual(under(now, key), []);
    assert.ok(!touches(by(now, `${key}-body`), by(now, "g-group")), "not on its frame either");
  }
});
test("the frame of another group is in the way, and so is all that lies in it", () => {
  const all = board(area("other", 160, -50, 300, 300, "Other"), piece("p", 0, 0));
  assert.deepEqual(places(plan(all, [add("n1", { near: "p1" })])), [from(middle(all, "p"), 0, 140)]);
  // Not so that of a group around the one that is meant, where that one stands out of it.
  const out = board(area("around", 0, 0, 500, 600, "Around"), area("g", 300, 100, 320, 200, "Services"), piece("p", 332, 160));
  assert.deepEqual(partsOf(out), { g1: "around-group", g2: "g-group", p1: "p-body" });
  assert.deepEqual(places(plan(out, [add("n1", { group: "g2", near: "p1" })])), [from(middle(out, "p"), 140, 0)]);
  // A smaller group in the group that is meant would take it.
  const nested = board(area("g", 0, 0, 800, 600, "Outer"), area("inner", 300, 200, 200, 200, "Inner"));
  const now = put(nested, plan(nested, [add("n1", { group: "g1" })]));
  assert.equal(groupOf(by(now, "n1-body"), now), "g-group");
});
test("no group is named: beside its neighbour it may lie in that one's group, or outside, but not on the frame", () => {
  const all = board(area("g", 0, 0, 230, 400, "Services"), piece("p", 30, 60));
  // Right of p the icon would be in the group and the name across its frame: that is still in the group.
  assert.deepEqual(places(plan(all, [add("n1", { near: "p1" })])), [from(middle(all, "p"), 140, 0)]);
  // A step says the group that it lies in then, whether Claude named that or not.
  assert.deepEqual([all, board(piece("p", 30, 60))].map((on) => plan(on, [add("n1", { near: "p1" })]).steps[0].inside), ["g-group", null]);
  const narrow = board(area("g", 0, 0, 210, 400, "Services"), piece("p", 30, 60));
  assert.deepEqual(places(plan(narrow, [add("n1", { near: "p1" })])), [from(middle(narrow, "p"), 0, 140)]);
});
test("the name of a group stays free", () => {
  // Above p the piece would lie on the tag: well on it, or with its top at 31, where the name has ended and the tag has not.
  for (const y of [140, 171]) {
    const all = board(area("g", 0, 0, 320, 400, "Services"), piece("p", 30, y), shape("a", 180, 140, 60, 60), shape("b", 30, 280, 60, 60));
    const found = plan(all, [add("n1", { group: "g1", near: "p1" })]);
    assert.deepEqual(under(put(all, found), "n1"), []);
    assert.notDeepEqual(places(found), [from(middle(all, "p"), 0, -140)]);
  }
});
/** An arrow from p to q that runs through these places. */
const line = (points, from = "p-body", to = "q-body") => arrow("pq", from, to, { x: points[0][0], y: points[0][1], points: points.map(([x, y]) => [x - points[0][0], y - points[0][1]]) });
test("shapes, words, pictures, handwriting and connections are in the way, lines are not", () => {
  const all = board(piece("p", 0, 0), piece("q", 280, 0));
  const at = middle(all, "p");
  const right = from(at, 140, 0);
  const beside = (...more) => places(plan(board(structuredClone(all), ...more), [add("n1", { near: "p1" })], { p1: "p-body" }))[0];
  assert.deepEqual(beside(), right);
  assert.deepEqual(beside(shape("line", 180, -100, 0, 300, { type: "line", points: [[0, 0], [0, 300]] })), right);
  // Elsewhere a connection leaves room, and only its words can be in the way.
  const above = line([[48, -5], [48, -40], [328, -40], [328, -5]]);
  assert.deepEqual(beside(above), right);
  for (const solid of [line([[80, 24], [300, 24]]), line([[190, -200], [190, 200]], null, null), shape("box", 170, 10, 40, 40), words("free", "words", 170, 10), [above, words("on", "reads", 170, 16, "pq")], shape("picture", 170, 10, 40, 40, { type: "image" }), palette("s", "bracket", 170, 0), pen("note", 100, -100, 200, 200)]) {
    assert.deepEqual(beside(solid), from(at, 0, 140));
  }
  // A circle around the neighbour is no handwriting, in one stroke or in two that were grouped. A new piece may lie on its line.
  assert.deepEqual(beside(pen("circle", -20, -20, 200, 200)), right);
  assert.deepEqual(beside(pen("half", -20, -20, 200, 30, { groupIds: ["both"] }), pen("other", -20, 150, 200, 30, { groupIds: ["both"] })), right);
  // In a drawn box that is grouped with a note, the note is in the way and the box is not.
  const noted = [shape("around", -100, -100, 500, 400, { groupIds: ["one"] }), pen("note", 160, 10, 60, 20, { groupIds: ["one"] })];
  assert.deepEqual(beside(...noted), from(at, 0, 140));
  // The same for a circle that is grouped with its title, and for a frame drawn as one line, from its upper right corner.
  const title = shape("title", 300, -90, 60, 16, { type: "text", text: "Old one", groupIds: ["one"] });
  assert.deepEqual(beside(pen("circle", -20, -20, 200, 200, { groupIds: ["one"] }), title), right);
  assert.deepEqual(beside(shape("frame", 400, -100, 500, 400, { type: "line", points: [[0, 0], [-500, 0], [-500, 400], [0, 400], [0, 0]], groupIds: ["one"] }), title), right);
  // Nor does a stroke across the middle of a group make room there.
  const group = board(area("g", 0, 0, 400, 300, "Services"), pen("note", 150, 130, 100, 40));
  assert.deepEqual(places(plan(group, [add("n1", { group: "g1" })])), [[340, 150]]);
});
test("a box that was drawn around the neighbour is around the new piece too", () => {
  const all = board(shape("around", -100, -100, 400, 400), piece("p", 0, 0));
  assert.deepEqual(places(plan(all, [add("n1", { near: "p1" })], { p1: "p-body" })), [from(middle(all, "p"), 140, 0)]);
  // But not across its line, and not on the title of BOB's own.
  const small = board(shape("around", -100, -100, 270, 400), piece("p", 0, 0));
  assert.deepEqual(places(plan(small, [add("n1", { near: "p1" })], { p1: "p-body" })), [from(middle(small, "p"), 0, 140)]);
  // Nor on what is written in it.
  const labelled = board(shape("around", -100, -100, 400, 400), words("title", "Old system", 150, 20, "around"), piece("p", 0, 0));
  assert.deepEqual(under(put(labelled, plan(labelled, [add("n1", { near: "p1" })])), "n1"), ["around"]);
  // Words are no box: under a long text nothing else is laid.
  const text = board(shape("text", -100, -100, 400, 400, { type: "text", text: "many words" }), piece("p", 0, 0));
  assert.deepEqual(under(put(text, plan(text, [add("n1", { near: "p1" })], { p1: "p-body" })), "n1"), []);
  const titled = board(palette("s", "container", 0, 0), piece("p", 50, 50));
  const now = put(titled, plan(titled, [add("n1", { near: "p1" }), add("n2", { near: "p1" }), add("n3", { near: "p1" })]));
  for (const key of ["n1", "n2", "n3"]) assert.deepEqual(under(now, key).filter((id) => id !== "s-3"), [], key);
});
test("a new piece does not cross the outline of a diamond, an ellipse or a turned shape around its neighbour", () => {
  const p = piece("p", 0, 0);
  const at = middle(p, "p");
  /** With a shape of this size around p, both with the same middle. */
  const beside = (width, height, more) => {
    const around = shape("around", at[0] - width / 2, at[1] - height / 2, width, height, more);
    return places(plan(board(around, structuredClone(p)), [add("n1", { near: "p1" })], { p1: "p-body" }))[0];
  };
  // The box of each of the first three holds the place right of p, and its outline runs across that place. The diamond's runs
  // across all four places, so the piece goes beside it. Below p the ellipse has ended. Above p the turned square is wide enough.
  assert.deepEqual(beside(360, 360, { type: "diamond" }), from(at, 280, 0));
  assert.deepEqual(beside(340, 200, { type: "ellipse" }), from(at, 0, 140));
  assert.deepEqual(beside(280, 280, { angle: Math.PI / 4 }), from(at, 0, -140));
  // In these there is room.
  for (const more of [{ type: "diamond" }, { type: "ellipse" }, { angle: Math.PI / 4 }]) assert.deepEqual(beside(800, 800, more), from(at, 140, 0));
});
test("a neighbour that has no place is none", () => {
  const damaged = shape("damaged", Number.NaN, 0, 40, 40);
  const all = board(piece("p", 0, 0), damaged, arrow("a", "p-body", null, { x: Number.NaN }));
  const parts = { p1: "p-body", b1: "damaged", c1: "a" };
  const beside = from(middle(all, "p"), 140, 0);
  for (const near of ["b1", "c1"]) {
    assert.deepEqual(plan(all, [add("n1", { near })], parts), plan(all, [add("n1")], parts), near);
    assert.deepEqual(plan(all, [add("n1", { near }), add("n2")], parts), plan(all, [add("n1"), add("n2")], parts), "nor does it wait for one");
    assert.deepEqual(places(plan(all, [add("n1", { near }), connect("n1", "p1")], parts)), [beside]);
    // It still waits for what it is connected to.
    assert.deepEqual(places(plan(all, [add("n1", { near }), add("n2", { near: "p1" }), connect("n1", "n2")], parts)), [from(beside, 140, 0), beside]);
  }
});
test("a piece or a group that gets another name counts with the size that this gives it", () => {
  // Right of p the new piece ends at 212, and has room until 236. q has its middle at 281, and as "Click counts" it is 84 wide: it begins at 239.
  const all = board(piece("p", 0, 0), piece("q", 233, 0, { ...redis("q", "Click counts"), x: 239, width: 84 }));
  const right = from(middle(all, "p"), 140, 0);
  const beside = (...edits) => places(plan(all, [...edits, add("n1", { near: "p1" })], { p1: "p-body", p2: "q-body" }))[0];
  assert.deepEqual(beside(), right);
  assert.deepEqual(beside(rename("p2", "Click counts by country")), right, "its lines are no longer than that");
  assert.notDeepEqual(beside(rename("p2", "Click-counters")), right);
  // Also when the name comes with another part, and when the change stands after the new piece.
  const plain = board(piece("p", 0, 0), piece("q", 233, 0, redis("q")));
  const before = (...edits) => places(plan(plain, [add("n1", { near: "p1" }), ...edits], { p1: "p-body", p2: "q-body" }))[0];
  assert.deepEqual(before(), right);
  assert.notDeepEqual(before(swap("p2", "Elasticsearch", "search")), right);
  // A name that is taken back, with the piece or by another one, takes no room.
  assert.deepEqual(before(swap("p2", "Elasticsearch", "search"), remove("p2")), right);
  assert.deepEqual(before(rename("p2", "Click-counters"), rename("p2", "Redis")), right);
  // The tag of a group is as wide as its name. Only above p there is room in this one: from 154 on, and from 20 down.
  const isAbove = (label, ...edits) => {
    const group = board(area("g", 0, 0, 500, 300, label), piece("p", 130, 160), shape("right", 260, 140, 60, 60), shape("left", 0, 140, 90, 60));
    const [[x, y]] = places(plan(group, [...edits, add("n1", { group: "g1", near: "p1" })]));
    return x === 178 && y === 44;
  };
  const long = "All of the services there are";
  assert.deepEqual([isAbove("A"), isAbove(long)], [true, false]);
  assert.deepEqual([isAbove("A", rename("g1", long)), isAbove(long, rename("g1", "A"))], [false, true]);
});
test("beside something large it stands clear of it", () => {
  const all = board(shape("large", 0, 0, 600, 300), words("large-words", "Old system", 10, 10, "large"), area("g", 1000, 0, 400, 300, "Services"));
  assert.deepEqual(places(plan(all, [add("n1", { near: "b1" }), add("n2", { near: "g1" })])), [[600 + 24 + 24, 150], [1400 + 24 + 24, 150]]);
});
test("beside a connection it stands beside the middle of its line, and on the line only where there is no room beside it", () => {
  const all = board(piece("p", 0, 0), piece("q", 600, 0), line([[80, 24], [580, 24]]));
  assert.deepEqual(places(plan(all, [add("n1", { near: "c1" })])), [[330, 164]]);
  const full = board(all, shape("below", 230, 60, 200, 500), shape("above", 230, -500, 200, 480));
  assert.deepEqual(places(plan(full, [add("n1", { near: "c1" })], { c1: "pq" })), [[470, 24]]);
  // On another one it does not stand there either.
  const crossed = board(full, { ...line([[470, -300], [470, 300]], null, null), id: "other" });
  assert.deepEqual(places(plan(crossed, [add("n1", { near: "c1" })], { c1: "pq" })), [[190, 24]]);
});
test("a new piece keeps clear of what else stands there, where it can", () => {
  const at = middle(board(piece("p", 0, 0)), "p");
  const place = (...more) => places(plan(board(piece("p", 0, 0), ...more), [add("n1", { near: "p1" })], { p1: "p-body" }))[0];
  // Right of p it would end at 212. An arrow between two that lie nearer than 16 finds no way.
  assert.deepEqual(place(shape("s", 212 + 24, 0, 40, 40)), from(at, 140, 0));
  assert.deepEqual(place(shape("s", 212 + 23, 0, 40, 40)), from(at, 0, 140));
  assert.deepEqual(place(shape("s", 164, 72 + 23, 40, 40)), from(at, 0, 140), "nor right above that");
  // Another new piece counts as well, and what p itself stands beside does not.
  assert.deepEqual(places(plan(board(piece("p", 0, 0), piece("q", 232, 0)), [add("n1", { near: "p1" }), add("n2", { near: "p2" })], { p1: "p-body", p2: "q-body" })), [from(at, 140, 0), from(at, 232 + 140, 0)]);
  assert.deepEqual(place(shape("s", -50, 0, 40, 40)), from(at, 140, 0));
  assert.deepEqual(place(area("g", 154, 77, 300, 200, "Services")), from(at, 0, 140), "nor right above a group");
  // Words are nothing that an arrow leads to.
  assert.deepEqual(place(line([[220, -200], [220, 200]], null, null), words("on", "a", 214, 40, "pq")), from(at, 140, 0));
  // Where there is no such place it stands nearer, as long as it touches nothing.
  const narrow = [shape("s", 220, -400, 200, 900), shape("under", -400, 90, 600, 600), shape("over", -400, -660, 600, 640), shape("left", -300, 0, 200, 60)];
  assert.deepEqual(place(...narrow), from(at, 140, 0));
});
test("a connection that goes makes room, and so do its words", () => {
  const all = board(piece("p", 0, 0), piece("q", 280, 0), line([[80, 24], [300, 24]]), words("on", "reads", 170, 16, "pq"));
  const at = middle(all, "p");
  const edits = [add("n1", { near: "p1" }), connect("p1", "n1"), connect("n1", "p2")];
  assert.deepEqual(places(plan(all, edits)), [from(at, 0, 140)]);
  assert.deepEqual(places(plan(all, [remove("c1"), ...edits])), [from(at, 140, 0)]);
  assert.deepEqual(places(plan(all, [...edits, remove("c1")])), [from(at, 140, 0)], "also when that stands after it");
});
test("to the sides there is room for the words on the new connection", () => {
  const all = board(piece("p", 0, 0));
  const at = middle(all, "p");
  const beside = (label, ...more) => places(plan(board(structuredClone(all), ...more), [add("n1", { near: "p1" }), connect("p1", "n1", label)], { p1: "p-body" }))[0];
  // Both icons are 48 wide, and a letter is 7: from middle to middle 24 + 24, the words, and 70 of the line.
  assert.deepEqual(beside(""), from(at, 140, 0));
  assert.deepEqual(beside("get"), from(at, 140, 0));
  assert.deepEqual(beside("publish click event"), from(at, 48 + 133 + 70, 0));
  // Broken into lines, no words are wider than 176.
  const long = "checks and increments the counter for each key and minute";
  assert.deepEqual(beside(long), from(at, 48 + 176 + 70, 0));
  // A connection that leads the other way has them too, and the longer words count.
  assert.deepEqual(places(plan(all, [add("n1"), connect("n1", "p1", "hit"), connect("p1", "n1", "publish click event")])), [from(at, 251, 0)]);
  // Below it their height counts: three lines of them.
  const wall = [shape("right", 100, -100, 300, 200), shape("left", -400, -100, 380, 200)];
  assert.deepEqual(beside("reads", ...wall), from(at, 0, 140));
  assert.deepEqual(beside(long, ...wall), from(at, 0, 48 + 24 + 48 + 48));
  // Without a connection between the two, its words say nothing about their distance.
  assert.deepEqual(places(plan(all, [add("n1", { near: "p1" }), add("n2", { near: "n1" }), connect("n1", "n2", long)]))[0], from(at, 140, 0));
});
test("a place that lies wholly in its group comes first, and then one with only its middle in it", () => {
  const p = piece("p", 30, 60);
  const place = (width, height, ...more) => {
    const found = plan(board(area("g", 0, 0, width, height, "Core"), structuredClone(p), ...more), [add("n1", { group: "g1", near: "p1" })], { g1: "g-group", p1: "p-body" });
    assert.equal(found.steps[0].outside, null);
    return places(found)[0];
  };
  // Right of p the piece would stand across the frame, which is at 230.
  assert.deepEqual(place(400, 400), from(middle(p, "p"), 140, 0));
  assert.deepEqual(place(230, 400), from(middle(p, "p"), 0, 140));
  // Neither beside p nor in the middle of the group, but elsewhere in it: then there, clear of its frame.
  assert.deepEqual(place(230, 160), [168, 88]);
  assert.deepEqual(place(230, 110), from(middle(p, "p"), 140, 0), "there is no other");
  // Beside q only its middle would be in the group. In the middle of the group all of it is.
  const row = board(area("g", 0, 0, 470, 160, "Core"), shape("far", 10, 50, 50, 60), shape("left", 150, 50, 50, 60), piece("q", 270, 60));
  assert.deepEqual(places(plan(row, [add("n1", { group: "g1", near: "p1" })])), [[235, 80]]);
});
test("a new connection can lead to a group that BOB has locked for the eraser", () => {
  const all = scene().map((e) => (e.id.startsWith("data-") ? { ...e, locked: true } : e));
  assert.deepEqual(plan(all, [connect("p1", "g2", "reads")]), { steps: [{ do: "connect", from: "p-body", to: "data-group", label: "reads", later: false, by: 0 }], gone: 0 });
});
test("right of everything it does not stand on an arrow that goes round there", () => {
  const all = board(piece("p", 0, 0), shape("large", 0, 200, 600, 100), line([[77, 24], [640, 24], [640, 250], [605, 250]], "p-body", "large"));
  assert.deepEqual(places(plan(all, [add("n1")])), [[640 + 24 + 24, 250]]);
});
test("new pieces that hang on each other do not pile up, and the same input gives the same places", () => {
  const all = scene();
  const edits = [add("n1", { near: "p2" }), add("n2", { near: "n1" }), add("n3", { near: "n2" }), add("n4", { near: "n1" }), add("n5"), add("n6", { group: "g1" }), add("n7", { group: "g2", near: "n6" }), connect("n5", "n4"), connect("n2", "n6")];
  const found = plan(all, edits);
  const now = put(all, found);
  for (let n = 1; n <= 7; n += 1) assert.deepEqual(under(now, `n${n}`), [], `n${n}`);
  assert.deepEqual(plan(all, edits), found);
  assert.deepEqual(plan(structuredClone(all), structuredClone(edits)), found);
});
test("a piece whose neighbour is added after it waits for that one's place", () => {
  const all = board(piece("p", 0, 0), piece("far", 2000, 0));
  const at = middle(all, "p");
  assert.deepEqual(places(plan(all, [add("n1"), add("n2", { near: "p1" }), connect("n1", "n2")])), [from(at, 280, 0), from(at, 140, 0)]);
  // Two that have only each other: the first stands right of everything.
  assert.deepEqual(places(plan(all, [add("n1"), add("n2"), connect("n1", "n2")])), [from(middle(all, "far"), 140, 0), from(middle(all, "far"), 280, 0)]);
  assert.deepEqual(places(plan(all, [add("n1"), add("n2", { near: "n1" }), connect("n1", "n2"), connect("n2", "p1")])), [from(at, 280, 0), from(at, 140, 0)]);
  // Where all wait for each other, one that hangs on the board begins.
  assert.deepEqual(places(plan(all, [add("n1"), add("n2"), connect("n1", "n2"), connect("n2", "n1"), connect("p1", "n2")])), [from(at, 280, 0), from(at, 140, 0)]);
});
test("the place counts with the name that the piece has in the end", () => {
  const all = board(piece("p", 0, 0), shape("s", 208, 0, 40, 40));
  // Its icon ends at 212 and "Redis" too: on the shape. A piece to the left of that has room.
  assert.deepEqual(places(plan(all, [add("n1", { near: "p1" })], { p1: "p-body" })), [from(middle(all, "p"), 0, 140)]);
  const wide = board(piece("p", 0, 0), shape("s", 237, 60, 40, 40));
  assert.deepEqual(places(plan(wide, [add("n1", { near: "p1" })], { p1: "p-body" })), [from(middle(wide, "p"), 140, 0)]);
  assert.deepEqual(places(plan(wide, [add("n1", { near: "p1" }), rename("n1", "Session tokens")], { p1: "p-body" })), [from(middle(wide, "p"), 0, 140)]);
});

test("a new piece is called as Claude says, else by its entry, else by the name that nobody knows", () => {
  const label = (more, ...then) => {
    const [step] = plan([], [add("n1", more), ...then]).steps;
    return [step.entry, step.label];
  };
  assert.deepEqual(label({ name: "  Hot   links " }), ["redis", "Hot links"]);
  assert.deepEqual(label({ name: "x".repeat(80) }), ["redis", "x".repeat(60)]);
  assert.deepEqual(label({ name: " " }), ["redis", "Redis"]);
  assert.deepEqual(label({ part: "Frobnicator", kind: "queue" }), ["queue", "Frobnicator"]);
  assert.deepEqual(label({ part: "Frobnicator", kind: "queue", name: "Jobs" }), ["queue", "Jobs"]);
  assert.deepEqual(label({ part: "", kind: "queue" }), ["queue", "Queue"]);
});
test("what is done to a new piece later is done to it before it comes", () => {
  const only = (...edits) => plan(scene(), [add("n1", { group: "g2" }), ...edits]);
  const [{ x, y }] = only().steps;
  const step = (entry, label, ...also) => [{ do: "add", key: "n1", entry, label, x, y, inside: "data-group", outside: null, by: 0, also }];
  assert.deepEqual(only(rename("n1", "Hot links")), { steps: step("redis", "Hot links", 1), gone: 0 });
  assert.deepEqual(only(swap("n1", "Valkey", "cache")), { steps: step("valkey", "Valkey", 1), gone: 0 });
  assert.deepEqual(only(rename("n1", "Hot links"), swap("n1", "Frobnicator", "queue")), { steps: step("queue", "Hot links", 1, 2), gone: 0 });
  // One that is taken back leaves no step at all, and nor does what was done to it.
  assert.deepEqual(only(connect("p1", "n1"), remove("n1"), rename("n1", "Late"), remove("n1")), { steps: [], gone: 5 });
  assert.deepEqual(only(remove("n1"), connect("p1", "n1")), { steps: [], gone: 3 });
});

// --- What is gone -------------------------------------------------------------------------------------------------------

test("every change has a step that does it, or counts as gone", () => {
  const all = scene();
  /** How many of these are gone, and how many steps there are. */
  const count = (...edits) => {
    const { steps, gone } = plan(all, edits);
    return [gone, steps.length];
  };
  // What is there already counts, and so does what a later change undoes.
  assert.deepEqual(count(swap("p2", "Redis", "cache")), [1, 0]);
  assert.deepEqual(count(connect("p1", "p2")), [1, 0]);
  assert.deepEqual(count(rename("p1", "Links"), rename("p1", "Links")), [1, 1]);
  assert.deepEqual(count(rename("p1", "Links"), remove("p1")), [1, 2]);
  assert.deepEqual(count(connect("p2", "p1"), connect("p2", "p1")), [1, 1]);
  // Worked into the step of another change.
  assert.deepEqual(count(add("n1"), rename("n1", "Hot links"), swap("n1", "Valkey", "cache")), [0, 1]);
  assert.deepEqual(count(remove("p1"), remove("c1"), remove("p1")), [0, 2], "the connection goes with the piece");
  assert.deepEqual(count(remove("c1"), remove("p1")), [0, 2]);
});
test("a piece that is gone since counts, and so does each change that needs it", () => {
  const all = scene();
  const parts = partsOf(all);
  const now = erased(all, "q");
  assert.deepEqual(plan(now, [remove("p2")], parts), { steps: [], gone: 1 });
  assert.deepEqual(plan(now, [rename("p1", "Links"), connect("p1", "p2")], parts).gone, 1);
  // The new piece belongs beside q, and the last two need the new piece.
  const { steps, gone } = plan(now, [add("n1", { near: "p2" }), connect("n1", "p1"), rename("n1", "Hot links"), rename("p1", "Links")], parts);
  assert.deepEqual([steps.map((s) => s.do), gone], [["change"], 3]);
  assert.equal(plan(erased(all, "data"), [add("n1", { group: "g2" })], parts).gone, 1);
  assert.equal(plan(erased(all, "pq"), [remove("c1"), rename("c1", "reads")], parts).gone, 2);
});
test("an id that nobody gave is gone, whatever it is called", () => {
  const all = scene();
  const edits = [remove("p9"), rename("toString", "x"), swap("__proto__", "Kafka", "event-log"), connect("p1", "n1"), add("n1", { near: "constructor" }), add("n2", { group: "n1" })];
  assert.deepEqual(plan(all, edits), { steps: [], gone: 6 });
  assert.deepEqual(plan(all, [remove("p1")], { p1: "never" }), { steps: [], gone: 1 });
});
test("an id cannot be given twice", () => {
  const { steps, gone } = plan(scene(), [add("n1"), add("n1", { part: "Kafka" }), add("p1")]);
  assert.deepEqual([steps.map((s) => s.entry), gone], [["redis"], 2]);
});
test("a new piece goes into a group and nothing else", () => {
  assert.deepEqual(plan(scene(), [add("n1", { group: "p1" })]), { steps: [], gone: 1 });
});
test("what a newer BOB wrote is left alone", () => {
  const all = scene();
  const parts = partsOf(all);
  by(all, "q-body").customData.bob.v = 2;
  assert.deepEqual(plan(all, [remove("p2"), rename("p2", "x"), connect("p1", "p2")], parts), { steps: [], gone: 3 });
});

// --- Removing, connecting and changing -----------------------------------------------------------------------------------

test("a piece that goes takes its connections along, and they are not counted", () => {
  const all = board(scene(), piece("r", 60, 400), arrow("rp", "r-body", "p-body"), arrow("rq", "r-body", "q-body"), arrow("half", "p-body", null));
  const { steps, gone } = plan(all, [remove("p1"), remove("c1"), remove("p1")]);
  // The arrow that hangs on p alone is no connection. Claude has not seen it, and it stays.
  const going = (by) => ["p-body", "pq", "rp"].map((element) => ({ do: "remove", element, by }));
  // Each is there for the piece that goes. That the piece and an arrow are named again is told with them.
  assert.deepEqual(steps, going(0).map((step, n) => (n < 2 ? { ...step, also: [[2], [1]][n] } : step)));
  assert.equal(gone, 0);
  // What was or is still to be done to one of them counts.
  assert.deepEqual(plan(all, [rename("c1", "never mind"), connect("p1", "g2", "new"), remove("p1"), rename("c2", "late")]), { steps: going(2), gone: 3 });
});
test("what goes is not changed before, and nothing is connected to it any more", () => {
  const { steps, gone } = plan(scene(), [rename("p1", "Links"), swap("p1", "Kafka", "event-log"), remove("p1"), rename("p1", "Late"), connect("p2", "p1")]);
  assert.deepEqual([steps, gone], [[{ do: "remove", element: "p-body", by: 2 }, { do: "remove", element: "pq", by: 2 }], 4]);
});
test("what the learner has locked stays as it is", () => {
  const all = scene();
  const parts = partsOf(all);
  const locked = (...ids) => all.map((e) => (ids.includes(e.id) ? { ...e, locked: true } : e));
  assert.deepEqual(plan(locked("p-body"), [remove("p1"), rename("p1", "x"), swap("p1", "Kafka", "event-log"), connect("p2", "p1")], parts), { steps: [], gone: 4 });
  assert.deepEqual(plan(locked("pq"), [remove("c1"), rename("c1", "x"), connect("p1", "p2", "x")], parts), { steps: [], gone: 3 });
  // A locked arrow is let go when its piece goes. It has no step, and nothing else is done to it either.
  assert.deepEqual(plan(locked("pq"), [remove("p1"), remove("c1")], parts), { steps: [{ do: "remove", element: "p-body", by: 0 }], gone: 1 });
  // One part of a shape is enough.
  const shapes = board(palette("db", "cylinder", 0, 0)).map((e) => (e.id === "db-3" ? { ...e, locked: true } : e));
  assert.deepEqual(plan(shapes, [remove("b1")], { b1: "db-1" }), { steps: [], gone: 1 });
  // It is still a neighbour. And a group is locked by BOB alone, while the learner holds the eraser.
  assert.equal(plan(locked("p-body"), [add("n1", { near: "p1" })], parts).steps.length, 1);
  assert.deepEqual(plan(locked("services-group", "services-tag", "services-title"), [rename("g1", "Core"), add("n1", { group: "g1" })], parts).gone, 0);
});
test("beside a piece that goes there is still a place", () => {
  const all = scene();
  const found = plan(all, [remove("p2"), add("n1", { near: "p2" })]);
  assert.equal(found.gone, 0);
  // It shows until the learner says yes, so nothing is laid over it.
  assert.deepEqual(places(found), [from(middle(all, "q"), 0, 140)]);
});
test("a group is never removed", () => {
  assert.deepEqual(plan(scene(), [remove("g1")]), { steps: [], gone: 1 });
});
test("a change that makes no difference is left out, and counted", () => {
  const all = scene();
  const same = [
    rename("p2", " Click  counts "), rename("p2", ""), rename("g1", "Services"), rename("c1", "clicks"), rename("c1", " "),
    swap("p2", "redis", "cache"), swap("p1", "Service", "service"), swap("p1", "Frobnicator", "service"), connect("p1", "p2"), connect("p1", "p2", " clicks ", true),
  ];
  assert.deepEqual(plan(all, same), { steps: [], gone: same.length });
  // Also where the piece remembers its part as an older catalogue had it.
  const old = board(piece("p", 0, 0, says("p", { catalogue: "redis", kind: "data", generic: "key-value", technology: "Redis", label: "Redis" })));
  assert.deepEqual(plan(old, [swap("p1", "Redis", "cache")]), { steps: [], gone: 1 });
});
test("a connection that is there gets the words that Claude gives it", () => {
  const all = board(scene(), arrow("more", "p-body", "q-body"), words("more-words", "orders", 230, 60, "more"));
  const change = (element, label, was, by = 0) => ({ do: "change", element, to: { label }, words: `${was} -> ${label}`, by });
  assert.deepEqual(plan(scene(), [connect("p1", "p2", "counts")]), { steps: [change("pq", "counts", "clicks")], gone: 0 });
  assert.deepEqual(plan(scene(), [connect("p1", "p2", "counts"), rename("c1", "sums"), connect("p1", "p2", "sums")]), { steps: [change("pq", "counts", "clicks"), change("pq", "sums", "counts", 1)], gone: 1 });
  // Of two that lead there the first, unless one of them says it already.
  assert.deepEqual(plan(all, [connect("p1", "p2", "counts")]).steps, [change("pq", "counts", "clicks")]);
  assert.deepEqual(plan(all, [connect("p1", "p2", "orders")]), { steps: [], gone: 1 });
});
test("two connections on one pair in a proposal are one, with the words of both", () => {
  const back = (...asked) => plan(scene(), asked.map(([label, later]) => connect("p2", "p1", label, later)));
  /** `also`: the changes that are worked into the step of the first. */
  const one = (label, also = [], later = false) => [{ do: "connect", from: "q-body", to: "p-body", label, later, by: 0, ...(also.length > 0 && { also }) }];
  assert.deepEqual(back(["read link"], ["write link"]), { steps: one("read link, write link", [1]), gone: 0 });
  assert.deepEqual(back([""], ["write link"]), { steps: one("write link", [1]), gone: 0 });
  // What it says already is not said twice, nor is a part of a word one of its words.
  assert.deepEqual(back(["read link"], ["write link"], ["read link"], [""]), { steps: one("read link, write link", [1]), gone: 2 });
  assert.deepEqual(back(["read link"], ["link"]), { steps: one("read link, link", [1]), gone: 0 });
  // Words stand between commas, and only those that are new are added.
  assert.deepEqual(back(["set"], ["get, set"]), { steps: one("set, get", [1]), gone: 0 });
  assert.deepEqual(back(["get, set"], ["set, get"], ["set"]), { steps: one("get, set"), gone: 2 });
  // But a comma in a number parts nothing.
  assert.deepEqual(back(["1,000 reads"], ["5,000 reads"]), { steps: one("1,000 reads, 5,000 reads", [1]), gone: 0 });
  // One for which somebody waits and one for which nobody does are not one, and a label has room for 60 letters.
  assert.deepEqual(back(["read link", true], ["write link"]), { steps: one("read link", [], true), gone: 1 });
  assert.deepEqual(back(["r".repeat(29)], ["w".repeat(29)]), { steps: one(`${"r".repeat(29)}, ${"w".repeat(29)}`, [1]), gone: 0 });
  assert.deepEqual(back(["r".repeat(29)], ["w".repeat(30)]), { steps: one("r".repeat(29)), gone: 1 });
});
test("so are two that find an arrow there already: its own words go, and those of the first stay", () => {
  const change = (label, was, by) => ({ do: "change", element: "pq", to: { label }, words: `${was} -> ${label}`, by });
  const there = (...asked) => plan(scene(), asked.map(([label, later]) => connect("p1", "p2", label, later)));
  assert.deepEqual(there(["read link"], ["write link"]), { steps: [change("read link", "clicks", 0), change("read link, write link", "read link", 1)], gone: 0 });
  assert.deepEqual(there(["read link"], ["write link", true]), { steps: [change("read link", "clicks", 0)], gone: 1 });
});
test("words that an arrow has already, and that the proposal gives it too, stay when more come", () => {
  const change = (label, was, by) => ({ do: "change", element: "pq", to: { label }, words: `${was} -> ${label}`, by });
  const there = (...asked) => plan(scene(), asked.map(([label, later]) => connect("p1", "p2", label, later)));
  assert.deepEqual(there(["clicks"], ["write link"]), { steps: [change("clicks, write link", "clicks", 1)], gone: 1 });
  assert.deepEqual(there(["clicks"], ["write link"], ["count"]), { steps: [change("clicks, write link", "clicks", 1), change("clicks, write link, count", "clicks, write link", 2)], gone: 1 });
  assert.deepEqual(there(["clicks"], ["write link, clicks"]), { steps: [change("clicks, write link", "clicks", 1)], gone: 1 });
  assert.deepEqual(there(["clicks"], ["write link", true]), { steps: [], gone: 2 });
  // Without words the proposal says only that they are connected, and the first words that it gives take the place of the old ones.
  assert.deepEqual(there([""], ["write link"]), { steps: [change("write link", "clicks", 1)], gone: 1 });
});
test("a connection is there already when it leads the same way", () => {
  const headed = (startArrowhead, endArrowhead) => board(piece("p", 0, 0), piece("q", 300, 0), arrow("a", "p-body", "q-body", { startArrowhead, endArrowhead }));
  const count = (all, ...edits) => plan(all, edits).steps.filter((s) => s.do === "connect").length;
  const [there, back] = [connect("p1", "p2"), connect("p2", "p1")];
  assert.deepEqual([count(headed(null, "arrow"), there), count(headed(null, "arrow"), back)], [0, 1]);
  assert.deepEqual([count(headed("arrow", null), there), count(headed("arrow", null), back)], [1, 0]);
  assert.deepEqual([count(headed("arrow", "dot"), there), count(headed("arrow", "dot"), back)], [0, 0]);
  assert.deepEqual([count(headed(null, null), there), count(headed(null, null), back)], [1, 1]);
  // Twice in one proposal, and again after the old one went.
  assert.equal(count(headed(null, "arrow"), back, back), 1);
  assert.equal(count(headed(null, "arrow"), remove("c1"), there), 1);
});
test("a piece is not connected to itself, nor a connection to anything", () => {
  assert.deepEqual(plan(scene(), [connect("p1", "p1"), connect("p1", "c1")]), { steps: [], gone: 2 });
});

test("two changes of one piece work one after the other", () => {
  const all = scene();
  const after = (...edits) => plan(all, edits).steps.reduce((bob, { to }) => changed(bob, to), bobOf(by(all, "p-body")));
  const kept = after(rename("p1", "Hot links"), swap("p1", "Redis", "cache"));
  assert.deepEqual([kept.catalogue, kept.label], ["redis", "Hot links"]);
  const { steps } = plan(all, [rename("p1", "Service"), swap("p1", "Redis", "cache"), swap("p1", "Valkey", "cache"), rename("p1", "Hot")]);
  assert.deepEqual(steps.map((s) => s.words), ["Link service -> Service", "Service -> Redis", "Redis -> Valkey", "Valkey -> Hot"]);
});
test("a swap to something that nobody knows keeps that name, where the piece has none of its own", () => {
  const all = board(piece("own", 0, 0, redis("own", "Sessions")), piece("plain", 300, 0, redis("plain")));
  assert.deepEqual(plan(all, [swap("p1", "Frobnicator", "queue"), swap("p2", "Frobnicator", "queue")]).steps, [
    { do: "change", element: "own-body", to: { catalogue: "queue" }, words: "Redis -> Queue", by: 0 },
    { do: "change", element: "plain-body", to: { catalogue: "queue", label: "Frobnicator" }, words: "Redis -> Frobnicator", by: 1 },
  ]);
});
test("only a piece is swapped", () => {
  assert.deepEqual(plan(scene(), [swap("g1", "Redis", "cache"), swap("c1", "Kafka", "event-log")]), { steps: [], gone: 2 });
});
test("a connection gets a name, or another one", () => {
  const all = board(scene(), arrow("qp", "q-body", "p-body"));
  assert.deepEqual(plan(all, [rename("c2", "sends\nback"), rename("c2", "answers")]).steps, [
    { do: "change", element: "qp", to: { label: "sends back" }, words: "sends back", by: 0 },
    { do: "change", element: "qp", to: { label: "answers" }, words: "sends back -> answers", by: 1 },
  ]);
});

test("a shape drawn by hand can go and be connected; its words are not BOB's to change", () => {
  const all = board(piece("p", 0, 0), shape("cron", 300, 0, 120, 60), words("cron-words", "Cron job", 310, 10, "cron"), palette("db", "cylinder", 600, 0), palette("note", "annotation", 900, 0), arrow("runs", "db-4", "p-body"));
  const parts = partsOf(all);
  assert.deepEqual(plan(all, [connect("p1", "b1"), connect("b2", "b1")]).steps.map((s) => [s.from, s.to]), [["p-body", "cron"], ["db-1", "cron"]]);
  assert.deepEqual(plan(all, [rename("b1", "Nightly job"), swap("b1", "Redis", "cache"), rename("b2", "Orders")]), { steps: [], gone: 3 });
  // Whichever part of a shape an arrow holds on to, it goes with the shape.
  assert.deepEqual(plan(all, [remove("b2"), remove("b1")]).steps.map((s) => s.element), ["db-1", "runs", "cron"]);
  assert.deepEqual(plan(all, [connect("b2", "p1"), remove("b2")], { p1: "p-body", b2: "db-3" }).steps.map((s) => s.element), ["db-1", "runs"], "nor does it matter which part the id stands for");
  // Excalidraw attaches no arrow to a shape that is only lines.
  assert.equal(parts.b3, "note-1");
  assert.deepEqual(plan(all, [connect("p1", "b3")]), { steps: [], gone: 1 });
});

test("a large board and twelve new pieces take no time that anyone would notice", () => {
  const things = [];
  for (let n = 0; n < 1000; n += 1) things.push(piece(`p${n}`, 140 * (n % 40), 160 * Math.floor(n / 40)));
  for (let g = 0; g < 20; g += 1) things.push(group(`g${g}`, 700 * (g % 8) - 20, 1600 * Math.floor(g / 8) - 40, 690, 1580));
  for (let n = 0; n < 999; n += 1) things.push(arrow(`a${n}`, `p${n}-body`, `p${n + 1}-body`));
  const all = board(...things);
  const parts = { p1: "p500-body", p2: "p999-body", g1: "g3-group" };
  const edits = Array.from({ length: 12 }, (_, n) => add(`n${n}`, [{ near: "p1" }, { group: "g1", near: "p2" }, {}][n % 3]));
  // The best of seven, which on a quiet Mac takes less than 5 ms. The limit is far above that, for one that is busy: it is
  // there for work that grows with the square of the board.
  const times = Array.from({ length: 7 }, () => {
    const start = performance.now();
    assert.equal(plan(all, edits, parts).steps.length, 12);
    return performance.now() - start;
  });
  assert.ok(Math.min(...times) < 100, `${times.map(Math.round)} ms`);
});
