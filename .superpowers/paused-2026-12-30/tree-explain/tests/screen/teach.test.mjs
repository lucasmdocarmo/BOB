// "Teach Me": the steps of a lesson, how they play, what is asked and kept, and where the window lies. All without the screen.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { SAMPLE } from "./help/lesson.mjs";
import { flowsBefore, lettersIn, questionAbout, stepsOfLesson } from "../../src/teach/steps.ts";
import { createPlaying, timeFor } from "../../src/teach/playing.ts";
import { createTeaching, NOT_MADE } from "../../src/teach/teaching.ts";
import { besideChat, grown, moved, placeFor } from "../../src/teach/place.ts";
import { lineThrough } from "../../src/teach/line.ts";

const TICKETS = JSON.parse(readFileSync(new URL("../../lessons/ticket-sales.json", import.meta.url), "utf8"));
const step = (title, more = {}) => ({ title, what: "It writes.", why: "", theory: "", if_not: "", show: [], scene: null, ...more });

/** A clock that is turned by hand. */
function clock() {
  let waiting = [];
  return {
    later: (ms, then) => {
      const one = { ms, then };
      waiting.push(one);
      return () => void (waiting = waiting.filter((each) => each !== one));
    },
    waits: () => waiting.map(({ ms }) => ms),
    ring: () => {
      const [first] = waiting.splice(0, 1);
      first.then();
    },
  };
}

test("each stage of a lesson gives one to eight steps with a title and words", () => {
  for (const lesson of [SAMPLE, TICKETS]) {
    for (let stage = 1; stage <= 9; stage++) {
      const steps = stepsOfLesson(lesson, stage);
      assert.ok(steps.length >= 1 && steps.length <= 8, `${lesson.id} ${stage}: ${steps.length}`);
      assert.ok(steps.every(({ title, what }) => title.trim() && what.trim()), `${lesson.id} ${stage}`);
    }
  }
  assert.ok([1, 2, 3, 4, 5, 6, 7, 8, 9].every((stage) => stepsOfLesson(TICKETS, stage).length >= 3), "a real lesson has several for each stage");
  assert.deepEqual(stepsOfLesson(SAMPLE, 10), []);
});

test("a stage with too many parts leaves words out, and never a call or a stop of the way", () => {
  const calls = stepsOfLesson(TICKETS, 4).filter(({ scene }) => scene?.is === "call");
  assert.equal(calls.length, TICKETS.chapters[3][0].lines.length);
  assert.equal(calls[0].scene.asks, TICKETS.chapters[3][0].lines[0].call);
  assert.equal(stepsOfLesson(TICKETS, 5).filter(({ scene }) => scene?.is === "flow").length, TICKETS.chapters[4].find(({ is }) => is === "flow").path.length);
});

test("a step of a lesson names its parts by their keys, and the arrow that the dot goes along first", () => {
  const [first] = stepsOfLesson(TICKETS, 6);
  assert.equal(first.title, "See an event");
  assert.equal(first.show.find((key) => key.includes(" ")), "buyer booking");
  assert.ok(["buyer", "booking", "db"].every((key) => first.show.includes(key)));
});

test("a sum comes line by line", () => {
  const sum = stepsOfLesson(TICKETS, 2).find(({ scene }) => scene?.is === "lines");
  assert.match(sum.scene.lines[0], /10,000,000 ÷ 86,400 = 116/);
});

test("the list of a flow has the steps before this one, and only those", () => {
  const flow = (words) => ({ is: "flow", from: "A", to: "B", words });
  const steps = [step("1", { scene: flow("one") }), step("2"), step("3", { scene: flow("two") }), step("4", { scene: flow("three") })];
  assert.deepEqual(flowsBefore(steps, 2).map(({ words }) => words), ["one"]);
  assert.deepEqual(flowsBefore(steps, 3).map(({ words }) => words), ["one", "two"]);
});

test("a question about a step has its title and its text, and stays within what a question may be", () => {
  const one = step("The database decides", { what: "It writes in one transaction.", why: "Two can come at once.", theory: "Strong consistency.", if_not: "Both would win." });
  const asks = questionAbout("Make it simpler", 6, one);
  assert.match(asks, /^Make it simpler: /);
  for (const words of ["Stage 6: System Design", "The database decides", "one transaction", "Two can come", "Strong consistency", "Both would win"]) assert.ok(asks.includes(words), words);
  assert.ok([...questionAbout("Explain more", 6, step("Long", { what: "a".repeat(20000) }))].length <= 8000);
});

test("a step plays for six seconds and 60 ms a letter, and the last one does not go on", () => {
  const at = clock();
  assert.equal(timeFor(0), 6000);
  assert.equal(timeFor(100), 12000);
  assert.equal(lettersIn(step("ab", { what: "cde", why: "f", theory: "g", if_not: "not on the screen" })), 7);
  const playing = createPlaying([6000, 7000, 8000], at.later);
  assert.deepEqual(playing.get(), { at: 0, isPlaying: false });
  assert.deepEqual(at.waits(), []);
  playing.play();
  assert.deepEqual(at.waits(), [6000]);
  at.ring();
  assert.deepEqual([playing.get(), at.waits()], [{ at: 1, isPlaying: true }, [7000]]);
  at.ring();
  assert.deepEqual([playing.get(), at.waits()], [{ at: 2, isPlaying: false }, []]);
  playing.next();
  assert.equal(playing.get().at, 2);
  playing.play();
  assert.deepEqual([playing.get(), at.waits()], [{ at: 0, isPlaying: true }, [6000]], "from the last one it begins anew");
});

test("back, next and pause stop the playing, and the end leaves no timer", () => {
  const at = clock();
  const playing = createPlaying([1, 1, 1], at.later);
  for (const press of ["next", "back", "pause"]) {
    playing.play();
    playing[press]();
    assert.deepEqual([playing.get().isPlaying, at.waits()], [false, []], press);
  }
  playing.back();
  assert.equal(playing.get().at, 0);
  playing.play();
  playing.play();
  assert.equal(at.waits().length, 1, "two presses are one timer");
  let told = 0;
  playing.watch(() => (told += 1));
  playing.end();
  assert.deepEqual([at.waits(), told, playing.get().isPlaying], [[], 0, false]);
});

/** The teaching with a library and a Claude that answer when they are told to. */
function teachingWith({ kept = {}, lesson = null } = {}) {
  const log = [];
  let answer;
  let wanted;
  const store = { ...kept };
  const teaching = createTeaching({
    lessonOf: async () => lesson,
    kept: async (stage) => (log.push(`library ${stage}`), store[stage] ?? null),
    ask: (stage, isWanted) => (log.push(`ask ${stage}`), (wanted = isWanted), new Promise((done) => (answer = done))),
    stop: () => log.push("stop"),
  });
  const rest = () => new Promise((done) => setTimeout(done));
  return { teaching, log, store, rest, isWanted: () => wanted(), answer: async (why) => (answer(why), await rest()) };
}
const taught = (title, print = "p") => ({ stage: 6, print, steps: [step(title), step("Second")], made_at: 1 });

test("kept steps open at once and ask nobody", async () => {
  const { teaching, log, rest } = teachingWith({ kept: { 6: taught("Kept") } });
  teaching.open(6);
  teaching.open(6);
  await rest();
  assert.deepEqual([teaching.get().state, teaching.get().shown.steps[0].title, teaching.get().shown.print], ["ready", "Kept", "p"]);
  assert.deepEqual(log, ["library 6"]);
});

test("a lesson asks neither the library nor Claude", async () => {
  const { teaching, log, rest } = teachingWith({ lesson: [step("Of the lesson")] });
  teaching.open(6);
  await rest();
  assert.deepEqual([teaching.get().state, teaching.get().shown.isLesson, log], ["ready", true, []]);
});

test("two presses are one request, also when the window was closed in between", async () => {
  const { teaching, log, store, rest, answer } = teachingWith();
  teaching.open(6);
  teaching.open(6);
  await rest();
  teaching.open(6);
  assert.equal(teaching.get().state, "preparing");
  teaching.close();
  assert.equal(teaching.get(), null);
  teaching.open(6);
  await rest();
  assert.equal(teaching.get().state, "preparing");
  assert.deepEqual(log.filter((each) => each.startsWith("ask")), ["ask 6"]);
  store[6] = taught("New");
  await answer("");
  assert.deepEqual([teaching.get().state, teaching.get().shown.steps[0].title], ["ready", "New"]);
});

test("while the steps of one stage are on their way none are asked for another", async () => {
  const { teaching, log, store, rest, answer } = teachingWith();
  teaching.open(5);
  await rest();
  teaching.close();
  teaching.open(6);
  await rest();
  assert.deepEqual([teaching.get().state, teaching.get().why.startsWith("Claude is still answering.")], ["failed", true]);
  teaching.open(5);
  assert.equal(teaching.get().state, "preparing", "the first request still counts");
  store[5] = taught("New");
  await answer("");
  assert.deepEqual([teaching.get().state, log.filter((each) => each.startsWith("ask"))], ["ready", ["ask 5"]]);
});

test("one that was closed stays closed when the steps come", async () => {
  const { teaching, store, rest, answer } = teachingWith();
  teaching.open(6);
  await rest();
  teaching.close();
  store[6] = taught("New");
  await answer("");
  assert.equal(teaching.get(), null);
});

test("closed before the library has answered nothing is asked", async () => {
  const { teaching, log, rest } = teachingWith();
  teaching.open(6);
  teaching.close();
  await rest();
  assert.deepEqual([teaching.get(), log], [null, []]);
});

test("without steps the window says why, and tries again", async () => {
  const { teaching, log, store, rest, answer } = teachingWith();
  teaching.open(6);
  await rest();
  await answer("Claude's steps were not complete. Try again.");
  assert.deepEqual([teaching.get().state, teaching.get().why], ["failed", "Claude's steps were not complete. Try again."]);
  teaching.open(6);
  await rest();
  assert.equal(log.filter((each) => each === "ask 6").length, 2);
  store[6] = null;
  await answer("");
  assert.deepEqual([teaching.get().state, teaching.get().why], ["failed", NOT_MADE], "Claude has some, and the library cannot read them");
});

test("Stop closes a window that has nothing to show", async () => {
  const { teaching, log, rest, answer } = teachingWith();
  teaching.open(6);
  await rest();
  teaching.stop();
  assert.equal(log.at(-1), "stop");
  await answer("Stopped");
  assert.equal(teaching.get(), null);
});

test("a request that waits for Claude does not go out for a window that is closed or stopped", async () => {
  for (const end of ["close", "stop"]) {
    const { teaching, rest, isWanted } = teachingWith();
    teaching.open(6);
    await rest();
    assert.equal(isWanted(), true);
    teaching[end]();
    assert.equal(isWanted(), false, end);
  }
});

test("Stop is there at once, however long Claude takes to end", async () => {
  const { teaching, store, rest, answer } = teachingWith();
  teaching.open(6);
  await rest();
  teaching.stop();
  assert.equal(teaching.get(), null);
  await answer("Stopped");
  store[6] = taught("Old");
  teaching.open(6);
  await rest();
  teaching.anew();
  await rest();
  teaching.stop();
  assert.deepEqual([teaching.get().state, teaching.get().why, teaching.get().shown.steps[0].title], ["ready", "", "Old"]);
});

test("opened again while a stopped request still ends it asks anew, and stays", async () => {
  const { teaching, log, rest, answer } = teachingWith();
  teaching.open(6);
  await rest();
  teaching.stop();
  teaching.open(6);
  await rest();
  assert.equal(teaching.get().state, "preparing");
  await answer("Stopped");
  assert.equal(teaching.get()?.state, "preparing");
  assert.equal(log.filter((each) => each === "ask 6").length, 2);
});

test("new steps that are wanted again right after Stop are asked for when Claude has ended", async () => {
  const { teaching, log, store, rest, answer } = teachingWith({ kept: { 6: taught("Old") } });
  teaching.open(6);
  await rest();
  teaching.anew();
  await rest();
  teaching.stop();
  teaching.anew();
  assert.equal(teaching.get().state, "preparing");
  await answer("Stopped");
  assert.equal(log.filter((each) => each === "ask 6").length, 2);
  store[6] = taught("New");
  await answer("");
  assert.deepEqual([teaching.get().state, teaching.get().shown.steps[0].title], ["ready", "New"]);
});

test("Try again goes on in the same window", async () => {
  const { teaching, rest, answer } = teachingWith();
  teaching.open(6);
  await rest();
  await answer("Claude is very busy.");
  const { opening } = teaching.get();
  teaching.open(6);
  assert.deepEqual([teaching.get().state, teaching.get().opening], ["preparing", opening]);
  teaching.stop();
  await rest();
  assert.equal(teaching.get(), null, "also before anything is asked");
});

test("new steps that fail or are stopped leave the old ones", async () => {
  const { teaching, log, store, rest, answer } = teachingWith({ kept: { 6: taught("Old") } });
  teaching.open(6);
  await rest();
  teaching.anew();
  teaching.anew();
  await rest();
  assert.equal(teaching.get().state, "preparing");
  await answer("The plan's limit is reached.");
  assert.deepEqual([teaching.get().state, teaching.get().why, teaching.get().shown.steps[0].title], ["ready", "The plan's limit is reached.", "Old"]);
  teaching.anew();
  await rest();
  teaching.stop();
  await answer("Stopped");
  assert.deepEqual([teaching.get().state, teaching.get().why, teaching.get().shown.steps[0].title], ["ready", "", "Old"]);
  teaching.anew();
  await rest();
  store[6] = taught("New");
  await answer("");
  assert.equal(teaching.get().shown.steps[0].title, "New");
  assert.equal(log.filter((each) => each === "ask 6").length, 3);
});

test("a library that cannot be read is said, and nothing is asked", async () => {
  const asked = [];
  const teaching = createTeaching({ lessonOf: async () => null, kept: async () => { throw "The library is locked."; }, ask: async (stage) => (asked.push(stage), ""), stop() {} });
  teaching.open(6);
  await new Promise((done) => setTimeout(done));
  assert.deepEqual([teaching.get().state, teaching.get().why, asked], ["failed", "The library is locked.", []]);
});

const ROOM = { left: 340, top: 100, right: 1000, bottom: 700 };
const SIZE = { width: 460, height: 360 };
const over = (box, { left, top, right, bottom }) => box.left < right && box.left + box.width > left && box.top < bottom && box.top + box.height > top;
/** What lies around the window, in a page of this size. The canvas is what is seen of it, between the panels. */
const around = (more) => ({ canvas: ROOM, text: null, read: null, buttons: null, right: 1000, ...more });

test("the window opens at the lower right, and at another corner when the lit parts are there", () => {
  assert.deepEqual(placeFor(SIZE, around(), null, true), { left: 540, top: 340, ...SIZE });
  const lit = { left: 850, top: 450, right: 990, bottom: 600 };
  assert.ok(over(placeFor(SIZE, around(), null, true), lit));
  assert.ok(!over(placeFor(SIZE, around(), lit, true), lit));
});

test("in a small room it gets smaller, but never too small to read", () => {
  assert.deepEqual(placeFor(SIZE, around({ canvas: { left: 0, top: 0, right: 400, bottom: 340 }, right: 400 }), null, true), { left: 0, top: 0, width: 400, height: 340 });
  const least = placeFor(SIZE, around({ canvas: { left: 300, top: 0, right: 400, bottom: 100 }, right: 400 }), null, true);
  assert.deepEqual([least.width, least.height], [320, 320]);
});

// 960 x 650 with the document and the chat, 340 px each: 280 of the canvas are seen between them.
const TEXT = { left: 12, top: 110, right: 328, bottom: 560 };
const BUTTONS = { left: 0, top: 572, right: 340, bottom: 650 };
const NARROW = around({ canvas: { left: 352, top: 160, right: 608, bottom: 638 }, text: TEXT, read: { left: 20, top: 120, right: 320, bottom: 300 }, buttons: BUTTONS, right: 608 });
const DRAWN = { width: 480, height: 330 };
const WRITTEN = { width: 480, height: 520 };

test("where the canvas has no room for it, it lies over the document, and over neither the chat nor the buttons of the stage", () => {
  const drawn = placeFor(DRAWN, NARROW, null, true);
  assert.ok(drawn.left + drawn.width <= 352, "the lit parts have what is seen of the canvas for themselves");
  assert.ok(!over(drawn, BUTTONS) && drawn.top >= TEXT.top);
  assert.equal(over(placeFor(DRAWN, { ...NARROW, read: { left: 20, top: 400, right: 320, bottom: 560 } }, null, true), { left: 20, top: 440, right: 320, bottom: 560 }), false, "the open stage is read");
});

test("a stage that is written lights nothing, so its window lies over the canvas first, and over as little of the text as it can", () => {
  const written = placeFor(WRITTEN, NARROW, null, false);
  assert.deepEqual([written.left + written.width, written.width], [608, 320]);
  assert.ok(!over(written, BUTTONS), "and still not over the buttons");
  assert.deepEqual(placeFor(WRITTEN, around({ canvas: { left: 352, top: 160, right: 700, bottom: 700 }, text: TEXT, right: 700 }), null, false).left, 352, "a canvas that is wide enough is enough");
});

test("a canvas that has the width but would be full of the window is left to the lit parts", () => {
  const low = { left: 740, top: 160, right: 1100, bottom: 640 };
  const wide = around({ canvas: low, text: { left: 12, top: 110, right: 708, bottom: 560 }, buttons: { left: 0, top: 572, right: 720, bottom: 650 }, right: 1100 });
  assert.ok(!over(placeFor(DRAWN, wide, null, true), low));
  assert.ok(over(placeFor(DRAWN, { ...wide, text: null }, null, true), low), "without a document there is nowhere else");
  assert.ok(over(placeFor(DRAWN, { ...wide, canvas: { ...low, bottom: 830 } }, null, true), low), "a higher one has room for both");
});

test("where the document has all the place, it lies above the buttons, beside what is open if it can", () => {
  const read = { left: 144, top: 200, right: 500, bottom: 700 };
  const full = around({ canvas: null, text: { left: 12, top: 110, right: 968, bottom: 716 }, read, buttons: { left: 0, top: 728, right: 980, bottom: 840 }, right: 968 });
  for (const isDrawn of [true, false]) {
    const at = placeFor(isDrawn ? DRAWN : { ...WRITTEN, width: 440 }, full, null, isDrawn);
    assert.ok(!over(at, full.buttons) && !over(at, { ...read, right: 480 }), JSON.stringify(at));
  }
});

test("a window that the learner has put somewhere makes way for a chat that comes, and no further than the page goes", () => {
  assert.deepEqual(besideChat({ left: 500, top: 100, ...SIZE }, 700), { left: 240, top: 100, ...SIZE });
  assert.deepEqual(besideChat({ left: 100, top: 100, ...SIZE }, 700), { left: 100, top: 100, ...SIZE });
  assert.deepEqual(besideChat({ left: 100, top: 100, ...SIZE }, 400), { left: 0, top: 100, width: 400, height: 360 });
});

test("moved or made larger it never leaves BOB's window", () => {
  const page = { width: 960, height: 650 };
  const box = { left: 100, top: 100, ...SIZE };
  assert.deepEqual(moved(box, 5000, 5000, page), { left: 500, top: 290, ...SIZE });
  assert.deepEqual(moved(box, -5000, -5000, page), { left: 0, top: 0, ...SIZE });
  assert.deepEqual(grown(box, 5000, 5000, page), { left: 100, top: 100, width: 860, height: 550 });
  assert.deepEqual(grown(box, -5000, -5000, page), { left: 100, top: 100, width: 320, height: 320 });
  assert.deepEqual(moved({ left: 0, top: 0, width: 2000, height: 2000 }, 0, 0, page), { left: 0, top: 0, width: 960, height: 650 }, "BOB's window became smaller");
});

test("a line over an arrow goes the way that Excalidraw draws", () => {
  assert.equal(lineThrough([[0, 0], [100, 0]], "sharp"), "M0 0L100 0");
  assert.equal(lineThrough([[0, 0], [100, 0], [100, 100]], "sharp"), "M0 0L100 0L100 100");
  assert.equal(lineThrough([[0, 0], [100, 0], [100, 100]], "right-angles"), "M0 0L84 0Q100 0 100 16L100 100");
  assert.equal(lineThrough([[0, 0], [10, 0], [10, 100]], "right-angles"), "M0 0L5 0Q10 0 10 5L10 100");
  assert.match(lineThrough([[0, 0], [100, 0], [100, 100]], "curved"), /^M0 0C/);
  assert.equal(lineThrough([[0, 0]], "sharp"), "");
});
