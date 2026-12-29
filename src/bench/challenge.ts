// An attempt at a question: the row of its stages, and the document beside the canvas. Tried in the whole app, which shows in a
// frame of its own. A frame can be as wide as any window, and its page can start anew, while the library stays out here.
import type { Working } from "../canvas/Canvas.tsx";
import { STAGES } from "../challenge/stages.ts";
import { wait, type Hand } from "./hand.ts";
import { mend } from "./questions.ts";
import { arrow, box, live, piece, stored, type Bench, type Scenario } from "./scenarios.ts";

type Check = Parameters<Scenario>[0]["check"];
type Library = NonNullable<Window["benchLibrary"]>;
type Page = Window & typeof globalThis;

const NOTE = "Draw it on the canvas. Write here what a drawing cannot say.";
const PLAIN = "Payments";
const STORES = ["bob.view", "bob.chat", "bob.palette.place", "bob.noted"];
const DOCUMENT = 340;
const CHAT = 340;

/** Two pieces with an arrow between them, and a box. */
const drawing = () => {
  const [p, q] = [piece("p", "service", "Service", 60, 100), piece("q", "database", "Links", 320, 100)];
  return stored([arrow("a", p, q, "reads"), ...p, ...q, box("box", 560, 90)]);
};

/** Waits until something is there, six seconds at most. */
export async function until<T>(what: string, find: () => T): Promise<NonNullable<T>> {
  for (let n = 0; n < 300; n++) {
    const found = find();
    if (found) return found;
    await wait(20);
  }
  throw new Error(`There is no ${what}.`);
}

/** The editor of the board that shows on a page, and the rules at work on it: the canvas keeps them for itself. */
function workingOn(page: Page): Working | null {
  const canvas = page.document.querySelector(".workspace > .canvas");
  const key = canvas && Object.keys(canvas).find((each) => each.startsWith("__reactFiber$"));
  type Hook = { memoizedState: { current?: Partial<Working> } | null; next: Hook | null };
  const fiber = canvas && key ? (canvas as unknown as Record<string, { return: { memoizedState: Hook | null } }>)[key] : null;
  for (let hook = fiber?.return.memoizedState ?? null; hook; hook = hook.next) {
    const kept = hook.memoizedState?.current;
    if (kept?.editor && kept.bob) return kept as Working;
  }
  return null;
}

/** The app in a window of this size, and what a hand does in it. `ask` goes into its address, see app.tsx and questions.ts; what it says comes first. */
export async function inApp(size: { width: number; height: number }, ask: string, change: (library: Library) => Partial<Library> = () => ({})) {
  const { library } = await import("./app.tsx");
  const query = new URLSearchParams(`${ask}&show=app&raf=timer&noted=1`);
  const own = library(query);
  const commands: Library = { ...own, ...change(own) };
  /** The names of the commands that came, in order. */
  const asked: string[] = [];
  window.benchLibrary = Object.fromEntries(
    Object.entries(commands).map(([name, command]) => [name, (each: never) => (asked.push(name), (command as (ask: never) => unknown)(each))]),
  ) as Library;
  const attemptId = (await own.boards(null)).find((board) => board.attempt)?.id ?? "";
  if (attemptId) await own.save_board({ id: attemptId, scene: drawing(), base_version: 0, new_files: [], on_conflict: "ask" });

  const frame = document.createElement("iframe");
  const errors: string[] = [];
  const resize = (width: number, height: number) => (frame.style.cssText = `position: fixed; inset: 0 auto auto 0; z-index: 30; border: 0; width: ${width}px; height: ${height}px`);
  resize(size.width, size.height);
  document.body.append(frame);
  const page = frame.contentWindow as Page;
  const find = (selector: string) => page.document.querySelector<HTMLElement>(selector);
  const all = (selector: string) => [...page.document.querySelectorAll<HTMLElement>(selector)];

  /** A new start of the page. The library stays as it is. */
  const start = async () => {
    const mark = `start=${Date.now()}`;
    frame.src = `bench.html?${query}&${mark}`;
    // The window of a frame stays the same object, whatever page is in it.
    await until("new page", () => page.location.search.endsWith(mark) && page.benchApp);
    const { error } = page.console;
    page.console.error = (...words: unknown[]) => {
      errors.push(words.map(String).join(" ").slice(0, 200));
      error(...words);
    };
    page.addEventListener("error", (e) => errors.push(e.message));
    await until("list of boards", () => find(".rows"));
  };

  /** The button with these words, or with this name. */
  const button = (words: string, inside = "") => {
    const found = all(`${inside} button`).find((each) => each.textContent === words || each.getAttribute("aria-label") === words);
    if (!found) throw new Error(`There is no "${words}", only ${all("button").map((each) => each.getAttribute("aria-label") ?? each.textContent).join(", ")}.`);
    return found;
  };
  /** A press as WebKit makes it: a button takes no focus by it, and what it lies in may. */
  const press = async (on: HTMLElement) => {
    const { x, y, width, height } = on.getBoundingClientRect();
    const at = { clientX: x + width / 2, clientY: y + height / 2, bubbles: true, cancelable: true, composed: true, view: page };
    on.dispatchEvent(new page.PointerEvent("pointerdown", { ...at, pointerId: 1, isPrimary: true, pointerType: "mouse", buttons: 1 }));
    if (on.dispatchEvent(new page.MouseEvent("mousedown", { ...at, buttons: 1, detail: 1 }))) {
      const takes = on.closest<HTMLElement>("[tabindex], input, textarea, select");
      if (takes) takes.focus({ preventScroll: true });
      else (page.document.activeElement as HTMLElement | null)?.blur();
    }
    on.dispatchEvent(new page.PointerEvent("pointerup", { ...at, pointerId: 1, isPrimary: true, pointerType: "mouse" }));
    on.dispatchEvent(new page.MouseEvent("mouseup", at));
    on.dispatchEvent(new page.MouseEvent("click", { ...at, detail: 1 }));
    await wait(60);
  };
  /** The canvas once it is there and rests, and a hand on it. */
  const canvas = async (): Promise<Bench> => {
    const working = await until("canvas", () => workingOn(page));
    const hand: Hand = page.benchApp!.hand(working.editor);
    await hand.quiet(100);
    return { ...working, hand } as Bench;
  };
  const open = async (title: string) => {
    await press(await until(`board "${title}"`, () => all(".row .open").find((each) => each.textContent === title)));
    return canvas();
  };

  const field = () => find(".document textarea") as HTMLTextAreaElement | null;
  /** Types letter by letter where the caret is, as a keyboard does it: with a key each, and something to undo. */
  const type = async (text: string, each?: () => void) => {
    for (const letter of text) {
      if (key(letter)) page.document.execCommand("insertText", false, letter);
      await wait(8);
      each?.();
    }
  };
  /** A key for what has the focus. True when nobody took it, and the browser does with it what it does. */
  const key = (name: string, held: KeyboardEventInit = {}): boolean => {
    const on = page.document.activeElement ?? page.document.body;
    const code = /^[a-z]$/i.test(name) ? `Key${name.toUpperCase()}` : name;
    const isFree = on.dispatchEvent(new page.KeyboardEvent("keydown", { key: name, code, bubbles: true, cancelable: true, composed: true, view: page, ...held }));
    on.dispatchEvent(new page.KeyboardEvent("keyup", { key: name, code, bubbles: true, cancelable: true, composed: true, view: page, ...held }));
    return isFree;
  };

  const app = {
    asked,
    commands: own,
    id: attemptId,
    errors,
    page: () => page,
    start,
    resize: async (width: number, height: number) => {
      resize(width, height);
      await wait(250);
    },
    find,
    all,
    button,
    press,
    canvas,
    open,
    field,
    type,
    key,
    /** What the library has of the attempt. */
    kept: async () => (await own.attempt({ board_id: attemptId }))!,
    /** The stage that the row marks as the open one, by its name. */
    current: () => all('.stages [aria-current="step"]').map((each) => STAGES[Number(each.querySelector(".number")?.textContent) - 1]).join(),
    /** Opens a stage by its number in the row. */
    stage: (name: string) => press(all(".stages button")[STAGES.indexOf(name)]!),
    view: (name: string) => press(button(name, '[aria-label="What shows"]')),
    /** The names of the stages in the document, and what stands under each. */
    sections: () => all(".document section.stage"),
    state: () => find(".bar .state")?.textContent ?? "",
    line: () => all(".line").map((each) => each.textContent).join(" / "),
    question: () => find(".unsaved"),
    isHome: () => find(".rows") !== null,
    focused: () => page.document.activeElement as HTMLElement | null,
    /** Where something shows in the window, from its left side to its right. */
    span: (selector: string) => {
      const { left = NaN, right = NaN } = find(selector)?.getBoundingClientRect() ?? {};
      return `${Math.round(left)} to ${Math.round(right)}`;
    },
    /** Whether a press in the middle of it would meet it. */
    isReached: (on: HTMLElement | null | undefined) => {
      const { x = 0, y = 0, width = 0, height = 0 } = on?.getBoundingClientRect() ?? {};
      return Boolean(on && width && on.contains(page.document.elementFromPoint(x + width / 2, y + height / 2)));
    },
    away: () => {
      frame.remove();
      delete window.benchLibrary;
      for (const store of STORES) localStorage.removeItem(store);
      mend();
    },
  };
  for (const store of STORES) localStorage.removeItem(store);
  await start();
  return app;
}
export type App = Awaited<ReturnType<typeof inApp>>;

/** Runs a part of a scenario in the app, and says at its end whether the page threw anything. */
export async function during(check: Check, app: App, doing: () => Promise<void>): Promise<void> {
  try {
    await doing();
    check(`nothing went wrong on the page: ${[...new Set(app.errors)].slice(0, 3).join("; ") || "nothing"}`, app.errors.length === 0);
  } finally {
    app.away();
  }
}

/** Several parts as one scenario. One that stops is wrong, and the next runs all the same. */
export const inTurn =
  (...parts: Scenario[]): Scenario =>
  async (run) => {
    for (const part of parts) {
      try {
        await part(run);
      } catch (e) {
        run.check(`it stopped: ${String(e)}`, false);
      }
    }
  };

/** Lets the drawing break, as it does when Excalidraw throws while the canvas is drawn. */
async function breaks(app: App, { editor }: Pick<Working, "editor">): Promise<void> {
  // The workspace asks for this whenever the canvas moves.
  editor.refresh = () => {
    throw new Error("Broken by the bench.");
  };
  await app.view(app.find(".document.beside") ? "Canvas" : "Both");
  await until("message in place of the drawing", () => app.find(".message"));
  await wait(300);
  // React tells the console of it, and the browser the window. Here that is no news.
  app.errors.length = 0;
}
const unsaved = (app: App) => app.question()?.querySelector("p")?.textContent ?? "";
const reason = (app: App) => app.question()?.querySelectorAll("p")[1]?.textContent ?? "";

const isIn = (app: App, inside: string) => app.focused()?.closest(inside) !== null && app.focused() !== null;
const place = ({ editor }: Pick<Working, "editor">) => {
  const { scrollX, scrollY, zoom } = editor.getAppState();
  return `${Math.round(scrollX * 100) / 100} ${Math.round(scrollY * 100) / 100} at ${zoom.value}`;
};
const selected = ({ editor }: Pick<Working, "editor">) => Object.keys(editor.getAppState().selectedElementIds).sort().join();
const drawn = (b: Bench) => JSON.stringify(live(b).map(({ id, x, y, text }) => [id, x, y, text]));

/** The row, and the attempt as it opens. */
const opened: Scenario = async ({ check }) => {
  let refuses = "";
  let held: Promise<void> | null = null;
  const app = await inApp({ width: 1512, height: 860 }, "attempt=6", (own) => ({
    attempt: async (ask) => {
      await held;
      if (refuses) throw refuses;
      const found = await own.attempt(ask);
      // As after a review: the first was ready, the second was not.
      return found && { ...found, answers: found.answers.map((answer, i) => ({ ...answer, ready: [true, false][i] ?? null })) };
    },
  }));
  await during(check, app, async () => {
    // The answer about the question takes a while. Until then nothing shows that would have to move.
    let go = () => {};
    held = new Promise((done) => (go = done));
    const opening = app.open("News feed");
    await wait(500);
    check("until BOB knows whether the board has a question, there is no canvas", app.find(".canvas") === null && app.find(".stages") === null);
    const widths = new Set<number>();
    const watch = new (app.page().MutationObserver)(() => {
      const width = app.find(".canvas")?.getBoundingClientRect().width;
      if (width) widths.add(Math.round(width));
    });
    watch.observe(app.page().document.body, { childList: true, subtree: true, attributes: true });
    go();
    held = null;
    const b = await opening;
    watch.disconnect();
    check(`then the canvas opens in the size it keeps: ${[...widths].join()}`, widths.size === 1 && widths.has(1512 - DOCUMENT - CHAT));

    const numbers = app.all(".stages button");
    check(`nine stages, each with its number: ${numbers.map((each) => each.textContent).join()}`, numbers.map((each) => each.querySelector(".number")?.textContent).join() === "1,2,3,4,5,6,7,8,9");
    const labels = numbers.map((each) => each.getAttribute("aria-label"));
    const wanted = STAGES.map((name, i) => `Stage ${i + 1}, ${name}${[", ready", ", not ready yet"][i] ?? ""}`);
    check(`each has its name as label and tooltip, and says what the review said: ${labels.join(" / ")}`, labels.join() === wanted.join() && numbers.every((each) => each.title === each.getAttribute("aria-label")));
    const marks = (all: HTMLElement[]) => all.map((each) => `${each.dataset.ready ?? ""}${each.querySelector("svg.tick") ? " tick" : ""}${each.querySelector("svg.open-ring") ? " ring" : ""}`).join();
    check(`a ready one has a tick, one that is not ready yet a mark of another shape, and one without a review none: ${marks(numbers)}`, marks(numbers) === "true tick,false ring,,,,,,,");
    const headings = app.all(".document .stage h2 button");
    check(`and so in the document, with words: ${headings.map((each) => each.textContent).join(" / ")}`, marks(headings) === "true tick,false ring,,,,,,," && /Requirements\s*Ready$/.test(headings[0]!.textContent!) && /Back of the envelope\s*Not ready yet$/.test(headings[1]!.textContent!) && headings[2]!.textContent === "3 Core entities");
    check(`the attempt opens in its stage: ${app.current()}`, app.current() === "System design");
    const forClaude = app.all(".document .stage-buttons .btn").map((each) => each.textContent).join();
    check(`the two buttons are under the document: ${forClaude}`, forClaude === "Solve This Stage,Submit Answer");
    check(`the focus is on the drawing: ${app.focused()?.className}`, isIn(app, ".excalidraw"));

    const names = app.sections().map((each) => each.querySelector("h2")?.textContent);
    check(`the document has the brief: "${app.find(".document .brief")?.textContent}"`, app.find(".document .brief")?.textContent === "Design the page that shows people the newest posts of those they follow.");
    check(`and the nine stages: ${names.join()}`, names.length === 9 && STAGES.every((name, i) => names[i]!.includes(`${i + 1}`) && names[i]!.includes(name)));
    const inStage = (stage: number) => app.sections()[stage - 1]!;
    check("the open one shows its question, a field and what a drawing cannot say", inStage(6).textContent!.includes("Draw how a post reaches") && inStage(6).textContent!.includes(NOTE) && inStage(6).contains(app.field()));
    check(`the others show what was written: "${inStage(2).querySelector(".written")?.textContent}"`, inStage(2).querySelector(".written")?.textContent === "10 million readers a day, 40 posts a second." && app.all(".document textarea").length === 1);

    await app.stage("Back of the envelope");
    const { stage } = await app.kept();
    check(`by its number: ${app.current()}, and the library has stage ${stage}`, app.current() === "Back of the envelope" && stage === 2);
    check(`the focus is in its field, at the end of the words: ${app.field()?.selectionStart}`, app.focused() === app.field() && app.field()?.value === "10 million readers a day, 40 posts a second." && app.field()?.selectionStart === app.field()?.value.length);
    check("a written stage says nothing of the canvas", !inStage(2).textContent!.includes(NOTE));
    await app.press(app.button("4 API and interfaces", ".document"));
    check(`by its name in the document: ${app.current()}, library ${(await app.kept()).stage}`, app.current() === "API and interfaces" && (await app.kept()).stage === 4 && app.focused() === app.field());
    for (const each of [5, 7, 8]) {
      await app.stage(STAGES[each - 1]!);
      check(`stage ${each} is answered on the canvas too`, inStage(each).textContent!.includes(NOTE));
    }
    await app.stage("Back of the envelope");

    await app.start();
    await app.open("News feed");
    check(`after a new start of the page the attempt opens where it was: ${app.current()}`, app.current() === "Back of the envelope");
    check(`and its field shows: ${app.isReached(app.field())}`, app.isReached(app.field()));
    void b;

    await app.press(app.button("Boards"));
    await until("list", app.isHome);
    await app.open(PLAIN);
    check(`a board of its own has neither row nor document, and its canvas is ${app.span(".canvas")}`, app.find(".stage-bar") === null && app.find(".document") === null && app.span(".canvas") === `0 to ${1512 - CHAT}`);
    await app.press(app.button("Boards"));

    // The library does not say whether there is a question.
    await app.start();
    refuses = "The disk cannot be read.";
    await app.open("News feed");
    check(`when that cannot be read the board opens without them, and says why: "${app.line()}"`, app.find(".stage-bar") === null && app.find(".document") === null && app.line().startsWith(refuses));
    const canvasNow = app.find(".canvas");
    refuses = "";
    await app.press(app.button("Try again", ".line"));
    await until("row of stages", () => app.find(".stage-bar"));
    check(`"Try again" brings them, and the canvas stays the same one: "${app.line()}"`, app.current() === "Back of the envelope" && app.find(".document") !== null && app.find(".canvas") === canvasNow && app.line() === "");
  });
};

/** Typing in the document, and leaving it. */
const typed: Scenario = async ({ check }) => {
  const app = await inApp({ width: 1512, height: 860 }, "attempt=1&save=fails");
  await during(check, app, async () => {
    mend();
    let b = await app.open("News feed");
    const field = () => app.field()!;
    const words = async (stage = 1) => (await app.kept()).answers[stage - 1]!.text;

    await app.press(field());
    check("a press puts the focus into the field", app.focused() === field());
    check(`the question of the stage belongs to the field: "${tiedTo(app)}"`, tiedTo(app) === "What does a reader see, and how fresh must it be?" && !field().hasAttribute("aria-invalid"));
    // Fifty letters, and how often React has drawn the canvas anew for them: each time its element gets new properties.
    const canvas = app.find(".canvas")!;
    const known = Object.keys(canvas).find((each) => each.startsWith("__reactProps$"))!;
    const properties = () => (canvas as unknown as Record<string, unknown>)[known];
    let [last, renders] = [properties(), 0];
    const count = () => {
      if (properties() !== last) renders += 1;
      last = properties();
    };
    const before = drawn(b);
    const fifty = "Readers see the newest posts of those they follow.";
    await app.type(fifty, count);
    check(`${fifty.length} letters: the field has them, and the canvas was drawn ${renders} times: "${app.state()}"`, fifty.length === 50 && field().value === fifty && renders === 0 && app.state() === "Not saved yet");
    for (let n = 0; n < 90; n++) {
      await wait(20);
      count();
    }
    check(`a second later the library has them: "${await words()}", "${app.state()}", the canvas drawn ${renders} times`, (await words()) === fifty && app.state() === "Saved" && renders === 0);
    await app.press(app.button("Chat"));
    count();
    check(`the count is no idle one: with the chat gone it is ${renders}`, renders > 0);
    await app.press(app.button("Chat"));

    const height = field().getBoundingClientRect().height;
    await app.press(field());
    for (let n = 0; n < 12; n++) await app.type("\n-");
    check(`the field grows with its text: from ${Math.round(height)} to ${Math.round(field().getBoundingClientRect().height)}, and scrolls nothing in it`, field().getBoundingClientRect().height > height + 100 && field().scrollHeight <= field().clientHeight + 1);

    // Undo in it is for the words.
    const typed = field().value;
    await app.type("x");
    const isFree = [app.key("z", { metaKey: true })];
    app.page().document.execCommand("undo");
    await wait(60);
    check(`Cmd+Z takes back what was typed last, and nothing of the drawing: ${typed.length} of ${field().value.length} letters`, isFree.every(Boolean) && field().value.length <= typed.length && typed.startsWith(field().value) && drawn(b) === before);

    // With a piece selected on the board.
    await b.hand.click([344, 124]);
    const [chosen, tool] = [selected(b), b.editor.getAppState().activeTool.type];
    check(`a piece is selected: ${chosen}`, chosen.includes("q-body"));
    for (const where of ["the field", "the document"] as const) {
      if (where === "the field") await app.press(field());
      else await app.press(app.find(".document .brief")!);
      const hasFocus = where === "the field" ? app.focused() === field() : app.focused() === app.find(".document .scroll");
      const now = drawn(b);
      for (const [name, held] of [["Delete", {}], ["Backspace", {}], ["r", {}], ["Enter", {}], ["ArrowLeft", {}], [" ", {}], ["Delete", { metaKey: true }], ["d", { metaKey: true }], ["g", { metaKey: true }], ["a", { metaKey: true }], ["z", { metaKey: true }], ["x", { metaKey: true }]] as const) app.key(name, held);
      await b.hand.quiet();
      check(`with the focus in ${where} no key does anything on the board: ${selected(b)}, ${b.editor.getAppState().activeTool.type}`, hasFocus && drawn(b) === now && selected(b) === chosen && b.editor.getAppState().activeTool.type === tool);
      check(`Escape in ${where} is taken, or macOS would leave full screen`, !app.key("Escape") && selected(b) === chosen);
    }
    const marked = () => app.page().getSelection()?.toString() ?? "";
    app.key("a", { metaKey: true });
    check(`Cmd+A in the document takes its words, and none beside it: "${marked().slice(0, 24)}"`, marked().includes("Design the page that shows") && !marked().includes("Payments") && !marked().includes("Earlier versions"));
    check(`nor those of the two buttons under it: "${marked().slice(-24)}"`, !marked().includes("Solve This Stage") && !marked().includes("Submit Answer"));

    // A text that is still being typed on the board ends by a press in the document, and stays.
    for (const [words, goOn] of [["Two regions", () => app.press(field())], ["One queue", () => app.stage("Requirements")]] as const) {
      app.find(".excalidraw-container")!.focus();
      await b.hand.key("t");
      await b.hand.click([300, 300 + live(b).length * 10]);
      await b.hand.type(words);
      await goOn();
      await b.hand.quiet();
      check(`"${words}" is on the board, and the focus in the field: ${app.focused()?.tagName}`, live(b).some((e) => e.text === words) && app.focused() === field());
    }

    // Typed, and at once away.
    await app.press(field());
    await app.type(" At once.");
    const last1 = field().value;
    check("a moment ago it was not saved", (await words()) !== last1);
    await app.press(app.button("Boards"));
    await until("list", app.isHome);
    check("typed and at once \"Boards\": it is saved, and no question came", (await words()) === last1 && app.question() === null);

    // The last moments of the page.
    b = await app.open("News feed");
    for (const [what, moment] of [["the window loses the focus", () => new (app.page().FocusEvent)("blur")], ["the page goes away", () => new (app.page().PageTransitionEvent)("pagehide")]] as const) {
      await app.press(field());
      await app.type("!");
      app.page().dispatchEvent(moment());
      await wait(20);
      check(`${what}: the last word is saved`, (await words()) === field().value && field().value.endsWith("!"));
    }

    // Two stages, one after the other.
    await app.stage("Any questions?");
    await app.type("The feed of a writer");
    await app.stage("Requirements");
    await app.press(app.button("Boards"));
    await until("list", app.isHome);
    check(`a stage that was left for another is saved too: "${await words(9)}"`, (await words(9)) === "The feed of a writer");
  });

};

/** The library does not take the words. */
const refusing: Scenario = async ({ check }) => {
  const failing = await inApp({ width: 1512, height: 860 }, "attempt=1&save=fails");
  await during(check, failing, async () => {
    let b = await failing.open("News feed");
    const words = async () => (await failing.kept()).answers[0]!.text;
    await failing.press(failing.field()!);
    await failing.type("Kept in any case");
    await until("reason", () => failing.state().includes("The disk is full."));
    check(`the library fails: "${failing.state()}"`, failing.state() === "Not saved: The disk is full.Trying again");
    await failing.press(failing.button("Boards"));
    const question = await until("question", failing.question);
    check(`leaving asks: "${question.textContent}"`, /^What you wrote since \d\d:\d\d is not saved yet\.The disk is full\./.test(question.textContent ?? ""));
    await failing.press(failing.button("Stay here"));
    check(`"Stay here" gives the focus back to the field: ${failing.focused()?.tagName}`, failing.question() === null && failing.focused() === failing.field() && !failing.isHome());
    await failing.press(failing.button("Boards"));
    await until("question", failing.question);
    await failing.stage("Back of the envelope");
    check(`a stage that is opened by its number while the question stands takes no focus from it: ${failing.focused()?.className}`, failing.current() === "Back of the envelope" && failing.question() !== null && isIn(failing, ".unsaved"));
    await failing.press(failing.button("Stay here"));
    check(`"Stay here" then gives it to the field of that stage: ${failing.focused()?.className}`, failing.question() === null && failing.current() === "Back of the envelope" && failing.focused() === failing.field());
    // Whoever writes a guess in the chat loses that field with another stage.
    await failing.press(failing.button("Solve This Stage"));
    await until("guess", () => failing.find(".guess textarea"));
    await failing.type("A cache");
    const wasOn = failing.focused();
    await failing.press(failing.button("Boards"));
    await until("question", failing.question);
    await failing.stage("Requirements");
    await failing.press(failing.button("Stay here"));
    check(`and not to the drawing for whoever was writing a guess: ${failing.focused()?.className}`, wasOn?.closest(".guess") != null && !wasOn.isConnected && failing.focused() === failing.field());

    // The drawing is in the same case.
    const { save_board } = failing.commands;
    window.benchLibrary!.save_board = () => {
      throw "The disk is full.";
    };
    b.editor.updateScene({ appState: { scrollX: 0, scrollY: 100 } });
    await b.hand.quiet();
    await b.hand.click([600, 92]);
    const wasAt = drawn(b);
    await b.hand.key("ArrowRight");
    check(`the box is moved: ${selected(b)}`, selected(b) === "box" && drawn(b) !== wasAt);
    await failing.press(failing.button("Boards"));
    const both = await until("question", failing.question);
    check(`with the drawing not saved either it says both: "${both.querySelector("p")?.textContent}"`, /^What you drew and wrote since \d\d:\d\d is not saved yet\.$/.test(both.querySelector("p")?.textContent ?? ""));
    window.benchLibrary!.save_board = save_board;
    await failing.press(failing.button("Try again", ".unsaved"));
    const wrote = await until("question", failing.question);
    check(`once the drawing is saved it stands for the words alone: "${wrote.querySelector("p")?.textContent}"`, wrote.querySelector("p")?.textContent?.startsWith("What you wrote since") === true);

    await failing.press(failing.button("Leave without it"));
    check("the first press on \"Leave without it\" asks once more", failing.question() !== null);
    await failing.press(failing.button("Click again to lose it"));
    await until("list", failing.isHome);
    check(`"Leave without it" leaves, and the library has nothing of it: "${await words()}"`, (await words()) === "");
    b = await failing.open("News feed");
    check(`the words are still there when the board is opened again: "${failing.field()?.value}"`, failing.field()?.value === "Kept in any case");
    mend();
    await failing.press(failing.button("Boards"));
    await until("list", failing.isHome);
    check(`and once the library works they are saved: "${await words()}"`, (await words()) === "Kept in any case");

    // More than the library takes.
    b = await failing.open("News feed");
    await failing.press(failing.field()!);
    failing.page().document.execCommand("insertText", false, "ab ".repeat(4000));
    await wait(1200);
    const why = "This answer is too long to be saved. The limit is 10,000 characters.";
    check(`a text that is too long stays whole, ${failing.field()?.value.length} letters, and BOB says so: "${failing.state()}"`, failing.field()!.value.length > 12_000 && failing.state() === `Not saved: ${why}Make it shorter`);
    check(`under its field too: "${failing.find(".document [role=alert]")?.textContent}"`, failing.find(".document [role=alert]")?.textContent === why);
    check(`and the field says that it is wrong, and why: "${tiedTo(failing)}"`, failing.field()!.getAttribute("aria-invalid") === "true" && tiedTo(failing).endsWith(why));
    // With another stage open the bar says it still, so the stage that it is about has to say it too.
    await failing.stage("Back of the envelope");
    const says = failing.sections().map((each) => each.textContent!.includes(why));
    check(`with another stage open its own says so: ${says.join()}`, says.join() === "true,false,false,false,false,false,false,false,false" && failing.state() === `Not saved: ${why}Make it shorter`);
    void b;
  });
};

/** What a screen reader says of the open field after its name. */
const tiedTo = (app: App) =>
  (app.field()?.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => (id && app.page().document.getElementById(id)?.textContent) || "")
    .join(" ")
    .trim();

/** While a board is left nothing on it has the focus. What is pressed then is for nobody: no piece may go by it, and be saved so. */
const leavingKeys: Scenario = async ({ check }) => {
  let slow = 0;
  const app = await inApp({ width: 1512, height: 860 }, "attempt=1", (own) => ({
    save_answer: async (ask) => (await wait(slow), own.save_answer(ask)),
    save_board: async (ask) => (await wait(slow), own.save_board(ask)),
  }));
  await during(check, app, async () => {
    const plain = (await app.commands.boards(null)).find((each) => each.title === PLAIN)!.id;
    await app.commands.save_board({ id: plain, scene: drawing(), base_version: (await app.commands.board({ id: plain })).version, new_files: [], on_conflict: "ask" });
    for (const [title, id, from] of [["News feed", app.id, "the field"], [PLAIN, plain, "the drawing"], [PLAIN, plain, "the chat"]] as const) {
      slow = 0;
      const b = await app.open(title);
      b.editor.updateScene({ appState: { scrollX: 0, scrollY: 100 } });
      await b.hand.quiet();
      await b.hand.click([344, 124]);
      // Something has to be saved, or nobody waits.
      if (from === "the field") {
        await app.press(app.field()!);
        await app.type("Words");
      } else await b.hand.key("ArrowRight");
      if (from === "the chat") app.find(".chat textarea")!.focus();
      await b.hand.quiet();
      const [had, chosen] = [drawn(b), selected(b)];
      slow = 700;
      await app.press(app.button("Boards"));
      const isLeft = app.find(".work")?.inert === true;
      for (const [name, held] of [["Delete", {}], ["Backspace", {}], ["r", {}], ["x", { metaKey: true }], ["d", { metaKey: true }]] as const) app.key(name, held);
      app.page().document.body.dispatchEvent(new (app.page().ClipboardEvent)("cut", { bubbles: true, cancelable: true }));
      await wait(200);
      check(`${title}, left from ${from}: the keys change nothing: ${JSON.parse(drawn(b)).length} of ${JSON.parse(had).length} are there, ${b.editor.getAppState().activeTool.type}`, isLeft && chosen.includes("q-body") && drawn(b) === had && b.editor.getAppState().activeTool.type === "selection");
      check(`${title}, left from ${from}: Escape is taken`, !app.key("Escape"));
      await until("list", app.isHome);
      const kept = (JSON.parse((await app.commands.board({ id })).scene) as { elements: { isDeleted?: boolean }[] }).elements.filter((each) => !each.isDeleted);
      check(`${title}, left from ${from}: the library has all of it: ${kept.length}`, kept.length === JSON.parse(had).length);
    }
  });
};

/** The question before leaving names what would be lost, all of it, and nothing else. */
const truth: Scenario = async ({ check }) => {
  let [words, board] = ["", "" as "" | "fails" | "changed" | "aside fails" | "no pictures"];
  const app = await inApp({ width: 1512, height: 860 }, "attempt=1", (own) => ({
    save_answer: (ask) => {
      if (words) throw words;
      return own.save_answer(ask);
    },
    save_board: async (ask) => {
      if (board === "fails") throw "The folder is gone.";
      if (board === "aside fails" && ask.on_conflict === "set_aside") throw "The folder is gone.";
      if (board === "changed" || board === "aside fails") return { outcome: ask.on_conflict === "set_aside" ? "set_aside" : "changed_elsewhere", version: 99 };
      const answer = await own.save_board(ask);
      return board === "no pictures" && answer.outcome === "saved" ? { ...answer, kept_files: [] } : answer;
    },
  }));
  await during(check, app, async () => {
    const start = async () => {
      const b = await app.open("News feed");
      b.editor.updateScene({ appState: { scrollX: 0, scrollY: 100 } });
      await b.hand.quiet();
      return b;
    };
    const move = async (b: Bench) => {
      await b.hand.click([600, 92]);
      await b.hand.key("ArrowRight");
    };
    const isKept = async (text: string) => (await app.kept()).answers[0]!.text === text;

    let b = await start();
    board = "changed";
    await move(b);
    await until("line about the other screen", () => /another screen/.test(app.line()));
    words = "The disk is full.";
    await app.press(app.field()!);
    await app.type("One");
    await app.press(app.button("Boards"));
    await until("question", app.question);
    check(`the drawing is set aside, so only the words are named: "${unsaved(app)} ${reason(app)}"`, /^What you wrote since \d\d:\d\d is not saved yet\.$/.test(unsaved(app)) && reason(app) === "The disk is full.");
    words = "";
    await until("saved words", () => app.state() !== "" && !app.state().startsWith("Not saved: ") && app.state() !== "Saving");
    await wait(100);
    check(`once the words are saved it goes by itself: "${unsaved(app)}", and the board is still there`, app.question() === null && (await isKept("One")) && !app.isHome());
    await app.stage("Back of the envelope");
    check("and the board is whole again: a stage takes the focus, and the chat can be reached", app.focused() === app.field() && app.find(".chat")?.closest("[inert]") === null);
    await app.stage("Requirements");

    // Neither can be put in safety, each for its own reason.
    [board, words] = ["aside fails", "The disk is full."];
    await move(b);
    await app.press(app.field()!);
    await app.type(" two");
    await app.press(app.button("Boards"));
    await until("question", app.question);
    check(`both are named, and both reasons: "${unsaved(app)} ${reason(app)}"`, /^What you drew and wrote since /.test(unsaved(app)) && reason(app) === "The folder is gone. The disk is full.");
    words = "";
    await until("one reason less", () => !reason(app).includes("disk") || !app.question());
    check(`the words are saved, and the drawing is still named: "${unsaved(app)} ${reason(app)}"`, /^What you drew since /.test(unsaved(app)) && reason(app) === "The folder is gone." && (await isKept("One two")));
    board = "changed";
    await app.press(app.button("Try again", ".unsaved"));
    await until("list", app.isHome);
    check("\"Try again\" leaves once the drawing can be set aside", app.isHome());

    // The words cannot be saved, and the drawing meets the conflict only when BOB tries once more by itself: it is not set aside.
    [board, words] = ["", ""];
    b = await start();
    [board, words] = ["fails", "The disk is full."];
    await move(b);
    await app.press(app.field()!);
    await app.type(" and");
    await app.press(app.button("Boards"));
    await until("question", app.question);
    board = "changed";
    await until("line about the other screen", () => /another screen/.test(app.line()));
    check(`a drawing in a conflict that is not set aside is named: "${unsaved(app)}"`, /^What you drew and wrote since /.test(unsaved(app)));
    await app.press(app.button("Try again", ".unsaved"));
    await until("question about the words", () => /^What you wrote since /.test(unsaved(app)));
    check(`set aside it is not named any more: "${unsaved(app)}"`, reason(app) === "The disk is full.");
    // The drawing can be drawn on beside the question.
    await b.hand.click([600, 92]);
    await b.hand.key("ArrowRight");
    const changed = "This board was changed on another screen.";
    check(`and what is drawn after it is, with what is in its way: "${unsaved(app)} ${reason(app)}"`, /^What you drew and wrote since /.test(unsaved(app)) && reason(app) === `${changed} The disk is full.`);
    words = "";
    // BOB tries again by itself, after 15 seconds at the latest by now.
    for (let n = 0; n < 850 && unsaved(app).includes("wrote"); n++) await wait(20);
    check(`once the words are saved that alone is left: "${unsaved(app)} ${reason(app)}"`, /^What you drew since /.test(unsaved(app)) && reason(app) === changed);
    await app.press(app.button("Try again", ".unsaved"));
    await until("list", app.isHome);

    // The same reason is said once.
    board = "";
    b = await start();
    [board, words] = ["aside fails", "The folder is gone."];
    await move(b);
    await app.press(app.field()!);
    await app.type(" three");
    await app.press(app.button("Boards"));
    await until("question", app.question);
    check(`one reason for both is said once: "${reason(app)}"`, /^What you drew and wrote since /.test(unsaved(app)) && reason(app) === "The folder is gone.");
    [board, words] = ["", ""];
    await app.press(app.button("Try again", ".unsaved"));
    await until("list", app.isHome);

    // Pictures that the library did not keep go with "Leave without it" too.
    b = await start();
    [board, words] = ["no pictures", "The disk is full."];
    const { document: its, File } = app.page();
    const paper = Object.assign(its.createElement("canvas"), { width: 40, height: 30 });
    const picture = await new Promise<Blob>((done) => paper.toBlob((blob) => done(blob!), "image/png"));
    await b.hand.pasteFile([450, 300], new File([picture], "photo.png", { type: "image/png" }));
    await until("missing picture", () => /1 picture is not saved/.test(app.state()));
    await app.press(app.field()!);
    await app.type(" four");
    await app.press(app.button("Boards"));
    await until("question", app.question);
    check(`a picture that is missing is named beside the words: "${unsaved(app)} ${reason(app)}"`, /^What you drew and wrote since /.test(unsaved(app)) && reason(app) === "1 picture is not saved: one board holds 24 MB of them. The disk is full.");
  });
};

/** The drawing breaks while the words are not saved. They are still there to be read, written and saved. */
const broken: Scenario = async ({ check }) => {
  const app = await inApp({ width: 1512, height: 860 }, "attempt=1&save=fails");
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await app.press(app.field()!);
    await app.type("Kept");
    await until("reason", () => app.state().includes("The disk is full."));
    await breaks(app, b);
    const message = () => app.find(".message p")?.textContent;
    check(`with words that are not saved BOB does not say that nothing was lost: "${message()}"`, message() === "This board could not be shown.");
    check(`and asks for the words: "${unsaved(app)}"`, /^What you wrote since /.test(unsaved(app)));
    await app.press(app.button("Stay here"));
    check(`the document is still there with them, beside the message: "${app.field()?.value}", ${app.span(".document")}, ${app.span(".message")}`, app.field()?.value === "Kept" && app.span(".document") === `0 to ${DOCUMENT}` && app.isReached(app.field()));
    check(`there is no choice of what shows: ${app.all('[aria-label="What shows"]').length}, and no chat`, app.find('[aria-label="What shows"]') === null && app.find(".stages") !== null && app.find(".chat") === null);
    await app.press(app.field()!);
    await app.type(" here");
    mend();
    await until("saved words", () => app.state() === "Saved");
    check(`they can be written on, and are saved: "${(await app.kept()).answers[0]!.text}", "${message()}"`, (await app.kept()).answers[0]!.text === "Kept here" && message() === "This board could not be shown. Nothing was lost.");
    await app.stage("Back of the envelope");
    check("another stage opens", app.current() === "Back of the envelope" && app.focused() === app.field());
    await app.resize(960, 650);
    const buttons = app.all(".message button");
    check(`in a narrow window the message stands beside the document: ${app.span(".message")}`, app.span(".document") === `0 to ${DOCUMENT}` && app.find(".message")!.getBoundingClientRect().left >= DOCUMENT && buttons.length === 2 && buttons.every(app.isReached));
    await app.press(app.button("Boards", ".message"));
    await until("list", app.isHome);
    await app.open("News feed");
    check("opened again, the drawing is back, and so is the choice", app.find(".message") === null && app.find('[aria-label="What shows"]') !== null);
  });
};

/** Ends a step for undo. On the Mac each event of the system does. None comes into the test program, but undo and redo end one too. */
const endStep = async (app: App) => {
  for (const name of ["undo", "redo"]) {
    app.page().document.execCommand(name);
    await wait(60);
  }
};
/** Cmd+Z, or with Shift, so many times: what the field says after each. */
const stepped = async (app: App, name: "undo" | "redo", times: number) => {
  const found: string[] = [];
  for (let n = 0; n < times; n++) {
    if (app.key("z", { metaKey: true, shiftKey: name === "redo" })) app.page().document.execCommand(name);
    await wait(60);
    found.push(app.field()!.value);
  }
  return found;
};

/** "Apply" puts lines under the learner's words. WebKit would do the steps that it knows on words that are others by now. */
const linesIn: Scenario = async ({ check }) => {
  const app = await inApp({ width: 1512, height: 860 }, "attempt=1");
  await during(check, app, async () => {
    await app.open("News feed");
    const words = async (text: string) => (await app.type(text), await endStep(app));
    /** Has Claude solve the open stage, and gives what the field says with the lines in it. */
    const lines = async () => {
      await until("Claude", () => app.find(".chat") && !/Looking for Claude/.test(app.find(".asking")?.textContent ?? ""));
      await app.press(app.button("Solve This Stage"));
      await app.press(app.button("Skip the guess", ".guess"));
      await app.press(await until("card", () => app.all(".proposed button").find((each) => each.textContent === "Apply")));
      await app.press(app.field()!);
      return app.field()!.value;
    };
    await app.press(app.field()!);
    await words("40 reads a second");
    const first = await lines();
    const back = [...(await stepped(app, "undo", 3)), ...(await stepped(app, "redo", 3))];
    check(`lines came under the words, and neither undo nor redo puts old words between them: ${JSON.stringify([...new Set(back)])}`, first.startsWith("40 reads a second\n- ") && back.every((each) => each === first));

    await app.stage("Back of the envelope");
    await words("old idea");
    for (const name of ["selectAll", "delete"]) app.page().document.execCommand(name);
    await wait(60);
    await endStep(app);
    await words("before");
    const second = await lines();
    await app.type(" AFTER");
    const undone = await stepped(app, "undo", 4);
    check(`undo takes back what was typed after them, and stops at the lines: ${JSON.stringify([...new Set(undone)])}`, second.startsWith("before\n- ") && undone.every((each) => each === second));
    // Those that found nothing to change are gone through once more on the way.
    const redone = await stepped(app, "redo", 6);
    check(`redo brings that again, and nothing else: ${JSON.stringify([...new Set(redone)])}`, redone.at(-1) === `${second} AFTER` && redone.every((each) => each === second || each === `${second} AFTER`));
    await until("saved words", () => app.state() === "Saved");
    const { answers } = await app.kept();
    check("the library has what stood there", answers[0]!.text === first && answers[1]!.text === `${second} AFTER`);
  });
};

/** The words of another screen, which come when the learner is in the field already: a board that was open before shows its document at once. */
const lateWords: Scenario = async ({ check }) => {
  let held = Promise.resolve();
  const app = await inApp({ width: 1512, height: 860 }, "attempt=2", (own) => ({ attempt: async (ask) => (await held, own.attempt(ask)) }));
  await during(check, app, async () => {
    await app.open("News feed");
    await app.press(app.field()!);
    await app.type("Mine");
    await until("saved words", () => app.state() === "Saved");
    /** Opens the board again, in whose open stage the library has other words by now. They come with what is given back. */
    const again = async (text: string) => {
      await app.press(app.button("Boards"));
      await until("list", app.isHome);
      await app.commands.save_answer({ board_id: app.id, stage: 2, text, base_version: (await app.kept()).answers[1]!.version });
      let come = () => {};
      held = new Promise((ok) => (come = ok));
      await app.press(app.all(".row .open").find((each) => each.textContent === "News feed")!);
      const field = await until("field", app.field);
      await app.press(field);
      return { field, come };
    };
    const one = await again("Theirs, from another screen");
    const old = one.field.value;
    one.field.setSelectionRange(2, 2);
    one.come();
    await until("other words", () => app.field()!.value !== old);
    await wait(60);
    const at = app.field()!;
    check(`other words come into the field, and whoever is in it stays where they were: "${old}", "${at.value}", ${at.selectionStart} to ${at.selectionEnd}, ${app.focused()?.className}`, old === "Mine" && at.value === "Theirs, from another screen" && app.focused() === at && at.selectionStart === 2 && at.selectionEnd === 2);
    const back = [...(await stepped(app, "undo", 2)), ...(await stepped(app, "redo", 2))];
    check(`neither undo nor redo mixes the two: ${JSON.stringify([...new Set(back)])}`, back.every((each) => each === "Theirs, from another screen"));
    await app.canvas();

    // An input method that is composing a word loses it when its field goes or gets other words.
    const two = await again("Words once more");
    const { CompositionEvent } = app.page();
    two.field.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
    two.come();
    await app.canvas();
    check(`while a word is composed the field stays as it is: "${two.field.value}", ${app.focused()?.className}`, app.field() === two.field && two.field.value === "Theirs, from another screen" && app.focused() === two.field);
    two.field.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
  });
};

/** Whoever types when the drawing breaks types on, however long the library takes to have all of it. */
const brokenBeside: Scenario = async ({ check }) => {
  let slow = 0;
  const app = await inApp({ width: 1512, height: 860 }, "attempt=1", (own) => ({ save_answer: async (ask) => (await wait(slow), own.save_answer(ask)) }));
  await during(check, app, async () => {
    for (const [ms, stage, first] of [[0, "Requirements", "One"], [600, "Back of the envelope", "Three"]] as const) {
      slow = ms;
      const b = await app.open("News feed");
      await app.stage(stage);
      await app.type(first);
      b.editor.refresh = () => {
        throw new Error("Broken by the bench.");
      };
      // The document goes over the canvas, or back beside it, and the workspace has the canvas drawn anew.
      await (ms ? app.resize(1512, 860) : app.resize(960, 650));
      await until("message in place of the drawing", () => app.find(".message"));
      await until("saved words", () => app.find(".message p")?.textContent === "This board could not be shown. Nothing was lost." && !app.find(".document")!.closest("[inert]"));
      await wait(100);
      app.errors.length = 0;
      check(`the drawing breaks beside a field that has the focus, with a library that takes ${ms} ms: ${app.focused()?.className || app.focused()?.tagName}`, app.question() === null && app.focused() === app.field());
      if (app.focused() === app.field()) await app.type(" two");
      check(`and what is typed goes on in it: "${app.field()?.value}"`, app.field()?.value === `${first} two`);
      await app.press(app.button("Boards", ".message"));
      await until("list", app.isHome);
    }
  });
};

/** A stage that the library does not keep. */
const refusedStage: Scenario = async ({ check }) => {
  let fails = true;
  const app = await inApp({ width: 1512, height: 860 }, "attempt=2", (own) => ({
    open_stage: (ask) => {
      if (fails) throw "The disk is full.";
      return own.open_stage(ask);
    },
  }));
  await during(check, app, async () => {
    await app.open("News feed");
    await app.stage("Deep dives");
    await app.type("Words in five");
    const there = app.field();
    check(`the stage opens, and BOB says that it was not kept: "${app.line()}"`, app.current() === "Deep dives" && app.line().startsWith("The disk is full.") && (await app.kept()).stage === 2);
    await app.press(app.button("Try again", ".line"));
    await wait(200);
    check(`refused again, the learner stays where they write: ${app.current()}, "${app.line()}"`, app.current() === "Deep dives" && app.line().startsWith("The disk is full.") && app.field() === there && app.focused() === there);
    fails = false;
    await app.press(app.button("Try again", ".line"));
    await until("end of the line", () => app.line() === "");
    check(`"Try again" keeps the stage: ${app.current()}, in the library ${(await app.kept()).stage}`, app.current() === "Deep dives" && (await app.kept()).stage === 8);
    check(`the field and the focus are as they were: "${app.field()?.value}", ${app.focused()?.tagName}`, app.field() === there && app.focused() === there && there?.value === "Words in five");
  });
};

/** The nine stages by number and by name, where an attempt opens, and what a board of its own has of it. */
const stages = inTurn(opened, refusedStage);

/** What is typed in the document: kept in every way of leaving, and nothing for the drawing. */
const answers = inTurn(typed, linesIn, lateWords, refusing, leavingKeys, truth, broken, brokenBeside);

/** The document, both, or the canvas, in windows of three widths. */
const viewed: Scenario = async ({ check }) => {
  const app = await inApp({ width: 1512, height: 860 }, "attempt=6", () => ({
    board_versions: () => [{ id: "v1", reason: "auto", elements: 3, drawn_at: 1_700_000_000, kept_at: 1_700_000_000 }],
    board_version: () => ({ scene: drawing(), files: [] }),
  }));
  await during(check, app, async () => {
    localStorage.setItem("bob.chat", "shown");
    await app.start();
    let b = await app.open("News feed");
    const chatIs = async (on: boolean) => {
      if ((app.find(".chat") !== null) !== on) await app.press(app.button("Chat"));
      await b.hand.quiet();
    };
    /** Selects a piece with the pointer. A canvas that has moved and does not know it is pressed beside it. */
    const isPressed = async () => {
      await b.hand.key("Escape");
      await b.hand.click([150, 330]);
      const none = selected(b);
      const { scrollX, scrollY } = b.editor.getAppState();
      const canvas = app.find(".canvas")!.getBoundingClientRect();
      const body = live(b).find((e) => e.id === "p-body")!;
      const real = { x: canvas.left + body.x + scrollX + body.width / 2, y: canvas.top + body.y + scrollY + 20 };
      const at = b.hand.onScreen([body.x + body.width / 2, body.y + 20]);
      await b.hand.click([body.x + body.width / 2, body.y + 20]);
      const is = none === "" && selected(b).includes("p-body") && Math.abs(real.x - at.clientX) < 1 && Math.abs(real.y - at.clientY) < 1;
      await b.hand.key("Escape");
      return is;
    };
    const wanted: Record<number, Record<string, [document: string, canvas: string, chat: string]>> = {
      1512: { Both: ["0 to 340", "340 to 1172", "1172 to 1512"], Document: ["0 to 1172", "0 to 1172", "1172 to 1512"], Canvas: ["NaN to NaN", "0 to 1172", "1172 to 1512"] },
      1320: { Both: ["0 to 340", "340 to 1320", "980 to 1320"], Document: ["0 to 980", "0 to 980", "980 to 1320"], Canvas: ["NaN to NaN", "0 to 980", "980 to 1320"] },
      960: { Both: ["0 to 340", "0 to 960", "620 to 960"], Document: ["0 to 620", "0 to 960", "620 to 960"], Canvas: ["NaN to NaN", "0 to 960", "620 to 960"] },
    };
    for (const [width, views] of Object.entries(wanted)) {
      await app.resize(Number(width), Number(width) === 960 ? 650 : 860);
      await app.view("Both");
      // The first piece between the style panel and the palette, which is free at every width.
      b.editor.updateScene({ appState: { scrollX: 540, scrollY: 100, zoom: { value: 1 as never } } });
      await chatIs(true);
      await b.hand.quiet();
      const at = place(b);
      for (const name of ["Both", "Document", "Canvas", "Both"]) {
        const [document, canvas, chat] = views[name]!;
        await app.view(name);
        await b.hand.quiet();
        const found = [app.span(".document"), app.span(".canvas"), app.span(".chat")];
        check(`${width}, ${name}: the document ${found[0]}, the canvas ${found[1]}, the chat ${found[2]}`, found.join() === [document, canvas, chat].join());
        const isInert = app.find(".work")!.inert;
        const pressed = app.all('[aria-label="What shows"] [aria-pressed="true"]').map((each) => each.textContent).join();
        check(`${width}, ${name}: the canvas is ${isInert ? "out of reach" : "in reach"}, and "${pressed}" is on`, isInert === (name === "Document") && pressed === name);
        check(`${width}, ${name}: the drawing keeps its zoom and its place: ${place(b)}`, place(b) === at);
        check(`${width}, ${name}: no scroll bar at the window: ${app.page().document.documentElement.scrollWidth}`, app.page().document.documentElement.scrollWidth <= Number(width));
        if (name !== "Document") {
          await chatIs(false);
          check(`${width}, ${name}: a press meets what it is on`, await isPressed());
          const tools = app.all(".App-toolbar label.ToolIcon, .main-menu-trigger, .panel-button, .App-menu_bottom button").filter((each) => each.getBoundingClientRect().width > 0 && app.page().getComputedStyle(each).visibility === "visible");
          const hidden = tools.filter((each) => !app.isReached(each));
          check(`${width}, ${name}: of ${tools.length} tools under something: ${hidden.map((each) => each.title || each.getAttribute("aria-label") || each.className).join(", ") || "none"}`, tools.length > 12 && hidden.length === 0);
          await chatIs(true);
        }
      }
    }

    // In a window that has no room for both, the document lies over a part of the canvas.
    await app.resize(960, 650);
    await app.view("Both");
    await chatIs(false);
    b.editor.updateScene({ appState: { scrollX: 540, scrollY: 100, zoom: { value: 1 as never } } });
    await b.hand.quiet();
    const there = new Set(live(b).map((e) => e.id));
    const onPage = (e: { x: number; width: number }) => {
      const left = e.x + b.editor.getAppState().scrollX + app.find(".canvas")!.getBoundingClientRect().left;
      return [Math.round(left), Math.round(left + e.width)] as const;
    };
    if (!app.find(".palette")) await app.press(app.button("Pieces"));
    await app.press(await until("palette", () => app.find(".palette .part")));
    await b.hand.quiet();
    const placed = live(b).filter((e) => !there.has(e.id)).map(onPage);
    check(`a piece that is pressed in the palette comes beside the document: ${JSON.stringify(placed)}`, placed.length > 0 && placed.every(([left, right]) => left > DOCUMENT && right < app.find(".palette")!.getBoundingClientRect().left));
    await b.hand.key("Delete");
    b.editor.updateScene({ appState: { scrollX: 260 } });
    await b.hand.quiet();
    await b.hand.click([344, 124]);
    const bar = await until("bar over the selection", () => app.find(".selection-bar"));
    const [left, right] = onPage({ x: 320, width: 48 });
    check(`the bar of a piece at ${left} to ${right} is whole, beside the document and the style panel (${app.span(".App-menu__left")}): ${app.span(".selection-bar")}`, selected(b).includes("q-body") && bar.getBoundingClientRect().left >= app.find(".App-menu__left")!.getBoundingClientRect().right && [...bar.querySelectorAll("button")].every(app.isReached));
    await app.press(app.button("Hide pieces"));

    // Keys while the canvas is covered, with the focus nowhere.
    await app.resize(1320, 840);
    await app.view("Both");
    await chatIs(false);
    b.editor.updateScene({ appState: { scrollX: 0, scrollY: 100 } });
    await b.hand.quiet();
    await b.hand.click([344, 124]);
    const [chosen, before] = [selected(b), drawn(b)];
    check(`a piece is selected: ${chosen}`, chosen.includes("q-body"));
    await app.view("Document");
    check(`in Document the focus goes to the open field: ${app.focused()?.tagName}`, app.focused() === app.field());
    app.focused()?.blur();
    for (const [name, held] of [["Delete", {}], ["r", {}], ["d", { metaKey: true }], ["z", { metaKey: true }], ["x", { metaKey: true }]] as const) app.key(name, held);
    app.page().document.body.dispatchEvent(new (app.page().ClipboardEvent)("cut", { bubbles: true, cancelable: true }));
    app.button("Boards").focus();
    app.key("d", { metaKey: true });
    app.key("z", { metaKey: true });
    // A cut copies first, in its own time.
    await wait(200);
    await b.hand.quiet();
    check(`no key reaches the covered drawing: ${selected(b)}`, drawn(b) === before && selected(b) === chosen && b.editor.getAppState().activeTool.type === "selection");
    await app.press(app.field()!);
    await app.view("Canvas");
    check(`in Canvas the focus is the drawing's: ${app.focused()?.className}`, isIn(app, ".excalidraw"));
    await app.stage("Deep dives");
    check(`a stage opened by its number there leaves it so: ${app.current()}`, app.current() === "Deep dives" && isIn(app, ".excalidraw") && app.find(".document") === null);

    // Undo from the messages of the chat is for the drawing, but not while nobody sees it.
    await app.view("Both");
    await chatIs(true);
    b.editor.updateScene({ appState: { scrollX: 0, scrollY: 100 } });
    await b.hand.quiet();
    await b.hand.click([600, 92]);
    await b.hand.key("ArrowRight");
    const moved = drawn(b);
    const undoInChat = async (view: string) => {
      await app.view(view);
      await app.press(app.find(".chat .talk")!);
      app.key("z", { metaKey: true });
      await b.hand.quiet();
      return isIn(app, ".chat");
    };
    check("undo from the chat leaves a drawing alone that is covered", (await undoInChat("Document")) && drawn(b) === moved);
    check("and takes back a step of one that is seen", (await undoInChat("Both")) && drawn(b) !== moved);
    await chatIs(false);
    await app.view("Canvas");

    // It is remembered.
    await app.view("Document");
    await app.start();
    b = await app.open("News feed");
    check(`the view is remembered on the device: ${app.span(".document")}, the focus in ${app.focused()?.tagName}`, app.span(".document") === "0 to 1320" && app.focused() === app.field());
    await app.press(app.button("Boards"));
    await app.open(PLAIN);
    check("a board of its own knows nothing of it", app.find(".document") === null && !app.find(".work")!.inert && isIn(app, ".excalidraw"));
    await app.press(app.button("Boards"));
    b = await app.open("News feed");

    // Earlier versions beside it, and one that is looked at.
    for (const [width, view, beside] of [[1512, "Document", "0 to 340"], [1512, "Both", "0 to 340"], [1409, "Both", ""], [1320, "Document", ""], [960, "Both", ""]] as const) {
      await app.resize(width, 860);
      await app.view(view);
      await chatIs(true);
      await app.press(app.button("Earlier versions"));
      const where = app.find(".document") ? app.span(".document") : "";
      check(`${width}, ${view}, with Earlier versions: the document ${where || "makes way"}, the chat too, and the canvas is in reach`, where === beside && app.find(".side") !== null && app.find(".chat") === null && !app.find(".work")!.inert);
      await app.press(app.button("Earlier versions"));
      check(`${width}, ${view}: closed, they are back`, app.find(".document") !== null && app.find(".chat") !== null);
    }
    await app.resize(1512, 860);
    await app.press(app.button("Earlier versions"));
    await app.press(await until("version", () => app.find(".ver")));
    await until("strip", () => app.find(".strip"));
    check("an earlier version hides the row and the document", app.find(".stage-bar") === null && app.find(".document") === null);
    await app.press(app.button("Close", ".strip"));
    await until("row", () => app.find(".stage-bar"));
    check(`closed, they are back: ${app.current()}`, app.current() === "Deep dives" && app.find(".document") !== null);
  });
};

/** A line of failure in the smallest window: Excalidraw turns to its layout for a phone, with its tools in a bar of another kind. */
const lowWindow: Scenario = async ({ check }) => {
  const app = await inApp({ width: 960, height: 650 }, "attempt=2", () => ({
    open_stage: () => {
      throw "The disk is full.";
    },
  }));
  await during(check, app, async () => {
    const b = await app.open("News feed");
    if (app.find(".chat")) await app.press(app.button("Chat"));
    for (const name of ["Both", "Canvas"]) {
      await app.view(name);
      await app.stage(app.current() === "Deep dives" ? "Back of the envelope" : "Deep dives");
      await until("line", () => app.line() !== "");
      await b.hand.quiet();
      const tools = app.all(".App-toolbar :is(label.ToolIcon, button), .App-bottom-bar :is(label.ToolIcon, button), .mobile-misc-tools-container :is(label, button)").filter((each) => each.getBoundingClientRect().width > 0 && app.page().getComputedStyle(each).visibility === "visible");
      const hidden = tools.filter((each) => !app.isReached(each)).map((each) => each.title || each.querySelector("input")?.getAttribute("aria-label") || each.getAttribute("aria-label") || each.className);
      check(`${name}, with a line of failure at 960 by 650: of ${tools.length} tools under something: ${hidden.join(", ") || "none"}`, app.find(".excalidraw--mobile") !== null && tools.length > 12 && hidden.length === 0);
    }
  });
};

/** What shows, and what can be reached there. */
const views = inTurn(viewed, lowWindow);

/** The marking guide: only in the last stage, and not even sent before. */
const guide: Scenario = async ({ check }) => {
  let refuses = "";
  const app = await inApp({ width: 1512, height: 860 }, "attempt=7", (own) => ({
    marking_guide: (ask) => {
      if (refuses) throw refuses;
      return own.marking_guide(ask);
    },
  }));
  await during(check, app, async () => {
    await app.open("News feed");
    const guideButton = () => app.all(".document button").find((each) => /marking guide/.test(each.textContent ?? ""));
    check("in stage 7 there is no guide, and nothing was asked for", guideButton() === undefined && !app.asked.includes("marking_guide"));
    await app.stage("Any questions?");
    check(`in stage 9 there is: "${guideButton()?.textContent}", and nothing was asked for yet`, guideButton()?.textContent === "Show the marking guide" && !app.asked.includes("marking_guide"));
    refuses = "The disk cannot be read.";
    await app.press(guideButton()!);
    check(`what fails is said: "${app.find(".document [role=alert]")?.textContent}"`, app.find(".document [role=alert]")?.textContent === refuses && guideButton()?.textContent === "Show the marking guide");
    refuses = "";
    await app.press(guideButton()!);
    const texts = app.sections().map((each) => each.textContent ?? "");
    check("under each stage stands what a good answer covers, and the common mistakes", texts.every((text, i) => text.includes("What a good answer covers") && text.includes(`what a good answer to "${STAGES[i]}" says first`) && text.includes("Common mistakes") && text.includes(`Skipping "${STAGES[i]}"`)));
    check("and the deep dives", texts[7]!.includes("Fan out") && texts[7]!.includes("How fan out works, and what it costs") && texts[7]!.includes("Ranking"));
    check(`the button hides it again: "${guideButton()?.textContent}"`, guideButton()?.textContent === "Hide the marking guide" && app.find(".document [role=alert]") === null);
    await app.stage("Failures, security, growth and resilience");
    check("back in stage 7 it is gone", guideButton() === undefined && !app.find(".document")!.textContent!.includes("What a good answer covers"));
    await app.stage("Any questions?");
    check(`and in stage 9 it is there again, as it was left: "${guideButton()?.textContent}"`, guideButton()?.textContent === "Hide the marking guide" && app.find(".document")!.textContent!.includes("What a good answer covers"));
    await app.press(guideButton()!);
    check("hidden, it is gone", !app.find(".document")!.textContent!.includes("What a good answer covers"));

    // The library has another stage, as when it could not note that this one was opened.
    app.commands.open_stage({ board_id: app.id, stage: 7 });
    await app.press(guideButton()!);
    const told = app.find(".document [role=alert]")?.textContent;
    check(`when the library has another stage the reason names both: "${told}"`, told === 'The marking guide opens in stage 9, and BOB has noted stage 7 for you. If you are in stage 9, press "Try again" at the top.');

    // A question of the learner's own may have no mistakes for a stage, and no deep dives.
    app.commands.start_challenge({ id: "parking-garage" });
    await app.start();
    await app.open("Parking garage");
    await app.stage("Any questions?");
    await app.press(guideButton()!);
    const own = app.all(".document .guide");
    const said = own.map((each) => [...each.querySelectorAll("h3, h4")].map((heading) => heading.textContent).join(" + "));
    check(`no heading stands over nothing: ${said.join(" / ")}`, own.length === 9 && said[0] === "What a good answer covers" && said.slice(1).every((each) => each === "What a good answer covers + Common mistakes") && own.every((each) => [...each.querySelectorAll("ul")].every((list) => list.children.length > 0)));
  });
};

export const CHALLENGES: Readonly<Record<string, Scenario>> = { stages, answers, views, guide };
