// Puts the results of the written stages on the canvas as notes: the verdicts, and the lines of a solution that were applied. A note
// waits while the learner is in the middle of something on the board, and a verdict also until the board is opened again.
import { useCallback, useEffect, useRef } from "react";
import type { Bob } from "../canvas/bob.ts";
import type { OpenAttempt } from "../challenge/attempt.ts";
import { lastNoted, newest, noteText, unnoted } from "../challenge/notes.ts";
import { isWritten } from "../challenge/stages.ts";
import type { Chat } from "../chat/asking.ts";

/** So long until a note is tried again that found the learner drawing, in ms. */
export const AGAIN = 300;
/** The stages whose applied lines have no note yet, by board, until BOB quits: the board can be left before there was a moment for it. */
const applied = new Map<string, Set<number>>();

export type Notes = {
  /** Lines of a solution are in the document of this stage. */
  applied: (stage: number) => void;
  /** Puts what waits on the board, before that is left. True when anything new is there. */
  flush: () => boolean;
};

/** `bob` is null while no canvas takes a note. `canPut` is false while the board is being left: what comes onto it then would be lost. */
export function useNotes(board: string, bob: Bob | null, chat: Chat, attempt: OpenAttempt, canPut: boolean): Notes {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Whether anyone is left to stop the timer. Without that it would write on a canvas that is gone, and count the note as made. */
  const isTried = useRef(false);
  const flush = useCallback((): boolean => {
    clearTimeout(timer.current);
    const answers = attempt.get().attempt?.answers;
    if (!bob || !answers) return false;
    let isNew = false;
    const later = () => {
      if (isTried.current) timer.current = setTimeout(flush, AGAIN);
      return isNew;
    };
    /** True when nothing is left to do for it. What stands in the document now counts, also when it was written after the question. */
    const put = (stage: number): boolean => {
      const text = noteText(stage, answers[stage - 1]?.text ?? "");
      if (!text) return true;
      const isPut = bob.note(stage, text);
      isNew ||= isPut;
      return isPut;
    };
    const results = chat.get().state === "ready" ? unnoted(chat.get().messages, lastNoted.get(board)) : [];
    for (const { id, stage } of results) {
      if (!put(stage)) return later();
      lastNoted.set(board, id);
    }
    const waiting = applied.get(board);
    for (const stage of waiting ?? []) {
      if (!put(stage)) return later();
      waiting!.delete(stage);
    }
    return isNew;
  }, [board, bob, chat, attempt]);

  // Also before there is a canvas: a question can go out by then, and its result is to have a note.
  useEffect(() => {
    const begin = () => {
      const { state, messages } = chat.get();
      if (state === "ready" && attempt.get().attempt && lastNoted.get(board) === null) lastNoted.set(board, newest(messages));
    };
    begin();
    const stops = [chat.watch(begin), attempt.watch(begin)];
    return () => {
      for (const stop of stops) stop();
    };
  }, [board, chat, attempt]);

  useEffect(() => {
    if (!canPut || !bob) return;
    isTried.current = true;
    // The chat tells of every word that comes, and the document of every letter. Only another list of messages has another verdict.
    let seen: unknown = null;
    const look = () => {
      const { state, messages } = chat.get();
      if (state !== "ready" || attempt.get().state !== "ready" || messages === seen) return;
      seen = messages;
      // Not in the middle of what has just changed: the canvas hears of it after that.
      clearTimeout(timer.current);
      timer.current = setTimeout(flush);
    };
    look();
    const stops = [chat.watch(look), attempt.watch(look)];
    return () => {
      isTried.current = false;
      for (const stop of stops) stop();
      clearTimeout(timer.current);
    };
  }, [canPut, bob, chat, attempt, flush]);

  return {
    applied: useCallback(
      (stage) => {
        if (!isWritten(stage)) return;
        applied.set(board, (applied.get(board) ?? new Set()).add(stage));
        flush();
      },
      [board, flush],
    ),
    flush,
  };
}
