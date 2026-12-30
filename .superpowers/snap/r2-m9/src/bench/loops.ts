// What asked Claude for the same thing again and again, or left the learner with no way on: a solution that no longer fits, a review without
// a verdict, and presses that have an answer already. Tried in the whole app, as in challenge.ts.
import type { Change, SendChat } from "../api/types.ts";
import { during, inApp, inTurn, until, type App } from "./challenge.ts";
import { WIDE, answered, box, canAsk, change, coming, last, notice, said, sent, why } from "./finish.ts";
import { wait } from "./hand.ts";
import type { Bench, Scenario } from "./scenarios.ts";

const cards = (app: App) => app.all(".chat .proposed");
const names = (on: HTMLElement | undefined) => (on ? [...on.querySelectorAll("button")].map((each) => each.textContent).join() : "no card");
const text = (on: HTMLElement | undefined) => (on?.innerText ?? "nothing").replace(/\s*\n\s*/g, " / ");
const pressOn = (app: App, words: string, on: HTMLElement) => app.press([...on.querySelectorAll("button")].find((each) => each.textContent === words)!);
const marks = (app: App) => app.all(".layer > .step-mark").filter((mark) => !mark.hidden).length;
const isGuessing = (app: App) => app.find(".guess") !== null;

type Proposing = { edits: Change[]; dropped?: number };
/** The app with a Claude that proposes what `make` gives: null for nothing at all, and undefined to leave its answer as it is. */
const proposing = (make: (of: (element: string) => string, question: SendChat) => Proposing | null | undefined, more: Partial<ReturnType<NonNullable<Parameters<typeof inApp>[2]>>> = {}) =>
  inApp(WIDE, "attempt=6", (own) => ({
    ...more,
    send_chat: async (question) => {
      const reply = await own.send_chat(question);
      const { pieces, groups, drawn, links } = question.design;
      const all = [...pieces, ...groups, ...drawn, ...links];
      const made = make((element) => all.find((each) => each.element === element)?.id ?? "p99", question);
      if (made === undefined) return reply;
      const parts = Object.fromEntries(all.map(({ id, element }) => [id, element]));
      const proposal = made && { edits: made.edits, dropped: made.dropped ?? 0 };
      return { ...reply, messages: reply.messages.map((message) => (message.role === "claude" ? { ...message, parts: { ...message.parts, ...parts }, proposal, state: proposal && ("open" as const) } : message)) };
    },
  }));
/** There is such an arrow already. */
const there = (of: (element: string) => string): Change[] => [{ do: "connect", from: of("p-body"), to: of("q-body"), label: "reads", later: false, why: "" }];

const atDesign = async (app: App): Promise<Bench> => {
  const b = await app.open("News feed");
  await canAsk(app);
  await app.stage("System Design");
  return b;
};
const solve = async (app: App, b: Bench) => {
  await app.press(app.button("Solve This Stage"));
  await app.press(app.button("Show me the Answer", ".guess"));
  await answered(app);
  await b.hand.quiet(200);
};
const ask = async (app: App, words: string) => {
  await app.press(box(app));
  await app.type(words);
  app.key("Enter");
  await answered(app);
};

const UNFIT = "BOB's answer in the chat no longer fits your drawing. Press Discard there first.";
const NO_LONGER = "This no longer fits your drawing.";
const ANSWERED = "Claude has answered this already. Its answer is in the chat.";
const SPENT = `${ANSWERED} Change something first to ask again.`;

/** What an open solution was about is erased, or it is there already: the card says so, and there is a way on. */
const unfit: Scenario = async ({ check }) => {
  for (const how of ["erased", "there already"]) {
    const app = await proposing((of, { about }) => (about?.aim !== "solve" ? undefined : { edits: how === "erased" ? [{ do: "swap", of: of("q-body"), part: "Valkey", kind: "cache", why: "" }] : there(of) }));
    await during(check, app, async () => {
      const b = await atDesign(app);
      await solve(app, b);
      if (how === "erased") {
        check(`${how}: before that it can be applied: ${names(cards(app)[0])}`, names(cards(app)[0]) === "Explain,Apply,Discard");
        const live = b.editor.getSceneElementsIncludingDeleted();
        b.editor.updateScene({ elements: live.map((e) => (e.id.startsWith("q") ? { ...e, isDeleted: true, version: e.version + 1, versionNonce: e.versionNonce + 1 } : e)) as never });
        await b.hand.quiet(500);
      }
      check(`${how}: the card says so in one line, and has Discard: "${text(cards(app)[0])}"`, text(cards(app)[0]) === `Claude proposed 1 change. / ${NO_LONGER} / Discard`);
      const was = sent(app);
      await app.press(app.button("Solve This Stage"));
      await wait(100);
      check(`${how}: Solve asks nothing, and says what to press: ${sent(app) - was}, "${why(app)}"`, sent(app) === was && !isGuessing(app) && why(app) === UNFIT);
      await pressOn(app, "Discard", cards(app)[0]!);
      check(`${how}: it is discarded: "${text(cards(app)[0])}", and the words about it go: "${why(app)}"`, text(cards(app)[0]).endsWith("Discarded") && names(cards(app)[0]) === "" && why(app) === "");
      if (how === "there already") {
        await app.press(app.button("Solve This Stage"));
        await wait(200);
        check(`${how}: it never fitted, so the same request is not sent again: ${sent(app) - was}, "${why(app)}"`, sent(app) === was && !isGuessing(app) && why(app) === SPENT);
        await app.press(app.field()!);
        await app.type("A cache");
      }
      await solve(app, b);
      check(`${how}: then the stage can be solved again: ${sent(app) - was}, ${cards(app).length} cards`, sent(app) - was === 1 && cards(app).length === 2);
      check(`${how}: as before, and not in a different way, which there may not be: ${last(app).about?.another}`, last(app).about?.another === false);
    });
  }
};

/** The missing connections come, and none of them fits. */
const joins: Scenario = async ({ check }) => {
  let n = 0;
  const alone: Change = { do: "add", id: "n1", part: "Redis", kind: "cache", name: "Alone", group: null, near: null, why: "" };
  const app = await proposing((of, { about }) => (about?.aim !== "solve" ? undefined : { edits: n++ === 0 ? [alone] : there(of) }));
  await during(check, app, async () => {
    const b = await atDesign(app);
    await solve(app, b);
    await pressOn(app, "Apply", cards(app)[0]!);
    await b.hand.quiet(500);
    await app.press(app.button("Add the missing connections"));
    await answered(app);
    await b.hand.quiet(400);
    check(`connections that do not fit say so, and can be discarded: "${text(cards(app)[1])}"`, text(cards(app)[1]) === `Claude proposed 1 change. / ${NO_LONGER} / Discard`);
    const was = sent(app);
    await pressOn(app, "Discard", cards(app)[1]!);
    await b.hand.quiet(400);
    check(`they never fitted, so the same is not asked again: ${text(cards(app)[0])}`, text(cards(app)[0]).includes(ANSWERED) && !text(cards(app)[0]).includes("Add the missing connections"));
    check(`after it the solution before it is taught again, and says which piece has no arrow: ${text(cards(app)[0])}`, names(cards(app)[0]).includes("Teach Me") && text(cards(app)[0]).includes("no connection yet: Alone"));
    await app.press(app.button("Show another way", ".way"));
    await answered(app);
    check(`and another way can be asked for: ${sent(app) - was}`, sent(app) - was === 1);
  });
};

/** A whole review in which Claude says nothing of the stage. */
const review: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=1");
  await during(check, app, async () => {
    await app.open("News feed");
    await canAsk(app);
    await change(app, "no verdict here");
    await app.press(app.button("Submit Answer"));
    await answered(app);
    await wait(200);
    const buttons = () => app.all(".stage-buttons .btn").map((each) => each.textContent).join();
    const [first, stage] = [sent(app), app.current()];
    check(`the stage is submitted without a verdict: ${buttons()}, "${app.find(".document .stage.open header, .document .stage.open")?.textContent?.includes("Submitted")}"`, first === 1 && !buttons().includes("Submit Answer"));
    const print = (await app.kept()).answers[0]!;
    check(`the library has the print of it, and no verdict: ${print.judged !== null}, ${print.ready}`, print.judged !== null && print.ready === null);
    // Changed, and back: it is the same answer.
    const words = app.field()!.value;
    await change(app, " more");
    check(`another answer can be submitted: ${buttons()}`, buttons().includes("Submit Answer"));
    await app.press(app.field()!);
    app.page().document.execCommand("selectAll");
    app.page().document.execCommand("insertText", false, words);
    await wait(100);
    check(`the same one again cannot: ${buttons()}`, !buttons().includes("Submit Answer") && sent(app) === first && app.current() === stage);
    // After a new start too.
    await until("saved answer", () => app.state().startsWith("Saved"));
    await app.start();
    await app.open("News feed");
    await canAsk(app);
    check(`nor after a new start: ${buttons()}`, !buttons().includes("Submit Answer"));

    // The comparison keeps its button. It leads to the answer that is there.
    await app.stage("Any Questions?");
    await app.press(app.button("Compare with a strong answer"));
    await answered(app);
    const was = sent(app);
    await ask(app, "What would you change?");
    const talk = app.find(".talk")!;
    talk.scrollTop = talk.scrollHeight;
    await wait(100);
    await app.press(app.button("Compare with a strong answer"));
    await wait(200);
    const compared = said(app).at(-3)!.getBoundingClientRect();
    check(`the same comparison is not made again, and the one that is there comes into view: ${sent(app) - was}, "${why(app)}", ${Math.round(compared.top - talk.getBoundingClientRect().top)}`, sent(app) - was === 1 && why(app).startsWith("Nothing has changed") && compared.top >= talk.getBoundingClientRect().top - 2 && compared.top < talk.getBoundingClientRect().bottom - 40);
  });
};

/** What the core drops from the answer to Explain comes when the app does not say that it is one. */
const explains: Scenario = async ({ check }) => {
  const isSaid = (question: SendChat) => question.explains;
  const app = await proposing((of, question) => (question.text.startsWith("Explain") && !isSaid(question) ? { edits: [{ do: "rename", of: of("p-body"), name: "Other", why: "" }] } : undefined));
  await during(check, app, async () => {
    const b = await atDesign(app);
    await solve(app, b);
    check(`a solution is no explanation: ${isSaid(last(app))}`, isSaid(last(app)) === false);
    const was = marks(app);
    await pressOn(app, "Explain", cards(app)[0]!);
    await answered(app);
    await b.hand.quiet(200);
    check(`Explain says that it is one, and its card stays the newest: ${isSaid(last(app))}, ${cards(app).map(names).join(" / ")}, ${marks(app)} marks`, isSaid(last(app)) === true && cards(app).map(names).join(" / ") === "Explain,Apply,Discard" && marks(app) === was);
    await pressOn(app, "Discard", cards(app)[0]!);
    await app.press(box(app));
    await app.type("Explain a cache");
    app.key("Enter");
    await until("question", () => coming(app));
    check(`the word alone, typed by the learner, says nothing: ${isSaid(last(app))}`, isSaid(last(app)) === false);
  });
};

/** Two presses for the same thing: another way when there is none, and a solution of which BOB could use nothing. */
const another: Scenario = async ({ check }) => {
  const none = await proposing((_, { about }) => (about?.aim === "solve" && about.another ? null : undefined));
  await during(check, none, async () => {
    const b = await atDesign(none);
    await solve(none, b);
    await pressOn(none, "Apply", cards(none)[0]!);
    await b.hand.quiet(300);
    const was = sent(none);
    const press = async () => {
      // While an answer comes no other way is offered.
      await until("end", () => !coming(none));
      await none.press(none.button("Show another way", ".way"));
      await wait(200);
    };
    await press();
    await answered(none);
    await press();
    check(`"Show another way" goes to the answer that there is none: ${sent(none) - was}, "${why(none)}"`, sent(none) - was === 1 && why(none) === SPENT);
    await none.press(none.field()!);
    await none.type(" and more");
    await press();
    check(`with another answer it is asked again: ${sent(none) - was}`, sent(none) - was === 2);
    await until("end", () => !coming(none));
  });
};
const useless: Scenario = async ({ check }) => {
  const app = await proposing((_, { about }) => (about?.aim === "solve" ? { edits: [], dropped: 3 } : undefined));
  await during(check, app, async () => {
    const b = await atDesign(app);
    await solve(app, b);
    const was = sent(app);
    await app.press(app.button("Solve This Stage"));
    await wait(200);
    check(`Solve goes to the answer of which BOB could use nothing: ${sent(app) - was}, "${why(app)}", a guess: ${isGuessing(app)}`, sent(app) === was && !isGuessing(app) && why(app) === SPENT);
    await app.press(app.field()!);
    await app.type("A cache");
    await solve(app, b);
    check(`with another answer it is asked again: ${sent(app) - was}`, sent(app) - was === 1);
  });
};

/** A solution waits, and something newer is marked. */
const older: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=6");
  await during(check, app, async () => {
    const b = await atDesign(app);
    await solve(app, b);
    await ask(app, "What would you change?");
    await b.hand.quiet(300);
    const was = sent(app);
    await app.press(app.button("Solve This Stage"));
    check(`the words name the button that is on the card: ${names(cards(app)[0])}, "${why(app)}"`, sent(app) === was && names(cards(app)[0]) === "Show these changes,Discard" && why(app) === "BOB's answer is waiting in the chat. Press Show these changes there.");
    await pressOn(app, "Show these changes", cards(app)[0]!);
    await b.hand.quiet(300);
    await app.press(app.button("Solve This Stage"));
    check(`and once it is marked, the other: "${why(app)}"`, names(cards(app)[0]).startsWith("Apply") && why(app) === "BOB's answer is waiting in the chat. Press Apply there.");
  });
};

/** The three questions of the window that teaches. */
const steps: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=6");
  await during(check, app, async () => {
    const b = await atDesign(app);
    await solve(app, b);
    await pressOn(app, "Apply", cards(app)[0]!);
    await b.hand.quiet(300);
    await app.press(app.button("Teach Me"));
    await until("step", () => app.find(".teach h3"));
    await wait(200);
    const ended = async () => {
      await until("question", () => coming(app));
      for (let n = 0; n < 8 && coming(app); n++) await until("answer", () => !coming(app)).catch(() => {});
      await wait(100);
    };
    const words = () => app.find(".teach .said-of")?.textContent;
    const was = sent(app);
    for (const asks of ["Explain more", "Make it simpler", "Give an example"]) {
      const before = sent(app);
      await app.press(app.button(asks, ".teach"));
      await ended();
      const { explains: isIt, text: question } = last(app);
      await app.press(app.button(asks, ".teach"));
      await wait(200);
      check(`"${asks}" twice on one step is asked once, and leads to its answer: ${sent(app) - before}, "${words()}"`, sent(app) - before === 1 && words() === ANSWERED && question.startsWith(asks));
      check(`"${asks}" sends no proposal along: ${isIt}`, isIt === false);
      if (coming(app)) await ended();
    }
    await app.press(app.button("Next", ".teach"));
    await app.press(app.button("Explain more", ".teach"));
    await ended();
    check(`the next step is another question: ${sent(app) - was}, "${words()}"`, sent(app) - was === 4);
  });
};

/** While BOB looks for Claude nothing can be asked, so nothing is opened for it either. */
const elsewhere: Scenario = async ({ check }) => {
  let slow = 0;
  const app = await inApp(WIDE, "attempt=6", (own) => ({ claude_status: async (ask) => (await wait(slow), own.claude_status(ask)) }));
  await during(check, app, async () => {
    const b = await atDesign(app);
    await solve(app, b);
    await app.stage("Data Flow");
    slow = 4000;
    await app.start();
    const again = await app.open("News feed");
    await until("card", () => cards(app).length > 0);
    await again.hand.quiet(300);
    const was = sent(app);
    await pressOn(app, "Explain", cards(app)[0]!);
    await wait(100);
    check(`Explain says why it cannot ask, and leaves the stage: ${app.current()}, "${notice(app)}"`, app.current() === "Data Flow" && sent(app) === was && notice(app).startsWith("BOB is still looking for Claude"));
    await canAsk(app);
    await pressOn(app, "Explain", cards(app)[0]!);
    await until("request", () => sent(app) - was === 1);
    check(`once it can, it opens the stage of the card: ${app.current()}`, app.current() === "System Design" && last(app).about?.stage === 6);
    await answered(app).catch(() => {});
  });
};

export const LOOPS: Readonly<Record<string, Scenario>> = {
  "loops unfit": unfit,
  "loops joins": joins,
  "loops review": review,
  "loops explains": explains,
  "loops another": inTurn(another, useless),
  "loops older": older,
  "loops steps": steps,
  "loops elsewhere": elsewhere,
};
