// Arrows drawn by hand. Their ends belong on a piece's body, which stands for the piece, and just outside it.
import { OFF, facing, type Box, type El } from "./model.ts";

export type End = "start" | "end";
type Point = [number, number];

const isBody = (e: El | undefined): e is El => e?.customData?.bob?.role === "body";
/** Where an end of an arrow is, as a box without a size. */
const tip = (arrow: El, end: End) => {
  const [x, y] = arrow.points?.at(end === "start" ? 0 : -1) ?? [0, 0];
  return { x: arrow.x + x!, y: arrow.y + y!, width: 0, height: 0 };
};

/**
 * The arrow ends to move, and the body each belongs on: those on an icon or a caption, and those of ordinary arrows that
 * lie inside their body. Excalidraw 0.18.1 detaches the latter when the arrow is dragged along with its group.
 */
export function toBodies(all: El[]): { arrowId: string; end: End; bodyId: string }[] {
  const live = new Map(all.filter((e) => !e.isDeleted).map((e) => [e.id, e]));
  const bodyFor = (end: El["startBinding"]) => {
    const on = end && live.get(end.elementId);
    const bob = on ? on.customData?.bob : undefined;
    if (!on || (bob?.role !== "icon" && bob?.role !== "caption")) return null;
    for (const e of live.values()) {
      if (isBody(e) && e.customData!.bob!.owner === bob.owner && e.groupIds[0] === on.groupIds[0]) return e.id;
    }
    return null;
  };
  const inside = (arrow: El, end: End) => {
    const on = live.get((end === "start" ? arrow.startBinding : arrow.endBinding)?.elementId ?? "");
    if (arrow.elbowed || !arrow.points || !isBody(on)) return null;
    const { x, y } = tip(arrow, end);
    return x > on.x && x < on.x + on.width && y > on.y && y < on.y + on.height ? on.id : null;
  };
  const found: { arrowId: string; end: End; bodyId: string }[] = [];
  for (const e of live.values()) {
    if (e.type !== "arrow") continue;
    const [start, end] = [bodyFor(e.startBinding) ?? inside(e, "start"), bodyFor(e.endBinding) ?? inside(e, "end")];
    if (start) found.push({ arrowId: e.id, end: "start", bodyId: start });
    if (end) found.push({ arrowId: e.id, end: "end", bodyId: end });
  }
  return found;
}

/**
 * For a right-angle arrow just drawn by hand: a new `fixedPoint` for each end let go inside a piece, on the side that
 * faces the other end. Excalidraw puts such an end in the middle of the side that lies in its direction from the centre,
 * and that is the top for an icon, wherever the arrow comes from. An end off the middle was aimed there, and stays.
 */
export function toFacing(arrow: El, all: El[]): { start?: Point; end?: Point } {
  const found: { start?: Point; end?: Point } = {};
  if (!arrow.elbowed) return found;
  const bodyAt = (binding: El["startBinding"]) => all.find((e) => !e.isDeleted && e.id === binding?.elementId && isBody(e));
  const [from, to] = [bodyAt(arrow.startBinding), bodyAt(arrow.endBinding)];
  if (from && from === to) return found; // an arrow from a piece to itself would run straight through it
  const { across, forward } = facing(from ?? tip(arrow, "start"), to ?? tip(arrow, "end"));
  const middle = (binding: El["startBinding"]) => binding?.fixedPoint?.some((share) => Math.abs(share - 0.5) < 0.01);
  const on = (body: El, far: boolean): Point => {
    const off = OFF / (across ? body.width : body.height);
    const share = far ? 1 + off : -off;
    return across ? [share, 0.5] : [0.5, share];
  };
  if (from && middle(arrow.startBinding)) found.start = on(from, forward);
  if (to && middle(arrow.endBinding)) found.end = on(to, !forward);
  return found;
}

/**
 * An arrow with one end moved onto a body: its place, its points, and what Excalidraw 0.18.1 keeps of the binding. A
 * right-angle arrow keeps a `fixedPoint`, as shares of the body's size, and stays square. Any other arrow keeps `focus`
 * (0 is the centre) and `gap`.
 */
export function landOn(arrow: { x: number; y: number; points: readonly (readonly number[])[]; elbowed: boolean }, end: End, body: Omit<Box, "id">) {
  const points = arrow.points.map(([x, y]) => [arrow.x + x!, arrow.y + y!] as Point);
  if (end === "start") points.reverse();
  const last = points.length - 1;
  const [before, old] = [points[last - 1]!, points[last]!];
  const from: Point = [body.x, body.y];
  const size: Point = [body.width, body.height];
  const middle: Point = [body.x + body.width / 2, body.y + body.height / 2];

  if (arrow.elbowed) {
    // The axis the last piece runs along decides the side: left or right, or top or bottom.
    const along = Math.abs(old[0] - before[0]) >= Math.abs(old[1] - before[1]) ? 0 : 1;
    const across = 1 - along;
    const to: Point = [...middle];
    to[along] = before[along]! <= old[along]! ? from[along]! - OFF : from[along]! + size[along]! + OFF;
    points[last] = to;
    if (last > 1) before[across] = to[across]!;
    else if (before[across] !== to[across]) {
      const half = (before[along]! + to[along]!) / 2;
      const [leave, enter]: [Point, Point] = [[...before], [...to]];
      leave[along] = enter[along] = half;
      points.splice(1, 0, leave, enter);
    }
  } else {
    let [dx, dy] = [before[0] - middle[0], before[1] - middle[1]];
    // From the very centre there is no direction to take, and an end left inside would be moved again and again.
    if (!dx && !dy) dx = -1;
    const share = Math.min((size[0] / 2 + OFF) / Math.abs(dx), (size[1] / 2 + OFF) / Math.abs(dy));
    points[last] = [middle[0] + dx * share, middle[1] + dy * share];
  }

  const at = points[points.length - 1]!;
  if (end === "start") points.reverse();
  const [x, y] = points[0]!;
  const span = (axis: 0 | 1) => Math.max(...points.map((p) => p[axis])) - Math.min(...points.map((p) => p[axis]));
  return {
    x,
    y,
    width: span(0),
    height: span(1),
    points: points.map((p): Point => [p[0] - x, p[1] - y]),
    binding: arrow.elbowed
      ? { fixedPoint: [(at[0] - body.x) / body.width, (at[1] - body.y) / body.height] as Point, focus: 0, gap: 0 }
      : { focus: 0, gap: OFF },
  };
}
