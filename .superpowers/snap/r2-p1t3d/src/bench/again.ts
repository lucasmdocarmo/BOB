// What costs a second request for the same thing, or a stage that nobody has read, by one press too many; and the ways to BOB's solution
// that stand under the buttons. Tried in the whole app, as in challenge.ts.
import { STAGES } from "../challenge/stages.ts";
import { during, inApp, inTurn, until, type App } from "./challenge.ts";
import { WIDE, answered, canAsk, change, coming, hold, last, said, sent, why } from "./finish.ts";
import { wait } from "./hand.ts";
import { type Scenario } from "./scenarios.ts";

const buttons = (app: App) => app.all(".stage-buttons .btn").map((each) => each.textContent).join(" / ");
/** The small way under the buttons, and any in the chat, where none is to be. */
const way = (app: App) => app.all(":is(.document .do, .foot) .way button").map((each) => each.textContent).join(" / ");
const inChat = (app: App) => app.all(".chat button").filter((each) => ["Show me the Answer", "Show another way"].includes(each.textContent ?? "") && !each.closest(".guess")).length;
const press = (app: App) => app.press(app.all(":is(.document .do, .foot) .way button")[0]!);
const clear = async (app: App) => {
  await app.press(app.button("Clear Chat", ".chat"));
  await app.press(app.button("Clear all?", ".chat"));
  await until("empty chat", () => said(app).length === 0);
};

/** The answer to a question of one's own is long here. */
const end = async (app: App) => {
  for (let n = 0; n < 80 && coming(app); n++) await wait(250);
};

/** Whatever is in the chat, a stage that was reviewed or solved has a way to a solution, in every view. */
const ways: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=6");
  await during(check, app, async () => {
    await app.open("News feed");
    await canAsk(app);
    check(`before a review there is none: "${way(app)}"`, way(app) === "" && buttons(app) === "Solve This Stage / Submit Answer");
    await app.press(app.button("Submit Answer"));
    await until("question", () => coming(app));
    await answered(app);
    await wait(400);
    check(`reviewed and not solved: "${way(app)}", and none in the chat: ${inChat(app)}`, way(app) === "Show me the Answer" && inChat(app) === 0);
    await clear(app);
    check(`it stays when the chat is cleared: "${way(app)}"`, way(app) === "Show me the Answer");
    for (const view of ["Document", "Canvas", "Both"]) {
      await app.view(view);
      const link = app.all(".way button").find((each) => each.textContent === "Show me the Answer");
      check(`in the view ${view} it can be pressed`, way(app) === "Show me the Answer" && app.isReached(link));
    }
    await change(app, "One thing");
    check(`changed after that: "${way(app)}"`, way(app) === "Show me the Answer");
    app.all(".way button")[0]!.focus();
    await hold(app, (repeats) => repeats === 5);
    await until("question", () => coming(app));
    check(`while the answer comes there is none, and the focus is not on the page: "${way(app)}", ${app.focused()?.tagName}`, way(app) === "" && app.focused() !== app.page().document.body);
    await answered(app);
    check(`nor while the solution waits: "${way(app)}", ${sent(app)} sent`, way(app) === "" && sent(app) === 2 && last(app).about?.aim === "solve");
    await app.press(app.button("Apply", ".proposed"));
    await until("way", () => way(app) !== "");
    check(`with the solution on the board: "${way(app)}", in the chat ${inChat(app)}`, way(app) === "Show another way" && inChat(app) === 0);
    await press(app);
    await answered(app);
    check(`that asks for another: ${JSON.stringify(last(app).about)}`, last(app).about?.another === true && way(app) === "");
    await app.press(app.button("Discard", ".proposed"));
    await wait(60);
    check(`and one that was discarded is not the last: "${way(app)}"`, way(app) === "Show another way");
    await clear(app);
    check(`also with an empty chat: "${way(app)}"`, way(app) === "Show another way");
    await app.stage("Enhancements");
    check(`the next stage has none: "${way(app)}"`, way(app) === "");
    // What was drawn since then may have been for another stage.
    const marks = () => app.all(".stages button").map((each) => each.getAttribute("aria-label")!).filter((each) => /submitted/.test(each)).join();
    check(`a stage that is not open does not say that it has changed: "${marks()}"`, marks() === "Stage 6, System Design, submitted, not ready yet");
    await app.stage("System Design");
    check(`the open one does: "${marks()}"`, marks() === "Stage 6, System Design, submitted, changed since, not ready yet");
  });
};

/** In a question with a lesson the way leads there as the button did, and a stage that the lesson solved has the other way too. */
const taught: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=1&lesson=news-feed");
  await during(check, app, async () => {
    await app.open("News feed");
    await canAsk(app);
    await change(app, "Reads");
    await app.press(app.button("Submit Answer"));
    await answered(app);
    const count = sent(app);
    await press(app);
    check("it asks for a guess first, as the button did, and Claude for nothing", app.find(".before-lesson") !== null && sent(app) === count);
    await app.press(app.button("Show me the Answer", ".before-lesson"));
    await until("lesson", () => app.find(".over-board h2"));
    await app.press(app.button("Put this on my board"));
    await until("way", () => way(app) !== "");
    check(`solved by the lesson: "${way(app)}"`, way(app) === "Show another way");

    // The same line twice, before the lesson.
    await app.stage("Core Entities");
    const box = async (line: string) => {
      await app.press(app.button("Solve This Stage"));
      if (line) await app.type(line);
      await app.press(app.button("Check my Answer", ".before-lesson"));
    };
    await box("A post");
    await until("question", () => coming(app));
    await app.press(app.button("Stop", ".chat"));
    await until("end", () => !coming(app));
    await box("");
    await until("second request", () => sent(app) === count + 2);
    check("a check that was stopped can be asked again", true);
    await until("question", () => coming(app));
    await end(app);
    await box("");
    await wait(100);
    check(`one that was answered cannot: "${app.find(".before-lesson .why-not")?.textContent}", ${sent(app) - count} sent`, sent(app) === count + 2 && /checked this line already/.test(app.find(".before-lesson .why-not")?.textContent ?? ""));
  });
};

/** Claude looks at one line of the learner's once, as long as the board and the words are the same. */
const checks: Scenario = async ({ check }) => {
  const app = await inApp({ width: 1320, height: 840 }, "attempt=6");
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await canAsk(app);
    const line = () => app.find(".guess textarea") as HTMLTextAreaElement;
    const under = () => app.find(".guess .why-not")?.textContent ?? "";
    const again = async () => {
      if (!app.find(".guess")) await app.press(app.button("Solve This Stage"));
      await app.press(app.button("Check my Answer", ".guess"));
      await wait(100);
    };
    await app.press(app.button("Solve This Stage"));
    await app.type("A cache");
    await app.press(app.button("Check my Answer", ".guess"));
    await until("question", () => coming(app));
    await end(app);
    const answer = said(app).at(-1)!;
    app.find(".talk")!.scrollTop = 0;
    await again();
    check(`the same line a second time: ${sent(app)} sent, "${under()}"`, sent(app) === 1 && /checked this line already/.test(under()));
    const [talk, at] = [app.find(".talk")!.getBoundingClientRect(), answer.getBoundingClientRect()];
    check("the chat goes to the answer, and the line can be made better", at.top >= talk.top - 1 && at.top < talk.bottom - 20 && line().value === "A cache" && app.isReached(line()));
    await app.press(line());
    await app.type("s");
    check(`with another letter the words go: "${under()}"`, under() === "");
    await again();
    await until("request", () => sent(app) === 2);
    check(`and it goes out: ${JSON.stringify(last(app).text)}`, last(app).text.endsWith("\nA caches"));
    await end(app);
    b.bob.place({ piece: "cache" }, null);
    await b.hand.quiet();
    await again();
    await until("request", () => sent(app) === 3);
    check("so does the same line about another board", last(app).text.endsWith("A caches"));
    await end(app);
    await clear(app);
    await again();
    await until("request", () => sent(app) === 4);
    check("and one whose answer is gone", true);
    await end(app);

    // No words for the drawing: that is said, and the press does not just fail.
    const { design } = b.bob;
    b.bob.design = () => {
      throw new Error("No words for it.");
    };
    await again();
    await until("reason", () => app.find(".chat")!.textContent!.includes("No words for it."));
    b.bob.design = design;
    check(`a drawing that has no words is said to have none: ${sent(app)} sent`, sent(app) === 4);
  });
};

/** A key that goes down and up, as WebKit makes a press of it: Enter with the first, Space with the second. */
async function tap(app: App, key: "Enter" | " "): Promise<void> {
  const on = app.focused();
  if (app.key(key) && on?.tagName === "BUTTON" && on === app.focused()) on.click();
  await wait(40);
}

/** "Next Stage" pressed twice opens one stage, and submits nothing there. */
const twice: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=6");
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await canAsk(app);
    await app.press(app.button("Submit Answer"));
    await answered(app);
    const right = () => app.all(".stage-buttons .btn")[1]!;
    for (const view of ["Both", "Document", "Canvas"]) {
      for (const by of ["mouse", "Enter", "Space"]) {
        await app.stage("System Design");
        await app.view(view);
        await until("next", () => right().textContent === "Next Stage");
        await wait(1700);
        const again = () => (by === "mouse" ? app.press(right()) : tap(app, by === "Enter" ? "Enter" : " "));
        if (by !== "mouse") right().focus();
        await again();
        const opened = app.current();
        // Two quick ones, and one about a second later.
        for (const ms of [120, 400, 550]) {
          await wait(ms);
          await again();
        }
        await wait(200);
        check(`${view}, ${by}: ${opened}, then ${app.current()}, ${sent(app)} sent`, opened === STAGES[6] && app.current() === STAGES[6] && sent(app) === 1 && !coming(app));
      }
    }
    await app.view("Both");
    await wait(1700);
    await app.press(app.button("Submit Answer"));
    await until("request", () => sent(app) === 2);
    check("and whoever means it submits it", last(app).about?.stage === 7);
    await answered(app);

    // Who draws is pressing nothing any more.
    await wait(1700);
    await app.press(right());
    b.bob.place({ piece: "cache" }, null);
    await b.hand.quiet();
    await app.press(app.button("Submit Answer"));
    await wait(300);
    check(`a piece ends the wait, as words do: ${app.current()}, ${sent(app)} sent`, app.current() === STAGES[7] && sent(app) === 3);
    await answered(app);
  });
};

/** Stages that were submitted are turned like pages, up to one that was not: there the next press would send something. */
const pages: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=6");
  await during(check, app, async () => {
    await app.open("News feed");
    await canAsk(app);
    for (const name of STAGES.slice(0, 3)) {
      await app.stage(name);
      await app.press(app.button("Submit Answer"));
      await answered(app);
    }
    const right = () => app.all(".stage-buttons .btn")[1]!;
    for (const [view, by] of [["Both", "mouse"], ["Canvas", "mouse"], ["Canvas", "Enter"]] as const) {
      await app.stage(STAGES[0]!);
      await app.view(view);
      await wait(1700);
      const seen: string[] = [];
      if (by === "Enter") right().focus();
      for (let n = 0; n < 5; n++) {
        await (by === "mouse" ? app.press(right()) : tap(app, "Enter"));
        seen.push(app.current());
        await wait(120);
      }
      check(`${view}, ${by}: ${seen.join(", ")}; ${sent(app)} sent`, seen.join() === [1, 2, 3, 3, 3].map((at) => STAGES[at]).join() && sent(app) === 3 && !coming(app));
    }
  });
};

/** While the chat is being cleared nothing can be asked, and the press says so. */
const clearing: Scenario = async ({ check }) => {
  let done = () => {};
  const held = new Promise<void>((on) => (done = on));
  const app = await inApp(WIDE, "attempt=6", (own) => ({ clear_chat: async (ask) => (await held, own.clear_chat(ask)) }));
  await during(check, app, async () => {
    await app.open("News feed");
    await canAsk(app);
    await app.press(app.button("Submit Answer"));
    await answered(app);
    await change(app, "One thing");
    await wait(800);
    await app.press(app.button("Clear Chat", ".chat"));
    await app.press(app.button("Clear all?", ".chat"));
    await app.press(app.button("Submit Answer"));
    await wait(100);
    check(`the reason stands under the buttons: "${why(app)}"`, why(app) !== "" && sent(app) === 1);
    done();
    await until("empty chat", () => said(app).length === 0);
    await wait(60);
    check(`and goes with that: "${why(app)}"`, why(app) === "");
  });
};

export const AGAIN: Readonly<Record<string, Scenario>> = { againways: inTurn(ways, taught), againcheck: checks, againnext: inTurn(twice, pages), againclear: clearing };
