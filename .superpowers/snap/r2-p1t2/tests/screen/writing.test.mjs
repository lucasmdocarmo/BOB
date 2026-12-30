// An own question while Claude writes it, with a Rust that answers when the test says so. No screen is needed for any of it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createWriting } from "../../src/home/writing.ts";

const idle = () => new Promise((ok) => setImmediate(ok));
const DROPBOX = { id: "own-1", title: "Dropbox", difficulty: "hard", brief: "Design Dropbox.", own: true, going: null };

function bench(more = {}) {
  const b = { log: [], sent: [], failures: 0, n: 0 };
  b.writing = createWriting({
    call: (name, ask) => {
      b.log.push(`${name} ${ask.request_id}`);
      return name === "write_challenge" ? new Promise((gives, fails) => b.sent.push({ ...ask, gives, fails })) : Promise.resolve(null);
    },
    newId: () => `r${++b.n}`,
    failed: () => void (b.failures += 1),
    ...more,
  });
  return b;
}

test("what was typed goes out under an id of its own, and stays in the box meanwhile", async () => {
  const { writing, sent } = bench();
  writing.type("Design Dropbox");
  void writing.send();
  assert.equal(writing.get().id, "r1", "at once, before any answer");
  await idle();
  assert.deepEqual(sent.map(({ request_id, question }) => [request_id, question]), [["r1", "Design Dropbox"]]);
  assert.equal(writing.get().draft, "Design Dropbox");
});

test("an empty box sends nothing", async () => {
  const { writing, log } = bench();
  assert.equal(await writing.send(), null);
  writing.type(" \n ");
  assert.equal(await writing.send(), null);
  assert.deepEqual([log, writing.get().id], [[], null]);
});

test("the question that Claude wrote empties the box, and is known to whoever looks later", async () => {
  const { writing, sent } = bench();
  writing.type("Design Dropbox");
  const done = writing.send();
  sent[0].gives(DROPBOX);
  assert.deepEqual(await done, DROPBOX);
  assert.deepEqual(writing.get(), { draft: "", id: null, why: "", isStopping: false, written: "own-1", end: "written" });
});

test("what was typed meanwhile is not emptied", async () => {
  const { writing, sent } = bench();
  writing.type("Design Dropbox");
  const done = writing.send();
  writing.type("Design a bank");
  sent[0].gives(DROPBOX);
  await done;
  assert.deepEqual([writing.get().draft, writing.get().written], ["Design a bank", "own-1"]);
});

test("a line break or a space around the words is nothing new: a second Enter on the button comes into the box", async () => {
  const { writing, sent } = bench();
  writing.type("Design Dropbox ");
  const done = writing.send();
  writing.type("Design Dropbox\n");
  sent[0].gives(DROPBOX);
  await done;
  assert.equal(writing.get().draft, "");
});

test("a second one is not sent while one is written, and is after it", async () => {
  const { writing, sent, log } = bench();
  writing.type("Design Dropbox");
  const done = writing.send();
  assert.equal(await writing.send(), null);
  assert.deepEqual([log, writing.get().id], [["write_challenge r1"], "r1"]);
  sent[0].gives(DROPBOX);
  await done;
  writing.type("Design a bank");
  void writing.send();
  assert.deepEqual(log, ["write_challenge r1", "write_challenge r2"]);
});

test("Stop ends it once, gives nothing, and the words are still in the box", async () => {
  const { writing, sent, log } = bench();
  writing.stop();
  writing.type("Design Dropbox");
  const done = writing.send();
  writing.stop();
  writing.stop();
  assert.deepEqual(log, ["write_challenge r1", "stop_chat r1"]);
  assert.deepEqual([writing.get().id, writing.get().isStopping], ["r1", true], "until Rust says that it has ended");
  sent[0].gives(null);
  assert.equal(await done, null);
  assert.deepEqual(writing.get(), { draft: "Design Dropbox", id: null, why: "", isStopping: false, written: null, end: "stopped" });
});

test("each press sends an id that was never used: a Stop that lands late is for the old one, and would end the new one unsaid", async () => {
  const { writing, sent, log } = bench();
  writing.type("Design Dropbox");
  // Stopped, failed and written: after each of them the same words go out once more.
  for (const end of [({ gives }) => gives(null), ({ fails }) => fails("No network."), ({ gives }) => gives(DROPBOX), ({ gives }) => gives(null)]) {
    writing.type("Design Dropbox");
    const done = writing.send();
    writing.stop();
    end(sent.at(-1));
    await done;
  }
  const ids = sent.map(({ request_id }) => request_id);
  assert.equal(new Set(ids).size, 4, ids.join());
  assert.deepEqual(log.filter((line) => line.startsWith("stop_chat")), ids.map((id) => `stop_chat ${id}`));
});

test("a question that was whole before Stop came is kept, as the library has it", async () => {
  const { writing, sent } = bench();
  writing.type("Design Dropbox");
  const done = writing.send();
  writing.stop();
  sent[0].gives(DROPBOX);
  assert.deepEqual(await done, DROPBOX);
  assert.deepEqual([writing.get().draft, writing.get().written, writing.get().isStopping], ["", "own-1", false]);
});

test("a Stop that does not reach Rust says so, and can be pressed again", async () => {
  const [stops, sent] = [[], []];
  const call = (name) => new Promise((gives, fails) => (name === "stop_chat" ? stops : sent).push({ gives, fails }));
  const { writing } = bench({ call });
  writing.type("Design Dropbox");
  const done = writing.send();
  writing.stop();
  stops[0].fails("BOB is busy.");
  await idle();
  assert.deepEqual([writing.get().why, writing.get().isStopping, writing.get().id], ["BOB is busy.", false, "r1"]);
  writing.stop();
  assert.deepEqual([stops.length, writing.get().why], [2, ""], "why the last Stop failed says nothing of this one");

  // This one fails only once the question has ended, and there is nothing left to stop.
  sent[0].gives(DROPBOX);
  await done;
  stops[1].fails("BOB is still busy.");
  await idle();
  assert.deepEqual([writing.get().why, writing.get().id], ["", null]);
});

test("why a Stop failed is over once the question has ended, whichever way", async () => {
  for (const answer of [null, DROPBOX]) {
    let sent = null;
    const call = (name) => (name === "stop_chat" ? Promise.reject("BOB is busy.") : new Promise((gives) => (sent = gives)));
    const { writing } = bench({ call });
    writing.type("Design Dropbox");
    const done = writing.send();
    writing.stop();
    await idle();
    assert.equal(writing.get().why, "BOB is busy.");
    sent(answer);
    await done;
    assert.equal(writing.get().why, "");
  }
});

test("a failure says why, and keeps the words", async () => {
  const { writing, sent } = bench();
  writing.type("Design half a bank");
  const done = writing.send();
  sent[0].fails("Claude's challenge was not complete, so BOB did not keep it. Try again.");
  assert.equal(await done, null, "it is said on the screen, so nobody has to catch it");
  assert.deepEqual(writing.get(), { draft: "Design half a bank", id: null, why: "Claude's challenge was not complete, so BOB did not keep it. Try again.", isStopping: false, written: null, end: null });
});

test("a failure can come of how Claude stands, so BOB asks for that, and after nothing else", async () => {
  const b = bench();
  b.writing.type("Design a bank");
  const done = b.writing.send();
  b.sent[0].fails("Claude is very busy right now.");
  await done;
  assert.equal(b.failures, 1);
  for (const answer of [DROPBOX, null]) {
    b.writing.type("Design a bank");
    const next = b.writing.send();
    b.sent.at(-1).gives(answer);
    await next;
  }
  assert.equal(b.failures, 1);
});

test("why it failed stays while the learner types, and goes with the next try", async () => {
  const { writing, sent } = bench();
  writing.type("Design a bank");
  const done = writing.send();
  sent[0].fails("Too long.");
  await done;
  writing.type("Design a ban");
  assert.equal(writing.get().why, "Too long.");
  void writing.send();
  assert.equal(writing.get().why, "");
});

test("the draft, what runs and what came of it outlive the screen that shows them", async () => {
  const { writing, sent } = bench();
  let [first, second] = [0, 0];
  const leave = writing.watch(() => (first += 1));
  writing.type("Design Dropbox");
  const done = writing.send();
  assert.equal(first, 2);
  leave();
  // The learner is on a board. Nobody looks.
  assert.deepEqual([writing.get().draft, writing.get().id], ["Design Dropbox", "r1"]);
  writing.watch(() => (second += 1));
  sent[0].gives(DROPBOX);
  await done;
  assert.deepEqual([first, second, writing.get().written], [2, 1, "own-1"]);
});

test("a reason that is over can be taken away, and one that is not there tells nobody", async () => {
  const { writing, sent } = bench();
  let told = 0;
  writing.watch(() => (told += 1));
  writing.clear();
  assert.equal(told, 0);
  writing.type("Design Dropbox");
  const done = writing.send();
  sent[0].fails("Claude Code is signed out.");
  await done;
  writing.clear();
  assert.deepEqual([writing.get().why, writing.get().draft], ["", "Design Dropbox"]);
});

test("how it ended is known until it has been seen and Home is left, or until the next one goes out", async () => {
  const { writing, sent } = bench();
  const ends = async (answer) => {
    writing.type("Design Dropbox");
    const done = writing.send();
    assert.equal(writing.get().end, null);
    sent.at(-1).gives(answer);
    await done;
  };
  let leave = writing.watch(() => {});
  await ends(null);
  assert.equal(writing.get().end, "stopped");
  await ends(DROPBOX);
  assert.equal(writing.get().end, "written");
  // React leaves and comes back at once in development.
  leave();
  leave = writing.watch(() => {});
  await idle();
  assert.equal(writing.get().end, "written");
  leave();
  await idle();
  assert.equal(writing.get().end, null);
  // It ends while the learner is on a board: that is still to be seen.
  await ends(DROPBOX);
  assert.equal(writing.get().end, "written");
});

test("nothing changes for the screen while nothing happens", () => {
  const { writing } = bench();
  assert.equal(writing.get(), writing.get());
});
