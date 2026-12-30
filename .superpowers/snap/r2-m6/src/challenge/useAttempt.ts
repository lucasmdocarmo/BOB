// The attempt of the board that is open.
import { useEffect } from "react";
import { call } from "../api/tauri.ts";
import { atLastMoments, later } from "../board/useBoardSaving.ts";
import { createAttempt, type OpenAttempt } from "./attempt.ts";

// Each lives for as long as BOB runs, as a chat does. Words that could not be saved before their board was left are still there
// when it is opened again.
const attempts = new Map<string, OpenAttempt>();
const savedAt = new WeakMap<OpenAttempt, number>();

function attemptOf(board_id: string): OpenAttempt {
  const known = attempts.get(board_id);
  if (known) return known;
  const made = createAttempt({
    load: () => call("attempt", { board_id }),
    save: (stage, text, base_version) => call("save_answer", { board_id, stage, text, base_version }),
    open: (stage) => call("open_stage", { board_id, stage }),
    now: Date.now,
    later,
  });
  made.watch(() => {
    if (made.get().saving.name === "saved") savedAt.set(made, Date.now());
  });
  attempts.set(board_id, made);
  return made;
}

/** When the library last had every word of it, in milliseconds. */
export const wordsSavedAt = (attempt: OpenAttempt): number => savedAt.get(attempt) ?? Date.now();

/** The attempt of a board while its screen is there. Whoever leaves the board has it saved first (`flush`): the end of this stops its timers. */
export function useAttempt(boardId: string): OpenAttempt {
  const attempt = attemptOf(boardId);
  useEffect(() => {
    void attempt.load();
    const stop = atLastMoments(() => void attempt.flush());
    return () => {
      stop();
      attempt.stop();
    };
  }, [attempt]);
  return attempt;
}
