// The screen of a question: the nine stages at the top, their parts at the left, the two buttons, and the choice of what shows.
// Tried in the whole app, as in challenge.ts.
import { SHORT, STAGES } from "../challenge/stages.ts";
import { during, inApp, inTurn, until, type App } from "./challenge.ts";
import { WIDE, answered, canAsk, change, coming, sent } from "./finish.ts";
import type { Scenario } from "./scenarios.ts";

const SIZES = [{ width: 1320, height: 840 }, { width: 960, height: 650 }] as const;
const VIEWS = ["Both", "Document", "Canvas"] as const;
const SOLVE = "Solve This Stage";
const SUBMIT = "Submit Answer";

type Library = NonNullable<Parameters<typeof inApp>[2]>;
/** As after some reviews: the first three stages were ready, the fourth was not. */
const reviewed: Library = (own) => ({
  attempt: async (ask) => {
    const found = await own.attempt(ask);
    return found && { ...found, answers: found.answers.map((answer, i) => ({ ...answer, ready: [true, true, true, false][i] ?? null })) };
  },
});

const named = (app: App, words: string) => app.all("button").filter((each) => each.textContent === words);
const tops = (app: App) => app.all(".stages button");
const parts = (app: App) => app.sections();
const open = (app: App) => tops(app).filter((each) => each.getAttribute("aria-current") === "step").map((each) => tops(app).indexOf(each) + 1).join();
const marked = (app: App) => parts(app).filter((each) => each.classList.contains("open")).map((each) => parts(app).indexOf(each) + 1).join();
/** Inside what holds it, on every side. */
const isInside = (inner: Element, outer: Element) => {
  const [a, b] = [inner.getBoundingClientRect(), outer.getBoundingClientRect()];
  return a.width > 0 && a.left >= b.left - 0.5 && a.right <= b.right + 0.5 && a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5;
};
const isInWindow = (app: App, on: Element) => isInside(on, app.page().document.documentElement);

type Colour = [number, number, number, number];
const colour = (text: string): Colour => {
  const [r = 0, g = 0, b = 0, a = 1] = (text.match(/[\d.]+/g) ?? []).map(Number);
  return [r, g, b, a];
};
const luminance = ([r, g, b]: Colour) => {
  const [x, y, z] = [r, g, b].map((each) => (each / 255 <= 0.04045 ? each / 255 / 12.92 : ((each / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * x + 0.7152 * y + 0.0722 * z;
};
const contrast = (one: Colour, other: Colour) => {
  const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a) as [number, number];
  return (light + 0.05) / (dark + 0.05);
};
/** What is painted behind it: the first ground that is not clear. */
const ground = (app: App, on: Element | null): Colour => {
  for (let each = on; each; each = each.parentElement) {
    const its = colour(app.page().getComputedStyle(each).backgroundColor);
    if (its[3] === 1) return its;
  }
  return [0, 0, 0, 1];
};

/** The row, the part at the left that belongs to it, and the way from the one to the other. */
const marking: Scenario = async ({ check }) => {
  const app = await inApp({ width: 960, height: 650 }, "attempt=6", reviewed);
  await during(check, app, async () => {
    const b = await app.open("News feed");
    if (app.find(".chat")) await app.press(app.button("Chat"));
    await app.view("Both");

    const names = tops(app).map((each) => each.querySelector<HTMLElement>(".name")!);
    check(`nine stages with number and name: ${tops(app).map((each) => each.textContent).join(" / ")}`, tops(app).length === 9 && tops(app).every((each, i) => each.querySelector(".number")!.textContent === `${i + 1}` && names[i]!.textContent === SHORT[i]));
    const lines = names.map((each) => Math.round(each.getBoundingClientRect().height / parseFloat(app.page().getComputedStyle(each).lineHeight)));
    check(`at 960 px each has the number on one line and the name on another: ${lines.join()}`, lines.every((each) => each === 1));
    const cut = tops(app).filter((each, i) => !isInside(names[i]!, each) || names[i]!.scrollWidth > names[i]!.clientWidth || each.scrollWidth > each.clientWidth || !isInWindow(app, each));
    check(`none is cut off: ${cut.map((each) => each.textContent).join() || "none"}`, cut.length === 0);
    const size = parseFloat(app.page().getComputedStyle(names[0]!).fontSize);
    check(`their text is of ${size} px, an even number, and no less than 12`, size % 2 === 0 && size >= 12);
    check("the whole name is there for a screen reader, and as a tooltip", tops(app).every((each, i) => each.getAttribute("aria-label")!.includes(STAGES[i]!) && each.title === each.getAttribute("aria-label")));
    check("a finished stage has a tick, and says it in words", tops(app).slice(0, 3).every((each) => each.querySelector("svg.tick") && each.getAttribute("aria-label")!.endsWith(", ready")) && tops(app)[3]!.querySelector("svg.tick") === null);

    // From the top to the left.
    const page = app.page().document;
    await app.stage("Deep Dives");
    const part = parts(app)[7]!;
    const [chip, head] = [tops(app)[7]!, part.querySelector("h2 button")!];
    check(`a press on stage 8 marks it alone: ${open(app)}`, open(app) === "8");
    check(`and its part at the left alone: ${marked(app)}`, marked(app) === "8");
    const [above, beside] = [ground(app, chip), ground(app, head)];
    check(`both in one colour: ${above.join()} and ${beside.join()}`, above.join() === beside.join() && above.join() !== ground(app, tops(app)[6]!).join());
    const scroller = app.find(".document .scroll")!;
    check("the part lies in view, and its name can be pressed", isInside(part, scroller) && app.isReached(head as HTMLElement));
    check("the focus is in its field", app.focused() === app.field() && part.contains(app.field()));
    check(`the page itself has not moved: ${page.documentElement.scrollTop}, ${page.body.scrollTop}, ${app.find(".body")!.scrollTop}`, [page.documentElement, page.body, app.find(".board")!, app.find(".body")!].every((each) => each.scrollTop === 0));

    // Whoever writes stays where they write.
    await app.type("Ranking");
    const at = [scroller.scrollTop, app.field()!.getBoundingClientRect().top];
    await app.stage("Deep Dives");
    check(`a press on the open stage moves nothing under who writes: ${at.join()}`, app.focused() === app.field() && scroller.scrollTop === at[0] && app.field()!.getBoundingClientRect().top === at[1] && app.field()!.value.endsWith("Ranking"));

    // From the left to the top.
    await app.press(parts(app)[1]!.querySelector<HTMLElement>("h2 button")!);
    check(`a press on a name at the left marks the stage at the top: ${open(app)}, ${marked(app)}`, open(app) === "2" && marked(app) === "2" && app.focused() === app.field());
    await app.stage("Any Questions?");
    await app.press(parts(app)[1]!.querySelector<HTMLElement>(".written")!);
    check(`and so does one on what was written there: ${open(app)}, ${marked(app)}`, open(app) === "2" && marked(app) === "2" && app.focused() === app.field());

    // In "Canvas" there is no part, and the stage is marked all the same.
    await app.view("Canvas");
    await app.stage("API Design");
    check(`in Canvas the row alone is marked: ${open(app)}`, open(app) === "4" && app.find(".document") === null);
    await app.view("Both");
    await b.hand.quiet();
    check(`back in Both its part is marked and in view: ${marked(app)}`, marked(app) === "4" && isInside(parts(app)[3]!.querySelector("h2")!, app.find(".document .scroll")!));

    await app.stage("Requirements");
    const empty = app.field()!.placeholder;
    check(`stage 1 says on two lines what belongs there: ${JSON.stringify(empty)}`, empty === "Functional: what it must do\nNon-functional: how well it must do it");
    await app.stage("Core Entities");
    check(`the others do not: ${app.field()!.placeholder}`, app.field()!.placeholder === "Your answer");
  });
};

/** The two buttons and the three views: where they stand, and what they leave free. */
const standing: Scenario = async ({ check }) => {
  const app = await inApp(SIZES[0], "attempt=6", reviewed);
  await during(check, app, async () => {
    const b = await app.open("News feed");
    check("the row at the top has the stages alone", app.all(".stage-bar button").length === 9);
    check("the old names are gone", ["Finish stage", "Teach me this stage", "Solve this stage"].every((words) => named(app, words).length === 0));
    for (const { width, height } of SIZES) {
      await app.resize(width, height);
      for (const chat of [true, false]) {
        if ((app.find(".chat") !== null) !== chat) await app.press(app.button("Chat"));
        for (const view of VIEWS) {
          const where = `${width} by ${height}, ${view}, chat ${chat ? "shown" : "hidden"}`;
          await app.view(view);
          await b.hand.quiet();
          const two = [SOLVE, SUBMIT].map((words) => named(app, words));
          check(`${where}: each of the two buttons is there once, and can be pressed: ${two.map((each) => each.length).join()}`, two.every((each) => each.length === 1 && isInWindow(app, each[0]!) && app.isReached(each[0]!)));
          const [foot, solve, submit] = [app.find(".foot")!, two[0]![0]!, two[1]![0]!];
          const inPanel = view !== "Canvas";
          check(`${where}: they stand ${inPanel ? "at the foot of the left panel" : "in the row at the bottom"}`, solve.closest(inPanel ? ".document" : ".foot") !== null && submit.closest(inPanel ? ".document" : ".foot") !== null);
          const views = app.find('[aria-label="What shows"]')!;
          const [box, row] = [views.getBoundingClientRect(), foot.getBoundingClientRect()];
          check(`${where}: the views stand at the bottom left: ${Math.round(box.left)}, ${Math.round(height - box.bottom)} px from the edge`, box.left <= 16 && height - box.bottom <= 16 && row.bottom <= height + 0.5 && views.querySelectorAll("button").length === 3);
          if (!inPanel) check(`${where}: the two buttons are right of them`, solve.getBoundingClientRect().left > box.right && submit.getBoundingClientRect().left > box.right);
          const chatPanel = app.find(".chat");
          if (chatPanel) check(`${where}: the row covers nothing of the chat`, chatPanel.getBoundingClientRect().bottom <= row.top + 0.5);
          if (view === "Document") continue;
          const own = app.all(".App-toolbar label.ToolIcon, .main-menu-trigger, .panel-button, .App-menu_bottom button, .App-bottom-bar button").filter((each) => each.getBoundingClientRect().width > 0 && app.page().getComputedStyle(each).visibility === "visible");
          // With the document and the chat over a narrow canvas there is no room for its tools between them. That is not for the row to mend.
          const isBetween = width === 960 && view === "Both" && chat;
          const hidden = own.filter((each) => each.getBoundingClientRect().bottom > row.top || (!isBetween && !app.isReached(each)));
          check(`${where}: of ${own.length} of the canvas's own controls under something: ${hidden.map((each) => each.title || each.getAttribute("aria-label")).join() || "none"}`, own.length > 12 && hidden.length === 0);
          const [panel, zoom] = [app.find(".Island.App-menu__left")!, app.find(".App-menu_bottom button")!];
          check(`${where}: the style panel ends above the zoom buttons: ${Math.round(panel.getBoundingClientRect().bottom)}, ${Math.round(zoom.getBoundingClientRect().top)}`, panel.getBoundingClientRect().bottom <= zoom.getBoundingClientRect().top);
          check(`${where}: the canvas has its layout for a large window`, app.find(".excalidraw--mobile") === null);
          if (chat) continue;
          if (!app.find(".palette")) await app.press(app.button("Pieces"));
          const pieces = app.find(".palette")!.getBoundingClientRect();
          check(`${where}: the pieces end above the row: ${Math.round(pieces.bottom)}, ${Math.round(row.top)}`, pieces.bottom < row.top);
          await app.press(app.button("Hide pieces"));
        }
      }
    }

    // What a press on a piece adds shows whole in the smallest window.
    await app.view("Canvas");
    if (!app.find(".palette")) await app.press(app.button("Pieces"));
    const there = new Set(b.editor.getSceneElements().map((e) => e.id));
    await app.press(await until("piece", () => app.find(".palette .part")));
    await b.hand.quiet();
    const { scrollY, zoom } = b.editor.getAppState();
    const canvas = app.find(".canvas")!.getBoundingClientRect();
    const lowest = Math.max(...b.editor.getSceneElements().filter((e) => !there.has(e.id)).map((e) => canvas.top + (e.y + e.height + scrollY) * zoom.value));
    check(`a new piece ends at ${Math.round(lowest)}, above the row at ${Math.round(app.find(".foot")!.getBoundingClientRect().top)}`, lowest > 0 && lowest < app.find(".foot")!.getBoundingClientRect().top);

    // By the Tab key: the stages, the panel and its two buttons, the canvas, the chat, and what shows.
    await app.view("Both");
    if (!app.find(".chat")) await app.press(app.button("Chat"));
    const order = [tops(app)[8]!, app.field()!, named(app, SOLVE)[0]!, named(app, SUBMIT)[0]!, app.find(".excalidraw")!, app.find(".chat")!, app.find('[aria-label="What shows"]')!];
    const follows = order.every((each, i) => i === 0 || (order[i - 1]!.compareDocumentPosition(each) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
    check("the Tab key goes from the stages to the panel, its two buttons, the canvas, the chat, and the views", follows && order.every((each) => !(each.tabIndex < 0 && each.tagName === "BUTTON")));

    // Neither the drawing nor a board that broke or that is an earlier one has the buttons for nothing.
    await app.press(app.button("Boards"));
    await app.open("Payments");
    check("a board of its own has neither the row nor the buttons", app.find(".foot") === null && named(app, SUBMIT).length === 0);
  });
};

/** The smallest window: nothing of the canvas lies under the row, also not what opens low on the board. */
const smallest: Scenario = async ({ check }) => {
  const asks = "How does a post reach the feeds of its readers, and what happens when somebody whom ten million people follow writes one? ".repeat(2).trim();
  let fails = false;
  const app = await inApp(SIZES[1], "attempt=6", (own) => ({
    attempt: async (ask) => {
      const found = await own.attempt(ask);
      return found && { ...found, questions: found.questions.map((question, i) => (i === 5 ? asks : question)) };
    },
    open_stage: (ask) => {
      if (fails) throw "The disk is full.";
      return own.open_stage(ask);
    },
  }));
  await during(check, app, async () => {
    const b = await app.open("News feed");
    if (app.find(".chat")) await app.press(app.button("Chat"));
    await app.view("Canvas");
    await b.hand.quiet();
    const canvas = app.find(".canvas")!.getBoundingClientRect();
    const foot = () => app.find(".foot")!.getBoundingClientRect();
    check(`at 960 by 650 the canvas is ${canvas.height} px high, and ends where the row begins: ${canvas.bottom}, ${foot().top}`, canvas.height >= 500 && canvas.bottom <= foot().top + 0.5 && app.find(".excalidraw--mobile") === null);

    // A piece just above the row, and the menu on it.
    const piece = b.editor.getSceneElements().find((e) => e.id === "p-body")!;
    b.editor.updateScene({ appState: { scrollX: 500 - piece.x, scrollY: canvas.height - 30 - piece.height - piece.y, zoom: { value: 1 as never } } });
    await b.hand.quiet();
    const spot = [piece.x + piece.width / 2, piece.y + piece.height - 8] as const;
    await b.hand.click(spot);
    const isChosen = b.editor.getAppState().selectedElementIds["p-body"] === true;
    await b.hand.rightClick(spot);
    const items = app.all(".context-menu li button");
    const last = items.at(-1);
    check(`the menu low on the board shows whole: its last item, "${last?.textContent}", ends at ${Math.round(last?.getBoundingClientRect().bottom ?? NaN)}`, isChosen && last !== undefined && /Delete/.test(last.textContent!) && app.isReached(last) && last.getBoundingClientRect().bottom <= foot().top);
    const before = b.editor.getSceneElements().length;
    last?.click();
    await b.hand.quiet();
    check(`and it can be pressed: ${before} things, then ${b.editor.getSceneElements().length}`, b.editor.getSceneElements().length < before);

    // The question of the open stage, which no document shows here.
    for (const [{ width, height }, chat] of [[SIZES[1], false], [SIZES[1], true], [SIZES[0], true]] as const) {
      await app.resize(width, height);
      if ((app.find(".chat") !== null) !== chat) await app.press(app.button("Chat"));
      const words = app.find(".foot .asks")!;
      check(`${width}: the question is on one line, cut with "...", and whole in its words and its tooltip: ${words.clientWidth} of ${words.scrollWidth}, ${words.getBoundingClientRect().height} high, "${words.textContent!.slice(0, 30)}"`, words.textContent === asks && words.title === asks && words.getBoundingClientRect().height < 30 && words.scrollWidth > words.clientWidth && words.clientWidth > 100 && app.page().getComputedStyle(words).textOverflow === "ellipsis");
      // The question itself is a button too, and the one that gives way.
      const others = app.all(".foot button:not(.asks)");
      const squeezed = others.filter((each) => !isInside(each, app.find(".foot")!) || each.scrollWidth > each.clientWidth || each.getBoundingClientRect().height > 34 || each.getBoundingClientRect().right > words.getBoundingClientRect().left);
      check(`${width}: the ${others.length} buttons of the row do not give way for it: ${squeezed.map((each) => each.textContent).join() || "none does"}`, others.length === 5 && squeezed.length === 0);
    }
    await app.stage("Core Entities");
    const now = (await app.kept()).questions[2]!;
    check(`it goes with the stage: "${app.find(".foot .asks")!.textContent}"`, app.find(".foot .asks")!.textContent === now);
    await app.view("Both");
    check("beside the document the row does not say it twice", app.find(".foot .asks") === null);

    // A line of failure takes of the canvas, which is wide enough to keep its layout.
    await app.resize(1024, 650);
    if (app.find(".chat")) await app.press(app.button("Chat"));
    await app.view("Canvas");
    fails = true;
    await app.stage("Deep Dives");
    await until("line", () => app.line() !== "");
    await b.hand.quiet();
    await b.hand.key("r");
    await b.hand.quiet();
    const [panel, zoom] = [app.find(".Island.App-menu__left")!.getBoundingClientRect(), app.find(".App-menu_bottom button")!.getBoundingClientRect()];
    check(`1024 by 650 with "${app.line()}": the style panel ends above the zoom buttons: ${Math.round(panel.bottom)}, ${Math.round(zoom.top)}`, app.line().includes("The disk is full.") && panel.height > 100 && panel.bottom <= zoom.top && zoom.bottom <= foot().top);
  });
};

/** One press is one request, and what comes back. */
const pressing: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=1");
  await during(check, app, async () => {
    await app.open("News feed");
    if (!app.find(".chat")) await app.press(app.button("Chat"));
    await canAsk(app);
    await app.press(app.field()!);
    await app.type("Read the newest posts");
    const field = app.focused();
    const submit = named(app, SUBMIT)[0]!;
    // Two presses at once, as of a hand that is too quick: neither is the second half of a double click.
    for (let n = 0; n < 2; n++) submit.dispatchEvent(new (app.page().MouseEvent)("click", { bubbles: true, cancelable: true, detail: 1 }));
    await answered(app);
    check(`two quick presses on "${SUBMIT}" send one request: ${sent(app)}`, sent(app) === 1 && !coming(app));
    check("the focus stays where it was", app.focused() === field);
    await change(app);
    await app.view("Canvas");
    await app.press(named(app, SUBMIT)[0]!);
    await answered(app);
    check("from the row at the bottom it does the same", sent(app) === 2);
    await app.stage("Core Entities");
    await app.press(named(app, SOLVE)[0]!);
    check(`"${SOLVE}" asks for a guess first, and sends nothing yet`, app.find(".guess textarea") !== null && sent(app) === 2);
    await app.press(app.button("Cancel", ".guess"));
    check("Cancel gives the focus back to the button", app.focused() === named(app, SOLVE)[0]!);
  });
};

/** Words of 4.5 to 1, and shapes of 3 to 1, on a light board and on a dark one. */
const colours: Scenario = async ({ check }) => {
  const app = await inApp(SIZES[0], "attempt=6", reviewed);
  await during(check, app, async () => {
    const b = await app.open("News feed");
    for (const open of ["System Design", "Requirements", "API Design"]) {
      await app.stage(open);
      for (let n = 0; n < 2; n++) {
        const look = app.page().document.documentElement.classList.contains("light") ? "light" : "dark";
        const style = (on: Element) => app.page().getComputedStyle(on);
        const words = [...app.all(".stages .number, .stages .name, .document .stage h2 button, .document .stage h2 .number, .document .reviewed, .document .written, .document .stage.open > p, .foot button, .document .do button")];
        const faint = words.map((each) => [each, contrast(colour(style(each).color), ground(app, each))] as const).filter(([, is]) => is < 4.5);
        check(`${look}, ${open}: of ${words.length} words too faint: ${faint.map(([each, is]) => `${each.textContent} ${is.toFixed(1)}`).join() || "none"}`, words.length > 30 && faint.length === 0);
        const shapes = app.all(":is(.stages, .document) svg").map((each) => [each, contrast(colour(style(each).stroke), ground(app, each))] as const);
        const pale = shapes.filter(([, is]) => is < 3);
        check(`${look}, ${open}: of ${shapes.length} marks too faint: ${pale.map(([, is]) => is.toFixed(1)).join() || "none"}`, shapes.length === 8 && pale.length === 0);
        const chip = app.find('.stages [aria-current="step"]')!;
        const [top, side] = [contrast(ground(app, chip), ground(app, chip.closest(".stage-bar"))), contrast(ground(app, app.find(".stage.open h2 button")), ground(app, app.find(".document")))];
        check(`${look}, ${open}: the open stage stands out from what is around it, ${top.toFixed(1)} and ${side.toFixed(1)} to 1`, top >= 3 && side >= 3);
        await app.press(app.button(look === "light" ? "Dark board" : "Light board"));
        await b.hand.quiet();
        await until("other look", () => app.page().document.documentElement.classList.contains("light") !== (look === "light"));
      }
    }
  });
};

export const METHOD: Readonly<Record<string, Scenario>> = { method: inTurn(marking, standing, smallest, pressing, colours) };
