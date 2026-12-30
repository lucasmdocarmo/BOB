// What the end of a question says of each of its stages. No React here.
import type { Answer, ChatMessage } from "../api/types.ts";
import { isUnjudged } from "../chat/talk.ts";
import { STAGES, isWritten } from "./stages.ts";
import type { StageState } from "./state.ts";

export type EndRow = { stage: number; name: string; by: "Solved by BOB" | "Your answer" | "On the board" | "Skipped"; /** The last verdict, unless BOB's solution came after it. */ ready: boolean | null };

/**
 * The stages 5 to 8 share one drawing, and nothing tells which of them it was drawn for, or whether it is BOB's. So one of them without
 * words, review or solution of its own only says that something is there. For the same reason a verdict stays when something has changed
 * since, as in the bar: what was drawn for one of them would take it from the others. But one from before BOB's solution was not on that.
 */
export function rowsOf(answers: readonly Answer[], states: readonly StageState[], messages: readonly ChatMessage[]): EndRow[] {
  return answers.map(({ text, solved, judged, ready: verdict }, i) => {
    const stage = i + 1;
    const { name, ready } = states[i] ?? { name: "empty", ready: null };
    const isOwn = isWritten(stage) || solved || verdict !== null || judged !== null || text.trim() !== "";
    return { stage, name: `${stage} - ${STAGES[i] ?? ""}`, by: name === "empty" ? "Skipped" : !isOwn ? "On the board" : solved ? "Solved by BOB" : "Your answer", ready: isUnjudged(messages, stage) ? null : ready };
  });
}
