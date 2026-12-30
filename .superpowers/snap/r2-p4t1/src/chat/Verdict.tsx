// What stands under a review: whether the stage is ready, and the way on.
import type { ReactNode } from "react";
import type { ChatMessage } from "../api/types.ts";
import { Mark } from "../challenge/StageBar.tsx";
import { Way } from "./Way.tsx";
import { nextWords, verdictWords } from "./words.ts";

/** `onOpen` is null under a review that is not the last thing said: its way on is an old one. */
type Props = {
  message: ChatMessage;
  onOpen: ((stage: number) => void) | null;
  /** Leads to BOB's solution. Null where the learner has it, and under every review but the newest of the open stage. */
  onAnswer: (() => void) | null;
};

export function Verdict({ message: { aim, role, stage, ready, ended }, onOpen, onAnswer }: Props): ReactNode {
  // Whoever pressed Stop knows that nothing was said.
  if (role !== "claude" || aim !== "review" || stage === null || ended === "stopped") return null;
  const next = ready === null ? "" : nextWords(stage);
  return (
    <div className="verdict">
      <p>
        {ready !== null && <Mark ready={ready} />}
        {verdictWords(ready)}
      </p>
      {next && onOpen && (
        <button type="button" className={ready ? "btn main" : "btn"} onClick={() => onOpen(stage + 1)}>
          {next}
        </button>
      )}
      {onAnswer && <Way onPress={onAnswer}>Show me the Answer</Way>}
    </div>
  );
}
