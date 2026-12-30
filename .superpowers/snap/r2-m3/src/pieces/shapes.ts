// The twelve shapes, from Owl: free shapes that say what they are. They are drawn like anything drawn by hand, so they
// can be stretched and coloured, and no rule of the pieces moves them.
import type { Shown, Skeleton } from "./bob.ts";
import { STYLES } from "./style.ts";

/** In the order the palette shows them. `means` is the catalogue's entry that a shape stands for, when there is one. */
export const SHAPES: readonly { id: string; name: string; means: string | null }[] = [
  { id: "container", name: "Titled box", means: null },
  { id: "hcontainer", name: "Lane", means: null },
  { id: "list", name: "List", means: null },
  { id: "diamond", name: "Diamond", means: "flow-decision" },
  { id: "process", name: "Process", means: "flow-step" },
  { id: "cylinder", name: "Cylinder", means: "database" },
  { id: "user", name: "User", means: "user" },
  { id: "datastore", name: "Data store", means: "database" },
  { id: "annotation", name: "Annotation", means: "flow-note" },
  { id: "bracket", name: "Bracket", means: null },
  { id: "parallel", name: "Parallel mode", means: null },
  { id: "transfer", name: "Transfer arrow", means: null },
];

/** Text in a shape: smaller than Excalidraw's own, to fit a title bar. Helvetica, as on the pieces. */
const TEXT = { fontSize: 16 } as const;
/** How many straight pieces a curve is drawn through; Excalidraw smooths between them. */
const CURVE_STEPS = 8;
/** Parallel mode's diamonds are always this yellow: it is what marks them. */
const YELLOW = "#ffd43b";

type Point = [number, number];

/** One part of a shape, from the shape's top left. A line's points are on the same scale; free text is placed by its middle. */
type Part =
  | { type: "rectangle" | "ellipse" | "diamond"; x: number; y: number; width: number; height: number; label?: string; align?: "left"; fill?: string }
  | { type: "line"; points: Point[]; curved?: boolean }
  | { type: "text"; text: string; x: number; y: number; angle: number };

const box = (type: "rectangle" | "ellipse" | "diamond", x: number, y: number, width: number, height: number, label?: string): Part => ({ type, x, y, width, height, label });
const line = (...points: Point[]): Part => ({ type: "line", points });
const curve = (...points: Point[]): Part => ({ type: "line", points, curved: true });

/** The lower half of an ellipse, left to right: a cylinder's bottom, or the rims under a data store's top. */
function lowerHalf(cx: number, cy: number, rx: number, ry: number): Part {
  const points = Array.from({ length: CURVE_STEPS + 1 }, (_, k): Point => {
    const t = Math.PI - (k * Math.PI) / CURVE_STEPS;
    return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)];
  });
  return curve(...points);
}

/** Its top as an ellipse, two sides, and a curved bottom. */
const cylinder = (): Part[] => [box("ellipse", 0, 0, 120, 30), line([0, 15], [0, 125]), line([120, 15], [120, 125]), lowerHalf(60, 125, 60, 15)];

type Drawing = { width: number; height: number; parts: () => Part[] };

const DRAWINGS: Readonly<Record<string, Drawing>> = {
  container: { width: 200, height: 200, parts: () => [box("rectangle", 0, 0, 200, 32, "Titled box"), box("rectangle", 0, 32, 200, 168)] },
  hcontainer: {
    width: 200,
    height: 200,
    parts: () => [box("rectangle", 0, 0, 32, 200), box("rectangle", 32, 0, 168, 200), { type: "text", text: "Lane", x: 16, y: 100, angle: -Math.PI / 2 }],
  },
  list: {
    width: 160,
    height: 152,
    parts: () => [box("rectangle", 0, 0, 160, 32, "List"), ...[1, 2, 3, 4].map((n): Part => ({ type: "rectangle", x: 0, y: 32 + 30 * (n - 1), width: 160, height: 30, label: `Item ${n}`, align: "left" }))],
  },
  diamond: { width: 120, height: 120, parts: () => [box("diamond", 0, 0, 120, 120)] },
  process: { width: 160, height: 80, parts: () => [box("rectangle", 0, 0, 160, 80), line([16, 0], [16, 80]), line([144, 0], [144, 80])] },
  cylinder: { width: 120, height: 140, parts: cylinder },
  user: {
    width: 60,
    height: 80,
    parts: () => [box("ellipse", 15, 0, 30, 30), curve([0, 80], [0, 62], [7, 48], [30, 38], [53, 48], [60, 62], [60, 80]), line([0, 80], [60, 80])],
  },
  datastore: { width: 120, height: 140, parts: () => [...cylinder(), lowerHalf(60, 24, 60, 15), lowerHalf(60, 33, 60, 15)] },
  annotation: { width: 50, height: 120, parts: () => [line([50, 0], [30, 0], [30, 120], [50, 120]), line([0, 60], [30, 60])] },
  bracket: { width: 40, height: 120, parts: () => [line([40, 0], [0, 0], [0, 120], [40, 120])] },
  parallel: {
    width: 160,
    height: 50,
    parts: () => [
      line([0, 0], [160, 0]),
      ...[50, 80, 110].map((x): Part => ({ type: "diamond", x: x - 7, y: 18, width: 14, height: 14, fill: YELLOW })),
      line([0, 50], [160, 50]),
    ],
  },
  // One closed outline (it ends where it starts, so Excalidraw can fill it).
  transfer: { width: 120, height: 70, parts: () => [line([0, 17.5], [75, 17.5], [75, 0], [120, 35], [75, 70], [75, 52.5], [0, 52.5], [0, 17.5])] },
};

const drawingOf = (shape: string): Drawing | undefined => (Object.hasOwn(DRAWINGS, shape) ? DRAWINGS[shape] : undefined);

/** How large a shape is, to put its middle somewhere. Nothing for a shape that does not exist. */
export function shapeSize(shape: string): { width: number; height: number } {
  const { width = 0, height = 0 } = drawingOf(shape) ?? {};
  return { width, height };
}

/** What is picked in the style panel for the next shape, under Excalidraw's names. */
export type Pen = { strokeColor: string; backgroundColor: string; fillStyle: string; strokeWidth: number; strokeStyle: string; roughness: number; opacity: number };

/**
 * A shape's elements in one Excalidraw group, its top left at (x, y). Each carries { v: 1, role: "shape", owner, shape }. The
 * corners stay sharp, whatever is picked: round ones would come apart where two boxes meet.
 */
export function shapeSkeletons(s: { owner: string; shape: string; x: number; y: number; ink: string; pen?: Pen; shown?: Shown }): Skeleton[] {
  const groupIds = [`${s.owner}-parts`];
  const customData = { bob: { v: 1, role: "shape", owner: s.owner, shape: s.shape } } as const;
  // The pen BOB draws with: see PEN in canvas/editor.ts.
  const pen = { strokeColor: s.ink, backgroundColor: "transparent", strokeWidth: 1, roughness: 0, ...s.pen, roundness: null };
  const words = { ...TEXT, fontFamily: STYLES[s.shown ?? "icon"].fontFamily, strokeColor: pen.strokeColor, ...(s.pen && { opacity: s.pen.opacity }), groupIds, customData };
  return (drawingOf(s.shape)?.parts() ?? []).map((part, at): Skeleton => {
    const id = `${s.owner}-${at + 1}`;
    switch (part.type) {
      case "text":
        // Aligned to its middle both ways, so that x and y are its middle however wide the words turn out.
        return { ...words, id, type: "text", text: part.text, x: s.x + part.x, y: s.y + part.y, width: 0, height: 0, angle: part.angle, textAlign: "center", verticalAlign: "middle" };
      case "line": {
        const [x0 = 0, y0 = 0] = part.points[0] ?? [];
        const points = part.points.map(([x, y]): Point => [x - x0, y - y0]);
        const xs = points.map(([x]) => x);
        const ys = points.map(([, y]) => y);
        // Its size as its points span it: given none, Excalidraw takes 100 by 100.
        const size = { width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
        return { ...pen, id, type: "line", x: s.x + x0, y: s.y + y0, ...size, points, roundness: part.curved ? { type: 2 } : null, groupIds, customData };
      }
      default: {
        const { type, x, y, width, height, fill, label, align } = part;
        return {
          ...pen,
          ...(fill ? { backgroundColor: fill, fillStyle: "solid" } : {}),
          ...(label ? { label: { ...words, text: label, textAlign: align ?? "center", verticalAlign: "middle" } } : {}),
          id,
          type,
          x: s.x + x,
          y: s.y + y,
          width,
          height,
          groupIds,
          customData,
        };
      }
    }
  });
}
