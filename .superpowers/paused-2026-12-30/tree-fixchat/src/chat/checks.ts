// What Claude was asked by a button that would ask the same again, and how the board stood then: the learner's lines that it has checked,
// the connections that were missing, the changes that it has explained, and the solutions that it was asked for. Kept until BOB quits, like the lines themselves. No React here.
import type { ChatMessage } from "../api/types.ts";

/** The print of the board, for a line also of all words, by the id of Claude's answer. No two boards share one. */
const prints = new Map<string, string>();

const watching = new Set<() => void>();
export function keepCheck(answer: string, print: string): void {
  prints.set(answer, print);
  for (const changed of [...watching]) changed();
}
/** The answer shows in the chat a moment before it is kept here. */
export function watchChecks(changed: () => void): () => void {
  watching.add(changed);
  return () => void watching.delete(changed);
}

/** Claude's answer to the same line about the same board, if it is still in the chat, or null. */
export function checkedIn(messages: readonly ChatMessage[], question: string, print: string): string | null {
  const answer = messages.filter((message, n) => message.role === "claude" && messages[n - 1]?.text === question && prints.get(message.id) === print).at(-1);
  return answer?.id ?? null;
}

/**
 * Claude's answer when it was asked for the same connections in the same drawing. Not one that the learner has discarded: they want another.
 * Nor one that was applied: when the drawing is as before, that was taken back, and there is no "Apply" for it any more.
 */
export function joinedIn(messages: readonly ChatMessage[], question: string, print: string): string | null {
  const answer = checkedIn(messages, question, print);
  return messages.some(({ id, state }) => id === answer && (state === "discarded" || state === "applied")) ? null : answer;
}

/**
 * Claude's answer when it was asked to solve this stage with the same words and drawing, and nothing came that the learner could have: no
 * changes, or none that BOB could use. The same press would only pay for that again.
 */
export function spentIn(messages: readonly ChatMessage[], stage: number, print: string): string | null {
  const isSpent = ({ id, aim, stage: of, proposal }: ChatMessage) => aim === "solve" && of === stage && !proposal?.edits.length && prints.get(id) === print;
  return messages.filter(isSpent).at(-1)?.id ?? null;
}
