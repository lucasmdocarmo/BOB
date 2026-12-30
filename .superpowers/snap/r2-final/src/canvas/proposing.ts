// What Claude proposes, on the drawing: each step the way that BOB's own control for it goes.
import { bobOf, drawnPoints, roleOf, stamp } from "../pieces/bob.ts";
import { onMiddle } from "../pieces/follow.ts";
import { lookOf } from "../pieces/look.ts";
import { changed } from "../pieces/marks.ts";
import type { Step } from "../pieces/propose.ts";
import { goingWith, pairOf, waysOf } from "../pieces/proposed.ts";
import { newElementWith, type Editor } from "./editor.ts";
import { described, make, measure, penOf, shownOn, type Arrow, type Element, type Elements, type State } from "./elements.ts";
import { linked } from "./linking.ts";
import { erasing } from "./removing.ts";

type Words = Extract<Element, { type: "text" }>;

/** Whether the pen draws arrows with right angles. BOB opens with one that does. */
export const hasRightAngles = (state: State): boolean => state.currentItemArrowType === "elbow";

/**
 * The elements with these words on an arrow, as Excalidraw writes them there when the learner presses Enter on it: with the pen
 * that is picked, or as the words were before, in lines as long as the arrow allows, around its middle. "" takes them away.
 */
export function written(id: string, label: string, elements: Elements, state: State): Elements {
  const arrow = elements.find((e): e is Arrow => e.id === id && e.type === "arrow" && !e.isDeleted);
  if (!arrow) return elements;
  const [old, ...more] = elements.filter((e): e is Words => e.type === "text" && e.containerId === id && !e.isDeleted);
  // There is only one, unless a board was damaged. All of them were read as one text.
  const gone = new Set((label ? more : [old, ...more]).flatMap((e) => (e ? [e.id] : [])));
  const points = drawnPoints(arrow);
  const { x, y, width, height } = arrow;
  const own = old ? { fontSize: old.fontSize, fontFamily: old.fontFamily } : { ...penOf(state), fontSize: state.currentItemFontSize, fontFamily: state.currentItemFontFamily };
  // Excalidraw breaks the words and measures them. The arrow is there only for its length.
  const words = { id: old?.id ?? `words-${stamp()}`, text: label, ...own, groupIds: [...arrow.groupIds], frameId: arrow.frameId };
  const made = label ? make([{ id, type: "arrow", x, y, width, height, points: arrow.points, label: words }]).find((e): e is Words => e.type === "text") : undefined;
  const placed = made && { text: made.text, originalText: label, width: made.width, height: made.height, ...onMiddle(made, points) };

  const bound = [...(arrow.boundElements ?? []).filter((each) => !gone.has(each.id)), ...(made && !old ? [{ id: made.id, type: "text" as const }] : [])];
  return elements.flatMap((e): Element[] => {
    if (gone.has(e.id)) return [newElementWith(e, { isDeleted: true })];
    if (e === old && placed) return [newElementWith(old, placed)];
    if (e !== arrow) return [e];
    const next = bound.length === (arrow.boundElements ?? []).length ? arrow : newElementWith(arrow, { boundElements: bound });
    return made && placed && !old ? [next, { ...made, ...placed }] : [next];
  });
}

/** `come` has what is new, for a selection: the parts of the pieces, and the arrows without their words. `bodies` has the body of each new piece, by its key. */
export type Applied = { elements: Elements; come: Elements; bodies: ReadonlyMap<string, string> };

/**
 * The drawing with these steps done: the new pieces, then what goes, then the connections, for which there is room by then, and
 * then what changes. The rules have not looked at it yet. It throws where Excalidraw finds no way for an arrow; the canvas is as it
 * was then.
 */
export function applied(editor: Editor, all: Elements, steps: readonly Step[]): Applied {
  const state = editor.getAppState();
  const shown = shownOn(all, state);
  const come: Element[] = [];
  const bodies = new Map<string, string>();
  /** As the marks had them. */
  const ways = waysOf(steps, all, measure, hasRightAngles(state), shown);
  let elements = all;
  for (const step of steps) {
    if (step.do !== "add") continue;
    const made = make(described({ piece: step.entry, label: step.label, ...(step.details && { details: step.details }) }, step.x, step.y, { look: lookOf(state.viewBackgroundColor), shown, pen: penOf(state) }));
    bodies.set(step.key, made.find((e) => roleOf(e) === "body")?.id ?? "");
    come.push(...made);
    elements = [...elements, ...made];
  }

  const going = steps.flatMap((step) => (step.do === "remove" ? [step.element] : []));
  if (going.length > 0) elements = erasing(goingWith(going, elements), elements);

  try {
    for (const step of steps) {
      const over = step.do === "connect" && ways.get(pairOf(step));
      if (!over) continue;
      const [from, to] = [step.from, step.to].map((id) => bodies.get(id) ?? id) as [string, string];
      const { side, meets, at, isSquare, out, shares, way } = over;
      // Whatever the learner has picked for the next arrow, this one leads from the one to the other.
      const says = { strokeStyle: step.later ? "dashed" : "solid", startArrowhead: null, endArrowhead: state.currentItemEndArrowhead ?? "arrow" } as const;
      const made = linked(editor, elements, { from, side, to, at, meets, says, isSquare, ...(out !== undefined && { out }), ...(shares && { shares, way }) });
      if (!made) continue;
      come.push(made.arrow);
      elements = step.label ? written(made.arrow.id, step.label, made.elements, state) : made.elements;
    }
  } finally {
    // Excalidraw finds the way of an arrow only on the canvas, so the new pieces were there meanwhile. They must not be when the
    // step is made, or undo would take them for something that was there before.
    editor.updateScene({ elements: all });
  }

  for (const step of steps) {
    if (step.do !== "change") continue;
    const e = elements.find(({ id }) => id === step.element);
    const bob = e && bobOf(e);
    if (e?.type === "arrow") elements = written(e.id, step.to.label ?? "", elements, state);
    if (!e || (bob?.role !== "body" && bob?.role !== "group")) continue;
    const now = changed(bob, step.to);
    if (now) elements = elements.map((each) => (each === e ? newElementWith(e, { customData: { ...e.customData, bob: now } }) : each));
  }
  return { elements, come, bodies };
}
