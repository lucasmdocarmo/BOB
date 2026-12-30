// The questions that BOB asks before something is lost, and the keys while one stands: none answers it by itself, and none goes on
// to the drawing. And the buttons in Settings that ask Claude, with a key that is held and with a double click.
import { Fragment, createElement } from "react";
import { createRoot } from "react-dom/client";
import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import type { Tested } from "../api/types.ts";
import { Unsaved } from "../board/Unsaved.tsx";
import { claude } from "../claude/status.ts";
import { Settings } from "../settings/Settings.tsx";
import { openSettings, settingsWindow } from "../settings/store.ts";
import { wait } from "./hand.ts";
import { hasFocus, picture, services, stored, type Bench, type Scenario } from "./scenarios.ts";
import { CHOSEN, READY } from "./talk.ts";

type Check = Parameters<Scenario>[0]["check"];

const question = () => document.querySelector<HTMLElement>('[role="alertdialog"]');
const focused = () => {
  const at = document.activeElement;
  return at instanceof HTMLButtonElement ? `"${at.textContent}"` : at === question() ? "the question" : (at?.tagName.toLowerCase() ?? "nothing");
};
/** The line around what has the focus. */
const ring = () => getComputedStyle(document.activeElement!).outlineStyle;
const buttonIn = (where: string, words: string): HTMLElement => {
  const found = [...document.querySelectorAll<HTMLElement>(`${where} button`)].find((each) => each.textContent === words);
  if (!found) throw new Error(`There is no "${words}".`);
  return found;
};

/** A key as a browser acts on it, which it does not for one that a page makes up: Enter and Space press a button. */
async function strike(b: Bench, name: string, held: { shiftKey?: boolean; repeat?: boolean } = {}): Promise<void> {
  const on = document.activeElement;
  if ((await b.hand.key(name, held)) && on instanceof HTMLButtonElement && (name === "Enter" || name === " ")) on.click();
  await wait(20);
}

/** The question has just come. It has the focus and no button of it has, the keys do nothing, and Tab goes round its buttons. */
async function isSafe(b: Bench, check: Check, what: string, buttons: readonly string[], isUntouched: () => boolean): Promise<void> {
  const [box, before] = [question(), picture(b)];
  check(`${what}: the focus is on ${focused()}`, box !== null && document.activeElement === box);
  check(`${what}: no ring around all of it: ${ring()}`, ring() === "none");
  for (const key of [" ", "Enter", "Delete", "r", "ArrowDown"]) {
    await strike(b, key);
    const { type } = b.editor.getAppState().activeTool;
    check(`${what}: "${key}" answers nothing, and the drawing hears nothing of it`, question() === box && isUntouched() && picture(b) === before && type === "selection");
  }
  const chosen = () => Object.keys(b.editor.getAppState().selectedElementIds).sort().join();
  const was = chosen();
  for (const key of ["d", "a", "g", "Backspace"]) {
    await b.hand.key(key, { metaKey: true });
    check(`${what}: nor does it hear of Cmd+${key}, with ${was.split(",").length} selected`, was !== "" && question() === box && isUntouched() && picture(b) === before && chosen() === was);
  }
  // What the page leaves is for the Mac: a key of its menu, or its warning sound.
  const isTaken = async (key: string, held: { shiftKey?: boolean; ctrlKey?: boolean } = {}) => !(await b.hand.key(key, { metaKey: true, ...held }));
  const taken = [await isTaken("d"), await isTaken("g"), await isTaken("G", { shiftKey: true }), await isTaken("Backspace"), await isTaken("Delete"), await isTaken("Enter")];
  const left = [await isTaken("a"), await isTaken("h"), await isTaken("w"), await isTaken("j"), await isTaken("f", { ctrlKey: true })];
  check(`${what}: Cmd with D, G, Shift+G, Backspace, Delete and Enter is taken, ${taken.join()}, and no key of the menu, ${left.join()}`, taken.every(Boolean) && !left.some(Boolean) && question() === box && picture(b) === before);
  await strike(b, "Tab", { shiftKey: true });
  check(`${what}: Shift+Tab leads to the last button: ${focused()}, with a ring: ${ring()}`, focused() === `"${buttons.at(-1)}"` && ring() === "solid");
  box?.focus();
  const been: string[] = [];
  for (const _ of [...buttons, "and the first again"]) {
    await strike(b, "Tab");
    been.push(focused());
  }
  check(`${what}: Tab leads to ${been.join(", ")}`, been.join() === [...buttons, buttons[0]].map((each) => `"${each}"`).join());
}

/** The question before a group is erased with what it holds. */
const asks: Scenario = async ({ open, check }) => {
  const b = await open(stored(services()));
  const before = picture(b);
  const erase = async () => {
    await b.hand.click([240, 235]);
    await b.hand.key("Delete");
  };
  await erase();
  const title = document.getElementById(question()?.getAttribute("aria-labelledby") ?? "")?.textContent;
  check(`a screen reader says "${title}"`, title === "Delete Services and the 3 things in it?");
  await isSafe(b, check, "a group", ["Delete everything", "Only the group", "Cancel"], () => picture(b) === before);
  await b.hand.key("Escape");
  check("Escape cancels, and the canvas has the focus", !question() && picture(b) === before && hasFocus());
  await erase();
  await strike(b, "Tab");
  await strike(b, "Enter");
  check(`Tab and Enter erase the group and all in it: ${b.editor.getSceneElements().length} left`, !question() && b.editor.getSceneElements().length === 1);
};

/** The question when a board is left and is not saved. What had the focus before the press on "Boards" gets it back. */
const stays: Scenario = async ({ open, check }) => {
  const b = await open(stored(services()));
  const [host, chat, other] = [document.createElement("div"), document.createElement("textarea"), document.createElement("textarea")];
  document.querySelector(".body")!.append(host, chat, other);
  const root = createRoot(host);
  mockIPC((name) => (name === "settings" ? CHOSEN : READY));
  const answers: string[] = [];
  /** With Settings in the same tree, as in the app. */
  const show = async (isAsking: boolean) => {
    const answer = (words: string) => () => void answers.push(words);
    const unsaved = isAsking && createElement(Unsaved, { since: 0, why: "The disk is full.", onTryAgain: answer("again"), onStay: answer("stay"), onLeave: answer("leave") });
    root.render(createElement(Fragment, null, unsaved, createElement(Settings)));
    await wait(60);
  };
  const inSettings = async (isOpen: boolean) => {
    if (isOpen) openSettings();
    else settingsWindow.close();
    await wait(60);
    return document.activeElement?.closest(".settings") !== null;
  };
  /** The focus is there, a press on "Boards" takes it away, and the question comes. */
  const ask = async (on: HTMLElement) => {
    on.focus();
    on.blur();
    await show(true);
  };
  try {
    // A copy of the group, which is selected then: a step to undo.
    const first = picture(b);
    await b.hand.click([240, 235]);
    await b.hand.key("d", { metaKey: true });
    const copied = picture(b);
    await ask(chat);
    await b.hand.undo();
    const undone = picture(b);
    await b.hand.redo();
    check("undo and redo go on from the question to the drawing", copied !== first && undone === first && picture(b) === copied && document.activeElement === question());

    // A press on a button beside it, as a second one on "Boards", gives the focus to the page.
    for (const at of ["the question", "the chat"]) {
      (at === "the chat" ? chat : question()!).focus();
      (document.activeElement as HTMLElement).blur();
      await wait(20);
      check(`the page gets the focus from ${at}, and the question takes it: ${focused()}`, document.activeElement === question());
    }
    const said =[...(question()?.getAttribute("aria-describedby") ?? "").split(" ")].map((id) => document.getElementById(id)?.textContent).join(" ");
    check(`a screen reader says "${said}"`, /^What you drew since \d\d:\d\d is not saved yet\. The disk is full\.$/.test(said));
    await isSafe(b, check, "a board that is not saved", ["Try again", "Stay here", "Leave without it"], () => answers.length === 0);
    await strike(b, "Tab");
    for (const on of [document.activeElement as HTMLElement, question()!]) {
      on.focus();
      const at = focused();
      const isFree = await b.hand.key("Escape");
      check(`Escape on ${at} is taken, or macOS leaves full screen, and answers nothing`, !isFree && answers.length === 0 && focused() === at);
    }
    await strike(b, "Tab");
    await strike(b, "Tab");
    await strike(b, "Enter");
    await show(false);
    check(`"Stay here" is pressed with ${answers.join()}, and the box of the chat has the focus again`, answers.join() === "stay" && document.activeElement === chat);

    await ask(chat);
    await show(false);
    check("and so it has when the question goes by itself", document.activeElement === chat);

    await ask(chat);
    other.focus();
    await show(false);
    check("what has taken the focus meanwhile keeps it", document.activeElement === other);

    // A press on a button of the question takes the focus to the question.
    await ask(chat);
    other.focus();
    question()?.focus();
    await show(false);
    check("or gets it back, when the learner then answers", document.activeElement === other);

    // Settings over the question.
    await ask(chat);
    const isOver = await inSettings(true);
    const isStill = await inSettings(false);
    check(`Settings give the focus back to the question: ${focused()}`, isOver && !isStill && document.activeElement === question());
    await show(false);
    check(`and what had it before gets it when that goes: ${focused()}`, document.activeElement === chat);
    await ask(chat);
    await inSettings(true);
    await show(false);
    check("a question that goes under Settings leaves the focus to them", document.activeElement?.closest(".settings") !== null);
    await inSettings(false);
    check(`and what had it before gets it when they close: ${focused()}`, document.activeElement === chat);
    // The window is to be closed while Settings are open. They close for the question.
    document.querySelector<HTMLElement>(".excalidraw-container")!.focus();
    await inSettings(true);
    await show(true);
    await inSettings(false);
    check(`a question that comes under Settings has the focus when they close: ${focused()}`, document.activeElement === question());
    await show(false);
    check("and the canvas has it then", hasFocus());

    await ask(chat);
    chat.remove();
    await show(false);
    check("when what had it is gone, the canvas has it", hasFocus());

    await ask(document.querySelector<HTMLElement>(".excalidraw-container")!);
    await show(false);
    check("and when the canvas had it", hasFocus());
  } finally {
    settingsWindow.close();
    root.unmount();
    for (const each of [host, chat, other]) each.remove();
    clearMocks();
  }
};

/** Each test counts toward the plan. */
const testing: Scenario = async ({ open, check }) => {
  const b = await open(stored(services()));
  let [tests, retries] = [0, 0];
  let status = READY;
  const tested: Tested = { text: "Ready.", model: null, checked_ms: 400, answered_ms: 4000, plan_confirmed: true };
  mockIPC((name) => {
    if (name === "test_claude") tests += 1;
    if (name === "retry_claude") retries += 1;
    return name === "test_claude" ? wait(30).then(() => tested) : name === "settings" ? CHOSEN : status;
  });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    root.render(createElement(Settings));
    openSettings("claude");
    await claude.refresh();
    await wait(60);
    for (const key of ["Enter", " "]) {
      tests = 0;
      buttonIn(".settings", "Test the connection").focus();
      // A browser presses with Space only when it is let go, so one that is held counts here as if each repeat were a press.
      await strike(b, key);
      for (let n = 0; n < 5; n++) {
        await strike(b, key, { repeat: true });
        await wait(60);
      }
      check(`"${key}" held on "Test the connection" sends ${tests}`, tests === 1);
      await strike(b, key);
      await wait(100);
      check(`and pressed again, one more: ${tests}`, tests === 2);
    }

    // "Try again" takes back the mark that the plan may not have paid. Here the mark stays, so that the button does too.
    status = { ...status, credits: true };
    await claude.refresh();
    await wait(60);
    const click = async (detail: number) => {
      buttonIn(".settings", "Try again").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail }));
      await wait(60);
    };
    await click(2);
    check(`the second half of a double click on "Try again" does nothing: ${retries}`, retries === 0);
    await click(1);
    check(`a click takes the mark back: ${retries}`, retries === 1);
    buttonIn(".settings", "Try again").focus();
    await strike(b, "Enter");
    await wait(60);
    for (let n = 0; n < 3; n++) {
      await strike(b, "Enter", { repeat: true });
      await wait(60);
    }
    check(`and so does Enter, once however long it is held: ${retries}`, retries === 2);
  } finally {
    settingsWindow.close();
    root.unmount();
    host.remove();
    clearMocks();
  }
};

export const ASKED: Readonly<Record<string, Scenario>> = { asks, stays, testing };
