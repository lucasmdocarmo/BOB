// The notes of the written stages on the canvas: where they stand, what the learner may do with them, and when they come. The first
// parts ask the board itself for a note, the others go through the whole app, as in challenge.ts.
import { CaptureUpdateAction, newElementWith } from "../canvas/editor.ts";
import { NOTE, noteText } from "../challenge/notes.ts";
import { boxOf, noteOf, type Box, type El } from "../pieces/bob.ts";
import { LOOKS } from "../pieces/look.ts";
import { AGAIN } from "../board/useNotes.ts";
import { during, inApp, inTurn, until, type App } from "./challenge.ts";
import { twelve } from "./drawn.ts";
import { WIDE, answered, canAsk, change, openEmpty, sent } from "./finish.ts";
import { wait } from "./hand.ts";
import { live, picture, stored, type Bench, type Scenario } from "./scenarios.ts";

const LIGHT = LOOKS.light.canvas;
const SAID = "Functional: read the newest posts\nNon-functional: a page within 200 ms\n- 10 million readers a day";
const LONG = Array.from({ length: 8 }, (_, n) => `- a rather long line of an answer, number ${n + 1}`).join("\n");

const notes = (b: Bench) => live(b).filter((e) => noteOf(e) !== undefined);
const note = (b: Bench, stage: number): El | undefined => notes(b).find((e) => noteOf(e) === stage);
const words = (b: Bench, of: El | undefined): El | undefined => live(b).find((e) => e.type === "text" && of !== undefined && e.containerId === of.id);
const saysIn = (b: Bench, stage: number) => words(b, note(b, stage))?.originalText ?? "nothing";
const place = (e: El | undefined) => (e ? [e.x, e.y, e.width, e.height].map(Math.round).join() : "none");
const touch = (a: Omit<Box, "id">, b: Omit<Box, "id">) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const middle = (e: El): readonly [number, number] => [e.x + e.width / 2, e.y + e.height / 2];
/** What the learner has in hand: what is selected, where the board stands, the tool and the focus. */
const inHand = ({ editor }: Bench) => {
  const { selectedElementIds, scrollX, scrollY, zoom, activeTool } = editor.getAppState();
  return JSON.stringify([Object.keys(selectedElementIds).sort(), scrollX, scrollY, zoom.value, activeTool.type]);
};
const isWhole = (b: Bench) => notes(b).every((each) => {
  const its = words(b, each);
  return its !== undefined && its.x >= each.x && its.x + its.width <= each.x + each.width + 0.5 && its.y >= each.y && its.y + its.height <= each.y + each.height + 0.5;
});
const design = (b: Bench) => JSON.stringify({ ...b.bob.design(), selected: [] });

/** Five notes beside a drawing, in an order that nobody would answer in. */
const column: Scenario = async ({ fresh, check }) => {
  const b = await fresh(stored(twelve(), LIGHT));
  const [drawn, before, hand, was] = [live(b).map(boxOf), design(b), inHand(b), picture(b)];
  const focus = document.activeElement;
  for (const stage of [3, 1, 9, 4, 2]) {
    const saved = b.changes();
    check(`the note of stage ${stage} is taken`, b.bob.note(stage, noteText(stage, stage % 2 ? SAID : LONG)));
    await b.hand.quiet();
    check(`it is one change to save: ${b.changes() - saved}`, b.changes() - saved === 1);
  }
  const all = [...notes(b)].sort((one, two) => one.y - two.y);
  check(`five notes in one column, by number: ${all.map((e) => `${noteOf(e)} at ${place(e)}`).join(" / ")}`, all.map(noteOf).join() === "1,2,3,4,9" && new Set(all.map(({ x }) => x)).size === 1);
  check("left of the drawing, and touching nothing", all.every((e, n) => all.every((other, m) => n === m || !touch(e, other)) && drawn.every((box) => e.x + e.width <= box.x)));
  check(`each has the stage's name as its first line: "${words(b, all[1])?.text?.split("\n")[0]}"`, all.every((e) => words(b, e)!.text!.startsWith(`Stage ${noteOf(e)}: `)) && isWhole(b));
  check("nothing is selected by them, the board has not moved, and the focus is where it was", inHand(b) === hand && document.activeElement === focus);
  check("Claude is told of the same design", design(b) === before);
  check(`the rules find nothing wrong: ${b.wrong().join("; ") || "whole"}`, b.wrong().length === 0);

  const [saved, seen] = [b.changes(), picture(b)];
  check("the same words again are no change", b.bob.note(1, noteText(1, SAID)) && (await b.hand.quiet(), b.changes() === saved && picture(b) === seen));
  await b.hand.undo();
  await b.hand.quiet();
  check(`one undo takes the last note away, and the room that was made for it: ${notes(b).length}`, notes(b).length === 4 && note(b, 2) === undefined);
  await b.hand.redo();
  await b.hand.quiet();
  check("one redo brings it back", picture(b) === seen);
  for (let n = 0; n < 5; n++) await b.hand.undo();
  await b.hand.quiet();
  check("five undos leave the board as it was", picture(b) === was);
  check("stages 5 to 8 get none, nor does a stage with no words", [5, 6, 7, 8].every((stage) => !b.bob.note(stage, "Words")) && !b.bob.note(1, "") && notes(b).length === 0);
};

/** What the learner does with one. */
const handled: Scenario = async ({ fresh, check }) => {
  const b = await fresh(stored(twelve(), LIGHT));
  b.bob.note(1, noteText(1, SAID));
  await b.hand.quiet();
  // To where a hand reaches it.
  // A copy: Excalidraw changes what is dragged in place.
  const first = { ...note(b, 1)! };
  b.editor.updateScene({ appState: { scrollX: 300 - first.x, scrollY: 200 - first.y } });
  await b.hand.quiet();
  await b.hand.drag(middle(first), [first.x + 100, first.y + 260]);
  await b.hand.quiet();
  const moved = place(note(b, 1));
  check(`a drag moves it with its words: ${place(first)}, then ${moved}`, moved !== place(first) && isWhole(b));
  b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => (e.id === first.id ? newElementWith(e, { backgroundColor: "#a5d8ff", strokeColor: "#1971c2" }) : e)), captureUpdate: CaptureUpdateAction.IMMEDIATELY });
  await b.hand.quiet();
  const seen = picture(b);
  const second = noteText(1, `${SAID}\n- one more line`);
  check("a second result is taken", b.bob.note(1, second));
  await b.hand.quiet();
  const now = note(b, 1)!;
  check(`it has the new words in the old place and colours: ${place(now)}, ${now.backgroundColor}`, notes(b).length === 1 && now.id === first.id && saysIn(b, 1) === second && [now.x, now.y, now.width].map(Math.round).join() === moved.split(",").slice(0, 3).join() && now.backgroundColor === "#a5d8ff" && now.strokeColor === "#1971c2" && isWhole(b));
  await b.hand.undo();
  await b.hand.quiet();
  check("one undo takes the new words away, and nothing else", picture(b) === seen);

  // Its words, by a double click.
  await b.hand.doubleClick(middle(note(b, 1)!));
  await b.hand.quiet();
  const editor = document.querySelector<HTMLTextAreaElement>(".excalidraw-textEditorContainer textarea");
  check("a double click opens its words", editor !== null);
  if (editor) {
    check("while they are written in a result waits", !b.bob.note(1, second) && document.activeElement === editor);
    await b.hand.fill("My own words");
    editor.blur();
    await b.hand.quiet();
  }
  check(`they are the learner's now: "${saysIn(b, 1)}"`, saysIn(b, 1) === "My own words" && note(b, 1) !== undefined);
  b.bob.note(1, second);
  await b.hand.quiet();
  check("the next result replaces them all the same", saysIn(b, 1) === second);

  // Copies.
  const count = () => live(b).filter((e) => e.type === "text" && e.originalText === second).length;
  await b.hand.click(middle(note(b, 1)!));
  await b.hand.key("d", { metaKey: true });
  await b.hand.quiet();
  check(`a duplicate is the learner's own text: ${count()} with these words, ${notes(b).length} note`, count() === 2 && notes(b).length === 1 && note(b, 1)!.id === first.id);
  await b.hand.key("Delete");
  await b.hand.quiet();
  await b.hand.click(middle(note(b, 1)!));
  await b.hand.copy();
  await b.hand.paste([first.x + 300, first.y + 450]);
  await b.hand.quiet();
  check(`so is a pasted one: ${count()}, ${notes(b).length}`, count() === 2 && notes(b).length === 1 && note(b, 1)!.id === first.id);
  await b.hand.undo();
  await b.hand.quiet();
  const at = middle(note(b, 1)!);
  await b.hand.drag(at, [at[0] + 40, at[1] + 330], { altKey: true });
  await b.hand.quiet();
  check(`and one that is dragged off with Alt: ${count()}, ${notes(b).length}`, count() === 2 && notes(b).length === 1);
  b.bob.note(1, noteText(1, "Third"));
  await b.hand.quiet();
  check("the next result goes into the note alone", count() === 1 && saysIn(b, 1) === noteText(1, "Third"));

  // Gone, and back.
  await b.hand.click(middle(note(b, 1)!));
  await b.hand.key("Delete");
  await b.hand.quiet();
  await wait(700);
  check(`deleted it stays away: ${notes(b).length}`, notes(b).length === 0);
  b.bob.note(1, noteText(1, "Fourth"));
  await b.hand.quiet();
  check("until the next result", notes(b).length === 1 && saysIn(b, 1) === noteText(1, "Fourth") && isWhole(b));
  check(`and all is whole: ${b.wrong().join("; ") || "yes"}`, b.wrong().length === 0);
};

/** While the learner is at something the board is left alone, and the looks of a board are a note's too. */
const waiting: Scenario = async ({ fresh, check }) => {
  const b = await fresh(stored(twelve(), LIGHT));
  const spot = [-200, -200] as const;
  b.editor.updateScene({ appState: { scrollX: 500, scrollY: 400 } });
  await b.hand.quiet();
  await b.hand.key("r");
  const taken: boolean[] = [];
  await b.hand.drag(spot, [-120, -140], {}, () => void taken.push(b.bob.note(1, noteText(1, SAID))));
  await b.hand.quiet();
  check(`in the middle of a stroke a note waits: ${taken.join()}`, taken.length > 0 && taken.every((each) => !each) && notes(b).length === 0);
  check("and comes after it", b.bob.note(1, noteText(1, SAID)));
  await b.hand.quiet();
  await b.hand.undo();
  await b.hand.quiet();
  check("the undo of the note leaves what was drawn just before", notes(b).length === 0 && live(b).some((e) => Math.round(e.x) === -200 && Math.round(e.y) === -200));

  for (const stage of [1, 2, 3]) b.bob.note(stage, noteText(stage, LONG));
  await b.hand.quiet();
  const places = notes(b).map(place).join(" / ");
  const [before, saved] = [picture(b), b.changes()];
  const fonts = () => [...new Set(notes(b).map((e) => `${words(b, e)!.fontFamily} ${e.roughness} ${words(b, e)!.strokeColor}`))].join(", ");
  const drawn = fonts();
  b.bob.show("icon");
  await b.hand.quiet();
  const all = notes(b);
  check(`with icons it has their letters and straight lines: ${fonts()}, before ${drawn}`, fonts() === `2 0 ${LOOKS.light.ink}` && isWhole(b) && all.every((one) => all.every((other) => one === other || !touch(one, other))));
  b.bob.show("drawn");
  await b.hand.quiet();
  check(`drawn again it is whole, with none on another: ${notes(b).map(place).join(" / ")}, before ${places}`, fonts() === drawn && isWhole(b) && notes(b).every((one) => notes(b).every((other) => one === other || !touch(one, other))));
  await b.hand.undo();
  await b.hand.undo();
  await b.hand.quiet();
  check(`two undos bring the first look back: ${b.changes() - saved} changes`, picture(b) === before);
  b.bob.look("dark");
  await b.hand.quiet();
  check(`on a dark board its words are light: ${fonts()}`, fonts() === `8 2 ${LOOKS.dark.ink}`);
  b.bob.note(4, noteText(4, SAID));
  await b.hand.quiet();
  check(`and so are those of a new one: ${words(b, note(b, 4))?.strokeColor}`, words(b, note(b, 4))?.strokeColor === LOOKS.dark.ink && b.wrong().length === 0);
};

/** A board with notes alone counts as empty: a design is drawn on it, beside them. */
const alone: Scenario = async ({ fresh, check }) => {
  const b = await fresh("");
  b.bob.note(1, noteText(1, SAID));
  b.bob.note(2, noteText(2, LONG));
  await b.hand.quiet();
  check(`with two notes the board is still empty for a design: ${notes(b).length}`, notes(b).length === 2 && b.bob.isEmpty());
  const add = (key: string, x: number, by: number) => ({ do: "add" as const, key, entry: "service", label: `Service ${key}`, x, y: 0, inside: null, outside: null, by });
  const isDone = b.bob.drawAnswer(6, () => [add("a", 0, 0), add("b", 260, 1), { do: "connect", from: "a", to: "b", label: "reads", later: false, by: 2 }]);
  await b.hand.quiet();
  const design = live(b).filter((e) => noteOf(e) === undefined && !notes(b).some(({ id }) => id === e.containerId));
  const right = Math.max(...notes(b).map((e) => e.x + e.width));
  check(`the design is drawn right of the notes: from ${Math.round(Math.min(...design.map((e) => boxOf(e).x)))}, they end at ${right}`, isDone && design.length > 5 && design.every((e) => boxOf(e).x >= right) && !b.bob.isEmpty());
  check(`and all is whole: ${b.wrong().join("; ") || "yes"}`, b.wrong().length === 0);
};

const showsWhole = (app: App, b: Bench, stage: number): boolean => {
  const { scrollX, scrollY, zoom } = b.editor.getAppState();
  const [canvas, tools, e] = [app.find(".canvas")!.getBoundingClientRect(), app.find(".App-toolbar")!.getBoundingClientRect(), note(b, stage)];
  if (!e) return false;
  const [left, top] = [canvas.left + (e.x + scrollX) * zoom.value, canvas.top + (e.y + scrollY) * zoom.value];
  const [right, bottom] = [left + e.width * zoom.value, top + e.height * zoom.value];
  const over = app.all(".HintViewer, .chat, .document, .workspace > .palette, .foot, .App-menu__left").filter((each) => app.page().getComputedStyle(each).visibility === "visible").map((each) => each.getBoundingClientRect());
  return zoom.value === 1 && left >= canvas.left && right <= canvas.right && top >= tools.bottom && bottom <= canvas.bottom && over.every((each) => right <= each.left || left >= each.right || bottom <= each.top || top >= each.bottom);
};
const submit = (app: App) => app.press(app.button("Submit Answer"));
const saves = (app: App) => app.asked.filter((name) => name === "save_board").length;

/** A verdict on what was written, on a board that nobody has drawn on. */
const judged: Scenario = async ({ check }) => {
  const app = await inApp({ width: 1320, height: 840 }, "attempt=1");
  await during(check, app, async () => {
    const b = await openEmpty(app);
    await canAsk(app);
    await app.stage("Requirements");
    await app.press(app.field()!);
    await app.type("People read the newest posts");
    const hand = inHand(b);
    await submit(app);
    check("before the verdict there is no note", notes(b).length === 0);
    await answered(app);
    await until("note", () => note(b, 1));
    await b.hand.quiet();
    check(`with the verdict its words are on the canvas: ${JSON.stringify(saysIn(b, 1))}`, saysIn(b, 1) === "Stage 1: Requirements\nPeople read the newest posts" && notes(b).length === 1);
    check(`it shows whole at once, at 100%: ${place(note(b, 1))}, ${app.span(".canvas")}`, showsWhole(app, b, 1));
    check("the board has not moved, and the learner writes on in the document", inHand(b) === hand && app.focused() === app.field());
    await app.type(" first");
    check(`with the next letter too: "${app.field()!.value}"`, app.field()!.value === "People read the newest posts first");
    await until("saved", () => app.state().startsWith("Saved"));
    const saved = saves(app);
    await wait(1500);
    check(`it is saved, and not again and again: ${saved}, ${saves(app)}`, saved >= 1 && saves(app) === saved);

    // Where the drawing does not show.
    await app.view("Document");
    await submit(app);
    await answered(app);
    await until("new words", () => saysIn(b, 1).endsWith("first"));
    check("in the Document view the learner stays in the field", app.focused() === app.field());
    await app.stage("Core Entities");
    await app.press(app.field()!);
    await app.type("Post, Reader");
    await submit(app);
    await answered(app);
    await app.view("Both");
    await until("second note", () => note(b, 3));
    check(`both are there when they look: ${notes(b).map(noteOf).join()}`, notes(b).length === 2 && note(b, 3)!.y > note(b, 1)!.y && showsWhole(app, b, 1));

    // A stage that is drawn.
    await app.stage("Data Flow");
    await app.press(app.field()!);
    await app.type("Write, then read");
    await submit(app);
    await answered(app);
    await wait(500);
    check(`a verdict on a stage that is drawn makes none: ${notes(b).map(noteOf).join()}, ${sent(app)} asked`, notes(b).length === 2 && sent(app) === 4);

    // Deleted, and the board opened again.
    const its = [note(b, 1)!.id, words(b, note(b, 1))!.id];
    b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => (its.includes(e.id) ? newElementWith(e, { isDeleted: true }) : e)), captureUpdate: CaptureUpdateAction.IMMEDIATELY });
    await b.hand.quiet();
    await app.press(app.button("Boards"));
    await until("list", app.isHome);
    const again = await app.open("Chat system");
    await wait(900);
    check(`a note that was deleted does not come back by opening the board: ${notes(again).map(noteOf).join()}`, notes(again).map(noteOf).join() === "3");
    await app.start();
    const anew = await app.open("Chat system");
    const before = saves(app);
    await wait(1500);
    check(`nor after a new start, and nothing is saved by that: ${notes(anew).map(noteOf).join()}, ${saves(app) - before}`, notes(anew).map(noteOf).join() === "3" && saves(app) === before);

    // As a board from before there were notes: results in its chat, and nothing remembered on the device.
    app.page().localStorage.removeItem("bob.noted");
    await app.start();
    const old = await app.open("Chat system");
    const untouched = saves(app);
    await wait(1500);
    check(`BOB draws nothing by itself on a board from before: ${notes(old).map(noteOf).join()}, ${saves(app) - untouched} saves`, notes(old).map(noteOf).join() === "3" && saves(app) === untouched);
    await canAsk(app);
    await app.stage("Requirements");
    await change(app, " and first");
    await submit(app);
    await answered(app);
    await until("next note", () => note(old, 1));
    check("its next result has a note", notes(old).length === 2 && saysIn(old, 1).endsWith("first"));
  });
};

/** Writes an answer for the first stage of the empty board, and leaves the caret in it. */
const writeFirst = async (app: App, words: string) => {
  await canAsk(app);
  await app.stage("Requirements");
  await app.press(app.field()!);
  await app.type(words);
};
/** From where to where a stroke goes in the free part of the canvas. */
const stroke = (b: Bench) => {
  const { scrollX, scrollY } = b.editor.getAppState();
  return [[260 - scrollX, 420 - scrollY], [360 - scrollX, 480 - scrollY]] as const;
};

/** A result that comes while the learner draws has its note when they stop. */
const drawing: Scenario = async ({ check }) => {
  const app = await inApp({ width: 1320, height: 840 }, "attempt=1");
  await during(check, app, async () => {
    const b = await openEmpty(app);
    await writeFirst(app, "Drawn meanwhile");
    await submit(app);
    app.find(".excalidraw-container")!.focus();
    await b.hand.key("r");
    await b.hand.drag(...stroke(b), {}, async () => {
      await answered(app);
      await wait(900);
      check(`while the stroke is held there is no note: ${notes(b).length}`, notes(b).length === 0 && b.editor.getAppState().newElement !== null);
    });
    await until("note after the stroke", () => note(b, 1));
    await b.hand.quiet();
    const shape = () => live(b).filter((e) => e.type === "rectangle" && noteOf(e) === undefined);
    check(`it comes when they stop, and the stroke is whole: ${place(shape()[0])}`, notes(b).length === 1 && shape().length === 1 && shape()[0]!.width === 100);
    await until("saved", () => app.state().startsWith("Saved"));
    const [saved, seen] = [saves(app), picture(b)];
    await wait(1500);
    check(`once: ${notes(b).length}, ${saves(app) - saved} more saves`, notes(b).length === 1 && saves(app) === saved && picture(b) === seen);
    app.find(".excalidraw-container")!.focus();
    app.key("z", { metaKey: true });
    await b.hand.quiet();
    await wait(700);
    check("one undo takes the note alone, for good", notes(b).length === 0 && shape().length === 1);
  });
};

/** The board is left before a note could be made. */
const left: Scenario = async ({ check }) => {
  let isLate = false;
  // Leaving a board stops its question. That can come too late, when the answer is whole already.
  const app = await inApp({ width: 1320, height: 840 }, "attempt=1", (own) => ({ stop_chat: (ask) => (isLate ? null : own.stop_chat(ask)) }));
  await during(check, app, async () => {
    const b = await openEmpty(app);
    await writeFirst(app, "Left meanwhile");
    await submit(app);
    app.find(".excalidraw-container")!.focus();
    await b.hand.key("r");
    await b.hand.grab(...stroke(b));
    await answered(app);
    const page = app.page();
    const own = page.setTimeout;
    let tries = 0;
    page.setTimeout = ((what: TimerHandler, ms?: number, ...more: unknown[]) => {
      if (ms === AGAIN) tries += 1;
      return own.call(page, what, ms, ...more);
    }) as typeof page.setTimeout;
    await wait(700);
    check(`while the board is open the note is tried again: ${tries} times`, tries > 0);
    app.button("Boards").click();
    await until("list", app.isHome);
    tries = 0;
    await wait(1200);
    check(`left with the stroke held, nothing tries any more: ${tries}`, tries === 0);
    page.setTimeout = own;
    const back = await app.open("Chat system");
    await until("note at the next opening", () => note(back, 1));
    check(`the note comes at the next opening: ${JSON.stringify(saysIn(back, 1))}`, notes(back).length === 1 && saysIn(back, 1).endsWith("Left meanwhile"));

    // The question is out while the board is closed: once it is stopped by that, and once its answer is whole.
    const askAndLeave = async () => {
      await submit(app);
      await until("question on its way", () => sent(app) > asked);
      asked = sent(app);
      await app.press(app.button("Boards"));
      await until("list", app.isHome);
      await wait(2500);
      const b = await app.open("Chat system");
      await canAsk(app);
      await wait(900);
      return b;
    };
    let asked = sent(app);
    await writeFirst(app, ", twice");
    const stopped = await askAndLeave();
    check(`an answer that was stopped by leaving makes no note: ${JSON.stringify(saysIn(stopped, 1))}`, notes(stopped).length === 1 && !saysIn(stopped, 1).includes("twice"));
    isLate = true;
    const last = await askAndLeave();
    check(`one that came whole while the board was closed has its note at the next opening: ${JSON.stringify(saysIn(last, 1))}`, notes(last).length === 1 && saysIn(last, 1).includes("twice"));
  });
};

/** The same board in two windows, on one library that keeps the versions apart as the real one does. */
const twice: Scenario = async ({ check }) => {
  const size = { width: 1320, height: 840 };
  let shared: App["commands"] | null = null;
  const one = await inApp(size, "attempt=1", (own) => {
    shared = {
      ...own,
      save_board: async (ask) => {
        const { version } = await own.board({ id: ask.id });
        return ask.base_version === version || ask.on_conflict !== "ask" ? own.save_board(ask) : { outcome: "changed_elsewhere", version };
      },
    };
    return shared;
  });
  await during(check, one, async () => {
    const a = await openEmpty(one);
    const two = await inApp(size, "attempt=1", () => shared!);
    await during(check, two, async () => {
      let b = await two.open("Chat system");
      const isCalm = () => one.find(".unsaved") === null && two.find(".unsaved") === null && ![one, two].some((app) => /another screen/.test(app.page().document.body.textContent!));
      await writeFirst(one, "Said in one window");
      await submit(one);
      await answered(one);
      await until("note", () => note(a, 1));
      await wait(2500);
      const [first, second] = [saves(one), saves(two)];
      check(`the note is in the window that asked, and the other writes nothing: ${notes(a).length}, ${notes(b).length}, ${second} saves`, notes(a).length === 1 && notes(b).length === 0 && second === 0 && isCalm());

      // The learner takes it away in the first. The second starts anew, and finds the result in the chat.
      const its = [note(a, 1)!.id, words(a, note(a, 1))!.id];
      a.editor.updateScene({ elements: a.editor.getSceneElementsIncludingDeleted().map((e) => (its.includes(e.id) ? newElementWith(e, { isDeleted: true }) : e)), captureUpdate: CaptureUpdateAction.IMMEDIATELY });
      await until("saved again", () => saves(one) > first && one.state().startsWith("Saved"));
      const after = saves(one);
      await two.start();
      b = await two.open("Chat system");
      await wait(2500);
      check(`one result has one note: opened anew the second window makes no other, ${notes(b).length}, and nobody writes: ${saves(one) - after}, ${saves(two)}`, notes(b).length === 0 && saves(one) === after && saves(two) === 0 && isCalm());

      // A result in the second window.
      await writeFirst(two, ", and in the other");
      await submit(two);
      await answered(two);
      await until("note in the second", () => note(b, 1));
      await wait(2500);
      const written = saves(two);
      await wait(2000);
      check(`its own result has its note there: ${notes(b).length}, the first has ${notes(a).length}; saves ${saves(one) - after} and ${written}, then ${saves(two) - written} more`, notes(b).length === 1 && notes(a).length === 0 && saves(one) === after && written > 0 && saves(two) === written && isCalm());

      // That the library of this part would tell of a conflict at all.
      a.bob.place({ piece: "service" }, { clientX: 800, clientY: 600 });
      await until("conflict", () => /another screen/.test(one.page().document.body.textContent!));
      check("only what the learner draws on the older board is a conflict", saves(one) > after);
    });
  });
};

/** Lines of a solution: the note has the words that the document has after the press. */
const solved: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=2");
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await canAsk(app);
    await app.press(app.field()!);
    await app.type("40 reads a second");
    await app.press(app.button("Solve This Stage"));
    await app.press(app.button("Show me the Answer", ".guess"));
    await answered(app);
    await wait(500);
    check("a solution alone makes no note", notes(b).length === 0);
    const before = live(b).length;
    await app.press(app.button("Apply", ".proposed"));
    await until("note", () => note(b, 2));
    await b.hand.quiet();
    check(`with "Apply" it has the words that the document has then: ${JSON.stringify(saysIn(b, 2))}`, saysIn(b, 2) === noteText(2, app.field()!.value) && app.field()!.value.includes("\n- ") && live(b).length > before + 2);
    const drawn = live(b).filter((e) => noteOf(e) === undefined && e.containerId !== note(b, 2)!.id).map(boxOf);
    check(`it touches nothing: ${place(note(b, 2))}`, drawn.every((each) => !touch(each, note(b, 2)!)) && note(b, 2)!.width === NOTE.width);
    app.find(".excalidraw-container")!.focus();
    app.key("z", { metaKey: true });
    await b.hand.quiet();
    check("one undo takes the note alone, and the document keeps its lines", notes(b).length === 0 && live(b).length > before && app.field()!.value.includes("\n- "));
  });
};

export const NOTES: Readonly<Record<string, Scenario>> = { notes: inTurn(column, handled, waiting, alone, judged, drawing, left, twice, solved) };
