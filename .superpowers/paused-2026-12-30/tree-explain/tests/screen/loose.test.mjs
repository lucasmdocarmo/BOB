// The pieces that no arrow touches, which a solution can leave behind, and the words about them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { joinWords, looseIn, looseWords } from "../../src/challenge/loose.ts";

const piece = (id, label, more = {}) => ({ id, element: `e-${id}`, label, technology: null, part: "Service", note: "", details: [], group: null, ...more });
const group = (id, label, more = {}) => ({ id, element: `e-${id}`, label, kind: "Region", note: "", group: null, ...more });
const link = (from, to, more = {}) => ({ id: `${from}-${to}`, element: `e-${from}-${to}`, from, to, label: "", heads: "end", later: false, ...more });
const design = (more) => ({ pieces: [], groups: [], drawn: [], links: [], selected: [], ...more });

/** As in the first try with the real Claude: nine pieces, and three arrows. */
const DROPBOX = design({
  pieces: [
    piece("p1", "Client app", { part: "Client" }),
    piece("p2", "API gateway", { part: "API gateway" }),
    piece("p3", "Metadata service"),
    piece("p4", "Metadata DB", { part: "SQL database" }),
    piece("p5", "Blob storage", { part: "Object storage", technology: "Amazon S3" }),
    piece("p6", "Cache", { part: "Cache", technology: "Redis" }),
    piece("p7", "Change queue", { part: "Event log", technology: "Apache Kafka" }),
    piece("p8", "Notification service"),
    piece("p9", "Background workers", { part: "Worker" }),
  ],
  links: [link("p1", "p2", { label: "metadata calls" }), link("p2", "p3", { label: "authed calls" }), link("p1", "p5", { label: "chunks" })],
});

test("nine pieces and three arrows leave five without a connection", () => {
  assert.deepEqual(looseIn(DROPBOX), ["Metadata DB", "Cache", "Change queue", "Notification service", "Background workers"]);
  assert.equal(looseWords(looseIn(DROPBOX)), "5 pieces have no connection yet: Metadata DB, Cache, Change queue, Notification service and 1 more.");
  assert.equal(joinWords(looseIn(DROPBOX)), "Add the missing connections: Metadata DB, Cache, Change queue, Notification service, Background workers");
});

test("an arrow counts at both its ends, whichever way it points and whenever it happens", () => {
  const pieces = [piece("p1", "A"), piece("p2", "B"), piece("p3", "C")];
  for (const more of [{}, { heads: "none" }, { later: true }]) assert.deepEqual(looseIn(design({ pieces, links: [link("p2", "p1", more)] })), ["C"]);
  // One that leads to a drawn shape, and one from the piece to itself, which joins it to nothing.
  assert.deepEqual(looseIn(design({ pieces, drawn: [{ id: "b1", element: "e", shape: "box", label: "Later", group: null }], links: [link("p1", "b1"), link("p2", "p2")] })), ["B", "C"]);
});

test("an arrow to a group is one for all that lies in it, however deep", () => {
  const groups = [group("g1", "Region"), group("g2", "Data", { group: "g1" }), group("g3", "Other")];
  const pieces = [piece("p1", "Gateway"), piece("p2", "Cache", { group: "g2" }), piece("p3", "DB", { group: "g2" }), piece("p4", "Alone", { group: "g3" })];
  assert.deepEqual(looseIn(design({ groups, pieces, links: [link("p1", "g1")] })), ["Alone"]);
  // One to a piece in it says nothing of the piece beside that.
  assert.deepEqual(looseIn(design({ groups, pieces, links: [link("p1", "p2")] })), ["DB", "Alone"]);
});

test("an arrow between a thing and the group around it says nothing of what else is in there", () => {
  const groups = [group("g1", "Region"), group("g2", "Data", { group: "g1" })];
  const pieces = [piece("p1", "API", { group: "g1" }), piece("p2", "Queue", { group: "g1" }), piece("p3", "DB", { group: "g2" })];
  for (const [from, to] of [["p1", "g1"], ["g1", "p1"]]) assert.deepEqual(looseIn(design({ groups, pieces, links: [link(from, to)] })), ["Queue", "DB"]);
  // However deep the thing lies, and also when it is a group itself, or a drawn shape.
  assert.deepEqual(looseIn(design({ groups, pieces, links: [link("p3", "g1")] })), ["API", "Queue"]);
  assert.deepEqual(looseIn(design({ groups, pieces, links: [link("g2", "g1")] })), ["API", "Queue"]);
  assert.deepEqual(looseIn(design({ groups, pieces, drawn: [{ id: "b1", element: "e", shape: "box", label: "Later", group: "g1" }], links: [link("b1", "g1")] })), ["API", "Queue", "DB"]);
  // Another one, from outside, still counts for all of it.
  assert.deepEqual(looseIn(design({ groups, pieces: [...pieces, piece("p4", "Client")], links: [link("p1", "g1"), link("p4", "g1")] })), []);
});

test("notes and the other parts of a flowchart need no arrow", () => {
  const parts = ["Note", "Start or end", "Step", "Decision", "Input or output", "Document"];
  assert.deepEqual(looseIn(design({ pieces: [...parts.map((part, n) => piece(`p${n}`, `The ${part}`, { part })), piece("p9", "Cache", { part: "Cache" })] })), ["Cache"]);
});

test("an empty board, and one that is joined, have nothing to say", () => {
  assert.deepEqual(looseIn(design({})), []);
  assert.equal(looseWords([]), "");
});

test("the names stand on one line, the first four of them", () => {
  assert.equal(looseWords(["Cache"]), "1 piece has no connection yet: Cache.");
  assert.equal(looseWords(["Cache", "Change queue", "Metadata DB"]), "3 pieces have no connection yet: Cache, Change queue, Metadata DB.");
  assert.equal(looseWords(["A", "B", "C", "D"]), "4 pieces have no connection yet: A, B, C, D.");
  assert.equal(looseWords(["A", "B", "C", "D", "E", "F"]), "6 pieces have no connection yet: A, B, C, D and 2 more.");
  assert.deepEqual(looseIn(design({ pieces: [piece("p1", " Change\n queue ")] })), ["Change queue"]);
});

test("a question about very many pieces is not too long to be asked", () => {
  const many = Array.from({ length: 400 }, (_, n) => `${"A name of sixty letters ".repeat(2)}${n}`);
  const asks = joinWords(many);
  assert.ok(asks.length < 8_000, `${asks.length}`);
  assert.match(asks, /^Add the missing connections: .* and \d+ more$/);
});
