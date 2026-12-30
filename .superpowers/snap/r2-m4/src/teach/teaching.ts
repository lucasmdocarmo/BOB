// "Teach Me" while a board is open: which stage is taught, whether its steps are there, and when Claude is asked for some. It is no part
// of React, so that Node can try it. Kept steps ask nobody, and one request is under way at most.
import { errorText } from "../api/tauri.ts";
import type { Step, Teaching } from "../api/types.ts";
import { STILL_ANSWERING } from "../chat/words.ts";

/** `print` stands for the work that the steps are about. Null where nobody knows it, and for a lesson, which is about its own. */
export type Shown = { steps: readonly Step[]; isLesson: boolean; print: string | null };
export type Now = {
  stage: number;
  /** "looking": in the lesson and in the library. "preparing": Claude writes the steps. */
  state: "looking" | "preparing" | "ready" | "failed";
  /** The steps, also those that are there while new ones are on their way. */
  shown: Shown | null;
  /** Why there are none, or no new ones. */
  why: string;
  /** Another number with each opening. */
  opening: number;
};
export type Ports = {
  /** The steps of the question's lesson, or null when it has none. */
  lessonOf: (stage: number) => Promise<readonly Step[] | null>;
  kept: (stage: number) => Promise<Teaching | null>;
  /** Has Claude write steps. "" when the library has them, or else why it does not. It may have to wait: `isWanted` says whether anybody still does. */
  ask: (stage: number, isWanted: () => boolean) => Promise<string>;
  stop: () => void;
};
export type Teacher = ReturnType<typeof createTeaching>;

export const NOT_MADE = "Claude's steps could not be opened. Try again.";

export function createTeaching({ lessonOf, kept, ask, stop }: Ports) {
  let now: Now | null = null;
  let openings = 0;
  /** It goes on when the window is closed: it is paid for, and the library keeps what comes. */
  let request: { stage: number; before: Shown | null; isStopped: boolean } | null = null;
  const watching = new Set<() => void>();
  const show = (next: Now | null) => {
    now = next;
    for (const changed of [...watching]) changed();
  };
  const change = (to: Partial<Now>) => now && show({ ...now, ...to });
  const fromClaude = ({ steps, print }: Teaching): Shown => ({ steps, print, isLesson: false });

  /** What came of the request, for whoever looks at that stage by then. */
  const prepare = async (stage: number, before: Shown | null) => {
    // One that was stopped goes on with this at its end. Else Claude still writes those of another stage.
    if (request?.stage === stage && request.isStopped) return change({ state: "preparing", shown: before, why: "" });
    if (request) return change({ state: before ? "ready" : "failed", why: STILL_ANSWERING });
    const mine = { stage, before, isStopped: false };
    request = mine;
    change({ state: "preparing", shown: before, why: "" });
    let why: string;
    let made: Teaching | null = null;
    try {
      why = await ask(stage, () => !mine.isStopped && now?.stage === stage);
      if (!why) made = await kept(stage);
    } catch (e) {
      why = errorText(e);
    }
    request = null;
    if (now?.stage !== stage || now.state !== "preparing") return;
    if (made) return change({ state: "ready", shown: fromClaude(made) });
    // Wanted again before it had ended.
    if (mine.isStopped) return prepare(stage, now.shown);
    change({ state: before ? "ready" : "failed", why: why || NOT_MADE });
  };

  const look = async (stage: number, opening: number) => {
    const isGone = () => now?.opening !== opening;
    try {
      const steps = await lessonOf(stage);
      if (isGone()) return;
      if (steps?.length) return change({ state: "ready", shown: { steps, isLesson: true, print: null } });
      const there = await kept(stage);
      if (isGone()) return;
      if (there) return change({ state: "ready", shown: fromClaude(there) });
    } catch (e) {
      if (!isGone()) change({ state: "failed", why: errorText(e) });
      return;
    }
    await prepare(stage, null);
  };

  return {
    get: () => now,
    watch(changed: () => void): () => void {
      watching.add(changed);
      return () => void watching.delete(changed);
    },
    /** Shows the steps of a stage, and asks for some only where there are none. A second press changes nothing. */
    open(stage: number): void {
      if (now?.stage === stage && now.state !== "failed") return;
      // To try again is no other window: it stays where the learner has put it.
      const isAgain = now?.stage === stage;
      const opening = isAgain ? now!.opening : ++openings;
      const isComing = request?.stage === stage && !request.isStopped;
      show({ stage, state: isComing || isAgain ? "preparing" : "looking", shown: isComing ? request!.before : null, why: "", opening });
      if (!isComing) void look(stage, opening);
    },
    /** Has Claude make new steps. The old ones stay until these are there. */
    anew(): void {
      if (now?.state === "ready" && now.shown && !now.shown.isLesson) void prepare(now.stage, now.shown);
    },
    /** The window does not wait for Claude to end. Whoever pressed it knows why there is nothing new. */
    stop(): void {
      if (now?.state !== "preparing") return;
      const before = now.shown;
      if (request?.stage === now.stage && !request.isStopped) {
        request.isStopped = true;
        stop();
      }
      if (before) change({ state: "ready" });
      else show(null);
    },
    close(): void {
      if (now) show(null);
    },
  };
}
