// What goes out to Claude from the board that is open: the one place that knows whether a question can, for the chat's box and what
// it offers, and for the buttons of an attempt. It stands beside the chat's panel, which need not show when one of those is pressed.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { errorText } from "../api/tauri.ts";
import type { Aim, Design } from "../api/types.ts";
import { later } from "../board/useBoardSaving.ts";
import type { Bob } from "../canvas/bob.ts";
import { finishTyping } from "../canvas/scene.ts";
import { tooLong, type OpenAttempt } from "../challenge/attempt.ts";
import { isWritten } from "../challenge/stages.ts";
import { claude, claudeWords } from "../claude/status.ts";
import { settled } from "../saving/settle.ts";
import { settings } from "../settings/store.ts";
import type { Chat } from "./asking.ts";

const NOTHING_YET = "Write or draw something first, or ask for a hint.";
const NOTHING_WRITTEN = "Write something first, or ask for a hint.";
/** An arrow that joins nothing is not told of, nor are the words on it. */
const NOT_SEEN = "Claude cannot see pen lines, pictures, shapes without words, or arrows that join nothing. Name what you drew, or write a few words.";
/** Under the line at the top of the board, which has the reason and "Try again". */
const UNREAD = 'BOB could not read whether this board belongs to a question, so Claude cannot be asked yet. Press "Try again" at the top.';
/** The box says it by itself, and has "Send" off. The buttons of an attempt are on all the same. */
const STILL_LOOKING = "BOB is still looking for Claude. Press again in a moment.";
/** So long the library has for the document, as when a board is left, in ms. */
const PATIENCE = 5000;

export type Asker = {
  /** Whether a question can go out now, if there is one. */
  canAsk: boolean;
  /** Why nothing can go out until the attempt is read, or "". What else can be in the way the chat knows itself. */
  why: string;
  /** An answer is on its way, and nothing else can be asked. */
  isAnswering: boolean;
  /** On an attempt it is about the stage that is open now, whichever is by the time the answer comes. Without an aim it is a question like any other. `another` is for a solution that differs from the one there is. */
  ask: (question: string, aim?: Aim, another?: boolean) => void;
  /** Has the chat say that BOB still looks for Claude, if it does. True then: a press can ask nothing yet. */
  tellIfLooking: () => boolean;
};

const never = () => () => {};
const isBare = ({ pieces, groups, drawn, links }: Design) => [pieces, groups, drawn, links].every((things) => things.length === 0);

/**
 * `attempt` is null, or has no question, for a board of its own. `isDrawnOn` says whether anything at all is on the board. What this
 * listens to stays the same while an answer comes or a word is typed.
 */
export function useAsking(chat: Chat, bob: Bob | null, attempt: OpenAttempt | null, isDrawnOn: () => boolean = () => false): Asker {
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
    if (!canvas.current) throw "The board is not there yet. Ask again in a moment.";
    return canvas.current.design();
  };
  /** For what a button asks, nothing is selected: BOB selects too, as after "Put this on my board", and Claude is told that the learner did. */
  const readAll = async (): Promise<Design> => ({ ...(await read()), selected: [] });

  const send = async (question: string, aim: Aim, another: boolean) => {
    const at = attempt?.get().attempt;
    const stage = at?.stage ?? 0;
    // What is judged: the words of this stage, or for a comparison those of all nine, and the drawing where that counts.
    const words = aim === "review" ? at?.answers.slice(stage - 1, stage) : aim === "compare" ? at?.answers : null;
    if (words?.every(({ text }) => !text.trim())) {
      const isDrawingToo = aim === "compare" || !isWritten(stage);
      if (isDrawingToo) await finishBoard();
      // Nothing goes out from a board that is no longer there.
      if (isLeft.current) return;
      // A drawing is no answer to a stage that is written.
      if (!isDrawingToo) return chat.say(NOTHING_WRITTEN);
      if (canvas.current && isBare(canvas.current.design())) return chat.say(isDrawnOn() ? NOT_SEEN : NOTHING_YET);
    }
    const kept = await chat.ask(question, aim === "ask" ? read : readAll, at ? { stage, aim, another, print: null } : null);
    for (const { stage: of, ready } of kept) if (of !== null && ready !== null) attempt?.judged(of, ready);
  };

  return {
    canAsk,
    why: isUnread ? UNREAD : "",
    isAnswering,
    ask: (question, aim = "ask", another = false) => {
      if (isUnderWay.current || (aim !== "ask" && tellIfLooking())) return;
      if (!canAsk || !question.trim()) return;
      isUnderWay.current = true;
      void send(question, aim, another)
        .catch((e: unknown) => chat.say(errorText(e)))
        .finally(() => (isUnderWay.current = false));
    },
    tellIfLooking,
  };
}
