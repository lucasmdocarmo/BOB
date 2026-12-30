import { test } from "node:test";
import assert from "node:assert/strict";
import { createAttempt } from "../../src/challenge/attempt.ts";
import { SHORT, STAGES, asked, checked, isWritten, taughtBy } from "../../src/challenge/stages.ts";

const idle = () => new Promise((ok) => setImmediate(ok));
const TOO_LONG = "This answer is too long to be saved. The limit is 10,000 characters.";
const attempt = (texts = []) => ({
  board_id: "b1", title: "URL shortener", difficulty: "easy", brief: "Short links.", questions: STAGES.map((n) => `${n}?`), stage: 1,
  answers: STAGES.map((_, i) => ({ text: texts[i] ?? "", version: texts[i] ? 1 : 0, ready: null })),
});

/** A library and a clock of its own. `answers` are given to the next saves; an Error is a refusal. */
function bench(loaded = attempt()) {
  const b = { now: 0, sent: [], timers: [], answers: [], loaded, opened: [], refuse: null, asks: [], loads: [] };
  b.a = createAttempt({
    load: async () => { const held = b.loads.shift(); if (held) return held(); if (b.loaded instanceof Error) throw b.loaded.message; return b.loaded && structuredClone(b.loaded); },
    save: async (stage, text, base_version) => {
      b.sent.push([stage, text, base_version]);
      const answer = b.answers.shift();
      const given = typeof answer === "function" ? await answer() : answer;
      if (given instanceof Error) throw given.message;
      return { version: base_version + 1 };
    },
    open: async (stage) => { await b.asks.shift(); if (b.refuse) throw b.refuse; b.opened.push(stage); },
    now: () => b.now,
    later: (ms, then) => {
      const timer = { at: b.now + ms, ms, then };
      b.timers.push(timer);
      return () => { b.timers = b.timers.filter((t) => t !== timer); };
    },
  });
  // Lets `ms` pass, running every timer on the way when its time comes.
  b.pass = async (ms) => {
    const end = b.now + ms;
    for (;;) {
      await idle();
      const next = b.timers.filter((t) => t.at <= end).sort((x, y) => x.at - y.at)[0];
      if (!next) break;
      b.timers = b.timers.filter((t) => t !== next);
      b.now = next.at;
      next.then();
    }
    b.now = end;
    await idle();
  };
  b.hold = (given) => { let go; b.answers.push(() => new Promise((ok) => { go = () => ok(given); })); return () => go(); };
  // The next `open`, and the next load, answer only when the function given back is called.
  b.holdAsk = () => { let go; b.asks.push(new Promise((ok) => (go = ok))); return () => go(); };
  b.holdLoad = (given) => { let go; const held = new Promise((ok) => (go = ok)); b.loads.push(() => held); return () => go(given); };
  b.text = (stage) => b.a.get().attempt.answers[stage - 1].text;
  b.saving = () => b.a.get().saving.name;
  b.waits = () => b.timers.map((t) => t.ms);
  return b;
}
const ready = async (loaded) => { const b = bench(loaded); await b.a.load(); return b; };

test("the nine stages, their short names, which are written, and what is asked about one", () => {
  assert.deepEqual(STAGES, ["Requirements", "Back of The Envelope", "Core Entities", "API Design", "Data Flow", "System Design", "Enhancements", "Deep Dives", "Any Questions?"]);
  assert.deepEqual(SHORT, ["Requirements", "Envelope", "Entities", "API", "Data Flow", "Design", "Enhance", "Deep Dives", "Questions?"]);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].filter(isWritten), [1, 2, 3, 4, 9]);
  assert.equal(asked("review", 6), "Submitted Stage 6: System Design");
  assert.equal(asked("solve", 2, "  About 100 a second. "), "Solved Stage 2: Back of The Envelope\nMy guess: About 100 a second.");
  assert.equal(asked("solve", 2, "  "), "Solved Stage 2: Back of The Envelope");
  assert.equal(asked("solve", 6, undefined, "another"), "Solved Stage 6: System Design, another way");
  assert.equal(asked("solve", 6, " A cache ", "another"), "Solved Stage 6: System Design, another way\nMy guess: A cache");
  assert.equal(asked("compare", 9), "Compared my design with a strong answer");
  assert.equal(checked(6, " A cache "), "Checked my answer to Stage 6: System Design\nA cache");
  assert.equal(taughtBy(6), "Teach me Stage 6: System Design, step by step.");
});

test("one key and then nothing gives one save, a second later", async () => {
  const b = await ready();
  b.a.type(1, "a");
  assert.equal(b.saving(), "unsaved");
  await b.pass(999);
  assert.equal(b.sent.length, 0);
  await b.pass(1);
  assert.deepEqual([b.sent, b.saving(), b.a.get().attempt.answers[0].version], [[[1, "a", 0]], "saved", 1]);
  await b.pass(60000);
  assert.equal(b.sent.length, 1);
});

test("keys for twelve seconds give a save at ten", async () => {
  const b = await ready();
  let text = "";
  while (b.now < 12000) {
    b.a.type(1, (text += "a"));
    await b.pass(500);
    if (b.now < 10000) assert.equal(b.sent.length, 0);
  }
  assert.equal(b.sent.length, 1);
});

test("text typed while a save runs goes out in the next one, with the version that came back", async () => {
  const b = await ready();
  const finish = b.hold();
  b.a.type(1, "a"); await b.pass(1000);
  b.a.type(1, "ab"); await b.pass(1000);
  assert.equal(b.sent.length, 1);
  finish(); await b.pass(1000);
  assert.deepEqual([b.sent, b.saving()], [[[1, "a", 0], [1, "ab", 1]], "saved"]);
});

test("a failure shows, is tried again after two seconds, and flush does not call it safe", async () => {
  const b = await ready();
  b.answers.push(...Array.from({ length: 3 }, () => new Error("The disk is full.")));
  b.a.type(1, "a"); await b.pass(1000);
  assert.deepEqual([b.a.get().saving, b.waits()], [{ name: "failed", why: "The disk is full." }, [2000]]);
  await b.pass(2000);
  assert.deepEqual([b.sent.length, b.waits()], [2, [5000]]);
  assert.equal(await b.a.flush(), false);
  await b.pass(15000);
  assert.deepEqual([b.sent.length, b.saving()], [4, "saved"]);
});

test("flush saves every changed stage, and the worst of them is shown", async () => {
  const b = await ready();
  assert.equal(await b.a.flush(), true);
  b.answers.push(new Error("locked"));
  b.a.type(1, "a");
  b.a.type(2, "b");
  assert.equal(await b.a.flush(), false);
  assert.deepEqual([b.sent, b.saving()], [[[1, "a", 0], [2, "b", 0]], "failed"]);
  assert.equal(await b.a.flush(), true);
  assert.equal(b.saving(), "saved");
});

test("flush also saves what is typed in another stage while it runs", async () => {
  const b = await ready();
  b.a.type(2, "b");
  b.answers.push(() => { b.a.type(1, "a"); });
  assert.equal(await b.a.flush(), true);
  assert.deepEqual(b.sent, [[2, "b", 0], [1, "a", 0]]);
});

test("BOB can ask first whether lines still fit in an answer", async () => {
  const b = await ready();
  b.a.type(1, "x".repeat(9_990));
  assert.equal(b.a.fits(1, ["1234567"]), true, "with the break and the dash that is 10,000");
  assert.equal(b.a.fits(1, ["12345678"]), false);
  assert.equal(b.a.fits(1, []), true);
  assert.equal(b.a.get().attempt.answers[0].text.length, 9_990);
  assert.equal(b.a.fits(2, ["12345678"]), true);
});

test("append puts each line under what is there, and counts as a change", async () => {
  const b = await ready(attempt(["", "x"]));
  b.a.append(2, ["a", "b"]);
  b.a.append(3, ["a", "b"]);
  b.a.append(4, []);
  assert.deepEqual([b.text(2), b.text(3), b.text(4)], ["x\n- a\n- b", "- a\n- b", ""]);
  await b.pass(1000);
  assert.deepEqual(b.sent, [[2, "x\n- a\n- b", 1], [3, "- a\n- b", 0]]);
});

test("a board without a question has nothing that is ever saved", async () => {
  const b = await ready(null);
  b.a.type(1, "a"); b.a.append(1, ["a"]); b.a.open(2); b.a.judged(1, true, "p1");
  await b.pass(60000);
  assert.equal(await b.a.flush(), true);
  assert.deepEqual([b.a.get().state, b.a.get().attempt, b.sent, b.opened], ["none", null, [], []]);
});

test("an attempt that could not be read says why, and can be read again", async () => {
  const b = bench(new Error("The library is locked."));
  assert.equal(b.a.get().state, "reading");
  await b.a.load();
  assert.deepEqual([b.a.get().state, b.a.get().why], ["unread", "The library is locked."]);
  b.loaded = attempt();
  await b.a.load();
  assert.deepEqual([b.a.get().state, b.a.get().why], ["ready", ""]);
});

test("words typed survive a second load, and what is saved is taken from the library", async () => {
  const b = await ready(attempt(["", "old"]));
  b.answers.push(new Error("locked"));
  b.a.type(1, "mine"); await b.pass(1000);
  b.loaded = attempt(["", "newer"]);
  await b.a.load();
  assert.deepEqual([b.text(1), b.text(2), b.saving()], ["mine", "newer", "failed"]);
  await b.pass(2000);
  assert.deepEqual([b.sent.at(-1), b.saving()], [[1, "mine", 0], "saved"]);
});

test("a load that was read before the last save does not bring the old words back", async () => {
  const b = await ready();
  const loading = b.a.load();
  b.a.type(1, "mine");
  assert.equal(await b.a.flush(), true);
  await loading;
  assert.equal(b.text(1), "mine");
  b.a.type(1, "mine too"); await b.pass(1000);
  assert.deepEqual(b.sent.at(-1), [1, "mine too", 1]);
});

test("the stage and the mark show at once", async () => {
  const b = await ready();
  let told = 0;
  const unwatch = b.a.watch(() => (told += 1));
  const before = b.a.get();
  b.a.open(4); b.a.judged(4, true, "p4");
  const now = b.a.get().attempt;
  assert.notEqual(b.a.get(), before);
  assert.deepEqual([now.stage, now.answers[3].ready, told], [4, true, 2]);
  await idle();
  assert.deepEqual([b.opened, b.a.get().why], [[4], ""]);
  unwatch(); b.a.open(1);
  assert.equal(told, 2);
});

test("what the library does not take is said above the document until something is taken", async () => {
  const b = await ready();
  b.refuse = "The library is locked.";
  b.a.open(2); await idle();
  assert.deepEqual([b.a.get().state, b.a.get().attempt.stage, b.a.get().why], ["ready", 2, "The library is locked."]);
  b.refuse = null;
  b.a.open(3); await idle();
  assert.equal(b.a.get().why, "");
});

test("open sends the next one only when the last is answered, and only the newest that waits", async () => {
  const b = await ready();
  const finish = b.holdAsk();
  b.a.open(2); b.a.open(4); b.a.open(3);
  await idle();
  assert.deepEqual(b.opened, []);
  finish(); await idle();
  assert.deepEqual(b.opened, [2, 3]);
});

test("again sends the stage that was refused, as it shows, and reads nothing", async () => {
  const b = await ready();
  b.refuse = "The disk is full.";
  b.a.open(5); await idle();
  await b.a.again(); await idle();
  assert.deepEqual([b.a.get().attempt.stage, b.a.get().why, b.opened], [5, "The disk is full.", []]);
  b.refuse = null;
  b.loaded = new Error("Nobody asked for this.");
  await b.a.again(); await idle();
  assert.deepEqual([b.a.get().attempt.stage, b.a.get().why, b.opened], [5, "", [5]]);
  await b.a.again(); await idle();
  assert.equal(b.opened.length, 1, "with nothing refused there is nothing to send");
});

test("again reads an attempt that could not be read, and leaves a refused stage on top of it", async () => {
  const b = bench(new Error("The library is locked."));
  await b.a.load();
  b.loaded = attempt();
  await b.a.again();
  assert.deepEqual([b.a.get().state, b.a.get().why], ["ready", ""]);
  b.refuse = "The disk is full.";
  b.a.open(5); await idle();
  b.loaded = new Error("The library is locked.");
  await b.a.load();
  b.refuse = null;
  b.loaded = attempt(["", "newer"]);
  await b.a.again(); await idle();
  assert.deepEqual([b.a.get().attempt.stage, b.text(2), b.a.get().why, b.opened], [5, "newer", "", [5]]);
});

test("a load while a stage waits to be sent does not bring the old stage back", async () => {
  const b = await ready();
  const finish = b.holdAsk();
  b.a.open(2); b.a.open(3);
  await b.a.load();
  assert.equal(b.a.get().attempt.stage, 3);
  finish();
});

test("a second load that failed is no longer said once a stage is taken", async () => {
  const b = await ready();
  b.loaded = new Error("The library is locked.");
  await b.a.load();
  assert.deepEqual([b.a.get().state, b.a.get().why], ["ready", "The library is locked."]);
  b.refuse = "The disk is full.";
  b.a.open(2); await idle();
  b.refuse = null;
  b.a.open(2); await idle();
  assert.equal(b.a.get().why, "");
});

test("a stage that is opened at any moment after another is sent", async () => {
  for (let steps = 0; steps < 20; steps++) {
    const b = await ready();
    b.a.open(2);
    for (let i = 0; i < steps; i++) await Promise.resolve();
    b.a.open(3); await idle();
    assert.deepEqual([b.a.get().attempt.stage, b.opened.at(-1)], [3, 3], `${steps} steps after it`);
  }
});

const shown = (b) => b.a.get().attempt.stage;

test("open that is never answered is said after 20 seconds, and the next one goes", async () => {
  const b = await ready();
  b.holdAsk();
  b.a.open(2);
  await b.pass(19999);
  assert.deepEqual([b.a.get().why, shown(b)], ["", 2]);
  await b.pass(1);
  assert.deepEqual([b.a.get().why, shown(b), b.opened], ["BOB's library does not answer.", 2, []]);
  b.a.open(4); await idle();
  assert.deepEqual([b.a.get().why, b.opened, b.waits()], ["", [4], []]);
});

test("open that waits behind one without an answer goes after 20 seconds, and nothing is said", async () => {
  const b = await ready();
  b.holdAsk();
  b.a.open(2); b.a.open(4);
  await b.pass(20000);
  assert.deepEqual([b.a.get().why, shown(b), b.opened], ["", 4, [4]]);
});

test("open that lands late does not undo the newest, which is sent once more", async () => {
  const b = await ready();
  const land = b.holdAsk();
  b.a.open(2);
  await b.pass(20000);
  b.a.open(4); await idle();
  land(); await idle();
  assert.deepEqual([shown(b), b.a.get().why, b.opened], [4, "", [4, 2, 4]]);
});

test("open that lands late while the newest is on its way sends that one again after it", async () => {
  const b = await ready();
  const land = b.holdAsk();
  b.a.open(2);
  await b.pass(20000);
  const finish = b.holdAsk();
  b.a.open(4); await idle();
  land(); await idle();
  finish(); await idle();
  assert.deepEqual([shown(b), b.a.get().why, b.opened], [4, "", [2, 4, 4]]);
});

test("a stage that lands late and still shows ends the sentence, and is not sent again", async () => {
  const b = await ready();
  const land = b.holdAsk();
  b.a.open(2);
  await b.pass(20000);
  land(); await idle();
  assert.deepEqual([b.a.get().why, b.a.get().attempt.stage, b.opened, b.waits()], ["", 2, [2], []]);
});

test("with a library that takes 25 seconds for each, \"Try again\" does not send without an end", async () => {
  const b = await ready();
  b.asks = { shift: () => new Promise((ok) => b.timers.push({ at: b.now + 25000, ms: 25000, then: ok })) };
  b.a.open(5);
  await b.pass(20000);
  await b.a.again();
  await b.pass(300000);
  assert.deepEqual([b.a.get().attempt.stage, b.a.get().why, b.opened, b.waits()], [5, "", [5, 5], []]);
});

test("a late answer does not end the sentence about a newer one that was refused", async () => {
  // It does not say when the library took it: that can have been before the stage in between.
  const b = await ready();
  const land = b.holdAsk();
  b.a.open(5);
  await b.pass(20000);
  b.a.open(2); await idle();
  b.refuse = "The library is locked.";
  b.a.open(5); await idle();
  b.refuse = null;
  land(); await idle();
  assert.deepEqual([b.a.get().attempt.stage, b.a.get().why], [5, "The library is locked."]);
});

test("a stage that lands late while the attempt is read stays on top of what is read", async () => {
  const b = await ready();
  const land = b.holdAsk();
  b.a.open(5);
  await b.pass(20000);
  const give = b.holdLoad(attempt());
  const loaded = b.a.load(); await idle();
  land(); await idle();
  give(); await loaded;
  assert.deepEqual([b.a.get().attempt.stage, b.a.get().why, b.opened], [5, "", [5]]);
});

test("an old stage that lands while the attempt is read, after a newer try was refused, is sent once more", async () => {
  const b = await ready();
  const land = b.holdAsk();
  b.a.open(5);
  await b.pass(20000);
  b.refuse = "The library is locked.";
  await b.a.again(); await idle();
  // What is read is from before, and the old one is answered first.
  const give = b.holdLoad(attempt());
  const loaded = b.a.load(); await idle();
  b.refuse = null;
  land(); await idle();
  give(); await loaded; await idle();
  assert.deepEqual([b.a.get().attempt.stage, b.opened.at(-1), b.a.get().why], [5, 5, ""]);
});

test("lines wait while a word is composed in their field, and no word is lost", async () => {
  const b = await ready(attempt(["Old"]));
  b.a.composing(1);
  b.a.append(1, ["One"]);
  b.a.append(2, ["Two"]);
  assert.deepEqual([b.text(1), b.text(2)], ["Old", "- Two"], "only that field is left alone");
  b.a.type(1, "Old kana");
  b.a.composing(null);
  assert.equal(b.text(1), "Old kana\n- One");
  b.a.composing(null);
  assert.equal(b.text(1), "Old kana\n- One", "once");
  await b.pass(1000);
  assert.deepEqual(b.sent.map(([stage, text]) => [stage, text]).sort(), [[1, "Old kana\n- One"], [2, "- Two"]]);
});

test("a board that is left while a word is composed takes the lines along", async () => {
  const b = await ready(attempt(["Old"]));
  b.a.composing(1);
  b.a.append(1, ["One"]);
  assert.equal(await b.a.flush(), true);
  assert.deepEqual(b.sent, [[1, "Old\n- One", 1]]);
});

test("what the library has comes into no field in which a word is composed", async () => {
  const b = await ready(attempt(["Old", "Old"]));
  b.loaded = attempt(["New", "New"]);
  for (const answer of b.loaded.answers) answer.version += 1;
  b.a.composing(1);
  await b.a.load();
  assert.deepEqual([b.text(1), b.text(2)], ["Old", "New"]);
  b.a.composing(null);
  await b.a.load();
  assert.equal(b.text(1), "New");
});

test("a stage that is refused late changes nothing", async () => {
  const b = await ready();
  const land = b.holdAsk();
  b.a.open(2);
  await b.pass(20000);
  b.refuse = "The disk is full.";
  land(); await idle();
  assert.deepEqual([b.a.get().why, b.opened], ["BOB's library does not answer.", []]);
});

test("after a load the library's stage shows, and one that lands later does not stay in the library", async () => {
  const b = await ready();
  const land = b.holdAsk();
  b.a.open(5);
  await b.pass(20000);
  await b.a.load();
  assert.deepEqual([b.a.get().attempt.stage, b.a.get().why], [1, ""]);
  land(); await idle();
  assert.deepEqual([b.a.get().attempt.stage, b.opened], [1, [5, 1]]);
});

test("again sends a stage that was never answered once more, and the late one ends quietly", async () => {
  const b = await ready();
  const land = b.holdAsk();
  b.a.open(5);
  await b.pass(20000);
  await b.a.again(); await idle();
  assert.deepEqual([b.a.get().attempt.stage, b.a.get().why, b.opened], [5, "", [5]]);
  land(); await idle();
  assert.deepEqual([b.a.get().attempt.stage, b.a.get().why, b.opened, b.waits()], [5, "", [5, 5], []]);
});

test("a load that is never answered is unread after 20 seconds, can be tried again, and the late answer is dropped", async () => {
  const b = bench();
  const late = b.holdLoad({ ...attempt(), title: "late" });
  const first = b.a.load();
  await b.pass(19999);
  assert.equal(b.a.get().state, "reading");
  await b.pass(1);
  await first;
  assert.deepEqual([b.a.get().state, b.a.get().why], ["unread", "BOB's library does not answer."]);
  await b.a.load();
  assert.deepEqual([b.a.get().state, b.a.get().why, b.waits()], ["ready", "", []]);
  late(); await idle();
  assert.equal(b.a.get().attempt.title, "URL shortener");
});

test("flush sends every changed stage before the first answer", async () => {
  const b = await ready();
  const finish = b.hold();
  b.a.type(1, "a");
  b.a.type(2, "b");
  const all = b.a.flush();
  await idle();
  assert.deepEqual(b.sent, [[1, "a", 0], [2, "b", 0]]);
  finish();
  assert.equal(await all, true);
});

test("an answer that is too long stays on the screen, is not sent, and says so", async () => {
  const b = await ready();
  // 10,000 characters as Rust counts them, though JavaScript's length says 20,000.
  const most = "\u{1d465}".repeat(10000);
  b.a.type(1, most); await b.pass(1000);
  assert.deepEqual([b.sent.length, b.saving()], [1, "saved"]);
  b.a.type(1, most + "a");
  assert.deepEqual([b.text(1), b.a.get().saving], [most + "a", { name: "failed", why: TOO_LONG }]);
  await b.pass(60000);
  assert.equal(await b.a.flush(), false);
  assert.equal(b.sent.length, 1);
  b.a.type(1, "short"); await b.pass(1000);
  assert.deepEqual([b.sent.at(-1), b.saving()], [[1, "short", 1], "saved"]);
});

test("after stop no timer lives on, and the words are saved when the board is opened again", async () => {
  const b = await ready();
  b.a.type(1, "a");
  b.a.stop();
  assert.deepEqual([b.waits(), b.sent.length], [[], 0]);
  await b.a.load();
  await b.pass(1000);
  assert.deepEqual(b.sent, [[1, "a", 0]]);
});

test("a save that fails after the board was left is not tried again until it is back", async () => {
  const b = await ready();
  const finish = b.hold(new Error("locked"));
  b.a.type(1, "a"); await b.pass(1000);
  b.a.stop();
  assert.deepEqual(b.waits(), []);
  finish(); await idle();
  assert.deepEqual(b.waits(), []);
  await b.a.load();
  await b.pass(2000);
  assert.deepEqual([b.sent.length, b.saving()], [2, "saved"]);
});

test("what was judged, solved, compared and finished shows at once, also when the attempt is read meanwhile", async () => {
  const b = await ready();
  const of = (stage) => { const { ready, judged, solved } = b.a.get().attempt.answers[stage - 1]; return [ready, judged, solved]; };
  const go = b.holdLoad(structuredClone(b.loaded));
  const reading = b.a.load();
  await idle();
  b.a.judged(6, false, "first");
  b.a.solved(6);
  b.a.solved(2);
  b.a.compared("all nine");
  b.a.finished(1234);
  const isAll = () => {
    assert.deepEqual([of(6), of(2)[2], of(1)[2]], [[false, "first", true], true, undefined]);
    assert.deepEqual([b.a.get().attempt.compared, b.a.get().attempt.finished_at], ["all nine", 1234]);
  };
  isAll();
  go();
  await reading;
  isAll();
  // The library puts null in the place of an older print, which would say of the new verdict that nothing has changed.
  b.a.judged(6, true, null);
  assert.deepEqual(of(6), [true, null, true]);
  assert.deepEqual(b.sent, [], "the library keeps all of it by itself");
});
