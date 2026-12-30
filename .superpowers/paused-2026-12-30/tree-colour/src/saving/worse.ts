import type { SaveState } from "./saver.ts";

const RANKS = { saved: 0, unsaved: 2, saving: 3, conflict: 4, failed: 5 } as const;
/** Pictures that the library did not keep are worse than nothing to say. */
const rank = (state: SaveState): number => (state.name === "saved" && state.missing > 0 ? 1 : RANKS[state.name]);

/** Whether the library has all of it. */
export const isSafe = (state: SaveState): boolean => rank(state) === 0;

/** Whether leaving now would lose something. A drawing that is set aside is in safety, though the conflict goes on. */
export const canBeLost = (state: SaveState): boolean => (state.name === "conflict" ? !state.aside || state.missing > 0 : !isSafe(state));

/** Of two states of saving the one that the learner has to know of. Of two that are alike the first. */
export const worse = (one: SaveState, other: SaveState): SaveState => (rank(other) > rank(one) ? other : one);
