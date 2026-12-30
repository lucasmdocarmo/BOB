// Arrows drawn by hand. Their ends belong on a piece's body, which stands for the piece, and just outside it.
import { bindingOf, drawnPoints, isNewer, roleOf, tip, type Bob, type Box, type El, type End, type Point } from "./bob.ts";
import { together } from "./nesting.ts";
import { figureOf } from "./piece.ts";

export type { End } from "./bob.ts";

/** The gap Excalidraw keeps between a right-angle arrow and what it is attached to. An end at any other distance is moved. */
export const OFF = 5;

/**
 * How much of the left and of the right side of something has places for arrows, from its top down. On a piece that is its icon, or its outline:
 * so arrows between pieces whose icons stand in a row are straight, however many lines their names have.
 */
export const sideOf = (on: El): number => (roleOf(on) === "body" ? figureOf(on).height : on.height);

/** Which sides of two boxes face each other: left and right (`across`) or top and bottom, and whether `to` comes second. */
export function facing(from: Omit<Box, "id">, to: Omit<Box, "id">): { across: boolean; forward: boolean } {
  const apartX = Math.max(to.x - from.x - from.width, from.x - to.x - to.width);
  const apartY = Math.max(to.y - from.y - from.height, from.y - to.y - to.height);
  const across = apartX >= apartY;
  return { across, forward: across ? to.x > from.x : to.y > from.y };
}

/** Points that lie nearer to each other than this are one place for the eye. */
const ONE_PLACE = 1;

/**
 * Whether nothing can be seen of a line or an arrow: all its points are in one place. Excalidraw 0.18.1 keeps such a one, after
 * two clicks on the same piece for example. One that joins two things has a meaning, and shows again when they lie apart, and
 * the words of one can be seen.
 */
export function leadsNowhere(e: El): boolean {
  if ((e.type !== "arrow" && e.type !== "line") || !e.points || isNewer(e)) return false;
  const [from, to] = [e.startBinding?.elementId, e.endBinding?.elementId];
  if ((from && to && from !== to) || e.boundElements?.some(({ type }) => type === "text")) return false;
  const [x = 0, y = 0] = e.points[0] ?? [];
  return e.points.every((point) => Math.hypot((point[0] ?? 0) - x, (point[1] ?? 0) - y) < ONE_PLACE);
}

/** The part of a piece or a group that an arrow belongs on, for the parts it may have caught instead. */
const BELONGS_ON: Partial<Record<Bob["role"], Bob["role"]>> = { icon: "body", caption: "body", tag: "group", title: "group" };

/**
 * The arrow ends to move, and the body each belongs on: those on an icon or a caption, and those of ordinary arrows that
 * lie inside their body. Excalidraw 0.18.1 detaches the latter when the arrow is dragged along with its group. An end on a
 * group's tag or title belongs on its rectangle in the same way.
 */
export function toBodies(all: readonly El[]): { arrowId: string; end: End; bodyId: string }[] {
  const live = new Map(all.filter((e) => !e.isDeleted).map((e) => [e.id, e]));

  const besides = (on: El): string | null => {
    const role = roleOf(on);
    const wanted = role && BELONGS_ON[role];
    if (!wanted) return null;
    for (const e of live.values()) if (roleOf(e) === wanted && together(e, on)) return e.id;
    return null;
  };
  const inside = (arrow: El, end: End, on: El): string | null => {
    if (arrow.elbowed || roleOf(on) !== "body") return null;
    const { x, y } = tip(arrow, end);
    return x > on.x && x < on.x + on.width && y > on.y && y < on.y + on.height ? on.id : null;
  };

  const found: { arrowId: string; end: End; bodyId: string }[] = [];
  for (const arrow of live.values()) {
    if (arrow.type !== "arrow" || !arrow.points || arrow.points.length < 2) continue; // one that leads nowhere cannot land
    for (const end of ["start", "end"] as const) {
      const on = live.get(bindingOf(arrow, end)?.elementId ?? "");
      const bodyId = on && (besides(on) ?? inside(arrow, end, on));
      if (bodyId) found.push({ arrowId: arrow.id, end, bodyId });
    }
  }
  return found;
}

/**
 * For a right-angle arrow that was just drawn, or an end of which was just dragged: a new `fixedPoint` for each end that is
 * not where it belongs. `lane` is the share along the side, for both ends: at the left and the right that of the icon.
 *
 * Let go in a piece, an end goes to the side that faces the other end. Excalidraw puts it in the middle of the side that lies
 * in its direction from the centre, and that is the top for an icon, wherever the arrow comes from. Let go beside a side, it
 * was aimed there, and stays at that side. Excalidraw takes an end beside the middle of a side to the middle as well, and
 * then only `letGo`, the place where the end was let go of, tells the two apart. Where another arrow between the same two
 * pieces ends already it takes the lane too: all that are let go of beside a name come to the same place, and would lie on
 * each other.
 *
 * On a group an end always stays at the side it is at: the inside of a group is a place of its own.
 */
export function toFacing(arrow: El, all: readonly El[], lane = 0.5, letGo: { [end in End]?: Point } = {}): { start?: Point; end?: Point } {
  if (!arrow.elbowed) return {};
  const headAt = (binding: El["startBinding"]) => all.find((e) => !e.isDeleted && e.id === binding?.elementId && !isNewer(e) && (roleOf(e) === "body" || roleOf(e) === "group"));
  const [from, to] = [headAt(arrow.startBinding), headAt(arrow.endBinding)];
  const seen = (head: El | undefined, end: End) => (head && roleOf(head) === "body" ? head : tip(arrow, end));
  const { across, forward } = facing(seen(from, "start"), seen(to, "end"));
  const areTwo = from !== to && [from, to].every((head) => head && roleOf(head) === "body");

  const place = (head: El | undefined, end: End): Point | undefined => {
    const [x, y] = bindingOf(arrow, end)?.fixedPoint ?? [];
    if (!head || x === undefined || y === undefined) return undefined;
    const isInMiddle = [x, y].some((share) => Math.abs(share - 0.5) < 0.01);
    const at = letGo[end];
    const isAimed = isBeside(head, at);
    // An arrow from a piece to itself would run straight through it.
    if (roleOf(head) === "group" || from === to || !isInMiddle || isAimed) {
      // On a piece the middle of the whole side is nobody's aim: it lies beside the lower half of the icon, or beside the name.
      const isTaken = isInMiddle && roleOf(head) === "body" && (x < 0 || x > 1);
      const aim: Point = [x, isTaken ? (at && isAimed ? at[1] - head.y : sideOf(head) / 2) / head.height : y];
      const right = besideOf(head, aim) ?? aim;
      if (areTwo && isTakenAt(right, head, from!.id, to!.id, all, arrow.id)) return right[0] < 0 || right[0] > 1 ? [right[0], (lane * sideOf(head)) / head.height] : [lane, right[1]];
      return right === aim && !isTaken ? undefined : right;
    }
    const off = OFF / (across ? head.width : head.height);
    const share = forward === (end === "start") ? 1 + off : -off;
    return across ? [share, (lane * sideOf(head)) / head.height] : [lane, share];
  };
  const [start, end] = [place(from, "start"), place(to, "end")];
  return { ...(start && { start }), ...(end && { end }) };
}

/** Whether a point lies outside a box or hardly inside. */
export const isBeside = (box: El, point: Point | undefined): boolean =>
  point !== undefined && Math.min(point[0] - box.x, box.x + box.width - point[0], point[1] - box.y, box.y + box.height - point[1]) < OFF;

/** Whether an arrow between `a` and `b` ends at this place of `on`, one of the two, or less than a pixel beside it. `but`: not this arrow. */
export const isTakenAt = ([x, y]: Point, on: El, a: string, b: string, all: readonly El[], but?: string): boolean =>
  all.some((other) => {
    if (other.type !== "arrow" || other.isDeleted || other.id === but) return false;
    const ends = [other.startBinding, other.endBinding];
    if (![a, b].every((id) => ends.some((each) => each?.elementId === id))) return false;
    return ends.some((end) => {
      const [atX = NaN, atY = NaN] = (end?.elementId === on.id && end.fixedPoint) || [];
      return Math.hypot((atX - x) * on.width, (atY - y) * on.height) < 1;
    });
  });

/** An end this near to the middle of an icon's side goes there, as Excalidraw does it for the middle of a whole side. */
const NEAR_MIDDLE = 5;

/**
 * OFF from the side that an end is at, as far along it. Excalidraw holds an end up to 32 off exactly where it was let go, and
 * after a quick hand where the pointer was one move before that; and what was let go of on the line, or a little past it, it
 * holds at 5 from there towards the middle. Nothing for an end that is right. Beside the name of a piece it goes up to the icon.
 */
export function besideOf(box: El, [x, y]: Point): Point | undefined {
  const { width, height } = box;
  // Outside a corner that is the side it is further from, and inside the nearest one.
  const isAcross = Math.max(-x, x - 1) * width >= Math.max(-y, y - 1) * height;
  // A round corner is no part of a side. Excalidraw makes it 32, and on something small a quarter of the shorter side.
  const corner = box.roundness ? Math.min(width, height, 128) / 4 : 0;
  const out = (share: number, size: number) => (share < 0.5 ? -OFF / size : 1 + OFF / size);
  const along = (share: number, size: number) => Math.min(1 - corner / size, Math.max(corner / size, share));
  const icon = sideOf(box) / height;
  const beside = (share: number) => (Math.abs(share - icon / 2) * height <= NEAR_MIDDLE ? icon / 2 : Math.min(icon, Math.max(0, share)));
  const right: Point = isAcross ? [out(x, width), roleOf(box) === "body" ? beside(y) : along(y, height)] : [along(x, width), out(y, height)];
  return Math.hypot((right[0] - x) * width, (right[1] - y) * height) < 0.01 ? undefined : right;
}

/**
 * An arrow with one end moved onto a body: its place, its points, and what Excalidraw 0.18.1 keeps of the binding. A
 * right-angle arrow keeps a `fixedPoint`, as shares of the body's size, and stays square. Any other arrow keeps `focus`
 * (0 is the centre) and `gap`. An arrow that was turned gets the points where they are drawn, and an angle of 0.
 */
export function landOn(arrow: { x: number; y: number; points: readonly (readonly number[])[]; angle?: number; elbowed?: boolean }, end: End, body: El) {
  // Worked out for an arrow that ends on the body: one that starts there is reversed, and back again at the end.
  const points = drawnPoints(arrow);
  if (end === "start") points.reverse();
  if (arrow.elbowed) landSquare(points, body);
  else landStraight(points, body);

  const at = points.at(-1)!;
  if (end === "start") points.reverse();
  const [x, y] = points[0]!;
  const span = (axis: 0 | 1) => Math.max(...points.map((p) => p[axis])) - Math.min(...points.map((p) => p[axis]));
  return {
    x,
    y,
    width: span(0),
    height: span(1),
    angle: 0,
    points: points.map((p): Point => [p[0] - x, p[1] - y]),
    binding: arrow.elbowed
      ? { fixedPoint: [(at[0] - body.x) / body.width, (at[1] - body.y) / body.height] as Point, focus: 0, gap: 0 }
      : { focus: 0, gap: OFF },
  };
}

/** Moves the last point to the middle of the side it comes from, and what leads to it, so that all corners stay square. */
function landSquare(points: Point[], body: El): void {
  const last = points.length - 1;
  const [before, old] = [points[last - 1]!, points[last]!];
  const from: Point = [body.x, body.y];
  const size: Point = [body.width, body.height];

  // The axis the last piece runs along decides the side: left or right, or top or bottom.
  const along = Math.abs(old[0] - before[0]) >= Math.abs(old[1] - before[1]) ? 0 : 1;
  const across = along === 0 ? 1 : 0;
  const to: Point = [from[0] + size[0] / 2, from[1] + sideOf(body) / 2];
  to[along] = before[along] <= old[along] ? from[along] - OFF : from[along] + size[along] + OFF;
  points[last] = to;

  if (last > 1) {
    before[across] = to[across];
  } else if (before[across] !== to[across]) {
    // One straight piece has no corner to move: it gets a step half way.
    const half = (before[along] + to[along]) / 2;
    const [leave, enter]: [Point, Point] = [[...before], [...to]];
    leave[along] = half;
    enter[along] = half;
    points.splice(1, 0, leave, enter);
  }
}

/** Moves the last point to just outside the body, on the way to its centre. */
function landStraight(points: Point[], body: Omit<Box, "id">): void {
  const last = points.length - 1;
  const before = points[last - 1]!;
  const middle: Point = [body.x + body.width / 2, body.y + body.height / 2];
  let [dx, dy] = [before[0] - middle[0], before[1] - middle[1]];
  // From the very centre there is no direction to take, and an end left inside would be moved again and again.
  if (!dx && !dy) dx = -1;
  const share = Math.min((body.width / 2 + OFF) / Math.abs(dx), (body.height / 2 + OFF) / Math.abs(dy));
  points[last] = [middle[0] + dx * share, middle[1] + dy * share];
}
