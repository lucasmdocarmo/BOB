// What the review of the whole found, in the whole app as in challenge.ts.
import type { ChatMessage } from "../api/types.ts";
import chatSystem from "../../crates/bob-core/challenges/chat-system.json" with { type: "json" };
import newsFeed from "../../crates/bob-core/challenges/news-feed.json" with { type: "json" };
import ticketSales from "../../crates/bob-core/challenges/ticket-sales.json" with { type: "json" };
import urlShortener from "../../crates/bob-core/challenges/url-shortener.json" with { type: "json" };
import { noteOf } from "../pieces/bob.ts";
import { STAGES } from "../challenge/stages.ts";
import { PLAIN_ID, isAsked, keeping, move, next, write } from "./aside.ts";
import { during, inApp, inTurn, until, type App } from "./challenge.ts";
import { WIDE, answered, canAsk, coming, last, openEmpty, said, sent } from "./finish.ts";
import { wait } from "./hand.ts";
import { teach } from "./lessonBoard.ts";
import { box, live, stored, type Bench, type Scenario } from "./scenarios.ts";

const SMALLEST = { width: 960, height: 650 };
const NEWS = "News feed";
const PUT = "Put this on my board";
const BACK = "Back to my drawing";
const SOLVE = "Solve This Stage";
const NOTHING_YET = "Nothing was put on your board yet.";

/** A talk of weeks: the page stays as high as its window, and the talk scrolls inside itself. */
const longTalk: Scenario = async ({ check }) => {
  const message = (n: number, role: ChatMessage["role"]): ChatMessage => ({ id: `m${n}`, role, text: role === "learner" ? `Question ${n}` : "The feed is read far more often than it is written. ".repeat(12), parts: {}, ended: "whole", stage: null, aim: "ask", ready: null, odd: false, proposal: null, state: null, created_at: 1_790_000_000 + n });
  const talk = Array.from({ length: 40 }, (_, n) => message(n, n % 2 === 0 ? "learner" : "claude"));
  for (const size of [SMALLEST, { width: 1280, height: 800 }]) {
    const app = await inApp(size, "claude=plan&attempt=6", () => ({ chat: async () => structuredClone(talk) }));
    await during(check, app, async () => {
      await app.open(NEWS);
      if (!app.find(".chat")) await app.press(app.button("Chat"));
      await until("talk", () => said(app).length >= talk.length);
      await wait(100);
      const whole = app.page().document.documentElement;
      app.page().scrollTo(0, 5_000);
      await wait(60);
      const scroller = app.find(".talk")!;
      check(`${size.width} by ${size.height}: the page is ${whole.scrollHeight} high, and moved by ${app.page().scrollY}`, whole.scrollHeight <= size.height && app.page().scrollY === 0);
      check(`${size.width} by ${size.height}: the talk scrolls inside itself, ${scroller.scrollHeight} in ${scroller.clientHeight}`, scroller.scrollHeight > 2 * scroller.clientHeight && app.isReached(app.find(".foot button")));
    });
  }
};

const isMain = (app: App, words: string) => app.button(words, ".chapter-bar").classList.contains("main");
const unput = (app: App) => app.find(".aside")?.textContent ?? "";
const isWhole = (app: App) => app.all(".aside, .aside *").every((each) => each.clientWidth === 0 || each.scrollWidth <= each.clientWidth + 1) && app.all(".foot button").every(app.isReached) && app.page().document.documentElement.scrollWidth <= app.page().innerWidth;

/** "Solve This Stage" opened the lesson: whoever goes back without its answer is told so, in one line, until it is there. */
const solving: Scenario = async ({ check }) => {
  const app = await inApp(SMALLEST, "claude=none&attempt=6&lesson=news-feed");
  await during(check, app, async () => {
    const b = await app.open(NEWS);
    const before = live(b).length;
    await teach(app);
    check("in the chapter of the stage the main button puts its answer on the board, and there is one main button", isMain(app, PUT) && app.all(".chapter-bar .main").length === 1);
    await app.press(app.button("Chapter 3, Core entities"));
    check('in another chapter it is "Next"', isMain(app, "Next") && app.all(".chapter-bar .main").length === 1);
    await app.press(app.button("Chapter 6, System design"));
    const high = app.find(".canvas")!.clientHeight;
    await app.press(app.button(BACK, ".lesson"));
    for (const view of ["Both", "Document", "Canvas"]) {
      await app.view(view);
      check(`${view}: a line says that nothing was put: "${unput(app)}"`, unput(app).startsWith(NOTHING_YET) && app.all(".aside button").some((each) => each.textContent === PUT) && isWhole(app));
    }
    check(`it takes no height from the canvas: ${high}, ${app.find(".canvas")!.clientHeight}`, app.find(".canvas")!.clientHeight === high);
    await app.press(app.button(PUT, ".aside"));
    await until("answer", () => live(b).length > before);
    await b.hand.quiet(200);
    check(`its button puts the answer on the board, and the line is gone: "${unput(app)}"`, unput(app) === "" && app.focused() !== app.page().document.body);
    await teach(app).catch(() => app.press(app.button("Open the lesson", ".before-lesson")));
    await until("lesson", () => app.find(".over-board h2"));
    await app.press(app.button(BACK, ".lesson"));
    check(`with the answer on the board nothing is said: "${unput(app)}"`, unput(app) === "");

    // Another stage, by the keyboard: the line goes with its stage, and by its cross.
    await app.stage("Core entities");
    await teach(app);
    await app.press(app.button(BACK, ".lesson"));
    check(`at another stage it is said again: "${unput(app)}"`, unput(app).startsWith(NOTHING_YET));
    await app.stage("API and interfaces");
    check(`it goes with the stage: "${unput(app)}"`, unput(app) === "");
    await app.stage("Core entities");
    check(`and does not come back with it: "${unput(app)}"`, unput(app) === "");
    await teach(app);
    await app.press(app.button(BACK, ".lesson"));
    const close = app.button("Close", ".aside");
    close.focus();
    close.click();
    await wait(60);
    check(`its cross closes it, and the focus goes to "${app.focused()?.textContent}"`, unput(app) === "" && app.focused()?.textContent === SOLVE);
  });
};

/** Every question that comes with BOB, with its real words. */
const REAL = { "chat-system": chatSystem, "news-feed": newsFeed, "ticket-sales": ticketSales, "url-shortener": urlShortener };
const ENOUGH = "Enough: ";
const linesOf = (app: App, on: Element) => {
  const range = app.page().document.createRange();
  range.selectNodeContents(on);
  return range.getClientRects();
};

/** The question can be read whole in every view, and how much is enough stands on a line of its own. */
const question: Scenario = async ({ check }) => {
  for (const [id, { stages }] of Object.entries(REAL)) {
    const real = stages.map((each) => each.question);
    const app = await inApp(SMALLEST, "claude=none&attempt=1", (library) => ({
      attempt: async (ask) => {
        const at = await library.attempt(ask);
        // One stage with nothing of the kind, as in a question of the learner's own.
        return at && { ...at, questions: real.map((each, n) => (n === 8 ? "What would you ask?" : each)) };
      },
    }));
    await during(check, app, async () => {
      const b = await app.open(NEWS);
      const wrong: string[] = [];
      const say = (what: string, isRight: boolean) => void (isRight || wrong.push(what));
      for (const [n, name] of STAGES.entries()) {
        const words = n === 8 ? "What would you ask?" : real[n]!;
        await app.view("Both");
        await app.stage(name);
        const inPanel = app.find(".document .stage.open > p")!;
        const enough = inPanel.querySelector<HTMLElement>(".enough");
        say(`${name}: beside the canvas the words are the same`, inPanel.textContent === words);
        const isOwnLine = (of: HTMLElement | null, inside: HTMLElement) => of !== null && of.textContent!.startsWith(ENOUGH) && of.getBoundingClientRect().left === inside.getBoundingClientRect().left + parseFloat(app.page().getComputedStyle(inside).paddingLeft) && [...linesOf(app, inside.firstChild as Element)].every((line) => line.bottom <= of.getBoundingClientRect().top + 1);
        say(`${name}: beside the canvas "Enough" has a line of its own`, n === 8 ? enough === null : isOwnLine(enough, inPanel));

        await app.view("Canvas");
        const line = app.find(".foot .asks")!;
        const high = app.find(".canvas")!.clientHeight;
        say(`${name}: the line is a button, closed`, line.tagName === "BUTTON" && line.getAttribute("aria-expanded") === "false" && line.textContent === words);
        for (const by of ["mouse", "key"]) {
          if (by === "mouse") await app.press(line);
          else {
            line.focus();
            line.click();
            await wait(40);
          }
          const all = app.find(".foot .asks-all");
          const [at, foot] = [all?.getBoundingClientRect(), app.find(".foot")!.getBoundingClientRect()];
          const own = all?.querySelector<HTMLElement>(".enough") ?? null;
          say(`${name}, ${by}: the whole question shows above the row`, all !== null && all.textContent === words && at!.bottom <= foot.top + 1 && at!.top >= 0 && at!.left >= 0 && at!.right <= 960 && all.scrollHeight <= all.clientHeight && app.isReached(all));
          say(`${name}, ${by}: there too "Enough" has a line of its own`, all !== null && (n === 8 ? own === null : isOwnLine(own, all.querySelector("p")!)));
          say(`${name}, ${by}: the canvas keeps its height, and the button says that it is open`, app.find(".canvas")!.clientHeight === high && line.getAttribute("aria-expanded") === "true");
          if (by === "mouse") await app.press(line);
          else say(`${name}: Escape is taken`, !app.key("Escape"));
          await wait(40);
          say(`${name}, ${by}: it closes, and the focus is on the line`, app.find(".foot .asks-all") === null && app.focused() === line);
        }
        app.key("Escape");
        say(`${name}: Escape opens nothing`, app.find(".foot .asks-all") === null);
      }
      // It belongs to its stage, and the focus never ends on the page.
      await app.press(app.find(".foot .asks")!);
      await app.stage("Core entities");
      say("another stage closes it", app.find(".foot .asks-all") === null);
      await app.press(app.find(".foot .asks")!);
      await app.view("Both");
      say(`with the row's line gone the focus is in the field, not on ${app.focused()?.tagName}`, app.focused() === app.field());
      await b.hand.quiet();
      check(`${id}, at 960 by 650: ${wrong.length} faults: ${wrong.slice(0, 4).join("; ") || "none"}`, wrong.length === 0);
    });
  }
};

/** After a press with a key on the line about the other drawing, the focus is on something that stays: on the page, Delete would erase of the drawing. */
const focusAfter: Scenario = async ({ check }) => {
  const library = keeping();
  const app = await inApp(SMALLEST, "attempt=2", library.change);
  await during(check, app, async () => {
    for (const [title, id] of [[NEWS, app.id], ["Payments", PLAIN_ID]] as const) {
      const BASE = stored([box("base", 60, 60)]);
      await write(app, id, BASE);
      let b: Bench = await app.open(title);
      await write(app, id, stored([box("base", 60, 60), box("theirs", 260, 60)]));
      await move(b, 100);
      await until("conflict", () => isAsked(app));
      await app.press(app.button("Load theirs"));
      b = await next(app, b);
      for (const words of ["Bring it back", "Close"]) {
        const pressed = await until("line", () => app.all(".aside button").find((each) => each.textContent === words || each.getAttribute("aria-label") === words));
        const count = live(b).length;
        pressed.focus();
        pressed.click();
        if (words === "Close") await wait(100);
        else b = await next(app, b);
        const now = words === "Close" ? count : live(b).length;
        const on = app.focused();
        check(`${title}, "${words}": the focus is on "${on?.textContent?.slice(0, 20)}"`, on !== null && on !== app.page().document.body && on.isConnected && on.closest(".bar, .foot") !== null);
        app.key("Delete");
        await b.hand.quiet();
        check(`${title}, "${words}": Delete leaves the drawing alone`, live(b).length === now);
      }
      await app.press(app.button("Boards"));
      await until("list", app.isHome);
    }
  });
};

/** Whoever puts the lesson's answer on an empty board and submits it: Claude is told whose it is. */
const whose: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "claude=plan&attempt=1&lesson=chat-system");
  await during(check, app, async () => {
    const b = await openEmpty(app);
    await app.stage("System design");
    await canAsk(app);
    await teach(app);
    await app.press(app.button(PUT));
    await until("pieces", () => live(b).length > 0);
    await b.hand.quiet(200);
    await app.press(app.button("Submit Answer"));
    await answered(app);
    const { design, about } = last(app);
    const [group] = design.groups;
    check(`the design that goes to Claude has the answer under its name: "${group?.label}", ${design.pieces.length} pieces`, about?.aim === "review" && design.groups.length === 1 && group?.label === "BOB's answer" && design.pieces.length > 0 && design.pieces.every((each) => each.group === group.id));
  });
};

/** Escape goes back like the button of the lesson, unless something in the lesson or over it is still open: that goes first. */
const escaping: Scenario = async ({ check }) => {
  const app = await inApp(SMALLEST, "claude=none&attempt=6&lesson=news-feed");
  await during(check, app, async () => {
    await app.open(NEWS);
    await teach(app);
    const isThere = () => app.find(".over-board h2") !== null;
    const press = async () => {
      const isFree = app.key("Escape");
      await wait(80);
      return isFree;
    };
    await app.press(app.button("Begin again"));
    await press();
    check('with "Click again to forget all" open it takes only that back', isThere() && app.all(".lesson .danger").length === 0);
    await app.press(app.button("Chapter 8, Deep dives"));
    const field = app.find(".your-turn textarea")!;
    field.focus();
    await press();
    check(`from the field for the guess it only leaves the field: ${app.focused()?.tagName}`, isThere() && app.focused() !== field && app.focused() !== app.page().document.body);
    await app.press(app.button("Go on without"));
    await app.press(app.all(".press > button")[0]!);
    check("a press of the hard part asks something", app.find(".press .main") !== null);
    await press();
    check("and Escape takes that question away", isThere() && app.find(".press .main") === null);
    const isFree = await press();
    check(`then it goes back to the drawing, with the focus on "${app.focused()?.textContent}", and is no key for macOS`, !isThere() && !isFree && app.focused()?.textContent === SOLVE && unput(app).startsWith(NOTHING_YET));

    // While the board asks something the lesson is away, and hears nothing.
    await teach(app);
    app.find(".over-board")!.hidden = true;
    await press();
    app.find(".over-board")!.hidden = false;
    check("a lesson that is away does not hear it", isThere());
  });
};

const noteOn = (b: Bench, stage: number) => live(b).find((e) => noteOf(e) === stage);
const saysOn = (b: Bench, stage: number) => live(b).find((e) => e.type === "text" && e.containerId === noteOn(b, stage)?.id)?.originalText ?? "nothing";
const writeIn = async (app: App, stage: string, words: string) => {
  await app.stage(stage);
  await app.press(app.field()!);
  await app.type(words);
};
const review = async (app: App) => {
  await app.press(app.button("Submit Answer"));
  await answered(app);
};

/** The notes when another drawing takes the place of the one that has them. */
const notesFit: Scenario = async ({ check }) => {
  const library = keeping();
  const app = await inApp(WIDE, "attempt=2", library.change);
  await during(check, app, async () => {
    await write(app, app.id, stored([box("base", 60, 60)]));
    let b: Bench = await app.open(NEWS);
    await canAsk(app);
    await writeIn(app, "Requirements", "Read the feed");
    await review(app);
    await until("note", () => noteOn(b, 1));
    await until("saved", () => app.state().startsWith("Saved"));

    // Another screen writes, and a result comes while BOB asks which drawing stays.
    await write(app, app.id, stored([box("base", 60, 60), box("theirs", 260, 60)]));
    await move(b, 100);
    await until("conflict", () => isAsked(app));
    await writeIn(app, "Core entities", "Post, Reader");
    await review(app);
    await wait(700);
    check("while BOB asks which drawing stays a result makes no note on the one that may go", !noteOn(b, 3));
    await app.press(app.button("Load theirs"));
    b = await next(app, b);
    await until("notes on theirs", () => noteOn(b, 1) && noteOn(b, 3));
    check(`theirs gets it, and the one that mine had: ${JSON.stringify([saysOn(b, 1), saysOn(b, 3)])}`, saysOn(b, 1).endsWith("Read the feed") && saysOn(b, 3).endsWith("Post, Reader"));

    // The document goes on, and the older drawing comes back.
    await until("saved", () => app.state().startsWith("Saved"));
    await writeIn(app, "Requirements", ", newest first");
    await until("line", () => app.find(".aside"));
    await app.press(app.button("Bring it back"));
    b = await next(app, b);
    await until("notes that fit", () => saysOn(b, 1).endsWith("newest first") && noteOn(b, 3)).catch(() => null);
    check(`mine is back, and its notes say what the document says: ${JSON.stringify([saysOn(b, 1), saysOn(b, 3)])}`, saysOn(b, 1).endsWith("Read the feed, newest first") && saysOn(b, 3).endsWith("Post, Reader") && !live(b).some(({ id }) => id === "theirs"));
  });
};

/** A note that cannot be made, and one that waits on a board that breaks. */
const noNote: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=2");
  await during(check, app, async () => {
    let b = await app.open(NEWS);
    await canAsk(app);
    let tries = 0;
    const { note } = b.bob;
    b.bob.note = () => (tries++, false);
    await writeIn(app, "Requirements", "Read the feed");
    await review(app);
    await wait(3_000);
    const first = tries;
    await wait(1_500);
    check(`a note that always fails is tried ${first} times, and then no more: ${tries}`, first > 1 && first < 10 && tries === first);
    b.bob.note = note;

    // It waits, and the drawing breaks.
    b.editor.refresh = () => {
      throw new Error("Broken by the bench.");
    };
    await app.view("Canvas");
    await until("message in place of the drawing", () => app.find(".message"));
    await wait(400);
    app.errors.length = 0;
    await app.press(app.button("Boards"));
    await until("list", app.isHome);
    b = await app.open(NEWS);
    await app.view("Both");
    await until("note", () => noteOn(b, 1)).catch(() => null);
    check(`opened again the board has it: ${JSON.stringify(saysOn(b, 1))}`, saysOn(b, 1).endsWith("Read the feed"));
  });
};

/** Things that the learner selected are for what they ask themselves. BOB selects too, and a button is about the whole answer. */
const unselected: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "claude=plan&attempt=6");
  await during(check, app, async () => {
    const b = await app.open(NEWS);
    await canAsk(app);
    const all = Object.fromEntries(live(b).map(({ id }) => [id, true as const]));
    const sentWith = async (doing: () => Promise<void>) => {
      b.editor.updateScene({ appState: { selectedElementIds: all } });
      await b.hand.quiet(100);
      const before = sent(app);
      await doing();
      await until("request", () => sent(app) > before);
      // The answer to a question of one's own is long here.
      if (last(app).about?.aim === "ask") {
        await until("question", () => coming(app));
        await wait(100);
        await app.press(app.button("Stop", ".chat"));
        await until("end", () => !coming(app));
      } else await answered(app);
      return last(app);
    };
    const question = await sentWith(async () => {
      const field = app.find('.chat textarea[aria-label="Your question"]')!;
      field.focus();
      await app.type("Why this?");
      app.key("Enter");
    });
    check(`with a question goes what is selected: ${question.design.selected.length}`, question.design.selected.length > 0);
    const judged = await sentWith(() => app.press(app.button("Submit Answer")));
    check(`with "Submit Answer" nothing does: ${judged.about?.aim}, ${judged.design.selected.length}`, judged.about?.aim === "review" && judged.design.selected.length === 0 && judged.design.pieces.length === question.design.pieces.length);
    const solved = await sentWith(async () => {
      await app.press(app.button(SOLVE));
      await app.press(app.button("Skip the guess", ".guess"));
    });
    check(`nor with "${SOLVE}": ${solved.about?.aim}, ${solved.design.selected.length}`, solved.about?.aim === "solve" && solved.design.selected.length === 0);
  });
};

/** The line about a drawing that was set aside, when the library does not answer, and when there are two of them. */
const setAside: Scenario = async ({ check }) => {
  const library = keeping();
  let atSave = "";
  const app = await inApp(WIDE, "attempt=2", (own) => {
    const change = library.change(own);
    return {
      ...change,
      save_board: async (ask) => {
        if (ask.on_conflict === "set_aside") atSave = app.page().localStorage.getItem("bob.aside") ?? "";
        return change.save_board!(ask);
      },
    };
  });
  await during(check, app, async () => {
    const says = () => app.find(".aside span")?.textContent ?? "";
    const heard = () => app.find('.board > [role="status"]')?.textContent;
    const home = async () => {
      await app.press(app.button("Boards"));
      await until("list", app.isHome);
    };
    const conflict = async (b: Bench, x: number, other: string) => {
      await write(app, PLAIN_ID, stored([box("base", 60, 60), box(other, 260, 60)]));
      await move(b, x);
      await until("conflict", () => isAsked(app));
    };
    await write(app, PLAIN_ID, stored([box("base", 60, 60)]));
    let b: Bench = await app.open("Payments");
    check(`the place for the words is there before the words: "${heard()}"`, heard() === "" && says() === "");
    await conflict(b, 100, "theirs");
    await home();
    check(`that a drawing goes aside is noted before the library has it: ${atSave}`, atSave.includes(PLAIN_ID));

    // The list cannot be read at the next opening: it is said at the one after.
    library.at.unread = "BOB's library cannot be read.";
    b = await app.open("Payments");
    await until("reason", () => app.line().includes("cannot be read"));
    await home();
    library.at.unread = "";
    b = await app.open("Payments");
    await until("line", says).catch(() => null);
    check(`a drawing that could not be looked for is offered later: "${says()}", and heard: "${heard()}"`, says() === "Your other drawing was set aside." && heard() === says());

    // Brought back while the list cannot be read: the drawing that made way is offered once it can.
    library.at.unread = "BOB's library cannot be read.";
    await app.press(app.button("Bring it back"));
    b = await next(app, b);
    await until("reason", () => app.line().includes("cannot be read"));
    library.at.unread = "";
    await move(b, 140);
    await until("line", says).catch(() => null);
    check(`what made way is offered with the next save: "${says()}"`, says() === "Your other drawing was set aside.");

    // A second one.
    await conflict(b, 180, "others");
    await app.press(app.button("Load theirs"));
    b = await next(app, b);
    await until("line", says);
    await wait(200);
    check(`with two of them the line says so: "${says()}"`, says() === "2 drawings were set aside." && heard() === says() && app.all(".aside .btn").map((each) => each.textContent).join() === "Bring one back");
    await app.press(app.button("Close", ".aside"));
    check(`closed for one it speaks of the other: "${says()}"`, says() === "Your other drawing was set aside." && app.all(".aside .btn").map((each) => each.textContent).join() === "Bring it back");
    await app.press(app.button("Close", ".aside"));
    check(`and closed for that it is gone: "${says()}", "${heard()}"`, says() === "" && heard() === "");
  });
};

export const FINAL: Readonly<Record<string, Scenario>> = { whose: inTurn(whose), longtalk: inTurn(longTalk), solving: inTurn(solving), question: inTurn(question), focusafter: inTurn(focusAfter), escaping: inTurn(escaping), notesfit: inTurn(notesFit), nonote: inTurn(noNote), unselected: inTurn(unselected), setaside: inTurn(setAside) };
