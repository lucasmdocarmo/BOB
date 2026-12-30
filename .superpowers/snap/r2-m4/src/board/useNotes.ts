// Puts the results of the written stages on the canvas as notes: the verdicts, and the lines of a solution that were applied. A note
// waits while the learner is in the middle of something on the board, and a verdict also until the board is opened again.
import { useCallback, useEffect, useRef } from "react";
import type { Bob } from "../canvas/bob.ts";
import type { OpenAttempt } from "../challenge/attempt.ts";
import { lastNoted, newest, noteText, unnoted } from "../challenge/notes.ts";
import { noting } from "../challenge/noting.ts";
import { STAGES, isWritten } from "../challenge/stages.ts";
import type { Chat } from "../chat/asking.ts";

/** So long until a note is tried again that found the learner drawing, in ms. */
export const AGAIN = 300;
/** So often a note is tried while nobody draws. One that cannot be made then never can, on this canvas. */
export const TRIES = 5;

export type Notes = {
  /** Lines of a solution are in the document of this stage. */
  applied: (stage: number) => void;
  /** Puts what waits on the board, before that is left. True when anything new is there. */
  flush: () => boolean;
  /** Another drawing is about to take the place of this one. Its notes can be older than the document: they are made to fit it. */
  another: () => void;
};

/** `bob` is null while no canvas takes a note. `canPut` is false while the board is being left: what comes onto it then would be lost. */
export function useNotes(board: string, bob: Bob | null, chat: Chat, attempt: OpenAttempt, canPut: boolean): Notes {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Whether anyone is left to stop the timer. Without that it would write on a canvas that is gone. */
  const isTried = useRef(false);
  const tries = useRef(0);
  /** The stages whose notes the drawing had that gave way, and the canvas it was on. */
  const before = useRef<{ bob: Bob | null; stages: Set<number> } | null>(null);
  const flush = useCallback((): boolean => {
    clearTimeout(timer.current);
    const answers = attempt.get().attempt?.answers;
    if (!bob || !answers) return false;
    let isNew = false;
    const later = () => {
      if (!bob.isInUse()) tries.current += 1;
      if (isTried.current && tries.current < TRIES) timer.current = setTimeout(flush, AGAIN);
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
    if (before.current && before.current.bob !== bob) {
      const had = before.current.stages;
      for (const stage of STAGES.map((_, n) => n + 1)) {
        if (!had.has(stage) && !bob.hasNote(stage)) continue;
        if (isWritten(stage) && !put(stage)) return later();
        had.delete(stage);
      }
      before.current = null;
    }
    const results = chat.get().state === "ready" ? unnoted(chat.get().messages, noting.last(board)) : [];
    for (const { id, stage } of results) {
      if (!put(stage)) return later();
      noting.madeResult(board, id);
    }
    for (const stage of noting.waiting(board)) {
      if (!put(stage)) return later();
      noting.madeStage(board, stage);
    }
    tries.current = 0;
    return isNew;
  }, [board, bob, chat, attempt]);

  useEffect(() => {
    tries.current = 0;
    noting.anew(board);
  }, [board, bob]);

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
      tries.current = 0;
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
        noting.apply(board, stage);
        tries.current = 0;
        flush();
      },
      [board, flush],
    ),
    flush,
    another: useCallback(() => {
      const had = STAGES.map((_, n) => n + 1).filter((stage) => bob?.hasNote(stage));
      // Those of a drawing that gives way before its own notes were made to fit are wanted too.
      before.current = { bob, stages: new Set([...had, ...(before.current?.stages ?? [])]) };
    }, [bob]),
  };
}
