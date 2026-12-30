// The words of a question of system design on Home, and of a board that is an attempt at one.
import type { BoardSummary, Difficulty } from "../api/types.ts";

export const LEVELS: Readonly<Record<Difficulty, string>> = { easy: "Easy", medium: "Medium", hard: "Hard" };

/** Where a sentence can end: "3.5" goes on, and so does whatever has a small letter after it. */
const ENDS = /[.!?]["')\]]*(?=\s+[^\s\p{Ll}])/gu;
const SHORTENED = /\b(e\.g|i\.e|vs)\.$/i;
/** As in "the U.S. Open". */
const LETTER = /(^|\P{L})\p{Lu}\.$/u;

/** What a question is about: the first sentence of its brief, or the first line when that is shorter. */
export function firstSentence(brief: string): string {
  const line = brief.trim().split("\n")[0]!.trim();
  for (const end of line.matchAll(ENDS)) {
    const sentence = line.slice(0, end.index + end[0].length);
    if (!SHORTENED.test(sentence) && !LETTER.test(sentence)) return sentence;
  }
  return line;
}

/** What a board says of the question it is an attempt at. Of its title only when the board has another name by now. */
export function attemptLine({ title, attempt }: Pick<BoardSummary, "title" | "attempt">): string {
  if (!attempt) return "";
  const line = attempt.finished ? "Challenge, finished" : `Challenge, stage ${attempt.stage}`;
  return attempt.title === title ? line : `${line}: ${attempt.title}`;
}
