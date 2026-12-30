// The marks of a proposal: where each step shows on the board, and what goes with a thing that is taken away.
import assert from "node:assert/strict";
import { test } from "node:test";
import { designOf } from "../../src/pieces/design.ts";
import { sizeOf } from "../../src/pieces/piece.ts";
import { planned } from "../../src/pieces/propose.ts";
import { aroundMarks, goingWith, marksOf } from "../../src/pieces/proposed.ts";
import { joining, thingsOn } from "../../src/pieces/reach.ts";
import { shapeSkeletons } from "../../src/pieces/shapes.ts";
import { arrow, board, by, group, made, measured, piece, shape } from "./help/elements.mjs";

const add = (key, x, y, label = "Redis") => ({ do: "add", key, entry: "redis", label, x, y, outside: null });
const connect = (from, to, label = "") => ({ do: "connect", from, to, label, later: false });
const remove = (element) => ({ do: "remove", element });
const change = (element, words) => ({ do: "change", element, to: {}, words });
const marks = (all, ...steps) => marksOf(steps, all, measured);
/** The ways of the new connections. */
const ways = (all, ...steps) => marks(all, ...steps).flatMap((mark) => (mark.do === "connect" ? [mark.way] : []));

/** Excalidraw gives the words in a shape an id. */
const palette = (owner, id, x, y) => shapeSkeletons({ owner, shape: id, x, y, ink: "#e6e6e6" }).flatMap(made).map((e, n) => ({ ...e, id: e.id ?? `${owner}-words${n}` }));
const words = (id, text, x, y, containerId = null) => shape(id, x, y, 7 * text.length, 16, { type: "text", text, originalText: text, containerId });
/** An arrow that runs through these places. */
const line = (id, from, to, points, more = {}) => arrow(id, from, to, { x: points[0][0], y: points[0][1], points: points.map(([x, y]) => [x - points[0][0], y - points[0][1]]), ...more });

/** An end in the middle of the side of an icon, as a share of a body with a name of one line. */
const beside = (elementId, share) => ({ elementId, fixedPoint: [share, 24 / 72], focus: 0, gap: 0 });
/** Two pieces with an arrow between them. Their icons are at 24 to 72 and 324 to 372, and both names are 35 wide. */
const pair = () => board(piece("p", 0, 0), piece("q", 300, 0), line("pq", "p-body", "q-body", [[77, 24], [319, 24]], { startBinding: beside("p-body", 53 / 48), endBinding: beside("q-body", -5 / 48) }), words("pq-words", "reads", 180, 16, "pq"));

test("a new piece covers what it will cover: its icon has its middle where the step says", () => {
  assert.deepEqual(marks([], add("n1", 100, 200, "Ten letter")), [{ do: "add", id: "n1", entry: "redis", label: "Ten letter", box: { x: 65, y: 176, width: 70, height: 72 } }]);
});

test("a new connection leads between the sides that face each other, as the arrow will", () => {
  const all = board(piece("p", 0, 0));
  // Beside each other, from the middle of one icon's side to that of the other, 5 off.
  assert.deepEqual(marks(all, add("n1", 248, 24), connect("p-body", "n1", "reads"))[1], { do: "connect", id: "p-body n1", way: [[77, 24], [219, 24]], label: "reads" });
  assert.deepEqual(marks(all, add("n1", 248, 24), connect("n1", "p-body"))[1], { do: "connect", id: "n1 p-body", way: [[219, 24], [77, 24]], label: "" });
  // Below each other: from under the name to over the icon.
  assert.deepEqual(ways(all, add("n1", 48, 224), connect("p-body", "n1")), [[[48, by(all, "p-body").height + 5], [48, 195]]]);
  // Aslant it has a step half way, with right angles.
  assert.deepEqual(ways(all, add("n1", 448, 224), connect("p-body", "n1")), [[[77, 24], [248, 24], [248, 224], [419, 224]]]);
});

test("it ends where the arrow does that BOB then makes, also beside one that is there", () => {
  const all = pair();
  const [way] = ways(all, connect("q-body", "p-body"));
  const [p, q] = ["p-body", "q-body"].map((id) => thingsOn(all).find((thing) => thing.id === id));
  // The lane beside the arrow in the middle.
  const { start, end } = joining(q, "left", p, [48, 36], 0.3, all);
  assert.deepEqual(way, [start.at, end.at]);
  assert.notEqual(way[0][1], 24);
});

test("two new ones between the same two do not lie on each other, and nor do their words", () => {
  const two = board(piece("p", 0, 0), piece("q", 300, 0));
  const [one, other] = ways(two, connect("p-body", "q-body"), connect("q-body", "p-body"));
  assert.ok(Math.abs(one[0][1] - other[1][1]) > 5 && Math.abs(one[1][1] - other[0][1]) > 5);
  // In the next lane its words would stand on the others.
  const [first, second] = ways(two, connect("p-body", "q-body", "reads"), connect("q-body", "p-body", "invalidates"));
  assert.deepEqual([first, second], [[[77, 24], [319, 24]], [[348, 77], [348, 112], [48, 112], [48, 77]]]);
  assert.deepEqual(ways(pair(), connect("q-body", "p-body", "invalidates")), [second], "also beside one that is there");
});

test("a connection can lead to a group, a shape and a box", () => {
  const all = board(group("g", 400, 0, 320, 200), palette("s", "cylinder", 0, 300), shape("box", 300, 330, 80, 60));
  const cylinder = all.find((e) => e.id.startsWith("s-")).id;
  const [toGroup, toBox] = ways(all, add("n1", 248, 100), connect("n1", "g-group"), connect(cylinder, "box"));
  assert.equal(toGroup.at(-1)[0], 395);
  // The whole of the cylinder is 120 wide.
  assert.deepEqual([toBox[0][0], toBox.at(-1)[0]], [125, 295]);
});

test("a group that BOB has locked for the eraser has its marks too", () => {
  const all = board(piece("p", 0, 0), group("g", 400, 0, 320, 200)).map((e) => (e.id.startsWith("g-") ? { ...e, locked: true } : e));
  assert.equal(ways(all, connect("p-body", "g-group"))[0].at(-1)[0], 395);
});

test("where something stands in between, a connection goes round it by the lower sides, and else by the upper ones", () => {
  const row = [piece("p", 0, 0), piece("q", 200, 0), piece("r", 400, 0)];
  const [low, high] = [[[48, 77], [48, 112], [448, 112], [448, 77]], [[48, -5], [48, -40], [448, -40], [448, -5]]];
  const way = (...more) => ways(board(...structuredClone(row), ...more), connect("p-body", "r-body", "reads"))[0];
  assert.deepEqual(way(), low);
  assert.deepEqual(way(shape("under", 220, 100, 80, 40)), high);
  assert.deepEqual(way(shape("under", 220, 115, 80, 40)), high, "also when it would only pass too near to it");
  // Its words would stand there, 35 wide around the middle at 248.
  assert.deepEqual(way(shape("under", 220, 118, 80, 40)), high);
  assert.deepEqual(way(shape("under", 100, 118, 80, 40)), low, "beside its words");
  // Also what is drawn by hand, a picture, and free words are in the way.
  const two = [piece("p", 0, 0), piece("r", 400, 0)];
  for (const what of [shape("box", 200, 0, 60, 60), shape("photo", 200, 0, 60, 60, { type: "image" }), words("free", "Old system", 200, 16), palette("s", "cylinder", 180, -20)]) {
    assert.notDeepEqual(ways(board(...structuredClone(two), what), connect("p-body", "r-body"))[0], [[77, 24], [419, 24]]);
  }
  assert.deepEqual(ways(board(...two), connect("p-body", "r-body"))[0], [[77, 24], [419, 24]]);
});

test("in a column it goes round by the right sides, and else by the left ones", () => {
  const column = [piece("p", 0, 0), piece("q", 0, 200), piece("r", 0, 400)];
  assert.deepEqual(ways(board(...column), connect("p-body", "r-body")), [[[77, 24], [112, 24], [112, 424], [77, 424]]]);
  assert.deepEqual(ways(board(...column, shape("box", 100, 200, 80, 60)), connect("r-body", "p-body")), [[[19, 424], [-16, 424], [-16, 24], [19, 24]]]);
});

test("where the two lie aslant, it first tries the other two sides that face each other", () => {
  const two = [piece("p", 0, 0), piece("r", 400, 200)];
  const step = [[48, 77], [48, 136], [448, 136], [448, 195]];
  assert.deepEqual(ways(board(...two, shape("box", 230, 40, 40, 40)), connect("p-body", "r-body")), [step]);
  assert.deepEqual(ways(board(...two, shape("box", 230, 40, 40, 40)), connect("r-body", "p-body")), [[...step].reverse()]);
  // That way is taken too.
  assert.deepEqual(ways(board(...two, shape("box", 230, 40, 40, 40), shape("more", 300, 120, 40, 40)), connect("p-body", "r-body")), [[[48, 77], [48, 312], [448, 312], [448, 277]]]);
});

test("between two that lie near each other there is no room for a step, and it goes round them", () => {
  // Excalidraw would lead the arrow back and forth between them, with six corners.
  const to = (x, y) => ways(board(piece("p", 0, 0), piece("r", x, y)), connect("p-body", "r-body"))[0];
  assert.deepEqual(to(80, 0), [[77, 24], [99, 24]], "without a step it is straight");
  assert.deepEqual(to(80, 20), [[48, 77], [48, 132], [128, 132], [128, 97]]);
  assert.deepEqual(to(100, 20), [[77, 24], [98, 24], [98, 44], [119, 44]], "there is room between them");
  // Two that lie wholly aslant need more: 60 from top to bottom is too little there, so it goes round as in a column.
  assert.deepEqual(to(100, 132), [[77, 24], [212, 24], [212, 156], [177, 156]]);
  assert.deepEqual(to(100, 160), [[48, 77], [48, 116], [148, 116], [148, 155]]);
});

test("a connection does not lie on another arrow, nor on the words of one", () => {
  const row = [piece("p", 0, 0), piece("q", 200, 0), piece("r", 400, 0)];
  // Nothing but the line of an arrow is there.
  const all = board(piece("p", 0, 0), piece("r", 400, 0), line("other", null, null, [[120, 24], [300, 24]]));
  assert.deepEqual(ways(all, connect("p-body", "r-body")), [[[48, 77], [48, 112], [448, 112], [448, 77]]]);
  // One that only crosses is no hindrance, but its words are.
  const across = (...more) => ways(board(piece("p", 0, 0), piece("r", 400, 0), line("other", null, null, [[250, -80], [250, 90]]), ...more), connect("p-body", "r-body"))[0];
  assert.deepEqual(across(), [[77, 24], [419, 24]]);
  assert.deepEqual(across(words("said", "reads", 232, 16, "other")), [[48, 77], [48, 112], [448, 112], [448, 77]]);
  // Its own words do not stand on the line of another either.
  const crossed = board(piece("p", 0, 0), piece("r", 400, 0), line("other", null, null, [[250, -80], [250, 90]]));
  assert.deepEqual(ways(crossed, connect("p-body", "r-body", "reads")), [[[48, 77], [48, 112], [448, 112], [448, 77]]]);
  // Two new ones that end at the same piece: the second takes the upper way.
  const [, second] = ways(board(...row), add("n1", 648, 24), connect("p-body", "n1"), connect("q-body", "n1"));
  assert.deepEqual(second, [[248, -5], [248, -40], [648, -40], [648, -5]]);
});

test("its words count as a part of it: where they have no room between the two, it goes round", () => {
  const near = board(piece("p", 0, 0), piece("q", 140, 0));
  assert.deepEqual(ways(near, connect("p-body", "q-body", "reads links")), [[[77, 24], [159, 24]]]);
  assert.deepEqual(ways(near, connect("p-body", "q-body", "publish click event")), [[[48, 77], [48, 112], [188, 112], [188, 77]]]);
});

/** Two in a column with an arrow down between them, and words of this length on it. */
const stacked = (said, ...more) =>
  board(piece("p", 0, 0), piece("q", 0, 200), line("pq", "p-body", "q-body", [[48, 77], [48, 195]], { startBinding: beside("p-body", 0.5), endBinding: beside("q-body", 0.5) }), said ? words("pq-words", said, 48 - (7 * said.length) / 2, 128, "pq") : [], ...more);

test("back between two in a column it runs clear of the words on the first arrow", () => {
  const back = (said, label, ...more) => ways(stacked(said, ...more), connect("q-body", "p-body", label))[0];
  // Beside an arrow without words it takes the next lane, a fifth of the side to the left.
  const [[x], ...rest] = back("", "");
  assert.ok(Math.abs(x - 38.4) < 0.01 && rest.length === 1);
  // The words of the first are 35 wide there, 17 to each side.
  const round = [[77, 224], [112, 224], [112, 24], [77, 24]];
  assert.deepEqual(back("reads", ""), round);
  assert.deepEqual(back("reads", "returns"), round);
});

test("words that would not fit beside the first arrow lead the way round further out", () => {
  const back = (said, label, ...more) => ways(stacked(said, ...more), connect("q-body", "p-body", label))[0];
  // 161 wide, and 16 clear of the words that end at 65.5.
  const out = 65.5 + 16 + 161 / 2;
  assert.deepEqual(back("reads", "invalidates cached link"), [[77, 224], [out, 224], [out, 24], [77, 24]]);
  // The words of the first arrow can be as long: 119 to its right they reach to 48 + 80.5.
  const further = 48 + 80.5 + 16 + 161 / 2;
  assert.deepEqual(back("reads the address again", "invalidates cached link"), [[77, 224], [further, 224], [further, 24], [77, 24]]);
  // Without words there is still its line.
  const line = 48 + 16 + 161 / 2;
  assert.deepEqual(ways(stacked("", shape("left", -60, 90, 80, 90)), connect("q-body", "p-body", "invalidates cached link"))[0], [[77, 224], [line, 224], [line, 24], [77, 24]]);
  // At the right there is something, so it goes out at the left.
  const left = 30.5 - 16 - 161 / 2;
  assert.deepEqual(back("reads", "invalidates cached link", shape("right", 140, 80, 80, 90)), [[19, 224], [left, 224], [left, 24], [19, 24]]);
});

test("a letter of the first arrow's words is as much in the way as the middle of them", () => {
  // "get" reaches from 37.5 to 58.5, and the lane beside the first arrow is at 38.4.
  assert.deepEqual(ways(stacked("get"), connect("q-body", "p-body"))[0], [[77, 224], [112, 224], [112, 24], [77, 24]]);
});

test("further out than 300 beyond the nearer of its two pieces it does not go", () => {
  // At the left and at the right there is something, up to here. The pieces reach from 24 to 72.
  const back = (left, right) =>
    ways(stacked("reads", shape("left", left, 80, -10 - left, 90), shape("right", 140, 80, right - 140, 90)), connect("q-body", "p-body", "invalidates cached link"))[0];
  const clear = 16 + 161 / 2;
  assert.deepEqual(back(-700, 372 - clear), [[77, 224], [372, 224], [372, 24], [77, 24]]);
  assert.deepEqual(back(-276 + clear, 700), [[19, 224], [-276, 224], [-276, 24], [19, 24]]);
  const near = back(-276.5 + clear, 372.5 - clear);
  assert.ok(near.every(([x]) => x > -100 && x < 200), near.join(" "));
});

test("too near to each other for an arrow with a head, two level things are gone round", () => {
  // Excalidraw would lead the arrow in a loop through both.
  const to = (x, y) => ways(board(piece("p", 0, 0), piece("r", x, y)), connect("p-body", "r-body"))[0];
  // So near to each other it goes round by the ends, 42 beyond them, and not by what they are at.
  assert.deepEqual(to(48 + 15, 0), [[48, 77], [48, 119], [111, 119], [111, 77]]);
  assert.deepEqual(to(48 + 16, 0), [[77, 24], [83, 24]]);
  assert.deepEqual(to(0, 72 + 15), [[77, 24], [119, 24], [119, 111], [77, 111]]);
  assert.deepEqual(to(0, 72 + 16), [[48, 77], [48, 83]]);
});

test("a way right beside something is better than one through a thing, or on another arrow", () => {
  const row = [piece("p", 0, 0), piece("q", 200, 0), piece("r", 400, 0)];
  const [low, high] = [[[48, 77], [48, 112], [448, 112], [448, 77]], [[48, -5], [48, -40], [448, -40], [448, -5]]];
  const way = (...more) => ways(board(...structuredClone(row), ...more), connect("p-body", "r-body"))[0];
  assert.deepEqual(way(shape("near", 100, 115, 80, 40), shape("over", 150, -60, 60, 40)), low);
  assert.deepEqual(way(line("along", null, null, [[100, 112], [300, 112]]), shape("near", 100, -35, 40, 30)), high);
});

test("a new connection keeps to the size that its pieces have after the changes", () => {
  const row = board(piece("p", 0, 0), piece("q", 200, 0), piece("r", 400, 0));
  const rename = (element, label) => ({ do: "change", element, to: { label }, words: `Cache -> ${label}` });
  // Two lines of a name reach 16 further down than one.
  const long = "Sessions and rate limits";
  const { width, height } = sizeOf({ label: long }, measured);
  assert.ok(width > 48 && height === 72 + 16);
  assert.deepEqual(ways(row, rename("p-body", long), connect("p-body", "r-body")), [[[48, 93], [48, 128], [448, 128], [448, 77]]]);
  // What it goes round counts with its new size too, whichever comes first.
  assert.deepEqual(ways(board(piece("p", 0, 0), piece("q", 0, 200), piece("r", 0, 400)), connect("p-body", "q-body", "ok"), rename("q-body", long)), [[[48, 77], [48, 195]]]);
  // At its side an arrow begins as far off the wider piece, whose name is 84 wide around 48.
  assert.deepEqual(ways(board(piece("p", 0, 0), piece("r", 400, 0)), rename("p-body", long), connect("p-body", "r-body")), [[[48 + 42 + 5, 24], [419, 24]]]);
  // It keeps to the lane beside one that is there, which goes along with the piece.
  const [[start, end]] = ways(board(pair().filter((e) => e.id !== "pq-words")), rename("p-body", long), connect("q-body", "p-body"));
  assert.ok(start[0] === 319 && end[0] === 95 && Math.abs(start[1] - 14.4) < 0.01 && Math.abs(end[1] - 14.4) < 0.01);
});

test("nor does it lie on the name that a group has after the changes, or on the words of another connection", () => {
  const low = [[48, 77], [48, 112], [348, 112], [348, 77]];
  // The tag begins at 110 and ends 20 beyond its title: at 151 with "Old", and across the way with the new name.
  const grouped = board(group("g", 100, 4, 100, 400, { customData: { bob: { v: 1, role: "group", owner: "g", group: "plain", label: "Old", note: "" } } }), piece("p", 300, -110), piece("q", 300, 120));
  const [down] = ways(grouped, connect("p-body", "q-body"));
  assert.deepEqual(down, [[348, -33], [348, 115]]);
  assert.notDeepEqual(ways(grouped, { do: "change", element: "g-group", to: { label: "Everything that counts the clicks" }, words: "" }, connect("p-body", "q-body"))[0], down);
  // Across the way another arrow runs, whose words come only now.
  const crossed = board(piece("p", 0, 0), piece("q", 300, 0), line("other", null, null, [[198, -80], [198, 128]]));
  assert.deepEqual(ways(crossed, connect("p-body", "q-body")), [[[77, 24], [319, 24]]]);
  assert.deepEqual(ways(crossed, connect("p-body", "q-body"), { do: "change", element: "other", to: { label: "reads" }, words: "reads" }), [low]);
});

test("what lies around the two is not in the way, and nor is the frame of a group, but its name is", () => {
  const two = [piece("p", 0, 0), piece("q", 300, 0)];
  const straight = [[77, 24], [319, 24]];
  assert.deepEqual(ways(board(shape("around", -100, -100, 700, 400), ...two), connect("p-body", "q-body")), [straight]);
  assert.deepEqual(ways(board(shape("around", -100, -100, 250, 400), ...two), connect("p-body", "q-body")), [straight], "around the one of them");
  assert.deepEqual(ways(board(group("g", 200, -100, 300, 400), ...two), connect("p-body", "q-body")), [straight]);
  assert.deepEqual(ways(board(group("g", 150, 0, 300, 400), ...two), connect("p-body", "q-body")), [[[48, 77], [48, 112], [348, 112], [348, 77]]]);
});

test("where no way is free it takes the one that crosses least", () => {
  const row = [piece("p", 0, 0), piece("q", 200, 0), piece("q2", 400, 0), piece("r", 600, 0)];
  const [under, over] = [shape("under", 150, 100, 60, 40), [shape("over", 150, -60, 60, 40), shape("over2", 450, -60, 60, 40)]];
  assert.deepEqual(ways(board(...row, under, over), connect("p-body", "r-body")), [[[48, 77], [48, 112], [648, 112], [648, 77]]]);
  assert.deepEqual(ways(board(...row, under, shape("under2", 450, 100, 60, 40), over[0]), connect("p-body", "r-body")), [[[48, -5], [48, -40], [648, -40], [648, -5]]]);
});

test("what the proposal takes away is not in the way", () => {
  const row = board(piece("p", 0, 0), piece("q", 200, 0), piece("r", 400, 0));
  assert.deepEqual(ways(row, connect("p-body", "r-body"), remove("q-body")), [[[77, 24], [419, 24]]]);
  // Nor does a new arrow keep to a lane beside one that goes.
  assert.deepEqual(ways(pair(), remove("pq"), connect("q-body", "p-body")), [[[319, 24], [77, 24]]]);
});

test("with a pen without right angles it goes straight across, and round something with right angles all the same", () => {
  const way = (...all) => marksOf([connect("p-body", "r-body")], board(...all), measured, false)[0].way;
  // Such an arrow aims at the middle of all of a piece, and not of its icon.
  assert.deepEqual(way(piece("p", 0, 0), piece("r", 400, 200)), [[77, 36], [419, 236]]);
  assert.deepEqual(way(piece("p", 0, 0), piece("q", 200, 0), piece("r", 400, 0)), [[48, 77], [48, 112], [448, 112], [448, 77]]);
});

test("what goes is marked as far as it reaches, and an arrow along its way", () => {
  const all = board(pair(), palette("s", "cylinder", 0, 300));
  const cylinder = all.find((e) => e.id.startsWith("s-")).id;
  const { x, y, width, height } = by(all, "p-body");
  const found = marks(all, remove("p-body"), remove("pq"), remove(cylinder));
  assert.deepEqual(found[0], { do: "remove", id: "p-body", box: { x, y, width, height }, way: null });
  assert.deepEqual(found[1], { do: "remove", id: "pq", box: { x: 77, y: 24, width: 242, height: 0 }, way: [[77, 24], [319, 24]] });
  assert.deepEqual([found[2].box.x, found[2].box.y, found[2].box.width, found[2].way], [0, 300, 120, null]);
});

test("a change is told under what it is about, and all of one thing together", () => {
  const all = board(pair(), group("g", 0, 200, 320, 200));
  const found = marks(all, change("p-body", "Cache -> Redis"), change("g-group", "Group -> Data"), change("p-body", "Redis -> Links"), change("pq", "reads -> writes"));
  const [body, tag] = [by(all, "p-body"), by(all, "g-tag")];
  assert.deepEqual(found, [
    { do: "change", id: "p-body", at: [48, body.y + body.height], words: ["Cache -> Redis", "Redis -> Links"] },
    { do: "change", id: "g-group", at: [tag.x + tag.width / 2, tag.y + tag.height], words: ["Group -> Data"] },
    // Under the words that it has.
    { do: "change", id: "pq", at: [198, 32], words: ["reads -> writes"] },
  ]);
  const bare = board(piece("p", 0, 0), piece("q", 300, 0), line("pq", "p-body", "q-body", [[77, 24], [319, 24]]));
  assert.deepEqual(marks(bare, change("pq", "writes"))[0].at, [198, 24]);
});

test("a step whose thing is gone, or has no place, has no mark, and nothing on the board changes", () => {
  const all = board(pair(), piece("lost", 0, 0));
  Object.assign(by(all, "q-body"), { isDeleted: true });
  Object.assign(by(all, "lost-body"), { x: NaN });
  const was = structuredClone(all);
  assert.deepEqual(marks(all, remove("q-body"), change("q-body", "x"), connect("p-body", "q-body"), remove("lost-body"), connect("p-body", "n1"), remove("nothing")), []);
  assert.deepEqual(all, was);
});

test("with a piece go its parts, with an arrow its words, and nothing else", () => {
  const all = pair();
  assert.deepEqual([...goingWith(["p-body"], all)].sort(), ["p-body", "p-caption", "p-icon"]);
  assert.deepEqual([...goingWith(["p-body", "pq"], all)].sort(), ["p-body", "p-caption", "p-icon", "pq", "pq-words"]);
});

test("with a shape go all its parts and the words that Claude took for its name", () => {
  const all = board(palette("s", "container", 0, 0), palette("t", "container", 400, 0), words("alone", "Not in it", 0, 400), shape("box", 0, 500, 200, 120), words("name", "Worker", 20, 520), shape("other", 300, 500, 200, 120), words("in", "Other", 370, 550, "other"));
  const { drawn } = designOf(all, new Set());
  const named = (label) => drawn.find((each) => each.label === label).element;
  const titled = goingWith([all[0].id], all);
  assert.deepEqual([...titled].sort(), all.filter((e) => e.id.startsWith("s-")).map((e) => e.id).sort());
  // Typed over the box, and not written in it.
  assert.deepEqual([...goingWith([named("Worker")], all)].sort(), ["box", "name"]);
  assert.deepEqual([...goingWith([named("Other")], all)].sort(), ["in", "other"]);
});

test("a shape that the learner has grouped with others goes alone", () => {
  const all = board(shape("one", 0, 0, 80, 60, { groupIds: ["mine"] }), shape("two", 100, 0, 80, 60, { groupIds: ["mine"] }), words("w", "One", 20, 20, "one"));
  assert.deepEqual([...goingWith(["one"], all)].sort(), ["one", "w"]);
});

test("the marks lie in one box, with the words of the connections and of the changes", () => {
  assert.equal(aroundMarks([], measured, 1), null);
  const all = pair();
  // From the left end of the one to what the other will cover, each with room for its sign. A new piece of five letters is 48 wide.
  const at = aroundMarks(marks(all, add("n1", 48, 324, "Redis"), change("q-body", "Cache -> Click counts")), measured, 1);
  assert.deepEqual([at.x, at.y + at.height], [24 - 20, 300 + 72 + 20]);
  assert.equal(at.x + at.width, 348 + (7 * 21 + 35) / 2, "the tag under the changed piece is wider than it");
  // The tag on a line that goes straight down stands out at both sides.
  const down = aroundMarks(marks(board(piece("p", 0, 0)), add("n1", 48, 424), connect("p-body", "n1", "looks up the link")), measured, 1);
  assert.deepEqual([down.x, down.x + down.width], [48 - (7 * 17 + 35) / 2, 48 + (7 * 17 + 35) / 2]);
  // An arrow that goes counts with its way.
  assert.deepEqual(aroundMarks(marks(all, remove("pq")), measured, 1), { x: 77, y: 24, width: 242, height: 0 });
});

test("signs and tags keep their size on a board that is zoomed out, and so take more of it", () => {
  const all = pair();
  assert.deepEqual(aroundMarks(marks(all, remove("p-body")), measured, 0.5).x, aroundMarks(marks(all, remove("p-body")), measured, 1).x - 20);
  const tag = (words, zoom) => aroundMarks(marks(all, change("q-body", words)), measured, zoom);
  assert.equal(tag("Cache -> Redis", 0.5).width, 2 * tag("Cache -> Redis", 1).width);
  // It is never wider than its 260 pixels: what is longer goes on in the next line.
  assert.equal(tag("Cache -> ".padEnd(80, "x"), 1).width, 260);
  assert.ok(tag("Cache -> ".padEnd(80, "x"), 1).height > 2 * tag("Cache -> Redis", 1).height);
});

test("a large board and a full proposal: the plan and its marks take a few milliseconds", () => {
  const pieces = Array.from({ length: 500 }, (_, n) => piece(`p${n}`, (n % 25) * 200, Math.floor(n / 25) * 200));
  const arrows = Array.from({ length: 499 }, (_, n) => line(`a${n}`, `p${n}-body`, `p${n + 1}-body`, [[0, 0], [10, 0]]));
  const all = board(...pieces, ...arrows);
  const edits = Array.from({ length: 4 }, (_, n) => [
    { do: "add", id: `n${n}`, part: "Redis", kind: "cache", name: "", group: null, near: `p${n}` },
    { do: "connect", from: `p${n}`, to: `n${n}`, label: "reads", later: false },
    { do: "remove", of: `p${n + 100}` },
  ]).flat();
  const parts = Object.fromEntries(pieces.map((_, n) => [`p${n}`, `p${n}-body`]));
  const times = Array.from({ length: 9 }, () => {
    const from = performance.now();
    const { steps, gone } = planned({ edits, dropped: 0 }, parts, all, measured);
    assert.equal(gone, 0);
    assert.equal(marksOf(steps, all, measured).length, steps.length);
    return performance.now() - from;
  });
  // A generous limit: the Mac can be busy. On a quiet one it is about 4 ms.
  assert.ok(Math.min(...times) < 60, `${Math.min(...times)} ms`);
});

test("on a drawn board a new piece is as large as its outline, and its arrow ends at that", () => {
  const all = board(piece("p", 0, 0, {}, { shown: "drawn" }));
  const [mark, joined] = marks(all, add("n1", 400, 40), connect("p-body", "n1"));
  assert.equal(mark.shown, "drawn");
  assert.ok(mark.box.width >= 120 && mark.box.height >= 60);
  assert.deepEqual([mark.box.x + mark.box.width / 2, mark.box.y + mark.box.height / 2], [400, 40]);
  const body = by(all, "p-body");
  assert.deepEqual([joined.way[0][0], joined.way.at(-1)[0]], [body.x + body.width + 5, mark.box.x - 5]);
  assert.equal(marksOf([add("n1", 0, 0)], [], measured, true, "drawn")[0].shown, "drawn", "a board without pieces goes by the pen");
});
