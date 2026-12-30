// Dragging an end of an arrow. Excalidraw 0.18.1 works out at the release what the end is attached to, and often misses it.
// Then the end goes where it belongs on that, like an end that is newly drawn.
import { flushSync } from "react-dom";
import { mutateElement, type Editor, type PointerDownState } from "./editor.ts";
import { boxOf, tip, type Box, type End, type Point } from "../pieces/bob.ts";
import { meeting, targetAt, thingAt, thingsOn, type Port } from "../pieces/reach.ts";
import { endsOf, holdersOf, pointsAt, type Arrow, type Element, type Elements } from "./elements.ts";
import { anyhow } from "./linking.ts";

const BINDING = { start: "startBinding", end: "endBinding" } as const;
type Place = Omit<Box, "id">;
/** A right-angle arrow is routed once more at the release, and can get some points more by that. */
const SPARE = 20;

/**
 * Excalidraw follows the last move of a drag. False when that fails: it finds no way for a right-angle arrow whose end comes to a
 * thing just 10 beside what holds the other end, in one line with that. It would fail once more at the release, and leave the
 * drag unfinished, so it forgets that move.
 */
function takesLastMove({ eventListeners: { onMove } }: PointerDownState): boolean {
  try {
    flushSync(() => onMove?.flush());
    return true;
  } catch {
    onMove?.cancel();
    return false;
  }
}

/**
 * Where an end belongs that was let go of in a thing and is not on it. Excalidraw keeps the end of a right-angle arrow 5 off
 * the thing during the drag, and at the release takes what lies nearest there: with another thing 10 beside it that can be the wrong one.
 */
function strayed(arrow: Arrow, end: End, at: Point, all: Elements, isLost: boolean): Port | undefined {
  const [from, to] = end === "end" ? holdersOf(arrow) : [...holdersOf(arrow)].reverse();
  const on = all.find((e) => e.id === to);
  if (!isLost && (!on || isWithin(boxOf(on), at))) return undefined;
  const things = thingsOn(all);
  const other = things.find(({ parts }) => parts.some((e) => e.id === from));
  const thing = other ? targetAt(things, other, at) : thingAt(things, at);
  if (!thing?.holds.length) return undefined;
  // What it is on may be a part of that thing, or lie in it. Then the end was let go of a little beside that.
  if (on && !isLost && (thing.parts.includes(on) || isWithin(thing.box, middleOf(boxOf(on))))) return undefined;
  return meeting(other?.box ?? tip(arrow, end === "end" ? "start" : "end"), thing, at);
}
const isWithin = ({ x, y, width, height }: Place, [px, py]: Point): boolean => px >= x && px <= x + width && py >= y && py <= y + height;
const middleOf = ({ x, y, width, height }: Place): Point => [x + width / 2, y + height / 2];

export function arrowEndFor(editor: Editor) {
  /** The last press of the selection tool, until it is over. */
  let press: PointerDownState | null = null;
  /** The end that is dragged, and what it was attached to before. */
  let held: { arrow: string; end: End; was: Arrow["startBinding"] } | null = null;
  /** The end of a right-angle arrow that is being let go of. `isLost`: Excalidraw did not take it along to where that is. */
  let dropped: { arrow: string; end: End; isLost: boolean } | null = null;

  const arrowOf = (id: string) => editor.getSceneElements().find((e): e is Arrow => e.id === id && e.type === "arrow");
  /** The arrow whose points Excalidraw shows, as it is now. */
  const line = () => editor.getAppState().selectedLinearElement;
  const setLine = (to: object) => flushSync(() => editor.updateScene({ appState: { selectedLinearElement: { ...line(), ...to } as never } }));

  /**
   * Before Excalidraw hears of a move. The end of a right-angle arrow would stay on the outline of what it is attached to,
   * however far the pointer is, unless it is over something else. And any end that is let go of where Excalidraw does not
   * attach it, on what holds the other end for one, would still be attached to the old thing. So it is let go of here.
   */
  const moved = () => {
    const now = press && !held ? line() : null;
    if (!now || press?.hit.element?.id !== now.elementId) return;
    const { lastClickedPoint, lastClickedIsEndPoint } = now.pointerDownState;
    const arrow = lastClickedPoint === 0 || lastClickedIsEndPoint ? arrowOf(now.elementId) : undefined;
    if (!arrow) return;
    const end = lastClickedPoint === 0 ? "start" : "end";
    held = { arrow: arrow.id, end, was: arrow[BINDING[end]] };
    // In place, and without a new version: Excalidraw is about to change the arrow in place too.
    Object.assign(arrow, { [BINDING[end]]: null });
  };

  /** Before Excalidraw hears of the release. It attaches the end itself then, or frees it, in the one step that the drag is. */
  const letGo = () => {
    const [down, lent] = [press, held];
    [press, held] = [null, null];
    if (!down || down.hit.element?.id !== line()?.elementId) return;
    // The last move can still wait for the next frame. Without it a quick drag is none yet, and nothing would be attached.
    const isLost = !takesLastMove(down);
    const arrow = lent && arrowOf(lent.arrow);
    const now = line();
    if (!arrow || !now) return;
    if (!now.isDragging) {
      Object.assign(arrow, { [BINDING[lent.end]]: lent.was });
      return;
    }
    // What held the end knows of the arrow too. Excalidraw tells it again when the end comes back.
    const old = editor.getSceneElements().find((e) => e.id === lent.was?.elementId);
    if (old && !holdersOf(arrow).includes(old.id)) mutateElement(old, { boundElements: old.boundElements?.filter((e) => e.id !== arrow.id) ?? null }, false);
    const points = now.selectedPointsIndices;
    if (!points || !now.elbowed) return;
    dropped = { arrow: arrow.id, end: lent.end, isLost };
    // Excalidraw kept the number that the last point had at the press, and goes by it. The arrow has more points now, or
    // fewer: one of these is the last.
    const last = Array.from({ length: arrow.points.length + SPARE }, (_, n) => n + 1);
    setLine({ selectedPointsIndices: [...(points.includes(0) ? [0] : []), ...(points.some((n) => n > 0) ? last : [])] });
  };

  /**
   * Once Excalidraw has attached the end, and before it makes a step of the drag: the end goes where it belongs on what holds
   * it. The place is where the pointer was. The other end stays as it is attached: during the drag Excalidraw takes it to
   * whatever lies on top there, a copy for one, and leaves it there.
   */
  const landed = ([x, y]: Point) => {
    const drop = dropped;
    const arrow = drop && arrowOf(drop.arrow);
    dropped = null;
    if (!drop || !arrow) return;
    const { end, isLost } = drop;
    // The pointer took hold of the end a little beside it.
    const { x: offX, y: offY } = line()?.pointerOffset ?? { x: 0, y: 0 };
    const at: Point = [x - offX, y - offY];
    const all = editor.getSceneElements();
    const port = editor.getAppState().isBindingEnabled ? strayed(arrow, end, at, all, isLost) : undefined;
    const was = arrow[BINDING[end]];
    const on = port ? { elementId: port.id, fixedPoint: port.fixedPoint, focus: 0, gap: 0 } : was;
    const held = { ...arrow, [BINDING[end]]: on } as Arrow;
    const fixedPoint = endsOf(held, all, { [end]: at })[end] ?? port?.fixedPoint;
    if (!fixedPoint && !holdersOf(arrow).some(Boolean)) return;
    // With its points Excalidraw takes this for the drag of an end, and keeps the corners that were moved by hand.
    const points = pointsAt(held, all, { [end]: fixedPoint });
    const to = { points, ...(fixedPoint && { [BINDING[end]]: { ...on, fixedPoint } }) } as never;
    anyhow(arrow, all, to, end, (change) => mutateElement(arrow, change as never));
    if (!port) return;
    handOver(arrow, all.find((e) => e.id === was?.elementId), all.find((e) => e.id === port.id));
    // With no end selected Excalidraw keeps both as they are. It would look once more what lies nearest.
    setLine({ selectedPointsIndices: null });
  };

  /** What holds an end knows of the arrow too. */
  const handOver = (arrow: Arrow, from: Element | undefined, to: Element | undefined) => {
    if (from && !holdersOf(arrow).includes(from.id)) mutateElement(from, { boundElements: from.boundElements?.filter((e) => e.id !== arrow.id) ?? null }, false);
    if (to && !to.boundElements?.some((e) => e.id === arrow.id)) mutateElement(to, { boundElements: [...(to.boundElements ?? []), { id: arrow.id, type: "arrow" }] }, false);
  };

  return {
    landed,
    pressed(tool: { type: string }, down: PointerDownState) {
      press = tool.type === "selection" ? down : null;
    },
    moved,
    letGo,
    /** Before Excalidraw hears of a press. It would attach the arrow again to what its end was last dragged to, also after an undo. */
    forget() {
      // The release of the last press was never heard.
      letGo();
      const now = line();
      if (now && (now.startBindingElement !== "keep" || now.endBindingElement !== "keep")) setLine({ startBindingElement: "keep", endBindingElement: "keep" });
    },
  };
}
