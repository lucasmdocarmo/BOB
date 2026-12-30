// What the end of a question says of each of its stages. No React here.
import type { Answer } from "../api/types.ts";
import { STAGES, isWritten } from "./stages.ts";
import type { StageState } from "./state.ts";

export type EndRow = { stage: number; name: string; by: "Solved by BOB" | "Your answer" | "Skipped"; /** The last verdict. */ ready: boolean | null };

/**
 * The stages 5 to 8 share one drawing, and nothing tells which of them it was drawn for. So it counts as the learner's answer to one without
 * words, verdict or solution only while none of the four has any of these. Else BOB's drawing for stage 6 would be their answer to stage 7.
 */
export function rowsOf(answers: readonly Answer[], states: readonly StageState[]): EndRow[] {
  const isClaimed = ({ text, ready, solved }: Answer) => solved || ready !== null || text.trim() !== "";
  const isDrawingClaimed = answers.some((answer, i) => !isWritten(i + 1) && isClaimed(answer));
  return answers.map((answer, i) => {
    const stage = i + 1;
    const { name, ready } = states[i] ?? { name: "empty", ready: null };
    const isSkipped = name === "empty" || (!isWritten(stage) && isDrawingClaimed && !isClaimed(answer));
    return { stage, name: `${stage} - ${STAGES[i] ?? ""}`, by: isSkipped ? "Skipped" : answer.solved ? "Solved by BOB" : "Your answer", ready };
  });
}
