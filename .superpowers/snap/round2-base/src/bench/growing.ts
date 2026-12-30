// "Put this on my board" at one stage after the other: the lesson's design is on the board once, in one frame that grows. With the
// real lesson about ticket sales, in the whole app as in challenge.ts, by the buttons that a learner presses.
import { newElementWith } from "@excalidraw/excalidraw";
import { aroundOf, make, selecting } from "../canvas/elements.ts";
import { answerOf } from "../lesson/answer.ts";
import { LESSONS } from "../lesson/going.ts";
import type { Sketch } from "../lesson/lesson.ts";
import { STAGES } from "../challenge/stages.ts";
import { bobOf, boxOf, noteOf, roleOf, type Box, type El } from "../pieces/bob.ts";
import { wrongs } from "../pieces/check.ts";
import { during, inApp, until, type App } from "./challenge.ts";
import { isAsked, keeping, next, write } from "./aside.ts";
import { WIDE, box as chatBox, canAsk, openEmpty, sent } from "./finish.ts";
import { wait } from "./hand.ts";
import { box, live, stored, type Bench, type Scenario } from "./scenarios.ts";

type Place = Omit<Box, "id">;
const PUT = "Put this on my board";
const DONE = "On your board";
const FRAME = "BOB's answer";
const NEWS = "News feed";
const NEWS_ID = "news-feed";
const ASK = "claude=none&attempt=6&lesson=news-feed&real=1";

const labelOf = (e: El) => (bobOf(e) as { label: string }).label;
const bodies = (b: Bench) => live(b).filter((e) => roleOf(e) === "body");
const frames = (b: Bench) => live(b).filter((e) => roleOf(e) === "group");
const arrows = (b: Bench) => live(b).filter((e) => e.type === "arrow");
const wordsOn = (b: Bench, arrow: El) => live(b).find((e) => e.type === "text" && e.containerId === arrow.id)?.originalText ?? "";
const meets = (a: Place, b: Place) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const isIn = (inner: Place, outer: Place) => inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;
/** All that a learner sees of a thing. What only BOB and Excalidraw note in it is left out: which arrows hang on it, and its marks. */
const looks = ({ id, x, y, width, height, strokeColor, backgroundColor, text, ...e }: El) => JSON.stringify([id, x, y, width, height, strokeColor, backgroundColor, text, e.isDeleted, roleOf({ id, x, y, width, height, ...e }) === "body" ? labelOf({ id, x, y, width, height, ...e }) : "", e.points]);
const saying = (b: Bench) => {
  const were = new Map(live(b).map((e) => [e.id, looks(e)]));
  return (except: readonly string[] = []) => [...were].filter(([id, was]) => !except.includes(id) && was !== looks(live(b).find((e) => e.id === id) ?? ({} as El))).map(([id]) => id);
};

/** Puts the chapter of this stage on the board, and gives what stood on the button before. */
async function putAt(app: App, b: Bench, stage: number): Promise<string> {
  await openAt(app, stage);
  const button = app.all(".lesson .chapter-bar .btn").find((each) => each.textContent === PUT || each.textContent === DONE);
  if (!button) throw new Error("The lesson has nothing to put on the board.");
  const said = button.textContent!;
  await app.press(button);
  await b.hand.quiet(300);
  return said;
}
async function openAt(app: App, stage: number): Promise<void> {
  await app.stage(STAGES[stage - 1]!);
  await app.press(app.button("Solve This Stage"));
  const asked = await until("question before the lesson", () => app.find(".before-lesson"));
  await app.press(app.button(asked.querySelector(".has-one") ? "Open the lesson" : "Skip the guess", ".before-lesson"));
  await until("lesson", () => app.find(".over-board .chapter-bar"));
}
/** Whether "Solve This Stage" at this stage says that it has a solution. */
async function isSolved(app: App, stage: number): Promise<boolean> {
  await app.stage(STAGES[stage - 1]!);
  await app.press(app.button("Solve This Stage"));
  const asked = await until("question before the lesson", () => app.find(".before-lesson"));
  const has = asked.querySelector(".has-one") !== null;
  app.key("Escape");
  await until("end of the question", () => !app.find(".before-lesson"));
  return has;
}
const undo = async (app: App, b: Bench) => {
  app.page().document.querySelector<HTMLElement>(".excalidraw-container")!.focus();
  app.key("z", { metaKey: true });
  await b.hand.quiet(150);
};
/** Changes one element as a hand on the canvas does, as a step of its own. */
const alter = async (b: Bench, ids: ReadonlySet<string>, by: readonly [number, number]) => {
  b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => (ids.has(e.id) ? newElementWith(e, { x: e.x + by[0], y: e.y + by[1] }) : e)), captureUpdate: "IMMEDIATELY" });
  await b.hand.quiet(200);
};
const select = async (b: Bench, ids: ReadonlySet<string>) => {
  b.editor.updateScene({ appState: selecting(ids, b.editor.getSceneElements()) as never });
  await b.hand.quiet(100);
};
const partsOf = (b: Bench, body: El) => new Set(live(b).filter((e) => bobOf(e)?.owner === bobOf(body)?.owner).map((e) => e.id));

/** What a pair of pieces of the lesson is called on the board, by what each piece was called when it came. */
const sketches = async (): Promise<(stage: number) => Sketch> => {
  const lesson = await LESSONS["ticket-sales"]!();
  return (stage) => answerOf(lesson, stage).sketch!;
};
const namesIn = (sketch: Sketch) => sketch.pieces.map(({ name }) => name).sort().join(", ");
/** Those arrows of the drawing that are not there exactly once, between the pieces that have these names. */
const notOnce = (b: Bench, sketch: Sketch, called: (key: string) => string) => {
  const idOf = (key: string) => bodies(b).find((e) => labelOf(e) === called(key))?.id;
  return sketch.joints.filter(({ from, to }) => arrows(b).filter((e) => e.startBinding?.elementId === idOf(from) && e.endBinding?.elementId === idOf(to)).length !== 1).map(({ from, to }) => `${from} ${to}`);
};
/** Two pieces on each other, or a piece on a box or on free words. How arrows go round them is for the rules of arrows. */
const lyingOn = (b: Bench): string[] => {
  const things = live(b).filter((e) => roleOf(e) === "body" || (bobOf(e) === undefined && !e.points && !e.containerId && noteOf(e) === undefined));
  const said = (e: El) => (roleOf(e) === "body" ? labelOf(e) : (e.text ?? e.id));
  return things.flatMap((one, n) => things.slice(n + 1).filter((other) => (roleOf(one) === "body" || roleOf(other) === "body") && meets(boxOf(one), boxOf(other))).map((other) => `${said(one)} on ${said(other)}`));
};
/** What the arrows between the lesson's pieces are, and what they should be: each once, with its ends and its words. */
const OWN = "Service > Links: reads"; // the learner's, on the board of the bench
const pairsOn = (b: Bench): string[] => {
  const nameOf = (id: string | undefined) => bodies(b).filter((e) => e.id === id).map(labelOf)[0] ?? "nothing";
  return arrows(b).map((e) => `${nameOf(e.startBinding?.elementId)} > ${nameOf(e.endBinding?.elementId)}: ${wordsOn(b, e)}`).filter((each) => each !== OWN).sort();
};
const pairsIn = ({ pieces, joints }: Sketch): string[] => {
  const nameOf = (key: string) => pieces.find((each) => each.key === key)!.name;
  return joints.map(({ from, to, says }) => `${nameOf(from)} > ${nameOf(to)}: ${says}`).sort();
};
/** The arrows that are on the board and not in the drawing, and the other way round. */
const differing = (b: Bench, sketch: Sketch): string[] => {
  const [on, wanted] = [pairsOn(b), pairsIn(sketch)];
  return [...on.filter((each) => !wanted.includes(each)).map((each) => `too many: ${each}`), ...wanted.filter((each) => on.filter((other) => other === each).length !== 1).map((each) => `not once: ${each}`)];
};
const wrongIn = (b: Bench) => wrongs(b.editor.getSceneElementsIncludingDeleted(), aroundOf(b.editor.getAppState()));

/** One stage after the other: at the end the board has the design of chapter 8 once. */
const inOrder: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, ASK);
  await during(check, app, async () => {
    const sketch = await sketches();
    const b = await app.open(NEWS);
    for (let n = 0; n < 8; n++) {
      b.bob.place({ piece: ["service", "database", "cache", "queue"][n % 4]!, label: `Own ${n}` }, null);
      await b.hand.quiet(60);
    }
    const right = Math.max(...live(b).map((e) => boxOf(e).x + boxOf(e).width));
    const [mine, isMine] = [live(b).length, saying(b)];
    const own = bodies(b).length;
    const counts = [live(b).length];
    // Eight that were placed one after the other lie close together: what counts is what comes on top of that.
    const lay = lyingOn(b);
    const lies = () => lyingOn(b).filter((each) => !lay.includes(each));
    for (const stage of [5, 6, 7, 8]) {
      const before = await putAt(app, b, stage);
      counts.push(live(b).length);
      const [frame] = frames(b);
      const outside = bodies(b).slice(own).filter((e) => !frame || !isIn(boxOf(e), boxOf(frame))).map(labelOf);
      check(`stage ${stage}: "${before}", ${bodies(b).length - own} pieces of ${sketch(stage).pieces.length}, in ${frames(b).length} frame; outside of it: ${outside.join() || "none"}`, before === PUT && bodies(b).length - own === sketch(stage).pieces.length && frames(b).length === 1 && labelOf(frame!) === FRAME && outside.length === 0 && boxOf(frame!).x > right);
      check(`stage ${stage}: nothing comes to lie on anything: ${lies().join(" / ") || "nothing"}`, lies().length === 0);
      check(`stage ${stage}: its arrows are those of the chapter: ${differing(b, sketch(stage)).join(" / ") || "yes"}`, differing(b, sketch(stage)).length === 0);
      check(`stage ${stage}: the learner's own is as it was, and the rules find nothing wrong: ${isMine().join()} ${wrongIn(b).join(" / ")}`, isMine().length === 0 && wrongIn(b).length === 0);
    }
    const called = (key: string) => sketch(8).pieces.find((each) => each.key === key)!.name;
    const names = bodies(b).slice(own).map(labelOf).sort().join(", ");
    check(`at the end they are those of chapter 8, by its names: ${names}`, names === namesIn(sketch(8)));
    check(`and each of its arrows is there once: ${notOnce(b, sketch(8), called).join(", ") || "yes"}`, notOnce(b, sketch(8), called).length === 0);
    const changed = sketch(8).joints.filter(({ from, to, says }) => !arrows(b).some((e) => wordsOn(b, e) === says && bodies(b).some((body) => body.id === e.startBinding?.elementId && labelOf(body) === called(from)) && bodies(b).some((body) => body.id === e.endBinding?.elementId && labelOf(body) === called(to))));
    check(`with the words of chapter 8: ${changed.map(({ says }) => says).join(", ") || "yes"}`, changed.length === 0);
    for (const count of counts.slice(0, -1).reverse()) {
      await undo(app, b);
      check(`one Undo takes back one press: ${live(b).length} things, then ${count}`, live(b).length === count);
    }
    check("and in the end the board is the learner's own", live(b).length === mine && isMine().length === 0 && frames(b).length === 0);
  });
};

/** An earlier stage has nothing to add to a later one. */
const backwards: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, ASK);
  await during(check, app, async () => {
    const sketch = await sketches();
    const b = await app.open(NEWS);
    const own = bodies(b).length;
    await putAt(app, b, 8);
    const [once, isSame] = [live(b).length, saying(b)];
    check(`stage 8 is there: ${bodies(b).length - own}`, bodies(b).length - own === sketch(8).pieces.length);
    check("the press at stage 8 has not solved stage 6", !(await isSolved(app, 6)) && (await isSolved(app, 8)));
    const before = await putAt(app, b, 6);
    check(`stage 6 after it says "${before}", and adds nothing: ${live(b).length - once} things, changed: ${isSame().join() || "none"}`, before === DONE && live(b).length === once && isSame().length === 0);
    check("its lines are in the document all the same", app.current() === STAGES[5] && app.field()!.value !== "");
    check("and stage 6 is solved by that press, but not stage 7", (await isSolved(app, 6)) && !(await isSolved(app, 7)));
    check(`the same stage again: "${await putAt(app, b, 8)}"`, live(b).length === once && isSame().length === 0);
    await undo(app, b);
    check(`the presses that added nothing are no steps: one Undo takes the design away: ${bodies(b).length - own}`, bodies(b).length === own && frames(b).length === 0);
    check("then no stage is solved", !(await isSolved(app, 6)) && !(await isSolved(app, 8)));
  });
};

/** What the learner did to the lesson's pieces stays, and a copy is their own. */
const moved: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, ASK);
  await during(check, app, async () => {
    const sketch = await sketches();
    const b = await app.open(NEWS);
    const own = bodies(b).length;
    await putAt(app, b, 6);
    const by = (name: string) => bodies(b).find((e) => labelOf(e) === name)!;
    const booking = by("Booking service");
    const [there] = frames(b);
    await alter(b, partsOf(b, booking), [90, 260]);
    b.bob.change(bobOf(booking)!.owner, { label: "My sales" });
    await b.hand.quiet(200);
    // The learner's own arrow, which a later chapter wants too, and words of their own on one of the lesson's.
    const words = live(b).find((e) => e.type === "text" && e.originalText === "free? write")!;
    b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => (e.id === words.id ? newElementWith(e as never, { text: "mine", originalText: "mine" } as never) : e)), captureUpdate: "IMMEDIATELY" });
    await b.hand.quiet(200);
    const isKept = saying(b);
    const calledBefore = new Map(live(b).map((e) => [e.id, e.type === "arrow" ? wordsOn(b, e) : (e.originalText ?? "")]));
    // What chapter 8 leads another way. That the arrows have followed the piece that was moved does not make them the learner's.
    const direct = arrows(b).filter((e) => ["take seat 4", "paid", "ticket, by mail"].includes(wordsOn(b, e))).map(({ id }) => id);
    const replaced = new Set(live(b).filter((e) => direct.includes(e.id) || direct.includes(e.containerId ?? "")).map(({ id }) => id));
    const [db, arrow] = [by("Tickets"), arrows(b).find(({ id }) => id === words.containerId)!];

    check(`stage 8 has something to add: "${await putAt(app, b, 8)}"`, bodies(b).length - own === sketch(8).pieces.length);
    const frame = frames(b)[0]!;
    const touched = isKept([frame.id, ...live(b).filter((e) => bobOf(e)?.owner === bobOf(frame)?.owner).map((e) => e.id)]);
    // The words that only the lesson has written follow it.
    const isLesson = (id: string) => replaced.has(id) || ["find, take"].includes(live(b).find((e) => e.id === id)?.originalText ?? "");
    check(`what was moved, renamed and written stays: changed: ${touched.filter((id) => !isLesson(id)).map((id) => calledBefore.get(id) || id).join() || "none"}`, touched.every(isLesson) && by("My sales")?.id === booking.id && wordsOn(b, arrow) === "mine");
    check(`one frame, larger than before, with all that is new: ${frames(b).length}`, frames(b).length === 1 && frame.id === there!.id && isIn(boxOf(there!), boxOf(frame)) && boxOf(frame).width * boxOf(frame).height > boxOf(there!).width * boxOf(there!).height);
    const called = (key: string) => (key === "booking" ? "My sales" : sketch(8).pieces.find((each) => each.key === key)!.name);
    check(`the new arrows join the moved piece, and none is there twice: ${notOnce(b, sketch(8), called).join(", ") || "yes"}`, notOnce(b, sketch(8), called).length === 0);
    check(`nothing lies on anything: ${lyingOn(b).join(" / ") || "nothing"}`, lyingOn(b).length === 0 && wrongIn(b).length === 0);

    check(`what chapter 8 leads another way is gone: ${direct.length}`, direct.length === 3 && !live(b).some(({ id }) => replaced.has(id)));

    // A copy is the learner's own: it does not stand for the piece, and nothing hangs on it.
    const copied = partsOf(b, db);
    await select(b, copied);
    app.page().document.querySelector<HTMLElement>(".excalidraw-container")!.focus();
    app.key("d", { metaKey: true });
    await b.hand.quiet(300);
    const copy = bodies(b).filter((e) => labelOf(e) === "Tickets" && e.id !== db.id);
    check(`there is a copy: ${copy.length}`, copy.length === 1);
    await select(b, copied);
    app.key("Delete");
    await b.hand.quiet(300);
    check(`the piece itself is gone: ${bodies(b).length - own}`, !live(b).some(({ id }) => id === db.id) && bodies(b).length - own === sketch(8).pieces.length);
    check(`it comes back beside its copy: "${await putAt(app, b, 8)}", ${bodies(b).length - own}`, bodies(b).length - own === sketch(8).pieces.length + 1 && bodies(b).filter((e) => labelOf(e) === "Tickets").length === 2 && frames(b).length === 1);
    check(`and nothing lies on anything: ${lyingOn(b).join(" / ") || "nothing"}`, lyingOn(b).length === 0);
  });
};

/** What was taken out of it comes back with the next press at a stage that has it. */
const erased: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, ASK);
  await during(check, app, async () => {
    const sketch = await sketches();
    const b = await app.open(NEWS);
    const own = bodies(b).length;
    await putAt(app, b, 6);
    const pay = bodies(b).find((e) => labelOf(e) === "Payment company")!;
    await select(b, partsOf(b, pay));
    app.page().document.querySelector<HTMLElement>(".excalidraw-container")!.focus();
    app.key("Delete");
    await b.hand.quiet(300);
    check(`one piece is gone, and its arrows: ${bodies(b).length - own}, ${arrows(b).map((e) => `${wordsOn(b, e)} ${e.startBinding?.elementId ? 1 : 0}${e.endBinding?.elementId ? 1 : 0}`).join()}`, bodies(b).length - own === sketch(6).pieces.length - 1);
    await putAt(app, b, 8);
    const called = (key: string) => sketch(8).pieces.find((each) => each.key === key)!.name;
    check(`it comes back with stage 8: ${bodies(b).slice(own).map(labelOf).join(", ")}`, bodies(b).slice(own).map(labelOf).sort().join(", ") === namesIn(sketch(8)) && frames(b).length === 1);
    check(`with its arrows: ${notOnce(b, sketch(8), called).join(", ") || "yes"}`, notOnce(b, sketch(8), called).length === 0 && lyingOn(b).length === 0 && wrongIn(b).length === 0);
    check(`and none that chapter 8 has not, nor one that leads nowhere: ${differing(b, sketch(8)).join(" / ") || "yes"}`, differing(b, sketch(8)).length === 0);
  });
};

/**
 * What a later chapter has no more goes with its press, where the learner has not touched it. `act` is what they did after stage 6;
 * `stays` are those arrows of chapter 6 that are theirs by it.
 */
const TAKE = "take seat 4";
const PAID = "paid";
const replaced: Scenario = async ({ check }) => {
  type Case = { did: string; act: (app: App, b: Bench, take: El) => Promise<unknown> | void; stays: number };
  const put = (b: Bench, id: string, to: object) => {
    b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => (e.id === id ? newElementWith(e as never, to as never) : e)), captureUpdate: "IMMEDIATELY" });
    return b.hand.quiet(200);
  };
  const cases: Case[] = [
    { did: "nothing", act: () => {}, stays: 0 },
    { did: "write other words on it", act: (_, b, take) => put(b, live(b).find((e) => e.type === "text" && e.containerId === take.id)!.id, { text: "mine", originalText: "mine" }), stays: 1 },
    { did: "colour it", act: (_, b, take) => put(b, take.id, { strokeColor: "#e03131" }), stays: 1 },
    { did: "choose the other look, and a light board", act: async (app, b) => {
      await app.press(app.button("Drawn"));
      await app.press(app.button("Light board"));
      await b.hand.quiet(300);
    }, stays: 0 },
    { did: "move one of its pieces, and then the frame with all that is in it", act: async (_, b, take) => {
      await alter(b, partsOf(b, live(b).find(({ id }) => id === take.startBinding?.elementId)!), [-30, 40]);
      const frame = boxOf(frames(b)[0]!);
      await alter(b, new Set(live(b).filter((e) => isIn(boxOf(e), frame) && e.type !== "arrow").map(({ id }) => id)), [300, 200]);
    }, stays: 0 },
  ];
  for (const { did, act, stays } of cases) {
    const app = await inApp(WIDE, ASK);
    await during(check, app, async () => {
      const sketch = await sketches();
      const b = await app.open(NEWS);
      await putAt(app, b, 6);
      const take = arrows(b).find((e) => wordsOn(b, e) === TAKE)!;
      await act(app, b, take);
      const [count, before] = [live(b).length, pairsOn(b)];
      await putAt(app, b, 8);
      const more = differing(b, sketch(8));
      const has = live(b).some(({ id }) => id === take.id);
      check(`after 6 the learner did this: ${did}. With 8 the arrow "${TAKE}" ${has ? "stays" : "goes"}; beside chapter 8: ${more.join(" / ") || "nothing"}`, has === stays > 0 && more.length === stays);
      check(`and nothing of it lies on anything: ${lyingOn(b).join(" / ")} ${wrongIn(b).join(" / ")}`, lyingOn(b).length === 0 && wrongIn(b).length === 0);
      const [now, isSame] = [live(b).length, saying(b)];
      check(`stage 6 changes nothing then, and stage 8 is there: ${[await putAt(app, b, 6), await putAt(app, b, 8)].join(", ")}`, live(b).length === now && isSame().length === 0 && pairsOn(b).filter((each) => each.endsWith(`: ${PAID}`)).length === 1);
      await undo(app, b);
      check(`one Undo brings back what went, and takes away what came: ${live(b).length} of ${count}`, live(b).length === count && pairsOn(b).join() === before.join());
    });
  }
};

/** A piece that a later chapter has no more goes too, with its arrows, where it is as the lesson has left it. By a lesson of its own: the real one keeps all of its pieces. */
const pieces: Scenario = async ({ fresh, check }) => {
  const add = (key: string, x: number, y: number, label: string, details: string[] = []) => ({ do: "add" as const, key, entry: "service", label, details, x, y, inside: null, outside: null, by: 0 });
  const join = (from: string, to: string, label = "") => ({ do: "connect" as const, from, to, label, later: false, by: 0 });
  const drawings = (stage: number) => {
    const [a, b] = [add("a", 0, 0, "Web server"), add("b", 700, 0, "Store")];
    if (stage === 6) return [a, b, add("old", 350, 0, "Old way"), join("a", "old"), join("old", "b", "saves")];
    if (stage === 7) return [a, b, add("old", 350, 0, "Old way, by another name", ["a list", "of two lines"]), join("a", "old", "asks"), join("old", "b", "saves")];
    return stage === 8 ? [a, b, add("new", 350, 260, "New way"), join("a", "new"), join("new", "b")] : [];
  };
  type Case = { did: string; act: (b: Bench, old: El) => unknown; stays: boolean };
  const cases: Case[] = [
    { did: "nothing", act: () => {}, stays: false },
    { did: "drag the frame", act: async (b) => {
      const { ...frame } = frames(b)[0]!; // Excalidraw changes what it drags in place
      const from = [frame.x + frame.width / 2 + 200, frame.y + frame.height - 20] as const;
      await b.hand.click([from[0], from[1] + 80]);
      await b.hand.click(from);
      await b.hand.drag(from, [from[0] + 60, from[1] + 90]);
      check(`the frame was dragged by ${Math.round(frames(b)[0]!.x - frame.x)}`, Math.abs(frames(b)[0]!.x - frame.x - 60) < 12);
    }, stays: false },
    { did: "turn to the other look and a light board", act: (b) => (b.bob.show("drawn"), b.bob.look("light")), stays: false },
    { did: "drag the piece", act: (b, old) => b.hand.drag([old.x + 30, old.y + 30], [old.x + 50, old.y + 130]), stays: true },
    { did: "rename it", act: (b, old) => b.bob.change(bobOf(old)!.owner, { label: "Mine" }), stays: true },
    { did: "join it to a piece of their own", act: (b, old) => {
      const own = bodies(b).find((e) => labelOf(e) === "Own")!;
      const arrow = make([{ id: "mine", type: "arrow", x: own.x, y: own.y, width: 100, height: 100, points: [[0, 0], [100, 100]], start: { id: own.id }, end: { id: old.id } }]).map((e) => ({ ...e, startBinding: { elementId: own.id, focus: 0, gap: 4 }, endBinding: { elementId: old.id, focus: 0, gap: 4 } }));
      b.editor.updateScene({ elements: [...b.editor.getSceneElementsIncludingDeleted(), ...arrow] as never, captureUpdate: "IMMEDIATELY" });
    }, stays: true },
  ];
  for (const { did, act, stays } of cases) {
    const b = await fresh("");
    b.bob.place({ piece: "service", label: "Own" }, null);
    await b.hand.quiet();
    for (const stage of [6, 7]) {
      b.bob.drawAnswer(stage, drawings);
      await b.hand.quiet(200);
    }
    b.editor.scrollToContent(undefined, { fitToViewport: true, viewportZoomFactor: 0.7, animate: false } as never);
    await b.hand.quiet(100);
    const old = bodies(b).find((e) => bobOf(e)?.role === "body" && labelOf(e).startsWith("Old way"))!;
    await act(b, old);
    await b.hand.quiet(300);
    const count = live(b).length;
    const isDone = b.bob.drawAnswer(8, drawings);
    await b.hand.quiet(300);
    const has = live(b).some(({ id }) => id === old.id);
    check(`the learner did this: ${did}. The piece ${has ? "stays" : "goes"}: ${bodies(b).map(labelOf).join(", ")}`, isDone && has === stays && bodies(b).length === (stays ? 5 : 4));
    check(`no arrow leads nowhere, and all is whole: ${pairsOn(b).join(" / ")} ${b.wrong().join("; ")}`, pairsOn(b).length === (did.startsWith("join") ? 3 : 2) && !pairsOn(b).some((each) => each.includes("nothing")) && b.wrong().length === 0);
    check("then stage 8 is there", b.bob.isDrawn(8, drawings) && b.bob.isDrawn(6, drawings));
    await b.hand.undo();
    await b.hand.quiet(200);
    check(`one Undo brings all of it back: ${live(b).length} of ${count}`, live(b).length === count && live(b).some(({ id }) => id === old.id));
  }
};

/** The lesson can be opened while the board is not ready, but then nothing can be put there. */
const notReady: Scenario = async ({ check }) => {
  const NOT = "Your board is not ready.";
  const buttonOf = (app: App) => app.all(".lesson .chapter-bar .btn").find((each) => each.textContent === PUT || each.textContent === DONE) as HTMLButtonElement;
  /** Holds a command back until it is let go. */
  const gate = () => {
    const at = { isShut: false, open: () => {} };
    const pass = async () => {
      if (at.isShut) await new Promise<void>((done) => (at.open = done));
    };
    return { at, pass };
  };
  const isOff = (app: App) => buttonOf(app).disabled && buttonOf(app).title === NOT;

  // Loaded for the first time.
  const loading = gate();
  loading.at.isShut = true;
  const first = await inApp(WIDE, ASK, (own) => ({ board: async (ask) => (await loading.pass(), own.board(ask)) }));
  await during(check, first, async () => {
    const opened = first.open(NEWS);
    await until("button", () => first.all("button").some((each) => each.textContent === "Solve This Stage"));
    await openAt(first, 6);
    check(`while the board is loaded: "${buttonOf(first).title}"`, isOff(first));
    loading.at.isShut = false;
    loading.at.open();
    const b = await opened;
    await until("button that is on", () => !buttonOf(first).disabled);
    await first.press(buttonOf(first));
    await b.hand.quiet(300);
    check(`then it can be put there: ${bodies(b).length}`, bodies(b).length > 0);
  });

  // Loaded anew, and left.
  const [again, saving] = [gate(), gate()];
  const app = await inApp(WIDE, ASK, (own) => ({
    board: async (ask) => (await again.pass(), own.board(ask)),
    save_board: async (ask) => (await saving.pass(), own.save_board(ask)),
  }));
  await during(check, app, async () => {
    await write(app, app.id, stored([box("base", 60, 60)]));
    const b = await app.open(NEWS);
    await openAt(app, 6);
    check("on a board that is ready it is on", !buttonOf(app).disabled);
    await app.press(app.button("Back to my drawing"));
    saving.at.isShut = true;
    await alter(b, new Set(["base"]), [40, 0]);
    await app.press(app.button("Boards"));
    await openAt(app, 6);
    check(`while the board is left: "${buttonOf(app).title}"`, isOff(app));
    const count = live(b).length;
    buttonOf(app).click();
    await wait(200);
    check("a press does nothing then", live(b).length === count && app.find(".over-board") !== null);
    saving.at.isShut = false;
    saving.at.open();
    await until("the list of boards", () => app.isHome());
  });
};

/** A board on which nothing is the learner's. And one from before this version, where such a design had no frame. */
const alone: Scenario = async ({ check }) => {
  for (const isAmong of [false, true]) {
    const app = await inApp(WIDE, ASK.replace(NEWS_ID, "chat-system"));
    await during(check, app, async () => {
      const sketch = await sketches();
      const b = await openEmpty(app);
      for (const stage of [6, 7]) await putAt(app, b, stage);
      const [first] = frames(b);
      check(`stages 6 and 7 on an empty board: ${bodies(b).length} pieces, ${frames(b).length} frame, "${first && labelOf(first)}"`, bodies(b).length === sketch(7).pieces.length && frames(b).length === 1 && labelOf(first!) === FRAME && bodies(b).every((e) => isIn(boxOf(e), boxOf(first!))) && lyingOn(b).length === 0);
      const ofFrame = bobOf(first!)!.owner;
      const rest = b.editor.getSceneElementsIncludingDeleted().filter((e) => bobOf(e)?.owner !== ofFrame);
      const [left, right] = [Math.min(...bodies(b).map((e) => e.x)), Math.max(...bodies(b).map((e) => e.x + e.width))];
      const [top, bottom] = [Math.min(...bodies(b).map((e) => e.y)), Math.max(...bodies(b).map((e) => e.y + e.height))];
      const at = isAmong ? { x: (left + right) / 2 - 20, y: (top + bottom) / 2 + 60 } : { x: right + 500, y: top };
      b.editor.updateScene({ elements: [...rest, ...make([{ id: "own", type: "rectangle", ...at, width: 40, height: 40 }])], captureUpdate: "IMMEDIATELY" });
      await b.hand.quiet(200);
      check(`without its frame it is a board from before: ${frames(b).length} frames`, frames(b).length === 0);
      const isKept = saying(b);
      await putAt(app, b, 8);
      const own = live(b).find(({ id }) => id === "own")!;
      const [frame] = frames(b);
      const inside = bodies(b).filter((e) => frame && isIn(boxOf(e), boxOf(frame))).length;
      check(`with a box of the learner's ${isAmong ? "among them" : "beside them"} stage 8 makes one frame, around ${inside} of ${bodies(b).length}`, frames(b).length === 1 && bodies(b).length === sketch(8).pieces.length && (isAmong ? inside >= sketch(8).pieces.length - sketch(7).pieces.length : inside === bodies(b).length));
      check(`and the box is not in it, nor under anything: ${isKept().includes("own")}`, !isKept().includes("own") && !meets(boxOf(own), boxOf(frame!)) && lyingOn(b).length === 0 && wrongIn(b).length === 0);
    });
  }
};

const ROOM_FOR = /10,000 characters/;
/** Words that do not fit change nothing at all, and a line says why. */
const tooLong: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, ASK);
  await during(check, app, async () => {
    const b = await app.open(NEWS);
    await app.press(app.field()!);
    const long = "x".repeat(9_950);
    app.page().document.execCommand("insertText", false, long);
    await until("saved answer", () => app.state().startsWith("Saved"));
    const [count, isSame] = [live(b).length, saying(b)];
    await putAt(app, b, 6);
    check(`nothing is added to what is nearly full: ${app.field()!.value.length} characters, ${live(b).length - count} things`, app.field()!.value === long && live(b).length === count && isSame().length === 0 && app.find(".over-board") === null);
    check(`a line says why: "${app.line()}"`, ROOM_FOR.test(app.line()) && /Nothing was added/.test(app.line()) && app.find(".line")?.getAttribute("role") === "alert");
    check(`the learner can make it shorter: ${app.focused()?.tagName}`, app.focused() === app.field() && app.state().startsWith("Saved"));
    check("the stage is not solved by it", !(await isSolved(app, 6)));
    app.field()!.focus();
    app.page().document.execCommand("selectAll");
    app.page().document.execCommand("insertText", false, "Short");
    await putAt(app, b, 6);
    check(`then it goes, and the line is gone: "${app.line()}"`, app.field()!.value.startsWith("Short\n- ") && live(b).length > count && app.line() === "");
  });
};

/** After each of the ways on something has the focus that a key can go to, whatever shows. */
const focused: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, ASK.replace("claude=none", "claude=plan"));
  await during(check, app, async () => {
    const b = await app.open(NEWS);
    await putAt(app, b, 6);
    for (const view of ["Both", "Document", "Canvas"]) {
      await app.stage(STAGES[5]!);
      await app.view(view);
      await app.press(app.button("Solve This Stage"));
      await app.press(app.button(`Go to stage 7: ${STAGES[6]}`, ".before-lesson"));
      const at = app.focused();
      check(`"Go to stage 7" in the view ${view}: the focus is on ${at?.getAttribute("aria-label") ?? at?.textContent ?? at?.tagName}`, app.current() === STAGES[6] && (view === "Canvas" ? at === app.button("Solve This Stage") : at === app.field()));
    }
    for (const isOpen of [false, true]) {
      await app.stage(STAGES[5]!);
      if ((app.find(".chat") !== null) !== isOpen) await app.press(app.button("Chat", ".bar"));
      if (isOpen) await canAsk(app);
      const count = sent(app);
      await app.press(app.button("Solve This Stage"));
      await app.press(app.button("Show another way", ".before-lesson"));
      await until("request", () => sent(app) === count + 1);
      await wait(100);
      check(`"Show another way" with the chat ${isOpen ? "open" : "closed"}: the focus is on ${app.focused()?.getAttribute("aria-label") ?? app.focused()?.tagName}`, app.focused() === chatBox(app));
      await app.press(app.button("Stop", ".chat"));
      await until("end", () => !app.find('.chat [aria-live="off"]'));
    }
  });

  // The question in the chat has the same way on.
  const other = await inApp(WIDE, "attempt=6");
  await during(check, other, async () => {
    await other.open(NEWS);
    await canAsk(other);
    await other.view("Canvas");
    await other.press(other.button("Solve This Stage"));
    await other.press(other.button("Skip the guess", ".chat"));
    await until("answer", () => other.find('.chat [aria-live="off"]'));
    for (let n = 0; n < 60 && other.find('.chat [aria-live="off"]'); n++) await wait(250);
    await other.press(other.button("Solve This Stage"));
    await other.press(other.button(`Go to stage 7: ${STAGES[6]}`, ".chat"));
    check(`and so in the chat: the focus is on ${other.focused()?.textContent?.slice(0, 40) || other.focused()?.tagName}`, other.current() === STAGES[6] && other.focused() === other.button("Solve This Stage"));
  });
};

/** While another screen has changed the board, or nothing can be saved, the answer is on the screen as all that the learner does, and nothing is lost. */
const unsaved: Scenario = async ({ check }) => {
  const mine = () => stored([box("base", 60, 60)]);
  const theirs = () => stored([box("base", 60, 60), box("theirs", 260, 60)]);
  const has = (b: Bench, id: string) => live(b).some((e) => e.id === id);
  const inLibrary = async (app: App) => (JSON.parse((await app.commands.board({ id: app.id })).scene) as { elements: El[] }).elements.filter((e) => !e.isDeleted);
  for (const answer of ["Load theirs", "Keep mine"]) {
    const library = keeping();
    const app = await inApp(WIDE, ASK, library.change);
    await during(check, app, async () => {
      const sketch = await sketches();
      await write(app, app.id, mine());
      let b = await app.open(NEWS);
      await app.press(app.field()!);
      await app.type("My words");
      await write(app, app.id, theirs());
      await alter(b, new Set(["base"]), [40, 0]);
      await until("conflict", () => isAsked(app));
      await putAt(app, b, 6);
      const lines = app.field()!.value;
      check(`${answer}: in a conflict the drawing comes, and BOB still asks which board to keep: ${bodies(b).length}`, bodies(b).length === sketch(6).pieces.length && has(b, "base") && isAsked(app));
      check("the board of the other screen is as it was", (await inLibrary(app)).some(({ id }) => id === "theirs") && !(await inLibrary(app)).some((e) => roleOf(e) === "body"));
      await until("saved words", async () => (await app.kept()).answers[5]!.text === lines);
      check(`the document has both, and is saved by itself: ${lines.length} characters`, lines.startsWith("My words\n- "));
      await app.press(app.button(answer));
      if (answer === "Load theirs") {
        b = await next(app, b);
        check("theirs shows, and the words are still there", has(b, "theirs") && bodies(b).length === 0 && app.field()!.value === lines);
        check("the stage is not solved on that board, so the lesson can be put there too", !(await isSolved(app, 6)));
        await until("line", () => app.find(".aside"));
        await app.press(app.button("Bring it back"));
        b = await next(app, b);
      }
      await until("saved board", () => app.state().startsWith("Saved"));
      check(`the learner's drawing is there with the lesson's: ${bodies(b).length}, ${frames(b).length}`, has(b, "base") && bodies(b).length === sketch(6).pieces.length && frames(b).length === 1 && app.field()!.value === lines);
      check("and the library has it", (await inLibrary(app)).filter((e) => roleOf(e) === "body").length === sketch(6).pieces.length);
    });
  }

  let isFull = false;
  const library = keeping();
  const app = await inApp(WIDE, ASK, (own) => ({
    ...library.change(own),
    save_answer: (ask) => {
      if (isFull) throw "The disk is full.";
      return own.save_answer(ask);
    },
  }));
  await during(check, app, async () => {
    const sketch = await sketches();
    await write(app, app.id, mine());
    const b = await app.open(NEWS);
    isFull = true;
    library.at.full = "The disk is full.";
    await putAt(app, b, 6);
    const lines = app.field()!.value;
    await until("word that it is not saved", () => !app.state().startsWith("Saved"));
    await wait(1500);
    check(`when nothing can be saved all of it is on the screen, and BOB says so: "${app.state()}"`, bodies(b).length === sketch(6).pieces.length && has(b, "base") && lines.startsWith("- ") && !app.state().startsWith("Saved"));
    await app.press(app.button("Boards"));
    check(`the board is not left without a question: ${app.question()?.textContent?.slice(0, 60)}`, app.question() !== null && !app.isHome());
    isFull = false;
    library.at.full = "";
    for (let n = 0; n < 120 && !app.state().startsWith("Saved"); n++) await wait(250);
    check(`once it can, all of it is saved: "${app.state()}"`, app.state().startsWith("Saved") && (await app.kept()).answers[5]!.text === lines && (await inLibrary(app)).filter((e) => roleOf(e) === "body").length === sketch(6).pieces.length);
  });
};

export const GROWING: Readonly<Record<string, Scenario>> = { putorder: inOrder, putback: backwards, putmoved: moved, puterased: erased, putreplaced: replaced, putpieces: pieces, putnotready: notReady, putalone: alone, putlong: tooLong, putfocus: focused, putunsaved: unsaved };
