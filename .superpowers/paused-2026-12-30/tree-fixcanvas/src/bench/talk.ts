// The chat's panel beside a real canvas, with a pretended Rust behind it: what its links do on the board, what a question takes
// along from it, and that neither takes the other's keys. The whole app with a chat is at `bench.html?show=app` (see app.tsx).
import { Fragment, createElement, useState } from "react";
import type { OpenAttempt } from "../challenge/attempt.ts";
import { createRoot } from "react-dom/client";
import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import type { Commands } from "../api/commands.ts";
import type { ChatMessage, ChatReply, ChatText, ClaudeStatus, Edit, SendChat, Settings } from "../api/types.ts";
import type { Bob } from "../canvas/bob.ts";
import { ChatPanel } from "../chat/ChatPanel.tsx";
import type { Chat } from "../chat/asking.ts";
import { useAsking } from "../chat/useAsking.ts";
import { createChats, type ChatsPorts } from "../chat/chats.ts";
import { createLighting } from "../chat/lighting.ts";
import { claude } from "../claude/status.ts";
import { Settings as SettingsWindow } from "../settings/Settings.tsx";
import { openSettings, settings, settingsWindow } from "../settings/store.ts";
import { HELD_BACK } from "./chat.ts";
import { wait } from "./hand.ts";
import { arrow, live, piece, stored, the, type Bench, type Scenario } from "./scenarios.ts";

type Check = Parameters<Scenario>[0]["check"];

/** These two are shared with ask.ts: the page keeps the settings that it has read, for the scenarios that come after too. */
export const READY: ClaudeStatus = { program: "/bench/claude-code", sign_in: { is: "plan", plan: "max" }, credits: false, requests_today: 0, recorded: false };
export const CHOSEN: Settings = {
  model: "opus",
  effort: "medium",
  language: "en",
  tone: "normal",
  theme: "dark",
  board: "light",
  credits_noted: true,
  models: [{ id: "opus", name: "Opus" }],
  efforts: [{ id: "medium", name: "Standard" }],
  languages: [],
  tones: [],
  themes: [],
  boards: [],
};
const message = (id: string, role: ChatMessage["role"], text: string, more: Partial<ChatMessage> = {}): ChatMessage => ({ id, role, text, parts: {}, ended: "whole", stage: null, aim: "ask", ready: null, odd: false, proposal: null, state: null, created_at: 0, ...more });

const board = () => {
  const [p, q] = [piece("p", "service", "Service", 60, 100), piece("q", "database", "Links", 320, 100)];
  return stored([arrow("a", p, q, "reads"), ...p, ...q]);
};
/** So many elements that board has: two pieces of three, and an arrow with its words. */
const ALL = 8;
const SAID = [
  message("m1", "learner", "What holds the links?"),
  // One that is there, one that is erased by now, and one that the design never had.
  message("m2", "claude", "[[p1|Links]] holds them, not [[p2|Old store]] and not [[p9|Nobody]].", { parts: { p1: "q-body", p2: "gone" } }),
];

type PanelProps = { title?: string; stage?: number; chat: Chat; bob: Bob | null; isOver: boolean; isBusy: boolean; takesFocus: boolean };
/** The panel as on a board of its own, whose screen asks. */
function Panel({ chat, bob, title = "Ticket sales", stage, ...more }: PanelProps) {
  const asker = useAsking(chat, bob, null);
  // The panel reads no more of an attempt than which stage is open.
  const [attempt] = useState(() => (stage ? ({ watch: () => () => {}, get: () => ({ attempt: { stage, answers: [] } }) } as unknown as OpenAttempt) : null));
  const [lighting] = useState(() => createLighting(chat));
  return createElement(ChatPanel, { chat, asker, lighting, onExplain: () => {}, bob, title, attempt, onOpen: () => {}, onWrite: null, onJoin: () => {}, onTeach: () => {}, guess: null, goTo: null, toBoard: (_, then) => then(), ...more });
}

/** The panel at the right of the canvas, and what a hand does in it. */
async function beside(b: Bench) {
  /** Every command that was sent, in order. */
  const log: string[] = [];
  const asked: { question: SendChat; answer: (reply: ChatReply) => void; fail: (why: string) => void }[] = [];
  /** What the pretended Rust has to say. `chat` can be held back, and fail, and so can `settle`. */
  const rust = { status: READY, chosen: CHOSEN, chat: async (): Promise<ChatMessage[]> => SAID, settle: async (_: Commands["settle_proposal"]["ask"]): Promise<null> => null };
  let hear = (_: ChatText) => {};

  const answered: Partial<{ [K in keyof Commands]: (ask: Commands[K]["ask"]) => Commands[K]["gives"] | Promise<Commands[K]["gives"]> }> = {
    chat: () => rust.chat(),
    send_chat: (question) => new Promise((answer, fail) => asked.push({ question, answer, fail })),
    stop_chat: () => null,
    clear_chat: () => null,
    settle_proposal: (ask) => rust.settle(ask),
    // It starts Claude Code, which takes a moment.
    claude_status: () => wait(60).then(() => rust.status),
    retry_claude: () => (rust.status = READY),
    settings: () => rust.chosen,
    change_setting: ({ key, value }) => (rust.chosen = { ...rust.chosen, [key]: key === "credits_noted" ? value === "true" : value }),
  };
  const call = async (name: string, ask?: unknown) => {
    log.push(name);
    const command = answered[name as keyof Commands] as ((ask: unknown) => unknown) | undefined;
    if (!command) throw `The bench knows no command "${name}".`;
    return command(ask);
  };
  mockIPC((name, args) => call(name, (args as { ask?: unknown } | undefined)?.ask));
  const chatOf = createChats({
    call: call as ChatsPorts["call"],
    listen: async (all) => void (hear = all),
    newId: () => `r${asked.length + 1}`,
    soon: (then) => void requestAnimationFrame(then),
    failed: () => void claude.refresh(),
  });

  const host = document.createElement("div");
  host.style.cssText = "order: 1; flex: none; display: flex; min-height: 0;";
  document.querySelector(".body")!.append(host);
  let root = createRoot(host);
  const box = () => host.querySelector("textarea");
  const keyOn = (type: "keydown" | "keyup", on: Element, key: string, more: KeyboardEventInit = {}) => on.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true, composed: true, view: window, ...more }));

  const panel = {
    log,
    asked,
    rust,
    host,
    chatOf,
    box,
    hear: (piece: ChatText) => hear(piece),
    /** With Settings in the same tree, as in the app. They show nothing until they are opened. */
    show: async (chat: Chat, more: { title?: string; stage?: number; takesFocus?: boolean; bob?: Bob | null; isOver?: boolean; isBusy?: boolean } = {}) => {
      const { bob = b.bob, isOver = false, isBusy = false, takesFocus = false, title, stage } = more;
      const chatPanel = createElement(Panel, { chat, bob, isOver, isBusy, takesFocus, title, stage });
      root.render(createElement(Fragment, null, chatPanel, createElement(SettingsWindow)));
      await wait(60);
    },
    /** Takes the panel away, as when the chat is hidden or the board is left. */
    hide: async () => {
      root.unmount();
      root = createRoot(host);
      await wait(20);
    },
    away: () => {
      b.bob.light([]);
      settingsWindow.close();
      root.unmount();
      host.remove();
      clearMocks();
    },
    button: (words: string) => [...host.querySelectorAll("button")].find((each) => each.textContent === words),
    names: () => [...host.querySelectorAll<HTMLButtonElement>(".part-name")],
    read: () => [...host.querySelectorAll('[role="log"] > *')].map((each) => each.textContent),
    /**
     * Keys as a browser acts on them, which it does not for those that a page makes up: a sign goes in where the caret is, Enter
     * presses a button at once, and Space when it is let go. `repeat`: the key was down before the focus came here.
     */
    strike: async (key: string, more: KeyboardEventInit = {}) => {
      const on = document.activeElement ?? document.body;
      if (keyOn("keydown", on, key, more)) {
        if (on instanceof HTMLTextAreaElement && key.length === 1 && !more.metaKey) {
          on.setRangeText(key, on.selectionStart, on.selectionEnd, "end");
          on.dispatchEvent(new InputEvent("input", { bubbles: true }));
        }
        if (on instanceof HTMLButtonElement && key === "Enter") on.click();
        if (on instanceof HTMLButtonElement && key === " " && document.activeElement === on && keyOn("keyup", on, key)) on.click();
      }
      await wait(12);
    },
    /** Clicks into the box, and types in place of what is in it. */
    type: async (text: string) => {
      await b.hand.push(box()!);
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box(), text);
      box()!.dispatchEvent(new InputEvent("input", { bubbles: true }));
      await wait(60);
    },
  };
  return panel;
}

/** What has the focus, in words. */
const focused = () => {
  const at = document.activeElement;
  return at === null || at === document.body ? "nothing" : `${at.tagName.toLowerCase()} "${(at.getAttribute("aria-label") ?? at.textContent ?? "").slice(0, 40)}"`;
};
const isMessage = () => document.activeElement?.getAttribute("role") === "status";

/** The next keys, with a piece selected on the board and what had the focus in the chat just gone. It is to be on `on` now. */
async function isUnharmed(b: Bench, check: Check, when: string, on: Element | null): Promise<void> {
  const at = focused();
  const isOn = on !== null && document.activeElement === on;
  await b.hand.key("Delete");
  await b.hand.key("r");
  check(`${when}: the focus is on ${at}, and Delete and R do nothing on the board`, isOn && live(b).length === ALL && b.editor.getAppState().activeTool.type === "selection");
}

const talk: Scenario = async ({ open, check }) => {
  const b = await open(board());
  const was = the(b, "q-body").x;
  const c = await beside(b);
  const rings = () => [...document.querySelectorAll<HTMLElement>(".layer .lit")].map((ring) => ring.dataset.around).join();
  const point = async (type: "mouseover" | "mouseout") => {
    c.names()[0]!.dispatchEvent(new MouseEvent(type, { bubbles: true, relatedTarget: document.body }));
    await wait(60);
  };
  const { host, asked, box, button } = c;
  try {
    settings.load();
    await claude.refresh();
    const chat = c.chatOf("b1");
    await chat.load();
    await c.show(chat);
    await b.hand.quiet(200);

    // The names in an answer.
    check(`only a part that is on the board is a button: ${c.names().length}, "${host.querySelector(".answer")?.textContent}"`, c.names().length === 1 && c.names()[0]?.textContent === "Links" && host.querySelector(".answer")?.textContent === "Links holds them, not Old store and not Nobody.");
    await point("mouseover");
    check(`the pointer on it lights the piece: ${rings()}`, rings() === "q-body");
    await point("mouseout");
    check("and leaves it dark again", rings() === "");
    c.names()[0]!.focus();
    await wait(60);
    check(`so does the focus: ${rings()}`, rings() === "q-body");
    await b.hand.key("r");
    await b.hand.key("Delete");
    check("the chat's keys do nothing on the board", b.editor.getAppState().activeTool.type === "selection" && live(b).length === ALL);
    c.names()[0]!.click();
    await b.hand.quiet();
    check(`a click selects it: ${b.bob.about().join()}`, b.bob.about().join() === "Links");
    check(`and the box says what a question is about: ${host.querySelector(".about")?.textContent}`, host.querySelector(".about")?.textContent === "About: Links");
    await point("mouseover");
    document.querySelector<HTMLElement>(".excalidraw-container")!.focus();
    await b.hand.key("Delete");
    await wait(60);
    check(`erased, it is a word, and its ring is gone: ${c.names().length}, "${rings()}"`, c.names().length === 0 && rings() === "" && host.querySelector(".answer")?.textContent?.startsWith("Links holds") === true);
    await b.hand.undo();
    await wait(60);
    check("and a button again after an undo", c.names()[0]?.textContent === "Links");

    // A question, with a text on the board that is not finished yet.
    await b.hand.click([200, 420]);
    await b.hand.key("t");
    await b.hand.click([200, 420]);
    await b.hand.type("Half a word");
    await c.type("What is missing?");
    check(`a click in the box takes the focus from that text: ${focused()}`, document.activeElement === box());
    await c.strike("Enter");
    await wait(120);
    const first = asked[0];
    check(`Enter sends it with the words that were being typed: ${first?.question.design.drawn.map(({ label }) => label).join()}`, first?.question.text === "What is missing?" && first.question.design.drawn.some(({ label }) => label === "Half a word"));
    if (!first) return;

    // Stop comes to stand where the pickers were, under a pointer that may still be clicking.
    button("Stop")!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 2 }));
    await wait(60);
    check("the second half of a double click on Send does not stop the answer", !c.log.includes("stop_chat") && !chat.get().isStopping);

    // An answer that comes in many pieces, with HTML and a part of this very design in it.
    const links = first.question.design.pieces.find(({ label }) => label === "Links")!;
    const pieces = [..."<img src=x onerror=alert(1)> "].concat(`[[${links.id}|Links]]`, " is **alone");
    await b.hand.quiet(200);
    let reports = 0;
    let draws = 0;
    const leave = b.editor.onChange(() => void reports++);
    const unwatch = chat.watch(() => void draws++);
    for (const text of pieces) c.hear({ request_id: first.question.request_id, text, again: false });
    await wait(120);
    leave();
    unwatch();
    const coming = host.querySelector('[aria-live="off"] .answer');
    check(`${pieces.length} pieces in one frame are drawn ${draws} time, and the canvas ${reports} times`, draws === 1 && reports === 0);
    check(`HTML in an answer is words: "${coming?.textContent}"`, coming?.textContent === "<img src=x onerror=alert(1)> Links is alone" && host.querySelector("img") === null);
    check("a part in it is a button already", coming?.querySelector(".part-name")?.textContent === "Links");
    check("nothing in the log yet", c.read().length === 2);

    button("Stop")!.click();
    button("Stop")!.click();
    await wait(60);
    check(`Stop is sent once, and the focus is in the box: ${focused()}`, c.log.filter((name) => name === "stop_chat").length === 1 && document.activeElement === box());
    first.answer({
      messages: [message("m3", "learner", "What is missing?"), message("m4", "claude", `[[${links.id}|Links]] is alone`, { ended: "stopped", parts: { [links.id]: links.element } })],
      left_out: 0,
      taught: false,
    });
    await wait(100);
    check(`what came is in the log: "${c.read().at(-1)}"`, c.read().length === 4 && c.read().at(-1)!.endsWith("Links is aloneStopped"));

    // Send with the pointer leaves the text on the board its focus until it has ended.
    await c.type("And now?");
    await b.hand.click([200, 520]);
    await b.hand.key("t");
    await b.hand.click([200, 520]);
    await b.hand.type("Second word");
    const send = button("Send")!;
    const isKept = !send.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    send.click();
    await wait(200);
    check(`Send takes the last words along too: ${asked[1]?.question.design.drawn.map(({ label }) => label).join()}`, isKept && asked[1]?.question.design.drawn.some(({ label }) => label === "Second word") === true);
    asked[1]?.answer({ messages: [], left_out: 0, taught: false });
    await wait(60);
    check(`stopped before a word came, the question is in the box again: "${box()?.value}"`, box()?.value === "And now?");
    check("the pieces are where they were", the(b, "q-body").x === was);
  } finally {
    c.away();
  }
};

/** What had the focus goes away, and the learner types on: nothing of that is to reach the drawing. */
const typedOn: Scenario = async ({ open, check }) => {
  const b = await open(board());
  const c = await beside(b);
  const ask = async (text: string) => {
    await c.type(text);
    await c.strike("Enter");
    await wait(120);
    return c.asked.at(-1)!;
  };
  try {
    settings.load();
    await claude.refresh();
    const chat = c.chatOf("b1");
    await chat.load();
    await c.show(chat);
    b.bob.goTo("p-body");
    await b.hand.quiet(200);

    const first = await ask("What is alone?");
    const links = first.question.design.pieces.find(({ label }) => label === "Links")!;
    const text = `[[${links.id}|Links]] is alone.`;
    c.hear({ request_id: first.question.request_id, text, again: false });
    await wait(60);
    c.host.querySelector<HTMLElement>('[aria-live="off"] .part-name')!.focus();
    first.answer({ messages: [message("m3", "learner", "What is alone?"), message("m4", "claude", text, { parts: { [links.id]: links.element } })], left_out: 0, taught: false });
    await wait(60);
    await isUnharmed(b, check, "the answer ends with the focus on a name in it", c.box());

    const second = await ask("And then?");
    c.button("Stop")!.focus();
    second.answer({ messages: [message("m5", "learner", "And then?"), message("m6", "claude", "Nothing.")], left_out: 0, taught: false });
    await wait(60);
    await isUnharmed(b, check, "it ends with the focus on Stop", c.box());

    // A name whose piece goes with an undo from the chat: undo and redo are the only keys that pass.
    c.names()[0]!.focus();
    const isOn = c.names()[0] === document.activeElement;
    const after: string[] = [];
    for (const key of ["a", "d", "c", "x", "g"]) {
      await b.hand.key(key, { metaKey: true });
      after.push(focused());
    }
    check(`Cmd+A, Cmd+D and the like do nothing on the board: ${after.join()} ${live(b).length} elements, ${b.bob.about().join()}`, isOn && live(b).length === ALL && b.bob.about().join() === "Service");
    const chosen = getSelection()!.toString();
    check(`Cmd+A selects the messages, names and all: "${chosen.replace(/\s+/g, " ").slice(0, 200)}"`, ["What holds the links?", "Links holds them, not Old store", "Links is alone.", "Nothing."].every((words) => chosen.replace(/\s+/g, " ").includes(words)) && !/Ask about|Clear Chat|Coach/.test(chosen));
    await b.hand.click([500, 500]);
    b.bob.goTo("q-body");
    await b.hand.quiet();
    document.querySelector<HTMLElement>(".excalidraw-container")!.focus();
    await b.hand.key("Delete");
    await wait(60);
    c.host.querySelector<HTMLElement>(".talk")!.focus();
    await b.hand.key("z", { metaKey: true });
    await wait(60);
    check(`Cmd+Z in the messages undoes on the board: ${live(b).length} elements`, live(b).length === ALL);
    c.names()[0]!.focus();
    await b.hand.key("z", { metaKey: true, shiftKey: true });
    await wait(60);
    check(`and Cmd+Shift+Z does it again, when the name under the focus is a word: ${focused()}`, live(b).length < ALL && c.names().length === 0 && document.activeElement === c.box());
    document.querySelector<HTMLElement>(".excalidraw-container")!.focus();
    await b.hand.undo();

    // A press on a button of the chat, while something is typed in its box.
    await c.type("Half a ");
    await b.hand.push(c.button("Clear Chat")!);
    check(`a press on a button leaves the focus in the box: ${focused()}`, document.activeElement === c.box());

    // A chat that is on its way, and one that cannot be read.
    await c.hide();
    let give: (said: ChatMessage[]) => void = () => {};
    c.rust.chat = () => new Promise((said) => (give = said));
    const late = c.chatOf("b2");
    void late.load();
    await c.show(late, { bob: null });
    await wait(300);
    check("while the chat is read, a line says so", c.host.innerText.includes("Opening the chat..."));
    give([]);
    await wait(300);
    check("and while the canvas is not there yet", c.host.innerText.includes("Opening the chat..."));
    await c.show(late);
    await wait(60);
    check("but no longer", !c.host.innerText.includes("Opening the chat..."));

    await c.hide();
    c.rust.chat = async () => Promise.reject("The library is locked.");
    const locked = c.chatOf("b3");
    void locked.load();
    await c.show(locked);
    c.rust.chat = async () => SAID;
    b.bob.goTo("p-body");
    await b.hand.quiet();
    const again = c.button("Try again");
    again?.focus();
    await c.strike("Enter");
    await wait(100);
    check(`a chat that could not be read is there after "Try again": ${c.read().length} messages`, again !== undefined && c.read().length === 2);
    await isUnharmed(b, check, "and its button is gone", c.box());

    // An answer that fills the view in one go, and a learner who scrolls up before the browser has told of the way down.
    const long = await ask("Tell me more.");
    const view = c.host.querySelector<HTMLElement>(".talk")!;
    let down = 0;
    const scrolling = new MutationObserver(() => {
      if (down || view.scrollTop < 200) return;
      down = view.scrollTop;
      view.scrollTop = 20;
    });
    scrolling.observe(view, { childList: true, subtree: true, characterData: true });
    c.hear({ request_id: long.question.request_id, text: "one word after the other ".repeat(200), again: false });
    await wait(200);
    c.hear({ request_id: long.question.request_id, text: "and more ".repeat(100), again: false });
    await wait(200);
    scrolling.disconnect();
    check(`scrolled up from ${Math.round(down)}, the messages stay there while more comes: ${Math.round(view.scrollTop)}`, down > 0 && Math.round(view.scrollTop) === 20);
  } finally {
    c.away();
  }
};

/** Something other than the plan pays while the learner types the next question. No key is to press what turns up then. */
const typedOver: Scenario = async ({ open, check }) => {
  const b = await open(board());
  const c = await beside(b);
  const count = (name: string) => c.log.filter((each) => each === name).length;
  const strikeAll = async (keys: string) => {
    for (const key of keys) await c.strike(key);
  };
  try {
    settings.load();
    await claude.refresh();
    const chat = c.chatOf("b1");
    await chat.load();
    await c.show(chat, { takesFocus: true });
    await c.type("What breaks first?");
    await c.strike("Enter");
    await wait(120);
    await strikeAll("And w");
    c.rust.status = { ...READY, credits: true, paid_by: "credits" };
    c.asked[0]!.fail(HELD_BACK);
    // The first of these come before the status is there, and the last ones long after it.
    await strikeAll("hat then");
    await c.strike("Enter");
    await strikeAll(" goes ");
    await c.strike(" ", { repeat: true });
    await c.strike("Enter");
    await c.strike("Enter", { repeat: true });
    await wait(200);
    await strikeAll("next? ");
    await c.strike(" ", { repeat: true });
    await c.strike("Enter", { repeat: true });
    await c.strike("Enter");
    await wait(100);
    check(`typing on asks nothing and presses nothing: ${c.log.join()}`, count("send_chat") === 1 && count("retry_claude") === 0);
    check(`every key is in the box, under the question that failed: ${JSON.stringify(c.box()?.value)}`, c.box()?.value === "What breaks first?\n\nAnd what then goes  next?  ");
    check(`the focus has stayed there: ${focused()}`, document.activeElement !== null && document.activeElement === c.box());
    check("it says why Claude cannot be asked, and what failed", c.host.innerText.includes("Your plan may not have paid") && c.host.innerText.includes(HELD_BACK) && c.button("Try again") === undefined);

    // A key that is held from before presses none of the buttons.
    c.button("Open Settings")!.focus();
    await c.strike("Enter", { repeat: true });
    await c.strike(" ", { repeat: true });
    check("a key that is held does not open Settings", settingsWindow.get() === null);
    await c.strike("Enter");
    await wait(100);
    const again = [...document.querySelectorAll<HTMLButtonElement>(".settings button")].find((each) => each.textContent === "Try again");
    again?.focus();
    await c.strike("Enter");
    await wait(100);
    await c.strike("Escape");
    check(`a key of its own does, "Try again" is there, and after it the focus is in the box: ${focused()}`, count("retry_claude") === 1 && settingsWindow.get() === null && c.button("Open Settings") === undefined && document.activeElement === c.box());

    // The panel goes and comes back.
    await c.hide();
    await c.show(chat, { takesFocus: true });
    const field = c.box()!;
    check(`the box comes back with the draft and the caret at its end: ${field.selectionStart} of ${field.value.length}`, document.activeElement === field && field.value !== "" && field.selectionStart === field.value.length && field.selectionEnd === field.value.length);

    c.button("Clear Chat")!.focus();
    await c.strike("Enter");
    const isAsked = c.button("Clear all?") !== undefined;
    await c.strike("Enter", { repeat: true });
    await c.strike(" ", { repeat: true });
    check("nor does it clear the chat", isAsked && count("clear_chat") === 0 && c.read().length === 2);

    // Opened while Claude cannot be asked, and with nothing typed: there is no box.
    await c.hide();
    c.rust.status = { ...READY, sign_in: { is: "signed_out" } };
    await claude.refresh();
    const other = c.chatOf("b2");
    await other.load();
    await c.show(other, { takesFocus: true });
    check(`without a box the focus is on the message, and on no button: ${focused()}`, c.box() === null && isMessage());
    const before = c.log.length;
    await c.strike("Enter", { repeat: true });
    await c.strike(" ", { repeat: true });
    await b.hand.key("Delete");
    check("keys do nothing there", c.log.length === before && live(b).length === ALL);
    c.rust.status = READY;
    await claude.refresh();
    await wait(60);
    check(`once Claude is ready the focus is in the box: ${focused()}`, c.box() !== null && document.activeElement === c.box());

    // Before the first question ever.
    await c.hide();
    await settings.change("credits_noted", "false");
    await c.show(other, { takesFocus: true });
    c.button("Done, start")!.focus();
    const changes = count("change_setting");
    await c.strike("Enter", { repeat: true });
    await c.strike(" ", { repeat: true });
    check("a key that is held does not say that the credits are off", count("change_setting") === changes);
    await c.strike(" ");
    await wait(60);
    check(`a key of its own does: ${focused()}`, count("change_setting") === changes + 1 && document.activeElement === c.box());
  } finally {
    await settings.change("credits_noted", "true").catch(() => {});
    c.away();
  }
};

/** Settings lie over the chat, and when they close, what had the focus in it can be gone, or off for a moment. */
const settled: Scenario = async ({ open, check }) => {
  const b = await open(board());
  const c = await beside(b);
  const settingsButton = (words: string) => [...document.querySelectorAll<HTMLButtonElement>(".settings button")].find((each) => each.textContent === words);
  try {
    settings.load();
    c.rust.status = { ...READY, sign_in: { is: "signed_out" } };
    c.rust.chat = async () => [];
    await claude.refresh();
    const chat = c.chatOf("b1");
    await chat.load();
    b.bob.goTo("p-body");
    await b.hand.quiet(200);

    // The learner signs in while Settings are open: the message is gone after that, and the box is there.
    await c.show(chat, { takesFocus: true });
    const isOnMessage = isMessage();
    await b.hand.push(c.button("Open Settings")!);
    check(`Settings open from the message, and have the focus: ${focused()}`, isOnMessage && document.activeElement?.closest(".settings") !== null);
    c.rust.status = READY;
    await claude.refresh();
    await wait(60);
    await b.hand.push(settingsButton("Done")!);
    await isUnharmed(b, check, "Settings close after the message has gone", c.box());

    // An offer is off while BOB asks how Claude stands, which it does whenever Settings open.
    c.button("Where does this design break first?")!.focus();
    openSettings();
    await wait(20);
    await c.strike("Escape");
    const isOff = c.button("Where does this design break first?")?.disabled;
    await isUnharmed(b, check, `they close while the offer that had the focus is off (${isOff})`, c.box());

    // What had the focus and can take it gets it back, in the chat and on the board.
    await wait(120);
    c.button("Where does this design break first?")!.focus();
    openSettings();
    await wait(120);
    await c.strike("Escape");
    check(`an offer that is there gets the focus back: ${focused()}`, document.activeElement !== null && document.activeElement === c.button("Where does this design break first?"));
    document.querySelector<HTMLElement>(".excalidraw-container")!.focus();
    openSettings();
    await wait(120);
    await c.strike("Escape");
    check(`and so does the board: ${focused()}`, document.activeElement === document.querySelector(".excalidraw-container"));

    // A press on what takes no focus by itself. A browser gives it to what that lies in, and to the page when nothing there takes it.
    await b.hand.push(c.box()!);
    chat.say("Something did not work.");
    await wait(60);
    const plain = c.host.querySelector<HTMLElement>(".chat-notice")!;
    if (!plain.closest("[tabindex]")) (document.activeElement as HTMLElement).blur();
    await b.hand.push(plain);
    const aside = c.host.querySelector<HTMLElement>(".chat")!;
    check(`a plain part of the chat shows no ring: ${getComputedStyle(aside).outlineStyle}`, getComputedStyle(aside).outlineStyle === "none");
    await isUnharmed(b, check, "a press on a plain part of the chat", aside);
    await b.hand.key("a", { metaKey: true });
    check(`Cmd+A there leaves the board alone too: ${b.bob.about().join()}`, b.bob.about().join() === "Service");
  } finally {
    c.away();
  }
};

/** What the second half of a double click lands on, once something else lies under the pointer, and Escape, by which macOS leaves full screen. */
const twice: Scenario = async ({ open, check }) => {
  const b = await open(board());
  const c = await beside(b);
  const count = (name: string) => c.log.filter((each) => each === name).length;
  const second = async (on: Element | null | undefined, detail = 2) => {
    const more = { bubbles: true, cancelable: true, composed: true, view: window, detail };
    on?.dispatchEvent(new PointerEvent("pointerdown", { ...more, pointerId: 1 }));
    if (on?.dispatchEvent(new MouseEvent("mousedown", more))) on.closest<HTMLElement>("[tabindex], button, textarea")?.focus({ preventScroll: true });
    on?.dispatchEvent(new MouseEvent("click", more));
    await wait(100);
  };
  /**
   * A double click: the first half on this button, the second on whatever lies there after it. Gives what that was. With `detail`
   * 1 they are two presses, one a while after the other.
   */
  const pressTwice = async (on: HTMLElement, detail = 2) => {
    const { x, y, width, height } = on.getBoundingClientRect();
    await b.hand.push(on);
    await wait(100);
    const under = document.elementFromPoint(x + width / 2, y + height / 2);
    await second(under, detail);
    return `${under?.tagName.toLowerCase()} "${under?.textContent?.slice(0, 40)}"`;
  };
  const inSettings = (words: string) => [...document.querySelectorAll<HTMLButtonElement>(".settings button")].find((each) => each.textContent === words)!;
  const { get, failure } = claude;
  try {
    settings.load();
    await claude.refresh();
    const chat = c.chatOf("b1");
    await chat.load();
    await c.show(chat);
    await c.type("What breaks first?");
    await c.strike("Enter");
    await wait(120);
    c.rust.status = { ...READY, credits: true, paid_by: "credits" };
    c.asked[0]!.fail(HELD_BACK);
    await wait(200);

    // The chat has no button that takes the mark back: whatever a press was meant for, there is none that it could land on.
    const isHeldBack = () => c.host.innerText.includes("Your plan may not have paid");
    const inChat = () => [...c.host.querySelectorAll<HTMLElement>(".not-ready button")].map((each) => `${each.textContent}${each.matches(".main") ? " (main)" : ""}`).join();
    check(`while the plan may not have paid the chat has one button: ${inChat()}`, isHeldBack() && inChat() === "Open Settings (main)");
    // In a window of 1320x840, which is the app's own, "Done" of Settings lies over it.
    const beside = await pressTwice(c.button("Open Settings")!);
    check(`a double click on "Open Settings" leaves them open: its second half is on ${beside}`, settingsWindow.get() === "claude");
    openSettings("claude");
    await wait(120);
    const under = await pressTwice(inSettings("Done"));
    check(`a double click on "Done" closes Settings and no more: at ${innerWidth}x${innerHeight} its second half is on ${under}`, settingsWindow.get() === null && count("retry_claude") === 0 && isHeldBack());
    openSettings("claude");
    await wait(120);
    const single = await pressTwice(inSettings("Done"), 1);
    check(`nor do two presses take the mark back: the second is on ${single}`,count("retry_claude") === 0 && isHeldBack());
    settingsWindow.close();
    await wait(60);

    // How Claude stands is not known, and the answer to "Check again" is that credits pay.
    claude.get = () => (get()?.credits ? get() : null);
    claude.failure = () => (get()?.credits ? "" : "Claude Code gave no answer.");
    const forget = async () => {
      c.rust.status = READY;
      await claude.refresh();
      await wait(60);
      c.rust.status = { ...READY, credits: true, paid_by: "credits" };
    };
    await forget();
    check(`a status that could not be had is asked for by a button of its own: "${c.host.querySelector(".not-ready")?.textContent}"`, c.host.querySelector(".not-ready")?.textContent === "BOB could not look for ClaudeClaude Code gave no answer.Check againOpen Settings");
    c.button("Check again")!.focus();
    await c.strike("Enter");
    await wait(150);
    const at = focused();
    await c.strike("Enter");
    await c.strike(" ");
    await wait(100);
    check(`what turns up in its place has not got the focus, and the next key does not press it: ${at}`, settingsWindow.get() === null && isHeldBack() && document.activeElement === c.box());
    await forget();
    const later = await pressTwice(c.button("Check again")!, 1);
    check(`a second press on "Check again" takes nothing back: it is on ${later}`, count("retry_claude") === 0 && isHeldBack());
    Object.assign(claude, { get, failure });

    openSettings("claude");
    await wait(120);
    await b.hand.push(inSettings("Try again"));
    await wait(100);
    check(`"Try again" in Settings does, and the chat can be used again: "${inChat()}"`, count("retry_claude") === 1 && !isHeldBack() && inChat() === "");
    settingsWindow.close();
    await wait(60);

    // The offers come to stand where "Done, start" was, and where "Try again" of a chat that could not be read.
    const asked = count("send_chat");
    b.bob.goTo("p-body");
    await b.hand.quiet();
    await c.hide();
    await settings.change("credits_noted", "false");
    c.rust.chat = async () => [];
    const other = c.chatOf("b2");
    await other.load();
    await c.show(other);
    const note = "BOB asks Claude through your own plan. Turn usage credits off on Claude's usage page, so that nothing is billed beyond your plan.";
    check(`before the first question: "${c.host.querySelector(".before p")?.textContent}"`, c.host.querySelector(".before p")?.textContent === note);
    const first = await pressTwice(c.button("Done, start")!);
    check(`a double click on "Done, start" asks nothing: ${first}`, count("send_chat") === asked);
    check(`and the focus is in the box: ${focused()}`, document.activeElement === c.box());
    await second(c.button("Explain the parts I selected."));
    check("the second half of any double click on an offer asks nothing", count("send_chat") === asked);

    await c.hide();
    c.rust.chat = async () => Promise.reject("The library is locked.");
    const locked = c.chatOf("b3");
    void locked.load();
    await c.show(locked);
    c.rust.chat = async () => [];
    const next = await pressTwice(c.button("Try again")!);
    await second(c.button("Explain the parts I selected."));
    check(`nor does one on "Try again" of a chat that could not be read: ${next}`, c.button("Explain the parts I selected.") !== undefined && count("send_chat") === asked);

    // Escape does nothing in the chat, and is taken.
    await c.type("Half a question");
    const free: string[] = [];
    for (const on of [c.box()!, c.host.querySelector<HTMLElement>(".talk")!, c.button("Send")!]) {
      on.focus();
      if ((await b.hand.key("Escape")) || document.activeElement !== on) free.push(focused());
    }
    check(`Escape is taken in the box, on the messages and on a button: ${free.join() || "all"}`, free.length === 0 && c.box()?.value === "Half a question" && b.bob.about().join() === "Service");
    check("but not from a word that is being composed", c.box()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", isComposing: true, bubbles: true, cancelable: true })));

    await c.type("");
    await b.hand.push(c.button("Explain the parts I selected.")!);
    await wait(120);
    check(`one press on an offer asks it: "${c.asked.at(-1)?.question.text}"`, count("send_chat") === asked + 1 && c.asked.at(-1)?.question.text === "Explain the parts I selected.");
  } finally {
    Object.assign(claude, { get, failure });
    await settings.change("credits_noted", "true").catch(() => {});
    c.away();
  }
};

/** While Claude writes its changes no words come, and an answer that has some must not look finished. */
const goesOn: Scenario = async ({ open, check }) => {
  const b = await open(board());
  const c = await beside(b);
  const line = () => [...c.host.querySelectorAll<HTMLElement>("p")].find((each) => each.textContent === "Claude is still writing...");
  try {
    settings.load();
    await claude.refresh();
    const chat = c.chatOf("b1");
    await chat.load();
    await c.show(chat);
    await c.type("Change something.");
    await c.strike("Enter");
    await wait(1800);
    const { question, answer } = c.asked[0]!;
    check("before the first word nothing says that it goes on", line() === undefined && c.host.innerText.includes("Claude is thinking"));
    const view = c.host.querySelector<HTMLElement>(".talk")!;
    const said = () => c.host.querySelector<HTMLElement>('[aria-live="off"] .answer')!;
    /** Where everything is: nothing of that may move for the line. */
    const places = () => JSON.stringify([view.scrollHeight, view.scrollTop, view.clientHeight, said().getBoundingClientRect().toJSON(), c.box()!.getBoundingClientRect().toJSON()]);
    c.hear({ request_id: question.request_id, text: "one word after the other ".repeat(120), again: false });
    await wait(900);
    c.hear({ request_id: question.request_id, text: "and more.", again: false });
    await wait(900);
    const before = places();
    check("nor while words come now and then", line() === undefined);
    await wait(900);
    const shown = line();
    const at = shown?.getBoundingClientRect();
    check(`with no word for a while a line says so: ${at && Math.round(at.top - said().getBoundingClientRect().bottom)} px under the answer`, at !== undefined && at.height > 0 && at.top >= said().getBoundingClientRect().bottom - 1 && at.bottom <= view.getBoundingClientRect().bottom);
    check("it moves nothing", places() === before);
    check("and is not read out", shown?.closest("[aria-live]")?.getAttribute("aria-live") === "off");
    c.hear({ request_id: question.request_id, text: " And then", again: false });
    await wait(60);
    check("the next word takes it away", said().textContent!.endsWith("And then") && line() === undefined);
    await wait(1700);
    check("it comes back when that was not all", line() !== undefined);
    answer({ messages: [message("m3", "learner", "Change something."), message("m4", "claude", "Words.")], left_out: 0, taught: false });
    await wait(60);
    check("and goes with the end", c.read().length === 4 && line() === undefined);
  } finally {
    c.away();
  }
};

/** What Claude proposes: the card under its answer, and the marks on the board that go with it. */
const offered: Scenario = async ({ open, check }) => {
  let b = await open(board());
  const c = await beside(b);
  const PARTS = { p1: "p-body", p2: "q-body", c1: "a", p7: "gone" };
  const links: Edit[] = [
    { do: "add", id: "n1", part: "Redis", kind: "cache", name: "Hot links", group: null, near: "p1" },
    { do: "connect", from: "p1", to: "n1", label: "looks up", later: true },
    { do: "rename", of: "p2", name: "Link store" },
  ];
  const offer = (id: string, edits: Edit[], more: Partial<ChatMessage> = {}, dropped = 0) => message(id, "claude", `Answer ${id}.`, { parts: PARTS, proposal: { edits: edits.map((edit) => ({ ...edit, why: "" })), dropped }, state: "open", ...more });

  /** What the card says of these changes once they are applied, until a new start. */
  const APPLIED = "Claude proposed 5 changes. / Add Hot links (Redis) / Connect Service to Hot links: looks up / Later: nobody waits for the answer. / Rename Links to Link store / Applied / Explain";

  const marks = () => [...document.querySelectorAll<HTMLElement>(".layer > .step-mark")].filter((mark) => !mark.hidden);
  /** The card of the answer that says so, its text, and its buttons. */
  const card = (id: string) => [...c.host.querySelectorAll<HTMLElement>(".said")].find((said) => said.textContent?.includes(`Answer ${id}.`))?.querySelector<HTMLElement>(".proposed") ?? null;
  const reads = (id: string) => (card(id)?.innerText ?? "nothing").replace(/\s*\n\s*/g, " / ");
  const buttons = (id: string) => [...(card(id)?.querySelectorAll("button") ?? [])];
  const buttonOf = (id: string, words: string) => buttons(id).find((each) => each.textContent === words)!;
  const names = (id: string) => buttons(id).map((each) => each.textContent).join();
  /** The words of a line of it, which lead to its mark. */
  const lineOf = (id: string, words: string) => [...(card(id)?.querySelectorAll<HTMLElement>(".goes") ?? [])].find((each) => each.innerText.includes(words))!;
  const settles = () => c.log.filter((name) => name === "settle_proposal").length;
  /** Whether there is something to undo, and something to redo. */
  const history = () => (["undo", "redo"] as const).map((which) => (document.querySelector<HTMLButtonElement>(`[data-testid="button-${which}"]`)!.disabled ? "nothing" : "something")).join();
  /** What stands on the board: every element with its place, and what is written. */
  const drawing = () => JSON.stringify(live(b).map(({ id, x, y, width, height, text }) => [id, ...[x, y, width, height].map((n) => Math.round(n ?? 0)), text]));
  const asks = async (text: string, reply: ChatMessage[]) => {
    await c.type(text);
    await c.strike("Enter");
    await wait(120);
    const isDark = marks().length === 0;
    c.asked.at(-1)!.answer({ messages: [message(`q${c.asked.length}`, "learner", text), ...reply], left_out: 0, taught: false });
    await wait(100);
    return isDark;
  };
  const isApplied = () => live(b).some((e) => e.text === "Hot links");
  /** The keys, where the focus is. They give false when something took them: then the browser does not undo what was typed. */
  const undo = () => b.hand.key("z", { metaKey: true });
  const redo = () => b.hand.key("z", { metaKey: true, shiftKey: true });
  /** The mouse goes down there, the first or the second time of a double click. False when that is not to move the focus, nor to choose words. */
  const isPress = (on: Element, detail: number) => on.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, composed: true, view: window, buttons: 1, detail }));
  /** Whether all marks lie in the canvas beside the chat, with their signs and tags. */
  const isInView = (these = marks()) => {
    const work = document.querySelector(".workspace")!.getBoundingClientRect();
    return these.length > 0 && these.flatMap((mark) => [mark, ...mark.querySelectorAll(".sign, .says")]).every((each) => {
      const { left, top, right, bottom } = each.getBoundingClientRect();
      return left >= work.left && right <= work.right && top >= work.top && bottom <= work.bottom;
    });
  };
  try {
    settings.load();
    await claude.refresh();
    // A chat of another day, as Rust gives it.
    c.rust.chat = async () => [
      message("m1", "learner", "What would you change?"),
      offer("m2", [{ do: "rename", of: "p1", name: "Shortener" }]),
      offer("m3", links, { state: "applied" }),
      offer("m4", links, { state: "discarded" }),
      offer("m5", links),
      offer("m6", [], {}, 2),
    ];
    const chat = c.chatOf("b1");
    await chat.load();
    await c.show(chat);
    await b.hand.quiet(200);
    const was = drawing();
    check(`after a new start the newest that can be applied is marked: ${marks().length} marks, ${names("m5")}, ${names("m2")}`, marks().length === 3 && names("m5") === "Explain,Apply,Discard" && names("m2") === "Show these changes,Discard");
    check(`what was settled stays so, without buttons: "${reads("m3")}", "${reads("m4")}"`, reads("m3") === "Claude proposed 3 changes. / Applied" && reads("m4") === "Claude proposed 3 changes. / Discarded" && buttons("m3").length + buttons("m4").length === 0);
    check(`where BOB could read no change there is nothing to press: "${reads("m6")}"`, reads("m6") === "Claude proposed 2 changes. / BOB could not use them." && buttons("m6").length === 0);

    // Far from what shows.
    await b.hand.push(c.box()!);
    b.editor.updateScene({ appState: { scrollX: -3000, scrollY: 900 } });
    await b.hand.quiet();
    const [saved, had] = [b.changes(), history()];
    const [added, , renamed] = [".step-mark.add", ".step-mark.connect", ".step-mark.change"].map((each) => [document.querySelector<HTMLElement>(each)!]);
    await b.hand.push(lineOf("m5", "Rename Links"));
    await b.hand.quiet();
    check(`a press on a line goes to its mark, and ticks nothing: ${names("m5")}`, isInView(renamed) && reads("m5").includes("Rename Links") && !reads("m5").includes("ticked"));
    b.editor.updateScene({ appState: { scrollX: -3000, scrollY: 900 } });
    await b.hand.quiet();
    lineOf("m5", "Add Hot links").closest("li")!.querySelector("input")!.focus();
    await c.strike("Enter");
    await b.hand.quiet();
    check(`and so does Return on its tick: ${focused()}`, isInView(added) && !reads("m5").includes("ticked"));
    await b.hand.push(c.box()!);
    check(`its changes are listed: "${reads("m5")}"`, reads("m5") === "Claude proposed 3 changes. / Add Hot links (Redis) / Connect Service to Hot links: looks up / Later: nobody waits for the answer. / Rename Links to Link store / Explain / Apply / Discard");
    check(`the focus has stayed in the box: ${focused()}`, document.activeElement === c.box());
    check("and the drawing is as it was", drawing() === was && b.changes() === saved && history() === had);
    b.editor.updateScene({ appState: { scrollX: -3000, scrollY: 900 } });
    await b.hand.quiet();
    await b.hand.push(buttonOf("m2", "Show these changes"));
    await b.hand.quiet();
    check(`an older one is marked in its place, and gone to: ${marks().length} mark, ${names("m5")}, ${names("m2")}`, marks().length === 1 && isInView() && names("m5") === "Explain,Show these changes,Discard" && names("m2") === "Apply,Discard");
    await b.hand.push(buttonOf("m5", "Discard"));
    await wait(60);
    check(`one that does not show can be discarded: "${reads("m5")}", ${marks().length} mark`, reads("m5") === "Claude proposed 3 changes. / Discarded" && marks().length === 1 && settles() === 1);
    buttonOf("m2", "Discard").focus();
    await c.strike("Enter", { repeat: true });
    await c.strike(" ", { repeat: true });
    check("a key that is held discards nothing", settles() === 1);
    await c.strike("Enter");
    await wait(60);
    check(`a key of its own does, and its marks go: "${reads("m2")}", ${marks().length} marks`, reads("m2") === "Claude proposed 1 change. / Discarded" && marks().length === 0 && settles() === 2);
    await isUnharmed(b, check, "after Discard", c.box());

    // An answer that brings changes.
    const more: Edit[] = [...links, { do: "remove", of: "p7" }];
    const isDark = await asks("Make it faster.", [offer("m8", more, {}, 1)]);
    check(`nothing is marked while the answer comes, and its changes are when it is there: ${marks().length} marks`, isDark && marks().length === 3);
    check(`what is left out is told with its reason: "${reads("m8")}"`, reads("m8").startsWith("Claude proposed 5 changes. / Add Hot links") && reads("m8").includes("Link store / 1 change is left out: BOB could not use it. / 1 change is left out: what it names is gone or locked, it is there already, or it does not go with another change. / Explain / Apply"));
    const view = c.host.querySelector<HTMLElement>(".talk")!;
    check(`the end of the card is in view: ${Math.round(view.scrollHeight - view.scrollTop - view.clientHeight)} px are left below`, view.scrollHeight - view.scrollTop - view.clientHeight < 2);

    // The learner goes on drawing while it shows.
    b.bob.goTo("q-body");
    await b.hand.quiet();
    document.querySelector<HTMLElement>(".excalidraw-container")!.focus();
    await b.hand.key("Delete");
    await wait(60);
    check(`a change whose piece is erased is left out: "${reads("m8")}"`, marks().length === 2 && reads("m8").includes("Connect Service to Hot links") && !reads("m8").includes("Link store") && reads("m8").includes("2 changes are left out: what they name is gone"));
    await b.hand.undo();
    await wait(60);
    check(`and fits again after an undo: ${marks().length} marks`, marks().length === 3 && reads("m8").includes("Link store"));

    // The canvas makes way for another one, and the panel is hidden.
    await c.show(chat, { isBusy: true });
    await b.hand.push(buttonOf("m8", "Apply"));
    await c.strike("Enter");
    check(`while the board is left nothing is applied: ${buttonOf("m8", "Apply").getAttribute("aria-disabled")}`, drawing() === was && settles() === 2 && buttonOf("m8", "Apply").getAttribute("aria-disabled") === "true");
    c.box()!.focus();
    check("nor does Cmd+Z in the box change it", (await undo()) && drawing() === was);
    await c.show(chat, { bob: null });
    check(`without a canvas there is nothing to apply it to: ${names("m8")}`, marks().length === 0 && buttonOf("m8", "Apply").getAttribute("aria-disabled") === "true");
    buttonOf("m8", "Apply").click();
    buttonOf("m8", "Explain").click();
    b = await open(b.snapshot().scene);
    await c.show(chat, { bob: b.bob });
    check(`a new canvas has the marks again: ${marks().length}`, marks().length === 3 && buttonOf("m8", "Apply").getAttribute("aria-disabled") !== "true");
    await c.hide();
    check(`with the panel they go: ${marks().length}`, marks().length === 0);
    await c.show(c.chatOf("b2"), { bob: b.bob });
    check(`another board's chat marks nothing: ${marks().length}`, marks().length === 0);
    await c.hide();
    await c.show(c.chatOf("b1"), { bob: b.bob });
    check(`and on coming back they are there again: ${marks().length}`, marks().length === 3);

    // A drawing that BOB cannot put into words costs the list and nothing else.
    const { apply, design } = b.bob;
    b.bob.design = () => {
      throw new Error("The bench cannot read this drawing.");
    };
    await c.hide();
    await c.show(c.chatOf("b1"), { bob: b.bob });
    check(`without words for them the marks and the buttons are still there: "${reads("m8")}"`, marks().length === 3 && reads("m8").startsWith("Claude proposed 5 changes. / 1 change is left out") && buttonOf("m8", "Apply")?.getAttribute("aria-disabled") === "false");
    b.bob.design = design;
    await c.hide();
    await c.show(c.chatOf("b1"), { bob: b.bob });

    // Excalidraw finds no way for an arrow, and the board has said so.
    b.bob.apply = () => false;
    await b.hand.push(buttonOf("m8", "Apply"));
    await wait(60);
    b.bob.apply = apply;
    check(`one that could not be applied stays as it is: ${names("m8")}, ${marks().length} marks, ${focused()}`, names("m8") === "Explain,Apply,Discard" && marks().length === 3 && settles() === 2 && document.activeElement === c.box());

    // Applied, with a text on the board that is not finished yet, by a press that nothing waits for.
    await b.hand.click([200, 420]);
    await b.hand.key("t");
    await b.hand.click([200, 420]);
    await b.hand.type("Half a word");
    const before = live(b).length;
    await b.hand.push(buttonOf("m8", "Apply"));
    await b.hand.quiet();
    const isWritten = () => live(b).some((e) => e.type === "text" && e.text === "Half a word");
    check(`Apply does what is marked: ${live(b).length - before} new elements, "${b.bob.about().join()}"`, live(b).some((e) => e.type === "text" && e.text === "Hot links") && live(b).some((e) => e.text === "Link store") && isWritten() && marks().length === 0 && b.wrong().length === 0);
    check(`the card says what was applied, and can still be explained: "${reads("m8")}"`, reads("m8") === APPLIED && names("m8") === "Explain" && settles() === 3);
    check(`the focus is in the box: ${focused()}`, document.activeElement === c.box());
    // The buttons are gone, and the second press of a double click on one lies on what was behind it.
    const [behind, answer] = [c.host.querySelector<HTMLElement>(".talk")!, c.host.querySelector<HTMLElement>(".answer")!];
    check("the second press of a double click on Apply takes the focus nowhere else", !isPress(behind, 2) && !isPress(answer, 2) && isPress(c.box()!, 2));
    check("one on the words of an answer chooses a word", isPress(answer, 1) && isPress(answer, 2));

    // The box is empty, and undo and redo in it are for the drawing.
    await undo();
    check(`one Cmd+Z takes it back, and not the text before it: ${live(b).length - before} elements more`, !isApplied() && !live(b).some((e) => e.text === "Link store") && isWritten());
    check(`the card stays as it is: "${reads("m8")}"`, reads("m8") === APPLIED);
    await redo();
    check(`Shift+Cmd+Z brings it again, and the focus stays in the box: ${focused()}`, isApplied() && document.activeElement === c.box());
    await undo();
    behind.focus();
    await undo();
    check("from the messages the next one takes the text", !isApplied() && !isWritten());

    // The library cannot be written.
    await asks("Once more.", [offer("m10", links)]);
    c.rust.settle = async () => Promise.reject("The disk is full.");
    buttonOf("m10", "Apply").focus();
    await c.strike("Enter", { repeat: true });
    buttonOf("m10", "Apply").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 2 }));
    await wait(60);
    check("a key that is held applies nothing, nor does the second half of a double click", marks().length === 3 && !isApplied());
    await c.strike("Enter");
    await b.hand.quiet();
    check(`what is applied stays when BOB cannot note it, with the reason: "${c.host.querySelector(".chat-notice")?.textContent}"`, live(b).some((e) => e.text === "Hot links") && reads("m10") === APPLIED.replace("5", "3") && c.host.querySelector(".chat-notice")?.textContent === "BOB could not note that these changes are applied. The disk is full. After a new start BOB offers them again: press Discard then.");

    // Once something is typed in the box, they are for that, also when it is deleted again.
    await c.strike("a");
    const isFree = [await undo()];
    await c.type("");
    isFree.push(await undo(), await redo());
    check(`with a letter typed since, Cmd+Z is for the text: ${isFree.join()}`, isFree.every(Boolean) && isApplied());
    // A box that comes with what was typed before has nothing of it to undo.
    await c.type("Half a question");
    await c.hide();
    await c.show(c.chatOf("b1"), { bob: b.bob, takesFocus: true });
    const isTaken = !(await undo());
    check(`in a box that has just come it is for the drawing: "${c.box()?.value}", ${focused()}`, isTaken && !isApplied() && c.box()?.value === "Half a question" && document.activeElement === c.box());

    // A box that the learner has drawn, and what is written in it.
    document.querySelector<HTMLElement>(".excalidraw-container")!.focus();
    await b.hand.key("r");
    await b.hand.drag([60, 420], [220, 500]);
    const drawn = live(b).at(-1)!.id;
    const writes = async (words: string) => {
      await b.hand.key("Enter");
      await b.hand.type(words);
      await b.hand.key("Escape");
      await b.hand.quiet();
    };
    await writes("API gateway");
    await asks("What about that?", [offer("m11", [{ do: "connect", from: "b1", to: "p2", label: "", later: false }], { parts: { ...PARTS, b1: drawn } })]);
    const first = reads("m11");
    await b.hand.click([140, 430]);
    await writes("Front door");
    check(`the list goes by what is written on the board: "${first}", then "${reads("m11")}"`, first.includes("Connect API gateway to Links /") && reads("m11").includes("Connect Front door to Links /"));
    const { design: words } = b.bob;
    let lists = 0;
    b.bob.design = () => {
      lists += 1;
      return words();
    };
    const { x } = the(b, drawn);
    let during = NaN;
    await b.hand.drag([140, 430], [180, 450], {}, () => void (during = lists));
    b.bob.design = words;
    check(`a drag makes no new list: ${during} while it lasts, by ${Math.round(the(b, drawn).x - x)}`, during === 0 && the(b, drawn).x !== x);

    // Nothing of it fits, and then something does again.
    const whole = names("m11");
    await b.hand.key("Delete");
    await wait(60);
    check(`where nothing fits there is nothing to press: ${whole}, then "${reads("m11")}"`, whole === "Explain,Apply,Discard" && reads("m11") === "Claude proposed 1 change. / It does not fit this board: what it names is gone or locked, it is there already, or it does not go with another change." && buttons("m11").length === 0);
    await b.hand.undo();
    await wait(60);
    check(`and the buttons are back when it does: ${names("m11")}`, names("m11") === whole);
    await c.show(chat, { bob: null });
    check(`without a canvas nobody knows, and they stay: ${names("m11")}`, names("m11") === whole);
    await c.show(chat, { bob: b.bob });

    // Two connections where an arrow says the words of the first already.
    const onArrow = () => live(b).find((e) => e.type === "text" && e.containerId === "a")?.originalText;
    const said = onArrow();
    const connect = (label: string): Edit => ({ do: "connect", from: "p1", to: "p2", label, later: false });
    await asks("What does it write?", [offer("m13", [connect("reads"), connect("writes")])]);
    const lines = reads("m13");
    await b.hand.push(buttonOf("m13", "Apply"));
    await b.hand.quiet();
    check(`words that are there already stay: "${said}", "${lines}", then "${onArrow()}"`, said === "reads" && lines.includes("reads -> reads, writes") && onArrow() === "reads, writes");

    // The next question.
    await asks("And now?", [offer("m12", links)]);
    const isDarkAgain = await asks("Something else.", [message("m14", "claude", "Nothing.")]);
    check(`a new question takes no marks away, and its answer in words neither: ${marks().length} marks, ${names("m12")}`, !isDarkAgain && marks().length === 3 && names("m12") === "Explain,Apply,Discard");
    const shows = marks().map((mark) => mark.className).join();
    await chat.clear();
    await wait(60);
    check(`they go with the chat too: ${shows}, then ${marks().length} "${reads("m12")}"`, shows.split(",").length === 3 && marks().length === 0);
  } finally {
    c.away();
  }
};

/** Excalidraw's own tools beside the chat, where the window has just room for both, and where it has not and the chat lies over the canvas. */
const tools: Scenario = async ({ open, check }) => {
  const body = document.querySelector<HTMLElement>(".body")!;
  try {
    for (const [width, isOver] of [[1070, false], [1069, true]] as const) {
      body.style.maxWidth = `${width}px`;
      const b = await open(board());
      const c = await beside(b);
      try {
        document.querySelector<HTMLElement>(".workspace")!.style.setProperty("--covered", isOver ? "340px" : "0px");
        await c.show(c.chatOf("b1"), { isOver });
        await b.hand.quiet(200);
        const all = [...document.querySelectorAll<HTMLElement>(".App-toolbar label.ToolIcon, .App-toolbar button")];
        const hidden = all.filter((tool) => {
          const { x, y, width: w, height: h } = tool.getBoundingClientRect();
          return !tool.contains(document.elementFromPoint(x + w / 2, y + h / 2));
        });
        const chat = c.host.querySelector(".chat")!.getBoundingClientRect();
        check(`${width} px, the chat ${isOver ? "over" : "beside"} the canvas: ${all.length} tools, not to be pressed: ${hidden.map((tool) => tool.title || tool.getAttribute("aria-label")).join(", ") || "none"}`, chat.width === 340 && Math.round(chat.right) === width && all.length === 13 && hidden.length === 0);
      } finally {
        c.away();
      }
    }
  } finally {
    body.style.maxWidth = "";
  }
};

/** What stands over the box, the warning of an odd answer, and the band of the test copy. */
const oneWay: Scenario = async ({ open, check }) => {
  const b = await open(board());
  const c = await beside(b);
  const shows = (chat: string) => c.host.querySelector(chat)?.textContent ?? "";
  try {
    c.rust.chat = async () => [...SAID, message("m3", "learner", "How long do eggs boil?"), message("m4", "claude", "That is about cooking.", { odd: true })];
    settings.load();
    await claude.refresh();
    const chat = c.chatOf("b1");
    await chat.load();
    await c.show(chat);
    await b.hand.quiet();
    check("there are no buttons for how Claude answers", c.host.querySelector(".modes") === null && c.button("Coach") === undefined);
    check(`over the box stands the subject: "${shows(".asking .subject")}"`, shows(".asking .subject") === "Ticket sales");
    const odd = [...c.host.querySelectorAll<HTMLElement>(".said.odd")];
    check(`an odd answer alone is a warning, with its title in words: ${odd.length}, "${odd[0]?.textContent}"`, odd.length === 1 && odd[0]!.textContent!.includes("This question does not fit here"));
    check(`and an edge of its own: ${odd[0] && getComputedStyle(odd[0]).borderLeftWidth}`, getComputedStyle(odd[0]!).borderLeftWidth === "4px");
    check("it is in the log, which is read out as every answer is", odd[0]!.closest('[role="log"]') !== null);
    check("BOB itself says nothing of a test copy", c.host.querySelector(".recorded") === null);
    c.rust.status = { ...READY, recorded: true };
    await claude.refresh();
    await wait(60);
    check(`BOB Dev says so at the top of the chat: "${shows(".chat > .recorded")}"`, shows(".chat > .recorded") === "Test copy: these are recorded answers. BOB Dev never asks Claude.");
    check("and it cannot be closed", c.host.querySelector(".recorded button") === null);
    const size = (of: string) => getComputedStyle(c.host.querySelector(of)!).fontSize;
    check(`the band and the title of the warning are of 14 px: ${size(".recorded")}, ${size(".odd-title")}`, size(".recorded") === "14px" && size(".odd-title") === "14px");

    // One of 30 is whole at every stage, on two lines at most.
    const thirty = "Ticket sales for large venues!";
    for (let stage = 1; stage <= 9; stage++) {
      await c.hide();
      await c.show(chat, { title: thirty, stage });
      const line = c.host.querySelector<HTMLElement>(".asking .subject")!;
      const name = line.children[0]!;
      check(`stage ${stage}: a name of ${thirty.length} letters is whole, ${name.scrollWidth} in ${name.clientWidth}, in ${line.clientHeight}px`, name.scrollWidth <= name.clientWidth && line.clientHeight <= 40);
    }

    // A name of 200 characters, as long as a board may have.
    const long = "Ticket sales for a very large venue ".repeat(6).slice(0, 200);
    for (const stage of [undefined, 7]) {
      await c.hide();
      await c.show(chat, { title: long, stage });
      const line = c.host.querySelector<HTMLElement>(".asking .subject")!;
      const [name, at] = [...line.children] as HTMLElement[];
      const whole = stage ? `${long}, stage 7: Enhancements` : long;
      check(`the whole subject is in its tooltip${stage ? ", with the stage" : ""}: ${line.title.length}`, line.title === whole && line.textContent === whole);
      const height = name ? name.getBoundingClientRect().height : 0;
      check(`a long name is cut to one line with "...": ${height}px, ${name?.scrollWidth} in ${name?.clientWidth}`, !!name && height < 24 && name.scrollWidth > name.clientWidth && getComputedStyle(name).textOverflow === "ellipsis");
      check(`and the line stays in the chat: ${line.scrollWidth} in ${line.clientWidth}`, line.scrollWidth <= line.clientWidth);
      if (stage) check(`the stage is never cut: "${at?.textContent}", ${at?.scrollWidth} in ${at?.clientWidth}`, !!at && at.textContent!.startsWith(", stage 7: ") && at.scrollWidth <= at.clientWidth && at.getBoundingClientRect().right <= line.getBoundingClientRect().right + 1);
    }
  } finally {
    c.away();
  }
};

/** One after the other: `talk` stands for all that is tried of the panel. */
const all: Scenario = async (more) => {
  await talk(more);
  await typedOn(more);
  await typedOver(more);
  await settled(more);
  await twice(more);
  await goesOn(more);
  await offered(more);
  await tools(more);
  await oneWay(more);
};

/** `card` and `twice` are parts of `talk`, and can be run alone too. `twice` is to be run at 1320x840. */
export const TALK: Readonly<Record<string, Scenario>> = { talk: all, card: offered, twice, oneway: oneWay };
