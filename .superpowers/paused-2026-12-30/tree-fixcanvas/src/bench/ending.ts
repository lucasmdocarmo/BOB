// The pieces that a solution leaves without an arrow, and the end of a question: the panel, and that nothing gets there by a slip. Tried
// in the whole app, as in challenge.ts.
import type { Change } from "../api/types.ts";
import { STAGES } from "../challenge/stages.ts";
import { during, inApp, inTurn, until, type App } from "./challenge.ts";
import { WIDE, answered, box, canAsk, change, coming, hold, last, openEmpty, said, sent } from "./finish.ts";
import { wait } from "./hand.ts";
import { live, type Scenario } from "./scenarios.ts";

const buttons = (app: App) => app.all(".stage-buttons .btn").map((each) => each.textContent).join(" / ");
const JOIN = "Add the missing connections";

/** Nine pieces and three arrows, as Claude once gave them. */
const [PIECES, ARROWS, REST] = [
  [["Client", "client", "Client app"], ["API gateway", "gateway", "API gateway"], ["Service", "service", "Metadata service"], ["PostgreSQL", "database", "Metadata DB"], ["Amazon S3", "object-storage", "Blob storage"], ["Redis", "cache", "Cache"], ["Apache Kafka", "event-log", "Change queue"], ["Service", "service", "Notification service"], ["Worker", "worker", "Background workers"]],
  [["Client app", "API gateway"], ["API gateway", "Metadata service"], ["Client app", "Blob storage"]],
  [["Metadata service", "Metadata DB"], ["Metadata service", "Cache"], ["Metadata service", "Change queue"], ["Change queue", "Notification service"], ["Change queue", "Background workers"]],
] as const;
const WHY = "It has a reason.";

/** `Add the missing connections` stands for what BOB found, goes out as one request, and is there only while it says something true. */
const loose: Scenario = async ({ check }) => {
  const app = await inApp({ width: 1320, height: 840 }, "attempt=0", (own) => ({
    send_chat: async (ask) => {
      const reply = await own.send_chat(ask);
      const { pieces } = ask.design;
      const isRest = ask.text.startsWith(JOIN);
      const idOf = (name: string) => (isRest ? pieces.find(({ label }) => label === name)!.id : `n${PIECES.findIndex((each) => each[2] === name) + 1}`);
      const edits: Change[] = [
        ...(isRest ? [] : PIECES.map(([part, kind, name], n): Change => ({ do: "add", id: `n${n + 1}`, part, kind, name, group: null, near: n ? `n${n}` : null, why: WHY }))),
        ...(isRest ? REST : ARROWS).map(([from, to]): Change => ({ do: "connect", from: idOf(from), to: idOf(to), label: "", later: false, why: WHY })),
      ];
      const parts = Object.fromEntries(pieces.map(({ id, element }) => [id, element]));
      return { ...reply, messages: reply.messages.map((message) => (message.proposal ? { ...message, parts, proposal: { edits, dropped: 0 } } : message)) };
    },
  }));
  await during(check, app, async () => {
    const b = await openEmpty(app);
    await canAsk(app);
    await app.stage("System Design");
    const cards = () => said(app).flatMap((each) => [...each.querySelectorAll<HTMLElement>(".proposed")]);
    /** The words, and under which of the cards they stand. */
    const words = () => cards().flatMap((each, n) => [...each.querySelectorAll("p")].filter((p) => /no connection yet/.test(p.textContent ?? "")).map((p) => `${n + 1}: ${p.textContent}`)).join(" / ");
    const offers = () => app.all(".chat button").filter((each) => each.textContent === JOIN).length;
    const FIVE = "5 pieces have no connection yet: Metadata DB, Cache, Change queue, Notification service and 1 more.";
    const settled = async () => {
      await b.hand.quiet();
      await wait(450);
    };

    await app.press(app.button("Solve This Stage"));
    await app.press(app.button("Show me the Answer", ".guess"));
    await answered(app);
    check(`a solution that waits for "Apply" has no such words: "${words()}"`, words() === "" && offers() === 0);
    await app.press(app.button("Apply", ".proposed"));
    await settled();
    check(`applied, BOB says which pieces it left alone: "${words()}"`, words() === `1: ${FIVE}` && offers() === 1);
    const [join, talk] = [app.button(JOIN, ".chat").getBoundingClientRect(), app.find(".talk")!.getBoundingClientRect()];
    check("the button is whole in the chat", join.left >= talk.left && join.right <= talk.right && join.bottom <= talk.bottom);

    const count = sent(app);
    app.button(JOIN, ".chat").focus();
    await hold(app, (repeats) => repeats === 5);
    await until("question", () => coming(app));
    check(`while its answer is on its way it is not there, and the focus is in the chat's box: ${app.focused()?.getAttribute("aria-label")}`, offers() === 0 && words() === "" && app.focused() === box(app));
    await answered(app);
    check(`Enter that is held is one request, with all the names: ${sent(app) - count}, "${last(app).text}"`, sent(app) === count + 1 && last(app).text === `${JOIN}: Metadata DB, Cache, Change queue, Notification service, Background workers`);
    check(`for a solution, and not for another way: ${JSON.stringify(last(app).about)}`, last(app).about?.aim === "solve" && last(app).about?.another === false && last(app).about?.stage === 6);
    check(`nor is it there while that waits: "${words()}"`, words() === "" && offers() === 0);

    await app.press(app.button("Discard", ".proposed"));
    await settled();
    check(`discarded, the pieces are still alone, and it stands under the solution that is on the board: "${words()}"`, words() === `1: ${FIVE}` && offers() === 1);
    await app.press(app.button(JOIN, ".chat"));
    await answered(app);
    await app.press(app.button("Apply", ".proposed"));
    await settled();
    check(`with the arrows on the board there is nothing to say: "${words()}"`, words() === "" && offers() === 0 && live(b).filter((e) => e.type === "arrow").length === 8);

    // What the learner does to the drawing counts at once.
    const arrow = live(b).filter((e) => e.type === "arrow").at(-1)!;
    b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => (e.id === arrow.id ? { ...e, isDeleted: true, version: e.version + 1, versionNonce: e.versionNonce + 1 } : e)), captureUpdate: "IMMEDIATELY" });
    await settled();
    check(`without one of them it stands under the newest: "${words()}"`, words() === "3: 1 piece has no connection yet: Background workers.");
    await app.stage("Data Flow");
    check(`in another stage it does not: "${words()}"`, words() === "");
    await app.stage("System Design");
    app.find(".excalidraw-container")!.focus();
    app.key("z", { metaKey: true });
    await settled();
    check(`and Undo of that takes it away: "${words()}"`, words() === "");
  });
};

/** One request about the same pieces and the same drawing, whatever Claude makes of it. */
const joins: Scenario = async ({ check }) => {
  /** What the next answers propose for the board: nothing at all, nothing that BOB can use, or the arrow. */
  const coming: ("solution" | "words" | "dropped" | "arrow")[] = ["solution", "words", "dropped", "arrow", "words", "arrow"];
  const app = await inApp({ width: 1320, height: 840 }, "attempt=0", (own) => ({
    send_chat: async (ask) => {
      const reply = await own.send_chat(ask);
      const what = coming.shift();
      const { pieces } = ask.design;
      const idOf = (name: string) => pieces.find(({ label }) => label === name)?.id ?? "";
      const edits: Change[] =
        what === "solution"
          ? ["One", "Two", "Three"].map((name, n): Change => ({ do: "add", id: `n${n + 1}`, part: "Service", kind: "service", name, group: null, near: null, why: WHY })).concat({ do: "connect", from: "n1", to: "n2", label: "", later: false, why: WHY })
          : what === "arrow"
            ? [{ do: "connect", from: idOf("Two"), to: idOf("Three"), label: "", later: false, why: WHY }]
            : [];
      const parts = Object.fromEntries(pieces.map(({ id, element }) => [id, element]));
      const proposal = what === "words" ? null : { edits, dropped: what === "dropped" ? 2 : 0 };
      return { ...reply, messages: reply.messages.map((message) => (message.role === "claude" ? { ...message, parts, proposal, state: proposal && "open" } : message)) };
    },
  }));
  await during(check, app, async () => {
    const b = await openEmpty(app);
    await canAsk(app);
    await app.stage("System Design");
    const settled = async () => {
      await b.hand.quiet();
      await wait(450);
    };
    const words = () => app.all(".proposed p").map((p) => p.textContent ?? "").filter((each) => /no connection yet|already/.test(each)).join(" / ");
    const offers = () => app.all(".chat button").filter((each) => each.textContent === JOIN).length;
    const [ALONE, THERE] = ["1 piece has no connection yet: Three.", "Claude has answered this already. Its answer is in the chat."];
    const asked = async () => {
      const count = sent(app);
      await app.press(app.button(JOIN, ".chat"));
      await until("request", () => sent(app) === count + 1);
      await answered(app);
      await settled();
    };
    await app.press(app.button("Solve This Stage"));
    await app.press(app.button("Show me the Answer", ".guess"));
    await answered(app);
    await app.press(app.button("Apply", ".proposed"));
    await settled();
    check(`the solution leaves one alone: "${words()}"`, words() === ALONE && offers() === 1);
    await asked();
    check(`an answer in words alone: the words stay, and nobody can ask again: "${words()}"`, words() === `${ALONE} / ${THERE}` && offers() === 0);
    b.bob.place({ piece: "cache" }, null);
    await settled();
    check(`with another piece it can be asked: "${words()}"`, /^2 pieces have/.test(words()) && !words().includes(THERE) && offers() === 1);
    await asked();
    check(`one without a change that BOB can use is an answer too: "${words()}"`, words().endsWith(THERE) && offers() === 0);
    app.find(".excalidraw-container")!.focus();
    app.key("z", { metaKey: true });
    await settled();
    check(`back at the board from before, that was asked as well: "${words()}"`, words() === `${ALONE} / ${THERE}` && offers() === 0 && sent(app) === 3);
    b.bob.place({ piece: "cache" }, null);
    await settled();
    const arrow = live(b).find((e) => e.type === "arrow")!;
    b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => (e.id === arrow.id ? { ...e, isDeleted: true, version: e.version + 1, versionNonce: e.versionNonce + 1 } : e)), captureUpdate: "IMMEDIATELY" });
    await settled();
    await asked();
    check(`one that waits has neither: "${words()}"`, words() === "" && offers() === 0);
    await app.press(app.button("Discard", ".proposed"));
    await settled();
    check(`discarded, it can be asked again: "${words()}"`, /^4 pieces have/.test(words()) && offers() === 1);
    await asked();
    check(`and once more only: ${sent(app)} sent`, offers() === 0 && words().endsWith(THERE) && sent(app) === 5);

    // Applied and taken back: the card has no "Apply" any more, so the button has to be there.
    b.bob.place({ piece: "cache" }, null);
    await settled();
    await asked();
    await app.press(app.button("Apply", ".proposed"));
    await settled();
    const count = live(b).filter((e) => e.type === "arrow").length;
    app.find(".excalidraw-container")!.focus();
    app.key("z", { metaKey: true });
    await settled();
    check(`after Apply and Undo it can be asked: ${count} arrow, then ${live(b).filter((e) => e.type === "arrow").length}, "${words()}"`, count === 1 && !live(b).some((e) => e.type === "arrow") && offers() === 1 && !words().includes(THERE));
  });
};

/** Enter as a keyboard gives it: it presses a button that has the focus. */
async function enter(app: App): Promise<void> {
  const on = app.focused();
  if (app.key("Enter") && on?.tagName === "BUTTON") on.click();
  await wait(60);
}
const isOnGroup = (app: App) => app.focused()?.matches(".stage-buttons") === true;
const named = (app: App) => app.focused()?.getAttribute("aria-label") ?? app.focused()?.textContent ?? app.focused()?.tagName;

/** The right button becomes another one while the learner may still be pressing it. Neither the stage nor the question goes on by that. */
const slips: Scenario = async ({ check }) => {
  for (const view of ["Both", "Canvas"]) {
    const app = await inApp(WIDE, "attempt=6");
    await during(check, app, async () => {
      const b = await app.open("News feed");
      await canAsk(app);
      await app.view(view);
      const finishes = () => app.asked.filter((name) => name === "finish_question").length;
      const count = live(b).length;
      const click = (words: string) => app.button(words).dispatchEvent(new (app.page().MouseEvent)("click", { bubbles: true, cancelable: true, detail: 1 }));

      app.button("Submit Answer").focus();
      await enter(app);
      await until("next", () => buttons(app) === "Teach Me / Next Stage");
      check(`${view}: judged, the focus is on neither button, nor on the page: ${named(app)}`, isOnGroup(app));
      click("Next Stage");
      await wait(60);
      check(`${view}: a press that was meant for the button before does nothing: ${app.current()}`, app.current() === "System Design");
      await enter(app);
      await hold(app, (repeats) => repeats === 5);
      app.key("Backspace");
      await wait(1600);
      await enter(app);
      check(`${view}: nor does a second Enter, soon or late, and the drawing hears none of it: ${app.current()}, ${sent(app)} sent`, app.current() === "System Design" && sent(app) === 1 && live(b).length === count && isOnGroup(app));
      app.button("Next Stage").focus();
      await enter(app);
      check(`${view}: whoever goes to the button and presses it goes on: ${app.current()}, ${named(app)}`, app.current() === "Enhancements" && app.focused() !== app.page().document.body && app.focused()?.textContent !== "Next Stage");

      await app.stage("Any Questions?");
      await app.view("Both");
      await change(app, "How do you deploy?");
      await app.view(view);
      app.button("Submit Answer").focus();
      await enter(app);
      await until("end", () => buttons(app) === "Teach Me / Finish Question");
      check(`${view}, last stage: the focus is not on "Finish Question": ${named(app)}`, isOnGroup(app));
      click("Finish Question");
      await enter(app);
      await wait(1600);
      await enter(app);
      check(`${view}: the question does not end by a slip: ${finishes()}`, finishes() === 0 && app.find(".finished") === null);

      // Who is on "Finish Question" already stays there.
      await app.view("Both");
      await change(app, " And when?");
      app.button("Submit Answer").click();
      app.button("Finish Question").focus();
      await until("end", () => buttons(app) === "Teach Me / Finish Question");
      check(`${view}: a button that only moves keeps the focus: ${named(app)}`, app.focused()?.textContent === "Finish Question");
    });
  }
};

const panel = (app: App) => app.find(".finished");
const rows = (app: App) => app.all(".finished li").map((each) => [...each.querySelectorAll("span:not(.unseen)")].map((part) => part.textContent).filter(Boolean).join(", "));
const inPanel = (app: App, words: string) => app.button(words, ".finished");

/** The question ends without an answer to stage 9, and can be gone on with. */
const finished: Scenario = async ({ check }) => {
  let [fails, starts] = ["", ""];
  const app = await inApp(WIDE, "attempt=9", (own) => ({
    finish_question: (ask) => {
      if (fails) throw fails;
      return own.finish_question(ask);
    },
    start_challenge: (ask) => {
      if (starts) throw starts;
      return own.start_challenge(ask);
    },
  }));
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await canAsk(app);
    const count = live(b).length;
    fails = "The disk is full.";
    app.button("Finish Question").focus();
    await enter(app);
    await until("line", () => app.line() !== "");
    check(`refused, the reason stands at the top and nothing opens: "${app.line()}"`, app.line().includes(fails) && panel(app) === null && buttons(app).endsWith("Finish Question"));
    fails = "";
    await enter(app);
    await until("panel", () => panel(app));
    check(`it opens without an answer to the last stage, and asks Claude nothing: "${panel(app)!.querySelector("h2")?.textContent}"`, panel(app)!.querySelector("h2")?.textContent === "Question finished" && sent(app) === 0 && app.line() === "");
    check(`one row a stage: ${rows(app).join(" / ")}`, rows(app).length === 9 && rows(app)[0] === "1 - Requirements, Your answer" && rows(app)[8] === "9 - Any Questions?, Skipped");
    check(`the focus is on the panel, and on none of its buttons: ${app.focused()?.className}`, app.focused() === panel(app));
    await enter(app);
    app.key("Backspace");
    app.key("Tab", { shiftKey: true });
    check(`Tab goes round in it: ${named(app)}`, app.focused() === inPanel(app, "Start again"));
    app.key("Tab");
    check(`and from its end to its beginning: ${named(app)}`, app.focused() === inPanel(app, "Close"));
    check("the drawing hears none of its keys", live(b).length === count && panel(app) !== null);
    const isKept = !app.key("Escape");
    await wait(60);
    check(`Escape leads back to the board, and leaves the full screen alone: the focus is on ${named(app)}`, isKept && panel(app) === null && app.focused()?.textContent === "See Result" && !app.find(".board")!.inert);

    // Whoever writes goes on writing.
    await app.press(app.field()!);
    await app.press(app.button("See Result"));
    await app.press(inPanel(app, "Close"));
    check(`"Close" does the same, and gives the focus back: ${named(app)}`, panel(app) === null && app.focused() === app.field());
    await app.press(app.button("See Result"));
    await app.press(app.all(".finished li button")[5]!);
    check(`"Go to stage" opens that stage: ${app.current()}, ${named(app)}`, panel(app) === null && app.current() === STAGES[5] && app.focused() === app.field());

    // Home, and back again.
    await app.stage("Any Questions?");
    await app.press(app.button("See Result"));
    await app.press(inPanel(app, "Back to Boards"));
    const row = await until("list", () => app.all(".challenges .row").find((each) => each.querySelector(".title")?.textContent === "News feed"));
    check(`Home says that it is finished: "${row.querySelector(".stage")?.textContent}"`, row.querySelector(".stage")?.textContent === "Finished");
    const offers = [...row.querySelectorAll(".acts button")].map((each) => each.textContent?.replace("News feed", "").trim()).join();
    const line = app.page().document.body.innerText.match(/Challenge, [^\n]*/)?.[0];
    check(`there is nothing to continue, and its board says the same: ${offers}, "${line}"`, offers.endsWith("Open,Start again") && !offers.includes("Continue") && line === "Challenge, finished");
    await app.press([...row.querySelectorAll("button")].find((each) => /^(Open|Continue)/.test(each.textContent ?? ""))!);
    await app.canvas();
    await canAsk(app);
    await until("buttons", () => buttons(app) !== "");
    check(`opened again it has its result: ${buttons(app)}`, buttons(app).endsWith("See Result") && panel(app) === null);
    await change(app, "One thing");
    await app.press(app.button("Submit Answer"));
    await answered(app);
    await until("judged", () => buttons(app) === "Teach Me / See Result");
    check(`and can be changed and submitted: ${sent(app)}`, sent(app) === 1);
    await app.press(app.button("See Result"));
    check(`the panel has the new answer and its verdict: ${rows(app)[8]}`, rows(app)[8] === "9 - Any Questions?, Your answer, Not ready yet");

    // Another try.
    starts = "The library is busy.";
    await app.press(inPanel(app, "Start again"));
    await until("line", () => app.line() !== "");
    check(`a new start that is refused says why at the top: "${app.line()}"`, app.line().includes(starts) && panel(app) === null);
    starts = "";
    await app.press(app.button("See Result"));
    const before = (await app.commands.boards(null)).length;
    for (let n = 0; n < 2; n++) inPanel(app, "Start again").click();
    await until("new attempt", () => app.current() === "Requirements" && app.find(".document .written") === null);
    await app.canvas();
    const boards = await app.commands.boards(null);
    check(`"Start again" pressed twice makes one new attempt, and the old board stays: ${boards.map(({ title }) => title).join()}`, boards.length === before + 1 && boards.filter(({ title }) => title === "News feed").length === 2);
    check("the old one keeps its words, and is still finished", (await app.kept()).answers[8]!.text === "One thing" && (await app.kept()).finished_at !== null);
  });
};

/** A board that cannot be saved asks before it is left, and the panel makes way for that question. */
const unsaved: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=9&save=fails");
  await during(check, app, async () => {
    await app.open("News feed");
    await app.press(app.field()!);
    await app.type("Not saved");
    await app.press(app.button("Finish Question"));
    await until("panel", () => panel(app));
    await app.press(inPanel(app, "Back to Boards"));
    await until("question", () => app.question());
    check("the question can be answered", panel(app) === null && app.isReached(app.button("Stay here", ".unsaved")));
    await app.press(app.button("Stay here", ".unsaved"));
    check(`"Stay here" leads back to the panel, which has the focus: ${app.focused()?.className}`, panel(app) !== null && app.focused() === panel(app));
    app.key("Escape");
    await wait(60);
    check(`and from there to the words: "${app.field()?.value}", ${named(app)}`, panel(app) === null && app.field()?.value === "Not saved" && app.focused() === app.field());
  });
};

/** All nine by oneself, each submitted: drawing for one stage takes no verdict from those before it. */
const walk: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=0");
  await during(check, app, async () => {
    const b = await openEmpty(app);
    await canAsk(app);
    for (const [i, name] of STAGES.entries()) {
      await app.stage(name);
      if (i >= 4 && i <= 7) b.bob.place({ piece: "cache" }, null);
      else await change(app, `My answer to stage ${i + 1}`);
      await b.hand.quiet();
      await app.press(app.button("Submit Answer"));
      await answered(app);
    }
    await wait(1600);
    await app.press(app.button("Finish Question"));
    await until("panel", () => panel(app));
    const bar = app.all(".stages button").map((each) => /not ready yet$/.test(each.getAttribute("aria-label")!) ? "Not ready yet" : /ready$/.test(each.getAttribute("aria-label")!) ? "Ready" : "none");
    check(`each row has its verdict, and the bar the same: ${rows(app).join(" / ")}`, sent(app) === 9 && rows(app).every((each, i) => bar[i] !== "none" && each.endsWith(`, Your answer, ${bar[i]}`)));
  });
};

/** A verdict is about what was judged, and says nothing of a solution that came after it. */
const outdated: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=6");
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await canAsk(app);
    await app.press(app.button("Submit Answer"));
    await answered(app);
    await app.press(app.button("Show me the Answer", ".way"));
    await answered(app);
    await app.press(app.button("Apply", ".proposed"));
    await b.hand.quiet(400);
    await app.stage("Any Questions?");
    await app.press(app.button("Finish Question"));
    await until("panel", () => panel(app));
    check(`what was judged was the learner's: "${rows(app)[5]}"`, rows(app)[5] === "6 - System Design, Solved by BOB");
    app.key("Escape");
    await wait(60);
    await app.stage("System Design");
    await app.press(app.button("Submit Answer"));
    await wait(100);
    check(`it can be submitted: ${app.current()}, ${buttons(app)}, "${app.all(".why-not").map((each) => each.textContent).join()}"`, sent(app) === 3);
    await answered(app);
    await app.stage("Any Questions?");
    await app.press(app.button("See Result"));
    check(`submitted, it has its own: "${rows(app)[5]}"`, /^6 - System Design, Solved by BOB, (Ready|Not ready yet)$/.test(rows(app)[5]!));
  });
};

/** Whoever does nothing at all can finish too, and is not told that an empty board was their answer. */
const untouched: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=0");
  await during(check, app, async () => {
    await openEmpty(app);
    await app.stage("Any Questions?");
    await app.press(app.button("Finish Question"));
    await until("panel", () => panel(app));
    check(`nothing written and nothing drawn: ${rows(app).join(" / ")}`, rows(app).length === 9 && rows(app).every((each) => each.endsWith(", Skipped")));
  });
};

/** All of it shows in the smallest window, and the ways on stay in view in one that is lower still. */
const small: Scenario = async ({ check }) => {
  const app = await inApp({ width: 960, height: 650 }, "attempt=9");
  await during(check, app, async () => {
    await app.open("News feed");
    await app.press(app.button("Finish Question"));
    await until("panel", () => panel(app));
    const list = () => app.find(".finished ol")!;
    const { top, bottom, left, right } = panel(app)!.getBoundingClientRect();
    check(`960 x 650: ${Math.round(left)} to ${Math.round(right)}, ${Math.round(top)} to ${Math.round(bottom)}`, top >= 0 && bottom <= 650 && left >= 0 && right <= 960 && list().scrollHeight <= list().clientHeight);
    check("every button can be pressed", app.all(".finished button").every((each) => app.isReached(each)));
    check("each row is one line", new Set(app.all(".finished li").map((each) => Math.round(each.getBoundingClientRect().height))).size <= 2);
    await app.resize(960, 400);
    check("in a lower one the stages scroll", list().scrollHeight > list().clientHeight && ["Close", "Back to Boards", "Start again"].every((words) => app.isReached(inPanel(app, words))));
  });
};

export const ENDING: Readonly<Record<string, Scenario>> = { loose, joins, walk, slips, finished: inTurn(finished, unsaved, untouched, outdated, small) };
