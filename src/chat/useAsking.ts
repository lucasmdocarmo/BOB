// What goes out to Claude from the board that is open: the one place that knows whether a question can, for the chat's box and what
// it offers, and for the buttons of an attempt. It stands beside the chat's panel, which need not show when one of those is pressed.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { errorText } from "../api/tauri.ts";
import type { Aim, Attempt, Design } from "../api/types.ts";
import { later } from "../board/useBoardSaving.ts";
import type { Bob } from "../canvas/bob.ts";
import { designOf } from "../canvas/designOf.ts";
import { finishTyping } from "../canvas/scene.ts";
import { tooLong, type OpenAttempt } from "../challenge/attempt.ts";
import { isWritten, taughtBy } from "../challenge/stages.ts";
import { isBare, printOf, printOfAll, stateOf } from "../challenge/state.ts";
import { claude, claudeWords } from "../claude/status.ts";
import { settled } from "../saving/settle.ts";
import { settings } from "../settings/store.ts";
import type { Chat } from "./asking.ts";
import { checkedIn, keepCheck, spentIn } from "./checks.ts";
import { judgedIn } from "./talk.ts";
import { EMPTY, EMPTY_WRITTEN, EXPLAIN, STILL_ANSWERING, UNCHANGED } from "./words.ts";

/** An arrow that joins nothing is not told of, nor are the words on it. */
const NOT_SEEN = "Claude cannot see pen lines, pictures, shapes without words, or arrows that join nothing. Name what you drew, or write a few words.";
/** Under the line at the top of the board, which has the reason and "Try again". */
const UNREAD = 'BOB could not read whether this board belongs to a question, so Claude cannot be asked yet. Press "Try again" at the top.';
const NO_BOARD = "The board is not there yet. Ask again in a moment.";
/** BOB looks for Claude when it starts, and again after a failure: whoever presses "Try again" then has not to press twice. */
const foundClaude = () =>
  new Promise<void>((done) => {
    const look = () => {
      if (claude.looking()) return;
      stop();
      done();
    };
    const stop = claude.watch(look);
    look();
  });
const STEPS_STOPPED = "The steps were stopped. Try again.";
const UNNOTED = "Read the note about usage credits in the chat first.";
/** The box says it by itself, and has "Send" off. The buttons of an attempt are on all the same. */
const STILL_LOOKING = "BOB is still looking for Claude. Press again in a moment.";
/** So long the library has for the document, as when a board is left, in ms. */
const PATIENCE = 5000;

/**
 * A question that a button asks. `another` is for a solution that differs from the one there is, `isCheck` for a line to be looked at, or a step,
 * `isJoin` for missing connections, and `explains` names the changes that are to be explained.
 */
export type By = { aim: Aim; another?: boolean; isCheck?: boolean; isJoin?: boolean; explains?: string };
export type Asker = {
  /** Whether a question can go out now, if there is one. */
  canAsk: boolean;
  /** Why nothing can go out until the attempt is read, or "". What else can be in the way the chat knows itself. */
  why: string;
  /** An answer is on its way, and nothing else can be asked. */
  isAnswering: boolean;
  /**
   * On an attempt it is about the stage that is open now, whichever is by the time the answer comes. Without `by` the learner typed it, or
   * took one that the chat offers. An answer that is empty, or that Claude has judged as it stands, never goes out.
   */
  ask: (question: string, by?: By) => void;
  /** Has Claude write the steps that teach a stage. "" once the library has them, or else why it does not. While BOB looks for Claude it waits, as long as they are wanted. */
  teach: (stage: number, isWanted: () => boolean) => Promise<string>;
  /** Claude's answer to a line that it has checked, with the board and all words as they are now, or null. */
  checkedIn: (question: string) => string | null;
  /** The same for what these changes were explained with, by the drawing alone. */
  explainedIn: (explains: string) => string | null;
  /** Claude's answer when it was asked to solve this stage as it is now, or for `another` way, and nothing came of it, or null. */
  spentIn: (stage: number, another: boolean) => string | null;
  /** Why Claude cannot be asked at this moment, or "". */
  whyNot: () => string;
  /** Has the chat say that BOB still looks for Claude, if it does. True then: a press can ask nothing yet. */
  tellIfLooking: () => boolean;
};

const never = () => () => {};
const solvedWith = (another: boolean, print: string): string => `${another} ${print}`;
const explainedWith = (explains: string, design: Design): string => `${explains} ${printOfAll([], design)}`;
/** What the screen of the board does for it. */
type Screen = {
  /** Whether anything at all is on the board, also what Claude cannot be told of. */
  isDrawnOn: () => boolean;
  /** Says under the buttons why nothing goes out. */
  say: (why: string) => void;
  /** Shows the chat, which has the answer, or the reason why there is none. */
  toChat: () => void;
  /** Shows the chat, and in it the message with this id. */
  goTo: (message: string) => void;
};

const ALONE: Screen = { isDrawnOn: () => false, say: () => {}, toChat: () => {}, goTo: () => {} };

/**
 * `attempt` is null, or has no question, for a board of its own. What this listens to stays the same while an answer comes or a word is
 * typed.
 */
export function useAsking(chat: Chat, bob: Bob | null, attempt: OpenAttempt | null, { isDrawnOn, say, toChat, goTo }: Screen = ALONE): Asker {
  const isReady = useSyncExternalStore(claude.watch, () => claudeWords(claude.get()).ready && !claude.looking());
  const isNoted = useSyncExternalStore(settings.watch, () => settings.get()?.credits_noted === true);
  const isAnswering = useSyncExternalStore(chat.watch, () => chat.get().asking !== null);
  const isOpen = useSyncExternalStore(chat.watch, () => chat.get().state === "ready" && !chat.get().isClearing);
  const watchAttempt = attempt?.watch ?? never;
  const isReading = useSyncExternalStore(watchAttempt, () => attempt?.get().state === "reading");
  // Claude would not be told the question, and could give the answer away.
  const isUnread = useSyncExternalStore(watchAttempt, () => attempt?.get().state === "unread");
  const canAsk = isReady && isNoted && isOpen && !isAnswering && bob !== null && !isReading && !isUnread;

  const canvas = useRef(bob);
  useEffect(() => {
    canvas.current = bob;
  }, [bob]);
  const isLeft = useRef(false);
  useEffect(() => {
    isLeft.current = false;
    return () => void (isLeft.current = true);
  }, []);
  /** From a press until its answer is there. The screen shows it only with the question. */
  const isUnderWay = useRef(false);
  const tellIfLooking = () => {
    if (!claude.looking()) return false;
    chat.say(STILL_LOOKING);
    return true;
  };
  useEffect(
    () =>
      claude.watch(() => {
        // When Claude cannot be asked, or not before the note about credits is read, the chat says so by now, and to press again would
        // be no help.
        const isOn = claudeWords(claude.get()).ready && settings.get()?.credits_noted;
        if (chat.get().notice === STILL_LOOKING && !claude.looking() && !isOn) chat.say("");
      }),
    [chat],
  );

  /** Ends what is being typed on the board. */
  const finishBoard = async () => {
    // In the chat and in the document nothing on the board is being typed any more, and the focus stays there.
    if (!document.activeElement?.closest(".chat, .document")) await finishTyping();
    // What ended by itself, when the focus came here, is told of a moment later.
    await new Promise<void>((done) => setTimeout(done));
  };
  /** The board as it is, once the library has every word of the document: Claude is given what stands there. */
  const read = async (): Promise<Design> => {
    const isSaved = attempt?.get().attempt ? settled(attempt.flush, PATIENCE, later) : true;
    await finishBoard();
    if (attempt && !(await isSaved)) {
      const { saving, attempt: at } = attempt.get();
      const long = at?.answers.findIndex(({ text }) => tooLong(text)) ?? -1;
      if (long >= 0) throw `Claude was not asked. The answer to stage ${long + 1} is too long to be saved.`;
      throw `Claude was not asked, because the document could not be saved. ${saving.name === "failed" ? saving.why : "BOB's library does not answer."}`;
    }
    if (!canvas.current) throw NO_BOARD;
    return canvas.current.design();
  };
  /** For what a button asks, nothing is selected: BOB selects too, as after "Put this on my board", and Claude is told that the learner did. */
  const readAll = async (): Promise<Design> => ({ ...(await read()), selected: [] });

  const whyNot = (): string => {
    if (isUnread) return UNREAD;
    if (claude.looking()) return STILL_LOOKING;
    const { ready, title, help } = claudeWords(claude.get());
    if (!ready) return claude.failure() || `${title}. ${help}`;
    if (settings.get()?.credits_noted !== true) return UNNOTED;
    if (chat.get().asking) return STILL_ANSWERING;
    return chat.get().state === "ready" && !chat.get().isClearing && canvas.current && !isReading ? "" : NO_BOARD;
  };

  /** Why this answer, or for a comparison all nine, is not to be judged as it stands. BOB knows that by itself, and it costs no request. */
  const whyNotJudged = ({ stage, answers, compared }: Attempt, aim: Aim, design: Design): string => {
    const nothing = () => (isDrawnOn() ? NOT_SEEN : EMPTY);
    if (aim === "compare") {
      const texts = answers.map(({ text }) => text);
      if (compared === printOfAll(texts, design)) return UNCHANGED;
      return isBare(design) && texts.every((text) => !text.trim()) ? nothing() : "";
    }
    const answer = answers[stage - 1]!;
    const { name } = stateOf(answer, isBare(design), printOf(stage, answer.text, design), stage);
    if (name === "submitted") return UNCHANGED;
    return name !== "empty" ? "" : isWritten(stage) ? EMPTY_WRITTEN : nothing();
  };

  const wordsNow = () => attempt?.get().attempt?.answers.map(({ text }) => text) ?? [];

  /** Sends what a button asks, or says why not. */
  const press = async (question: string, { aim, another = false, isCheck = false, isJoin = false, explains }: By) => {
    const stage = attempt?.get().attempt?.stage ?? 0;
    const isJudging = aim === "review" || aim === "compare";
    const isSolving = aim === "solve" && !isJoin;
    if (isJudging) {
      if (aim === "compare" || !isWritten(stage)) await finishBoard();
      // Nothing goes out from a board that is no longer there.
      if (isLeft.current) return;
      const at = attempt?.get().attempt;
      const why = at && canvas.current ? whyNotJudged(at, aim, canvas.current.design()) : "";
      const there = why === UNCHANGED ? judgedIn(chat.get().messages, stage, aim) : null;
      if (there) goTo(there);
      if (why) return say(why);
    }
    if (chat.get().asking) return say(STILL_ANSWERING);
    toChat();
    // The chat has the reason, and what to do about it.
    if (tellIfLooking()) return;
    const not = whyNot();
    // But not this one, which is over in a moment.
    if (not === NO_BOARD) say(NO_BOARD);
    if (not) return;
    /** Of the words and the drawing that go out: the learner can go on with both while Claude judges them. */
    let print: string | null = null;
    const printed = (design: Design) => {
      const texts = wordsNow();
      return (print = aim === "compare" ? printOfAll(texts, design) : printOf(stage, texts[stage - 1] ?? "", design));
    };
    /** The same for what is not to be asked twice. */
    let askedWith = "";
    const readFor = async () => {
      const design = await readAll();
      const all = printOfAll(isJoin ? [] : wordsNow(), design);
      askedWith = explains ? explainedWith(explains, design) : isSolving ? solvedWith(another, all) : all;
      return design;
    };
    const about = stage ? { stage, aim, another, print: null } : null;
    const kept = await chat.ask(question, readFor, about, { isPressed: true, print: isJudging ? printed : undefined, explains: explains !== undefined });
    // As the library has kept it with the answer.
    for (const { id, role, stage: of, ready, ended, proposal } of kept) {
      if (role !== "claude") continue;
      if ((isCheck || isJoin || isSolving || explains) && ended === "whole") keepCheck(id, askedWith);
      // A board of the learner's own has nothing more to keep.
      if (of === null) continue;
      if (ready !== null || (aim === "review" && ended === "whole")) attempt?.judged(of, ready, print);
      if (aim === "compare" && ended === "whole") attempt?.compared(print);
      if (aim === "solve" && ended === "whole" && !proposal) attempt?.solved(of);
    }
  };
  const type = async (question: string) => {
    const stage = attempt?.get().attempt?.stage;
    await chat.ask(question, read, stage === undefined ? null : { stage, aim: "ask", another: false, print: null });
  };

  const teach = async (stage: number, isWanted: () => boolean): Promise<string> => {
    if (isUnderWay.current) return STILL_ANSWERING;
    await foundClaude();
    if (!isWanted() || isLeft.current) return STEPS_STOPPED;
    const not = whyNot();
    if (not) {
      // The chat has what to do about it. The other two are over in a moment.
      if (not !== STILL_ANSWERING && not !== NO_BOARD) toChat();
      return not;
    }
    isUnderWay.current = true;
    try {
      let isTaught = false;
      const print = (design: Design) => printOf(stage, wordsNow()[stage - 1] ?? "", design);
      await chat.ask(taughtBy(stage), readAll, { stage, aim: "teach", another: false, print: null }, { isPressed: true, print, onTaught: () => (isTaught = true) });
      return isTaught ? "" : chat.get().notice || STEPS_STOPPED;
    } finally {
      isUnderWay.current = false;
    }
  };

  return {
    canAsk,
    teach,
    why: isUnread ? UNREAD : "",
    isAnswering,
    ask: (question, by) => {
      if (isUnderWay.current) return void (by && chat.get().asking && say(STILL_ANSWERING));
      if (!question.trim() || (!by && !canAsk)) return;
      isUnderWay.current = true;
      void (by ? press(question, by) : type(question))
        .catch((e: unknown) => chat.say(errorText(e)))
        .finally(() => (isUnderWay.current = false));
    },
    checkedIn: (question) => {
      // When there are no words for the drawing the question goes on, and the chat says why it cannot go out.
      const design = canvas.current && designOf(canvas.current);
      return design && checkedIn(chat.get().messages, question, printOfAll(wordsNow(), design));
    },
    explainedIn: (explains) => {
      const design = canvas.current && designOf(canvas.current);
      return design && checkedIn(chat.get().messages, EXPLAIN, explainedWith(explains, design));
    },
    spentIn: (stage, another) => {
      const design = canvas.current && designOf(canvas.current);
      return design && spentIn(chat.get().messages, stage, solvedWith(another, printOfAll(wordsNow(), design)));
    },
    whyNot,
    tellIfLooking,
  };
}
