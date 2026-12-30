import { useSyncExternalStore, type ReactNode } from "react";
import type { Chat } from "../chat/asking.ts";
import { waitingIn } from "../chat/talk.ts";
import { Way } from "../chat/Way.tsx";
import type { OpenAttempt } from "./attempt.ts";
import { wayOf } from "./state.ts";
import type { States } from "./states.ts";

type Props = {
  attempt: OpenAttempt;
  states: States;
  chat: Pick<Chat, "get" | "watch">;
  /** Leads to BOB's solution of the open stage. */
  onAnswer: () => void;
  /** Asks Claude for one that differs from it. */
  onAnother: () => void;
};

/**
 * The small way to a solution, under the buttons. It goes by the stage and not by the chat, which can have been cleared. There is none
 * while an answer comes, or while a solution waits in the chat for a yes or a no.
 */
export function StageWay({ attempt, states, chat, onAnswer, onAnother }: Props): ReactNode {
  const at = useSyncExternalStore(attempt.watch, attempt.get).attempt;
  const stage = at?.stage ?? 0;
  const now = useSyncExternalStore(states.watch, states.get)[stage - 1];
  const isFree = useSyncExternalStore(chat.watch, () => !chat.get().asking && !waitingIn(chat.get().messages, stage));
  const way = isFree && now ? wayOf(now, at?.answers[stage - 1]?.solved === true) : null;
  if (!way) return null;
  return way === "answer" ? <Way onPress={onAnswer}>Show me the Answer</Way> : <Way onPress={onAnother}>Show another way</Way>;
}
