// The changes that Claude proposes, as the chat lists them. The steps are those that the board's own rules make of a proposal.
import assert from "node:assert/strict";
import { test } from "node:test";
import { changesIn, leftOut, lineOf, linesIn } from "../../src/chat/changes.ts";
import { designOf } from "../../src/pieces/design.ts";
import { planned } from "../../src/pieces/propose.ts";
import { arrow, board, group, measured, piece, shape } from "./help/elements.mjs";

const named = (owner, label, x, y, bob = {}) => {
  const parts = piece(owner, x, y);
  parts[2].customData.bob = { ...parts[2].customData.bob, label, ...bob };
  return parts;
};
const add = (id, name, more = {}) => ({ do: "add", id, part: "Redis", kind: "cache", name, group: null, near: null, ...more });
const connect = (from, to, label = "", later = false) => ({ do: "connect", from, to, label, later });
const remove = (of) => ({ do: "remove", of });
const rename = (of, name) => ({ do: "rename", of, name });

/**
 * What the chat says of these changes on this board. `edits` is given the id of an element in the design. `now` is the board as the
 * learner has changed it since Claude saw it.
 */
function said(all, edits, now = all) {
  const { pieces, groups, drawn, links } = designOf(all, new Set());
  const every = [...pieces, ...groups, ...drawn, ...links];
  const of = (element) => every.find((each) => each.element === element).id;
  const parts = Object.fromEntries(every.map(({ id, element }) => [id, element]));
  const { steps } = planned({ edits: edits(of), dropped: 0 }, parts, now, measured);
  return changesIn(steps, designOf(now, new Set()), new Set(now.filter((e) => e.type === "arrow").map((e) => e.id)));
}
const words = (all, edits, now) => said(all, edits, now).map((each) => each.words);
const area = (owner, x, y, width, height, label) => group(owner, x, y, width, height, { customData: { bob: { v: 1, role: "group", owner, group: "plain", label, note: "" } } });

const row = () => board(named("p", "Link service", 0, 0), named("q", "Old queue", 300, 0), arrow("pq", "p-body", "q-body"));

test("a new piece is named, and what it is when its name does not say it", () => {
  assert.deepEqual(said(row(), () => [add("n1", "Hot links"), add("n2", "")]), [
    { words: "Add Hot links (Redis)", note: "", by: 0 },
    { words: "Add Redis", note: "", by: 1 },
  ]);
});

test("a connection names both its ends, new ones too, and what is written on it", () => {
  assert.deepEqual(words(row(), (of) => [add("n1", "Hot links"), connect(of("p-body"), "n1", "looks up"), connect("n1", of("q-body"))]), [
    "Add Hot links (Redis)",
    "Connect Link service to Hot links: looks up",
    "Connect Hot links to Old queue",
  ]);
});

test("a connection that nobody waits for says so: its mark does not", () => {
  assert.deepEqual(said(row(), (of) => [connect(of("q-body"), of("p-body"), "", true)]), [{ words: "Connect Old queue to Link service", note: "Later: nobody waits for the answer.", by: 0 }]);
});

test("a piece takes its connections along in one line, and says when a note goes with it", () => {
  assert.deepEqual(said(row(), (of) => [remove(of("q-body"))]), [{ words: "Remove Old queue and its connection", note: "", by: 0 }]);
  const all = board(named("p", "Link service", 0, 0), named("q", "Old queue", 300, 0, { note: "Kept for the audit." }), named("r", "Worker", 600, 0), arrow("pq", "p-body", "q-body"), arrow("qr", "q-body", "r-body"));
  assert.deepEqual(said(all, (of) => [remove(of("q-body"))]), [{ words: "Remove Old queue and its 2 connections", note: "Its note goes too.", by: 0 }]);
  // An arrow between two that both go is told once.
  assert.deepEqual(words(all, (of) => [remove(of("q-body")), remove(of("r-body"))]), ["Remove Old queue and its 2 connections", "Remove Worker"]);
});

test("a connection that goes alone is named by its ends", () => {
  assert.deepEqual(words(row(), (of) => [remove(of("pq"))]), ["Remove the connection from Link service to Old queue"]);
});

test("a change says what was and what will be, and on an arrow where that stands", () => {
  assert.deepEqual(words(row(), (of) => [rename(of("p-body"), "Links"), { do: "swap", of: of("q-body"), part: "Kafka", kind: "event-log" }, rename(of("pq"), "sends")]), [
    "Rename Link service to Links",
    "Change Old queue from Cache to Apache Kafka",
    "On the connection from Link service to Old queue: sends",
  ]);
  const kafka = (of) => ({ do: "swap", of: of("p-body"), part: "Kafka", kind: "event-log" });
  // A piece that is called by what it is says it once, and has its new name when that changes too.
  assert.deepEqual(words(board(named("p", "Cache", 0, 0)), (of) => [kafka(of), rename(of("p-body"), "Clicks")]), ["Change Cache to Apache Kafka", "Rename Apache Kafka to Clicks"]);
  // What a name looks like does not matter, and a part that nobody knows keeps its name.
  assert.deepEqual(words(board(named("p", "In -> out", 0, 0)), (of) => [rename(of("p-body"), "Out -> in")]), ["Rename In -> out to Out -> in"]);
  assert.deepEqual(words(board(named("p", "Cache", 0, 0)), (of) => [{ ...kafka(of), part: "Clickstore", kind: "cache" }]), ["Change Cache to Clickstore"]);
  assert.deepEqual(words(board(area("g", 0, 0, 400, 300, "Services")), (of) => [rename(of("g-group"), "Core")]), ["Rename Services to Core"]);
});

test("a new piece says the group that it goes into", () => {
  const all = board(area("g", 0, 0, 500, 300, "Services"), named("p", "Links", 40, 60));
  assert.deepEqual(said(all, (of) => [add("n1", "Hot links", { group: of("g-group") }), add("n2", "", { near: of("p-body") }), add("n3", "Far", {})]), [
    { words: "Add Hot links (Redis) to Services", note: "", by: 0 },
    { words: "Add Redis to Services", note: "", by: 1 },
    { words: "Add Far (Redis)", note: "", by: 2 },
  ]);
});

test("a piece that finds no room in its group says where it stands, and not that it goes into it, nor into one around that", () => {
  const small = [area("g", 0, 0, 140, 110, "Data"), named("p", "Links", 20, 30)];
  for (const all of [board(...small), board(area("outer", -500, -500, 1200, 1200, "Region"), ...small)]) {
    assert.deepEqual(said(all, (of) => [add("n1", "Hot links", { group: of("g-group") })]), [{ words: "Add Hot links (Redis)", note: "It stands beside Data, which has no room for it.", by: 0 }]);
  }
});

test("a new piece with the name of one that is there says so", () => {
  const all = board(named("p", "Edge cache", 0, 0), named("q", "Links", 300, 0));
  const note = "There is one with that name already.";
  assert.deepEqual(said(all, () => [add("n1", "Edge cache"), add("n2", "edge  cache"), add("n3", "Edge")]).map((each) => each.note), [note, note, ""]);
  // Not when that one goes, or gets another name.
  assert.deepEqual(said(all, (of) => [remove(of("p-body")), add("n1", "Edge cache")]).map((each) => each.note), ["", ""]);
  assert.deepEqual(said(all, (of) => [rename(of("p-body"), "CDN"), add("n1", "Edge cache")]).map((each) => each.note), ["", ""]);
  // Beside the other thing that there can be to say.
  const full = board(area("g", 0, 0, 140, 110, "Data"), named("p", "Links", 20, 30));
  assert.equal(said(full, (of) => [add("n1", "Links", { group: of("g-group") })])[0].note, `${note} It stands beside Data, which has no room for it.`);
});

test("an arrow with an end that was pulled off since is called an arrow", () => {
  const all = row();
  const loose = all.map((e) => (e.id === "pq" ? { ...e, endBinding: null } : e));
  assert.deepEqual(words(all, (of) => [remove(of("pq"))], loose), ["Remove an arrow"]);
  assert.deepEqual(words(all, (of) => [rename(of("pq"), "sends")], loose), ["On an arrow: sends"]);
  // What else is not in the design any more was drawn: a shape without words, from which no arrow leads now.
  const drawn = board(named("p", "Links", 0, 0), shape("box", 300, 0, 100, 60), arrow("a", "p-body", "box"));
  assert.deepEqual(words(drawn, (of) => [remove(of("box"))], drawn.filter((e) => e.id !== "a")), ["Remove something you drew"]);
});

test("what was drawn by hand goes by its words, or by its shape", () => {
  const all = board(named("p", "Links", 0, 0), shape("box", 300, 0, 100, 60), arrow("a", "p-body", "box"));
  assert.deepEqual(words(all, (of) => [remove(of("box"))]), ["Remove the box and its connection"]);
});

test("a name with breaks in it is one line", () => {
  assert.deepEqual(words(board(named("p", "Link\nservice", 0, 0)), (of) => [remove(of("p-body"))]), ["Remove Link service"]);
});

test("each line has the place of its change, and those of others that it tells too", () => {
  const all = board(named("p", "Link service", 0, 0), named("q", "Old queue", 300, 0), named("r", "Worker", 600, 0), arrow("pq", "p-body", "q-body"), arrow("qr", "q-body", "r-body"));
  const places = (edits, now) => said(all, edits, now).map(({ by, also }) => (also ? [by, ...also] : by));
  // The second has no place on the board, and so no line.
  assert.deepEqual(places((of) => [add("n1", "Hot links"), remove("p9"), connect(of("p-body"), "n1"), rename(of("p-body"), "Links")]), [0, 2, 3]);
  // The connections that go with a piece are told with it, also when Claude takes one of them away by itself.
  assert.deepEqual(places((of) => [add("n1", ""), remove(of("q-body"))]), [0, 1]);
  assert.deepEqual(places((of) => [remove(of("pq")), remove(of("q-body")), remove(of("qr"))]), [[1, 0, 2]]);
  // A name for a new piece, and more words for a new connection.
  assert.deepEqual(places((of) => [add("n1", ""), connect("n1", of("p-body"), "get"), rename("n1", "Hot links"), connect("n1", of("p-body"), "set")]), [[0, 2], [1, 3]]);
});

test("a line for the document stands as it will be written, without a sign of its own before it", () => {
  const write = (text) => ({ do: "write", text, why: "" });
  assert.deepEqual(["Reads: 40 a second.", "- Reads: 40 a second.", " *  Reads: 40 a second. ", "\u2022 Reads: 40 a second."].map(lineOf), Array(4).fill("Reads: 40 a second."));
  assert.deepEqual(["-40 degrees", "2 - 1 is 1", "**Reads** matter"].map(lineOf), ["-40 degrees", "2 - 1 is 1", "**Reads** matter"]);
  const edits = [add("n1", ""), write("- Reads: 40 a second."), remove("p1"), write("Writes: 2 a second.")];
  assert.deepEqual(linesIn(edits), [{ words: "Write: Reads: 40 a second.", note: "", by: 1 }, { words: "Write: Writes: 2 a second.", note: "", by: 3 }]);
});

const [ONE, MORE] = ["it names", "they name"].map((what) => `what ${what} is gone or locked, it is there already, or it does not go with another change.`);

test("what is left out is told with its reason, a sentence for each: BOB could not use it, or the board has no place for it", () => {
  const left = (dropped, gone) => leftOut({ dropped, gone, left: 3 });
  assert.deepEqual(left(0, 0), []);
  assert.deepEqual(left(1, 0), ["1 change is left out: BOB could not use it."]);
  assert.deepEqual(left(2, 0), ["2 changes are left out: BOB could not use them."]);
  assert.deepEqual(left(0, 1), [`1 change is left out: ${ONE}`]);
  assert.deepEqual(left(0, 2), [`2 changes are left out: ${MORE}`]);
  assert.deepEqual(left(2, 1), ["2 changes are left out: BOB could not use them.", `1 change is left out: ${ONE}`]);
});

test("where nothing is left it says so of all of them", () => {
  const left = (dropped, gone) => leftOut({ dropped, gone, left: 0 });
  assert.deepEqual(left(1, 0), ["BOB could not use it."]);
  assert.deepEqual(left(2, 0), ["BOB could not use them."]);
  assert.deepEqual(left(0, 1), [`It does not fit this board: ${ONE}`]);
  assert.deepEqual(left(0, 3), [`None of them fits this board: ${MORE}`]);
  assert.deepEqual(left(1, 1), [`None of them fits this board: ${MORE}`], "two, of which BOB could not use one");
});
