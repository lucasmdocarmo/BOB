// Which parts of the board an explanation lights, and until when.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createLighting, isExplaining, namedIn } from "../../src/chat/lighting.ts";
import { litWords } from "../../src/chat/words.ts";
import { questionAbout } from "../../src/teach/steps.ts";

const PARTS = { p1: "cache-body", p2: "queue-body", c1: "arrow" };

test("a question that begins with Explain asks for an explanation, as the core has it", () => {
  for (const yes of ["Explain what you proposed, and why.", "explain", "  Explain: why a queue?", "EXPLAIN the cache"]) assert.equal(isExplaining(yes), true, yes);
  for (const no of ["Explained", "Explain2", "Can you explain this?", "Why a queue?", ""]) assert.equal(isExplaining(no), false, no);
  const step = { title: "Service asks Links", what: "", why: "", theory: "", if_not: "", show: [], scene: null };
  assert.equal(isExplaining(questionAbout("Explain more", 6, step)), false, "a step of Teach Me has a light of its own");
});

test("what an answer names is lit in the order of its words, each once", () => {
  const text = "# The [[p2|queue]]\n\nIt keeps **the [[p1|Cache]]** and *[[p2|queue]]* apart.\n\n- one\n  - [[c1|the arrow]]\n\n| a |\n| --- |\n| [[p9|gone]] |\n\n`[[p1|x]]`";
  assert.deepEqual(namedIn(text, PARTS), ["queue-body", "cache-body", "arrow"]);
  assert.deepEqual(namedIn("The [[p1|Cache]] and the [[p2|qu", PARTS, true), ["cache-body"], "a name that is still on its way");
  assert.deepEqual(namedIn("```\n[[p1|Cache]]\n```", { p1: "cache-body" }), []);
  assert.deepEqual(namedIn("[[toString|x]]", PARTS), []);
});

/** A chat whose state the test sets. */
function bench() {
  const watching = new Set();
  let now = { messages: [], asking: null, parts: {} };
  const b = {
    told: 0,
    set(more) {
      now = { ...now, ...more };
      for (const changed of watching) changed();
    },
    ask: (id, question) => b.set({ asking: { id, question, text: "" }, parts: PARTS }),
    text: (text) => b.set({ asking: { ...now.asking, text } }),
    answer: (id, text) => b.set({ messages: [...now.messages, { id: `${id}q`, role: "learner", text: now.asking.question }, { id, role: "claude", text, parts: PARTS }], asking: null }),
  };
  b.light = createLighting({ get: () => now, watch: (changed) => (watching.add(changed), () => watching.delete(changed)) });
  b.light.watch(() => b.told++);
  return b;
}
const EXPLAIN = "Explain what you proposed, and why.";

test("an explanation lights its parts while it comes, and when it is there", () => {
  const b = bench();
  b.ask("r1", EXPLAIN);
  assert.deepEqual(b.light.get(), { at: "r1", elements: [] });
  b.text("The [[p1|Cache]]");
  assert.deepEqual(b.light.get(), { at: "r1", elements: ["cache-body"] });
  const [told, was] = [b.told, b.light.get()];
  b.text("The [[p1|Cache]] keeps");
  assert.deepEqual([b.told, b.light.get() === was], [told, true], "nobody hears of words that light nothing");
  b.answer("m1", "The [[p1|Cache]] keeps the [[p2|queue]].");
  assert.deepEqual(b.light.get(), { at: "m1", elements: ["cache-body", "queue-body"] });
});

test("another question ends it, and so does one that fails", () => {
  const b = bench();
  b.ask("r1", EXPLAIN);
  b.answer("m1", "The [[p1|Cache]].");
  b.ask("r2", "Why?");
  assert.equal(b.light.get(), null);
  b.answer("m2", "The [[p1|Cache]].");
  assert.equal(b.light.get(), null, "only an explanation lights the board");
  b.ask("r3", EXPLAIN);
  b.set({ asking: null });
  assert.equal(b.light.get(), null);
});

test("it ends for good, also while the answer still comes, until somebody goes back to it", () => {
  const b = bench();
  b.ask("r1", EXPLAIN);
  b.text("The [[p1|Cache]]");
  b.light.off();
  b.text("The [[p1|Cache]] and the [[p2|queue]]");
  b.answer("m1", "The [[p1|Cache]] and the [[p2|queue]].");
  assert.equal(b.light.get(), null);
  b.light.on("m1");
  assert.deepEqual(b.light.get()?.elements, ["cache-body", "queue-body"]);
  b.set({ messages: [] });
  assert.equal(b.light.get(), null, "the chat was cleared");
});

test("the line under it names the first three, and says how many more there are", () => {
  assert.equal(litWords(["Cache", "Change queue"]), "Lit: Cache, Change queue");
  assert.equal(litWords(["A", "B", "C", "D", "E"]), "Lit: A, B, C +2");
  assert.equal(litWords([]), "");
});
