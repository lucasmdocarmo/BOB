import assert from "node:assert/strict";
import { test } from "node:test";
import { next } from "../../src/chat/talk.ts";

const message = (id, role = "claude") => ({ id, role, text: id, parts: {}, ended: "whole", proposal: null, state: null, created_at: 1 });
const empty = Object.freeze({ messages: Object.freeze([]), draft: "", asking: null, notice: "" });
const after = (...happenings) => happenings.reduce(next, empty);
const sent = { is: "sent", id: "r1", question: "Why?" };
const piece = (words, again = false, id = "r1") => ({ is: "text", id, text: words, again });
const answered = (messages, notice = "", id = "r1") => ({ is: "answered", id, messages, notice });
const failed = (id = "r1") => ({ is: "failed", id, why: "No network." });

test("a sent question leaves the box, and only one is under way", () => {
  const talk = after({ is: "typed", draft: "Why?" }, sent);
  assert.deepEqual(talk, { messages: [], draft: "", asking: { id: "r1", question: "Why?", text: "" }, notice: "" });
  assert.equal(next(talk, { is: "sent", id: "r2", question: "How?" }), talk);
});

test("a question that was offered leaves what is typed in the box", () => {
  assert.equal(after({ is: "typed", draft: "my own" }, sent).draft, "my own");
});

test("text grows, and starts over with again", () => {
  assert.equal(after(sent, piece("Use "), piece("a cache.")).asking.text, "Use a cache.");
  assert.equal(after(sent, piece("Use "), piece("Add ", true), piece("one.")).asking.text, "Add one.");
});

test("news of another request changes nothing", () => {
  const talk = after(sent, piece("Use "));
  for (const now of [piece("x", false, "r0"), piece("x", true, "r0"), answered([message("m1")], "Stopped", "r0"), failed("r0")]) {
    assert.equal(next(talk, now), talk);
  }
  for (const now of [piece("x"), answered([message("m1")]), failed()]) assert.equal(next(empty, now), empty);
});

test("after a failure the question is the draft, before anything new that was typed", () => {
  assert.deepEqual(after(sent, piece("Use "), failed()), { messages: [], draft: "Why?", asking: null, notice: "No network." });
  assert.equal(after(sent, { is: "typed", draft: "And?" }, failed()).draft, "Why?\n\nAnd?");
  assert.equal(after(sent, { is: "typed", draft: " And\n" }, failed()).draft, "Why?\n\n And\n", "what was typed stays as it is");
  assert.equal(after(sent, { is: "typed", draft: " \n" }, failed()).draft, "Why?", "blanks are nothing new");
  assert.equal(after(sent, { is: "typed", draft: "Why? " }, failed()).draft, "Why? ", "nor is the same question");
});

test("an answer adds both messages once", () => {
  const both = [message("m1", "learner"), message("m2")];
  const talk = after(sent, answered(both, "Stopped"));
  assert.deepEqual(talk, { messages: both, draft: "", asking: null, notice: "Stopped" });
  // The chat was read again while the answer came, and already holds them.
  assert.deepEqual(after(sent, { is: "loaded", messages: both }, answered(both)).messages, both);
  assert.equal(next(talk, answered(both)), talk);
});

test("an answer without messages puts the question back", () => {
  assert.deepEqual(after(sent, answered([])), { messages: [], draft: "Why?", asking: null, notice: "" });
  assert.equal(after(sent, { is: "typed", draft: "And?" }, answered([])).draft, "Why?\n\nAnd?");
});

test("the notice stays while the learner types, until the next question is sent", () => {
  const talk = after(sent, failed(), { is: "typed", draft: "Why" }, { is: "typed", draft: "" });
  assert.equal(talk.notice, "No network.");
  assert.equal(next(talk, { is: "sent", id: "r2", question: "How?" }).notice, "");
});

test("loading keeps the draft and the question under way", () => {
  const talk = after(sent, { is: "typed", draft: "next" }, { is: "loaded", messages: [message("m0")] });
  assert.deepEqual(talk.messages, [message("m0")]);
  assert.equal(talk.draft, "next");
  assert.equal(talk.asking.id, "r1");
});

test("clearing empties the messages and the notice, not the draft", () => {
  const talk = after(sent, answered([message("m1")], "Stopped"), { is: "loaded", messages: [message("m1")] });
  assert.deepEqual(next({ ...talk, draft: "kept" }, { is: "cleared" }), { messages: [], draft: "kept", asking: null, notice: "" });
});

test("what became of a proposal stays with its message, also while a question is under way", () => {
  const proposal = { edits: [{ do: "remove", of: "p1" }], dropped: 0 };
  const open = (id) => ({ ...message(id), proposal, state: "open" });
  const talk = after({ is: "loaded", messages: [open("m1"), open("m2")] }, sent);
  const then = next(talk, { is: "settled", id: "m1", state: "applied" });
  assert.deepEqual(then.messages, [{ ...open("m1"), state: "applied" }, open("m2")]);
  assert.deepEqual([then.asking, then.draft, then.notice], [talk.asking, talk.draft, talk.notice]);
  assert.equal(then.messages[1], talk.messages[1], "the others are not drawn anew");
  // It is settled once. What Rust would refuse the screen does not show either.
  assert.deepEqual(next(then, { is: "settled", id: "m1", state: "discarded" }).messages, then.messages);
  assert.deepEqual(after({ is: "loaded", messages: [message("m0")] }, { is: "settled", id: "m0", state: "applied" }).messages, [message("m0")]);
});

test("what is given is never changed", () => {
  const freeze = (x) => { if (x && typeof x === "object") Object.values(x).forEach(freeze); return Object.freeze(x); };
  let talk = freeze({ ...empty });
  for (const now of [sent, piece("a"), piece("b", true), answered([message("m1")]), { is: "typed", draft: "d" }, { is: "cleared" }]) {
    talk = freeze(next(talk, freeze(now)));
  }
  assert.equal(talk.draft, "d");
});
