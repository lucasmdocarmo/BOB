// The drawing and the document of a board are saved each by itself, and the learner hears of one state. What is here listens to
// the document itself: through the screen every letter typed there would draw the canvas anew.
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { TOO_LONG, type OpenAttempt } from "../challenge/attempt.ts";
import { wordsSavedAt } from "../challenge/useAttempt.ts";
import type { SaveState } from "../saving/saver.ts";
import { canBeLost, isSafe, worse } from "../saving/worse.ts";
import { Unsaved } from "./Unsaved.tsx";
import type { BoardSaving } from "./useBoardSaving.ts";

const picturesText = (n: number) => `${n} ${n === 1 ? "picture is" : "pictures are"} not saved: one board holds 24 MB of them.`;

/** The state of saving in words: what it is, and after a failure what BOB does about it, or what the learner has to do. */
function stateWords(state: SaveState): [string, string?] {
  switch (state.name) {
    case "saved":
      return [state.missing ? picturesText(state.missing) : "Saved"];
    case "saving":
      return ["Saving"];
    case "unsaved":
    case "conflict":
      return ["Not saved yet"];
    case "failed":
      return [`Not saved: ${state.why}`, state.why === TOO_LONG ? "Make it shorter" : "Trying again"];
  }
}

/** In the bar: the worse of the two states. */
export function StateOfBoth({ drawing, attempt }: { drawing: SaveState; attempt: OpenAttempt }): ReactNode {
  const { saving } = useSyncExternalStore(attempt.watch, attempt.get);
  const [words, doing] = stateWords(worse(drawing, saving));
  return (
    <p className="state soft" role="status" title={doing ? `${words} ${doing}` : words}>
      <span>{words}</span>
      {doing && <span>{doing}</span>}
    </p>
  );
}

/** What is true only while the library has every word of the document. */
export function OnceWordsAreSaved({ attempt, children }: { attempt: OpenAttempt; children: ReactNode }): ReactNode {
  const { saving } = useSyncExternalStore(attempt.watch, attempt.get);
  return isSafe(saving) && children;
}

/** Why the drawing can be lost. When only pictures are missing it is that, then the other screen's drawing, and else what the library said last. */
function whyDrawing({ state, why }: BoardSaving): string {
  const isRest = state.name === "saved" || (state.name === "conflict" && state.aside);
  if (isRest && state.missing > 0) return picturesText(state.missing);
  return state.name === "conflict" ? (state.why ?? "This board was changed on another screen.") : why;
}

type Props = { drawing: BoardSaving; attempt: OpenAttempt; onTryAgain: () => void; onStay: () => void; onLeave: () => void };

/** The question before a board is left. It names what would be lost, the drawing, the words or both, and why. */
export function UnsavedOfBoth({ drawing, attempt, ...on }: Props): ReactNode {
  const { saving } = useSyncExternalStore(attempt.watch, attempt.get);
  // The reason stays while BOB tries again, as the drawing's does.
  const [kept, setKept] = useState("");
  const whyWords = saving.name === "failed" ? saving.why : isSafe(saving) ? "" : kept;
  if (whyWords !== kept) setKept(whyWords);

  const lost: { did: "drew" | "wrote"; since: number; why: string }[] = [];
  if (canBeLost(drawing.state)) lost.push({ did: "drew", since: drawing.savedAt, why: whyDrawing(drawing) });
  if (!isSafe(saving)) lost.push({ did: "wrote", since: wordsSavedAt(attempt), why: whyWords });
  const [first] = lost;
  // All of it is safe by now, and the question is about to go.
  if (!first) return null;
  // One reason for both is said once.
  const reasons = new Set(lost.map(({ why }) => why).filter(Boolean));
  return <Unsaved did={lost.length === 2 ? "drew and wrote" : first.did} since={Math.min(...lost.map(({ since }) => since))} why={[...reasons].join(" ")} {...on} />;
}
