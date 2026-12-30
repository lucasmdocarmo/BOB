import { test } from "node:test";
import assert from "node:assert/strict";
import { isBare, markOf, pressesOf, printOf, printOfAll, stateOf, wayOf } from "../../src/challenge/state.ts";
import { createStates } from "../../src/challenge/states.ts";

const NONE = { pieces: [], groups: [], drawn: [], links: [], selected: [] };
const piece = (id, label, more = {}) => ({ id, element: `e-${id}`, label, technology: null, part: "Service", note: "", details: [], group: null, ...more });
const link = (id, from, to, more = {}) => ({ id, element: `e-${id}`, from, to, label: "", heads: "end", later: false, ...more });
const DRAWN = {
  pieces: [piece("p1", "Client", { part: "Client" }), piece("p2", "Feed"), piece("p3", "Posts", { technology: "Redis", details: ["id", "text"], group: "g1" })],
  groups: [{ id: "g1", element: "e-g1", label: "Inside", kind: "Region", note: "", group: null }],
  drawn: [{ id: "b1", element: "e-b1", shape: "box", label: "Later", group: null }],
  links: [link("c1", "p1", "p2", { label: "read" }), link("c2", "p2", "p3")],
  selected: [],
};
const answer = (more = {}) => ({ text: "", ready: null, solved: false, judged: null, ...more });

test("a stage is always in one state, by what was judged, written, drawn and solved", () => {
  const of = (more, { isBare = false, stage = 6, print = "now" } = {}) => stateOf(answer(more), isBare, print, stage).name;
  const rows = [
    ["empty", {}, { isBare: true }],
    ["empty", { text: " \n " }, { isBare: true }],
    // A drawing is no answer to a stage that is written.
    ["empty", {}, { stage: 1 }],
    ["own", {}, {}],
    ["own", { text: "A cache" }, { isBare: true }],
    ["own", { text: "Reads" }, { stage: 1 }],
    ["solved", { solved: true }, {}],
    ["solved", { solved: true, text: "Reads" }, { stage: 1 }],
    // All of it was taken away again.
    ["empty", { solved: true }, { isBare: true }],
    ["submitted", { ready: false, judged: "now" }, {}],
    ["submitted", { ready: true, judged: "now", solved: true }, {}],
    ["changed", { ready: true, judged: "before" }, {}],
    ["changed", { ready: true, judged: "before", solved: true }, {}],
    ["empty", { ready: true, judged: "before" }, { isBare: true }],
    // Claude forgot the verdict: the review is there all the same.
    ["submitted", { judged: "now" }, {}],
    ["changed", { judged: "before" }, {}],
    ["empty", { judged: "before" }, { isBare: true }],
    // From before BOB kept what was judged.
    ["changed", { ready: true }, {}],
  ];
  for (const [name, more, on] of rows) assert.equal(of(more, on), name, JSON.stringify([more, on]));
  assert.equal(stateOf(answer({ ready: false, judged: "now" }), false, "now", 6).ready, false);
  assert.equal(stateOf(answer(), false, "now", 6).ready, null);
});

test("the mark of a stage, in words", () => {
  const of = (more, isBare = false) => markOf(stateOf(answer(more), isBare, "now", 6), more.judged ?? null, true);
  assert.equal(of({}), "");
  assert.equal(of({}, true), "");
  assert.equal(of({ solved: true }), "Solved");
  assert.equal(of({ ready: false, judged: "now" }), "Submitted");
  assert.equal(of({ judged: "now" }), "Submitted");
  assert.equal(of({ ready: true, judged: "before" }), "Submitted, changed since");
  assert.equal(of({ ready: true }), "", "an old attempt shows its verdict only: BOB does not know what was judged");
});

test("the buttons follow the state, and none offers again what was just done", () => {
  const of = (name, stage = 6, isFinished = false) => pressesOf({ name, ready: null }, stage, isFinished).join();
  assert.equal(of("empty"), "solve,submit");
  assert.equal(of("own"), "solve,submit");
  assert.equal(of("solved"), "teach,submit");
  assert.equal(of("changed"), "teach,submit");
  assert.equal(of("submitted"), "teach,next");
  for (const name of ["empty", "own"]) assert.equal(of(name, 9), "solve,submit,finish");
  for (const name of ["solved", "changed"]) assert.equal(of(name, 9), "teach,submit,finish");
  assert.equal(of("submitted", 9), "teach,finish", "after the last stage there is no next one");
  assert.equal(of("submitted", 9, true), "teach,result");
  assert.equal(of("own", 9, true), "solve,submit,result");
  assert.equal(of("submitted", 6, true), "teach,next", "a finished question can be changed as any other");
});

test("the print is of the words, and in a drawn stage of the drawing too", () => {
  const print = printOf(6, "A cache", DRAWN);
  assert.ok(print.length > 0 && print.length <= 64, print);
  assert.ok(printOf(6, "x".repeat(10_000), DRAWN).length <= 64);
  assert.equal(printOf(6, "A cache", structuredClone(DRAWN)), print);
  assert.notEqual(printOf(6, "A cache!", DRAWN), print);
  assert.notEqual(printOf(6, "A cache", NONE), print);
  assert.equal(printOf(6, " A cache\n", DRAWN), print, "blanks around it say nothing");
  assert.equal(printOf(1, "Reads", DRAWN), printOf(1, "Reads", NONE), "of a written stage a review sees no drawing");
  assert.notEqual(printOf(1, "Reads", NONE), printOf(1, "Read", NONE));
});

test("another place in the list, other ids, elements and a selection are no change of the answer", () => {
  const print = printOf(6, "", DRAWN);
  // As the design names them when the elements lie in another order on the board.
  const ids = { p1: "p3", p2: "p1", p3: "p2", g1: "g1", b1: "b1" };
  const other = {
    pieces: [DRAWN.pieces[1], DRAWN.pieces[2], DRAWN.pieces[0]].map((each) => ({ ...each, id: ids[each.id], element: `new-${each.id}` })),
    groups: DRAWN.groups.map((each) => ({ ...each, element: "new-g1" })),
    drawn: DRAWN.drawn,
    links: [DRAWN.links[1], DRAWN.links[0]].map((each, at) => ({ ...each, id: `c${at + 1}`, from: ids[each.from], to: ids[each.to] })),
    selected: ["p1"],
  };
  assert.equal(printOf(6, "", other), print);
});

test("a new name, arrow, piece or detail is a change", () => {
  const print = printOf(6, "", DRAWN);
  const [client, feed, posts] = DRAWN.pieces;
  const [read, store] = DRAWN.links;
  const changes = {
    "a name": { pieces: [client, { ...feed, label: "Feeds" }, posts] },
    "a technology": { pieces: [client, { ...feed, technology: "Go" }, posts] },
    "a kind": { pieces: [client, { ...feed, part: "Worker" }, posts] },
    "a detail": { pieces: [client, feed, { ...posts, details: ["id", "text", "time"] }] },
    "a note": { pieces: [client, { ...feed, note: "Newest first" }, posts] },
    "another piece": { pieces: [...DRAWN.pieces, piece("p4", "Cache")] },
    "the same piece once more": { pieces: [...DRAWN.pieces, { ...feed, id: "p4" }] },
    "a piece less": { pieces: [client, feed, posts], drawn: [] },
    "a piece out of its group": { pieces: [client, feed, { ...posts, group: null }] },
    "the name of a group": { groups: [{ ...DRAWN.groups[0], label: "Outside" }] },
    "an arrow": { links: [read, store, link("c3", "p3", "p1")] },
    "an arrow less": { links: [read] },
    "an arrow to another piece": { links: [read, { ...store, to: "p1" }] },
    "an arrow the other way": { links: [read, { ...store, from: "p3", to: "p2" }] },
    "the words on an arrow": { links: [{ ...read, label: "write" }, store] },
    "a dashed arrow": { links: [read, { ...store, later: true }] },
    "the heads of an arrow": { links: [read, { ...store, heads: "both" }] },
  };
  const prints = Object.entries(changes).map(([what, change]) => [what, printOf(6, "", { ...DRAWN, ...change })]);
  for (const [what, changed] of prints) assert.notEqual(changed, print, what);
  assert.equal(new Set(prints.map(([, each]) => each)).size, prints.length, "and each of them another one");
});

test("pieces with one name are told apart by their arrows", () => {
  const pieces = [piece("p1", "A"), piece("p2", "B"), piece("p3", "Store"), piece("p4", "Store")];
  const both = printOf(6, "", { ...NONE, pieces, links: [link("c1", "p1", "p3"), link("c2", "p2", "p3")] });
  const each = printOf(6, "", { ...NONE, pieces, links: [link("c1", "p1", "p3"), link("c2", "p2", "p4")] });
  assert.notEqual(both, each);
  assert.equal(printOf(6, "", { ...NONE, pieces, links: [link("c1", "p1", "p4"), link("c2", "p2", "p4")] }), both, "whichever of the two it is");
});

test("a comparison is about the words of all stages and the drawing", () => {
  const texts = ["Reads", "", "", "", "", "A cache", "", "", ""];
  const print = printOfAll(texts, DRAWN);
  assert.ok(print.length > 0 && print.length <= 64);
  assert.equal(printOfAll([...texts], structuredClone(DRAWN)), print);
  assert.notEqual(printOfAll(texts, NONE), print);
  assert.notEqual(printOfAll(["Reads", "A cache", "", "", "", "", "", "", ""], DRAWN), print, "in another stage they say something else");
});

test("a drawing of which Claude would be told nothing is bare", () => {
  assert.equal(isBare(NONE), true);
  assert.equal(isBare({ ...NONE, selected: ["p1"] }), true);
  assert.equal(isBare(DRAWN), false);
});

/** An attempt, a drawing and a clock, and the states that follow them. */
function followed(answers, stage = 6) {
  const b = { now: 0, timers: [], designs: 0, told: 0, version: 1, design: DRAWN, seen: new Set(), heard: new Set() };
  b.attempt = { stage, answers: Array.from({ length: 9 }, (_, n) => answer(answers[n + 1])) };
  const watch = (set) => (then) => (set.add(then), () => void set.delete(then));
  b.states = createStates(
    { get: () => ({ attempt: b.attempt }), watch: watch(b.heard) },
    { design: () => (b.designs++, structuredClone(b.design)), version: () => b.version, watchDrawing: watch(b.seen) },
    (ms, then) => { const timer = { at: b.now + ms, then }; b.timers.push(timer); return () => void (b.timers = b.timers.filter((each) => each !== timer)); },
  );
  b.stop = b.states.watch(() => b.told++);
  b.pass = (ms) => {
    b.now += ms;
    const due = b.timers.filter(({ at }) => at <= b.now);
    b.timers = b.timers.filter(({ at }) => at > b.now);
    for (const { then } of due) then();
  };
  b.draw = (design) => { b.design = design; b.version++; for (const then of [...b.seen]) then(); };
  b.change = (stage, more) => { b.attempt = { ...b.attempt, answers: b.attempt.answers.map((each, n) => (n === stage - 1 ? { ...each, ...more } : each)) }; for (const then of [...b.heard]) then(); };
  b.open = (stage) => { b.attempt = { ...b.attempt, stage }; for (const then of [...b.heard]) then(); };
  b.of = (stage) => b.states.get()[stage - 1].name;
  return b;
}

test("the states follow the words at once, and the drawing at most each 300 ms", () => {
  const b = followed({ 6: { ready: true, judged: printOf(6, "", DRAWN) } });
  assert.equal(b.of(6), "submitted");
  assert.equal(b.designs, 1);
  b.change(6, { text: "More" });
  assert.equal(b.of(6), "changed");
  b.change(6, { text: "" });
  assert.equal(b.of(6), "submitted", "what is as it was judged is submitted again");
  assert.equal(b.designs, 1, "no letter has the drawing worked out");
  const told = b.told;
  for (let n = 0; n < 20; n++) { b.draw({ ...DRAWN, links: [] }); b.pass(10); }
  assert.deepEqual([b.of(6), b.designs], ["submitted", 1]);
  b.pass(100);
  assert.deepEqual([b.of(6), b.designs, b.told], ["changed", 2, told + 1]);
  b.pass(1000);
  assert.equal(b.designs, 2, "and never without a change");
  b.draw(DRAWN);
  b.stop();
  assert.equal(b.timers.length, 0, "nothing goes on after its end");
});

test("nobody hears of a change that changes no state", () => {
  const b = followed({});
  b.change(6, { text: "A" });
  b.change(6, { text: "A cache" });
  b.draw({ ...DRAWN, links: [] });
  b.pass(300);
  assert.equal(b.told, 0);
  const before = b.states.get();
  b.change(6, { solved: true });
  assert.deepEqual([b.told, b.of(6), before === b.states.get()], [1, "solved", false]);
});

test("the drawing is worked out only for a stage that needs it", () => {
  const b = followed({ 1: { ready: true, judged: printOf(1, "", NONE) } }, 1);
  b.draw({ ...DRAWN, links: [] });
  b.pass(1000);
  assert.deepEqual([b.designs, b.of(1)], [0, "submitted"]);
  b.open(6);
  assert.deepEqual([b.designs, b.of(6)], [1, "own"], "at once when such a stage opens");
  b.open(1);
  b.draw(NONE);
  b.pass(1000);
  assert.equal(b.designs, 1);
  // Its mark shows in the document while another stage is open.
  b.change(6, { ready: false, judged: printOf(6, "", NONE) });
  assert.deepEqual([b.designs, b.of(6)], [2, "submitted"]);
  // Also one that has no verdict.
  b.change(6, { ready: null });
  b.draw(DRAWN);
  b.pass(1000);
  assert.deepEqual([b.designs, b.of(6)], [3, "changed"]);
});

test("without a canvas the library's word stands", () => {
  const attempt = { stage: 6, answers: Array.from({ length: 9 }, () => answer({ text: "Reads", ready: true, judged: "p" })) };
  const states = createStates({ get: () => ({ attempt }), watch: () => () => {} }, null);
  assert.deepEqual([states.get()[5].name, states.get()[0].name], ["submitted", "changed"]);
  assert.deepEqual(createStates({ get: () => ({ attempt: null }), watch: () => () => {} }, null).get(), []);
});

test("a stage that is empty again has no mark, whatever was judged", () => {
  assert.deepEqual(stateOf(answer({ ready: true, judged: "before" }), true, "now", 6), { name: "empty", ready: null });
});

test("an attempt that is read before anybody watches has its states at the first look", () => {
  let attempt = null;
  const states = createStates({ get: () => ({ attempt }), watch: () => () => {} }, { design: () => structuredClone(DRAWN), version: () => 1, watchDrawing: () => () => {} });
  assert.deepEqual(states.get(), []);
  attempt = { stage: 6, answers: Array.from({ length: 9 }, () => answer()) };
  assert.equal(states.get()[5]?.name, "own");
  assert.equal(states.get(), states.get());
});

test("one of several who watch can go, and the others still hear of the drawing", () => {
  const b = followed({ 6: { ready: true, judged: printOf(6, "", DRAWN) } });
  const leave = b.states.watch(() => {});
  b.draw({ ...DRAWN, pieces: [] });
  leave();
  b.pass(300);
  assert.notEqual(b.of(6), "submitted");
  assert.equal(b.told, 1);
});

test("only the open stage says that it has changed since: stages 5 to 8 share one drawing", () => {
  const changed = { name: "changed", ready: true };
  assert.deepEqual([markOf(changed, "p", true), markOf(changed, "p", false)], ["Submitted, changed since", "Submitted"]);
  // Of one from before BOB kept prints nobody knows.
  assert.equal(markOf(changed, null, false), "");
  assert.equal(markOf({ name: "solved", ready: null }, null, false), "Solved");
});

test("the small way to a solution goes by the state of the stage, and not by what stands in the chat", () => {
  const of = (more, isBare = false) => wayOf(stateOf(answer(more), isBare, "now", 6), more.solved === true);
  assert.equal(of({}), null, "the button leads there");
  assert.equal(of({ ready: false, judged: "now" }), "answer");
  assert.equal(of({ ready: true, judged: "before" }), "answer");
  assert.equal(of({ ready: false }), "answer", "an attempt from before");
  assert.equal(of({ solved: true }), "another");
  assert.equal(of({ solved: true, ready: true, judged: "now" }), "another");
  assert.equal(of({ solved: true, ready: true, judged: "before" }, true), null, "all of it was taken away, and the button is back");
});

test("a drawing that cannot be put into words leaves the last one, or the library's word", () => {
  let fails = true;
  let version = 1;
  const attempt = { stage: 6, answers: Array.from({ length: 9 }, () => answer({ ready: true, judged: printOf(6, "", DRAWN) })) };
  const design = () => {
    if (fails) throw new Error("No words for it.");
    return structuredClone(DRAWN);
  };
  const warn = console.warn;
  console.warn = () => {};
  try {
    const states = createStates({ get: () => ({ attempt }), watch: () => () => {} }, { design, version: () => version, watchDrawing: () => () => {} });
    assert.equal(states.get()[5].name, "submitted");
    [fails, version] = [false, 2];
    assert.equal(states.get()[5].name, "submitted");
    [fails, version] = [true, 3];
    assert.equal(states.get()[5].name, "submitted");
  } finally {
    console.warn = warn;
  }
});

test("at the end of a question the drawing counts for the stages it is for", () => {
  // Nothing is drawn, no stage has a mark, and the last one is open: only its end needs to know that.
  let attempt = { stage: 9, finished_at: null, answers: Array.from({ length: 9 }, () => answer()) };
  let hear = () => {};
  const states = createStates({ get: () => ({ attempt }), watch: (on) => ((hear = on), () => {}) }, { design: () => structuredClone(NONE), version: () => 1, watchDrawing: () => () => {} });
  states.watch(() => {});
  attempt = { ...attempt, finished_at: "2026-12-29T10:00:00Z" };
  hear();
  assert.deepEqual(states.get().map(({ name }) => name), Array.from({ length: 9 }, () => "empty"));
});

test("a comment that BOB wrote beside a piece is no change of the answer", () => {
  const beside = { ...DRAWN, pieces: DRAWN.pieces.map((each, n) => (n === 0 ? { ...each, comment: "keeps no data itself" } : each)) };
  assert.equal(printOf(6, "", beside), printOf(6, "", DRAWN));
  assert.equal(printOfAll(["", ""], beside), printOfAll(["", ""], DRAWN));
});
