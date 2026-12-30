import { useCallback, useEffect, useRef, useState } from "react";
import type { Bob } from "../canvas/bob.ts";
import type { Chat } from "../chat/asking.ts";
import type { OpenAttempt } from "./attempt.ts";

/**
 * What stands under the buttons of a stage: why the last press did nothing, or "". It goes with the next change of the answer, the drawing,
 * the stage or what is said in the chat, for then it may not be true any more.
 */
export function useWhy(attempt: OpenAttempt, bob: Bob | null, chat: Chat): [why: string, say: (why: string) => void] {
  const [why, setWhy] = useState("");
  const now = useCallback((): readonly unknown[] => {
    const at = attempt.get().attempt;
    const { messages, asking } = chat.get();
    return [bob?.version(), messages, asking?.id, at?.stage, ...(at?.answers.map(({ text }) => text) ?? [])];
  }, [attempt, bob, chat]);
  /** How all of that stood when it was said. */
  const said = useRef<readonly unknown[]>([]);
  const say = useCallback(
    (words: string) => {
      said.current = now();
      setWhy(words);
    },
    [now],
  );
  useEffect(() => {
    if (!why) return;
    const look = () => now().some((each, n) => each !== said.current[n]) && setWhy("");
    look();
    const stops = [attempt.watch(look), chat.watch(look), bob?.watchDrawing(look)];
    return () => {
      for (const stop of stops) stop?.();
    };
  }, [why, now, attempt, bob, chat]);
  return [why, say];
}
