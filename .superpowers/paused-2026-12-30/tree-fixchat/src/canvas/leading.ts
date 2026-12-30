// Arrows that lie through one of their own pieces: a new name or a new size has brought the two too close for a plain way, or a
// piece was moved across a stretch that stays at its place. Excalidraw leads those itself.
import type { El, Point } from "../pieces/bob.ts";
import { crossesItsPieces, onMiddle, overrun } from "../pieces/follow.ts";
import { newElementWith, type Editor } from "./editor.ts";
import { holdersOf, type Arrow, type Element, type Elements } from "./elements.ts";
import { meanwhile, routed, type Bindings } from "./linking.ts";

/**
 * The elements as the rules have changed them, but for each changed arrow that lies through one of its two pieces now: that goes
 * as Excalidraw leads it. It would be led that way at the next undo or drag anyhow.
 *
 * What Excalidraw is to go by must be on the canvas itself. A piece that was just given a name is another element than there,
 * until it goes in, and what is lent to that one Excalidraw does not see. So nobody can hand in the elements of before.
 */
export function ledAnew(editor: Pick<Editor, "getSceneElementsIncludingDeleted">, after: Elements): Elements {
  const before = editor.getSceneElementsIncludingDeleted();
  const was = new Map(before.map((e) => [e.id, e]));
  const over = new Set(overrun(before as readonly El[], after as readonly El[]).map((e) => e.id));
  const lost = after.filter((e): e is Arrow => e.type === "arrow" && was.get(e.id) !== e && (over.has(e.id) || crossesItsPieces(e as El, after as readonly El[])));
  return led(lost, before, after);
}

/** The same once Excalidraw has moved things on the canvas itself. `before` is what was there until then. Null when no arrow has lost its way by that. */
export function ledClear(editor: Pick<Editor, "getSceneElementsIncludingDeleted">, before: readonly El[]): Elements | null {
  const all = editor.getSceneElementsIncludingDeleted();
  const over = new Set(overrun(before, all as readonly El[]).map((e) => e.id));
  const next = led(all.filter((e): e is Arrow => over.has(e.id)), all, all);
  return next === all ? null : next;
}

/** The elements with these arrows, and their words, as Excalidraw leads them when no stretch of theirs has to stay. */
function led(lost: readonly Arrow[], before: Elements, after: Elements): Elements {
  const next = new Map(lost.flatMap((arrow) => {
    const way = wayOf(arrow, before, after);
    if (!way) return [];
    const points = way.points.map(([x, y]): Point => [way.x + x, way.y + y]);
    const words = after.filter((e) => e.type === "text" && e.containerId === arrow.id && !e.isDeleted);
    return [[arrow.id, newElementWith(arrow, way)], ...words.map((e) => [e.id, newElementWith(e, onMiddle(e, points))] as const)] as [string, Element][];
  }));
  return next.size ? after.map((e) => next.get(e.id) ?? e) : after;
}

type Way = Pick<Arrow, "x" | "y" | "width" | "height" | "points">;
/** Excalidraw goes by what is on the canvas. So the new places are lent to that for the moment. Null where it finds no way. */
function wayOf(arrow: Arrow, before: Elements, after: Elements): Way | null {
  const line = before.find((e): e is Arrow => e.id === arrow.id && e.type === "arrow");
  if (!line) return null;
  const lent = holdersOf(arrow).flatMap((id) => {
    const [old, now] = [before, after].map((all) => all.find((e) => e.id === id));
    return old && now ? [[old, { x: now.x, y: now.y, width: now.width, height: now.height }] as const] : [];
  });
  // Copies of the bindings: with the same ones and the same points Excalidraw takes it that nothing has changed.
  const change: Bindings = {
    points: [arrow.points[0]!, arrow.points.at(-1)!],
    startBinding: arrow.startBinding && { ...arrow.startBinding },
    endBinding: arrow.endBinding && { ...arrow.endBinding },
  };
  // No stretch stays at its place. Excalidraw would lead the arrow by those that it still finds on it.
  const free = { fixedSegments: null, startIsSpecial: null, endIsSpecial: null };
  try {
    const { x, y, width, height, points } = meanwhile([[line, { x: arrow.x, y: arrow.y, points: arrow.points, ...free }], ...lent], () => routed(line, before, change));
    return { x, y, width, height, points, ...free } as Way;
  } catch {
    return null;
  }
}
