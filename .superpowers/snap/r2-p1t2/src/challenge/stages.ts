// The names of the nine stages, and the words around one. A test in Rust holds STAGES to challenge.rs: keep it one plain list.
import type { Aim } from "../api/types.ts";

export const STAGES: readonly string[] = ["Requirements", "Back of The Envelope", "Core Entities", "API Design", "Data Flow", "System Design", "Enhancements", "Deep Dives", "Any Questions?"];

/** The same, where there is little room. */
export const SHORT: readonly string[] = ["Requirements", "Envelope", "Entities", "API", "Data Flow", "Design", "Enhance", "Deep Dives", "Questions?"];

/** Stages 1, 2, 3, 4 and 9 are answered in the document, the others on the canvas. */
export const isWritten = (stage: number): boolean => [1, 2, 3, 4, 9].includes(stage);

const named = (stage: number): string => `Stage ${stage}: ${STAGES[stage - 1] ?? ""}`;

/** What stands in the chat as the learner's when a button asked it, as something done. `another`: a solution that differs from the one there is. */
export function asked(aim: Exclude<Aim, "ask">, stage: number, guess?: string, another?: "another"): string {
  if (aim === "compare") return "Compared my design with a strong answer";
  if (aim === "review") return `Submitted ${named(stage)}`;
  const said = guess?.trim();
  const asks = `Solved ${named(stage)}${another ? ", another way" : ""}`;
  return said ? `${asks}\nMy guess: ${said}` : asks;
}

/** The same for one line of the learner's, which Claude looks at without solving the stage. */
export const checked = (stage: number, answer: string): string => `Checked my answer to ${named(stage)}\n${answer.trim()}`;

export const taughtBy = (stage: number): string => `Teach me ${named(stage)}, step by step.`;
