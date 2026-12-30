// The lesson over the board of an attempt, and the way to it from Home: in the whole app, as in challenge.ts.
import { asSteps } from "../lesson/drawing.ts";
import { answerOf } from "../lesson/answer.ts";
import { bobOf, boxOf, noteOf, roleOf, type Box, type El } from "../pieces/bob.ts";
import { wrongs } from "../pieces/check.ts";
import { aroundOf } from "../canvas/elements.ts";
import { during, inApp, until, type App } from "./challenge.ts";
import { WIDE, WRITE_FIRST, answered, box, canAsk, coming, last, openEmpty, said } from "./finish.ts";
import { wait } from "./hand.ts";
import { SAMPLE } from "./sampleLesson.ts";
import { live, type Bench, type Scenario } from "./scenarios.ts";

type Place = Omit<Box, "id">;
const title = (app: App) => app.find(".told h2")?.textContent ?? "";
/** Opens the lesson at the open stage, with a guess or without. A stage that is solved asks for none. */
export const teach = async (app: App, guess = "") => {
  const straight = app.all(".stage-buttons .btn").find((each) => each.textContent === "Teach Me");
  if (straight) {
    await app.press(straight);
    await until("way to the lesson", () => app.find(".teach h3"));
    await app.press(app.button("Open the lesson", ".teach"));
    return void (await until("lesson", () => app.find(".over-board h2")));
  }
  await app.press(app.button("Solve This Stage"));
  await until("question before the lesson", () => app.find(".before-lesson textarea"));
  if (guess) await app.type(guess);
  await app.press(app.button("Show me the Answer", ".before-lesson"));
  await until("lesson", () => app.find(".over-board h2"));
};
const back = (app: App) => app.press(app.button("Back to my drawing", ".lesson"));
/** What is on the board, thing by thing: the very same ones. */
const isSame = (b: Bench, before: readonly unknown[]) => {
  const now = b.editor.getSceneElementsIncludingDeleted();
  return now.length === before.length && now.every((e, n) => e === before[n]);
};

const fromHome: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "claude=none");
  await during(check, app, async () => {
    const learn = () => app.all(".challenges button").filter((each) => each.textContent!.startsWith("Learn"));
    check("only the question with a lesson has one to open", learn().length === 1 && learn()[0]!.closest(".row")!.textContent!.includes("Ticket sales"));
    await app.press(learn()[0]!);
    await until("lesson", () => app.find(".lesson h2"));
    check("the lesson opens without Claude", title(app) !== "");
    await app.press(app.button("Boards"));
    check("its way back is Home", app.isHome());
    await app.press(learn()[0]!);
    await until("lesson", () => app.find(".lesson h2"));
    await app.press(app.button("Chapter 9, Any Questions?"));
    while (!(app.button("Next") as HTMLButtonElement).disabled) await app.press(app.button("Next"));
    await app.press(app.button("Start this question"));
    await app.canvas();
    check("the question starts from its end, on a board", app.asked.includes("start_challenge") && app.find(".stage-bar .stages") !== null);
  });
};

const behind: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "claude=plan&attempt=1&lesson=news-feed");
  await during(check, app, async () => {
    const b = await app.open("News feed");
    const body = live(b).find((e) => roleOf(e) === "body")!;
    b.editor.updateScene({ appState: { selectedElementIds: { [body.id]: true } } });
    await b.hand.quiet(100);
    const before = [...b.editor.getSceneElementsIncludingDeleted()];
    await teach(app);
    const page = app.page();
    // Without Escape, which goes back to the board: see `escaping` in final.ts.
    const keys: [string, KeyboardEventInit?][] = [["Delete"], ["Backspace"], ["z", { metaKey: true }], ["z", { metaKey: true, shiftKey: true }], ["d", { metaKey: true }], ["a", { metaKey: true }], ["x", { metaKey: true }], ["v", { metaKey: true }], ["g", { metaKey: true }], ["v"], ["r"], ["ArrowUp"], ["ArrowDown"], ["Enter"]];
    const tool = b.editor.getAppState().activeTool.type;
    const selected = JSON.stringify(b.editor.getAppState().selectedElementIds);
    for (const on of ["the title", "nothing"]) {
      if (on === "nothing") app.focused()?.blur();
      for (const [key, held] of keys) app.key(key, held);
      for (const kind of ["cut", "copy", "paste"]) (app.focused() ?? page.document.body).dispatchEvent(new page.ClipboardEvent(kind, { bubbles: true, cancelable: true }));
      await wait(150);
      check(`with the focus on ${on} no key reaches the drawing`, isSame(b, before) && b.editor.getAppState().activeTool.type === tool && JSON.stringify(b.editor.getAppState().selectedElementIds) === selected);
    }
    check("the board under it takes no press and no focus", app.find(".board")!.inert);
    await back(app);
    check("the drawing hears its keys again", !app.find(".over-board") && !app.find(".board")!.inert);
    app.page().document.querySelector<HTMLElement>(".excalidraw-container")!.focus();
    app.key("Delete");
    await b.hand.quiet(100);
    check("Delete takes the piece now", !live(b).some(({ id }) => id === body.id));
  });
};

const returning: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "claude=plan&attempt=1&lesson=chat-system");
  await during(check, app, async () => {
    const b = await openEmpty(app);
    const { width, height } = b.editor.getAppState();
    for (const [n, piece] of ["service", "database", "cache"].entries()) {
      b.bob.place({ piece }, null);
      await b.hand.quiet(100);
      check(`piece ${n + 1} is there`, live(b).filter((e) => roleOf(e) === "body").length === n + 1);
    }
    const drawing = [...b.editor.getSceneElementsIncludingDeleted()];
    if (!app.find(".chat")) await app.press(app.button("Chat", ".bar"));
    await canAsk(app);
    box(app).focus();
    await app.type("Why a cache?");
    await app.press(app.button("Send", ".chat"));
    await until("answer on its way", () => coming(app));
    box(app).focus();
    await app.type("half a quest");
    app.field()?.focus();
    await app.type("half an ans");
    const styles = () => stylesOf(app);
    const were = styles();
    await teach(app, "Short links");
    check("the answer is on its way still", coming(app) !== null);
    check("the guess is asked, and the lesson opens at the stage", app.find('.lesson .chapters [aria-current="step"]')?.textContent === app.find('.board .stages [aria-current="step"] .number')?.textContent);
    check("the board keeps its size under it", b.editor.getAppState().width === width || b.editor.getAppState().width > 0);
    const size = [b.editor.getAppState().width, b.editor.getAppState().height];
    check(`and Excalidraw is not measured as empty: ${size.join(" by ")}`, size.every((each) => each > 200) && size[1] === height);
    // The answer of the bench is long: it can take more than the six seconds of one waiting.
    for (let n = 0; n < 60 && coming(app); n++) await wait(250);
    check("the answer comes to its end under the lesson", !coming(app));
    while (!(app.button("Next") as HTMLButtonElement).disabled && !app.find(".told")!.textContent!.includes("Before, you said")) await app.press(app.button("Next"));
    check("the guess stands at the end of the chapter", app.find(".told")!.textContent!.includes("Short links"));
    await back(app);
    const changed = styles().filter((each, n) => each !== were[n]);
    check(`the styles of the lesson change nothing of the board's: ${changed.slice(0, 3).join(" / ") || "nothing"}`, changed.length === 0 && were.length === styles().length && were.length > 3);
    check("the answer came whole meanwhile", said(app).at(-1)!.textContent!.length > 20 && last(app) !== null);
    check("what was half typed in the chat is there", box(app).value === "half a quest");
    check("and in the document", app.field()!.value.endsWith("half an ans"));
    check("the drawing is the very same", isSame(b, drawing));
    check("the focus is on the button that opened it", app.focused()?.textContent === "Solve This Stage");
    app.page().document.querySelector<HTMLElement>(".excalidraw-container")!.focus();
    for (let n = 0; n < 3; n++) {
      app.key("z", { metaKey: true });
      await b.hand.quiet(100);
    }
    check("three times Undo empties the board", live(b).length === 0);
  });
};

const PUT = "Put this on my board";
/** What stands there when all of it is there already. */
const DONE = "On your board";
const undo = async (app: App, b: Bench) => {
  app.page().document.querySelector<HTMLElement>(".excalidraw-container")!.focus();
  app.key("z", { metaKey: true });
  await b.hand.quiet(100);
};
/** How the parts of the board stand that have a class of the same name as one in a lesson. */
const stylesOf = (app: App) =>
  app.all(".stages .number, .document .number, .chat .under").map((each) => {
    const { position, padding, borderTopWidth, minHeight, backgroundColor } = app.page().getComputedStyle(each);
    return `${each.parentElement!.className || each.parentElement!.tagName} ${each.className}: ${position} ${padding} ${borderTopWidth} ${minHeight} ${backgroundColor}`;
  });
const bodies = (b: Bench) => live(b).filter((e) => roleOf(e) === "body");
const groups = (b: Bench) => live(b).filter((e) => roleOf(e) === "group");
const nameOf = (e: El) => (bobOf(e) as { label: string }).label;
const isWhole = (b: Bench) => wrongs(b.editor.getSceneElementsIncludingDeleted(), aroundOf(b.editor.getAppState()));
/** All that a learner sees of a thing: what BOB draws beside it changes none of it. */
const looks = (e: El) => JSON.stringify({ ...e, index: 0, version: 0, versionNonce: 0, updated: 0 });
/** The buttons of the open stage, from left to right. */
const buttons = (app: App) => app.all(".stage-buttons .btn").map((each) => each.textContent).join(" / ");
const isIn = (inner: Place, outer: Place) => inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;

/** On an empty board the lesson's drawing lies as in the lesson. */
const copying: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "claude=none&attempt=1&lesson=chat-system");
  await during(check, app, async () => {
    const b = await openEmpty(app);
    await app.stage("System Design");
    // The lesson needs no Claude. A look at what the learner would do needs one, and the box is where they read why there is none.
    await app.press(app.button("Solve This Stage"));
    const said = () => app.find(".before-lesson .why-not")!.textContent!;
    check(`the box before the lesson has the same three buttons: ${app.all(".before-lesson .btn").map((each) => each.textContent).join(" / ")}`, app.all(".before-lesson .btn").map((each) => each.textContent).join() === "Show me the Answer,Check my Answer,Cancel");
    await app.press(app.button("Check my Answer", ".before-lesson"));
    check(`with nothing written it says so: "${said()}"`, said() === WRITE_FIRST);
    app.find(".before-lesson textarea")!.focus();
    await app.type("A log");
    await until("reason", () => (app.button("Check my Answer", ".before-lesson").click(), said() !== "" && !said().includes("still looking")));
    check(`without Claude nothing can be checked, and the box says why: "${said()}"`, said().includes("Claude") && !app.asked.includes("send_chat") && app.find(".before-lesson") !== null);
    await app.press(app.button("Cancel", ".before-lesson"));
    await teach(app);
    const { sketch, lines } = answerOf(SAMPLE, 6);
    await app.press(app.button(PUT));
    await until("pieces", () => live(b).length > 0);
    await b.hand.quiet(200);
    check("the lesson makes way for the board", app.find(".over-board") === null);
    const steps = asSteps(sketch!).filter((each) => each.do === "add");
    check(`all pieces of the chapter's last drawing are there: ${bodies(b).length} of ${sketch!.pieces.length}`, bodies(b).length === sketch!.pieces.length);
    const middles = bodies(b).map((e) => Math.round(e.x + e.width / 2));
    check(`where the lesson had them: ${middles.join()}`, steps.every((each, n) => Math.abs(middles[n]! - each.x) <= 1));
    check("with all arrows, and both ends on a piece", live(b).filter((e) => e.type === "arrow" && e.startBinding && e.endBinding).length === sketch!.joints.length);
    check("and their lists", sketch!.pieces.flatMap(({ details = [] }) => details).every((line) => live(b).some((e) => e.type === "text" && e.text!.includes(line))));
    // Claude has to know that this is not the learner's work, and it only sees names.
    const [group] = groups(b);
    check(`it lies in a group that says whose it is, also alone on the board: "${groups(b).map(nameOf).join()}"`, groups(b).length === 1 && nameOf(group!) === "BOB's answer" && live(b).every((e) => e === group || isIn(boxOf(e), boxOf(group!))));
    check(`the rules find nothing wrong: ${isWhole(b).join(" / ")}`, isWhole(b).length === 0);
    check(`its lines are in the document: ${JSON.stringify(app.field()?.value)}`, app.field()!.value === lines.map((line) => `- ${line}`).join("\n"));
    await undo(app, b);
    check("one Undo empties the board", live(b).length === 0);
  });
};

/** Beside a drawing of the learner's own nothing of theirs changes, and what came once does not come twice. */
const putting: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "claude=plan&attempt=6&lesson=news-feed");
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await app.press(app.field()!);
    await app.type("Mine first");
    const mine = live(b);
    const had = new Map(mine.map((e) => [e.id, looks(e)]));
    const isMineSame = () => mine.every(({ id }) => live(b).some((e) => e.id === id && looks(e) === had.get(id)));
    const { sketch, lines } = answerOf(SAMPLE, 6);
    const answer = ["Mine first", ...lines.map((line) => `- ${line}`)].join("\n");
    await teach(app);
    await app.press(app.button(PUT));
    await until("group", () => groups(b).length > 0);
    await b.hand.quiet(200);
    const [group] = groups(b);
    const fresh = () => bodies(b).filter(({ id }) => !had.has(id));
    const right = Math.max(...mine.map((e) => boxOf(e).x + boxOf(e).width));
    check(`it lies in a group of its own: "${groups(b).map(nameOf).join()}"`, groups(b).length === 1 && nameOf(group!) === "BOB's answer");
    check(`with all its pieces in it: ${fresh().length} of ${sketch!.pieces.length}`, fresh().length === sketch!.pieces.length && live(b).filter((e) => !had.has(e.id)).every((e) => e === group || isIn(boxOf(e), boxOf(group!))));
    check(`right of everything that was there: ${Math.round(boxOf(group!).x)}, that ended at ${Math.round(right)}`, boxOf(group!).x > right);
    check("nothing of the learner's has changed", isMineSame());
    const arrows = live(b).filter((e) => e.type === "arrow" && !had.has(e.id));
    check(`its arrows join its own pieces alone: ${arrows.length}`, arrows.length === sketch!.joints.length && arrows.every((e) => [e.startBinding, e.endBinding].every((end) => fresh().some(({ id }) => id === end?.elementId))));
    check(`the rules find nothing wrong: ${isWhole(b).join(" / ")}`, isWhole(b).length === 0);
    check(`its lines stand below the learner's words: ${JSON.stringify(app.field()!.value)}`, app.field()!.value === answer);
    await until("saved answer", () => app.state().startsWith("Saved"));
    check("the library has them, and Claude was asked nothing", (await app.kept()).answers[5]!.text === answer && !app.asked.includes("send_chat"));

    // Again, by the way of another chapter.
    const once = live(b).length;
    await app.stage("Deep Dives");
    await teach(app);
    await app.press(app.button("Chapter 6, System Design"));
    await app.press(app.button(DONE));
    await b.hand.quiet(300);
    check(`pressed again it is there once: ${live(b).length} things, before ${once}`, live(b).length === once && app.field()!.value === answer && app.current() === "System Design");
    await undo(app, b);
    check(`one Undo takes all of it away, and nothing else: ${fresh().length}, ${groups(b).length}`, fresh().length === 0 && groups(b).length === 0 && live(b).length === mine.length && isMineSame());
    check("and leaves the document", app.field()!.value === answer);
    await teach(app);
    await app.press(app.button(PUT));
    await until("group", () => groups(b).length > 0);
    await b.hand.quiet(200);
    check(`one that was taken away comes again, and its lines do not: ${fresh().length}`, fresh().length === sketch!.pieces.length && live(b).length === once && app.field()!.value === answer && isMineSame());

    // The stage is solved now: the lesson is there for whoever wants to read it, and nobody is asked for a guess.
    check(`the library knows that it is solved, and the buttons go on from there: ${buttons(app)}`, (await app.kept()).answers[5]!.solved && buttons(app) === "Teach Me / Submit Answer");
    const { MouseEvent } = app.page();
    const click = (detail: number) => app.button("Teach Me").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail }));
    click(2);
    await wait(100);
    check("the second half of a double click opens nothing", app.find(".over-board, .teach") === null);
    const asIs = [...b.editor.getSceneElementsIncludingDeleted()];
    click(1);
    await until("way to the lesson", () => app.find(".teach h3"));
    await app.press(app.button("Open the lesson", ".teach"));
    await until("lesson", () => app.find(".over-board h2"));
    check(`"Teach Me" leads to the lesson at this stage: chapter ${app.find('.lesson .chapters [aria-current="step"]')?.textContent}`, app.find('.lesson .chapters [aria-current="step"]')?.textContent === "6" && app.find(".guess") === null && !app.asked.includes("send_chat"));
    await back(app);
    check(`the way back is the board as it was, with the focus on the button: ${app.focused()?.textContent}`, app.find(".over-board") === null && isSame(b, asIs) && app.field()!.value === answer && app.focused()?.textContent === "Teach Me");

    // Only a look at what the learner would do: that is for the chat, and opens no lesson.
    await app.stage("Enhancements");
    await canAsk(app);
    await app.press(app.button("Solve This Stage"));
    await app.type("Two queues");
    await app.press(app.button("Check my Answer", ".before-lesson"));
    await until("request", () => app.asked.includes("send_chat"));
    check(`"Check my Answer" asks in the chat: ${JSON.stringify(last(app).text)}, ${last(app).about?.aim}`, last(app).text === "Checked my answer to Stage 7: Enhancements\nTwo queues" && last(app).about?.aim === "ask" && app.find(".over-board") === null && app.find(".before-lesson") === null && app.find(".chat") !== null);
    for (let n = 0; n < 60 && coming(app); n++) await wait(250);

    // After a review of the learner's own answer there is a way to the lesson too.
    await app.press(app.field()!);
    await app.type("One queue");
    await app.press(app.button("Submit Answer"));
    await answered(app);
    const count = app.asked.filter((name) => name === "send_chat").length;
    await app.press(app.button("Show me the Answer", ".way"));
    await app.press(app.button("Show me the Answer", ".before-lesson"));
    await until("lesson", () => app.find(".over-board h2"));
    check("from a review the answer is the lesson's, and Claude is not asked for one", app.find('.lesson .chapters [aria-current="step"]')?.textContent === "7" && app.asked.filter((name) => name === "send_chat").length === count);
    await back(app);

    // A written stage: lines, and one note.
    const noteOn = () => live(b).filter((e) => noteOf(e) === 1);
    await app.stage("Requirements");
    const own = app.field()!.value;
    await teach(app);
    await app.press(app.button(PUT));
    await until("note", () => noteOn().length > 0);
    await b.hand.quiet(200);
    const first = [own, ...answerOf(SAMPLE, 1).lines.map((line) => `- ${line}`)].join("\n");
    check(`a written stage gets its lines and a note, and no drawing: ${JSON.stringify(app.field()!.value)}`, app.field()!.value === first && noteOn().length === 1 && live(b).find((e) => e.containerId === noteOn()[0]!.id)?.originalText === `Stage 1: Requirements\n${first}` && fresh().length === sketch!.pieces.length);
    check(`the learner can go on writing: ${app.focused()?.tagName}`, app.focused() === app.field());
    await teach(app);
    check(`its lines and its note are there, and the button says so: "${app.button(DONE).textContent}"`, app.all(".chapter-bar .btn").every((each) => each.textContent !== PUT));
    await back(app);
    await undo(app, b);
    check("the note is a step of its own", noteOn().length === 0);
    await app.stage("Core Entities");
    await teach(app);
    await app.press(app.button("Chapter 1, Requirements"));
    await app.press(app.button(PUT));
    await until("note", () => noteOn().length > 0);
    await b.hand.quiet(200);
    check("one that was taken away comes again, and there is one", noteOn().length === 1 && app.field()!.value === first && app.current() === "Requirements");
  });
};

export const OVER_BOARD = { learn: fromHome, behind, return: returning, copy: copying, put: putting };
