// The drawings of a lesson as Excalidraw's elements. They are laid out by the same rules as a board, so what the learner sees here
// is what lies on their own board when they copy it.
import { entry, iconOf, technologyOf } from "../catalogue/catalogue.ts";
import { enclosing, type Box, type Point, type Skeleton } from "../pieces/bob.ts";
import { LOOKS } from "../pieces/look.ts";
import { layoutOf, pieceSkeletons, type Measure } from "../pieces/piece.ts";
import { looksFor, type Step } from "../pieces/propose.ts";
import { pairOf, waysOf } from "../pieces/proposed.ts";
import { STYLES } from "../pieces/style.ts";
import { WORDS, wordsAlong } from "../pieces/ways.ts";
import type { Sketch } from "./lesson.ts";

type Place = Omit<Box, "id">;
/** `places` has the pieces by their keys. `ways` has the arrows, and `words` what stands on them, both by "from to". */
export type Drawing = { elements: Skeleton[]; box: Place; places: Map<string, Place>; ways: Map<string, readonly Point[]>; words: Map<string, Place> };

/** The id of an arrow. Without a space: Excalidraw refers to it by an address in the picture, to leave the words on it free. */
export const arrowId = (pair: string): string => `arrow-${pair.replace(" ", "--")}`;

const { ink } = LOOKS.light;
const { roughness, fontFamily } = STYLES.drawn;

/** A drawing as the steps of a proposal, for an empty board. */
export function asSteps({ pieces, joints }: Sketch): Step[] {
  const adds = pieces.map(({ key, entry: of, name, x, y, details }) => ({ do: "add" as const, key, entry: of, label: name, x, y, inside: null, outside: null, ...(details && { details }) }));
  const connects = joints.map(({ from, to, says, later = false }) => ({ do: "connect" as const, from, to, label: says, later }));
  return [...adds, ...connects].map((step, by) => ({ ...step, by }));
}

/** A drawing of a lesson: always drawn by hand, dark on white. It throws for a part that is not in the catalogue. */
export function drawingOf(sketch: Sketch, measure: Measure): Drawing {
  const places = new Map<string, Place>();
  const pieces = sketch.pieces.flatMap(({ key, entry: of, name, x, y, details }) => {
    const part = entry(of);
    if (!part) throw new Error(`"${of}" is not in the catalogue.`);
    const { body, outline } = layoutOf({ ...looksFor(part, name, "drawn"), ...(details && { details }) }, measure);
    places.set(key, { x: x - body.width / 2, y: y - outline.height / 2, ...body });
    const known = { catalogue: part.id, kind: part.kind, generic: part.generic };
    return pieceSkeletons({ ...known, owner: key, technology: technologyOf(part), label: name, icon: iconOf(known), ink, measure, x, y, shown: "drawn", ...(details && { details }) });
  });

  const found = waysOf(asSteps(sketch), [], measure, true, "drawn");
  const [ways, words] = [new Map<string, readonly Point[]>(), new Map<string, Place>()];
  const inLetters: Measure = (said, font) => measure(said, font, fontFamily);
  const arrows = sketch.joints.flatMap((joint): Skeleton[] => {
    const pair = pairOf(joint);
    const way = found.get(pair)?.way;
    if (!way) return [];
    ways.set(pair, way);
    const says = wordsAlong(joint.says, inLetters, way);
    if (says) words.set(pair, says);
    const [x, y] = way[0]!;
    const { width, height } = enclosing(way.map(([px, py]) => ({ x: px, y: py, width: 0, height: 0 })));
    return [{
      id: arrowId(pair),
      type: "arrow",
      x,
      y,
      width,
      height,
      points: way.map(([px, py]): Point => [px - x, py - y]),
      elbowed: true,
      endArrowhead: "arrow",
      strokeColor: ink,
      strokeWidth: 1,
      roughness,
      strokeStyle: joint.later ? "dashed" : "solid",
      label: { text: joint.says, fontSize: WORDS.font, fontFamily, strokeColor: ink },
    }];
  });
  const box = enclosing([...places.values(), ...words.values(), ...[...ways.values()].flat().map(([x, y]) => ({ x, y, width: 0, height: 0 }))]);
  return { elements: [...arrows, ...pieces], box, places, ways, words };
}
