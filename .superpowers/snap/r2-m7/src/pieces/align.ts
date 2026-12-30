// Lining things up and spreading them evenly. Excalidraw's own does it for each element, and pulls a group away from what
// it holds; here a piece is one thing, and so is a group with all that is in it.
import { sideOf } from "./attach.ts";
import { boxOf, enclosing, isPlaced, listIn, roleOf, type Box, type El } from "./bob.ts";
import { withoutComments } from "./comment.ts";
import { heldBy, placedOn } from "./nesting.ts";

/** Left to right: `left`, `centre`, `right`, and `across` for spread evenly. Top to bottom: `top`, `middle`, `bottom` and `down`. */
export type How = "left" | "centre" | "right" | "across" | "top" | "middle" | "bottom" | "down";

/** In the order of the panel, four in a row. */
export const ALIGNS: readonly { how: How; name: string }[] = [
  { how: "left", name: "Line up the left edges" },
  { how: "centre", name: "Line up the middles, one above the other" },
  { how: "right", name: "Line up the right edges" },
  { how: "across", name: "Spread evenly from left to right" },
  { how: "top", name: "Line up the top edges" },
  { how: "middle", name: "Line up the middles, side by side" },
  { how: "bottom", name: "Line up the bottom edges" },
  { how: "down", name: "Spread evenly from top to bottom" },
];

/** How many things there must be: two always have the same distance to each other. */
export const leastFor = (how: How): number => (how === "across" || how === "down" ? 3 : 2);

/** One thing for the eye, how much of its height an arrow from the left or the right has the middle of, and the ids of all that goes with it. */
export type Thing = { box: Omit<Box, "id">; side: number; ids: ReadonlySet<string> };
/** How far something goes to the right and down. */
export type Shift = readonly [number, number];

/** The group made by hand that an element is in, the outermost one. */
const handGroupOf = (e: El): string | undefined => e.groupIds.at(-1);

/**
 * The arrows that go along with a group made by hand, by its id: those in it that are attached to nothing outside it. The rules
 * that tidy the board leave them out of the group, because there an arrow only ever follows what it is attached to. Here one
 * with a loose end would be torn: nothing brings that end along.
 */
function arrowsIn(live: ReadonlyMap<string, El>): Map<string, El[]> {
  const arrows = new Map<string, El[]>();
  for (const e of live.values()) {
    const group = e.type === "arrow" ? handGroupOf(e) : undefined;
    if (group === undefined) continue;
    const holders = [e.startBinding, e.endBinding].flatMap((binding) => live.get(binding?.elementId ?? "") ?? []);
    // A piece or a group of BOB's is a thing by itself, whatever group of Excalidraw's it is in.
    const isAlong = (holder: El) => handGroupOf(holder) === group && (roleOf(holder) ?? "shape") === "shape";
    if (holders.length && holders.every(isAlong)) listIn(arrows, group).push(e);
  }
  return arrows;
}

/**
 * What of a selection can be lined up. What a selected group holds goes with it and is no thing beside it, whether it is
 * selected or not. An arrow that is attached to something follows that, unless it is in one group with it, and what is locked
 * stays. A comment of BOB's is no thing: it goes where its piece goes, by the rules.
 */
export function thingsIn(selected: ReadonlySet<string>, board: readonly El[]): Thing[] {
  if (selected.size === 0) return [];
  const all = withoutComments(board);
  const live = new Map(all.filter((e) => !e.isDeleted).map((e) => [e.id, e]));
  const arrows = arrowsIn(live);
  const taken = placedOn(all)
    .map(({ place, ids }) => ({ id: place.id, parts: [...ids.flatMap((id) => live.get(id) ?? []), ...(arrows.get(place.id) ?? [])] }))
    .filter(({ parts }) => parts.some(({ id }) => selected.has(id)));
  const held = heldBy(new Set(taken.map(({ id }) => id)), all);
  const isInside = (id: string, [first]: readonly El[]) => [...held].some(([group, inside]) => group !== id && first !== undefined && inside.has(first.id));
  const words = [...live.values()].filter((e) => e.type === "text" && e.containerId);

  return taken
    .filter(({ id, parts }) => !isInside(id, parts) && !parts.some((e) => e.locked))
    .map(({ id, parts }) => {
      const goes = new Set(held.get(id) ?? parts.map((e) => e.id));
      // A group of BOB's can hold one that was made by hand.
      for (const [group, along] of arrows) if ([...goes].some((each) => handGroupOf(live.get(each)!) === group)) for (const e of along) goes.add(e.id);
      for (const { id: word, containerId } of words) if (goes.has(containerId ?? "")) goes.add(word);
      const head = parts.find((e) => roleOf(e) === "body" || roleOf(e) === "group");
      const box = head ? boxOf(head) : enclosing(parts.map(boxOf));
      return { box, side: head ? sideOf(head) : box.height, ids: goes };
    })
    .filter(({ box }) => isPlaced(box));
}

/** A thing along one of the two directions: where it begins, and how long it is there. */
type Stretch = { from: number; size: number };
const middleOf = ({ from, size }: Stretch) => from + size / 2;
const endOf = ({ from, size }: Stretch) => from + size;

/** Where each of these belongs: where it is to begin. */
function placesFor(stretches: readonly Stretch[], how: How): number[] {
  const low = Math.min(...stretches.map(({ from }) => from));
  const high = Math.max(...stretches.map(endOf));
  if (how === "left" || how === "top") return stretches.map(() => low);
  if (how === "right" || how === "bottom") return stretches.map(({ size }) => high - size);
  if (how === "centre" || how === "middle") return stretches.map(({ size }) => (low + high - size) / 2);
  return spread(stretches);
}

/** The outermost two stay, and the others get equal gaps between them. Where there is no room for gaps, their middles are spread evenly. */
function spread(stretches: readonly Stretch[]): number[] {
  const order = stretches.map((_, at) => at).sort((a, b) => middleOf(stretches[a]!) - middleOf(stretches[b]!));
  const [first, last] = [stretches[order[0]!]!, stretches[order.at(-1)!]!];
  const inner = order.slice(1, -1);
  const places = stretches.map(({ from }) => from);
  const gap = (last.from - endOf(first) - inner.reduce((sum, at) => sum + stretches[at]!.size, 0)) / (order.length - 1);
  let next = endOf(first) + gap;
  inner.forEach((at, n) => {
    const { size } = stretches[at]!;
    places[at] = gap >= 0 ? next : middleOf(first) + ((middleOf(last) - middleOf(first)) * (n + 1)) / (order.length - 1) - size / 2;
    next += size + gap;
  });
  return places;
}

/** Less than this is what is left of a division, and no way to go. */
const NOTHING = 0.01;

/** How far each element goes, by its id. Nothing for those that are where they belong. */
export function shiftsFor(things: readonly Thing[], how: How): Map<string, Shift> {
  const shifts = new Map<string, Shift>();
  if (things.length < leastFor(how)) return shifts;
  const isAcross = how === "left" || how === "centre" || how === "right" || how === "across";
  // Side by side what stands in one line is where the arrows meet them, and so for a piece its icon.
  const stretches = things.map(({ box, side }): Stretch => (isAcross ? { from: box.x, size: box.width } : { from: box.y, size: how === "middle" ? side : box.height }));
  placesFor(stretches, how).forEach((place, at) => {
    const way = place - stretches[at]!.from;
    if (Math.abs(way) < NOTHING) return;
    for (const id of things[at]!.ids) shifts.set(id, isAcross ? [way, 0] : [0, way]);
  });
  return shifts;
}
