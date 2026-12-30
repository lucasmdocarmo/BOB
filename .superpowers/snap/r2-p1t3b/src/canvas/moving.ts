// Things in another place, and the arrows that are attached to them. What moves by the pointer or by the arrow keys Excalidraw
// moves itself; this is for BOB's own ways of moving, of which it knows nothing.
import { reaimed, type Held } from "../pieces/aim.ts";
import type { Shift } from "../pieces/align.ts";
import { onMiddle, through } from "../pieces/follow.ts";
import { newElementWith } from "./editor.ts";
import { drawnPoints } from "../pieces/bob.ts";
import { holdersOf, type Arrow, type Element, type Elements } from "./elements.ts";
import { meanwhile, routedAnyhow, type Bindings } from "./linking.ts";

const STAYS: Shift = [0, 0];
const moved = (e: Element, [dx, dy]: Shift): Element => newElementWith(e, { x: e.x + dx, y: e.y + dy });

/** `all` with each of these elements as far on as `shifts` says. They must be on the canvas: Excalidraw finds the way of a right-angle arrow only there. */
export function movedBy(shifts: ReadonlyMap<string, Shift>, all: Elements): Elements {
  const next = new Map<string, Element>();
  for (const e of all) {
    const by = shifts.get(e.id);
    if (by && !e.isDeleted) next.set(e.id, moved(e, by));
  }
  const live = new Map(all.filter((e) => !e.isDeleted).map((e) => [e.id, e]));
  for (const arrow of [...live.values()].filter((e): e is Arrow => e.type === "arrow" && !next.has(e.id))) {
    const [start, end] = holdersOf(arrow).map((id) => live.get(id));
    if (![start, end].some((holder) => holder && next.has(holder.id))) continue;
    const words = all.filter((e) => e.type === "text" && !e.isDeleted && e.containerId === arrow.id);
    const [startBy, endBy] = [start, end].map((holder) => shifts.get(holder?.id ?? "") ?? STAYS) as [Shift, Shift];
    if (start && end && startBy[0] === endBy[0] && startBy[1] === endBy[1]) {
      for (const e of [arrow, ...words]) next.set(e.id, moved(e, startBy));
      continue;
    }
    const placed = arrow.elbowed ? rerouted(arrow, startBy, endBy, shifts, all) : aimedAnew(arrow, [start, end], next);
    next.set(arrow.id, placed);
    for (const word of words) next.set(word.id, newElementWith(word, onMiddle(word, drawnPoints(placed as Arrow))));
  }
  return all.map((e) => next.get(e.id) ?? e);
}

type Holders = [Element | undefined, Element | undefined];
type Next = ReadonlyMap<string, Element>;

/** A right-angle arrow keeps the sides it is at, as when a thing is dragged by hand. */
function rerouted(arrow: Arrow, startBy: Shift, endBy: Shift, shifts: ReadonlyMap<string, Shift>, all: Elements): Element {
  const [x, y] = arrow.points.at(-1)!;
  // New bindings also where nothing in them is new: by that Excalidraw sees that there is a way to find.
  const again = (binding: Arrow["startBinding"]) => binding && { ...binding };
  const to = {
    points: [startBy, [x + endBy[0], y + endBy[1]]],
    startBinding: again(arrow.startBinding),
    endBinding: again(arrow.endBinding),
  };
  // Everything that goes along, and not only what holds the arrow: that can be one part of a shape, and its way leads round them all.
  const places = all.flatMap((e) => {
    const by = !e.isDeleted && shifts.get(e.id);
    return by ? [[e, { x: e.x + by[0], y: e.y + by[1] }] as const] : [];
  });
  return meanwhile(places, () => routedAnyhow(arrow, all, to as unknown as Bindings));
}

/** Any other arrow is aimed anew at what holds it. */
function aimedAnew(arrow: Arrow, [start, end]: Holders, next: Next): Element {
  const held = (holder: Element | undefined): Held | undefined => holder && { on: next.get(holder.id) ?? holder, was: holder };
  return newElementWith(arrow, through(reaimed(arrow, { start: held(start), end: held(end) })) as never);
}
