// The row of an attempt under the bar: its nine stages, with the open one filled and a mark on each that was reviewed.
import { useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { keepFocus } from "../canvas/field.ts";
import { keepKeys } from "../canvas/scene.ts";
import { isHeldPress } from "../chat/keys.ts";
import { verdictWords } from "../chat/words.ts";
import type { OpenAttempt } from "./attempt.ts";
import { STAGES } from "./stages.ts";
import { markOf } from "./state.ts";
import type { States } from "./states.ts";
import "../styles/challenge.css";

/**
 * The mark of a stage that Claude has reviewed: a tick when it was ready, and else an open ring, which says less. One without a
 * review has none. Who sees no shapes gets the words, which stand with it or in the label.
 */
export const Mark = ({ ready }: { ready: boolean }): ReactNode => (
  <svg className={ready ? "tick" : "open-ring"} viewBox="0 0 12 12" aria-hidden="true">
    {ready ? <path d="M2.5 6.5 5 9l4.5-6" /> : <circle cx="6" cy="6" r="3.2" />}
  </svg>
);

/**
 * A button by which something goes out to Claude, or that stands beside one. It costs the learner's plan, so one press is one request: not the second half of a
 * double click, nor a key that is held. While it is off it is not disabled, for that would drop the focus of whoever pressed it with a
 * key, and the next key would be for the drawing.
 */
export function ToClaude({ children, className = "btn", isOn, onPress, button }: { children: string; className?: string; isOn: boolean; onPress: () => void; button?: RefObject<HTMLButtonElement | null> | undefined }): ReactNode {
  return (
    <button
      ref={button}
      type="button"
      className={className}
      aria-disabled={!isOn}
      // Whoever is writing goes on.
      onMouseDown={keepFocus}
      onKeyDown={(e) => {
        if (isHeldPress(e)) e.preventDefault();
      }}
      onClick={(e) => isOn && e.detail <= 1 && onPress()}
    >
      {children}
    </button>
  );
}

/** "6 - System Design" for each, on one line where the window has room for all nine, and else the number over the name. No name is ever cut. */
export function StageBar({ attempt, states, onOpen }: { attempt: OpenAttempt; states: States; onOpen: (stage: number) => void }): ReactNode {
  const { attempt: at } = useSyncExternalStore(attempt.watch, attempt.get);
  const now = useSyncExternalStore(states.watch, states.get);
  if (!at) return null;
  return (
    // A press leaves the focus where it is: on the drawing, or in the document.
    <div className="stage-bar" onKeyDown={keepKeys} onMouseDown={keepFocus}>
      <nav className="stages" aria-label="Stages">
        {STAGES.map((name, i) => {
          const state = now[i];
          const ready = state?.ready ?? null;
          const says = [state ? markOf(state, at.answers[i]?.judged ?? null, at.stage === i + 1) : "", ready === null ? "" : verdictWords(ready)].filter(Boolean);
          const label = [`Stage ${i + 1}`, name, ...says.map((each) => each.toLowerCase())].join(", ");
          return (
            <button key={name} type="button" title={label} aria-label={label} aria-current={at.stage === i + 1 ? "step" : undefined} data-ready={ready ?? undefined} onClick={() => onOpen(i + 1)}>
              <span className="number">{i + 1}</span>
              <span className="dash"> - </span>
              <span className="name" data-name={name}>
                {name}
              </span>
              {ready !== null && <Mark ready={ready} />}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
