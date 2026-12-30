// The shapes of a piece that looks drawn by hand: which one it has, and the line it is drawn with.
import { entry } from "../catalogue/catalogue.ts";
import type { Body, Box, Point } from "./bob.ts";

/** Where people act, what runs, what others run, what keeps, and what passes on in turn. */
export type Form = "person" | "box" | "dashed" | "cylinder" | "tube";
type Size = Pick<Box, "width" | "height">;

/** Half the height of a cylinder's lid, and half the width of a tube's end. */
export const CAP = 10;
/** The dividers at the end of a tube, and how far they are apart. */
const DIVIDERS = { count: 3, step: 12 } as const;
/** How much of a tube, from its right edge, its open end and its compartments take. */
export const TUBE_END = 2 * CAP + DIVIDERS.count * DIVIDERS.step;
/** Straight pieces to half an ellipse. Even, so that the outermost point is one of its points and a stroke fills its box. */
const SMOOTH = 12;

const KEEPS: ReadonlySet<string> = new Set(["data", "cache"]);

export function formOf({ catalogue, kind, generic }: Pick<Body, "catalogue" | "kind" | "generic">): Form {
  const type = generic ?? catalogue;
  if (type === "user") return "person";
  if (type === "external-service") return "dashed";
  return KEEPS.has(kind) ? "cylinder" : kind === "messaging" ? "tube" : "box";
}

/** The product or the type of a piece, unless its name says it already. */
export function smallLine({ catalogue, technology, label }: Pick<Body, "catalogue" | "technology" | "label">): string {
  const words = technology ?? entry(catalogue)?.name ?? "";
  return words.toLowerCase() === label.toLowerCase() ? "" : words;
}

/** Points on an ellipse, from one angle to another, in quarters of a turn: 0 is right, 1 is down. The first point is left out. */
function arc([cx, cy]: Point, rx: number, ry: number, from: number, to: number, smooth: number = SMOOTH): Point[] {
  const steps = (smooth * Math.abs(to - from)) / 2;
  return Array.from({ length: steps }, (_, n) => {
    const angle = ((from + ((to - from) * (n + 1)) / steps) * Math.PI) / 2;
    return [cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)];
  });
}

/** The lid is a whole ellipse. Its front arc comes last, so no line is drawn twice. */
function cylinder({ width: w, height: h }: Size): Point[] {
  const middle = w / 2;
  return [
    [0, CAP],
    ...arc([middle, CAP], middle, CAP, 2, 4),
    ...arc([middle, h - CAP], middle, CAP, 0, 2),
    [0, CAP],
    ...arc([middle, CAP], middle, CAP, 2, 0),
  ];
}

/** Points to half an ellipse of a curve, and a corner in one: it is there twice, or the curve would cut it. */
const FEW = 4;
const corner = (x: number, y: number): Point[] => [[x, y], [x, y]];
/**
 * The same with a fill: a curve through few points, that goes back over the front of the lid. Its arcs are long and flat, and of many
 * straight lines, rough as they are now, each would stick out by itself. The small arcs of the others are too narrow for a curve.
 */
function curvedCylinder({ width: w, height: h }: Size): Point[] {
  const [lid, foot, middle] = [[w / 2, CAP] as Point, [w / 2, h - CAP] as Point, w / 2];
  return [
    [0, CAP],
    ...arc(lid, middle, CAP, 2, 4, FEW),
    [w, CAP],
    ...corner(w, h - CAP),
    ...arc(foot, middle, CAP, 0, 2, FEW),
    [0, h - CAP],
    ...corner(0, CAP),
    ...arc(lid, middle, CAP, 2, 0, FEW),
    ...arc(lid, middle, CAP, 0, 2, FEW),
  ];
}

/** A cylinder on its side, open to the right. One stroke cannot draw the dividers without going back over them. */
function tube({ width: w, height: h }: Size, isClosed: boolean): Point[] {
  const [end, half] = [w - CAP, h / 2];
  const dividers = Array.from({ length: DIVIDERS.count }, (_, n) => end - DIVIDERS.step * (n + 1)).flatMap((x): Point[] => {
    const down = [[x, 0] as Point, ...arc([x, half], CAP, half, 3, 1)];
    return [...down, ...down.slice(0, -1).reverse()];
  });
  return [
    [end, 0],
    ...arc([end, half], CAP, half, 3, 1),
    ...arc([end, half], CAP, half, 1, -1),
    ...dividers,
    [CAP, 0],
    ...arc([CAP, half], CAP, half, 3, 1),
    [end, h],
    // By the inner side of the open end: what lies in it is then in the shape too.
    ...(isClosed ? arc([end, half], CAP, half, 1, 3) : []),
  ];
}

function person({ width: w, height: h }: Size, isClosed: boolean): Point[] {
  const [middle, head] = [w / 2, h / 6];
  const [neck, arms, hip]: Point[] = [[middle, 2 * head], [middle, h / 2], [middle, h * 0.68]];
  const ring = arc([middle, head], head, head, 1, 5);
  return [neck!, ...ring, arms!, [0, h * 0.42], arms!, [w, h * 0.42], arms!, hip!, [w * 0.12, h], hip!, [w * 0.88, h], ...(isClosed ? [hip!, neck!] : [])];
}

const STROKES = { person, tube, cylinder: (size: Size, isClosed: boolean) => (isClosed ? curvedCylinder : cylinder)(size) } as const;

/** What a whole ellipse leaves of a hair beside its box would move the box. */
const even = (value: number): number => Math.round(value * 100) / 100 + 0;

/**
 * The line of an outline in one stroke, counted from the corner of its box. None for a box, which is a rectangle. `isClosed`: it
 * ends where it began, as Excalidraw wants it of a line with a fill. A piece from before there were fills has one that does not.
 */
export function strokeOf(form: Form, size: Size, isClosed = false): Point[] | null {
  if (form === "box" || form === "dashed") return null;
  return STROKES[form](size, isClosed).map(([x, y]) => [even(x), even(y)]);
}
