// What a chapter of a lesson gives to the learner's own work: lines for the document of its stage, and a drawing for the board.
import { isWritten } from "../challenge/stages.ts";
import type { Drawings } from "../pieces/answer.ts";
import { asSteps } from "./drawing.ts";
import { sketchAt, type Lesson, type Part, type Sketch } from "./lesson.ts";
import { writtenSum } from "./sums.ts";

/** The button that brings it there. */
export const PUT = "Put this on my board";

/** A written stage has no drawing: its lines get a note on the board, as those of any solution. */
export type LessonAnswer = { sketch: Sketch | null; lines: string[] };

/** The lines of one part. What only speaks to the reader, such as a story or advice for the interview, gives none. */
function linesOf(lesson: Lesson, stage: number, part: Part): string[] {
  switch (part.is) {
    case "words":
      return (part.answers ?? []).flatMap((n) => part.lines[n - 1] ?? []);
    case "sum":
      return part.sum.lines.map(writtenSum);
    case "flow":
      // The words after a flow speak of its steps by their numbers.
      return part.path.map(({ says }, n) => `Step ${n + 1}: ${says}`);
    case "calls":
      return part.lines.map(({ call, says }) => `${call}: ${says}`);
    case "step":
      return [`${part.step.title}: ${part.step.isNew}`];
    case "hard":
      return [`${part.hard.step.title}: ${part.hard.step.isNew}`];
    case "needs":
      // In the last chapter they are only looked at once more.
      return stage === 1 ? lesson.needs.map(({ says }) => says) : [];
    default:
      return [];
  }
}

/** The answer of the chapter for this stage, from 1. The drawing is the last one of its own. */
export function answerOf(lesson: Lesson, stage: number): LessonAnswer {
  const parts = lesson.chapters[stage - 1] ?? [];
  const last = isWritten(stage) ? undefined : parts.filter((part) => part.is === "flow" || part.is === "step" || part.is === "hard").at(-1);
  const sketch = last?.is === "flow" ? last.sketch : last?.is === "step" ? sketchAt(lesson, last.step.id) : last?.is === "hard" ? sketchAt(lesson, last.hard.step.id) : null;
  return { sketch, lines: parts.flatMap((part) => linesOf(lesson, stage, part)) };
}

/** Whether the chapter for this stage has anything to put on the board. */
export const isAnswered = (lesson: Lesson, stage: number): boolean => {
  const { sketch, lines } = answerOf(lesson, stage);
  return sketch !== null || lines.length > 0;
};

/** The drawings of all chapters, as steps for the board. */
export const drawingsOf = (lesson: Lesson): Drawings => (stage) => {
  const { sketch } = answerOf(lesson, stage);
  return sketch ? asSteps(sketch) : [];
};

/** Those of these lines that do not stand in the text, as a point of a list or by themselves. */
export function notIn(text: string, lines: readonly string[]): string[] {
  const there = new Set(text.split(/\r?\n/).map((line) => line.trim().replace(/^- /, "")));
  return lines.filter((line) => !there.has(line));
}

/**
 * Whether the learner has this answer already. Of one with a drawing that counts alone: whoever erased it can have it again. Of the
 * others any line does, for the learner may have changed or dropped some.
 */
export const isThere = ({ sketch, lines }: LessonAnswer, text: string, isDrawn: boolean): boolean => (sketch ? isDrawn : notIn(text, lines).length < lines.length);
