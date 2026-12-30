// The names of the nine stages, and the words around one. A test in Rust holds STAGES to challenge.rs: keep it one plain list.
import type { Aim } from "../api/types.ts";

export const STAGES: readonly string[] = ["Requirements", "Back of the envelope", "Core entities", "API and interfaces", "Data flow", "System design", "Failures, security, growth and resilience", "Deep dives", "Any questions?"];

/** The same, where there is little room. */
export const SHORT: readonly string[] = ["Requirements", "Envelope", "Entities", "API", "Data flow", "Design", "Failures", "Deep dives", "Questions?"];

/** Stages 1, 2, 3, 4 and 9 are answered in the document, the others on the canvas. */
export const isWritten = (stage: number): boolean => [1, 2, 3, 4, 9].includes(stage);

/** What stands in the chat as the learner's question when a button asked it. `another`: a solution that differs from the one there is. */
export function asked(aim: Exclude<Aim, "ask">, stage: number, guess?: string, another?: "another"): string {
  if (aim === "compare") return "Compare my design with a strong answer";
  const name = `stage ${stage}: ${STAGES[stage - 1] ?? ""}`;
  if (aim === "review") return `Submit ${name}`;
  const said = guess?.trim();
  const asks = `Solve ${name}${another ? " in another way" : ""}`;
  return said ? `${asks}\nMy guess: ${said}` : asks;
}
