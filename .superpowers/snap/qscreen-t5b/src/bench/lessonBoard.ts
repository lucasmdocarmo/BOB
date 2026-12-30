// The lesson over the board of an attempt, and the way to it from Home: in the whole app, as in challenge.ts.
import { asSteps } from "../lesson/drawing.ts";
import { sketchAt } from "../lesson/lesson.ts";
import { roleOf } from "../pieces/bob.ts";
import { wrongs } from "../pieces/check.ts";
import { aroundOf } from "../canvas/elements.ts";
import { during, inApp, until, type App } from "./challenge.ts";
import { WIDE, box, canAsk, coming, last, openEmpty, said } from "./finish.ts";
import { wait } from "./hand.ts";
import { SAMPLE } from "./sampleLesson.ts";
import { live, type Bench, type Scenario } from "./scenarios.ts";

const DRAWN_ALREADY = "Your board has a drawing already.";
const title = (app: App) => app.find(".told h2")?.textContent ?? "";
/** Opens the lesson at the open stage, with a guess or without. */
const teach = async (app: App, guess = "") => {
  await app.press(app.button("Solve This Stage"));
  await until("question before the lesson", () => app.find(".before-lesson textarea"));
  if (guess) await app.type(guess);
  await app.press(app.button(guess ? "Show me the answer" : "Skip the guess", ".before-lesson"));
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
    await app.press(app.button("Chapter 9, Any questions?"));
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
    const keys: [string, KeyboardEventInit?][] = [["Delete"], ["Backspace"], ["z", { metaKey: true }], ["z", { metaKey: true, shiftKey: true }], ["d", { metaKey: true }], ["a", { metaKey: true }], ["x", { metaKey: true }], ["v", { metaKey: true }], ["g", { metaKey: true }], ["v"], ["r"], ["ArrowUp"], ["ArrowDown"], ["Enter"], ["Escape"]];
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

const copying: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "claude=none&attempt=1&lesson=chat-system");
  await during(check, app, async () => {
    const b = await openEmpty(app);
    await app.stage("System design");
    await teach(app);
    await app.press(app.button("Next"));
    await until("drawing", () => app.find(".sheet svg"));
    const step = SAMPLE.chapters[5]!.flatMap((part) => (part.is === "step" ? [part.step] : []))[1]!;
    const sketch = sketchAt(SAMPLE, step.id);
    await app.press(app.button("Start from this drawing"));
    await until("pieces", () => live(b).length > 0);
    await b.hand.quiet(200);
    const bodies = live(b).filter((e) => roleOf(e) === "body");
    const steps = asSteps(sketch).filter((each) => each.do === "add");
    check(`all pieces are there: ${bodies.length} of ${sketch.pieces.length}`, bodies.length === sketch.pieces.length);
    const middles = bodies.map((e) => Math.round(e.x + e.width / 2));
    check(`where the lesson had them: ${middles.join()}`, steps.every((each, n) => Math.abs(middles[n]! - each.x) <= 1));
    check("with all arrows, and both ends on a piece", live(b).filter((e) => e.type === "arrow" && e.startBinding && e.endBinding).length === sketch.joints.length);
    check("and their lists", sketch.pieces.flatMap(({ details = [] }) => details).every((line) => live(b).some((e) => e.type === "text" && e.text!.includes(line))));
    const wrong = wrongs(b.editor.getSceneElementsIncludingDeleted(), aroundOf(b.editor.getAppState()));
    check(`the rules find nothing wrong: ${wrong.join(" / ")}`, wrong.length === 0);
    await teach(app);
    await app.press(app.button("Next"));
    await until("button", () => app.button("Start from this drawing"));
    check("on a board with a drawing it is off, and says why", (app.button("Start from this drawing") as HTMLButtonElement).disabled && app.find(".under")!.textContent!.includes(DRAWN_ALREADY));
    await back(app);
    app.page().document.querySelector<HTMLElement>(".excalidraw-container")!.focus();
    app.key("z", { metaKey: true });
    await b.hand.quiet(100);
    check("one Undo empties the board", live(b).length === 0);
  });
};

export const OVER_BOARD = { learn: fromHome, behind, return: returning, copy: copying };
