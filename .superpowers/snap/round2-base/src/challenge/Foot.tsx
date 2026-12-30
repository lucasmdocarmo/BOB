// What an attempt has at the bottom: the two buttons for the open stage, what of the attempt shows, and the question while no document has it.
import { useId, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { isHeldPress } from "../chat/keys.ts";
import type { OpenAttempt } from "./attempt.ts";
import { Question } from "./Question.tsx";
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

/**
 * The question of the open stage, on one line: cut short where there is no room for it. A press shows it whole above the row, over the
 * canvas, which keeps its size. There it stays while the learner draws, until it is closed or the stage changes.
 */
export function StageQuestion({ attempt }: { attempt: OpenAttempt }): ReactNode {
  const { attempt: at } = useSyncExternalStore(attempt.watch, attempt.get);
  const question = at?.questions[at.stage - 1] ?? "";
  const line = useRef<HTMLButtonElement>(null);
  const whole = useId();
  const [openAt, setOpenAt] = useState<number | null>(null);
  const isOpen = at !== null && openAt === at.stage;
  const show = (stage: number | null) => {
    setOpenAt(stage);
    // By a press of the mouse too, so that Escape closes it.
    line.current?.focus({ preventScroll: true });
  };
  return (
    <>
      <button
        ref={line}
        type="button"
        className="asks"
        title={question}
        aria-expanded={isOpen}
        aria-controls={isOpen ? whole : undefined}
        onKeyDown={(e) => {
          // Enter that is held would close it and show it again.
          if (isHeldPress(e)) e.preventDefault();
          if (e.key !== "Escape" || !isOpen) return;
          e.preventDefault(); // or macOS leaves full screen
          show(null);
        }}
        onClick={() => at && show(isOpen ? null : at.stage)}
      >
        {question}
      </button>
      {isOpen && (
        <div id={whole} className="asks-all">
          <p>
            <Question of={question} />
          </p>
        </div>
      )}
    </>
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
