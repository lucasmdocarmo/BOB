// The chats of several boards, with a Rust that answers when the test says so: what is left, and what is there on coming back.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createChats } from "../../src/chat/chats.ts";

const idle = () => new Promise((ok) => setImmediate(ok));
const message = (id, role = "claude", more = {}) => ({ id, role, text: id, parts: {}, ended: "whole", proposal: null, state: null, created_at: 1, ...more });
const DESIGN = { pieces: [], groups: [], drawn: [], links: [], selected: [] };

function bench(more = {}) {
  const b = { log: [], sent: {}, listeners: [], kept: {}, n: 0, frames: [] };
  b.chatOf = createChats({
    call: async (name, ask) => {
      b.log.push(`${name} ${ask.board_id ?? ask.request_id ?? `${ask.message_id} ${ask.state}`}`);
      if (name === "chat") return [...(b.kept[ask.board_id] ?? [])];
      if (name === "send_chat") return new Promise((yes, no) => (b.sent[ask.request_id] = { ...ask, yes, no }));
      return null;
    },
    listen: async (hear) => void b.listeners.push(hear),
    newId: () => `r${++b.n}`,
    soon: (then) => void b.frames.push(then),
    failed: () => {},
    ...more,
  });
  /** As the screen of a board: it reads the chat as it opens, and stops the answer as it goes. */
  b.open = async (id) => {
    const chat = b.chatOf(id);
    void chat.load();
    await idle();
    return chat;
  };
  b.ask = async (chat, question) => {
    chat.type(question);
    void chat.ask(question, async () => DESIGN);
    await idle();
  };
  b.piece = (request_id, text) => {
    for (const hear of b.listeners) hear({ request_id, text, again: false });
    b.frames.splice(0).forEach((then) => then());
  };
  return b;
}

test("what is typed stays with its board while BOB runs", async () => {
  const b = bench();
  const one = await b.open("b1");
  one.type("Half a quest");
  one.stop();
  assert.equal((await b.open("b2")).get().draft, "");
  assert.equal((await b.open("b1")).get().draft, "Half a quest");
});

test("a question that fails after its board was left is in the box on coming back", async () => {
  const b = bench();
  const one = await b.open("b1");
  await b.ask(one, "Why?");
  one.stop();
  b.sent.r1.no("No network.");
  await idle();
  const again = await b.open("b1");
  assert.deepEqual([again.get().draft, again.get().notice, again.get().asking], ["Why?", "No network.", null]);
});

test("so is one that was stopped before its first word, with what was typed after it, also when it ends later", async () => {
  const b = bench();
  const one = await b.open("b1");
  await b.ask(one, "Why?");
  one.type("And how?");
  one.stop();
  const again = await b.open("b1");
  assert.equal(again.get().asking?.question, "Why?", "it has not ended yet");
  b.sent.r1.yes({ messages: [], left_out: 0 });
  await idle();
  assert.deepEqual([again.get().draft, again.get().asking], ["Why?\n\nAnd how?", null]);
});

test("what came of an answer whose board was left is there once, whichever is told first", async () => {
  const both = [message("m1", "learner"), message("m2", "claude", { ended: "stopped" })];
  for (const isEarly of [true, false]) {
    const b = bench();
    const one = await b.open("b1");
    await b.ask(one, "Why?");
    b.piece("r1", "Use ");
    one.stop();
    assert.equal(b.log.at(-1), "stop_chat r1");
    const end = async () => {
      b.kept.b1 = both;
      b.sent.r1.yes({ messages: both, left_out: 0 });
      await idle();
    };
    if (isEarly) await end();
    const again = await b.open("b1");
    if (!isEarly) await end();
    await idle();
    assert.deepEqual(again.get().messages.map(({ id }) => id), ["m1", "m2"], isEarly ? "ended before coming back" : "ended after it");
    assert.deepEqual([again.get().state, again.get().asking, again.get().draft], ["ready", null, ""]);
  }
});

test("two boards one after the other: each has its own question, its own words and its own answer", async () => {
  const b = bench();
  const one = await b.open("b1");
  await b.ask(one, "First?");
  one.stop();
  const two = await b.open("b2");
  await b.ask(two, "Second?");
  assert.deepEqual([b.sent.r1.board_id, b.sent.r2.board_id], ["b1", "b2"]);
  b.piece("r1", "of the first");
  b.piece("r2", "of the second");
  assert.equal(two.get().asking.text, "of the second");
  b.sent.r1.yes({ messages: [message("m1")], left_out: 0 });
  await idle();
  assert.deepEqual([two.get().messages, two.get().asking?.question], [[], "Second?"]);
  b.sent.r2.yes({ messages: [message("m2")], left_out: 0 });
  await idle();
  assert.deepEqual(two.get().messages.map(({ id }) => id), ["m2"]);
  b.kept.b1 = [message("m1")];
  assert.deepEqual((await b.open("b1")).get().messages.map(({ id }) => id), ["m1"]);
});

test("the page listens once for all boards, and tries again when that fails", async () => {
  let fails = true;
  const listeners = [];
  const b = bench({
    listen: async (hear) => {
      if (fails) throw "No window.";
      listeners.push(hear);
    },
  });
  const one = await b.open("b1");
  await b.ask(one, "First?");
  assert.ok(b.sent.r1, "it is asked all the same");
  b.sent.r1.yes({ messages: [message("m1")], left_out: 0 });
  await idle();
  fails = false;
  await b.ask(one, "Second?");
  await b.ask(await b.open("b2"), "Third?");
  assert.deepEqual([Object.keys(b.sent).length, listeners.length], [3, 1]);
});

test("what became of a proposal, and which one showed, is there on coming back", async () => {
  const offer = (id) => message(id, "claude", { proposal: { edits: [{ do: "remove", of: "p1" }], dropped: 0 }, state: "open" });
  const b = bench();
  b.kept.b1 = [offer("m1"), offer("m2")];
  const one = await b.open("b1");
  await one.settle("m1", "applied");
  one.present("m2");
  one.stop();
  await b.open("b2");
  const again = await b.open("b1");
  // Rust would say it too, but a chat is read only once.
  assert.deepEqual([again.get().messages.map(({ state }) => state), again.get().shown], [["applied", "open"], "m2"]);
  assert.deepEqual(b.log.filter((line) => line.startsWith("settle")), ["settle_proposal m1 applied"]);
});

test("a chat that is there is not read again, and one that could not be read is", async () => {
  let fails = true;
  const b = bench();
  const chatOf = createChats({
    call: async (name) => {
      b.log.push(name);
      if (fails) throw "The library is locked.";
      return [message("m1")];
    },
    listen: async () => {},
    newId: () => "r1",
    soon: () => {},
    failed: () => {},
  });
  await chatOf("b1").load();
  assert.equal(chatOf("b1").get().state, "unread");
  fails = false;
  await chatOf("b1").load();
  await chatOf("b1").load();
  assert.deepEqual([chatOf("b1").get().state, b.log], ["ready", ["chat", "chat"]]);
});
