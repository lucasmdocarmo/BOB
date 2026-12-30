// Before Claude solves a stage, or its lesson opens: what would the learner do? For Claude it stands above the chat's box, and nothing
// goes out before a press here.
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { isComposing } from "../canvas/field.ts";
import { ToClaude } from "../challenge/StageBar.tsx";
import { STAGES } from "../challenge/stages.ts";
import { TOO_LATE, ownKeys } from "./keys.ts";

/** Longer ones do not fit into the field. */
const LONGEST = 500;

export type Guessing = {
  /** The stage that is to be solved, as it was at the press. */
  stage: number;
  /** What was typed here for it before, when that did not reach Claude. */
  text: string;
};

type Props = {
  /** A new one with each press of "Solve This Stage", which brings the focus here. */
  guessing: Guessing;
  canAsk: boolean;
  onType: (text: string) => void;
  /** With "" when the learner has none. */
  onAsk: (guess: string) => void;
  onCancel: () => void;
  /** The lesson of the question has the answer, and not Claude. */
  isLesson?: boolean;
};

export function Guess({ guessing, canAsk, onType, onAsk, onCancel, isLesson = false }: Props): ReactNode {
  const asks = useId();
  const [text, setText] = useState(guessing.text);
  const field = useRef<HTMLTextAreaElement>(null);
  const [keys] = useState(ownKeys);
  const cameAt = useMemo(() => performance.now(), [guessing]);
  useEffect(() => {
    const at = field.current;
    at?.focus({ preventScroll: true });
    // A text on the board that ends by this gives the focus to the drawing.
    if (at !== document.activeElement) at?.focus({ preventScroll: true });
    at?.setSelectionRange(at.value.length, at.value.length);
  }, [guessing]);

  const canShow = canAsk && text.trim() !== "";
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || isComposing(e)) return;
    e.preventDefault(); // or macOS leaves full screen
    onCancel();
  };
  const onFieldKey = (e: KeyboardEvent) => {
    keys.onKeyDown(e);
    if (e.key !== "Enter" || e.shiftKey || isComposing(e)) return;
    e.preventDefault();
    // A second, slow Enter on "Solve This Stage" finds the guess of before here.
    if (!e.repeat && canShow && (text !== guessing.text || performance.now() - cameAt > TOO_LATE)) onAsk(text);
  };
  return (
    <div className="guess" role="group" aria-labelledby={asks} onKeyDown={onKeyDown}>
      <p id={asks}>Before {isLesson ? "the lesson" : "Claude"} shows its answer: what would you do? One line is enough.</p>
      <textarea
        ref={field}
        className="field"
        rows={2}
        maxLength={LONGEST}
        value={text}
        aria-label={`Your guess for stage ${guessing.stage}, ${STAGES[guessing.stage - 1]}`}
        aria-describedby={asks}
        placeholder="Your guess"
        onChange={(e) => {
          setText(e.target.value);
          onType(e.target.value);
        }}
        onKeyDown={onFieldKey}
        onKeyUp={keys.onKeyUp}
        onBlur={keys.onBlur}
      />
      <div className="acts">
        <ToClaude className="btn main" isOn={canShow} onPress={() => onAsk(text)}>
          Show me the answer
        </ToClaude>
        <ToClaude isOn={canAsk} onPress={() => onAsk("")}>
          Skip the guess
        </ToClaude>
        {/* It stands where nothing was before, under a pointer that may still be clicking. */}
        <button type="button" className="btn quiet" onClick={(e) => e.detail <= 1 && onCancel()}>
          Cancel
        </button>
      </div>
    </div>
  );
}
