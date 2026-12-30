// What an attempt has at the bottom: the buttons for the open stage, what of the attempt shows, and the question while no document has it.
import { useId, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { isHeldPress } from "../chat/keys.ts";
import type { OpenAttempt } from "./attempt.ts";
import { Question } from "./Question.tsx";
import { ToClaude } from "./StageBar.tsx";
import { pressesOf, type Press } from "./state.ts";
import type { States } from "./states.ts";
import { VIEWS, view, type View } from "./view.ts";
import "../styles/challenge.css";

export type StageActs = {
  attempt: OpenAttempt;
  /** Of the nine stages: the open one's tells which buttons there are. */
  states: States;
  /** First asks what the learner would do. Then the lesson of the question opens at the open stage, or Claude solves it. */
  onSolve: () => void;
  onTeach: () => void;
  /** Asks Claude to review the open stage. */
  onSubmit: () => void;
  onNext: () => void;
  onFinish: () => void;
  onResult: () => void;
  /** Why the last press did nothing, or "". */
  why: string;
  /** False while an answer comes: its Stop is in the chat. For the comparison: the buttons here never look off, and say why. */
  canWork: boolean;
  /** The first of them, for the focus when the learner does not want the stage solved after all. */
  solve: RefObject<HTMLButtonElement | null>;
};

const NAMES: Readonly<Record<Press, string>> = {
  solve: "Solve This Stage",
  teach: "Teach Me",
  submit: "Submit Answer",
  next: "Next Stage",
  finish: "Finish Question",
  result: "See Result",
};

/** They show once: under the document, or in the row at the bottom while no document shows. */
export function StageButtons({ attempt, states, why, solve, ...on }: StageActs): ReactNode {
  const at = useSyncExternalStore(attempt.watch, attempt.get).attempt;
  const now = useSyncExternalStore(states.watch, states.get)[(at?.stage ?? 0) - 1];
  const presses = at && now ? pressesOf(now, at.stage, at.finished_at !== null) : [];
  const does: Readonly<Record<Press, () => void>> = { solve: on.onSolve, teach: on.onTeach, submit: on.onSubmit, next: on.onNext, finish: on.onFinish, result: on.onResult };
  return (
    <>
      <div className="stage-buttons presses">
        {/* By their places: a button that becomes another one with the state keeps the focus, or the next key would be for the drawing. */}
        {presses.map((press, at) => (
          <ToClaude key={at} button={at === 0 ? solve : undefined} className={at === 0 ? "btn press" : "btn press go"} isOn onPress={does[press]}>
            {NAMES[press]}
          </ToClaude>
        ))}
      </div>
      {/* It is always there, or nobody would hear what comes into it. */}
      <p className="why-not" role="status" title={why || undefined}>
        {why}
      </p>
    </>
  );
}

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
