// What Claude is asked about a stage of an attempt: a hint, a review and a comparison. Tried in the whole app, as in challenge.ts.
import type { ChatMessage, SendChat } from "../api/types.ts";
import { isWritten, STAGES } from "../challenge/stages.ts";
import { during, inApp, inTurn, until, type App } from "./challenge.ts";
import { wait } from "./hand.ts";
import { live, type Bench, type Scenario } from "./scenarios.ts";

export const WIDE = { width: 1512, height: 860 };
export const FIRST = "Your answer is empty. Write or draw something first.";
/** In a stage that is written a drawing is no answer. */
export const WRITE_FIRST = "Your answer is empty. Write something first.";
export const UNCHANGED = "Nothing has changed since you submitted this.";
export const STILL = "Claude is still answering. Wait for the end, or press Stop in the chat.";
export const NOT_SEEN = "Claude cannot see pen lines, pictures, shapes without words, or arrows that join nothing. Name what you drew, or write a few words.";
export const UNREAD = 'BOB could not read whether this board belongs to a question, so Claude cannot be asked yet. Press "Try again" at the top.';
const PLAIN = "Payments";

/** The question that went out last. */
export const last = (app: App) => app.page().benchApp!.last as SendChat;
export const sent = (app: App) => app.asked.filter((name) => name === "send_chat").length;
const finish = (app: App) => app.button("Submit Answer");
export const isOff = (button: HTMLElement) => button.getAttribute("aria-disabled") === "true";
/** Ends the answer to a question of the learner's own, which is long. */
const stop = async (app: App) => {
  await until("question", () => coming(app));
  await wait(100);
  await app.press(app.button("Stop", ".chat"));
  await until("end", () => !coming(app));
};
/** What the row says of each stage: r for ready, n for not ready yet. */
const marks = (app: App) => app.all(".stages button").map(({ dataset: { ready } }) => (ready === "true" ? "r" : ready === "false" ? "n" : "-")).join("");
export const notice = (app: App) => app.find(".chat-notice")?.textContent ?? "";
/** What stands under the buttons of the stage. */
export const why = (app: App) => app.find(":is(.document, .foot) .why-not")?.textContent ?? "";
/** What was submitted is not submitted again: the learner changes their words first. */
export const change = async (app: App, words = " more") => {
  await app.press(app.field()!);
  await app.type(words);
  await until("button", () => app.all("button").some((each) => each.textContent === "Submit Answer"));
};
export const coming = (app: App) => app.find('.chat [aria-live="off"]');
export const said = (app: App) => app.all('.chat [role="log"] > *');
export const box = (app: App) => app.find('.chat textarea[aria-label="Your question"]') as HTMLTextAreaElement;
const verdict = (app: App) => said(app).at(-1)?.querySelector(".verdict") ?? null;
const next = (app: App) => app.all(".chat .verdict button:not(.link)");
const selected = (b: Bench) => Object.keys(b.editor.getAppState().selectedElementIds).sort().join();

/** Waits until Claude can be asked: BOB looks for it when the page starts, and after a failure. */
export const canAsk = (app: App) => until("Claude", () => app.find(".chat") && !isWaiting(app));
const isWaiting = (app: App) => {
  const send = app.all(".chat .under button").at(-1);
  // With nothing in the box Send is off for that reason.
  return !send || /Looking for Claude/.test(app.find(".asking")?.textContent ?? "");
};
/** Waits for the answer that is coming, from its first word to its end. */
export const answered = async (app: App) => {
  await until("question", () => coming(app));
  await until("answer", () => !coming(app));
  await wait(60);
};

const offers = (app: App) => app.all(".chat .offer").map((each) => each.textContent).join(" / ");

/** Enter that is held, as WebKit makes it: each one presses the button that has the focus by then, or is a line in the field that has it. */
export async function hold(app: App, isEnough: (repeats: number) => boolean): Promise<void> {
  const { document, KeyboardEvent } = app.page();
  const key = { key: "Enter", code: "Enter", bubbles: true, cancelable: true };
  for (let n = 0; n === 0 || !isEnough(n - 1); n++) {
    const on = app.focused()!;
    const isFree = on.dispatchEvent(new KeyboardEvent("keydown", { ...key, repeat: n > 0 }));
    if (isFree && on.tagName === "BUTTON") on.click();
    if (isFree && on.tagName === "TEXTAREA") document.execCommand("insertText", false, "\n");
    await wait(20);
  }
  app.focused()!.dispatchEvent(new KeyboardEvent("keyup", key));
  await wait(60);
}

/** The board of the learner's own question in the bench, which nobody has drawn on. */
export async function openEmpty(app: App): Promise<Bench> {
  app.commands.start_challenge({ id: "chat-system" });
  await app.start();
  return app.open("Chat system");
}

/** What is judged is what is on the screen at the press, and the mark goes to the stage that it is about. */
const judged: Scenario = async ({ check }) => {
  /** What the library had of the open stage when each question came: Rust reads it from there. */
  const given: string[] = [];
  let slow = 0;
  const app = await inApp(WIDE, "attempt=1", (own) => ({
    send_chat: async (ask) => {
      if (ask.about) given.push((await own.attempt({ board_id: ask.board_id }))!.answers[ask.about.stage - 1]!.text);
      return own.send_chat(ask);
    },
    save_answer: async (ask) => (await wait(slow), own.save_answer(ask)),
  }));
  await during(check, app, async () => {
    await app.open("News feed");
    await canAsk(app);
    check(`the row has "Submit Answer", and the document no comparison yet: ${marks(app)}`, !isOff(finish(app)) && marks(app) === "---------" && !app.find(".document")!.textContent!.includes("Compare"));
    app.find(".chat textarea")!.focus();
    await app.type("Is this right?");

    await app.press(app.field()!);
    await app.type("Readers see the newest posts of those they follow, last word");
    const before = (await app.kept()).answers[0]!.text;
    await app.press(finish(app));
    await until("request", () => sent(app) === 1);
    check(`typed and finished in the same moment, the library had "${before}", and Claude is given the last word: "${given[0]}"`, before === "" && given[0] === app.field()!.value && given[0]!.endsWith("last word"));
    const { text, about } = last(app);
    check(`it is asked for a review of stage 1: "${text}", ${JSON.stringify(about)}`, text === "Submitted Stage 1: Requirements" && about?.stage === 1 && about.aim === "review");
    check(`the question shows, and the learner stays where they write: ${app.focused()?.tagName}`, coming(app)?.textContent?.includes(text) === true && app.focused() === app.field());
    check("while the answer comes the button looks as always, and the chat has Stop", !isOff(finish(app)) && app.button("Stop", ".chat") !== null);
    for (let n = 0; n < 3; n++) finish(app).click();
    await wait(60);
    check(`and pressed it says why nothing comes of it: "${why(app)}"`, why(app) === STILL);
    await answered(app);
    check(`pressed again meanwhile it sends nothing: ${sent(app)}`, sent(app) === 1);
    check(`"Not ready yet", and the row has the mark at once: ${marks(app)}, "${verdict(app)?.textContent}"`, marks(app) === "n--------" && verdict(app)?.textContent === "Not ready yetGo to stage 2: Back of The Envelope" && verdict(app)!.querySelector("svg.open-ring") !== null);
    check("the way on is there, and not the main button", next(app).length === 1 && !next(app)[0]!.classList.contains("main"));
    check(`the draft in the box stays as it was: "${box(app).value}"`, box(app).value === "Is this right?");
    check(`nobody has been moved: ${app.current()}`, app.current() === "Requirements" && app.focused() === app.field());

    // A word that is typed while the ones before it are still being saved.
    slow = 400;
    await app.press(app.field()!);
    await app.type(" one");
    await app.press(finish(app));
    await app.type(" two");
    await until("second request", () => sent(app) === 2);
    slow = 0;
    check(`what is typed while BOB still saves goes along too: "${given[1]?.slice(-20)}"`, given[1]?.endsWith("last word one two") === true);
    await answered(app);
    check(`then "Ready", with a tick: ${marks(app)}, "${verdict(app)?.textContent}"`, marks(app) === "r--------" && verdict(app)?.textContent === "ReadyGo to stage 2: Back of The Envelope" && verdict(app)!.querySelector("svg.tick") !== null);
    check(`BOB does not turn the page by itself: ${app.current()}`, app.current() === "Requirements" && app.focused() === app.field());
    check("the way on is the main button now, and the only one", next(app).length === 1 && next(app)[0]!.classList.contains("main"));
    check(`the review before it has its verdict in words alone: "${app.all(".chat .verdict")[0]?.textContent}"`, app.all(".chat .verdict").length === 2 && app.all(".chat .verdict")[0]!.textContent === "Not ready yet");

    // Stopped in the middle.
    await change(app);
    await app.press(finish(app));
    await until("first words", () => coming(app)?.querySelector(".answer"));
    // React gives the element of the canvas new properties each time it draws it anew.
    const canvas = app.find(".canvas") as unknown as Record<string, unknown>;
    const known = Object.keys(canvas).find((each) => each.startsWith("__reactProps$"))!;
    const [properties, texts] = [new Set([canvas[known]]), new Set<string>()];
    await until("more words", () => {
      properties.add(canvas[known]);
      return texts.add(coming(app)!.textContent!).size > 4;
    });
    check(`${texts.size - 1} times more of the answer came, and the canvas was drawn ${properties.size - 1} times for it`, properties.size === 1);
    await app.press(app.button("Stop", ".chat"));
    await until("end", () => !coming(app));
    properties.add(canvas[known]);
    check(`the count is no idle one: with the end of the answer it is ${properties.size - 1}`, properties.size > 1);
    check(`stopped in the middle, the stage keeps its mark, and the chat says so: ${marks(app)}, "${said(app).at(-1)?.lastElementChild?.textContent}"`, marks(app) === "r--------" && verdict(app) === null && said(app).at(-1)?.lastElementChild?.textContent === "Stopped" && box(app).value === "Is this right?");

    // Another stage is opened while the answer comes.
    await app.press(finish(app));
    await app.stage("Deep Dives");
    await answered(app);
    check(`the verdict goes to the stage it is about: ${marks(app)}, open is ${app.current()}`, marks(app) === "r--------" && app.current() === "Deep Dives" && next(app).map((each) => each.textContent).join() === "Go to stage 2: Back of The Envelope");

    // After a new start.
    await app.start();
    await app.open("News feed");
    await canAsk(app);
    check(`a review from before has its verdict and the button: "${verdict(app)?.textContent}", and the row its mark: ${marks(app)}`, verdict(app)?.textContent === "ReadyGo to stage 2: Back of The Envelope" && marks(app) === "r--------" && sent(app) === 4);
    await app.press(next(app)[0]!);
    check(`the button opens the next stage, with the focus in its field: ${app.current()}, ${app.focused()?.tagName}`, app.current() === "Back of The Envelope" && app.focused() === app.field() && app.field() !== null && (await app.kept()).stage === 2);

    // A question of the learner's own, about the stage that is open.
    await app.press(app.field()!);
    await app.type("40 posts a second");
    box(app).focus();
    app.page().document.execCommand("selectAll");
    await app.type("Is 40 enough?");
    await app.press(app.button("Send", ".chat"));
    await until("request", () => sent(app) === 5);
    check(`what is typed in the chat is about the open stage, with its words saved: "${last(app).text}", ${JSON.stringify(last(app).about)}, "${given.at(-1)}"`, last(app).text === "Is 40 enough?" && last(app).about?.stage === 2 && last(app).about?.aim === "ask" && given.at(-1) === "40 posts a second");
    check(`the review above has lost its button: ${next(app).length}`, next(app).length === 0);
    await app.press(app.button("Stop", ".chat"));
    await until("end", () => !coming(app));
  });
};

/** What does not work: nothing goes out then, or nothing comes, and nothing of the learner's is lost. */
const failing: Scenario = async ({ check }) => {
  let [refuses, fails] = ["", ""];
  let isSilent = false;
  const app = await inApp(WIDE, "attempt=2", (own) => ({
    save_answer: (ask) => {
      if (refuses) throw refuses;
      return isSilent ? new Promise<never>(() => {}) : own.save_answer(ask);
    },
    send_chat: async (ask) => {
      if (fails) throw (await wait(200), fails);
      return own.send_chat(ask);
    },
  }));
  await during(check, app, async () => {
    await app.open("News feed");
    await canAsk(app);
    box(app).focus();
    await app.type("My draft");
    refuses = "The disk is full.";
    await app.press(app.field()!);
    await app.type("100 a second");
    const looked = app.asked.filter((name) => name === "claude_status").length;
    await app.press(finish(app));
    await until("reason", () => notice(app) !== "");
    check(`words that cannot be saved are not judged, and the chat says why: "${notice(app)}"`, sent(app) === 0 && notice(app) === "Claude was not asked, because the document could not be saved. The disk is full." && !coming(app) && box(app).value === "My draft");
    check("Claude has nothing to do with it, and BOB does not look for it", app.asked.filter((name) => name === "claude_status").length === looked && !isOff(finish(app)));
    await app.press(app.button("Send", ".chat"));
    await until("reason", () => !coming(app) && notice(app) !== "");
    check(`nor is a question of the learner's sent, which stays in the box: "${box(app).value}"`, sent(app) === 0 && box(app).value === "My draft");
    refuses = "";

    fails = "Claude is very busy right now. Try again in a moment.";
    await app.press(finish(app));
    await answered(app);
    check(`a review that fails says why, and leaves the box alone: "${notice(app)}", "${box(app).value}"`, sent(app) === 1 && notice(app) === fails && box(app).value === "My draft" && marks(app) === "---------");
    fails = "";
    await until("Claude", () => app.asked.filter((name) => name === "claude_status").length > looked);
    await wait(500);
    await app.press(finish(app));
    await answered(app);
    check(`it can be pressed again: ${sent(app)}, ${marks(app)}`, sent(app) === 2 && marks(app) === "-n-------" && notice(app) === "");

    // A review that does not say it.
    await app.press(app.field()!);
    await app.type(", no verdict");
    await app.press(finish(app));
    await answered(app);
    check(`without a verdict the chat says so, and the older one, on another answer, goes: "${verdict(app)?.textContent}", ${marks(app)}`, verdict(app)?.textContent === "Claude did not say whether this stage is ready." && marks(app) === "---------" && next(app).length === 0);

    // A library that says nothing at all.
    isSilent = true;
    await app.press(app.field()!);
    await app.type(" more");
    await app.press(finish(app));
    check("while BOB saves the question shows", coming(app) !== null);
    await until("reason", () => notice(app) !== "");
    check(`a library that does not answer is not waited for without an end: "${notice(app)}"`, sent(app) === 3 && !coming(app) && notice(app) === "Claude was not asked, because the document could not be saved. BOB's library does not answer.");
  });
};

/** An answer that cannot be saved holds back the questions about every stage, so the chat says which one it is. */
const long: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=2");
  await during(check, app, async () => {
    await app.open("News feed");
    await canAsk(app);
    await app.press(app.field()!);
    app.page().document.execCommand("insertText", false, "x".repeat(10_001));
    await app.stage("Requirements");
    await app.press(finish(app));
    await until("reason", () => notice(app) !== "");
    check(`the notice names the stage that is too long: "${notice(app)}"`, sent(app) === 0 && notice(app) === "Claude was not asked. The answer to stage 2 is too long to be saved.");
    await app.stage("Back of The Envelope");
    app.page().document.execCommand("selectAll");
    await app.type("40 a second");
    await app.stage("Requirements");
    await app.press(finish(app));
    await answered(app);
    check("once that is short enough the review goes out", sent(app) === 1 && marks(app) === "n--------" && notice(app) === "");
  });
};

/** One press is one request, however it is made, and whoever writes goes on where they write. */
const keys: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=1");
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await canAsk(app);
    await app.press(app.field()!);
    await app.type("Feeds of friends");
    finish(app).focus();
    let after = 0;
    await hold(app, () => sent(app) > 0 && !coming(app) && ++after > 10);
    check(`Enter held on "Submit Answer" until long after the answer is one request: ${sent(app)}`, sent(app) === 1 && !coming(app));

    // The field that a button opens has the focus while its key is still held.
    next(app)[0]!.focus();
    await hold(app, (repeats) => repeats === 10);
    check(`Enter held on the way on opens the stage, and writes nothing there: ${app.current()}, ${JSON.stringify(app.field()!.value)}`, app.current() === "Back of The Envelope" && app.focused() === app.field() && app.field()!.value === "");
    app.all(".stages button")[2]!.focus();
    await hold(app, (repeats) => repeats === 10);
    check(`nor does it on a number of the row: ${app.current()}, ${JSON.stringify(app.field()!.value)}`, app.current() === "Core Entities" && app.focused() === app.field() && app.field()!.value === "");
    app.all(".stages button")[2]!.focus();
    await hold(app, (repeats) => repeats === 10);
    check(`nor on the number of the stage that is open: ${JSON.stringify(app.field()!.value)}`, app.focused() === app.field() && app.field()!.value === "");
    app.sections()[3]!.querySelector("button")!.focus();
    await hold(app, (repeats) => repeats === 10);
    check(`nor on a name in the document: ${app.current()}, ${JSON.stringify(app.field()!.value)}`, app.current() === "API Design" && app.focused() === app.field() && app.field()!.value === "");
    check("Tab that is held since before goes on, and does not end in the field", app.key("Tab", { repeat: true }));
    await hold(app, (repeats) => repeats === 2);
    check(`a key that goes down in the field and is held writes there: ${JSON.stringify(app.field()!.value)}`, app.field()!.value === "\n\n\n");
    await app.press(app.button("Solve This Stage"));
    check(`nor does Tab end in the field for a guess: ${app.focused()?.getAttribute("aria-label")}`, app.focused() === app.find(".guess textarea") && app.key("Tab", { repeat: true }));
    await app.press(app.button("Cancel", ".guess"));

    // A double click, and its second half alone, which began on something else.
    await app.stage("Requirements");
    await change(app);
    let before = sent(app);
    const { MouseEvent } = app.page();
    const click = (detail: number) => finish(app).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail }));
    click(2);
    await wait(150);
    check(`the second half of a double click alone asks nothing: ${sent(app) - before}`, sent(app) === before && !coming(app));
    click(1);
    click(2);
    await answered(app);
    check(`a double click is one request: ${sent(app) - before}`, sent(app) === before + 1);

    // "Submit Answer" and "Send" in one moment: the first of the two goes out.
    await change(app);
    box(app).focus();
    await app.type("Is this right?");
    before = sent(app);
    finish(app).click();
    app.button("Send", ".chat").click();
    await answered(app);
    check(`"Submit Answer" and "Send" in one moment are one request, and the draft stays: ${sent(app) - before}, ${last(app).about?.aim}, "${box(app).value}"`, sent(app) === before + 1 && last(app).about?.aim === "review" && box(app).value === "Is this right?");
    await change(app);
    before = sent(app);
    app.button("Send", ".chat").click();
    finish(app).click();
    await until("request", () => sent(app) > before);
    check(`the other way round too: ${last(app).about?.aim}, "${last(app).text}"`, last(app).about?.aim === "ask" && last(app).text === "Is this right?" && box(app).value === "");
    await stop(app);
    check(`and that was one request: ${sent(app) - before}`, sent(app) === before + 1);

    // Whoever writes in the document presses a button of the chat, and types on.
    const words = app.field()!.value;
    b.bob.goTo("q-body");
    await b.hand.quiet();
    const [things, tool] = [live(b).length, b.editor.getAppState().activeTool.type];
    await app.press(app.field()!);
    await app.press(app.button("Clear Chat", ".chat"));
    check(`"Clear Chat" leaves the focus in the document: ${app.focused()?.tagName}`, app.button("Clear all?", ".chat") !== undefined && app.focused() === app.field());
    app.key("Backspace");
    app.key("r");
    await b.hand.quiet();
    check(`and no key goes to the drawing: ${live(b).length} of ${things}, ${b.editor.getAppState().activeTool.type}`, live(b).length === things && b.editor.getAppState().activeTool.type === tool);
    // As it was, also when it went wrong.
    b.editor.setActiveTool({ type: "selection" });
    check(`what stood in the field stands there: "${app.field()!.value}"`, app.field()!.value === words);
  });
};

/** An attempt that cannot be read: Claude would answer without the question, and BOB cannot tell it from a board of its own. */
const unread: Scenario = async ({ check }) => {
  let refuses = "";
  const app = await inApp(WIDE, "attempt=6", (own) => ({
    attempt: (ask) => {
      if (refuses) throw refuses;
      return own.attempt(ask);
    },
  }));
  await during(check, app, async () => {
    for (const [title, offered, stage] of [["News feed", "Give me a hint for this stage.", 6], [PLAIN, "What would an interviewer ask about this design?", undefined]] as const) {
      refuses = "The library is busy.";
      const before = sent(app);
      await app.open(title);
      await canAsk(app);
      check(`${title}: the line at the top has the reason, and the chat says what follows: "${app.line()}", "${notice(app)}"`, app.line() === "The library is busy.Try again" && notice(app) === UNREAD);
      check(`${title}: nothing is offered: "${offers(app)}"`, offers(app) === "");
      box(app).focus();
      await app.type("Is this right?");
      app.key("Enter");
      app.button("Send", ".chat").click();
      await wait(200);
      check(`${title}: nothing goes out, and the question stays in the box: ${sent(app) - before}, "${box(app).value}"`, sent(app) === before && !coming(app) && box(app).value === "Is this right?");
      refuses = "";
      await app.press(app.button("Try again", ".line"));
      await until("offers", () => offers(app));
      check(`${title}: once it is read all is as usual: "${offers(app)}", "${notice(app)}", "${app.line()}"`, offers(app).startsWith(offered) && notice(app) === "" && app.line() === "" && box(app).value === "Is this right?");
      await app.press(app.button("Send", ".chat"));
      await until("request", () => sent(app) > before);
      await stop(app);
      check(`${title}: and the question goes out: ${JSON.stringify(last(app).about)}`, sent(app) === before + 1 && last(app).about?.stage === stage);
      await app.press(app.button("Boards"));
      await until("list", app.isHome);
    }
  });
};

/** What shows of an attempt when the button is pressed, and Claude that cannot be asked. */
const anywhere: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=9");
  await during(check, app, async () => {
    await app.open("News feed");
    await canAsk(app);
    await app.press(app.field()!);
    await app.type("The feed of a writer");
    await app.view("Canvas");
    await app.press(app.button("Chat"));
    check("the chat is hidden, and so is the document", app.find(".chat") === null && app.find(".document") === null);
    app.find(".excalidraw-container")!.focus();
    await app.press(finish(app));
    check("the button shows the chat, also on the canvas alone", app.find(".chat") !== null && app.find(".document") === null);
    await answered(app);
    check(`after the last stage there is no next one: ${marks(app)}, "${verdict(app)?.textContent}"`, marks(app) === "--------n" && verdict(app)?.textContent === "Not ready yet" && sent(app) === 1);
    check(`the focus is still the drawing's: ${app.focused()?.className}`, app.focused()?.closest(".excalidraw") !== null);

    await app.view("Document");
    await change(app);
    await app.press(app.button("Chat"));
    check("beside the document too the chat can be hidden", app.find(".chat") === null && app.find(".document") !== null);
    await app.press(finish(app));
    check("the button puts the chat back there", app.find(".chat") !== null);
    await answered(app);
    check(`and the review comes: ${marks(app)}`, marks(app) === "--------r" && sent(app) === 2);
    await app.press(app.button("Boards"));
    await until("list", app.isHome);
    await app.open(PLAIN);
    check("a board of its own has no such button", !app.all("button").some((each) => each.textContent === "Submit Answer"));
  });

  for (const [how, why] of [["claude=signed_out", "Signed out of Claude Code"], ["claude=plan&noted=0", "Turn usage credits off"]] as const) {
    const off = await inApp(WIDE, `attempt=1&${how}`, (own) => (how.includes("noted=0") ? { settings: async () => ({ ...(await own.settings(null)), credits_noted: false }) } : {}));
    await during(check, off, async () => {
      await off.open("News feed");
      await off.press(off.button("Chat"));
      await wait(500);
      await off.press(off.field()!);
      await off.type("Words");
      await off.press(finish(off));
      await until("reason", () => off.find(".chat")?.textContent?.includes(why));
      await wait(200);
      check(`${how}: the button shows the chat, which says why, and nothing is sent: ${sent(off)}`, sent(off) === 0 && coming(off) === null && notice(off) === "");
    });
  }
};

/** Nothing to judge, so nothing is sent. */
const empty: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=1");
  await during(check, app, async () => {
    const b = await openEmpty(app);
    await canAsk(app);
    const isRefused = async (words = FIRST) => {
      const before = sent(app);
      await app.press(finish(app));
      await wait(150);
      return why(app) === words && notice(app) === "" && coming(app) === null && sent(app) === before;
    };
    check("the first stage without a word", why(app) === "" && (await isRefused(WRITE_FIRST)));
    check("a screen reader is told of it", app.find(".document .why-not")!.getAttribute("role") === "status");
    await app.press(app.field()!);
    await app.type("  \n ");
    check(`it goes with the next change: "${why(app)}"`, why(app) === "");
    check("blanks are no words", await isRefused(WRITE_FIRST));
    for (const stage of [2, 3, 4, 9, 5, 6, 7, 8]) {
      await app.stage(STAGES[stage - 1]!);
      const isIt = await isRefused(isWritten(stage) ? WRITE_FIRST : FIRST);
      check(`stage ${stage} without a word, on an empty board: "${why(app)}"`, isIt);
    }

    // What Claude cannot be told of. It stands on the screen, so "draw something" would not be true.
    await app.stage("System Design");
    const { document, File } = app.page();
    const drawn = {
      "pen lines": async () => (await b.hand.key("p"), await b.hand.drag([300, 300], [500, 420])),
      "a box without words": async () => (await b.hand.key("r"), await b.hand.drag([300, 300], [450, 380])),
      "an arrow that joins nothing": async () => (await b.hand.key("a"), await b.hand.drag([300, 300], [450, 380])),
      "an arrow that joins nothing and has words": async () => {
        await b.hand.key("a");
        await b.hand.drag([300, 300], [450, 380]);
        await b.hand.key("Enter");
        await b.hand.type("sends the message");
        await b.hand.key("Escape");
      },
      "a picture": async () => {
        const canvas = document.createElement("canvas");
        canvas.getContext("2d")!.fillRect(0, 0, 40, 40);
        const picture = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/png"));
        await b.hand.pasteFile([400, 400], new File([picture!], "x.png", { type: "image/png" }));
        await until("picture", () => live(b).length);
      },
    };
    for (const [what, draw] of Object.entries(drawn)) {
      app.find(".excalidraw-container")!.focus();
      await draw();
      await b.hand.quiet();
      await app.press(finish(app));
      await wait(150);
      const wanted = what.endsWith("has words") ? "arrow,text" : live(b)[0]?.type;
      check(`${what} and nothing else: ${live(b).map(({ type }) => type).join()} on the board, "${why(app)}"`, live(b).map(({ type }) => type).join() === wanted && why(app) === NOT_SEEN && sent(app) === 0 && !coming(app));
      b.editor.updateScene({ elements: [] });
      await b.hand.quiet();
      check("with the board empty again it says so again", await isRefused());
    }

    // The longest of them has to be read where the drawing is, also in the smallest window.
    await app.view("Canvas");
    await app.resize(960, 650);
    app.find(".excalidraw-container")!.focus();
    await drawn["pen lines"]();
    await b.hand.quiet();
    await app.press(finish(app));
    await wait(150);
    const line = app.find(".foot .why-not")!;
    check(`960 by 650, without the document: "${line.textContent!.slice(0, 20)}" is whole in the row, ${line.scrollHeight} of ${line.clientHeight} high`, line.textContent === NOT_SEEN && line.scrollHeight <= line.clientHeight && app.isReached(line) && app.find(".foot .asks")!.getClientRects().length === 0);
    b.editor.updateScene({ elements: [] });
    await b.hand.quiet();
    check(`and with the board changed the question is back: "${why(app)}"`, why(app) === "" && app.find(".foot .asks")!.getClientRects().length > 0);
    await app.resize(WIDE.width, WIDE.height);
    await app.view("Both");

    // The first thing on the board is still being typed there when the button is pressed.
    app.find(".excalidraw-container")!.focus();
    await b.hand.key("t");
    await b.hand.click([300, 400]);
    check("a text on the board that has no letter yet is nothing either", await isRefused());
    app.find(".excalidraw-container")!.focus();
    await b.hand.key("t");
    await b.hand.click([300, 400]);
    await b.hand.type("One queue");
    await app.press(finish(app));
    await until("request", () => sent(app) === 1);
    const texts = last(app).design.drawn.map(({ label }) => label);
    check(`a text that is still being typed on the board counts, and goes along whole: ${texts.join()}`, texts.includes("One queue") && notice(app) === "" && why(app) === "");
    await answered(app);
    await app.stage("Requirements");
    check("a stage that is written has to have words, whatever is on the board", await isRefused(WRITE_FIRST));
    await app.stage("Deep Dives");
    b.editor.updateScene({ elements: [] });
    await b.hand.quiet();
    await app.press(app.field()!);
    await app.type("Fan out");
    await app.press(finish(app));
    await until("request", () => sent(app) === 2);
    check(`words in the field are enough on an empty board: ${JSON.stringify(last(app).about)}, ${live(b).length} on it`, last(app).about?.stage === 8 && live(b).length === 0);
    await answered(app);
  });
};

/** What an empty chat offers. */
const hints: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=6");
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await canAsk(app);
    check(`the empty chat of an attempt offers: ${offers(app)}`, offers(app) === "Give me a hint for this stage. / What would an interviewer ask here?");
    b.bob.goTo("q-body");
    await b.hand.quiet();
    check(`and with a selection: ${offers(app)}`, offers(app) === "Give me a hint for this stage. / What would an interviewer ask here? / Explain the parts I selected.");
    await app.stage("Deep Dives");
    await app.press(app.button("Give me a hint for this stage.", ".chat"));
    await until("request", () => sent(app) === 1);
    check(`a hint is about the open stage: ${JSON.stringify(last(app).about)}`, last(app).text === "Give me a hint for this stage." && last(app).about?.stage === 8 && last(app).about?.aim === "ask");
    await app.press(app.button("Stop", ".chat"));
    await until("end", () => !coming(app));
    check("an answer that is no review says nothing of ready", app.find(".chat .verdict") === null && marks(app) === "---------");
    const subject = () => app.find(".chat .subject")?.textContent ?? "";
    check(`over the box stands the board and the open stage: "${subject()}"`, subject() === "News feed, stage 8: Deep Dives");
    await app.press(box(app));
    await app.type("Why a cache?");
    app.key("Enter");
    await until("request", () => sent(app) === 2);
    check(`a plain question goes with its stage too: ${JSON.stringify(last(app).about)}`, last(app).about?.stage === 8 && last(app).about?.aim === "ask");
    await app.press(app.button("Stop", ".chat"));
    await until("end", () => !coming(app));
    await app.press(app.button("Boards"));
    await until("list", app.isHome);
    await app.open(PLAIN);
    check(`a board of its own offers what it did: ${offers(app)}`, offers(app) === "What would an interviewer ask about this design? / Where does this design break first?");
    const own = app.find(".chat .subject")?.textContent;
    check(`and names itself alone: "${own}"`, own === PLAIN);
    await app.press(app.all(".chat .offer")[0]!);
    await until("request", () => sent(app) === 3);
    check(`and is asked about no stage: ${JSON.stringify(last(app).about)}`, last(app).about === null);
  });
};

/** A strong answer beside the learner's, in the last stage. */
const compare: Scenario = async ({ check }) => {
  const given: string[] = [];
  const app = await inApp(WIDE, "attempt=7", (own) => ({
    send_chat: async (ask) => {
      given.push((await own.attempt({ board_id: ask.board_id }))!.answers[8]!.text);
      return own.send_chat(ask);
    },
  }));
  await during(check, app, async () => {
    await app.open("News feed");
    await canAsk(app);
    const button = () => app.all(".document button").find((each) => each.textContent === "Compare with a strong answer");
    check("before the last stage there is no comparison", button() === undefined);
    await app.stage("Any Questions?");
    check("in the last stage there is", button() !== undefined && !isOff(button()!));
    await app.press(app.button("Chat"));
    await app.press(app.field()!);
    await app.type("I am least sure of the cache");
    await app.press(button()!);
    await until("request", () => sent(app) === 1);
    check(`it shows the chat, and asks with the words on the screen: "${given[0]}"`, app.find(".chat") !== null && given[0] === "I am least sure of the cache");
    check(`for a comparison: "${last(app).text}", ${JSON.stringify(last(app).about)}`, last(app).text === "Compared my design with a strong answer" && last(app).about?.stage === 9 && last(app).about?.aim === "compare");
    check(`the learner stays where they write: ${app.focused()?.tagName}`, app.focused() === app.field());
    check("the comparison is off while it comes, and the buttons of the stage never are", isOff(button()!) && !isOff(finish(app)));
    button()!.click();
    finish(app).click();
    await answered(app);
    check(`it is a text in the chat, without a verdict: ${sent(app)}, ${marks(app)}`, sent(app) === 1 && said(app).at(-1)!.textContent!.includes("What a strong answer adds") && app.find(".chat .verdict") === null && marks(app) === "---------");
    check("and it is on again", !isOff(button()!));
    await app.press(button()!);
    await wait(100);
    check(`with nothing changed it is not asked for again: ${sent(app)}, "${why(app)}"`, sent(app) === 1 && !coming(app) && why(app) === UNCHANGED);
    // Any of the nine stages is part of what is compared.
    await app.stage("Requirements");
    await change(app, "One more thing");
    await app.stage("Any Questions?");
    box(app).focus();
    await app.type("Why");
    await app.press(button()!);
    await until("second request", () => sent(app) === 2);
    check(`whoever writes in the chat stays there: ${app.focused()?.tagName}, "${box(app).value}"`, app.focused() === box(app) && box(app).value === "Why");
    await answered(app);
  });
};

/** A part that the chat names is on the drawing, which the document can cover. */
const toboth: Scenario = async ({ check }) => {
  const message = (more: Partial<ChatMessage>): ChatMessage => ({ id: "m1", role: "claude", text: "", parts: {}, ended: "whole", stage: 6, aim: "ask", ready: null, odd: false, proposal: null, state: null, created_at: 1, ...more });
  const app = await inApp(WIDE, "attempt=6", () => ({
    chat: ({ board_id }) => (board_id === app.id ? [message({ id: "m0", role: "learner", text: "Where are the links?" }), message({ text: "[[p1|Links]] holds them.", parts: { p1: "q-body" }, proposal: { edits: [{ do: "rename", of: "p1", name: "Link store", why: "" }], dropped: 0 }, state: "open" })] : []),
  }));
  await during(check, app, async () => {
    // As wide as the learner has made them: between the two no room is left for what is wide, though there would be with the usual widths.
    await app.resize(1320, 860);
    for (const [document, view] of [[340, "Both"], [620, "Canvas"]] as const) {
      localStorage.setItem("bob.widths", JSON.stringify({ document, chat: 340 }));
      await app.start();
      const b = await app.open("News feed");
      await until("name", () => app.find(".chat .part-name"));
      if (app.find(".palette")) await app.press(app.button("Hide pieces"));
      await app.view("Both");
      const wide = b.editor.getSceneElementsIncludingDeleted().map((e) => (e.id === "q-body" ? { ...e, width: 300, version: e.version + 1 } : e));
      b.editor.updateScene({ elements: wide, appState: { scrollX: 3000 } });
      await b.hand.quiet(100);
      await app.press(app.find(".chat .part-name")!);
      await b.hand.quiet(150);
      const then = app.all('[aria-label="What shows"] [aria-pressed="true"]').map((each) => each.textContent).join();
      check(`beside a document of ${document}, a part of 300 is shown in "${then}"`, then === view);
    }
    localStorage.removeItem("bob.widths");
    await app.start();
    await app.resize(WIDE.width, WIDE.height);
    const b = await app.open("News feed");
    await until("name", () => app.find(".chat .part-name"));
    /** Whether the piece shows on the free part of the canvas. */
    let where = "";
    const isSeen = () => {
      const body = live(b).find(({ id }) => id === "q-body")!;
      const { clientX, clientY } = b.hand.onScreen([body.x + body.width / 2, body.y + body.height / 2]);
      const canvas = app.find(".canvas")!.getBoundingClientRect();
      const at = b.editor.getAppState();
      const met = app.page().document.elementFromPoint(clientX, clientY);
      where = `${Math.round(clientX)},${Math.round(clientY)} on ${met?.tagName} ${met?.className} in ${at.width}x${at.height} at ${at.offsetLeft}`;
      return Math.abs(at.offsetLeft - canvas.left) < 1 && Math.abs(at.width - canvas.width) < 1 && met?.closest(".excalidraw") != null;
    };
    /** Presses it with the piece far to the right of what shows, so that it comes to the edge that moves with the view. */
    const press = async (what: string) => {
      b.editor.updateScene({ appState: { scrollX: 3000, scrollY: 2000, selectedElementIds: {} } });
      await b.hand.quiet();
      const isAway = !isSeen();
      await app.press(app.find(what)!);
      await b.hand.quiet(100);
      return isAway;
    };
    for (const width of [1512, 1320, 960]) {
      await app.resize(width, width === 960 ? 650 : 860);
      // As a board opens at that width: the palette would cover much of the canvas there.
      if (width === 960) await app.press(app.button("Hide pieces"));
      for (const what of [".chat .part-name", ".chat .proposed .goes"]) {
        await app.view("Document");
        await app.press(app.field()!);
        const isAway = await press(what);
        // The field goes with the document, and the drawing takes the focus. Where it stays, so does the focus.
        const isOnDrawing = app.focused()?.closest(".excalidraw") != null;
        check(`${width}: whoever wrote is ${isOnDrawing ? "on the drawing" : `at ${app.focused()?.tagName}`} then`, width === 960 ? isOnDrawing : app.field() !== null && app.focused() === app.field());
        const view = app.all('[aria-label="What shows"] [aria-pressed="true"]').map((each) => each.textContent).join();
        // Between the document and the chat nothing of it could be seen in the narrow window.
        const isShown = isAway && view === (width === 960 ? "Canvas" : "Both") && isSeen() && (!what.includes("part-name") || selected(b).includes("q-body"));
        check(`${width}, from "Document", "${app.find(what)!.textContent}" goes to "${view}", and the piece shows there: ${where}`, isShown);
        const there = where;
        await press(what);
        isSeen();
        check(`${width}: it is just where it is when the drawing shows already: ${where}`, where === there);

        // In "Both" the document stands beside the canvas, or in the narrow window over it, and the chat too.
        await app.view("Both");
        const wasAway = await press(what);
        const then = app.all('[aria-label="What shows"] [aria-pressed="true"]').map((each) => each.textContent).join();
        check(`${width}, from "Both", "${app.find(what)!.textContent}" goes to "${then}", and the piece shows there: ${isSeen()}, ${where}`, wasAway && then === (width === 960 ? "Canvas" : "Both") && isSeen());
      }
      await app.view("Canvas");
      await app.press(app.find(".chat .part-name")!);
      check(`${width}: from "Canvas" it leaves the view as it is`, app.find(".document") === null && selected(b).includes("q-body"));
    }
  });
};

export const FINISHING: Readonly<Record<string, Scenario>> = {
  finish: inTurn(judged, failing, long, anywhere),
  finishempty: empty,
  finishkeys: keys,
  finishunread: unread,
  hints,
  compare,
  toboth,
};
