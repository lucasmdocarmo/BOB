import { test } from "node:test";
import assert from "node:assert/strict";
import { createSaver } from "../../src/saving/saver.ts";

const idle = () => new Promise((ok) => setImmediate(ok));
const pic = (file_id) => ({ file_id, mime: "image/png", data_url: "data:image/png;base64,AAAA" });
const elsewhere = { outcome: "changed_elsewhere", version: 7 };
const aside = { outcome: "set_aside", version: 7 };
const saved = (version, kept_files = []) => ({ outcome: "saved", version, kept_files });

function bench(start = { version: 1, stored: [] }) {
  const b = { now: 0, sent: [], states: [], timers: [], answers: [], drawing: { scene: "0", files: [] } };
  b.saver = createSaver("b1", start, {
    save: async (ask) => {
      b.sent.push(ask);
      const answer = b.answers.shift();
      const given = typeof answer === "function" ? await answer() : answer;
      if (given instanceof Error) throw given.message;
      return given ?? saved(ask.base_version + 1, b.drawing.files.map((f) => f.file_id));
    },
    snapshot: () => { if (b.drawing instanceof Error) throw b.drawing; return b.drawing; },
    show: (state) => { b.state = state; b.states.push(state.why ? `${state.name}: ${state.why}` : state.name); },
    now: () => b.now,
    later: (ms, then) => {
      const timer = { ms, then };
      b.timers.push(timer);
      return () => { b.timers = b.timers.filter((t) => t !== timer); };
    },
  });
  b.draw = (scene, files = []) => { b.drawing = { scene, files }; b.saver.changed(); };
  b.waits = () => b.timers.map((t) => t.ms);
  // Runs the timer that waits this long.
  b.tick = async (ms = 1000) => {
    const timer = b.timers.find((t) => t.ms === ms);
    b.timers = b.timers.filter((t) => t !== timer);
    timer.then();
    await idle();
  };
  // The next save answers only when the function given back is called.
  b.hold = (answer) => { let go; b.answers.push(() => new Promise((ok) => { go = () => ok(answer); })); return () => go(); };
  b.told = () => b.sent.map((s) => [s.scene, s.on_conflict, s.base_version, s.new_files.length]);
  return b;
}

test("one save, a second after the last change", async () => {
  const b = bench();
  b.draw("1");
  const [first] = b.timers;
  b.draw("2");
  assert.deepEqual(b.waits(), [1000]);
  assert.notEqual(b.timers[0], first);
  await b.tick();
  assert.deepEqual(b.sent, [{ id: "b1", scene: "2", base_version: 1, new_files: [], on_conflict: "ask" }]);
  assert.deepEqual([b.states.at(-2), b.states.at(-1), b.waits()], ["saving", "saved", []]);
});

test("drawing without a pause is saved after ten seconds", async () => {
  const b = bench();
  b.draw("1"); b.now = 9500; b.draw("2");
  await b.tick(500);
  b.now = 9600; b.draw("3");
  assert.deepEqual([b.told().length, b.waits()], [1, [1000]]);
});

test("a timer and two flushes during a save still save one at a time", async () => {
  const b = bench();
  const finish = b.hold(saved(2));
  b.draw("1"); await b.tick();
  b.draw("2"); await b.tick();
  const both = [b.saver.flush(), b.saver.flush()];
  await idle();
  assert.equal(b.sent.length, 1);
  finish();
  assert.deepEqual(await Promise.all(both), [true, true]);
  assert.deepEqual(b.told(), [["1", "ask", 1, 0], ["2", "ask", 2, 0]]);
});

test("a change during a save is saved after it, without any help", async () => {
  const b = bench();
  const finish = b.hold(saved(2));
  b.draw("1"); await b.tick();
  b.draw("2"); await b.tick();
  finish(); await idle();
  assert.deepEqual(b.told(), [["1", "ask", 1, 0], ["2", "ask", 2, 0]]);
});

test("a picture is sent once, again if it was not kept, and flush does not call it safe", async () => {
  const b = bench({ version: 1, stored: ["a"] });
  b.answers.push(saved(2, ["a"]));
  b.draw("1", [pic("a"), pic("b")]);
  assert.equal(await b.saver.flush(), false);
  assert.equal(b.sent.length, 1);
  b.draw("2", [pic("a"), pic("b")]); await b.tick();
  b.draw("3", [pic("a"), pic("b")]);
  assert.equal(await b.saver.flush(), true);
  assert.deepEqual(b.sent.map((s) => s.new_files.map((f) => f.file_id)), [["b"], ["b"], []]);
});

test("after a failure it tries again by itself, with longer and longer waits", async () => {
  const b = bench();
  b.answers.push(...Array.from({ length: 5 }, () => new Error("The disk is full.")));
  b.draw("1");
  for (const ms of [1000, 2000, 5000, 15000, 30000, 30000]) await b.tick(ms);
  assert.ok(b.states.includes("failed: The disk is full."));
  assert.deepEqual([b.states.at(-1), b.waits()], ["saved", []]);
  b.answers.push(new Error("The disk is full."));
  b.draw("2"); await b.tick();
  assert.deepEqual(b.waits(), [2000]); // the success started the row again
  b.draw("3");
  assert.deepEqual(b.waits(), [1000]);
});

test("silence and a drawing that cannot be read are failures too", async () => {
  const b = bench();
  b.hold(saved(2));
  b.draw("1"); await b.tick(); await b.tick(20000);
  assert.deepEqual([b.states.at(-1), b.waits()], ["failed: BOB's library does not answer.", [2000]]);
  b.drawing = new Error("broken"); await b.tick(2000);
  assert.deepEqual([b.states.at(-1), b.waits()], ["failed: broken", [5000]]);
});

test("flush: nothing to do, saved, failed, and a change meanwhile", async () => {
  const b = bench();
  assert.equal(await b.saver.flush(), true);
  assert.equal(b.sent.length, 0);
  b.draw("1");
  assert.equal(await b.saver.flush(), true);
  b.draw("2"); b.answers.push(new Error("locked"));
  assert.equal(await b.saver.flush(), false);
  assert.deepEqual(b.waits(), [2000]);
  b.answers.push(() => { b.draw("4"); return saved(3); });
  b.draw("3");
  assert.equal(await b.saver.flush(), true);
  assert.deepEqual([b.sent.at(-1).scene, b.waits()], ["4", []]);
});

test("a conflict waits for an answer, and leaving sets mine aside", async () => {
  const b = bench({ version: 1, stored: ["a"] });
  b.answers.push(elsewhere, aside, aside, saved(8, ["a"]));
  b.draw("1", [pic("a")]); await b.tick();
  b.draw("2", [pic("a")]);
  assert.deepEqual([b.states.at(-1), b.waits()], ["conflict", []]);
  assert.equal(await b.saver.flush(), true);
  assert.equal(await b.saver.flush(), true); // nothing new, so not sent again
  b.draw("3", [pic("a")]);
  assert.equal(await b.saver.flush(), true);
  assert.equal(b.states.at(-1), "conflict");
  assert.equal(await b.saver.keepMine(), true);
  b.draw("4", [pic("a")]); await b.tick();
  // The base version stays 1 until the question is answered.
  assert.deepEqual(b.told(), [["1", "ask", 1, 0], ["2", "set_aside", 1, 1], ["3", "set_aside", 1, 1], ["3", "keep_mine", 1, 1], ["4", "ask", 8, 0]]);
});

test("a flush that meets a conflict sets mine aside at once", async () => {
  const b = bench();
  b.answers.push(elsewhere, aside);
  b.draw("1");
  assert.equal(await b.saver.flush(), true);
  assert.deepEqual([b.told().at(-1), b.states.at(-1)], [["1", "set_aside", 1, 0], "conflict"]);
});

test("a conflict tells whether all of mine is set aside", async () => {
  const b = bench();
  b.answers.push(new Error("full"), elsewhere, new Error("locked"), aside, new Error("locked"), aside);
  b.draw("1");
  assert.equal(await b.saver.flush(), false);
  await b.tick(2000);
  assert.deepEqual(b.state, { name: "conflict", aside: false, missing: 0 }, "a save that is tried again meets the conflict, and nobody has set anything aside");
  assert.equal(await b.saver.flush(), false);
  assert.deepEqual(b.state, { name: "conflict", why: "locked", aside: false, missing: 0 });
  assert.equal(await b.saver.flush(), true);
  assert.deepEqual(b.state, { name: "conflict", aside: true, missing: 0 });
  assert.equal(await b.saver.keepMine(), false);
  assert.deepEqual(b.state, { name: "conflict", why: "locked", aside: true, missing: 0 }, "it is still set aside");
  const shown = b.states.length;
  b.draw("2"); b.draw("3");
  assert.deepEqual([b.state, b.states.length], [{ name: "conflict", why: "locked", aside: false, missing: 0 }, shown + 1], "what is drawn after it is not, and that is told once");
  assert.equal(await b.saver.flush(), true);
  assert.deepEqual(b.state, { name: "conflict", aside: true, missing: 0 });
});

test("a conflict tells of the pictures that the library did not keep before", async () => {
  const b = bench();
  b.answers.push(saved(2), elsewhere, aside);
  b.draw("1", [pic("a")]); await b.tick();
  b.draw("2", [pic("a")]);
  assert.equal(await b.saver.flush(), false);
  assert.deepEqual(b.state, { name: "conflict", aside: true, missing: 1 });
});

test("an answer that fails leaves the question open, and is not tried again by itself", async () => {
  const b = bench();
  b.answers.push(elsewhere, new Error("locked"), new Error("locked"));
  b.draw("1"); await b.tick();
  assert.equal(await b.saver.keepMine(), false);
  b.draw("2");
  assert.equal(await b.saver.flush(), false);
  assert.deepEqual([b.states.at(-1), b.waits()], ["conflict: locked", []]);
  const finish = b.hold(saved(8));
  const kept = b.saver.keepMine(); await idle();
  b.draw("3"); finish();
  assert.equal(await kept, true);
  await b.tick();
  assert.deepEqual(b.told().slice(-2), [["2", "keep_mine", 1, 0], ["3", "ask", 8, 0]]);
});

test("once stopped, nothing starts by itself, but flush still works", async () => {
  const b = bench();
  b.draw("1"); b.saver.stop();
  assert.deepEqual(b.waits(), []);
  b.draw("2"); b.answers.push(new Error("locked"));
  assert.equal(await b.saver.flush(), false);
  assert.deepEqual(b.waits(), []);
  assert.equal(await b.saver.flush(), true);
});

// A save that BOB gave up on after 20 seconds, and that the library wrote after all.

test("a save that answers after BOB gave up on it still counts", async () => {
  const b = bench();
  const finish = b.hold(saved(2));
  b.draw("1"); await b.tick(); await b.tick(20000);
  assert.equal(b.states.at(-1), "failed: BOB's library does not answer.");
  finish(); await idle();
  assert.deepEqual([b.states.at(-1), b.sent.length], ["saved", 1]);
  b.draw("2"); await b.tick();
  assert.deepEqual(b.told(), [["1", "ask", 1, 0], ["2", "ask", 2, 0]]);
});

test("the next save waits for the one BOB gave up on, and builds on it", async () => {
  const b = bench();
  const finish = b.hold(saved(2));
  b.draw("1"); await b.tick(); await b.tick(20000);
  b.draw("2");
  const left = b.saver.flush(); await idle();
  // Not a second save beside the first: only the wait for it.
  assert.deepEqual([b.sent.length, b.states.at(-1), b.waits()], [1, "saving", [20000]]);
  finish();
  assert.equal(await left, true);
  assert.deepEqual(b.told(), [["1", "ask", 1, 0], ["2", "ask", 2, 0]]);
  assert.deepEqual([b.states.includes("conflict"), b.states.at(-1), b.waits()], [false, "saved", []]);
});

test("a save that lands later still is BOB's own, not another screen's", async () => {
  const b = bench();
  // A library that checks the version, as the real one does, and answers each save only when told to.
  let version = 1;
  const go = [];
  const slow = () => {
    const ask = b.sent.at(-1);
    return new Promise((ok) => go.push(() => ok(ask.base_version === version ? saved(++version) : { outcome: "changed_elsewhere", version })));
  };
  b.answers.push(slow, slow, slow);
  b.draw("1"); await b.tick(); await b.tick(20000);
  b.draw("2"); await b.tick();
  await b.tick(20000); // the wait for the first save is over: the second goes out behind it
  assert.deepEqual(b.told(), [["1", "ask", 1, 0], ["2", "ask", 1, 0]]);
  go[0](); await idle();
  go[1](); await idle();
  go[2](); await idle();
  assert.deepEqual(b.told().at(-1), ["2", "ask", 2, 0]);
  assert.deepEqual([b.states.includes("conflict"), b.states.at(-1), version], [false, "saved", 3]);
});

test("\"Keep mine\" that the library wrote after BOB gave up on it closes the question", async () => {
  const b = bench();
  b.answers.push(elsewhere);
  b.draw("1"); await b.tick();
  const finish = b.hold(saved(8));
  const kept = b.saver.keepMine(); await idle();
  await b.tick(20000);
  assert.equal(await kept, false);
  assert.equal(b.states.at(-1), "conflict: BOB's library does not answer.");
  finish(); await idle();
  assert.equal(b.states.at(-1), "saved");
  b.draw("2"); await b.tick();
  assert.deepEqual(b.told().at(-1), ["2", "ask", 8, 0]);
});

// The first save is given up on, and its successor goes out beside it. Then the first one lands after all, and the library
// refuses the successor for its old version.
async function overtaken(b, successor) {
  const first = b.hold(saved(2));
  b.draw("1"); await b.tick(); await b.tick(20000);
  const second = b.hold(successor);
  await b.tick(2000); await b.tick(20000);
  return { first, second };
}

test("a successor that is refused after the first save landed leaves the drawing saved, not failed", async () => {
  const b = bench();
  const { first, second } = await overtaken(b, new Error("This board was changed."));
  first(); await idle();
  second(); await idle();
  assert.deepEqual([b.states.at(-1), b.waits(), b.sent.length], ["saved", [], 2]);
  assert.equal(await b.saver.flush(), true);
});

test("a successor that is never answered after the first save landed leaves the drawing saved too", async () => {
  const b = bench();
  const { first } = await overtaken(b, saved(3));
  first(); await idle();
  await b.tick(20000);
  assert.deepEqual([b.states.at(-1), b.waits()], ["saved", []]);
});

test("a refused successor with a newer drawing than the one that landed is still failed, and goes out again", async () => {
  const b = bench();
  const first = b.hold(saved(2));
  b.draw("1"); await b.tick(); await b.tick(20000);
  b.draw("2");
  const second = b.hold(new Error("This board was changed."));
  await b.tick(); await b.tick(20000);
  first(); await idle();
  second(); await idle();
  assert.deepEqual([b.states.at(-1), b.waits()], ["failed: This board was changed.", [2000]]);
  await b.tick(2000);
  assert.deepEqual([b.told().at(-1), b.states.at(-1)], [["2", "ask", 2, 0], "saved"]);
});

test("a save that lands late while \"Keep mine\" is on its way does not make a newer drawing safe that is only set aside", async () => {
  const b = bench();
  const first = b.hold(saved(2));
  b.draw("1"); await b.tick(); await b.tick(20000);
  // The next one meets what the library wrote of the first, and BOB takes it for another screen's.
  b.answers.push({ outcome: "changed_elsewhere", version: 2 }, { outcome: "set_aside", version: 2 });
  b.draw("2"); await b.tick(); await b.tick(20000);
  assert.equal(await b.saver.flush(), true);
  assert.equal(b.states.at(-1), "conflict");
  const refuse = b.hold(new Error("The disk is full."));
  const kept = b.saver.keepMine(); await idle();
  first(); await idle();
  refuse();
  assert.deepEqual([await kept, b.states.at(-1)], [false, "failed: The disk is full."], "the board has the first drawing, and the screen the second");
  await b.tick(2000);
  assert.deepEqual([b.told().at(-1), b.states.at(-1)], [["2", "ask", 2, 0], "saved"]);
});
