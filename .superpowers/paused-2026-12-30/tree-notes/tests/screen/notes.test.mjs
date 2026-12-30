// The notes of the written stages on the canvas: their words, their places, and which results want one.
import assert from "node:assert/strict";
import { test } from "node:test";
import { MORE, NOTE, lastNoted, madeRoom, newest, noteText, placeOf, unnoted } from "../../src/challenge/notes.ts";
import { STAGES } from "../../src/challenge/stages.ts";
import { isNewer, noteOf, roleOf, withoutNotes } from "../../src/pieces/bob.ts";
import { designOf } from "../../src/pieces/design.ts";
import { tidy } from "../../src/pieces/tidy.ts";
import { AROUND, arrow, board, piece, shape } from "./help/elements.mjs";

const WRITTEN = [1, 2, 3, 4, 9];
const body = (text) => text.split("\n").slice(1).join("\n");
const letters = (text) => [...text].length;

test("a note has the number and the name of its stage, and below them the answer", () => {
  for (const stage of WRITTEN) assert.equal(noteText(stage, "One\nTwo"), `Stage ${stage}: ${STAGES[stage - 1]}\nOne\nTwo`);
});

test("an empty answer makes no note", () => {
  for (const nothing of ["", "  ", "\n\n", " \t\r\n "]) assert.equal(noteText(1, nothing), "");
});

test("a note has at most eight lines and 400 characters, and an answer that is longer ends at a whole point, with a way to the rest", () => {
  const eight = Array.from({ length: 8 }, (_, n) => `- line ${n + 1}`).join("\n");
  assert.equal(body(noteText(1, eight)), eight);
  const seven = eight.split("\n").slice(0, 7).join("\n");
  assert.equal(body(noteText(1, `${eight}\n- line 9`)), `${seven}\n${MORE}`);
  assert.equal(body(noteText(1, "a".repeat(400))), "a".repeat(400));
  const [first, second] = [`- ${"a".repeat(250)}`, `- ${"b".repeat(200)}`];
  assert.equal(body(noteText(1, `${first}\n${second}`)), `${first}\n${MORE}`);
  // A title of points that are not there says nothing.
  assert.equal(body(noteText(1, `${first}\nNot now:\n${second}`)), `${first}\n${MORE}`);
});

test("a long point ends at a whole sentence", () => {
  const [one, two] = ["About 1.5 million people write, e.g. from a phone.", "Each of them reads far more than that!"];
  const long = `${one} ${two} ${"and so on ".repeat(40)}`;
  assert.equal(body(noteText(1, long)), `${one} ${two}\n${MORE}`);
  assert.equal(body(noteText(1, `- Short\n${long}`)), `- Short\n${one} ${two}\n${MORE}`);
  // The number of a point is no sentence.
  assert.equal(body(noteText(1, `- Short\n1. ${"and so on ".repeat(60)}`)), `- Short\n${MORE}`);
});

test("one sentence that is too long ends at a whole word, and says that it goes on", () => {
  const said = body(noteText(1, "word ".repeat(100)));
  assert.match(said, /^(word )+word\.\.\.\nmore$/);
  assert.ok(letters(said) <= 400 + 5, said);
  const smile = "\u{1F600}";
  assert.equal(body(noteText(1, smile.repeat(500))), `${smile.repeat(397)}...\n${MORE}`);
});

test("no note is longer than its limits, and what it leaves out it says", () => {
  const words = ["Reads:", "12,000 a second.", "- a point", "and", "Why? Because.", "\n", "1.5", "x".repeat(90), "\n- "];
  let at = 5;
  for (let n = 0; n < 300; n += 1) {
    const answer = Array.from({ length: 1 + (n % 60) }, () => words[(at = (at * 1103515245 + 12345) % 2147483648) % words.length]).join(" ");
    const said = body(noteText(2, answer));
    const kept = said.endsWith(`\n${MORE}`) ? said.slice(0, -MORE.length - 1) : said;
    assert.ok(said.split("\n").length <= 8 && letters(kept) <= 400, said);
    const whole = body(noteText(2, answer)) === kept;
    if (whole) assert.equal(kept, answer.split("\n").map((line) => line.trimEnd()).filter(Boolean).join("\n"));
  }
});

test("blank lines do not count, and Excalidraw finds nothing to rewrite", () => {
  assert.equal(body(noteText(1, "\n\nOne  \r\n\r\n\n  - Two\tthree\n\n")), "One\n  - Two three");
  assert.equal(body(noteText(1, "One\rTwo")), "One\nTwo");
  assert.equal(body(noteText(1, `${"a".repeat(396)} ${"b".repeat(50)}`)), `${"a".repeat(396)}...\n${MORE}`);
  assert.equal(body(noteText(1, "cafe\u0301")), "caf\u00e9");
});

const touches = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const orders = (all) => (all.length ? all.flatMap((one) => orders(all.filter((each) => each !== one)).map((rest) => [one, ...rest])) : [[]]);
const DRAWING = [{ id: "a", x: 100, y: 40, width: 88, height: 70 }, { id: "b", x: 400, y: -60, width: 120, height: 900 }];
const HEIGHTS = { 1: 90, 2: 350, 3: 150, 4: 230, 9: 70 };
/** Puts a note on, as the canvas does. */
const put = (stage, others, notes, height = HEIGHTS[stage]) => {
  const [x, y] = placeOf(stage, others, notes, height);
  const note = { id: `n${stage}`, stage, x, y, width: NOTE.width, height };
  const down = madeRoom(note, null, others, notes);
  return [...notes.map((each) => ({ ...each, y: each.y + (down.get(each.id) ?? 0) })), note];
};

for (const [what, others] of [["left of a drawing", DRAWING], ["on an empty board", []]]) {
  test(`the notes stand in one column ${what}, by number, and touch nothing, in whatever order they come`, () => {
    for (const order of orders(WRITTEN)) {
      const notes = order.reduce((all, stage) => put(stage, others, all), []).sort((a, b) => a.y - b.y);
      assert.deepEqual(notes.map(({ stage }) => stage), WRITTEN, order.join());
      assert.equal(new Set(notes.map(({ x }) => x)).size, 1, order.join());
      for (const [n, note] of notes.entries()) {
        if (n) assert.equal(note.y - notes[n - 1].y - notes[n - 1].height >= NOTE.gap, true, order.join());
        for (const other of others) assert.equal(note.x + note.width + NOTE.gap <= other.x || !touches(note, other), true);
      }
      if (others.length) assert.equal(notes[0].x + NOTE.width, 100 - NOTE.gap);
    }
  });
}

test("a first note begins as high as the drawing, and on an empty board where it is told to", () => {
  assert.deepEqual(placeOf(3, DRAWING, [], 100), [100 - NOTE.gap - NOTE.width, -60]);
  assert.deepEqual(placeOf(3, [], [], 100, [12, 34]), [12, 34]);
});

test("a note that the learner moved into the drawing is no column, and nothing is put on it", () => {
  const moved = { id: "n1", stage: 1, x: 200, y: 200, width: NOTE.width, height: 100 };
  assert.deepEqual(placeOf(2, DRAWING, [moved], 100), [100 - NOTE.gap - NOTE.width, -60]);
  // One that stands half in the column.
  const half = { ...moved, x: -100, y: -80 };
  const [, y] = placeOf(2, DRAWING, [half], 100);
  assert.equal(y, 20 + NOTE.gap);
});

const at = (stage, y, height, x = 0) => ({ id: `n${stage}`, stage, x, y, width: NOTE.width, height });

test("a note goes above the nearest one with a higher number, and further up past what stands there", () => {
  const nine = at(9, 0, 100, 100 - NOTE.gap - NOTE.width);
  assert.deepEqual(placeOf(2, DRAWING, [nine], 100), [nine.x, -124]);
  // One that the learner has moved half into the column.
  assert.deepEqual(placeOf(2, DRAWING, [nine, at(4, -150, 100, -100)], 100), [nine.x, -274]);
});

test("beside a note that touches the drawing the next one keeps its distance all the same", () => {
  assert.equal(placeOf(2, DRAWING, [at(1, 0, 100, 100 - NOTE.width)], 100)[0], 100 - NOTE.gap - NOTE.width);
});

test("a stage's own note is not in the way of its place", () => {
  assert.deepEqual(placeOf(1, DRAWING, [at(1, -60, 100, 100 - NOTE.gap - NOTE.width)], 100), [100 - NOTE.gap - NOTE.width, -60]);
});

test("a note that comes too near without touching pushes too, and what the learner put close stays until it is touched", () => {
  const [one, far, close] = [at(1, 0, 100), at(2, 124, 100), at(2, 110, 100)];
  assert.deepEqual([...madeRoom({ ...one, height: 110 }, one, [], [one, far])], [["n2", 10]]);
  assert.equal(madeRoom({ ...one, height: 105 }, one, [], [one, close]).size, 0);
  assert.deepEqual([...madeRoom({ ...one, height: 150 }, one, [], [one, close])], [["n2", 64]]);
});

test("a note that is pushed goes past what is drawn, and one that nobody pushes stays on it", () => {
  const [one, two] = [at(1, 0, 100), at(2, 124, 100)];
  const drawn = { id: "d", x: 50, y: 250, width: 100, height: 100 };
  assert.deepEqual([...madeRoom({ ...one, height: 200 }, one, [drawn], [one, two])], [["n2", 250]]);
  assert.equal(madeRoom({ ...one, height: 105 }, one, [drawn], [one, at(2, 300, 100)]).size, 0);
});

test("a note that gets higher pushes down only what it would come upon", () => {
  const [one, two, three] = [at(1, 0, 100), at(2, 124, 100), at(3, 600, 100)];
  const down = madeRoom({ ...one, height: 200 }, one, [], [one, two, three]);
  assert.deepEqual([...down], [["n2", 100]]);
  assert.equal(madeRoom({ ...one, height: 60 }, one, [], [one, two, three]).size, 0);
  // Two that the learner has put side by side stay so.
  assert.equal(madeRoom(one, one, [], [one, { ...two, x: 385, y: 0 }]).size, 0);
});

const note = (id, stage, x, y) => shape(id, x, y, 380, 100, { customData: { bob: { role: "note", stage } }, boundElements: [{ id: `${id}-words`, type: "text" }] });
const words = (id, x, y, text) => shape(`${id}-words`, x + 5, y + 5, 370, 40, { type: "text", text, originalText: text, containerId: id });

test("the design is the same with notes and without, and an arrow to one is none", () => {
  const drawn = [...piece("p", 80, 100), ...piece("q", 300, 100), shape("box", 500, 100, 200, 200), arrow("a", "p-body", "q-body")];
  const notes = [note("n", 1, -400, 0), words("n", -400, 0, "Said"), note("m", 9, 510, 110), words("m", 510, 110, "In the box")];
  const without = designOf(board(drawn), new Set());
  assert.deepEqual(designOf(board(notes, drawn), new Set(["n", "m"])), without);
  assert.deepEqual(designOf(board(drawn, notes, arrow("b", "p-body", "n")), new Set()), without);
  assert.equal(withoutNotes(board(drawn, notes)).length, board(drawn).length);
});

test("for the rules a note is a box like one drawn by hand", () => {
  const [box, text] = [note("n", 1, 0, 0), words("n", 0, 0, "Said")];
  assert.deepEqual([noteOf(box), roleOf(box), isNewer(box)], [1, undefined, false]);
  assert.equal(noteOf(text), undefined);
  assert.equal(noteOf({ ...box, type: "text" }), undefined);
  for (const stage of ["1", 1.5, null, undefined]) assert.equal(noteOf({ ...box, customData: { bob: { role: "note", stage } } }), undefined);
  assert.equal(noteOf({ ...box, customData: { bob: { v: 1, role: "group", owner: "o", stage: 1 } } }), undefined);
  const { fixes, order } = tidy(board(box, text), AROUND);
  assert.deepEqual([fixes, order], [[], null]);
});

const said = (id, more = {}) => ({ id, role: "claude", aim: "review", stage: 1, ended: "whole", ready: true, ...more });
const CHAT = [
  said("a"), said("b", { stage: 6 }), said("c", { ready: null }), said("d", { aim: "solve", ready: null }), said("e", { stage: 9, ready: false }),
  said("f", { role: "learner", ready: null }), said("g", { ended: "stopped", ready: null }), said("h", { ended: "cut", ready: null }), said("i", { stage: null }),
];
test("a review of a written stage that ended whole wants a note, once, with a verdict or without", () => {
  assert.deepEqual(unnoted(CHAT, ""), [{ id: "a", stage: 1 }, { id: "c", stage: 1 }, { id: "e", stage: 9 }]);
  assert.deepEqual(unnoted(CHAT, "a"), [{ id: "c", stage: 1 }, { id: "e", stage: 9 }]);
  assert.deepEqual(unnoted(CHAT, "e"), []);
  assert.deepEqual(unnoted([], "e"), []);
});

test("one that was stopped or cut wants none, whatever it says", () => {
  for (const ended of ["stopped", "cut"]) for (const ready of [true, false, null]) assert.deepEqual(unnoted([said("a", { ended, ready })], ""), []);
});

test("after the chat was cleared every result in it is a new one", () => {
  assert.deepEqual(unnoted([said("z")], "e"), [{ id: "z", stage: 1 }]);
});

test("a board from before notes gets none for its old results, and remembers the newest", () => {
  assert.deepEqual(unnoted(CHAT, null), []);
  assert.equal(newest(CHAT), "e");
  assert.deepEqual(unnoted([...CHAT, said("z")], newest(CHAT)), [{ id: "z", stage: 1 }]);
  // One without a result remembers that: its first is new.
  assert.equal(newest([]), "");
  assert.deepEqual(unnoted([said("z")], newest([])), [{ id: "z", stage: 1 }]);
});

test("which result was noted last is kept by board, and holds without a device that keeps it", () => {
  assert.equal(lastNoted.get("one"), null);
  lastNoted.set("one", "a");
  lastNoted.set("two", "b");
  assert.deepEqual([lastNoted.get("one"), lastNoted.get("two")], ["a", "b"]);
});

test("the device keeps it for every board, and what cannot be read there is nothing", (t) => {
  const was = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  t.after(() => (was ? Object.defineProperty(globalThis, "localStorage", was) : delete globalThis.localStorage));
  let store = "";
  const use = (own) => Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: own });
  use({ getItem: () => store, setItem: (_, now) => void (store = now) });
  store = JSON.stringify({ three: "c", odd: 5 });
  assert.deepEqual([lastNoted.get("three"), lastNoted.get("odd"), lastNoted.get("four")], ["c", null, null]);
  lastNoted.set("four", "d");
  assert.deepEqual(JSON.parse(store), { three: "c", odd: 5, four: "d" });
  for (const broken of ["null", "7", "[1]", "{", ""]) {
    store = broken;
    assert.equal(lastNoted.get("five"), null, broken);
  }
  lastNoted.set("five", "e");
  assert.deepEqual(JSON.parse(store), { five: "e" });
  use({ getItem: () => store, setItem: () => { throw new Error("Full."); } });
  lastNoted.set("six", "f");
  assert.equal(lastNoted.get("six"), "f");
});

test("a short form with a point ends no sentence", () => {
  const rest = "and so on ".repeat(50);
  const cut = (text) => body(noteText(1, `${text} ${rest}`));
  for (const middle of ["Use a store, e.g. Redis or another one", "Take one of two, i.e. the nearest", "It is approx. 10 TB", "Weigh SQL vs. a log", "Photos, films, etc. are kept", "Photos, films, etc. 10 of each", "It runs in the U.S. East zone"]) {
    assert.equal(cut(`We need 3.5 TB a year. ${middle}`), `We need 3.5 TB a year.\n${MORE}`, middle);
  }
  assert.equal(cut("We keep photos, films, etc. The rest goes"), `We keep photos, films, etc.\n${MORE}`);
});

test("a title alone is no note: the beginning of what follows it stands there too", () => {
  const said = body(noteText(1, `Functional:\n- ${"and so on ".repeat(60)}`));
  assert.match(said, /^Functional:\n- and so on .*(and|so|on)\.\.\.\nmore$/s);
});
