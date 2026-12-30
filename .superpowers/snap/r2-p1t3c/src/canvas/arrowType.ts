// The type of the selected arrows, changed in the style panel. Excalidraw's own change leaves an arrow that gets right angles
// aslant, until something at one of its ends moves, and puts no end where BOB's rules have it.
import { drawnPoints, roleOf, tip, type End, type Point } from "../pieces/bob.ts";
import { onMiddle, through } from "../pieces/follow.ts";
import { lane } from "../pieces/lanes.ts";
import { squared, straightened, type Port } from "../pieces/reach.ts";
import { CaptureUpdateAction, newElementWith } from "./editor.ts";
import { chosen, heldAt, holdersOf, type Arrow, type Element, type Elements, type State } from "./elements.ts";
import { lineOf, meanwhile, routedAnyhow, type Bindings } from "./linking.ts";

export type ArrowType = "sharp" | "round" | "elbow";
const typeOf = ({ elbowed, roundness }: Arrow): ArrowType => (elbowed ? "elbow" : roundness ? "round" : "sharp");
/** As Excalidraw rounds an arrow: more, the longer it is. */
const roundnessOf = (type: ArrowType) => (type === "round" ? { type: 2 } : null);

type Ends = { [end in End]: Port | undefined };
const pointsOf = (arrow: Arrow, { start, end }: Ends): [Point, Point] => {
  const at = (which: End, port: Port | undefined): Point => {
    const { x, y } = tip(arrow, which);
    return port ? port.at : [x, y];
  };
  return [at("start", start), at("end", end)];
};

/** An arrow with right angles, on its way between these. `elements` are those on the canvas. */
function bent(arrow: Arrow, elements: Elements, ends: Ends): Arrow {
  const points = pointsOf(arrow, ends).map(([x, y]) => [x - arrow.x, y - arrow.y]);
  const held = (port: Port | undefined) => (port ? { elementId: port.id, fixedPoint: port.fixedPoint, focus: 0, gap: 0 } : null);
  const change = { points, startBinding: held(ends.start), endBinding: held(ends.end) } as unknown as Bindings;
  // Excalidraw finds a way only for one that has right angles already, and only when something about its ends is new.
  const asBent = { elbowed: true, roundness: null, angle: 0, fixedSegments: null, startIsSpecial: null, endIsSpecial: null, points: [[0, 0], [0, 0]] };
  const made = meanwhile([[arrow, asBent]], () => routedAnyhow(arrow, elements, change));
  return { ...made, version: arrow.version + 1 };
}

/** One without them, straight from end to end. */
function plain(arrow: Arrow, elements: Elements, ends: Ends, type: ArrowType): Arrow {
  const to = { ...through(pointsOf(arrow, ends)), elbowed: false, roundness: roundnessOf(type), fixedSegments: null };
  const made = newElementWith(arrow, to as never);
  const on = (port: Port | undefined) => elements.find((e) => e.id === port?.id);
  return { ...made, ...heldAt(made, { start: on(ends.start), end: on(ends.end) }) };
}

/** An arrow of this type, with its ends where BOB's rules put them. `all` can have others that were changed before it. Null when BOB does not know what holds it. */
function typed(arrow: Arrow, type: ArrowType, elements: Elements, all: Elements): Arrow | null {
  if (typeOf(arrow) === type) return arrow;
  // Its ends and its bends are the same for both.
  if (type !== "elbow" && !arrow.elbowed) return newElementWith(arrow, { roundness: roundnessOf(type) } as never);
  if (type !== "elbow") {
    const ends = straightened(arrow, all);
    return ends && plain(arrow, elements, ends, type);
  }
  const [from, to] = holdersOf(arrow);
  const arePieces = from !== to && [from, to].every((id) => all.some((e) => e.id === id && roleOf(e) === "body"));
  const ends = squared(arrow, all, arePieces ? lane(arrow.id, from, to, all) : undefined);
  return ends && bent(arrow, elements, ends);
}

/**
 * What Excalidraw is to do when a type is picked for what is selected: one step, as its own is. Null leaves it to Excalidraw,
 * which then changes only the pen, or an arrow that something unknown holds.
 */
export function retyped(elements: Elements, state: State, type: ArrowType) {
  const ids = chosen(state);
  const arrows = elements.filter((e): e is Arrow => ids.has(e.id) && e.type === "arrow" && !e.isDeleted);
  if (arrows.length === 0) return null;
  const next = new Map<string, Element>();
  const now = (e: Element) => next.get(e.id) ?? e;
  for (const arrow of arrows) {
    const made = typed(arrow, type, elements, elements.map(now));
    if (!made) return null;
    if (made === arrow) continue;
    next.set(arrow.id, made);
    for (const word of elements) if (word.type === "text" && word.containerId === arrow.id) next.set(word.id, newElementWith(word, onMiddle(word, drawnPoints(made))));
    // Another part of a shape can be nearer for an arrow of the other kind.
    const [before, after] = [holdersOf(arrow), holdersOf(made)];
    for (const e of elements) {
      const knew = before.includes(e.id);
      if (knew === after.includes(e.id)) continue;
      const others = (now(e).boundElements ?? []).filter(({ id }) => id !== arrow.id);
      next.set(e.id, newElementWith(now(e), { boundElements: knew ? others : [...others, { id: arrow.id, type: "arrow" }] }));
    }
  }
  const line = next.get(state.selectedLinearElement?.elementId ?? "") as Arrow | undefined;
  return {
    elements: elements.map(now),
    appState: { ...state, currentItemArrowType: type, ...(line && { selectedLinearElement: lineOf(line) }), ...(type === "elbow" && { editingLinearElement: null }) },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  };
}

/** Excalidraw asks for this in the middle of its own work, where an error would take the canvas off the screen: its own change is done then. */
export function arrowType(elements: Elements, state: State, type: ArrowType) {
  try {
    return retyped(elements, state, type);
  } catch (e) {
    console.warn("The arrows could not get another type.", e);
    return null;
  }
}
