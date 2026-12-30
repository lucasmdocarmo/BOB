// The question of a stage. How much is enough stands on a line of its own: it is what the learner comes back for.
import type { ReactNode } from "react";

const ENOUGH = "Enough: ";

/** The question itself, and the part of it that says how much is enough: "" where nothing does. Together they are the whole. */
export function enoughIn(question: string): readonly [asks: string, enough: string] {
  const at = question.indexOf(ENOUGH);
  return at < 0 ? [question, ""] : [question.slice(0, at), question.slice(at)];
}

export function Question({ of }: { of: string }): ReactNode {
  const [asks, enough] = enoughIn(of);
  return (
    <>
      {asks}
      {enough && <span className="enough">{enough}</span>}
    </>
  );
}
