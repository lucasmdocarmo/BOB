// What the end of a question says of each of its stages. No React here.
import type { Answer, ChatMessage } from "../api/types.ts";
import { isUnjudged } from "../chat/talk.ts";
import { STAGES, isWritten } from "./stages.ts";
import type { StageState } from "./state.ts";

export type EndRow = { stage: number; name: string; by: "Solved by BOB" | "Your answer" | "On the board" | "Skipped"; /** The verdict on what stands there now. */ ready: boolean | null };

/**
 * The stages 5 to 8 share one drawing, and nothing tells which of them it was drawn for, or whether it is BOB's. So one of them without
 * words, verdict or solution of its own only says that something is there. A verdict from before a change, or from before BOB's solution,
 * would be read as one on what is there now.
 */
export function rowsOf(answers: readonly Answer[], states: readonly StageState[], messages: readonly ChatMessage[]): EndRow[] {
  return answers.map(({ text, solved, ready: verdict }, i) => {
    const stage = i + 1;
    const { name, ready } = states[i] ?? { name: "empty", ready: null };
    const isOwn = isWritten(stage) || solved || verdict !== null || text.trim() !== "";
    const isJudged = name === "submitted" && !(solved && isUnjudged(messages, stage));
    return { stage, name: `${stage} - ${STAGES[i] ?? ""}`, by: name === "empty" ? "Skipped" : !isOwn ? "On the board" : solved ? "Solved by BOB" : "Your answer", ready: isJudged ? ready : null };
  });
}
