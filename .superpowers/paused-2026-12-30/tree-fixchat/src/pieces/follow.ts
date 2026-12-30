// Arrows whose piece or group gets another size: their ends go along to the new edges, and nothing else about them changes
// without need.
import { along, reaimed, type Held } from "./aim.ts";
import { OFF, sideOf } from "./attach.ts";
import { drawnPoints, enclosing, isNewer, roleOf, type Binding, type Box, type El, type Point } from "./bob.ts";
import { thingsOn, type Thing } from "./reach.ts";

type Place = Omit<Box, "id">;
type Bent = { index: number; start: Point; end: Point };

/** Two places nearer than this are one, as they are for Excalidraw's own right-angle arrows. */
const ONE_PLACE = 1;
/** So far off an end a bend that was made by hand stays, which is room for an arrowhead. One that was nearer stays as near. */
const ROOM = 20;

/** The fields of an arrow that runs through these points of the board. */
export function through(points: readonly Point[]) {
  const [x, y] = points[0]!;
  const { width, height } = enclosing(points.map(([px, py]) => ({ x: px, y: py, width: 0, height: 0 })));
  return { x, y, width, height, angle: 0, points: points.map(([px, py]): Point => [px - x, py - y]) };
}

/** Where the words of an arrow stand that runs through these points: on the middle one, or on the middle of a stretch. */
export function onMiddle(words: Pick<Box, "width" | "height">, points: readonly Point[]): Pick<Box, "x" | "y"> {
  const half = (points.length - 1) / 2;
  const [[ax, ay], [bx, by]] = [points[Math.floor(half)]!, points[Math.ceil(half)]!];
  return { x: (ax + bx - words.width) / 2, y: (ay + by - words.height) / 2 };
}

/** The place on a way at this share of its length. */
export function shareOf(way: readonly Point[], share: number): Point {
  const lengths = way.slice(1).map(([x, y], n) => Math.hypot(x - way[n]![0], y - way[n]![1]));
  let left = share * lengths.reduce((sum, each) => sum + each, 0);
  for (const [n, length] of lengths.entries()) {
    const [[ax, ay], [bx, by]] = [way[n]!, way[n + 1]!];
    if (left <= length && length > 0) return [ax + ((bx - ax) * left) / length, ay + ((by - ay) * left) / length];
    left -= length;
  }
  return way[0]!;
}

/**
 * What changes on the arrows at a body, and on their words, when it goes from where it is to another box. An end at its left
 * or its right has its place along the icon, which stays where it is: `whole` is how far below the top an end is then that was
 * at the very bottom of the old side, and `side` how high the figure is then.
 */
export function followed(body: El, to: Place, whole: number, all: readonly El[], side = sideOf(body)): { id: string; set: Partial<El> }[] {
  return all.flatMap((arrow) => {
    if (arrow.type !== "arrow" || arrow.isDeleted || isNewer(arrow) || (arrow.points?.length ?? 0) < 2) return [];
    const [atStart, atEnd] = [arrow.startBinding?.elementId === body.id, arrow.endBinding?.elementId === body.id];
    if (!atStart && !atEnd) return [];
    const set = arrow.elbowed ? squareAt(arrow, body, to, { whole, side }, atStart, atEnd, all) : ordinaryAt(arrow, body, to, atStart, atEnd, all);
    const points = drawnPoints({ ...arrow, ...set });
    if (!points.flat().every(Number.isFinite)) return []; // damaged, and no worse than before
    const words = all.filter((e) => e.type === "text" && e.containerId === arrow.id && !e.isDeleted);
    return [{ id: arrow.id, set }, ...words.map((e) => ({ id: e.id, set: onMiddle(e, points) }))];
  });
}

// --- Right-angle arrows ----------------------------------------------------------------------------------------------

function squareAt(arrow: El, body: El, to: Place, { whole, side }: { whole: number; side: number }, atStart: boolean, atEnd: boolean, all: readonly El[]) {
  const was = drawnPoints({ ...arrow, points: arrow.points! });
  // Excalidraw goes by the shares it keeps, also where the arrow is not drawn that way yet.
  const placed = (binding: El["startBinding"], drawn: Point): Point => {
    const [x = (drawn[0] - body.x) / body.width, y = (drawn[1] - body.y) / body.height] = binding?.fixedPoint ?? [];
    const at = along([body.x + x * body.width, body.y + y * body.height], body, to);
    return x < 0 || x > 1 ? [at[0], to.y + Math.min(Math.max(y * whole, 0), side)] : at;
  };
  const start = atStart ? placed(arrow.startBinding, was[0]!) : was[0]!;
  const end = atEnd ? placed(arrow.endBinding, was.at(-1)!) : was.at(-1)!;

  const bent = arrow.fixedSegments ?? [];
  const kept = bent.length > 0 ? led(was, start, end, true) : null;
  const pieces = [to, ...bodiesOf(arrow, all).filter((e) => e.id !== body.id)];
  const points = kept ?? unlooped(was, led(cornersOf(was), start, end, false)!, pieces);
  const { points: local, ...place } = through(points);
  const held = (binding: El["startBinding"], [x, y]: Point): Binding => ({ ...binding!, fixedPoint: [(x - to.x) / to.width, (y - to.y) / to.height] });
  return {
    ...place,
    points: local,
    ...(atStart && { startBinding: held(arrow.startBinding, points[0]!) }),
    ...(atEnd && { endBinding: held(arrow.endBinding, points.at(-1)!) }),
    ...(bent.length > 0 && { fixedSegments: kept && bent.map((each): Bent => ({ ...each, start: local[each.index - 1]!, end: local[each.index]! })) }),
  };
}

/** The pieces that an arrow is attached to. */
const bodiesOf = ({ startBinding, endBinding }: El, all: readonly El[]): El[] =>
  all.filter((e) => !e.isDeleted && roleOf(e) === "body" && (e.id === startBinding?.elementId || e.id === endBinding?.elementId));

const liesThrough = (points: readonly Point[], { x, y, width, height }: Place): boolean =>
  points.slice(1).some(([bx, by], n) => {
    const [ax, ay] = points[n]!;
    const isIn = (a: number, b: number, low: number, size: number) => Math.max(a, b) > low && Math.min(a, b) < low + size;
    return isIn(ax, bx, x, width) && isIn(ay, by, y, height);
  });

/** Whether a right-angle arrow lies through a piece that it is attached to. For one with a stretch that stays where it was put there is `overrun`. */
export const crossesItsPieces = (arrow: El, all: readonly El[]): boolean =>
  arrow.type === "arrow" && arrow.elbowed === true && !arrow.fixedSegments?.length && (arrow.points?.length ?? 0) > 1 &&
  bodiesOf(arrow, all).some((body) => liesThrough(drawnPoints({ ...arrow, points: arrow.points! }), body));

/**
 * The arrows with a stretch that stays where it was put, by a hand or by BOB, and that lie through a thing they are attached to
 * since that was moved. One that lay through it before stays as it is, and so does one of which only the stretch has moved: a
 * hand wants it there. Between a thing and the end beside it counts as through it: only the head would show.
 */
export function overrun(before: readonly El[], after: readonly El[]): El[] {
  const was = new Map(before.map((e) => [e.id, e]));
  const isBent = (e: El | undefined): e is El => e?.type === "arrow" && !e.isDeleted && e.elbowed === true && (e.points?.length ?? 0) > 1;
  const bent = after.filter((e) => isBent(e) && e.fixedSegments?.length && isBent(was.get(e.id)));
  if (bent.length === 0) return [];
  const [then, now] = [thingsOn(before), thingsOn(after)];
  const lies = (arrow: El, things: readonly Thing[]) => {
    const points = drawnPoints({ ...arrow, points: arrow.points! });
    const on = [arrow.startBinding, arrow.endBinding].flatMap((binding) => things.find(({ holds }) => holds.some((e) => e.id === binding?.elementId))?.box ?? []);
    const near = OFF - 0.5; // the ends themselves are OFF from it, but for a hair
    const isThrough = on.some(({ x, y, width, height }) => liesThrough(points, { x: x - near, y: y - near, width: width + 2 * near, height: height + 2 * near }));
    return { isThrough, at: [...points[0]!, ...points.at(-1)!, ...on.flatMap(({ x, y, width, height }) => [x, y, width, height])] };
  };
  return bent.filter((arrow) => {
    const [old, is] = [lies(was.get(arrow.id)!, then), lies(arrow, now)];
    const isElsewhere = old.at.length !== is.at.length || old.at.some((n, k) => Math.abs(n - is.at[k]!) > 0.5);
    return is.isThrough && !old.isThrough && isElsewhere;
  });
}

/**
 * A way without the loop that it needed while its two ends had passed each other: now that the end lies ahead of the start again
 * one step is enough. The same for a loop through one of the two pieces, whatever it was for.
 */
function unlooped(was: readonly Point[], next: Point[], pieces: readonly Place[]): Point[] {
  const axis = axisOf(next);
  const [start, end] = [next[0]!, next.at(-1)!];
  const backwards = [...next].reverse();
  const wayOf = (points: readonly Point[]) => Math.sign((points.find((point) => Math.abs(point[axis] - points[0]![axis]) >= 0.01)?.[axis] ?? points[0]![axis]) - points[0]![axis]);
  const way = wayOf(next);
  if (axisOf(backwards) !== axis || wayOf(backwards) !== -way || (end[axis] - start[axis]) * way <= 0) return next;
  const wasAhead = (was.at(-1)![axis] - was[0]![axis]) * way > 0;
  return wasAhead && !pieces.some((piece) => liesThrough(next, piece)) ? next : stepped(start, end, axis);
}

/** The points of a way without those that are no corner. */
const cornersOf = (points: readonly Point[]): Point[] =>
  points.filter((point, n) => {
    const [before, after] = [points[n - 1], points[n + 1]];
    if (!before || !after) return true;
    return ![0, 1].some((axis) => Math.abs(before[axis]! - point[axis]!) < 0.01 && Math.abs(point[axis]! - after[axis]!) < 0.01);
  });

/** The axis along which a way leaves its first point: 0 from left to right, 1 up and down. */
function axisOf(points: readonly Point[]): 0 | 1 {
  const [x, y] = points[0]!;
  const [nx, ny] = points.find((point) => Math.hypot(point[0] - x, point[1] - y) >= 0.01) ?? [x, y];
  return Math.abs(nx - x) >= Math.abs(ny - y) ? 0 : 1;
}

/**
 * A way whose ends go to other places, with all its corners square: what lies in line with an end goes along with it. When
 * `isBent`, the other stretches stay where a hand has put them, but for one that a larger body has come up to: that goes along
 * to just outside. The answer is null when there is no place for it, because the other end is as near. Otherwise they go with the ends as Excalidraw leads them: what lies between the two
 * by the half of what both went, and what lies further out as far as the outer one.
 */
function led(was: readonly Point[], start: Point, end: Point, isBent: boolean): Point[] | null {
  const last = was.length - 1;
  const shifted = (at: number, axis: 0 | 1): number => {
    const [a, b, newA, newB] = [was[0]![axis], was[last]![axis], start[axis], end[axis]];
    if (isBent) return at;
    if (at <= Math.min(a, b)) return at + Math.min(newA, newB) - Math.min(a, b);
    if (at >= Math.max(a, b)) return at + Math.max(newA, newB) - Math.max(a, b);
    return at + (newA + newB - a - b) / 2;
  };
  const next = was.map(([x, y]): Point => [shifted(x, 0), shifted(y, 1)]);

  const backwards = [...was].reverse();
  const [leaves, enters] = [axisOf(was), axisOf(backwards)];
  /** How many points from this end on lie in line with it. */
  const inLine = (points: readonly Point[], axis: 0 | 1) => {
    const across = axis === 0 ? 1 : 0;
    const corner = points.findIndex((point) => Math.abs(point[across] - points[0]![across]) >= ONE_PLACE);
    return corner === -1 ? points.length : corner;
  };
  const [fromStart, fromEnd] = [inLine(was, leaves), inLine(backwards, enters)];
  // One stretch can be a hair aslant, where Excalidraw has left out a shorter one.
  if (fromStart > last || last === 1) return isBent ? null : stepped(start, end, leaves);

  for (let n = 0; n < fromStart; n += 1) next[n]![leaves === 0 ? 1 : 0] = start[leaves === 0 ? 1 : 0];
  for (let n = 0; n < fromEnd; n += 1) next[last - n]![enters === 0 ? 1 : 0] = end[enters === 0 ? 1 : 0];
  next[0] = [...start];
  next[last] = [...end];

  const [first, final] = [fromStart - 1, last - fromEnd + 1];
  const goesOn = (from: number, to: number, axis: 0 | 1) => (next[to]![axis] - next[from]![axis]) * (was[to]![axis] - was[from]![axis]) > 0;
  const isWhole = () => goesOn(0, first, leaves) && goesOn(last, final, enters);
  // A single step from one side to the facing one.
  const isStep = last === 3 && leaves === enters;
  if (isBent) {
    clear(was, next, 0, first, leaves);
    clear(was, next, last, final, enters);
    if (isStep && !isWhole()) next[1]![leaves] = next[2]![leaves] = (start[leaves] + end[leaves]) / 2;
    return isWhole() ? next : null;
  }
  const across = leaves === 0 ? 1 : 0;
  const isAhead = (end[leaves] - start[leaves]) * (was[last]![leaves] - was[0]![leaves]) > 0;
  // It has closed, or stands where the arrow cannot turn any more.
  return isStep && isAhead && (!isWhole() || Math.abs(start[across] - end[across]) < ONE_PLACE) ? stepped(start, end, leaves) : next;
}

/** Moves the stretch across, that begins at the point `bend`, away from an end that has come up to it or has gone past it. */
function clear(was: readonly Point[], next: readonly Point[], end: number, bend: number, axis: 0 | 1): void {
  const had = was[bend]![axis] - was[end]![axis];
  const nearest = next[end]![axis] + Math.sign(had) * Math.min(Math.abs(had), ROOM);
  if ((next[bend]![axis] - nearest) * had >= 0) return;
  const step = end < bend ? 1 : -1;
  for (let n = bend; was[n] && Math.abs(was[n]![axis] - was[bend]![axis]) < ONE_PLACE; n += step) next[n]![axis] = nearest;
}

/** From one place straight on to another, with a step half way when they are not in line. */
function stepped(start: Point, end: Point, axis: 0 | 1): Point[] {
  const across = axis === 0 ? 1 : 0;
  if (Math.abs(start[across] - end[across]) < ONE_PLACE) {
    const to: Point = [...end];
    to[across] = start[across];
    return [[...start], to];
  }
  const [leave, enter]: [Point, Point] = [[...start], [...end]];
  leave[axis] = enter[axis] = (start[axis] + end[axis]) / 2;
  return [[...start], leave, enter, [...end]];
}

// --- All other arrows ------------------------------------------------------------------------------------------------

function ordinaryAt(arrow: El, body: El, to: Place, atStart: boolean, atEnd: boolean, all: readonly El[]) {
  const points = drawnPoints({ ...arrow, points: arrow.points! });
  const isShort = points.length === 2;
  if (isShort && atStart && atEnd) return through(points.map((point) => along(point, body, to)));
  const held = (binding: El["startBinding"], isAt: boolean): Held | undefined => {
    if (isAt) return { on: { ...body, ...to }, was: body };
    // The two ends of a single stretch aim from each other. Excalidraw goes by that at its next undo, so it must be so before.
    const other = isShort && all.find((e) => e.id === binding?.elementId && !e.isDeleted);
    return other ? { on: other, was: other } : undefined;
  };
  return through(reaimed(arrow, { start: held(arrow.startBinding, atStart), end: held(arrow.endBinding, atEnd) }));
}
