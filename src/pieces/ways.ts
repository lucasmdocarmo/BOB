// The way of an arrow that no hand draws: straight between two things while nothing stands there, and else round it. Nothing is
// drawn here: Excalidraw finds the same way, once the arrow has the sides that are chosen here.
import { OFF } from "./attach.ts";
import { boxOf, drawnPoints, isPlaced, roleOf, type Box, type El, type Point } from "./bob.ts";
import { onMiddle } from "./follow.ts";
import { lane } from "./lanes.ts";
import type { Measure } from "./piece.ts";
import { isAround, joining, joiningStraight, middleOf, sidesBetween, type Port, type Side, type Thing } from "./reach.ts";

type Place = Omit<Box, "id">;
type Size = Pick<Box, "width" | "height">;

/**
 * By which side an arrow leaves a thing and by which it enters another, where it is let go of, and where its ends and its way are
 * then. `out` is where the stretch lies that goes round both things, when that is further out than Excalidraw leads it. `shares` are
 * the places of its two ends along these sides, when they were chosen for a whole drawing: see clear.ts. Then BOB holds the way where Excalidraw would lead it another one.
 */
export type Over = { side: Side; meets: Side; at: Point; isSquare: boolean; start: Port; end: Port; way: readonly Point[]; out?: number; shares?: readonly [number, number] };

// --- Lines and boxes ----------------------------------------------------------------------------------------------------

/** Nearer to each other than this, two lines are one for the eye, and over so much of their length it can be seen. */
export const ONE_LINE = 2;
const SEEN = 8;

/** The stretches of a way, from corner to corner. */
const stretches = (way: readonly Point[]): [Point, Point][] => way.slice(1).map((to, n) => [way[n]!, to]);
const lengthOf = (way: readonly Point[]): number => stretches(way).reduce((sum, [a, b]) => sum + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);

/** Whether a way runs through a box, or nearer than `off` to it. Along the edge it does not. */
export function runsThrough(way: readonly Point[], { x, y, width, height }: Place, off = 0): boolean {
  const sides = [[x - off, x + width + off], [y - off, y + height + off]] as const;
  return stretches(way).some(([from, to]) => {
    // The part of the stretch that lies between the left and the right side, and between the upper and the lower one.
    let [first, last] = [0, 1];
    for (const k of [0, 1] as const) {
      const [low, high] = sides[k];
      const far = to[k] - from[k];
      if (Math.abs(far) < 1e-6) {
        if (from[k] <= low || from[k] >= high) return false;
        continue;
      }
      const [one, other] = [(low - from[k]) / far, (high - from[k]) / far];
      [first, last] = [Math.max(first, Math.min(one, other)), Math.min(last, Math.max(one, other))];
    }
    return first < last;
  });
}

/** Whether a part of one way lies on the other. Where they only cross it does not. */
export function liesOn(way: readonly Point[], other: readonly Point[]): boolean {
  return stretches(way).some(([a, b]) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length === 0) return false;
    const [dx, dy] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    /** How far along the stretch a point is, and how far beside it. */
    const from = ([x, y]: Point) => ({ along: (x - a[0]) * dx + (y - a[1]) * dy, off: Math.abs((x - a[0]) * dy - (y - a[1]) * dx) });
    return stretches(other).some((ends) => {
      const [c, d] = [from(ends[0]), from(ends[1])];
      return c.off < ONE_LINE && d.off < ONE_LINE && Math.min(length, Math.max(c.along, d.along)) - Math.max(0, Math.min(c.along, d.along)) > SEEN;
    });
  });
}

export const isMeeting = (a: Place, b: Place): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

// --- The words on an arrow -----------------------------------------------------------------------------------------------

/** The letters that BOB's pen has for them. Excalidraw 0.18.1 breaks them at eleven times that, on a wide arrow at this share of its width. */
export const WORDS = { font: 16, most: 176, share: 0.7 };

/** About how large these words get on an arrow that is so wide. Null for none. */
export function wordsOn(label: string, measure: Measure, across = 0): Size | null {
  if (!label) return null;
  const { width, height } = measure(label, WORDS.font);
  const most = Math.max(WORDS.most, WORDS.share * across);
  if (width <= most) return { width, height };
  // Counted in letters: to measure each line would take longer than all the rest.
  const letters = Math.floor((most * label.length) / width);
  let [lines, used] = [1, 0];
  for (const { length } of label.split(" ")) {
    if (used > 0 && used + 1 + length <= letters) used += 1 + length;
    else {
      if (used > 0) lines += 1;
      // A word that is longer than a line goes on in the next.
      lines += Math.ceil(length / letters) - 1;
      used = length % letters || letters;
    }
  }
  return { width: most, height: lines * height };
}
/** The box in which they stand on an arrow that has this way: around its middle. */
export function wordsAlong(label: string, measure: Measure, way: readonly Point[]): Place | null {
  const across = way.map(([x]) => x);
  const size = wordsOn(label, measure, Math.max(...across) - Math.min(...across));
  return size && { ...size, ...onMiddle(size, way) };
}

// --- The way ------------------------------------------------------------------------------------------------------------

/** How far beyond both things Excalidraw 0.18.1 leads an arrow that leaves and enters by the same side. */
export const ROUND = 40;
/** Where an end lies nearer than that to the other thing, it goes as far beyond the two ends instead, and takes each of them for a dot that reaches so far. */
const DOT = 2;
/** Between facing sides that lie less far apart it finds no way with a single step, and leads the arrow back and forth with six corners. */
const STEP = 50;
/** Nor a straight one for an arrow with a head between level things that lie less far apart: that becomes a loop through both. */
export const HEAD = 16;
/** So far from what they would lie on the words of an arrow stand that is led further out for them. */
export const CLEAR = 16;
/** And so far beyond the nearer of its two things at most: further out nobody would see what it joins. */
export const FARTHEST = 300;
/** The letters of a line of words stay this far within its box, above and below. */
export const LEAD = 2;

const isLevel = (side: Side): boolean => side === "left" || side === "right";
/** Whether a side is at the right or the lower end of its axis. */
const isFar = (side: Side): boolean => side === "right" || side === "bottom";

/** From where to where a box reaches on this axis. */
export const reachOn = (k: 0 | 1, { x, y, width, height }: Place) => (k ? ([y, y + height] as const) : ([x, x + width] as const));

/** The sides of a box that face another one, on this axis, and how far these two lie apart. Less than 0 when they do not. */
export function gapOn(k: 0 | 1, one: Place, other: Place): { gap: number; middle: number; forward: boolean } {
  const [a, b] = [reachOn(k, one), reachOn(k, other)];
  const forward = b[0] - a[1] >= a[0] - b[1];
  const [low, high] = forward ? [a[1], b[0]] : [b[1], a[0]];
  return { gap: high - low, middle: (low + high) / 2, forward };
}

/**
 * The way that Excalidraw finds for a right-angle arrow between these places: straight, with a step half way, or round both
 * things. `out`: where the stretch that goes round them lies instead.
 */
export function wayBetween(start: Point, end: Point, side: Side, meets: Side, from: Place, to: Place, out?: number): Point[] {
  const [k, across] = isLevel(side) ? ([0, 1] as const) : ([1, 0] as const);
  // A step of one pixel it leaves out.
  if (side !== meets && Math.abs(start[across] - end[across]) <= 1) return [start, end];
  const isBeside = (at: Point, box: Place) => ([0, 1] as const).every((axis) => at[axis] > reachOn(axis, box)[0] - ROUND && at[axis] < reachOn(axis, box)[1] + ROUND);
  const edges = isBeside(start, to) || isBeside(end, from) ? [start, end].flatMap((at) => [at[k] - DOT, at[k] + DOT]) : [...reachOn(k, from), ...reachOn(k, to)];
  const beyond = isFar(side) ? Math.max(...edges) + ROUND : Math.min(...edges) - ROUND;
  const turn = side === meets ? (out ?? beyond) : gapOn(k, from, to).middle;
  const corner = (at: Point): Point => (isLevel(side) ? [turn, at[1]] : [at[0], turn]);
  return [start, corner(start), corner(end), end];
}
/** Whether two things leave room on this axis for a step between their facing sides. Those that lie wholly aslant need more. */
export const hasRoom = (k: 0 | 1, from: Place, to: Place): boolean => gapOn(k, from, to).gap >= (gapOn(k ? 0 : 1, from, to).gap >= ROUND ? 2 * ROUND : STEP);

/** The other pairs of sides by which an arrow can go from one thing to another, the best first: in a row round below or above, in a column at the right or the left. */
function pairsRound(from: Thing, to: Thing): [Side, Side][] {
  const isRow = isLevel(sidesBetween(from.box, to.box).leaves);
  const [low, high]: [Side, Side] = isRow ? ["bottom", "top"] : ["right", "left"];
  const other = isRow ? 1 : 0;
  // Two that lie aslant have two more sides that face each other.
  const aslant: [Side, Side] = gapOn(other, from.box, to.box).forward ? [low, high] : [high, low];
  return [...(hasRoom(other, from.box, to.box) ? [aslant] : []), [low, low], [high, high]];
}

const holderOf = (arrow: El, end: "startBinding" | "endBinding", things: readonly Thing[]): Thing | undefined => things.find(({ holds }) => holds.some((e) => e.id === arrow[end]?.elementId));

/**
 * How an arrow goes from one thing to another when no hand draws it: by the sides that face each other, and where something is
 * in its way there, by the first others that are free. Where none are, it takes those with the least in the way. In the way are
 * things, the words on arrows and the names of groups, for the arrow and for its own words, which its two ends must leave room
 * for too; and then other arrows on which it or its words would lie. What it only passes too near to counts for less than that.
 * Where its words are all that hinders it, it goes round further out. `isSquare`: the pen draws right angles. Without them an
 * arrow goes straight across, or gets them all the same: it could not go round anything.
 *
 * `all` is the board, and `things` what is on it. Only what lies around one of the two is never in the way.
 */
export function over(from: Thing, to: Thing, things: readonly Thing[], all: readonly El[], label: string, measure: Measure, isSquare = true): Over {
  const at = middleOf(to.box);
  const arePieces = [from, to].every(({ parts: [e] }) => e !== undefined && roleOf(e) === "body");
  const share = arePieces ? lane("", from.id, to.id, all) : undefined;
  const square = ([side, meets]: [Side, Side]): Over => {
    const { start, end } = joining(from, side, to, at, share, all, meets);
    return { side, meets, at, isSquare: true, start, end, way: wayBetween(start.at, end.at, side, meets, from.box, to.box) };
  };
  const direct = ([side, meets]: [Side, Side]): Over => {
    const { start, end } = joiningStraight(from, side, to, at);
    return { side, meets, at, isSquare: false, start, end, way: [start.at, end.at] };
  };
  const { leaves, meets } = sidesBetween(from.box, to.box);
  const straight = isSquare ? square([leaves, meets]) : direct([leaves, meets]);
  // One of the two lies in the other, or they lie on each other: there is nothing to go round.
  if (isAround(from, to) || isAround(to, from) || isMeeting(from.box, to.box)) return straight;

  const solid = things.filter((thing) => thing.id !== from.id && thing.id !== to.id && !thing.isGroup && !isAround(thing, from) && !isAround(thing, to)).map(({ box }) => box);
  const ways: Point[][] = [];
  /** The words on an arrow between the same two. This one has the lane beside that, and may pass close to them. */
  const beside: Place[] = [];
  const arrows = new Map(all.flatMap((e) => (e.type === "arrow" && !e.isDeleted && e.points ? [[e.id, e] as const] : [])));
  for (const e of arrows.values()) ways.push(drawnPoints({ ...e, points: e.points! }));
  for (const e of all) {
    if (e.isDeleted || !isPlaced(e)) continue;
    if (roleOf(e) === "tag") solid.push(boxOf(e));
    const on = e.type === "text" ? arrows.get(e.containerId ?? "") : undefined;
    if (!on) continue;
    const ends = (["startBinding", "endBinding"] as const).map((end) => holderOf(on, end, [from, to]));
    (ends.includes(from) && ends.includes(to) ? beside : solid).push(boxOf(e));
  }

  /** How much is in the way: things first, then arrows, and then what is only near. */
  const costOf = ({ way, side, isSquare: hasCorners }: Over): number => {
    const own = wordsAlong(label, measure, way);
    const isUnder = (box: Place) => own !== null && isMeeting(own, box);
    const letters = ({ y, height, ...line }: Place): Place => ({ ...line, y: y + LEAD, height: height - 2 * LEAD });
    let things = beside.filter((box) => isUnder(box) || runsThrough(way, letters(box))).length + [from.box, to.box].filter(isUnder).length;
    let near = 0;
    for (const box of solid) {
      if (!isUnder(box) && !runsThrough(way, box, OFF)) continue;
      if (isUnder(box) || runsThrough(way, box)) things += 1;
      else near += 1;
    }
    // Only the first way can be without the room that it needs.
    const k = isLevel(side) ? 0 : 1;
    const isTight = hasCorners && side === leaves && !(way.length > 2 ? hasRoom(k, from.box, to.box) : gapOn(k, from.box, to.box).gap >= HEAD);
    const along = ways.filter((other) => liesOn(way, other) || (own && runsThrough(other, own))).length;
    return 1e6 * (things + (isTight ? 1 : 0)) + 1000 * along + near;
  };
  let best = straight;
  let least = costOf(best);
  /** Takes this way when less is in it than in the best so far. */
  const weigh = (next: Over): void => {
    const cost = costOf(next);
    if (cost < least) [best, least] = [next, cost];
  };
  const round: Over[] = [];
  for (const pair of pairsRound(from, to)) {
    if (least === 0) return best;
    const next = square(pair);
    if (next.side === next.meets) round.push(next);
    weigh(next);
  }
  if (least === 0) return best;

  /** The same way round, but so far out that its words lie on nothing. Undefined when they do already, or when that is too far or takes too many tries. */
  const further = (plain: Over): Over | undefined => {
    const { side, meets, start, end } = plain;
    const [k, size] = isLevel(side) ? ([0, "width"] as const) : ([1, "height"] as const);
    let next = plain;
    // Further out there can be something else, and the words of a wider arrow have longer lines.
    for (let tries = 0; tries < 4; tries += 1) {
      const own = wordsAlong(label, measure, next.way);
      if (!own) return undefined;
      const edges = [
        ...[from.box, to.box, ...beside, ...solid].filter((box) => isMeeting(own, box)).flatMap((box) => reachOn(k, box)),
        ...ways.filter((other) => runsThrough(other, own)).flatMap(stretches).filter((each) => runsThrough(each, own)).flatMap((ends) => ends.map((at) => at[k])),
      ];
      if (edges.length === 0) return next === plain ? undefined : next;
      const room = CLEAR + own[size] / 2;
      const out = isFar(side) ? Math.max(...edges) + room : Math.min(...edges) - room;
      const beyond = [from.box, to.box].map((box) => Math.abs(out - reachOn(k, box)[isFar(side) ? 1 : 0]));
      if (Math.min(...beyond) > FARTHEST) return undefined;
      next = { ...plain, out, way: wayBetween(start.at, end.at, side, meets, from.box, to.box, out) };
    }
    return undefined;
  };
  const wider = round.flatMap((way) => further(way) ?? []);
  for (const next of wider.sort((a, b) => lengthOf(a.way) - lengthOf(b.way))) weigh(next);
  return best;
}
