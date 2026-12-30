// "Solve This Stage" on a stage that is solved: the same solution once more would lead nowhere, so BOB asks what the learner wants.
// It stands where the guess does, and in its place.
import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import type { Guessing } from "./Guess.tsx";
import { ToClaude } from "../challenge/StageBar.tsx";
import { nextWords } from "./words.ts";

/** What each of the ways on does. */
export type WaysOn = {
  /** The learner works on by themselves, from the solution there is. */
  onGoOn: () => void;
  /** The lesson of the question opens at the stage. Undefined where there is none. */
  onLesson?: (() => void) | undefined;
  /** Claude is asked for a different one. */
  onAnother: () => void;
  onNext: () => void;
};
type Props = WaysOn & {
  /** A new one with each press of "Solve This Stage", which brings the focus here. */
  guessing: Guessing;
  /** Whether Claude can be asked. The other ways on need no Claude. */
  canAsk: boolean;
  onCancel: () => void;
};

export function HasSolution({ guessing, canAsk, onGoOn, onLesson, onAnother, onNext, onCancel }: Props): ReactNode {
  const asks = useId();
  const box = useRef<HTMLDivElement>(null);
  // On no button: the key that opened this may still be held, or come a second time.
  useEffect(() => {
    const at = box.current;
    at?.focus({ preventScroll: true });
    // A text on the board that ends by this gives the focus to the drawing.
    if (at !== document.activeElement) at?.focus({ preventScroll: true });
  }, [guessing]);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.preventDefault(); // or macOS leaves full screen
    onCancel();
  };
  const next = nextWords(guessing.stage);
  return (
    <div className="guess has-one" ref={box} role="group" aria-labelledby={asks} tabIndex={-1} onKeyDown={onKeyDown}>
      <p id={asks}>This stage has a solution already.</p>
      <div className="acts">
        <ToClaude isOn onPress={onGoOn}>
          Go on from it
        </ToClaude>
        {onLesson && (
          <ToClaude isOn onPress={onLesson}>
            Open the lesson
          </ToClaude>
        )}
        <ToClaude isOn={canAsk} onPress={onAnother}>
          Show another way
        </ToClaude>
        {next && (
          <ToClaude isOn onPress={onNext}>
            {next}
          </ToClaude>
        )}
      </div>
    </div>
  );
}
