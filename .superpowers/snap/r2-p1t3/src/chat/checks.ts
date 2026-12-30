// Which of the learner's lines Claude has checked, and how the board and the words stood then. Kept until BOB quits, like the lines
// themselves: after that the box does not offer them again. No React here.
import type { ChatMessage } from "../api/types.ts";

/** The print of the board and of all words, by the id of Claude's answer. No two boards share one. */
const prints = new Map<string, string>();

export const keepCheck = (answer: string, print: string): void => void prints.set(answer, print);

/** Claude's answer to the same line about the same board, if it is still in the chat, or null. */
export function checkedIn(messages: readonly ChatMessage[], question: string, print: string): string | null {
  const answer = messages.filter((message, n) => message.role === "claude" && messages[n - 1]?.text === question && prints.get(message.id) === print).at(-1);
  return answer?.id ?? null;
}
