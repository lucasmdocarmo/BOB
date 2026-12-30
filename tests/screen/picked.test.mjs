// What is left of a proposal when the learner unticks some of its changes, and what the board makes of the rest.
import assert from "node:assert/strict";
import { test } from "node:test";
import { changesIn, numberOf } from "../../src/chat/changes.ts";
import { buttonOf, fitted, offered, picked } from "../../src/chat/picked.ts";
import { designOf } from "../../src/pieces/design.ts";
import { planned } from "../../src/pieces/propose.ts";
import { arrow, board, measured, piece } from "./help/elements.mjs";

const why = "Because.";
const add = (id, more = {}) => ({ do: "add", id, part: "Redis", kind: "cache", name: "", group: null, near: null, why, ...more });
const connect = (from, to, label = "", later = false) => ({ do: "connect", from, to, label, later, why });
const remove = (of) => ({ do: "remove", of, why });
const rename = (of, name) => ({ do: "rename", of, name, why });
const swap = (of, part) => ({ do: "swap", of, part, kind: "cache", why });
const write = (text) => ({ do: "write", text, why });
const off = (...places) => new Set(places);
/** The places of what is left, and what goes along with something else. */
const left = (edits, ...places) => {
  const found = picked(edits, off(...places));
  return [found.edits.map(({ at }) => at), [...found.needs]];
};

const SOLUTION = [
  add("n1", { near: "p1" }),
  connect("p1", "n1", "looks up"),
  add("n2", { near: "n1" }),
  connect("n1", "n2", "misses"),
  connect("p1", "n2"),
  rename("n1", "Hot links"),
  swap("n1", "Valkey"),
  rename("p1", "Links"),
  write("Reads: 12,000 a second."),
];

test("with none taken out all are there, in their order and with their places", () => {
  const { edits, needs } = picked(SOLUTION, off());
  assert.deepEqual(edits, SOLUTION.map((edit, at) => ({ ...edit, at })));
  assert.equal(needs.size, 0);
  assert.deepEqual(picked([], off()), { edits: [], needs: new Map() });
});

test("a new piece takes its connections along, and what is done to it, and each of them names it", () => {
  assert.deepEqual(left(SOLUTION, 0), [[2, 4, 7, 8], [[1, 0], [3, 0], [5, 0], [6, 0]]]);
  assert.deepEqual(left([...SOLUTION, remove("n1")], 0)[1].at(-1), [9, 0]);
  // A connection between two that are both out names one of them. One that is out by itself cannot come either, as long as its piece is out.
  assert.deepEqual(left(SOLUTION, 0, 2), [[7, 8], [[1, 0], [3, 0], [4, 2], [5, 0], [6, 0]]]);
  assert.deepEqual(left(SOLUTION, 0, 1), [[2, 4, 7, 8], [[1, 0], [3, 0], [5, 0], [6, 0]]]);
});

test("a connection takes nothing along, and nor does a line or a change of what is there", () => {
  assert.deepEqual(left(SOLUTION, 1), [[0, 2, 3, 4, 5, 6, 7, 8], []]);
  assert.deepEqual(left(SOLUTION, 7, 8), [[0, 1, 2, 3, 4, 5, 6], []]);
});

test("a piece whose neighbour is out has none, and stays", () => {
  const near = (...places) => picked(SOLUTION, off(...places)).edits.find(({ id }) => id === "n2").near;
  assert.deepEqual([near(), near(0), near(1)], ["n1", null, "n1"]);
  // One that stands beside something on the board keeps it. And the proposal itself is as it was.
  assert.equal(picked(SOLUTION, off(2)).edits[0].near, "p1");
  assert.equal(SOLUTION[2].near, "n1");
});

test("with all of them out there are none", () => {
  assert.deepEqual(left(SOLUTION, ...SOLUTION.keys())[0], []);
});

/** p and q with an arrow between them, and the plan that the board makes. */
const row = () => board(piece("p", 0, 0), piece("q", 400, 0), arrow("pq", "p-body", "q-body"));
const planOn = (all) => {
  const { pieces, links } = designOf(all, new Set());
  const parts = Object.fromEntries([...pieces, ...links].map(({ id, element }) => [id, element]));
  return (edits) => planned({ edits, dropped: 0 }, parts, all, measured);
};
/** What the board does of these changes with some taken out: each step by the change that it is for. And how many it has no place for. */
const done = (edits, ...places) => {
  const plan = planOn(row());
  const { edits: kept, gone } = fitted(edits, off(...places), plan);
  return [plan(kept).steps.map((step) => `${step.do} ${step.by}`), gone];
};

test("the board does what is left, and nothing that hangs on something else", () => {
  assert.deepEqual(done(SOLUTION), [["add 0", "connect 1", "add 2", "connect 3", "connect 4", "change 7"], 0]);
  assert.deepEqual(done(SOLUTION, 0), [["add 2", "connect 4", "change 7"], 0]);
  assert.deepEqual(done(SOLUTION, 0, 2), [["change 7"], 0]);
});

test("nothing comes in that the learner has not seen: a change that had no place gets none by what is taken out", () => {
  // The name has no line, for the piece goes. Without its going there would be room for it.
  const edits = [rename("p1", "Links"), remove("p1"), add("n1")];
  assert.deepEqual(done(edits), [["remove 1", "remove 1", "add 2"], 1]);
  assert.deepEqual(done(edits, 1), [["add 2"], 1]);
  // Nor one that waits for such a one.
  const chain = [rename("p1", "Links"), rename("p1", "Link store"), remove("p1")];
  assert.deepEqual(done(chain, 2), [[], 2]);
});

test("a change that finds something else there does what it can, and counts when that is nothing", () => {
  // Claude takes the arrow away and draws another one. With the old one kept, that gets the words.
  const plan = (...places) => done([remove("c1"), connect("p1", "p2", "reads")], ...places);
  assert.deepEqual(plan(), [["remove 0", "connect 1"], 0]);
  assert.deepEqual(plan(0), [["change 1"], 0]);
  assert.deepEqual(done([remove("c1"), connect("p1", "p2")], 0), [[], 1]);
});

/** What the card says of these changes on that board, with some not ticked, for a message about a stage. */
function card(edits, { stage = 4, dropped = 0, all = row() } = {}, ...places) {
  const tell = ({ steps }) => changesIn(steps, designOf(all, new Set()), new Set(["pq"]));
  return offered({ edits, dropped }, stage, off(...places), (some) => planOn(all)(some.edits), tell);
}
const says = ({ rows }) => rows.map(({ words, isTicked, needs }) => `${isTicked ? "x" : "-"} ${words.join(" / ")}${needs && ` (${needs})`}`);

test("the card has a line for each change, those for the document among them, and each has its reasons", () => {
  const edits = [write("- Reads: 12,000 a second."), { ...add("n1", { name: "Hot links" }), why: "Most ask for the same few." }, connect("p1", "n1", "get", true), { ...rename("n1", "Hot  links"), why: "It holds no others." }, { ...connect("p1", "n1", "set"), later: true, why: "" }];
  const found = card(edits);
  assert.deepEqual(says(found), ["x Write: Reads: 12,000 a second.", "x Add Hot links (Redis)", "x Connect Service to Hot links: get, set"].map((words) => words.replace("Service", "Cache")));
  assert.deepEqual(found.rows.map(({ places, notes, why: reasons }) => [places, notes, reasons]), [
    [[0], [], [why]],
    [[1, 3], [], ["Most ask for the same few.", "It holds no others."]],
    [[2, 4], ["Later: nobody waits for the answer."], [why]],
  ]);
  assert.deepEqual([found.steps, found.lines, found.all, found.gone], [2, ["Reads: 12,000 a second."], 3, 0]);
});

test("the lines stay where they are when one is not ticked, and only what is ticked is done", () => {
  const edits = [add("n1", { name: "Hot\nlinks" }), write("One."), connect("p1", "n1"), rename("p1", "Links"), write("Two.")];
  const found = card(edits, {}, 0, 1);
  assert.deepEqual(says(found), ["- Add Hot links (Redis)", "- Write: One.", "- Connect Cache to Hot links (Needs Hot links.)", "x Rename Cache to Links", "x Write: Two."]);
  assert.deepEqual([found.left.map(({ at }) => at), found.steps, found.lines, found.all], [[3, 4], 1, ["Two."], 5]);
  const none = card(edits, {}, 0, 1, 2, 3, 4);
  assert.deepEqual([says(none).filter((line) => line.startsWith("x")), none.steps, none.lines, none.all], [[], 0, [], 5]);
});

test("a line says what will be done, also when that is something else by what is not ticked", () => {
  const edits = [remove("c1"), connect("p1", "p2", "reads"), connect("p1", "p2", "writes")];
  assert.deepEqual(says(card(edits)), ["x Remove the connection from Cache to Cache", "x Connect Cache to Cache: reads, writes"]);
  // The old arrow stays, and gets the words of both.
  assert.deepEqual(says(card(edits, {}, 0)), ["- Remove the connection from Cache to Cache", "x On the connection from Cache to Cache: reads / On the connection from Cache to Cache: reads -> reads, writes"]);
  // Nothing is to be done for one that is there, and it is counted as such.
  const bare = card([remove("c1"), connect("p1", "p2")], {}, 0);
  assert.deepEqual([says(bare)[1], bare.steps, bare.gone], ["x Connect Cache to Cache", 0, 1]);
});

test("without a stage there is no document, and a line for it is one that BOB cannot use", () => {
  const found = card([write("One."), rename("p1", "Links")], { stage: null });
  assert.deepEqual([says(found), found.lines, found.all, found.dropped], [["x Rename Cache to Links"], [], 1, 1]);
  assert.equal(card([write("One."), rename("p1", "Links")], { dropped: 2 }).dropped, 2);
});

test("a line that is not ticked is out with all that it tells, also when the drawing has put two changes into one since", () => {
  // Without the arrow only the piece had a line, and that was unticked. Then the arrow came back, and the line tells both.
  const edits = [remove("c1"), remove("p2")];
  const parted = card(edits, { all: row().filter(({ id }) => id !== "pq") }, 1);
  assert.deepEqual([says(parted), parted.rows[0].places], [["- Remove Cache"], [1]]);
  for (const places of [[1], [0]]) {
    const found = card(edits, {}, ...places);
    assert.deepEqual([says(found), found.rows[0].places], [["- Remove Cache and its connection"], [1, 0]]);
    assert.deepEqual([found.left, found.steps, found.lines, found.gone], [[], 0, [], 0], `${places} is off`);
  }
});

test("whatever is unticked, and however the drawing changes then, nothing of an unticked line is done", () => {
  const edits = [remove("c1"), add("n1"), connect("p1", "n1", "get"), connect("p1", "n1", "set"), rename("n1", "Hot links"), remove("p2"), rename("p1", "Links"), write("One.")];
  const boards = { whole: row(), "without the arrow": row().filter(({ id }) => id !== "pq"), "without q": row().filter(({ id }) => !id.startsWith("q")).map((each) => (each.id === "pq" ? { ...each, endBinding: null } : each)) };
  for (const [name, all] of Object.entries(boards)) {
    for (let set = 0; set < 2 ** edits.length; set++) {
      const places = edits.flatMap((_, at) => (set & (2 ** at) ? [at] : []));
      const { left: some, rows, steps, lines } = card(edits, { all }, ...places);
      const kept = new Set(some.map(({ at }) => at));
      const wrong = rows.filter((one) => (one.isTicked ? one.places.some((at) => places.includes(at)) : one.places.some((at) => kept.has(at))));
      assert.deepEqual(wrong, [], `${name}, off: ${places}`);
      if (rows.every(({ isTicked }) => !isTicked)) assert.deepEqual([steps, lines], [0, []], `${name}, off: ${places}`);
    }
  }
});

test("a comment has no line in the card and counts for nothing, and goes with its piece", () => {
  const say = (of) => ({ do: "comment", of, text: "keeps no data itself", why: "" });
  const edits = [add("n1", { near: "p1" }), connect("p1", "n1"), say("n1"), say("p1")];
  const { left: marked, ...told } = card(edits);
  const { left: bare, ...plain } = card(edits.slice(0, 2));
  assert.deepEqual(told, plain);
  assert.deepEqual([marked.length, bare.length], [4, 2]);
  assert.deepEqual(card(edits, {}, 0).left.map(({ do: form, of }) => `${form} ${of}`), ["comment p1"]);
  assert.equal(numberOf({ edits, dropped: 1 }), 3);
});

test("a comment on what a piece is swapped to goes when that swap is not ticked", () => {
  const say = (of) => ({ do: "comment", of, text: "keeps the order", why: "" });
  const edits = [swap("p1", "Apache Kafka"), say("p1"), say("p2")];
  assert.deepEqual(left(edits), [[0, 1, 2], []]);
  assert.deepEqual(left(edits, 0), [[2], []]);
});

test("the button of an open card: its marks have to be seen first, and what fits nowhere can only be discarded", () => {
  const of = (edits, more = {}) => ({ id: "m1", stage: 6, proposal: { edits, dropped: 0 }, ...more });
  const steps = (count) => () => ({ steps: Array.from({ length: count }, (_, by) => ({ do: "remove", by })), gone: 0 });
  const board = of([remove("p1")]);
  assert.equal(buttonOf(board, "m1", steps(1)), "Apply");
  assert.equal(buttonOf(board, "m2", steps(1)), "Show these changes", "something newer is marked");
  assert.equal(buttonOf(board, "m1", steps(0)), "Discard");
  assert.equal(buttonOf(board, "m1", null), "Apply", "without a canvas nobody knows");
  // Lines for the document have no marks, and always fit.
  assert.equal(buttonOf(of([write("A cache.")]), "m2", steps(0)), "Apply");
  assert.equal(buttonOf(of([remove("p1"), write("A cache.")]), "m1", steps(0)), "Apply");
});
