// A whole solution comes at once: many pieces and many arrows. `waysOf` leads one arrow after the other, each round what is there
// by then, so an early one can take the only free way of a later one. Here all the new ones are weighed together, and where that
// is not enough the new pieces move a little. Nothing is drawn here, and nothing that stands on the board already changes.
import { OFF } from "./attach.ts";
import { boxOf, drawnPoints, isPlaced, roleOf, type Box, type El, type Point, type Shown } from "./bob.ts";
import { onMiddle } from "./follow.ts";
import { GROUP } from "./group.ts";
import type { Measure } from "./piece.ts";
import type { Step } from "./propose.ts";
import { boardOf, pairOf, waysOf } from "./proposed.ts";
import { isAround, joiningStraight, middleOf, portOf, sidesBetween, thingsOn, type Port, type Side, type Thing } from "./reach.ts";
import { CLEAR, FARTHEST, HEAD, LEAD, ONE_LINE, ROUND, gapOn, hasRoom, isMeeting, liesOn, reachOn, runsThrough, wayBetween, wordsOn, WORDS, type Over } from "./ways.ts";

type Place = Omit<Box, "id">;
type Axis = 0 | 1;

// --- What is in the way, and how bad that is ------------------------------------------------------------------------------

/** A line through a piece, and words that lie on something: nobody can read that. */
const HARD = 1e6;
/** Through one of its own two, which BOB's rules call wrong: only where there is no other way at all. */
const OWN = 1e7;
/** Two arrows that are one line for the eye. */
const ALONG = 3e5;
const CROSSING = 1e4;
/** Two that run side by side so close that the eye takes them for one. */
const BESIDE = { cost: 3e3, off: 14 };
/** Words that nearly touch a piece, a line or other words. */
const TIGHT = { cost: 6e3, off: 6 };
/** A step so small that it looks like a slip, and words that hide all of the stretch on which they stand. */
const KINK = { cost: 1500, off: 14 };
const HIDDEN = { cost: 800, shows: 20 };
/** A way that passes a piece closer than this seems to touch it, and lies on the heads of the arrows that end there. */
const NEAR = { cost: 1.2e4, off: 12 };
/** The heads of these reach so far. */
const HEADS = { cost: 2e3, off: 26 };
/** A way that leaves its piece on the side away from the other one, and comes back. */
const AWAY = 2500;
/** What is only less pretty: a corner, a way round, an end off the middle of its side, a stretch that BOB has to hold in place, and each px. */
const PLAIN = { corner: 40, round: 200, aside: 12, held: 15, px: 0.15 };

/** Where an arrow runs, with its words, the letters in the box of these, and the box around it all. */
type Line = { way: readonly Point[]; words: Place | null; letters: Place | null; around: Place };
/** A way that a new arrow can take, and what that costs by itself. */
type Way = Line & { over: Over; cost: number };

const isLevel = (side: Side): boolean => side === "left" || side === "right";
const grown = ({ x, y, width, height }: Place, by: number): Place => ({ x: x - by, y: y - by, width: width + 2 * by, height: height + 2 * by });
const lettersIn = (words: Place | null): Place | null => words && { ...words, y: words.y + LEAD, height: words.height - 2 * LEAD };

function boundsOf(way: readonly Point[], words: Place | null): Place {
  let left = words ? words.x : Infinity;
  let top = words ? words.y : Infinity;
  let right = words ? words.x + words.width : -Infinity;
  let bottom = words ? words.y + words.height : -Infinity;
  for (const at of way) {
    left = Math.min(left, at[0]);
    top = Math.min(top, at[1]);
    right = Math.max(right, at[0]);
    bottom = Math.max(bottom, at[1]);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** `runsThrough`, at once for the stretches that are level or upright. Thousands of them are tried. */
function isThrough(way: readonly Point[], box: Place, off = 0): boolean {
  const left = box.x - off;
  const top = box.y - off;
  const right = box.x + box.width + off;
  const bottom = box.y + box.height + off;
  for (let n = 1; n < way.length; n += 1) {
    const a = way[n - 1]!;
    const b = way[n]!;
    if (Math.max(a[0], b[0]) <= left || Math.min(a[0], b[0]) >= right || Math.max(a[1], b[1]) <= top || Math.min(a[1], b[1]) >= bottom) continue;
    if (a[0] === b[0] || a[1] === b[1] || runsThrough([a, b], box, off)) return true;
  }
  return false;
}

/** How often two ways cross. Where one only ends on the other they do not. */
function crossings(way: readonly Point[], other: readonly Point[]): number {
  const side = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let count = 0;
  for (let n = 1; n < way.length; n += 1) {
    const [a, b] = [way[n - 1]!, way[n]!];
    for (let k = 1; k < other.length; k += 1) {
      const [c, d] = [other[k - 1]!, other[k]!];
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) count += 1;
    }
  }
  return count;
}

/** What it costs that stretches of the two lie on each other, or run side by side closer than BESIDE.off. */
function besides(way: readonly Point[], other: readonly Point[]): number {
  let cost = 0;
  for (let n = 1; n < way.length; n += 1) {
    const [a, b] = [way[n - 1]!, way[n]!];
    for (let k = 1; k < other.length; k += 1) {
      const [c, d] = [other[k - 1]!, other[k]!];
      for (let axis = 0; axis < 2; axis += 1) {
        const across = 1 - axis;
        const off = Math.abs(a[across]! - c[across]!);
        if (off >= BESIDE.off || Math.abs(a[across]! - b[across]!) > 1 || Math.abs(c[across]! - d[across]!) > 1) continue;
        const shared = Math.min(Math.max(a[axis]!, b[axis]!), Math.max(c[axis]!, d[axis]!)) - Math.max(Math.min(a[axis]!, b[axis]!), Math.min(c[axis]!, d[axis]!));
        if (shared > (off < ONE_LINE ? ONE_LINE : BESIDE.off)) cost = Math.max(cost, off < ONE_LINE ? ALONG : BESIDE.cost);
      }
    }
  }
  // Those aslant are few: an arrow without right angles.
  return cost < ALONG && [way, other].some(isAslant) && liesOn(way, other) ? ALONG : cost;
}
const isAslant = (way: readonly Point[]): boolean => way.some(([x, y], n) => n > 0 && Math.abs(x - way[n - 1]![0]) > 1 && Math.abs(y - way[n - 1]![1]) > 1);

/** What two arrows cost by lying on each other or crossing. */
function between(one: Line, other: Line): number {
  const [{ off }, p, q] = [BESIDE, one.around, other.around];
  if (p.x - off >= q.x + q.width || q.x >= p.x + p.width + off || p.y - off >= q.y + q.height || q.y >= p.y + p.height + off) return 0;
  const [a, b] = [one.way, other.way];
  let cost = CROSSING * crossings(a, b) + besides(a, b);
  if (one.letters) cost += isThrough(b, one.letters) ? HARD : isThrough(b, one.letters, TIGHT.off) ? TIGHT.cost : 0;
  if (other.letters) cost += isThrough(a, other.letters) ? HARD : isThrough(a, other.letters, TIGHT.off) ? TIGHT.cost : 0;
  if (one.words && other.words) cost += isMeeting(one.words, other.words) ? HARD : isMeeting(grown(one.words, TIGHT.off), other.words) ? TIGHT.cost : 0;
  return cost;
}

// --- The ways that an arrow can take --------------------------------------------------------------------------------------

/** The places along a side at which an arrow can end, the best first. */
const SHARES = [0.5, 0.25, 0.75] as const;
/** So near to a corner of a piece an arrow that goes straight on may still end. */
const EDGE = 0.12;
/** Excalidraw 0.18.1 finds the way with a single corner only when both its stretches are at least so long. */
const CORNER = 48;
/** So far from a piece, or from the middle of its gap, a stretch can lie. */
const ROOM = 20;
/** So many ways of an arrow are weighed against those of the others. */
const MOST = 40;

/** Something at a place, with where arrows meet it. */
type Spot = { thing: Thing; ports: Readonly<Record<Side, Map<number, Port>>> };
const spotOf = (thing: Thing): Spot => ({ thing, ports: { left: new Map(), right: new Map(), top: new Map(), bottom: new Map() } });
function port({ thing, ports }: Spot, side: Side, share: number): Port {
  const known = ports[side].get(share);
  if (known) return known;
  const made = portOf(thing, side, share);
  ports[side].set(share, made);
  return made;
}
/** The share along a side at which this place is. */
function shareAt(spot: Spot, side: Side, at: number): number {
  const axis = isLevel(side) ? 1 : 0;
  const [first, last] = [port(spot, side, 0).at[axis], port(spot, side, 1).at[axis]];
  return (at - first) / (last - first);
}

/** The places on this axis from `low` to `high` that no box in the way covers, each as where it begins and ends. */
function gapsBetween(axis: Axis, low: number, high: number, boxes: readonly Place[]): [number, number][] {
  const gaps: [number, number][] = [];
  let from = low;
  for (const [first, last] of boxes.map((box) => reachOn(axis, box)).sort((a, b) => a[0] - b[0])) {
    if (first >= high) break;
    if (first > from) gaps.push([from, first]);
    from = Math.max(from, last);
  }
  if (from < high) gaps.push([from, high]);
  return gaps;
}

/** What an arrow is weighed with: its two things, its words, all else that stands there, and the borders of the groups. */
type Joint = { from: Spot; to: Spot; label: string; solid: readonly Place[]; rims: readonly (readonly Point[])[]; measure: Measure };
/** An arrow that is no wider than this has its words in lines of the same length as any other such one. */
const SAME = WORDS.most / WORDS.share;

function weighed({ from, to, label, solid, rims, measure }: Joint, over: Over, isHeld: boolean): Way {
  const { way, side, meets, shares } = over;
  const line = boundsOf(way, null);
  const size = wordsOn(label, measure, line.width <= SAME ? 0 : line.width);
  const words = size && { ...size, ...onMiddle(size, way) };
  const around = words ? boundsOf(way, words) : line;
  let cost = PLAIN.corner * (way.length - 2) + (side === meets ? PLAIN.round : 0) + (isHeld ? PLAIN.held : 0);
  for (const share of shares ?? []) if (Math.abs(share - 0.5) > 0.01) cost += PLAIN.aside;
  for (let n = 1; n < way.length; n += 1) {
    const length = Math.hypot(way[n]![0] - way[n - 1]![0], way[n]![1] - way[n - 1]![1]);
    cost += PLAIN.px * length;
    if (length < KINK.off && way.length > 2) cost += KINK.cost;
  }
  if (words) {
    // They stand on the middle of a stretch, or on a corner, and hide half of their size there of the stretches on both sides.
    const half = (way.length - 1) / 2;
    const isCorner = way.length % 2 === 1;
    const parts = isCorner ? [half, half + 1] : [Math.ceil(half)];
    const shows = parts.map((n) => {
      const [level, upright] = [Math.abs(way[n]![0] - way[n - 1]![0]), Math.abs(way[n]![1] - way[n - 1]![1])];
      return level > upright ? level - words.width / (isCorner ? 2 : 1) : upright - words.height / (isCorner ? 2 : 1);
    });
    if (Math.min(...shows) < HIDDEN.shows) cost += HIDDEN.cost;
  }
  // Its ends are OFF from its own two.
  for (const { thing: { box } } of [from, to]) {
    if (isThrough(way, box, OFF - 1)) cost += OWN;
    else if (words && isMeeting(words, box)) cost += HARD;
    else if (words && isMeeting(grown(words, TIGHT.off), box)) cost += TIGHT.cost;
  }
  if (side === meets && gapOn(isLevel(side) ? 0 : 1, from.thing.box, to.thing.box).gap >= 0) cost += AWAY;
  // An arrow may cross the border of a group, but on it, it looks like a part of the group.
  if (rims.some((rim) => besides(way, rim) > 0)) cost += BESIDE.cost;
  const made = { over, way, words, letters: lettersIn(words), around, cost };
  for (const box of solid) made.cost += blocked(made, box);
  return made;
}
/** Whether Excalidraw leads an arrow this way by itself. Where there is no room for a step it finds another one. */
function comesSo({ over: { isSquare, side, meets, way, out } }: Way, a: Place, b: Place): boolean {
  if (!isSquare || side === meets || out !== undefined) return true;
  const k = isLevel(side) ? 0 : 1;
  return way.length > 2 ? hasRoom(k, a, b) : gapOn(k, a, b).gap >= HEAD;
}

/** What it costs that this stands there. */
function blocked({ way, words, around }: Line, box: Place): number {
  const { off } = HEADS;
  if (around.x - off >= box.x + box.width || box.x >= around.x + around.width + off || around.y - off >= box.y + box.height || box.y >= around.y + around.height + off) return 0;
  const cost = !words ? 0 : isMeeting(words, box) ? HARD : isMeeting(grown(words, TIGHT.off), box) ? TIGHT.cost : 0;
  return cost + (isThrough(way, box) ? HARD : isThrough(way, box, NEAR.off) ? NEAR.cost : isThrough(way, box, HEADS.off) ? HEADS.cost : 0);
}

/** The way of an arrow without right angles, from the side of the one that faces the other. */
function straightWay(joint: Joint): Way {
  const { from: { thing: from }, to: { thing: to } } = joint;
  const { leaves: side, meets } = sidesBetween(from.box, to.box);
  const at = middleOf(to.box);
  const { start, end } = joiningStraight(from, side, to, at);
  return weighed(joint, { side, meets, at, isSquare: false, start, end, way: [start.at, end.at] }, false);
}

/** The ways with right angles from one thing to the other, those with the least in the way first. `plain` is how it goes by itself. */
function waysFor(joint: Joint, plain: readonly Way[]): Way[] {
  const { from, to, label, solid, measure } = joint;
  const [a, b] = [from.thing.box, to.thing.box];
  const at = middleOf(b);
  const found: Way[] = [...plain];
  /** `turn` is where the stretch between the first and the last corner lies. None for a way without one. */
  const take = (side: Side, meets: Side, shares: readonly [number, number], turn?: number, corner?: Point): Way => {
    const [start, end] = [port(from, side, shares[0]), port(to, meets, shares[1])];
    let way: readonly Point[];
    let isHeld = false;
    if (corner) way = [start.at, corner, end.at];
    else {
      way = wayBetween(start.at, end.at, side, meets, a, b);
      const k = isLevel(side) ? 0 : 1;
      if (turn !== undefined && way.length === 4) {
        isHeld = Math.abs(way[1]![k] - turn) > 1 || (side !== meets && !hasRoom(k, a, b));
        if (isHeld) way = [start.at, k ? [start.at[0], turn] : [turn, start.at[1]], k ? [end.at[0], turn] : [turn, end.at[1]], end.at];
      }
    }
    const made = weighed(joint, { side, meets, at, isSquare: true, start, end, way, shares }, isHeld);
    found.push(made);
    return made;
  };

  for (const k of [0, 1] as const) {
    const across = k ? 0 : 1;
    const [low, high]: [Side, Side] = k ? ["top", "bottom"] : ["left", "right"];
    const { gap, middle, forward } = gapOn(k, a, b);
    const [side, meets] = forward ? [high, low] : [low, high];
    const size = measure(label || " ", 16);
    /** What a stretch across would meet that leads from the one share to the other. */
    const inWay = (one: Side, other: Side, [s, e]: readonly [number, number]): Place[] => {
      const ends = [port(from, one, s).at[across], port(to, other, e).at[across]];
      const [first, last] = [Math.min(...ends) - 1, Math.max(...ends) + 1];
      return solid.filter((box) => reachOn(across, box)[0] < last && reachOn(across, box)[1] > first);
    };

    if (gap >= HEAD) {
      const seen = new Set<string>();
      const straight = (s: number, e: number): void => {
        const key = `${s.toFixed(2)} ${e.toFixed(2)}`;
        if (seen.has(key) || Math.min(s, e) < EDGE || Math.max(s, e) > 1 - EDGE) return;
        seen.add(key);
        take(side, meets, [s, e]);
      };
      for (const share of SHARES) {
        straight(share, shareAt(to, meets, port(from, side, share).at[across]));
        straight(shareAt(from, side, port(to, meets, share).at[across]), share);
      }
      const [first, last] = [middle - gap / 2, middle + gap / 2];
      if (gap >= 2 * ROOM - 2 * OFF) for (const s of SHARES) for (const e of SHARES) {
        if (Math.abs(port(from, side, s).at[across] - port(to, meets, e).at[across]) <= 1) continue;
        const turns = new Set([middle]);
        for (const [begins, ends] of gapsBetween(k, first, last, inWay(side, meets, [s, e]))) {
          const half = (ends - begins) / 2;
          turns.add(begins + half);
          if (half >= 2 * ROOM) for (const off of [-half / 2, half / 2]) turns.add(begins + half + off);
        }
        for (const turn of turns) if (Math.min(turn - first, last - turn) >= ROOM - OFF) take(side, meets, [s, e], turn);
      }
    }

    // Round both, below or above, or at the left or the right.
    for (const same of [low, high]) {
      const isFar = same === high;
      const edge = isFar ? Math.max(reachOn(k, a)[1], reachOn(k, b)[1]) : Math.min(reachOn(k, a)[0], reachOn(k, b)[0]);
      const sign = isFar ? 1 : -1;
      const half = size[k ? "height" : "width"] / 2;
      const round = (s: number, e: number): boolean => {
        const boxes = inWay(same, same, [s, e]);
        const gaps = isFar ? gapsBetween(k, edge, edge + FARTHEST, boxes) : gapsBetween(k, edge - FARTHEST, edge, boxes);
        const turns = new Set<number>();
        for (const [begins, ends] of gaps) {
          const near = isFar ? begins : ends;
          const wide = ends - begins;
          if (wide >= 2 * ROOM) turns.add(near + sign * Math.min(wide / 2, ROUND));
          if (wide >= 2 * half + 2 * CLEAR) turns.add(near + sign * (half + CLEAR));
        }
        return [...turns].map((turn) => take(same, same, [s, e], turn)).some(({ cost }) => cost < HARD);
      };
      // Where that is blocked from the middle of both, it is hardly free a little beside that.
      if (round(0.5, 0.5)) for (const s of SHARES) for (const e of SHARES) if (s !== 0.5 || e !== 0.5) round(s, e);
    }
  }

  // With a single corner, by the two pairs of sides that lie aslant.
  const [right, down] = [at[0] > a.x + a.width / 2, at[1] > a.y + a.height / 2];
  for (const isAcross of [true, false]) {
    const side: Side = isAcross ? (right ? "right" : "left") : down ? "bottom" : "top";
    const meets: Side = isAcross ? (down ? "top" : "bottom") : right ? "left" : "right";
    for (const s of SHARES) for (const e of SHARES) {
      const [start, end] = [port(from, side, s).at, port(to, meets, e).at];
      const [level, upright] = [(end[0] - start[0]) * (right ? 1 : -1), (end[1] - start[1]) * (down ? 1 : -1)];
      if (level >= CORNER && upright >= CORNER) take(side, meets, [s, e], undefined, isAcross ? [end[0], start[1]] : [start[0], end[1]]);
    }
  }
  return found.sort((one, other) => one.cost - other.cost).slice(0, MOST);
}

// --- All of them together -------------------------------------------------------------------------------------------------

/** So often all arrows are gone over again. It ends sooner, as soon as none finds a better way. */
const ROUNDS = 6;

type Chosen = { ways: Way[]; cost: number };
/** What a set of ways costs, with those that stand already. */
function costOf(ways: readonly Way[], old: readonly Line[]): number {
  let cost = 0;
  for (const [n, way] of ways.entries()) {
    cost += way.cost;
    for (const other of old) cost += between(way, other);
    for (let k = 0; k < n; k += 1) cost += between(way, ways[k]!);
  }
  return cost;
}

/** For each arrow the way that costs the least beside those of the others, gone over until nothing gets better. */
function settled(first: readonly Way[], choices: readonly (readonly Way[])[], old: readonly Line[]): Chosen {
  const ways = [...first];
  const alone = choices.map((all) => all.map((way) => old.reduce((sum, other) => sum + between(way, other), way.cost)));
  for (let round = 0; round < ROUNDS; round += 1) {
    let isBetter = false;
    for (const [n, all] of choices.entries()) {
      const sumOf = (way: Way, most: number, from: number): number => {
        let sum = from;
        for (let k = 0; k < ways.length && sum < most; k += 1) if (k !== n) sum += between(way, ways[k]!);
        return sum;
      };
      let least = sumOf(ways[n]!, Infinity, old.reduce((sum, other) => sum + between(ways[n]!, other), ways[n]!.cost));
      for (const [k, way] of all.entries()) {
        if (alone[n]![k]! >= least) continue;
        const cost = sumOf(way, least, alone[n]![k]!);
        if (cost < least - 1e-6) [ways[n], least, isBetter] = [way, cost, true];
      }
    }
    if (!isBetter) break;
  }
  return { ways, cost: costOf(ways, old) };
}

// --- Moving new pieces ----------------------------------------------------------------------------------------------------

/** A new piece moves by whole squares of Excalidraw's grid, so that those that stood in a row or a column can still do so. */
const SQUARE = 20;
/** So far, the nearest first. Less is too little to lead an arrow through. No piece goes further from its place than the last, not in several moves either. */
const FAR = [3, 6].map((squares) => squares * SQUARE);
/** Each px that something moves has to be worth it. */
const MOVED = 5;
/** So many moves are tried at most, fewer with many arrows, and so many are made. The learner waits for the marks meanwhile. */
const TRIES = 24;
const WORK = 288;
const MOVES = 6;

/** Where the new pieces are, and the ways that are best there. */
type State = { spots: ReadonlyMap<string, Spot>; joints: readonly Joint[]; choices: readonly (readonly Way[])[]; ways: readonly Way[]; cost: number };
/** By how much a new piece moves, by its key. */
type Move = { by: Point; key: string };

const shifted = (thing: Thing, [dx, dy]: Point): Thing => {
  const parts = thing.parts.map((e) => ({ ...e, x: e.x + dx, y: e.y + dy }));
  return { ...thing, box: { ...thing.box, x: thing.box.x + dx, y: thing.box.y + dy }, parts, holds: parts };
};
const isIn = (outer: Place, { x, y, width, height }: Place): boolean => x >= outer.x && y >= outer.y && x + width <= outer.x + outer.width && y + height <= outer.y + outer.height;
/** How much of the second lies in the first. */
const sharedBy = (a: Place, b: Place): number =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
const FRAMES = new Set(["frame", "magicframe"]);
const DRAWN = new Set(["freedraw", "line"]);
/** Whether a piece would come to lie on this, or over the border of a frame. Only a frame, and lines drawn round it, may lie around it as before. */
function comesOnto(e: El, was: Place, now: Place): boolean {
  const box = boxOf(e);
  if (!isMeeting(grown(now, NEAR.off), box)) return FRAMES.has(e.type) && isMeeting(was, box);
  if (FRAMES.has(e.type)) return !(isIn(box, was) && isIn(box, now));
  return !isMeeting(was, box) || (e.points !== undefined && isThrough(drawnPoints({ ...e, points: e.points }), now, NEAR.off));
}
const middleAt = (axis: Axis, { box }: Thing): number => middleOf(box)[axis];

/**
 * The steps with a way for each new arrow that is chosen together with all the others: through no piece, with no words on anything,
 * and across as few others as can be. Where it is so already they stay as they are.
 */
export function clearedOf(steps: readonly Step[], all: readonly El[], measured: Measure, isSquare = true, empty: Shown = "icon"): readonly Step[] {
  const wanted = steps.filter((step) => step.do === "connect");
  if (wanted.length === 0) return steps;
  const { board, measure: slow } = boardOf(steps, all, measured, empty);
  /** Each word is measured only once. */
  const sizes = new Map<string, ReturnType<Measure>>();
  const measure: Measure = (text, font) => {
    const size = sizes.get(text) ?? slow(text, font);
    sizes.set(text, size);
    return size;
  };
  const things = thingsOn(board);
  const groups = things.filter(({ isGroup }) => isGroup);
  const rims = groups.map(({ box: { x, y, width, height } }): Point[] => [[x, y], [x + width, y], [x + width, y + height], [x, y + height], [x, y]]);
  const plain = waysOf(steps, all, measured, isSquare, empty);
  const holder = (id: string) => things.find(({ parts, holds }) => holds.length > 0 && parts.some((part) => part.id === id));
  const joined = wanted.flatMap((step) => {
    const [over, from, to] = [plain.get(pairOf(step)), holder(step.from), holder(step.to)];
    return over && from && to ? [{ step, over, from: from.id, to: to.id }] : [];
  });

  const old: Line[] = board.flatMap((e) => {
    if (e.type !== "arrow" || !e.points) return [];
    const way = drawnPoints({ ...e, points: e.points });
    const text = board.find((each) => each.type === "text" && each.containerId === e.id && isPlaced(each));
    const words = text ? { ...boxOf(text), ...onMiddle(text, way) } : null;
    return [{ way, words, letters: lettersIn(words), around: boundsOf(way, words) }];
  });
  /** What else the learner has there. An arrow leads to none of these, so they are no things. */
  const drawn = all.filter((e) => !e.isDeleted && isPlaced(e) && !roleOf(e) && (FRAMES.has(e.type) || DRAWN.has(e.type)));
  const tags = board.filter((e) => roleOf(e) === "tag" && isPlaced(e)).map(boxOf);
  /** The ids of what is in the way of each arrow, wherever that is: not what lies around one of its two. */
  const others = joined.map(({ from, to }) => {
    const own = things.filter(({ id }) => id === from || id === to);
    return things.filter((thing) => !own.includes(thing) && !thing.isGroup && !own.some((each) => isAround(thing, each))).map(({ id }) => id);
  });
  const jointsOn = (spots: ReadonlyMap<string, Spot>): Joint[] =>
    joined.map(({ step: { label }, from, to }, n) => ({ from: spots.get(from)!, to: spots.get(to)!, label, solid: [...others[n]!.map((id) => spots.get(id)!.thing.box), ...tags], rims, measure }));
  /** One that lies in the other, or on it, is reached as ever. */
  const isApart = ({ from: { thing: a }, to: { thing: b } }: Joint): boolean => !isAround(a, b) && !isAround(b, a) && !isMeeting(a.box, b.box);

  const spots = new Map(things.map((thing) => [thing.id, spotOf(thing)]));
  const joints = jointsOn(spots);
  /** As they go by themselves, with the places of their ends: `linked` would look for a free one anew. */
  const first = joined.map(({ over }, n) => {
    const { from, to } = joints[n]!;
    const along = (side: Side): Axis => (isLevel(side) ? 1 : 0);
    const shares = [shareAt(from, over.side, over.start.at[along(over.side)]), shareAt(to, over.meets, over.end.at[along(over.meets)])] as const;
    return weighed(joints[n]!, over.isSquare && isApart(joints[n]!) ? { ...over, shares } : over, over.out !== undefined);
  });
  if (costOf(first, old) < CROSSING && first.every((way, n) => comesSo(way, joints[n]!.from.thing.box, joints[n]!.to.thing.box))) return steps;
  const choices = joints.map((joint, n) => (isApart(joint) ? waysFor(joint, [first[n]!]) : [first[n]!]));
  let best: State = { spots, joints, choices, ...settled(first, choices, old) };

  // --- The new pieces move where that helps.

  const added = new Set(steps.flatMap((step) => (step.do === "add" ? [step.key] : [])));
  /** Whether all lies as it did to each other: in the same groups, no two in another order, with room between them, and on no line that stands. */
  const isAllowed = (next: ReadonlyMap<string, Spot>, { key }: Move): boolean => {
    const [was, now] = [spots.get(key)!.thing, next.get(key)!.thing];
    if (Math.max(Math.abs(now.box.x - was.box.x), Math.abs(now.box.y - was.box.y)) > FAR.at(-1)!) return false;
    // What is in a group stays in it, and does not go further out where it sticks out already. Any other stays off it.
    if (groups.some((group) => (isAround(group, was) ? sharedBy(group.box, now.box) < sharedBy(group.box, was.box) - 1 : isMeeting(group.box, now.box)))) return false;
    if (tags.some((box) => isMeeting(box, now.box)) || old.some((way) => blocked(way, now.box) > 0) || drawn.some((e) => comesOnto(e, was.box, now.box))) return false;
    return things.every((thing) => {
      if (thing.id === key || thing.isGroup) return true;
      const other = next.get(thing.id)!.thing;
      if (isMeeting(grown(now.box, GROUP.pad - 1), other.box)) return false;
      return ([0, 1] as const).every((axis) => {
        const [before, after] = [middleAt(axis, thing) - middleAt(axis, was), middleAt(axis, other) - middleAt(axis, now)];
        return Math.abs(before) < SQUARE || (before > 0 ? after >= SQUARE : after <= -SQUARE);
      });
    });
  };

  /** What is best when it has moved. Only what that changes is looked for anew. */
  const after = (from: State, move: Move): State | null => {
    const next = new Map(from.spots);
    next.set(move.key, spotOf(shifted(from.spots.get(move.key)!.thing, move.by)));
    if (!isAllowed(next, move)) return null;
    const joints = jointsOn(next);
    const choices = joints.map((joint, n) => {
      const { from: one, to: other } = joined[n]!;
      if (!isApart(joint)) return from.choices[n]!;
      if (one === move.key || other === move.key) return waysFor(joint, isSquare ? [] : [straightWay(joint)]);
      if (!others[n]!.includes(move.key)) return from.choices[n]!;
      const [was, now] = [from.spots, next].map((all) => all.get(move.key)!.thing.box);
      return from.choices[n]!.map((way) => ({ ...way, cost: way.cost - blocked(way, was!) + blocked(way, now!) }));
    });
    const first = choices.map((all, n) => all[from.choices[n]!.indexOf(from.ways[n]!)] ?? all[0]!);
    const found = settled(first, choices, old);
    return { spots: next, joints, choices, ...found, cost: found.cost + farOf(next) };
  };
  /** What it costs that pieces are not where they were. */
  const farOf = (next: ReadonlyMap<string, Spot>): number => {
    let sum = 0;
    for (const key of added) sum += Math.abs(next.get(key)!.thing.box.x - spots.get(key)!.thing.box.x) + Math.abs(next.get(key)!.thing.box.y - spots.get(key)!.thing.box.y);
    return MOVED * sum;
  };

  /** The moves that could help: what lies in the way goes aside, or what is joined badly, the worst first. */
  const movesFrom = ({ spots: now, ways }: State): Move[] => {
    const worst = new Map<string, number>();
    const blame = (id: string, by: number) => added.has(id) && worst.set(id, (worst.get(id) ?? 0) + by);
    for (const [n, way] of ways.entries()) {
      const hits = ways.filter((other, k) => k !== n && between(way, other) >= CROSSING);
      if (way.cost < CROSSING && hits.length === 0 && !old.some((other) => between(way, other) >= CROSSING)) continue;
      const isHard = way.cost >= HARD ? 1 : 0;
      for (const id of [joined[n]!.from, joined[n]!.to]) blame(id, 1 + isHard);
      for (const id of others[n]!) if (blocked(way, now.get(id)!.thing.box) >= HARD) blame(id, 3);
    }
    const bad = [...worst].sort((a, b) => b[1] - a[1]).map(([id]) => id);
    const moves: Move[] = [];
    for (const key of bad) for (const far of FAR) for (const axis of [1, 0] as const) for (const sign of [1, -1]) moves.push({ by: axis ? [0, sign * far] : [sign * far, 0], key });
    return moves;
  };

  const most = Math.min(TRIES, Math.floor(WORK / joined.length));
  let tries = 0;
  for (let n = 0; n < MOVES && best.cost >= CROSSING && tries < most; n += 1) {
    let better: State | null = null;
    for (const move of movesFrom(best)) {
      if (tries >= most) break;
      const next = after(best, move);
      if (!next) continue;
      tries += 1;
      if (next.cost < (better ?? best).cost - (better ? 0 : BESIDE.cost)) better = next;
      // Good enough: on a crowded board the tries are better spent on the next piece.
      if (better && (better.cost < CROSSING || better.cost < best.cost - HARD / 2)) break;
    }
    if (!better) break;
    best = better;
  }

  const led = new Map(joined.map(({ step }, n) => [step, best.ways[n]!.over] as const));
  return steps.map((step) => {
    if (step.do === "connect") return led.has(step) ? { ...step, over: led.get(step)! } : step;
    if (step.do !== "add") return step;
    const [was, now] = [spots.get(step.key)?.thing.box, best.spots.get(step.key)?.thing.box];
    return was && now ? { ...step, x: step.x + now.x - was.x, y: step.y + now.y - was.y } : step;
  });
}

// --- While something is dragged -------------------------------------------------------------------------------------------

/** What was planned, what `clearedOf` made of it, and the board on which it did. */
export type Settled = { planned: readonly Step[]; steps: readonly Step[]; all: readonly El[] };

/**
 * The steps of a new plan as they were put in order last, for as long as the learner drags something: to weigh all again at each
 * move takes too long, and the marks would jump. A piece goes along with its place in the plan, and an arrow with what it joins.
 */
export function keptOf(last: Settled, planned: readonly Step[], all: readonly El[]): readonly Step[] {
  const [before, settled] = [last.planned, last.steps].map((steps) => new Map(steps.flatMap((step) => (step.do === "add" ? [[step.key, step] as const] : []))));
  const steps = planned.map((step): Step => {
    const [was, now] = step.do === "add" ? [before!.get(step.key), settled!.get(step.key)] : [];
    return step.do === "add" && was && now ? { ...step, x: step.x + now.x - was.x, y: step.y + now.y - was.y } : step;
  });
  const places = new Map(steps.flatMap((step) => (step.do === "add" ? [[step.key, step] as const] : [])));
  /** How far something has gone since then. Nothing for what was not there, or has another size now. */
  const gone = (id: string): Point | null => {
    const [was, now] = [settled!.get(id), places.get(id)];
    if (was && now) return was.label === now.label && was.entry === now.entry ? [now.x - was.x, now.y - was.y] : null;
    const [a, b] = [last.all, all].map((each) => each.find((e) => e.id === id && !e.isDeleted));
    return a && b && Math.abs(a.width - b.width) + Math.abs(a.height - b.height) < 1 ? [b.x - a.x, b.y - a.y] : null;
  };
  const led = new Map(last.steps.flatMap((step) => (step.do === "connect" && step.over ? [[pairOf(step), step] as const] : [])));
  return steps.map((step) => {
    const was = step.do === "connect" ? led.get(pairOf(step)) : undefined;
    if (step.do !== "connect" || !was?.over || was.label !== step.label) return step;
    const [from, to] = [gone(step.from), gone(step.to)];
    const over = from && to && reaching(was.over, from, to);
    return over ? { ...step, over } : step;
  });
}

/** The same way when its two ends have gone so far. Its middle stretch stays, unless both go alike. Null when it cannot be the same. */
function reaching(over: Over, from: Point, to: Point): Over | null {
  const by = ([x, y]: Point, [dx, dy]: Point): Point => [x + dx, y + dy];
  const [start, end] = [{ ...over.start, at: by(over.start.at, from) }, { ...over.end, at: by(over.end.at, to) }];
  const ends = { ...over, start, end, at: by(over.at, to) };
  const isAlike = from[0] === to[0] && from[1] === to[1];
  const { way } = over;
  if (isAlike) return { ...ends, way: way.map((at) => by(at, from)), ...(over.out !== undefined && { out: over.out + from[isLevel(over.side) ? 0 : 1] }) };
  if (!over.isSquare) return { ...ends, way: [start.at, end.at] };
  const [[x, y], [ex, ey], isAcross] = [start.at, end.at, isLevel(over.side)];
  if (way.length === 3) return { ...ends, way: [start.at, isAcross ? [ex, y] : [x, ey], end.at] };
  if (way.length !== 4) return null;
  const turn = way[1]![isAcross ? 0 : 1];
  return { ...ends, way: [start.at, isAcross ? [turn, y] : [x, turn], isAcross ? [turn, ey] : [ex, turn], end.at] };
}
