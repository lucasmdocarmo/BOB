// The ends of an ordinary arrow, a straight or a round one, when what they are attached to has moved. Excalidraw 0.18.1 finds
// the way of a right-angle arrow for whoever asks, and that of an ordinary one only while a pointer drags. This is its rule:
// after the next drag by hand the arrow lies where it lay before.
import { bindingOf, drawnPoints, turnedBack, type Binding, type Box, type El, type End, type Point } from "./bob.ts";

type Place = Omit<Box, "id">;

const middleOf = (on: El): Point => [on.x + on.width / 2, on.y + on.height / 2];
const minus = ([ax, ay]: Point, [bx, by]: Point): Point => [ax - bx, ay - by];
/** Where a point lies in the element as it was before it was turned, from its middle. */
function within(on: El, [x, y]: Point): Point {
  const back = turnedBack(on, { x, y });
  return minus([back.x, back.y], middleOf(on));
}
/** The other way round: from the middle of the element, as it was before it was turned, to the board. */
function outOf(on: El, [dx, dy]: Point): Point {
  const [x, y] = middleOf(on);
  const { x: left, y: top } = turnedBack({ ...on, angle: -(on.angle ?? 0) }, { x: x + dx, y: y + dy });
  return [left, top];
}

/** Where a point goes when `from` becomes `to`: outside it keeps its distance to the side, and between two sides its share. */
export function along([x, y]: Point, from: Place, to: Place): Point {
  const moved = (at: number, low: number, size: number, newLow: number, newSize: number) => {
    if (at <= low) return newLow + at - low;
    return at >= low + size ? newLow + newSize + at - low - size : newLow + ((at - low) / size) * newSize;
  };
  return [moved(x, from.x, from.width, to.x, to.width), moved(y, from.y, from.height, to.y, to.height)];
}

/**
 * What an end is aimed at, from the middle of what it goes to. Excalidraw keeps `focus`: 0 is the middle, 1 a corner, and in
 * between a corner of the same shape made smaller. Which one hangs on the side that is seen from `from`, and on the sign.
 */
function aimIn({ type, width, height }: El, focus: number, from: Point): Point {
  if (!focus) return [0, 0];
  const [w, h] = [(width / 2) * Math.abs(focus), (height / 2) * Math.abs(focus)];
  const corners: Point[] = type === "diamond" ? [[-w, 0], [0, -h], [w, 0], [0, h]] : [[-w, -h], [w, -h], [w, h], [-w, h]];
  const corner = (n: number) => corners[n % 4]!;
  /** More than 0 for a side that is seen from `from`. */
  const seen = (n: number) => {
    const [[ax, ay], [bx, by]] = [minus(from, corner(n)), minus(corner(n + 1), corner(n))];
    return ax * by - ay * bx;
  };
  const side = [0, 1, 2].find((n) => seen(n) > 0 && seen(focus > 0 ? n + 1 : n + 3) < 0) ?? 3;
  return corner(focus > 0 ? side + 1 : side);
}

/** Whether a point lies in an outline of this half size around the middle, one with straight sides. */
function isWithin(type: string, [w, h]: Point, [x, y]: Point): boolean {
  const [across, down] = [Math.abs(x) / w, Math.abs(y) / h];
  return type === "diamond" ? across + down <= 1 : Math.max(across, down) <= 1;
}

/** How far the sides are from an outline that Excalidraw draws around something at a gap: with round corners it moves them, with the corners, along the way from the middle to a corner. */
function offOf({ type, width, height, roundness }: El, gap: number): Point {
  if (!roundness || type === "ellipse" || type === "diamond") return [gap, gap];
  const [w, h] = [width / 2 + gap, height / 2 + gap];
  return [(gap * w) / Math.hypot(w, h), (gap * h) / Math.hypot(w, h)];
}
/** The gap with which Excalidraw leaves an end where it is, `off` away from a straight side: with its own the next change, or an undo, would bring it nearer. */
export function gapFor(at: Point, on: El, off: number): number {
  const [x, y] = within(on, at).map(Math.abs) as [number, number];
  const [beside, over] = [x - on.width / 2, y - on.height / 2];
  const corner = Math.min(on.width, on.height, 128) / 4;
  const side = beside > 0 && over <= -corner ? 0 : over > 0 && beside <= -corner ? 1 : null;
  if (side === null) return off;
  let gap = off;
  for (let n = 0; n < 20; n += 1) gap *= off / offOf(on, gap)[side];
  return gap;
}

/** At which share of the way from `from` to `to` the line meets an ellipse of this half size, at the nearer of the two places. */
function meetsRound([w, h]: Point, from: Point, to: Point): number | null {
  const way = minus(to, from);
  const [fx, fy, dx, dy] = [from[0] / w, from[1] / h, way[0] / w, way[1] / h];
  const [a, b, c] = [dx * dx + dy * dy, fx * dx + fy * dy, fx * fx + fy * fy - 1];
  const root = Math.sqrt(b * b - a * c);
  if (Number.isNaN(root)) return null;
  const [one, two] = [(-b + root) / a, (-b - root) / a];
  return Math.abs(two) < Math.abs(one) ? two : one;
}

/** The same for an outline with straight sides, from outside. Null when the way misses it. */
function meets(type: string, [w, h]: Point, from: Point, to: Point): number | null {
  const way = minus(to, from);
  // Between two pairs of parallel sides.
  const pairs: Point[] = type === "diamond" ? [[1 / w, 1 / h], [1 / w, -1 / h]] : [[1 / w, 0], [0, 1 / h]];
  let [enter, leave] = [0, Infinity];
  for (const [nx, ny] of pairs) {
    const [at, by] = [nx * from[0] + ny * from[1], nx * way[0] + ny * way[1]];
    if (Math.abs(by) < 1e-9) {
      if (Math.abs(at) > 1) return null;
      continue;
    }
    const [one, two] = [(-1 - at) / by, (1 - at) / by];
    enter = Math.max(enter, Math.min(one, two));
    leave = Math.min(leave, Math.max(one, two));
  }
  return enter <= leave ? enter : null;
}

/**
 * Where on the board an end lies that comes from `from`: beside the outline, on the way to what it is aimed at. Where `from` lies
 * in the outline already it is the very point that is aimed at, except on an ellipse: Excalidraw cuts that with the whole line, and
 * so finds a place on its outline behind `from` too. Null when `from` itself is aimed at, which gives no direction.
 */
export function aimed(from: Point, on: El, { focus = 0, gap = 0 }: Binding): Point | null {
  const start = within(on, from);
  const aim = aimIn(on, focus, start);
  const [across, down] = offOf(on, gap);
  const half: Point = [on.width / 2 + across, on.height / 2 + down];
  if (Math.hypot(...minus(aim, start)) < 1e-9) return null;
  const isRound = on.type === "ellipse";
  if (!isRound && isWithin(on.type, half, start)) return outOf(on, aim);
  const share = isRound ? meetsRound(half, start, aim) : meets(on.type, half, start, aim);
  return share === null ? null : outOf(on, [start[0] + (aim[0] - start[0]) * share, start[1] + (aim[1] - start[1]) * share]);
}

/** What an end is attached to as it is now, and the place that this had when the end was where the arrow has it. */
export type Held = { on: El; was: Place };

/** The points on the board of an ordinary arrow, one or both of whose ends are attached to what has another place or size now. */
export function reaimed(arrow: El, held: { [end in End]?: Held }): Point[] {
  const points = drawnPoints({ ...arrow, points: arrow.points ?? [] });
  const last = points.length - 1;
  const isShort = last === 1;
  /** Where an end is aimed at, seen from a place on the board. */
  const aimOf = (end: End, from: Point): Point => {
    const to = held[end];
    if (!to) return points[end === "start" ? 0 : last]!;
    return outOf(to.on, aimIn(to.on, bindingOf(arrow, end)?.focus ?? 0, within(to.on, from)));
  };
  let [start, end] = [held.start ? middleOf(held.start.on) : points[0]!, held.end ? middleOf(held.end.on) : points[last]!];
  // Without a corner in between each end is seen from the other, so the two find each other.
  if (isShort) for (let n = 0; n < 3; n += 1) [start, end] = [aimOf("start", end), aimOf("end", start)];

  const place = (which: End, old: Point, from: Point): Point => {
    const [to, binding] = [held[which], bindingOf(arrow, which)];
    if (!to || !binding) return old;
    return aimed(from, to.on, binding) ?? along(old, to.was, to.on);
  };
  if (!isShort) return [place("start", points[0]!, points[1]!), ...points.slice(1, -1), place("end", points[last]!, points[last - 1]!)];
  // Each from where the other one lies now, and not from what that is aimed at: between two things that nearly touch it can be
  // inside, and then the first is to be judged again. With some `focus` that goes back and forth, as Excalidraw's own rule does.
  let from = place("start", points[0]!, end);
  for (let turn = 0; ; turn += 1) {
    const to = place("end", points[last]!, from);
    const again = place("start", points[0]!, to);
    if (turn === TURNS || Math.hypot(...minus(again, from)) < 0.001) return [from, to];
    from = again;
  }
}
/** After so many turns two ends that find each other lie still. */
const TURNS = 30;
