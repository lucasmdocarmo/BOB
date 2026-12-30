// The steps for the board that is open: from the question's lesson, from the library, or from Claude.
import { useEffect, useMemo, useRef, useState } from "react";
import { call } from "../api/tauri.ts";
import type { Bob } from "../canvas/bob.ts";
import { designOf } from "../canvas/designOf.ts";
import type { OpenAttempt } from "../challenge/attempt.ts";
import { printOf } from "../challenge/state.ts";
import type { Chat } from "../chat/asking.ts";
import type { Asker } from "../chat/useAsking.ts";
import { LESSONS, hasLesson } from "../lesson/going.ts";
import { stepsOfLesson } from "./steps.ts";
import { createTeaching, type Teacher } from "./teaching.ts";

export function useTeaching(board: string, attempt: OpenAttempt, chat: Pick<Chat, "stop">, asker: Pick<Asker, "teach">): Teacher {
  const asks = useRef(asker);
  asks.current = asker;
  return useMemo(
    () =>
      createTeaching({
        async lessonOf(stage) {
          const question = attempt.get().attempt?.question;
          return question !== undefined && hasLesson(question) ? stepsOfLesson(await LESSONS[question]!(), stage) : null;
        },
        kept: (stage) => call("teaching", { board_id: board, stage }),
        ask: (stage, isWanted) => asks.current.teach(stage, isWanted),
        stop: () => chat.stop(),
      }),
    [board, attempt, chat],
  );
}

/** The drawing is worked out at most so often, in ms. */
const EVERY = 300;
/** Whether the work on the board is another one than the one with this print. Nobody knows that for null. */
export function useChanged(bob: Bob | null, attempt: OpenAttempt, stage: number, print: string | null): boolean {
  const [isChanged, setIsChanged] = useState(false);
  useEffect(() => {
    setIsChanged(false);
    if (!bob || print === null) return;
    const text = () => attempt.get().attempt?.answers[stage - 1]?.text ?? "";
    let seen = "";
    let timer: ReturnType<typeof setTimeout> | null = null;
    const now = () => `${bob.version()} ${text()}`;
    const look = () => {
      timer = null;
      if (now() === seen) return;
      seen = now();
      const design = designOf(bob);
      if (design) setIsChanged(printOf(stage, text(), design) !== print);
    };
    look();
    const hear = () => {
      if (now() !== seen) timer ??= setTimeout(look, EVERY);
    };
    const stops = [bob.watchDrawing(hear), attempt.watch(hear)];
    return () => {
      for (const stop of stops) stop();
      if (timer) clearTimeout(timer);
    };
  }, [bob, attempt, stage, print]);
  return isChanged;
}
