// The states of all nine stages while a board is open. They follow the words and the drawing, and tell only of a state that is another one:
// with every letter the canvas would be drawn anew. No React here.
import type { Design } from "../api/types.ts";
import type { Bob } from "../canvas/bob.ts";
import { designOf } from "../canvas/designOf.ts";
import type { OpenAttempt } from "./attempt.ts";
import { isWritten } from "./stages.ts";
import { isBare, printOf, printOfAll, stateOf, type StageState } from "./state.ts";

/** The drawing is worked out at most so often, in ms. */
const EVERY = 300;
const NONE: Design = { pieces: [], groups: [], drawn: [], links: [], selected: [] };

type Later = (ms: number, then: () => void) => () => void;
const later: Later = (ms, then) => {
  const timer = setTimeout(then, ms);
  return () => clearTimeout(timer);
};

export type States = { get: () => readonly StageState[]; watch: (changed: () => void) => () => void; /** Of the drawing at this very moment. */ print: () => string };

/** `bob` is null while there is no canvas: then what the library says of a drawing stands. */
export function createStates(attempt: Pick<OpenAttempt, "get" | "watch">, bob: Pick<Bob, "design" | "version" | "watchDrawing"> | null, wait: Later = later): States {
  /** The drawing as it was worked out last, or null when it never could be, and its number then. */
  let drawn: { design: Design | null; version: number } | null = null;
  let stop: (() => void) | null = null;
  let now: readonly StageState[] = [];
  const watching = new Set<() => void>();

  /** Only the open stage and one with a mark need it, and of these only one that is drawn. The end of a question tells of all. */
  const isNeeded = () => {
    const at = attempt.get().attempt;
    if (at?.finished_at) return true;
    return at?.answers.some(({ ready, judged, solved }, i) => !isWritten(i + 1) && (at.stage === i + 1 || ready !== null || judged !== null || solved)) === true;
  };
  const isDue = () => bob !== null && isNeeded() && bob.version() !== drawn?.version;
  const read = () => {
    if (!bob) return;
    // This runs while React draws the board. Without words for the drawing the last one stands.
    drawn = { design: designOf(bob) ?? drawn?.design ?? null, version: bob.version() };
  };
  const look = (): boolean => {
    const next = (attempt.get().attempt?.answers ?? []).map((answer, i) => {
      const stage = i + 1;
      if (!isWritten(stage) && !drawn?.design) return stateOf(answer, false, answer.judged ?? "", stage);
      const design = drawn?.design ?? NONE;
      return stateOf(answer, isBare(design), printOf(stage, answer.text, design), stage);
    });
    if (JSON.stringify(next) === JSON.stringify(now)) return false;
    now = next;
    return true;
  };
  const tell = () => {
    if (look()) for (const changed of [...watching]) changed();
  };
  const follow = () => {
    if (stop || !isDue()) return;
    stop = wait(EVERY, () => {
      stop = null;
      if (!isDue()) return;
      read();
      tell();
    });
  };
  let wasNeeded = isNeeded();
  const hear = () => {
    const isNow = isNeeded();
    // The first stage that needs it does not wait.
    if (isNow && !wasNeeded && isDue()) read();
    wasNeeded = isNow;
    tell();
  };

  if (isDue()) read();
  look();
  let stops: (() => void)[] = [];
  return {
    get() {
      // Until somebody watches nobody tells of what was read meanwhile.
      if (watching.size === 0) {
        if (isDue()) read();
        look();
      }
      return now;
    },
    print() {
      const design = bob && designOf(bob);
      return design ? printOfAll([], design) : "";
    },
    watch(changed) {
      if (watching.size === 0) stops = [attempt.watch(hear), ...(bob ? [bob.watchDrawing(follow)] : [])];
      watching.add(changed);
      // Between the first look and this something can have changed.
      tell();
      follow();
      return () => {
        watching.delete(changed);
        // The others go on.
        if (watching.size > 0) return;
        for (const each of stops) each();
        stop?.();
        stop = null;
      };
    },
  };
}
