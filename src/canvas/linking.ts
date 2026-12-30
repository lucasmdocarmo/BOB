// The arrow that BOB makes itself, between two things on the board; and the way of a right-angle arrow round what holds it.
import { drawnPoints, roleOf, stamp, type End, type Point } from "../pieces/bob.ts";
import { through } from "../pieces/follow.ts";
import { lane } from "../pieces/lanes.ts";
import { furtherOff, joining, joiningStraight, portOf, thingsOn, wholeAround, type Port, type Side } from "../pieces/reach.ts";
import { mutateElement, newElementWith, type Editor } from "./editor.ts";
import { heldAt, make, pointsAt, selecting, type Arrow, type Element, type Elements } from "./elements.ts";

const ENDS = ["start", "end"] as const;
const BINDING = { start: "startBinding", end: "endBinding" } as const;
export const isArrow = (e: Element): e is Arrow => e.type === "arrow";
export type Bindings = Partial<Pick<Arrow, "startBinding" | "endBinding" | "points">>;

let moments = 0;
/**
 * Does this while these elements of the canvas are changed in place. They get their old state back: undo would mix it up with
 * the next change. Excalidraw remembers places by an element's version, so each has one that it never had before.
 */
export function meanwhile<T>(changes: readonly (readonly [Element, object])[], doing: () => T): T {
  const before = changes.map(([e]) => [e, { ...e }] as const);
  try {
    for (const [e, change] of changes) Object.assign(e, change, { version: e.version + 1 / (moments++ + 3) });
    return doing();
  } finally {
    for (const [e, was] of before) {
      for (const field of Object.keys(e)) if (!(field in was)) delete e[field as keyof Element];
      Object.assign(e, was);
    }
  }
}

/**
 * A right-angle arrow that is on the canvas, held as `change` says and on the way that Excalidraw finds for it then.
 *
 * Excalidraw finds one only for an arrow on the canvas, which it changes in place, and reads there what holds it. The arrow gets
 * its old state back, and the new one is to go in like any other change. For an end that a part of a shape holds from afar, that
 * part stands in for the whole shape meanwhile, or the way would lead through the others.
 *
 * It throws where Excalidraw 0.18.1 finds no way: between two things just 10 apart, when both ends lie in one line.
 */
export function routed(arrow: Arrow, elements: Elements, change: Bindings = {}): Arrow {
  const held = { ...arrow, ...change };
  const far = ENDS.flatMap((end) => {
    const found = wholeAround(held, end, elements);
    const part = found && elements.find((e) => e.id === found.on);
    return found && part ? [{ end, part, ...found }] : [];
  });
  const points = [...(change.points ?? [arrow.points[0]!, arrow.points.at(-1)!])] as unknown as [Point, Point];
  const bindings: { [field: string]: unknown } = { ...change };
  for (const { end, fixedPoint, at } of far) {
    bindings[BINDING[end]] = { ...held[BINDING[end]], fixedPoint };
    points[end === "start" ? 0 : 1] = [at[0] - arrow.x, at[1] - arrow.y];
  }
  const { version } = arrow;
  return meanwhile([[arrow, {}], ...far.map(({ part, whole }) => [part, { type: "rectangle", roundness: null, ...whole }] as const)], () => {
    mutateElement(arrow, { ...bindings, ...(far.length > 0 && { points }) } as never, false);
    return { ...arrow, version: version + 1, startBinding: held.startBinding, endBinding: held.endBinding };
  });
}

/**
 * Does this with a change of a right-angle arrow, and once more where Excalidraw finds no way for the ends as they are. It does
 * as soon as one of them lies a tiny bit further off its thing: `end`, if that is held.
 */
export function anyhow<T>(arrow: Arrow, elements: Elements, change: Bindings, end: End, doing: (change: Bindings) => T): T {
  try {
    return doing(change);
  } catch (e) {
    const held = { ...arrow, ...change };
    const fixedPoint = furtherOff(held, end, elements);
    if (!fixedPoint) throw e;
    // Excalidraw takes the points and the places together.
    const points = pointsAt(held, elements, { [end]: fixedPoint });
    const known = change.points ?? [arrow.points[0]!, arrow.points.at(-1)!];
    const next = (end === "start" ? [points[0], known.at(-1)] : [known[0], points[1]]) as unknown as Arrow["points"];
    return doing({ ...change, points: next, [BINDING[end]]: { ...held[BINDING[end]], fixedPoint } });
  }
}
/** The way of an arrow, also where Excalidraw finds none at first. */
export const routedAnyhow = (arrow: Arrow, elements: Elements, change: Bindings = {}): Arrow =>
  anyhow(arrow, elements, change, "end", (each) => routed(arrow, elements, each));

/** Two points of an arrow that are one for the eye. */
const isSame = (a: number, b: number) => Math.abs(a - b) < 0.5;
const isSameWay = (a: Arrow, b: Arrow): boolean =>
  isSame(a.x, b.x) && isSame(a.y, b.y) && a.points.length === b.points.length && a.points.every(([x, y], n) => isSame(x, b.points[n]![0]) && isSame(y, b.points[n]![1]));

/** Null where Excalidraw finds none. */
function wayRound(arrow: Arrow, elements: Elements): Arrow | null {
  try {
    return routed(arrow, elements);
  } catch {
    return null;
  }
}

/**
 * The elements with every arrow on its way round the whole of a shape that a part of it holds. Null when all of them are. Whenever
 * one of its things moves, Excalidraw leads such an arrow round that part alone. A stretch that a hand or BOB has put somewhere
 * stays, and so does an arrow for which there is no way.
 */
export function ledRound(elements: Elements): Elements | null {
  const parts = new Set(elements.filter((e) => !e.isDeleted && roleOf(e) === "shape").map((e) => e.id));
  if (parts.size === 0) return null;
  let isOther = false;
  const next = elements.map((e): Element => {
    if (!isArrow(e) || e.isDeleted || !e.elbowed || (e as { fixedSegments?: readonly unknown[] | null }).fixedSegments?.length) return e;
    if (!ENDS.some((end) => parts.has(e[BINDING[end]]?.elementId ?? "") && wholeAround(e, end, elements))) return e;
    const way = wayRound(e, elements);
    if (!way || isSameWay(way, e)) return e;
    isOther = true;
    return way;
  });
  return isOther ? next : null;
}

/** What Excalidraw remembers of the one arrow that is selected, whose ends can then be taken hold of. */
export const lineOf = ({ id, elbowed }: Arrow) => ({
  elementId: id,
  selectedPointsIndices: null,
  pointerDownState: { prevSelectedPointsIndices: null, lastClickedPoint: -1, lastClickedIsEndPoint: false, origin: null, segmentMidpoint: { value: null, index: null, added: false } },
  isDragging: false,
  lastUncommittedPoint: null,
  pointerOffset: { x: 0, y: 0 },
  startBindingElement: "keep",
  endBindingElement: "keep",
  hoverPointIndex: -1,
  segmentMidPointHoveredCoords: null,
  elbowed,
});
/** The part of Excalidraw's state that has just this arrow selected, as after it was drawn. */
export const selectingArrow = (arrow: Arrow, elements: Elements) => ({ ...selecting(new Set([arrow.id]), elements), selectedLinearElement: lineOf(arrow) });

/** What an arrow says by its look: whether somebody waits for the answer, and which way it leads. */
export type Says = Pick<Arrow, "strokeStyle" | "startArrowhead" | "endArrowhead">;
/**
 * Where an arrow is wanted: from a side of one thing to another, let go of at a place. `meets` is the side at which it ends, when
 * that is not the one that faces where it comes from. `says` and `isSquare`, whether it has right angles, count instead of the pen.
 * `out` is where its stretch round both things lies, when that is further out than Excalidraw leads it. With `shares` its ends are
 * at these places along the two sides, and it goes the `way` that was marked for it.
 */
export type Link = { from: string; side: Side; to: string; at: Point; meets?: Side; says?: Says; isSquare?: boolean; out?: number; shares?: readonly [number, number]; way?: readonly Point[] };

/** The arrow that the arrow tool would make there with the pen that is picked, and the elements with it. Null when one of the things is gone. */
export function linked(editor: Editor, elements: Elements, { from, side, to, at, meets, says, isSquare, out, shares, way }: Link): { arrow: Arrow; elements: Elements } | null {
  const things = thingsOn(elements);
  const [one, other] = [from, to].map((id) => things.find((thing) => thing.id === id && thing.holds.length > 0));
  if (!one || !other) return null;
  const pen = editor.getAppState();
  const elbowed = isSquare ?? pen.currentItemArrowType === "elbow";
  const id = `arrow-${stamp()}`;
  const arePieces = [one, other].every(({ parts }) => parts.some((e) => roleOf(e) === "body"));
  const chosen = elbowed && shares && meets ? { start: portOf(one, side, shares[0]), end: portOf(other, meets, shares[1]) } : null;
  const { start, end } = chosen ?? (elbowed ? joining(one, side, other, at, arePieces ? lane(id, one.id, other.id, elements) : undefined, elements, meets) : joiningStraight(one, side, other, at));

  const [x, y] = start.at;
  const [dx, dy] = [end.at[0] - x, end.at[1] - y];
  const [plain] = make([
    {
      id,
      type: "arrow",
      x,
      y,
      width: Math.abs(dx),
      height: Math.abs(dy),
      points: [[0, 0], [dx, dy]],
      elbowed,
      strokeColor: pen.currentItemStrokeColor,
      backgroundColor: pen.currentItemBackgroundColor,
      fillStyle: pen.currentItemFillStyle,
      strokeWidth: pen.currentItemStrokeWidth,
      strokeStyle: pen.currentItemStrokeStyle,
      roughness: pen.currentItemRoughness,
      opacity: pen.currentItemOpacity,
      roundness: !elbowed && pen.currentItemArrowType === "round" ? { type: 2 } : null,
      startArrowhead: pen.currentItemStartArrowhead,
      endArrowhead: pen.currentItemEndArrowhead,
      // Before it has its way: Excalidraw leaves more room at an end with a head.
      ...says,
    },
  ]) as [Arrow];
  const on = (port: Port) => elements.find((e) => e.id === port.id);
  const held = ({ id: elementId, fixedPoint }: Port) => ({ elementId, fixedPoint, focus: 0, gap: 0 }) as Arrow["startBinding"];
  const square = () => ledOut(laid(editor, elements, plain, { startBinding: held(start), endBinding: held(end) }), side, out, chosen ? way : undefined);
  const arrow = elbowed ? square() : { ...plain, ...heldAt(plain, { start: on(start), end: on(end) }) };
  const knows = (e: Element) => (e.id === start.id || e.id === end.id ? newElementWith(e, { boundElements: [...(e.boundElements ?? []), { id, type: "arrow" }] }) : e);
  return { arrow, elements: [...elements.map(knows), arrow] };
}

/** A right-angle arrow that is not on the canvas yet, on its way. It is there only for that: Excalidraw draws after all of this. */
function laid(editor: Editor, elements: Elements, arrow: Arrow, held: Bindings): Arrow {
  editor.updateScene({ elements: [...elements, arrow] });
  try {
    return routedAnyhow(arrow, elements, held);
  } finally {
    editor.updateScene({ elements });
  }
}

/**
 * An arrow that goes round both its things, with the stretch beyond them at another place: just as when a hand has moved it there,
 * so Excalidraw leaves it there too. When one of the two is moved across it, `overrun` finds that. Where its way was `marked` it is
 * that one, and the stretch in its middle is held only when Excalidraw has found another way.
 */
function ledOut(arrow: Arrow, side: Side, out: number | undefined, marked: readonly Point[] | undefined): Arrow {
  const found = drawnPoints(arrow);
  const isSo = marked?.length === found.length && marked.every(([x, y], n) => Math.hypot(x - found[n]![0], y - found[n]![1]) < 1);
  if (marked ? isSo || marked.length !== 4 : out === undefined || found.length !== 4) return arrow;
  const led = through(marked ?? found.map(([x, y], n): Point => (n === 0 || n === 3 ? [x, y] : side === "left" || side === "right" ? [out!, y] : [x, out!])));
  const fixedSegments = [{ index: 2, start: led.points[1], end: led.points[2] }];
  return { ...arrow, ...led, fixedSegments, startIsSpecial: false, endIsSpecial: false } as unknown as Arrow;
}
