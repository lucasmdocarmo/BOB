// The arrow buttons on the four sides of a thing: which thing has them, where they lie, and where an arrow that one of them
// makes begins and ends. A thing is what the learner sees as one: a piece, a group, a shape from the palette, a drawn shape,
// a picture or free words.
import { OFF, besideOf, facing, isBeside, isTakenAt, sideOf } from "./attach.ts";
import { bindingOf, bobOf, boxOf, drawnPoints, enclosing, isNewer, isPlaced, roleOf, tip, turnedBack, type Box, type El, type End, type Point } from "./bob.ts";
import { withoutComments } from "./comment.ts";
import { boxOnScreen } from "./overlay.ts";
import type { Selected } from "./select.ts";
import { SHAPES } from "./shapes.ts";

export type Side = "top" | "right" | "bottom" | "left";
type Place = Omit<Box, "id">;
/** A box, and by how much it is turned round its middle. */
export type Turned = Place & { angle: number };

/** Something on the board that no button may cover, and how far it reaches on the screen. */
export type Mark = { at: Point; reach: number };

export type Thing = {
  /** The id of a piece's body, of a group's rectangle, of the only element, or of the first part of a shape. */
  id: string;
  /** What it covers on the board. */
  box: Place;
  /** The elements that make it up. Of a piece and a group only the one that stands for it. */
  parts: readonly El[];
  /** Those of them that Excalidraw attaches an arrow to. None: the thing only takes its place. */
  holds: readonly El[];
  isGroup: boolean;
  /** What it is called, for a screen reader. */
  name: string;
};

/** A button's size and its distance from the thing, on the screen: outside the frame, and the grips that reach 12 beyond a group. */
export const SIZE = 20;
export const OUT = 16;
/** How far the ring reaches that marks a loose end, and the mark at any other place of an arrow that can be taken hold of. */
const RING = 7;
const HOLD = 5;
/** How far Excalidraw 0.18.1 draws the frame around a line with bends from it, and how far above that lies what turns it. */
const FRAME = 12;
const TURN = 28;
/** Shorter stretches than this have no mark in their middle: of a right-angle arrow, and of any other. */
const SHORT = { square: 5, other: 40 };
/** What is smaller than this both ways on the screen has no buttons. */
const SMALLEST = 24;
const WAYS: readonly (readonly [Side, Point])[] = [["top", [0, -1]], ["right", [1, 0]], ["bottom", [0, 1]], ["left", [-1, 0]]];
const wayOf = (side: Side): Point => WAYS.find(([each]) => each === side)![1];

// --- The things on a board -------------------------------------------------------------------------------------------

/** What Excalidraw attaches an arrow to, and what the learner calls it. */
const HOLDS: Readonly<Record<string, string>> = { rectangle: "the rectangle", diamond: "the diamond", ellipse: "the ellipse", image: "the picture", text: "the text" };
/** A group is locked by BOB alone, while the learner has the eraser in hand. */
const isLocked = (e: El): boolean => e.locked === true && roleOf(e) !== "group";
const canHold = (e: El): boolean => Object.hasOwn(HOLDS, e.type) && e.width > 0 && e.height > 0 && !isLocked(e) && !isNewer(e);

/** The parts of a shape from the palette are one thing while Excalidraw has them in one group. A copy has another group. */
const shapeOf = (e: El): string | undefined => {
  const bob = bobOf(e);
  return bob?.role === "shape" && e.groupIds.length > 0 ? `${bob.owner} ${e.groupIds[0]}` : undefined;
};
/** The parts of a piece and a group beside the one that stands for them. */
const BESIDES: ReadonlySet<string | undefined> = new Set(["icon", "caption", "tag", "title"]);

function nameOf(e: El): string {
  const bob = bobOf(e);
  if (bob && "label" in bob) return bob.label;
  const shape = bob?.role === "shape" && e.groupIds.length > 0 && SHAPES.find(({ id }) => id === bob.shape);
  return shape ? `the ${shape.name.toLowerCase()}` : (HOLDS[e.type] ?? "the shape");
}

/** The things on a board, from the back to the front. */
export function thingsOn(all: readonly El[]): Thing[] {
  const found = new Map<string, El[]>();
  for (const e of withoutComments(all)) {
    if (e.isDeleted || !isPlaced(e) || BESIDES.has(roleOf(e)) || (e.type === "text" && e.containerId)) continue;
    const shape = shapeOf(e);
    if (shape === undefined && !Object.hasOwn(HOLDS, e.type)) continue;
    const parts = found.get(shape ?? e.id) ?? [];
    found.set(shape ?? e.id, [...parts, e]);
  }
  return [...found.values()].map((parts) => {
    const first = parts[0]!;
    return { id: first.id, box: enclosing(parts.map(boxOf)), parts, holds: parts.filter(canHold), isGroup: roleOf(first) === "group", name: nameOf(first) };
  });
}

/** Where a thing lies, by any one of its elements. An arrow is none of the things, and lies where it is drawn. Null when it is not on the board. */
export function placeOf(id: string, all: readonly El[]): Place | null {
  const e = all.find((each) => !each.isDeleted && each.id === id);
  if (!e) return null;
  return thingsOn(all).find(({ parts }) => parts.some((part) => part.id === id))?.box ?? boxOf(e);
}

/** How much of the height of a thing its left and right side have places for arrows along: of a piece its icon, of anything else all of it. */
const sideIn = (parts: readonly El[], height: number): number => (parts.length === 1 && roleOf(parts[0]!) === "body" ? sideOf(parts[0]!) : height);

export const middleOf = ({ x, y, width, height }: Place): Point => [x + width / 2, y + height / 2];
const isIn = ({ x, y, width, height }: Place, [px, py]: Point, more = 0): boolean =>
  px >= x - more && px <= x + width + more && py >= y - more && py <= y + height + more;
const areaOf = ({ width, height }: Place): number => width * height;

/** Whether a point is in a thing as it is drawn. A shape of several parts counts as its box. */
export function isOver({ box, parts }: Pick<Thing, "box" | "parts">, at: Point): boolean {
  if (!isIn(box, at)) return false;
  const [e, ...more] = parts;
  if (!e || more.length > 0) return true;
  const { x, y } = turnedBack(e, { x: at[0], y: at[1] });
  const [mx, my] = middleOf(e);
  const [across, down] = [Math.abs(x - mx) / (e.width / 2), Math.abs(y - my) / (e.height / 2)];
  if (e.type === "ellipse") return Math.hypot(across, down) <= 1;
  return e.type === "diamond" ? across + down <= 1 : Math.max(across, down) <= 1;
}

/** Whether nothing shows through a thing. Through a group everything that it holds does. */
const isFilled = ({ isGroup, parts }: Thing): boolean =>
  !isGroup && parts.some((e) => roleOf(e) === "body" || e.type === "image" || (e.type !== "text" && (e.backgroundColor ?? "transparent") !== "transparent"));

/** The innermost thing at a place on the board. */
export function thingAt(things: readonly Thing[], at: Point): Thing | undefined {
  const there: Thing[] = [];
  for (const thing of [...things].reverse()) {
    if (!isOver(thing, at)) continue;
    there.push(thing);
    if (isFilled(thing)) break;
  }
  return there.sort((a, b) => areaOf(a.box) - areaOf(b.box))[0];
}

/** Whether one thing lies around another: a group around what has its middle in it, anything else only around the whole of it. */
export function isAround(outer: Thing, inner: Thing): boolean {
  if (outer === inner || areaOf(outer.box) <= areaOf(inner.box)) return false;
  const { x, y, width, height } = inner.box;
  return outer.isGroup ? isIn(outer.box, middleOf(inner.box)) : isIn(outer.box, [x, y]) && isIn(outer.box, [x + width, y + height]);
}

// --- Which thing has the buttons -------------------------------------------------------------------------------------

/**
 * The thing whose buttons the pointer is at: the one under it, or the one that it has just left for a button. `was` is that
 * thing, and `far` how far its buttons reach. What lies around it does not take over there, and what lies beside it does.
 */
export function followed(things: readonly Thing[], at: Point, was: Thing | undefined, far: number): Thing | undefined {
  const now = thingAt(things, at);
  return was && isIn(was.box, at, far) && (!now || isAround(now, was)) ? was : now;
}

/** The one thing that is selected, with nothing beside it. `all` says what the words among the ids are written in. */
export function selectedThing(selected: Selected, ids: ReadonlySet<string>, things: readonly Thing[], all: readonly El[]): Thing | undefined {
  if ("box" in selected) return things.find(({ id }) => id === selected.box.id);
  if (selected.what !== "other") return undefined;
  const live = all.filter((e) => !e.isDeleted && ids.has(e.id));
  const alone = things.find(({ parts }) => parts.some((e) => ids.has(e.id)));
  const its = new Set(alone?.parts.map((e) => e.id));
  return live.every((e) => its.has(e.id) || its.has(e.containerId ?? "")) ? alone : undefined;
}

/**
 * By what the one arrow or line that is selected can be taken hold of, as Excalidraw 0.18.1 shows it: its ends, its bends and
 * the middle of a stretch, for a new bend. What has bends but no right angles has a frame around it too. `grip` is how far a
 * corner of that reaches for this kind of pointer.
 */
export function handlesOf(ids: ReadonlySet<string>, all: readonly El[], zoom: number, grip = HOLD): Mark[] {
  const live = all.filter((e) => !e.isDeleted && ids.has(e.id));
  const [line, ...more] = live.filter((e) => e.type !== "text" || !ids.has(e.containerId ?? ""));
  if ((line?.type !== "arrow" && line?.type !== "line") || more.length > 0 || line.locked || !line.points) return [];
  const points = drawnPoints({ ...line, points: line.points });
  const hasFrame = !line.elbowed && points.length > 2;
  const held = line.elbowed ? [points[0]!, points.at(-1)!] : points;
  const middles = points.slice(1).flatMap(([x, y], n): Point[] => {
    const [fromX, fromY] = points[n]!;
    const isShort = Math.hypot(x - fromX, y - fromY) * zoom < (line.elbowed ? SHORT.square : SHORT.other);
    return hasFrame || isShort ? [] : [[(x + fromX) / 2, (y + fromY) / 2]];
  });
  const marks = [...held, ...middles].map((at): Mark => ({ at, reach: HOLD }));
  if (!hasFrame) return marks;

  const flat = boxOf({ ...line, angle: 0 });
  const [left, top, right, bottom] = [flat.x - FRAME / zoom, flat.y - FRAME / zoom, flat.x + flat.width + FRAME / zoom, flat.y + flat.height + FRAME / zoom];
  const corners: Point[] = [[left, top], [right, top], [left, bottom], [right, bottom], [flat.x + flat.width / 2, flat.y - TURN / zoom]];
  return [...marks, ...corners.map(([x, y]): Mark => {
    const at = turnedBack({ ...flat, angle: -(line.angle ?? 0) }, { x, y });
    return { at: [at.x, at.y], reach: grip };
  })];
}

/** The ends of arrows that nothing on the board holds. */
export function looseEnds(all: readonly El[]): Mark[] {
  const live = all.filter((e) => !e.isDeleted);
  const ids = new Set(live.map((e) => e.id));
  return live.flatMap((e) => {
    if (e.type !== "arrow") return [];
    const free = (["start", "end"] as const).filter((end) => !ids.has(bindingOf(e, end)?.elementId ?? ""));
    return free.map((end) => {
      const { x, y } = tip(e, end);
      return { at: [x, y], reach: RING };
    });
  });
}

/**
 * The thing that has the buttons, of the one under the pointer and the one that is selected. In the group around the selected
 * thing the pointer may be on its way to a button: that group has its own only when nothing in it is selected.
 */
export function shownFor(over: Thing | undefined, selected: Thing | undefined): Thing | undefined {
  const first = over && selected && isAround(over, selected) ? selected : over;
  return [first, selected].find((thing) => thing && thing.holds.length > 0);
}

/**
 * Where the buttons of a thing lie on the screen, by their middles. One that would cover another thing or a mark is left out: a
 * loose end, or what the selected arrow is taken hold of by. `handle` is how far the handle reaches with which Excalidraw turns a selected thing: it is above that, and turned with it.
 */
export function buttonsOn(thing: Thing, things: readonly Thing[], view: { scrollX: number; scrollY: number; zoom: number }, handle = 0, marks: readonly Mark[] = []): { side: Side; left: number; top: number }[] {
  const { left, top, width, height } = boxOnScreen(thing.box, view);
  if (Math.max(width, height) < SMALLEST) return [];
  const others = things.filter((other) => other.id !== thing.id && !isAround(other, thing)).map((other) => boxOnScreen(other.box, view));
  const taken = marks.map(({ at: [x, y], reach }) => ({ ...boxOnScreen({ x, y, width: 0, height: 0 }, view), reach }));
  // Beside a piece they stand where its arrows leave: at the middle of its icon.
  const beside = top + (sideIn(thing.parts, thing.box.height) * view.zoom) / 2;
  const isTurned = thing.parts.some((e) => e.angle);
  return WAYS.flatMap(([side, [dx, dy]]) => {
    const off = Math.max(OUT, side === "top" || isTurned ? handle : 0) + SIZE / 2;
    const at = { side, left: left + width / 2 + dx * (width / 2 + off), top: dy ? top + height / 2 + dy * (height / 2 + off) : beside };
    const covers = others.some(
      (other) => Math.abs(other.left + other.width / 2 - at.left) < (other.width + SIZE) / 2 && Math.abs(other.top + other.height / 2 - at.top) < (other.height + SIZE) / 2,
    );
    return covers || taken.some((mark) => Math.hypot(mark.left - at.left, mark.top - at.top) < SIZE / 2 + mark.reach) ? [] : [at];
  });
}

// --- The arrow -------------------------------------------------------------------------------------------------------

/** Where an arrow meets a thing: what holds it, the place as shares of that, and the same place on the board. */
export type Port = { id: string; fixedPoint: Point; at: Point };

const NOWHERE = { x: 0, y: 0, width: 0, height: 0 };
/** A place on the board as shares of a box, counted as that was before it was turned, and back. */
const sharesOf = (e: Place & { angle?: number }, [x, y]: Point): Point => {
  const back = turnedBack(e, { x, y });
  return [(back.x - e.x) / e.width, (back.y - e.y) / e.height];
};
const placeOn = (e: Place & { angle?: number }, [across = 0, down = 0]: readonly number[]): Point => {
  const { x, y } = turnedBack({ ...e, angle: -(e.angle ?? 0) }, { x: e.x + across * e.width, y: e.y + down * e.height });
  return [x, y];
};

/** All the parts of a thing as one box, turned as they are. Words can stand in a shape at an angle of their own. */
function wholeOf(parts: readonly El[]): Turned {
  const angles = new Set(parts.filter((e) => e.type !== "text" || parts.length === 1).map((e) => e.angle ?? 0));
  const angle = angles.size === 1 ? [...angles][0]! : 0;
  if (!angle) return { ...enclosing(parts.map(boxOf)), angle: 0 };
  // Turned back round one point, all of them lie as they did to each other.
  const middleAt = (box: Place, by: number): Place => {
    const [x, y] = middleOf(box);
    const to = turnedBack({ ...NOWHERE, angle: by }, { x, y });
    return { ...box, x: to.x - box.width / 2, y: to.y - box.height / 2 };
  };
  const flat = enclosing(parts.map((e) => middleAt(boxOf({ ...e, angle: (e.angle ?? 0) - angle }), angle)));
  return { ...middleAt(flat, -angle), angle };
}

/** How far a place lies outside a box. */
const beyond = (box: Place & { angle?: number }, at: Point): number => {
  const [across, down] = sharesOf(box, at);
  return Math.hypot(Math.max(-across, 0, across - 1) * box.width, Math.max(-down, 0, down - 1) * box.height);
};

/**
 * Where an arrow meets a side of a thing: OFF from its outline, as Excalidraw keeps it, in the middle of the side or at another
 * share along it. A shape of several parts has the outline of the whole, and its nearest part holds the arrow there. An arrow
 * that is not `isSquare` aims at the middle of all of a piece, and any other at that of its icon.
 */
export function portOf({ parts, holds }: Thing, side: Side, share = 0.5, isSquare = true): Port {
  const whole = wholeOf(parts);
  const { x, y, width, height, angle } = whole;
  const [dx, dy] = wayOf(side);
  let at: Point;
  if (angle) {
    // Straight out from the middle, to where the outline is met there.
    const [mx, my] = middleOf(whole);
    const out = turnedBack({ ...NOWHERE, angle }, { x: dx, y: dy });
    const [across, down] = [Math.abs(out.x) / (width / 2), Math.abs(out.y) / (height / 2)];
    const type = parts.length === 1 ? parts[0]!.type : "rectangle";
    const far = 1 / (type === "ellipse" ? Math.hypot(across, down) : type === "diamond" ? across + down : Math.max(across, down)) + OFF;
    at = [mx + dx * far, my + dy * far];
  } else at = [dx ? x + (dx > 0 ? width + OFF : -OFF) : x + width * share, dy ? y + (dy > 0 ? height + OFF : -OFF) : y + (isSquare ? sideIn(parts, height) : height) * share];
  const on = [...holds].sort((a, b) => beyond(a, at) - beyond(b, at))[0]!;
  return { id: on.id, fixedPoint: sharesOf(on, at), at };
}

/** What an arrow from this thing goes to when it is let go of there. Inside the group that holds it the board is empty. */
export function targetAt(things: readonly Thing[], from: Thing, at: Point): Thing | undefined {
  const to = thingAt(things, at);
  return to && to.id !== from.id && to.holds.length > 0 && !(to.isGroup && isAround(to, from)) ? to : undefined;
}

/** The sides of two things that face each other. */
export function sidesBetween(from: Place, to: Place): { leaves: Side; meets: Side } {
  const { across, forward } = facing(from, to);
  if (across) return forward ? { leaves: "right", meets: "left" } : { leaves: "left", meets: "right" };
  return forward ? { leaves: "bottom", meets: "top" } : { leaves: "top", meets: "bottom" };
}
/** Where a right-angle arrow from somewhere ends: at the side that faces that, in this lane, or at the side on which it was let go of. */
export const meeting = (from: Place, to: Thing, at: Point, lane = 0.5): Port => aimedAt(to, at) ?? portOf(to, sidesBetween(from, to.box).meets, lane);

/**
 * Both ends of one from a side of a thing to another. It begins in the lane too when it leaves by the facing side, and else in
 * the middle. Between two pieces an end takes the lane wherever another arrow of theirs ends already, like one drawn by hand.
 * `meets` is the side at which it ends, when that is not the one that faces where it comes from.
 */
export function joining(from: Thing, side: Side, to: Thing, at: Point, lane = 0.5, all: readonly El[] = [], meets?: Side): { start: Port; end: Port } {
  const straight = sidesBetween(from.box, to.box);
  const start = portOf(from, side, side === straight.leaves ? lane : 0.5);
  const end = meets && meets !== straight.meets ? portOf(to, meets) : meeting(from.box, to, at, lane);
  return { start: madeWay(from, start, to, lane, all), end: madeWay(to, end, from, lane, all) };
}
const isPiece = ({ parts: [e] }: Thing): boolean => e !== undefined && roleOf(e) === "body";
/** The place on a thing for an arrow between it and another, or the lane when another arrow of the two pieces is there. `but`: not this arrow. */
function madeWay(thing: Thing, port: Port, other: Thing, lane: number, all: readonly El[], but?: string): Port {
  if (!isPiece(thing) || !isPiece(other) || !isTakenAt(port.fixedPoint, thing.parts[0]!, thing.id, other.id, all, but)) return port;
  const [x, y] = port.fixedPoint;
  return portOf(thing, x < 0 ? "left" : x > 1 ? "right" : y < 0 ? "top" : "bottom", lane);
}
/** The same for an arrow without right angles. Excalidraw keeps no place for its ends, only a direction and a gap, so on a shape of several parts it is the nearest part that it meets. */
export function joiningStraight(from: Thing, side: Side, to: Thing, at: Point): { start: Port; end: Port } {
  const { meets } = sidesBetween(from.box, to.box);
  return { start: nearestPort(from, side), end: aimedAt(to, at) ?? nearestPort(to, meets) };
}
/** The middle of a side for an arrow without right angles: on the outline of the part that is nearest. */
function nearestPort(thing: Thing, side: Side): Port {
  const { id } = portOf(thing, side, 0.5, false);
  return portOf({ ...thing, parts: thing.holds.filter((e) => e.id === id) }, side, 0.5, false);
}

/** The thing that holds each end of an arrow, and where that end is drawn. Null when something holds one that is no such thing. */
function heldEnds(arrow: El, all: readonly El[]): Record<End, { on: Thing | undefined; at: Point }> | null {
  const things = thingsOn(all);
  const [start, end] = (["start", "end"] as const).map((end) => {
    const { x, y } = tip(arrow, end);
    const id = bindingOf(arrow, end)?.elementId;
    return { id, on: things.find(({ holds }) => holds.some((e) => e.id === id)), at: [x, y] as Point };
  });
  return [start!, end!].some(({ id, on }) => id && !on) ? null : { start: start!, end: end! };
}
/** The same place, as shares of what holds the end now. */
function sameAt(arrow: El, end: End, { holds }: Thing, at: Point): Port {
  const e = holds.find(({ id }) => id === bindingOf(arrow, end)?.elementId)!;
  return { id: e.id, fixedPoint: sharesOf(e, at), at };
}
/** The side in the middle of which an arrow of either kind is. */
const middleAt = (thing: Thing, [x, y]: Point): Side | undefined =>
  WAYS.map(([side]) => side).find((side) => [portOf(thing, side), nearestPort(thing, side)].some(({ at }) => Math.hypot(at[0] - x, at[1] - y) < 1));

/**
 * Where the ends of an arrow belong when it gets right angles. In the middle of a side, as from an arrow button, it keeps that
 * side. Otherwise it goes from piece to piece by the sides that face each other, as when it is drawn, and on anything else it
 * stays where it was aimed. Nothing for a loose end, and null when BOB does not know what holds one.
 */
export function squared(arrow: El, all: readonly El[], lane = 0.5): { [end in End]: Port | undefined } | null {
  const held = heldEnds(arrow, all);
  if (!held) return null;
  const { start, end } = held;
  const isRound = start.on !== undefined && start.on.id === end.on?.id;
  const place = (which: End, { on, at }: typeof start, other: typeof start): Port | undefined => {
    if (!on || isRound) return on && sameAt(arrow, which, on, at);
    const from = other.on?.box ?? { x: other.at[0], y: other.at[1], width: 0, height: 0 };
    const side = middleAt(on, at);
    const isAtMiddle = isPiece(on) || bindingOf(arrow, which)?.focus === 0;
    const port = side ? portOf(on, side, side === sidesBetween(from, on.box).meets ? lane : 0.5) : meeting(from, on, isAtMiddle ? middleOf(on.box) : at, lane);
    return other.on ? madeWay(on, port, other.on, lane, all, arrow.id) : port;
  };
  return { start: place("start", start, end), end: place("end", end, start) };
}
/** And where they belong when it loses them: where they are, but from the middle of a side as from an arrow button. */
export function straightened(arrow: El, all: readonly El[]): { [end in End]: Port | undefined } | null {
  const held = heldEnds(arrow, all);
  if (!held) return null;
  const place = (which: End, { on, at }: typeof held.start): Port | undefined => {
    const side = on && middleAt(on, at);
    return side ? nearestPort(on, side) : on && sameAt(arrow, which, on, at);
  };
  return { start: place("start", held.start), end: place("end", held.end) };
}

/** Where an arrow was aimed that was let go of on a side of something with straight sides. */
function aimedAt({ parts }: Thing, at: Point): Port | undefined {
  const [e] = parts;
  if (!e || parts.length > 1 || e.angle || e.type === "ellipse" || e.type === "diamond" || !isBeside(e, at)) return undefined;
  const shares = sharesOf(e, at);
  const fixedPoint = besideOf(e, shares) ?? shares;
  return { id: e.id, fixedPoint, at: placeOn(e, fixedPoint) };
}

/** Less than the hundredth of a pixel within which Excalidraw 0.18.1 takes an end for one at its place. Any more, and it moves the end back. */
const TINY = 0.005;
/** The place of an end of a right-angle arrow a tiny bit further off what holds it, or off the whole shape that this is a part of. */
export function furtherOff(arrow: El, end: End, all: readonly El[]): Point | undefined {
  const { elementId, fixedPoint } = bindingOf(arrow, end) ?? {};
  const on = all.find((e) => e.id === elementId && !e.isDeleted);
  if (!on || !fixedPoint) return undefined;
  const box = wholeAround(arrow, end, all)?.whole ?? on;
  const [across, down] = sharesOf(box, placeOn(on, fixedPoint));
  const out = (share: number, size: number) => (share < 0 ? -TINY : share > 1 ? TINY : 0) / size;
  return sharesOf(on, placeOn(box, [across + out(across, box.width), down + out(down, box.height)]));
}

/** With TINY it is still less than that hundredth. */
const HAIR = 0.004;
/** How much of a side is straight about its middle: of anything with corners, which can be round, and of a circle or a diamond. */
const STRAIGHT = { corners: 0.25, none: 0.02 };

/**
 * What holds the ends of the right-angle arrows while things move: each end lies a hair further off its thing. Excalidraw 0.18.1
 * finds no way for an end that lies just half way between the edge of its thing and one of the other thing's. It fails then in
 * the middle of the move, and only what it had moved before that goes along.
 */
export function loosened(all: readonly El[]): (readonly [El, Partial<Pick<El, "startBinding" | "endBinding">>])[] {
  const by = new Map(all.map((e) => [e.id, e]));
  const further = (share: number, size: number, isStraight: boolean): number => {
    const off = Math.max(-share, share - 1) * size;
    if (off <= 0) return share;
    // One that is nearer than OFF, as on a shape that was made smaller, is drawn at OFF all the same. The bit less than OFF is for
    // `tightened`: no two places become one.
    const next = ((isStraight && off < OFF ? OFF - (OFF - off) * 1e-9 : off) + HAIR) / size;
    return share < 0 ? -next : 1 + next;
  };
  return all.flatMap((arrow) => {
    // One with a stretch that a hand has moved keeps its way.
    if (arrow.type !== "arrow" || !arrow.elbowed || arrow.isDeleted || arrow.fixedSegments?.length) return [];
    const held = (["startBinding", "endBinding"] as const).flatMap((field) => {
      const { elementId, fixedPoint } = arrow[field] ?? {};
      const on = by.get(elementId ?? "");
      if (!on || !fixedPoint) return [];
      const [across = 0, down = 0] = fixedPoint;
      const reach = on.type === "ellipse" || on.type === "diamond" ? STRAIGHT.none : STRAIGHT.corners;
      const isStraight = (along: number) => Math.abs(along - 0.5) <= reach;
      return [[field, { ...arrow[field], fixedPoint: [further(across, on.width, isStraight(down)), further(down, on.height, isStraight(across))] }]];
    });
    return held.length ? [[arrow, Object.fromEntries(held)] as const] : [];
  });
}

/**
 * What puts an arrow of `loosened` back after the move. `was` has the places of the ends by those that they have now. The ends of
 * its line go back by as much, if Excalidraw has led it meanwhile. With a `was` the other way round they go off along with the ends.
 */
export function tightened(arrow: El, was: ReadonlyMap<string, readonly number[]>, by: ReadonlyMap<string, El>): Partial<El> | undefined {
  const back = { start: [0, 0], end: [0, 0] } as { [end in End]: Point };
  const held = (["start", "end"] as const).flatMap((end) => {
    const now = bindingOf(arrow, end);
    const fixedPoint = now?.fixedPoint && was.get(String(now.fixedPoint));
    const on = by.get(now?.elementId ?? "");
    if (!now?.fixedPoint || !fixedPoint || !on) return [];
    const [from, to, at] = [placeOn(on, now.fixedPoint), placeOn(on, fixedPoint), tip(arrow, end)];
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const off = Math.hypot(dx, dy);
    // How far the line still goes to the end's old place. Along the side Excalidraw may draw it a hundredth off.
    const left = off && ((to[0] - at.x) * dx + (to[1] - at.y) * dy) / off;
    // Of an end that is nearer than OFF only the hair is taken back: it is drawn at OFF.
    if (off && Math.abs(left - off) < HAIR / 2) back[end] = [(dx / off) * HAIR, (dy / off) * HAIR];
    return [[end === "start" ? "startBinding" : "endBinding", { ...now, fixedPoint }]];
  });
  if (!held.length) return undefined;
  const [[sx, sy], [ex, ey]] = [back.start, back.end];
  if (!arrow.points || !(sx || sy || ex || ey)) return Object.fromEntries(held);
  const last = arrow.points.length - 1;
  const points = arrow.points.map(([x = 0, y = 0], n): Point => (n === 0 ? [0, 0] : n === last ? [x - sx + ex, y - sy + ey] : [x - sx, y - sy]));
  const { width, height } = boxOf({ ...arrow, points });
  return { ...Object.fromEntries(held), x: arrow.x + sx, y: arrow.y + sy, width, height, points };
}

/** Two places along a side that are one for the eye. */
const SAME = 0.02;

/**
 * For an end of a right-angle arrow that a part of a shape holds from afar, at the middle of a side of the whole: the whole shape,
 * and the place of the end, on the board and as shares of the whole. Only `portOf` puts an end there. Excalidraw 0.18.1 keeps it
 * there, but finds the arrow's way round that part alone, and through all the others.
 */
export function wholeAround(arrow: El, end: End, all: readonly El[]): { on: string; whole: Turned; at: Point; fixedPoint: Point } | undefined {
  const { elementId, fixedPoint: held } = bindingOf(arrow, end) ?? {};
  const on = all.find((e) => e.id === elementId && !e.isDeleted);
  const shape = on && shapeOf(on);
  if (!on || !shape || !held) return undefined;
  const whole = wholeOf(all.filter((e) => !e.isDeleted && shapeOf(e) === shape));
  const at = placeOn(on, held);
  const fixedPoint = sharesOf(whole, at);
  const isInMiddle = fixedPoint.some((share) => Math.abs(share - 0.5) < SAME);
  const off = beyond(whole, at);
  return isInMiddle && off > 0 && beyond(on, at) > off + 1 ? { on: on.id, whole, at, fixedPoint } : undefined;
}
