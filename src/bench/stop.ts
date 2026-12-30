// What must not go out to Claude: a press on "Stop" that comes late or twice, a question while BOB asks about leaving, a comparison of
// nothing, and what is pressed while BOB still looks for Claude. And how the document and Home bear a long text. Tried in the whole
// app, as in challenge.ts.
import { STAGES } from "../challenge/stages.ts";
import { during, inApp, inTurn, until, type App } from "./challenge.ts";
import { FIRST, NOT_SEEN, WIDE, answered, box, canAsk, change, coming, hold, last, notice, openEmpty, said, sent, why as underButtons } from "./finish.ts";
import { wait } from "./hand.ts";
import type { Scenario } from "./scenarios.ts";

const LOOKS = "BOB is still looking for Claude. Press again in a moment.";
/** So long after the first press a second one is no double click any more. */
const SLOWLY = 650;

const finish = (app: App) => app.button("Submit Answer");
const solve = (app: App) => app.button("Solve This Stage");
const compare = (app: App) => app.button("Compare with a strong answer", ".document");
const row = (app: App, words: string) => app.button(words, ".chat .under") as HTMLButtonElement;
const pickers = (app: App) => app.all(".chat .under select");
const names = (all: HTMLElement[]) => all.map((each) => each.getAttribute("aria-label") ?? each.textContent).join();
/** Opens the attempt with the chat beside it, which a narrow window has only when it is asked for. */
const openWithChat = async (app: App) => {
  const b = await app.open("News feed");
  if (!app.find(".chat")) await app.press(app.button("Chat"));
  await canAsk(app);
  return b;
};
const ended = (app: App) => until("end", () => !coming(app));

type Spot = [x: number, y: number];
const middle = (on: HTMLElement): Spot => {
  const { x, y, width, height } = on.getBoundingClientRect();
  return [x + width / 2, y + height / 2];
};
const place = (on: HTMLElement) => {
  const { left, top, right, bottom } = on.getBoundingClientRect();
  return [left, top, right, bottom].map(Math.round).join(" ");
};
/**
 * A press where something was, on whatever lies there by now. Gives what that is. A picker is not pressed: WebKit would open its
 * list, which is a menu of this Mac.
 */
const pressAt = async (app: App, [x, y]: Spot): Promise<string> => {
  const met = app.page().document.elementFromPoint(x, y) as HTMLElement | null;
  const on = met?.closest<HTMLElement>("button, select") ?? met;
  if (on && !on.matches("select")) await app.press(on);
  await wait(150);
  return `${on?.tagName.toLowerCase()} "${on?.getAttribute("aria-label") ?? on?.textContent?.slice(0, 30)}"`;
};

/** "Stop" has a place of its own while an answer comes, and a press there that comes too late, or twice, asks for nothing. */
const stopped =
  (size: { width: number; height: number }): Scenario =>
  async ({ check }) => {
    let slow = 0;
    const app = await inApp(size, "attempt=1", (own) => ({ send_chat: async (ask) => (await wait(slow), own.send_chat(ask)) }));
    const at = `${size.width}`;
    await during(check, app, async () => {
      await openWithChat(app);
      await app.press(app.field()!);
      await app.type("Readers see the newest posts");
      box(app).focus();
      await app.type("and what if");
      const [model, effort] = pickers(app) as [HTMLElement, HTMLElement];
      const idle = [model, effort, row(app, "Clear Chat"), row(app, "Send")].map(place);
      const [from, to] = [model.getBoundingClientRect(), effort.getBoundingClientRect()];

      // The review ends by itself while the hand is on its way to "Stop".
      await app.press(finish(app));
      await until("question", () => coming(app));
      const spot = middle(row(app, "Stop"));
      const { left, right, top, bottom } = row(app, "Stop").getBoundingClientRect();
      check(`${at}: while an answer comes "Stop" stands where the pickers were: ${place(row(app, "Stop"))}, they had ${idle[0]} and ${idle[1]}`, Math.abs(left - from.left) < 1 && right <= to.right && Math.abs((top + bottom) / 2 - (from.top + from.bottom) / 2) < 1 && app.isReached(row(app, "Stop")));
      check(`${at}: nobody can press or read them meanwhile`, [model, effort].every((each) => !app.isReached(each) && app.page().getComputedStyle(each).visibility === "hidden"));
      const send = app.all(".chat .under button").find((each) => each.textContent === "Send") as HTMLButtonElement | undefined;
      check(`${at}: "Send" stays, off, and it and "Clear Chat" keep their places: ${[row(app, "Clear Chat"), send].map((each) => each && place(each)).join(" / ")}`, send?.disabled === true && place(row(app, "Clear Chat")) === idle[2] && place(send) === idle[3]);
      await answered(app);
      check(`${at}: with its end all is as before`, [model, effort, row(app, "Clear Chat"), row(app, "Send")].map(place).join() === idle.join() && app.isReached(model) && !row(app, "Send").disabled);
      const late = await pressAt(app, spot);
      check(`${at}: a press on "Stop" that comes too late is on ${late}: ${sent(app)} request, "${box(app).value}"`, sent(app) === 1 && !coming(app) && box(app).value === "and what if" && late === 'select "Model"' && said(app).length === 2);

      // Two slow presses on the "Stop" of a review.
      await change(app);
      await app.press(finish(app));
      await until("first words", () => coming(app)?.querySelector(".answer"));
      await pressAt(app, middle(row(app, "Stop")));
      await ended(app);
      await wait(SLOWLY);
      const second = await pressAt(app, spot);
      check(`${at}: the second of two slow presses is on ${second}: ${sent(app)} requests, "${box(app).value}"`, sent(app) === 2 && !coming(app) && box(app).value === "and what if" && second === 'select "Model"' && said(app).length === 4);

      // A question that is stopped before its first word is in the box again.
      slow = 300;
      await app.press(row(app, "Send"));
      await until("question", () => coming(app));
      const pressed = Date.now();
      await pressAt(app, middle(row(app, "Stop")));
      await ended(app);
      check(`${at}: stopped before a word came, the question is in the box again: "${box(app).value}"`, box(app).value === "and what if");
      await wait(pressed + SLOWLY - Date.now());
      const third = await pressAt(app, spot);
      check(`${at}: and a second press does not send it: it is on ${third}, ${sent(app)} requests`, sent(app) === 3 && !coming(app) && box(app).value === "and what if" && third === 'select "Model"');
      slow = 0;
    });
  };

/** Whoever works with the keys: what goes, or goes off, drops the focus to nobody. */
const byKey: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=1");
  await during(check, app, async () => {
    await app.open("News feed");
    await canAsk(app);
    await app.press(app.field()!);
    await app.type("Readers see the newest posts");
    box(app).focus();
    await app.type("and what if");
    await app.press(finish(app));
    await answered(app);
    for (const words of ["Model", "Effort", "Clear Chat", "Send"]) {
      const on = [...pickers(app), row(app, "Clear Chat"), row(app, "Send")].find((each) => names([each]) === words)!;
      await change(app);
      on.focus();
      const had = app.focused() === on;
      await app.press(finish(app));
      await until("question", () => coming(app));
      await wait(120);
      check(`the focus was on "${words}" when an answer began: it is on ${names([app.focused()!])}`, had && app.focused() === box(app));
      await answered(app);
      check(`and stays there when that ends: ${names([app.focused()!])}`, app.focused() === box(app));
    }
    await change(app);
    const before = sent(app);
    await app.press(finish(app));
    await until("first words", () => coming(app)?.querySelector(".answer"));
    row(app, "Stop").focus();
    await hold(app, (repeats) => repeats === 10);
    await ended(app);
    await wait(100);
    check(`"Stop" pressed by a key that is held gives the focus to the box, and sends nothing: ${names([app.focused()!])}, "${box(app).value}"`, app.focused() === box(app) && box(app).value === "and what if" && sent(app) === before + 1);

    // Without a place of its own there, Tab leaves the chat from the box, and the next keys are the drawing's.
    await wait(1000);
    await app.press(finish(app));
    await until("first words", () => coming(app)?.querySelector(".answer"));
    check(`Tab goes from the box to "Stop", however the Mac's keyboard is set: ${row(app, "Stop").getAttribute("tabindex")}`, row(app, "Stop").getAttribute("tabindex") === "0");
    // Enter for "Stop" that comes too late, or a second time, meets the box, where it sends.
    row(app, "Stop").focus();
    await ended(app);
    await wait(60);
    let asked = sent(app);
    app.key("Enter");
    await wait(150);
    check(`Enter that comes too late for "Stop" sends nothing: ${sent(app) - asked}, "${box(app).value}", on ${names([app.focused()!])}`, sent(app) === asked && box(app).value === "and what if" && app.focused() === box(app));
    /** Ends what went out, if anything did, with the mouse, and has a question in the box. */
    const again = async () => {
      if (coming(app)) await app.press(row(app, "Stop"));
      await ended(app);
      if (!box(app).value) await app.type("and what if");
    };
    await again();
    await wait(1000);
    await app.press(row(app, "Send"));
    await until("question", () => coming(app));
    row(app, "Stop").focus();
    asked = sent(app);
    row(app, "Stop").click();
    await wait(SLOWLY);
    app.key("Enter");
    await wait(150);
    check(`nor does the second of two slow ones: ${sent(app) - asked}, "${box(app).value}"`, sent(app) === asked && !coming(app));

    // No more than that: a second later Enter asks again, and at once for whoever was not on "Stop".
    await again();
    await wait(1000);
    asked = sent(app);
    app.key("Enter");
    await until("question", () => coming(app));
    check(`a second later Enter asks: ${sent(app) - asked}`, sent(app) === asked + 1);
    await again();
    asked = sent(app);
    app.key("Enter");
    await wait(150);
    check(`after a press with the mouse it does at once: ${sent(app) - asked}`, sent(app) === asked + 1);
    await again();
  });
};

/** An answer that begins while the board is being left would be stopped at once, and paid for. */
const leaves: Scenario = async ({ check }) => {
  let refuses = "";
  const app = await inApp(WIDE, "attempt=6", (own) => ({
    save_board: (ask) => {
      if (refuses) throw refuses;
      return own.save_board(ask);
    },
  }));
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await canAsk(app);
    box(app).focus();
    await app.type("Is this right?");
    refuses = "The disk is full.";
    app.find(".excalidraw-container")!.focus();
    await b.hand.key("p");
    await b.hand.drag([420, 300], [560, 420]);
    await app.press(app.button("Boards"));
    await until("question about leaving", app.question);
    const offers = app.all(".chat .offer") as HTMLButtonElement[];
    check(`while BOB asks about leaving "Send" is off, and so are the ${offers.length} offers`, offers.length > 0 && offers.every((each) => each.disabled) && row(app, "Send").disabled);
    row(app, "Send").click();
    offers[0]!.click();
    box(app).focus();
    app.key("Enter");
    await wait(300);
    check(`and neither a press nor Enter sends anything: ${sent(app)}, "${box(app).value}"`, sent(app) === 0 && !coming(app) && box(app).value === "Is this right?" && app.question() !== null);
    refuses = "";
    await app.press(app.button("Stay here"));
    await until("Send", () => !row(app, "Send").disabled);
    await app.press(row(app, "Send"));
    await until("request", () => sent(app) === 1);
    check(`once the learner stays the question goes out: "${last(app).text}"`, last(app).text === "Is this right?");
    await app.press(row(app, "Stop"));
    await ended(app);
  });
};

/** A strong answer beside nothing is no comparison. */
const ofNothing: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=1");
  await during(check, app, async () => {
    const b = await openEmpty(app);
    await canAsk(app);
    await app.stage("Any Questions?");
    const isRefused = async (why: string) => {
      const before = sent(app);
      await app.press(compare(app));
      await wait(200);
      return underButtons(app) === why && notice(app) === "" && !coming(app) && sent(app) === before;
    };
    const first = await isRefused(FIRST);
    check(`nothing written and nothing drawn: nothing goes out, and that is said under the buttons: "${underButtons(app)}"`, first);
    await app.press(app.field()!);
    await app.type("  \n ");
    check("blanks are no words", await isRefused(FIRST));
    app.find(".excalidraw-container")!.focus();
    await b.hand.key("p");
    await b.hand.drag([420, 300], [560, 420]);
    await b.hand.quiet();
    const drawn = await isRefused(NOT_SEEN);
    check(`a drawing that Claude cannot see: "${underButtons(app)}"`, drawn);

    // A word in any stage is enough, and so is a drawing with a name.
    await app.stage("Back of The Envelope");
    await app.press(app.field()!);
    await app.type("40 a second");
    await app.stage("Any Questions?");
    let before = sent(app);
    await app.press(compare(app));
    await until("request", () => sent(app) > before);
    check(`words in another stage are enough: ${JSON.stringify(last(app).about)}`, last(app).about?.aim === "compare" && notice(app) === "");
    await answered(app);
    await app.stage("Back of The Envelope");
    app.page().document.execCommand("selectAll");
    app.page().document.execCommand("delete");
    await app.stage("Any Questions?");
    check("without them it says so again", await isRefused(NOT_SEEN));
    app.find(".excalidraw-container")!.focus();
    await b.hand.key("t");
    await b.hand.click([420, 500]);
    await b.hand.type("One queue");
    before = sent(app);
    await app.press(compare(app));
    await until("request", () => sent(app) > before);
    check(`and so is what is just being typed on the board: ${last(app).design.drawn.map(({ label }) => label).join()}`, last(app).design.drawn.some(({ label }) => label === "One queue") && notice(app) === "");
    await answered(app);
  });
};

/** What is pressed while BOB looks for Claude does not go out by itself later. The chat says so. */
const looks: Scenario = async ({ check }) => {
  const signs = { "attempt=9": "", "attempt=9&claude=signed_out": "Signed out of Claude Code", "attempt=9&noted=0": "Turn usage credits off" };
  for (const [ask, why] of Object.entries(signs)) {
    let go = () => {};
    let held: Promise<void> | null = null;
    let isTold = false;
    const app = await inApp(WIDE, ask, (own) => ({
      claude_status: async () => {
        const mine = held;
        await mine;
        const status = await own.claude_status(null);
        // Not the one of the start before.
        if (mine) isTold = true;
        return status;
      },
    }));
    await during(check, app, async () => {
      for (const [words, button] of [["Solve This Stage", solve], ["Submit Answer", finish], ["Compare with a strong answer", compare]] as const) {
        held = new Promise((done) => (go = done));
        isTold = false;
        await app.start();
        await app.open("News feed");
        await app.press(app.field()!);
        await app.type("The feed of a writer");
        const before = sent(app);
        await app.press(button(app));
        await app.press(button(app));
        await wait(200);
        check(`${ask}: "${words}" sends nothing, and the chat says why: "${notice(app)}"`, sent(app) === before && !coming(app) && notice(app) === LOOKS);
        const guess = app.find(".guess");
        // With the note about credits still to be read there is no guess yet either.
        const isGuessing = words === "Solve This Stage" && !ask.includes("noted=0");
        check(isGuessing ? "the guess can be written meanwhile" : "and no more than that", isGuessing ? app.focused() === guess?.querySelector("textarea") : guess === null);
        if (isGuessing) {
          await app.press(app.button("Show me the Answer", ".guess"));
          check(`and does not go out yet, as the box says: "${guess!.querySelector(".why-not")!.textContent}"`, sent(app) === before && app.find(".guess") === guess && guess!.querySelector(".why-not")!.textContent === LOOKS);
        }
        go();
        held = null;
        await until("answer about Claude", () => isTold);
        await wait(100);
        if (why) {
          check(`${ask}: once it is known why Claude cannot be asked, that stands there alone: "${notice(app)}"`, notice(app) === "" && app.find(".chat")!.textContent!.includes(why));
          continue;
        }
        await app.press(guess ? app.button("Show me the Answer", ".guess") : button(app));
        await until("request", () => sent(app) > before);
        check(`"${words}" pressed again goes out, once: ${sent(app) - before}, "${notice(app)}"`, sent(app) === before + 1 && notice(app) === "");
        await answered(app);
      }
    });
  }
};

/** As long as a brief can be, in a window that is as small as BOB's can be: the stage that is open is what the learner came for. */
const longBrief: Scenario = async ({ check }) => {
  const sentence = "Each of the 120 warehouses sends its stock every 15 minutes, and a sale has to lower it within 2 seconds. ";
  const brief = `Design the stock system of a shop.\n\n${sentence.repeat(90)}`.slice(0, 8000).trim();
  for (const stage of [1, 6, 9]) {
    const app = await inApp({ width: 960, height: 650 }, `attempt=${stage}`, (own) => ({
      attempt: async (ask) => {
        const found = await own.attempt(ask);
        return found && { ...found, brief };
      },
      challenges: async () => (await own.challenges(null)).map((each) => ({ ...each, brief: each.own ? brief.replace(/[.\n]/g, "") : brief })),
    }));
    await during(check, app, async () => {
      const rows = app.all(".challenges .row");
      check(`Home has a row for each question, none higher than the others: ${rows.map((each) => Math.round(each.getBoundingClientRect().height)).join()}`, new Set(rows.map((each) => Math.round(each.getBoundingClientRect().height))).size === 1);
      const page = app.page().document.documentElement;
      check(`and nothing of it is wider than the window: ${page.scrollWidth} of ${page.clientWidth}`, page.scrollWidth <= page.clientWidth);
      await app.open("News feed");
      const shown = (when: string) => {
        const { top, bottom } = app.field()!.getBoundingClientRect();
        const { top: from, bottom: to } = app.find(".document .scroll")!.getBoundingClientRect();
        check(`stage ${stage}, ${when}: its field shows, ${Math.round(top)} to ${Math.round(bottom)} in ${Math.round(from)} to ${Math.round(to)}`, app.isReached(app.field()) && top >= from && bottom <= to);
      };
      shown("as the board opens");
      for (const view of ["Document", "Both", "Canvas", "Document", "Canvas", "Both"]) {
        await app.view(view);
        await wait(100);
        if (view !== "Canvas") shown(`with "${view}"`);
      }
      await app.press(app.field()!);
      app.page().document.execCommand("insertText", false, " one two three four five six seven");
      // By a press on the button, with the focus in the chat.
      await app.press(app.button("Chat"));
      box(app).focus();
      for (const view of ["Document", "Both"]) {
        await app.view(view);
        await wait(100);
        shown(`with "${view}" from the chat`);
      }
      // Whoever has gone up to read the brief is left there.
      const document = app.find(".document .scroll")!;
      for (const view of ["Document", "Both"]) {
        document.scrollTop = 200;
        await wait(100);
        await app.view(view);
        await wait(100);
        check(`stage ${stage}: with "${view}" the brief that is being read stays: ${document.scrollTop}`, document.scrollTop === 200 && app.find(".document .scroll") === document);
      }
      // Lines in place of spaces, so the text is as long as before. In stage 1 the chat's pickers are the first that WebKit draws in this
      // process, see Writing in Document.tsx, and nothing was typed since they came.
      await app.press(app.field()!);
      const [low, long] = [app.field()!.clientHeight, app.field()!.value.length];
      for (let n = 0; n < 6; n++) {
        const space = app.field()!.value.lastIndexOf(" ");
        app.field()!.setSelectionRange(space, space + 1);
        app.page().document.execCommand("insertText", false, "\n");
        await wait(30);
      }
      await wait(100);
      const { clientHeight: high, scrollHeight: needs, value } = app.field()!;
      check(`stage ${stage}: the field grows with a text that is no longer than before: ${low} and ${high} high, it needs ${needs}`, value.length === long && high > low && needs <= high);
      // Whoever writes a long answer, with the name of the stage scrolled away above it.
      await app.press(app.field()!);
      app.page().document.execCommand("insertText", false, "a line\n".repeat(16));
      await wait(100);
      document.scrollTop += app.field()!.closest(".stage")!.getBoundingClientRect().top - document.getBoundingClientRect().top + 40;
      await wait(100);
      const [at, height] = [document.scrollTop, app.field()!.clientHeight];
      app.page().document.execCommand("insertText", false, "\none more");
      await wait(100);
      check(`stage ${stage}: a line more in the field moves nothing: ${at} and ${document.scrollTop}, ${height} and ${app.field()!.clientHeight} high`, document.scrollTop === at && app.field()!.clientHeight > height);
      const next = STAGES[stage % STAGES.length]!;
      await app.stage(next);
      check(`${next} opened by its number shows too`, app.isReached(app.field()) && app.focused() === app.field());
      const { scrollHeight, clientHeight } = document;
      check(`the whole brief can be read by scrolling: ${scrollHeight} px in ${clientHeight}`, app.find(".document .brief")!.textContent === brief && scrollHeight > clientHeight);
    });
  }
};

export const STOPPING: Readonly<Record<string, Scenario>> = {
  stopsend: inTurn(stopped({ width: 1320, height: 840 }), stopped({ width: 960, height: 650 }), byKey),
  leavesend: leaves,
  comparenothing: ofNothing,
  looksend: looks,
  longbrief: longBrief,
};
