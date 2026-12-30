// No press goes through a button that has just become another one: it was meant for what stood there before. No React here.
import type { Press } from "./state.ts";

/** So long, in ms, a press can still be one for the button that stood there before: the second one of two slow ones. */
const SLIP = 1500;
/** And so long when the learner's own drawing has changed it. They are not pressing anything then, but can be on their way to it. */
const DRAWN = 500;

/** What the buttons go by: the open stage, the words of all nine, and which buttons there are for it. */
export type Shown = { stage: number; texts: readonly string[]; presses: readonly Press[] };

/** `drawing` tells one drawing from another, as it is at that moment. */
export function createSlip(drawing: () => string, clock: () => number = () => performance.now()) {
  /** Until then no press at the right counts in this stage, but for one that means what stood there before: `was`. */
  let wait: { stage: number; was: Press | undefined; until: number; work: string } | null = null;
  const workOn = (stage: number, texts: readonly string[]) => `${drawing()} ${texts[stage - 1] ?? ""}`;
  const begin = (stage: number, texts: readonly string[], was: Press | undefined, ms: number) => {
    wait = { stage, was, until: clock() + ms, work: workOn(stage, texts) };
  };
  return {
    /** The buttons are others now, or the words are. */
    changed(before: Shown, { stage, texts, presses }: Shown): void {
      // Left for another one than that of the wait: whoever comes back has pressed something else meanwhile.
      if (wait?.stage !== stage) wait = null;
      if (before.stage !== stage || before.presses.length === 0 || presses.length === 0) return;
      const [had, has] = [before.presses.includes("submit"), presses.includes("submit")];
      if (had && !has) begin(stage, texts, "submit", SLIP);
      // Not by words: whoever types is not on the way to a button.
      if (!had && has && before.texts[stage - 1] === texts[stage - 1]) begin(stage, texts, before.presses[1], DRAWN);
    },
    /** Whether a press is for the button that it meets. */
    isMeant(press: Press, { stage, texts }: Shown): boolean {
      // These have not changed their place, and the last one shows no more than what is there.
      if (press === "solve" || press === "teach" || press === "result") return true;
      // Whoever has typed or drawn since then, or has opened another stage from the bar, is pressing something else.
      if (wait?.stage === stage && wait.was !== press && clock() < wait.until && wait.work === workOn(stage, texts)) return false;
      // The next stage can have another button in the same place. When it has the same, the learner turns the pages.
      if (press === "next") begin(stage + 1, texts, "next", SLIP);
      return true;
    },
  };
}
