// More than one arrow between the same two pieces. Each takes a lane of its own, or they would lie on each other.
import { sideOf } from "./attach.ts";
import type { El } from "./bob.ts";

/** The places along a side, in the order in which they are taken: shares of its length, or at the left and the right of the icon's. */
export const LANES = [0.5, 0.3, 0.7, 0.15, 0.85] as const;
/** An end this near to a lane is on it. */
const NEAR = 0.05;

/** The share along the side of the body `a` at which an arrow between it and `b` meets it. Undefined for any other arrow, and for a straight one. */
function shareAt(arrow: El, a: El, b: string): number | undefined {
  const { startBinding: start, endBinding: end } = arrow;
  const there = start?.elementId === a.id && end?.elementId === b;
  const back = start?.elementId === b && end?.elementId === a.id;
  const [x, y] = (there ? start : back ? end : null)?.fixedPoint ?? [];
  if (x === undefined || y === undefined) return undefined;
  // An end on the left or the right side lies outside the body's width. Then y says where along that side it is.
  return x < 0 || x > 1 ? (y * a.height) / sideOf(a) : x;
}

/**
 * The share along a body's side for the arrow `arrowId` between the bodies `a` and `b`: the first lane that no other live
 * arrow between the same two, in either direction, has taken at either of them. Without one it is the first that is free at
 * `a`, and 0.5 when all five are taken.
 */
export function lane(arrowId: string, a: string, b: string, all: readonly El[]): number {
  const [one, other] = [a, b].map((id) => all.find((e) => e.id === id));
  if (!one || !other) return LANES[0];
  const others = all.filter((e) => e.type === "arrow" && !e.isDeleted && e.id !== arrowId);
  const [here, there] = [others.map((arrow) => shareAt(arrow, one, b)), others.map((arrow) => shareAt(arrow, other, a))];
  const free = (taken: readonly (number | undefined)[]) => LANES.find((each) => !taken.some((share) => share !== undefined && Math.abs(share - each) <= NEAR));
  return free([...here, ...there]) ?? free(here) ?? LANES[0];
}
