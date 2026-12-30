// What an attempt has at the bottom: the two buttons for the open stage, what of the attempt shows, and the question while no document has it.
import { useSyncExternalStore, type ReactNode, type RefObject } from "react";
import type { OpenAttempt } from "./attempt.ts";
import { ToClaude } from "./StageBar.tsx";
import { VIEWS, view, type View } from "./view.ts";
import "../styles/challenge.css";

export type StageActs = {
  /** First asks what the learner would do. Then the lesson of the question opens at the open stage, or Claude solves it. */
  onSolve: () => void;
  /** Asks Claude to review the open stage. */
  onSubmit: () => void;
  /** False while an answer comes: its Stop is in the chat. When Claude cannot be asked they are on all the same, and the chat says why. */
  canWork: boolean;
  /** A lesson asks Claude nothing, so an answer that comes does not hold it up. */
  canSolve: boolean;
  /** For the focus, when the learner does not want it solved after all. */
  solve: RefObject<HTMLButtonElement | null>;
};

/** They show once: under the document, or in the row at the bottom while no document shows. */
export const StageButtons = ({ onSolve, onSubmit, canWork, canSolve, solve }: StageActs): ReactNode => (
  <div className="stage-buttons">
    <ToClaude button={solve} isOn={canSolve} onPress={onSolve}>
      Solve This Stage
    </ToClaude>
    <ToClaude className="btn main" isOn={canWork} onPress={onSubmit}>
      Submit Answer
    </ToClaude>
  </div>
);

/** The question of the open stage, on one line: cut short where there is no room for it, and whole in the tooltip. */
export function StageQuestion({ attempt }: { attempt: OpenAttempt }): ReactNode {
  const { attempt: at } = useSyncExternalStore(attempt.watch, attempt.get);
  const question = at?.questions[at.stage - 1] ?? "";
  return (
    <p className="asks" title={question}>
      {question}
    </p>
  );
}

export function ViewButtons({ onView }: { onView: (view: View) => void }): ReactNode {
  const shown = useSyncExternalStore(view.watch, view.get);
  return (
    <div className="views" role="group" aria-label="What shows">
      {VIEWS.map(({ id, name }) => (
        <button key={id} type="button" aria-pressed={shown === id} onClick={() => onView(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}
