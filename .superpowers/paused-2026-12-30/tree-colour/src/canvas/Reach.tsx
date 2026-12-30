import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointer, type ReactNode } from "react";
import type { Point } from "../pieces/bob.ts";
import { boxOnScreen } from "../pieces/overlay.ts";
import { OUT, SIZE, buttonsOn, followed, handlesOf, looseEnds, portOf, selectedThing, shownFor, targetAt, thingsOn, type Side, type Thing } from "../pieces/reach.ts";
import type { Bob, View } from "./bob.ts";
import { viewportCoordsToSceneCoords, type Editor } from "./editor.ts";
import { keepFocus } from "./field.ts";
import type { Drawing } from "./floating.ts";
import "../styles/reach.css";

const HOW = "Click, then click what it goes to. Or drag.";
/** So far a press goes before it is a drag. */
const DRAGGED = 4;
/** How far above a selected thing the handle reaches with which Excalidraw turns it, for each kind of pointer. */
const HANDLE: Readonly<Record<string, number>> = { mouse: 30, pen: 34, touch: 40 };
/** How far a corner of the frame around a selected line reaches, for each of them. */
const GRIP: Readonly<Record<string, number>> = { mouse: 6, pen: 11, touch: 20 };
/** How far Excalidraw 0.18.1 zooms. */
const ZOOM = { least: 0.1, most: 30 };

/** A place in the window. The board can be scrolled and zoomed under it. */
type Spot = { clientX: number; clientY: number };
const spotOf = ({ clientX, clientY }: Spot): Spot => ({ clientX, clientY });
const apart = (a: Spot, b: Spot) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

/** Whether this is the board, or what is laid over it for the buttons and the line. */
const isBoard = (target: EventTarget | null): boolean => target instanceof HTMLCanvasElement || (target instanceof Element && target.closest(".reach") !== null);
/** Whether nothing else lies there, as the palette does. A finger's events all go to the button that it was put on, so they do not say. */
const isOverBoard = ({ clientX, clientY }: Spot): boolean => isBoard(document.elementFromPoint(clientX, clientY));

/** Whether the board shows there. What BOB lays over the drawing counts as that: the bar keeps clear of the buttons itself. */
const isBare = (x: number, y: number): boolean => document.elementsFromPoint(x, y).find((e) => !e.closest(".layer")) instanceof HTMLCanvasElement;
/** Whether a button is all over the drawing, and not under the style panel, the palette or a bar of Excalidraw's. */
function isClear(button: HTMLElement): boolean {
  const { left, top, right, bottom } = button.getBoundingClientRect();
  const [x, y] = [(left + right) / 2, (top + bottom) / 2];
  return [[left, y], [right, y], [x, top], [x, bottom]].every(([atX, atY]) => isBare(atX!, atY!));
}

/** To Excalidraw, which moves the board by the Space key or the middle button. It follows the pointer over everything from there. */
const passOn = (p: PointerEvent) => void document.querySelector("canvas.interactive")?.dispatchEvent(new PointerEvent(p.type, p));

type Props = {
  editor: Editor;
  bob: Bob;
  view: View;
  drawing: Drawing;
  /** Told when an arrow begins to follow the pointer, and when that is over. */
  onHold: (isHeld: boolean) => void;
};

/**
 * The arrow buttons on the four sides of the thing under the pointer, or of the one that is selected. From a press on one a line
 * follows the pointer, until that is let go of over what the arrow goes to. After a click it follows until the next one.
 */
export function Reach({ editor, bob, view, drawing, onHold }: Props): ReactNode {
  /** The id of the thing that the pointer is at. */
  const [over, setOver] = useState<string | null>(null);
  /** The line that follows the pointer: the id of the thing that it comes from, the side, where the pointer is, and whether that is over the board. */
  const [line, setLine] = useState<{ from: string; side: Side; to: Spot; isHere: boolean } | null>(null);
  /** Where the pointer is over the drawing. A finger is nowhere between two presses. */
  const pointer = useRef<Spot | null>(null);
  const kind = useRef("mouse");
  const isSpaceDown = useRef(false);
  const giveUp = useRef<(() => void) | null>(null);

  const isFree = view.tool === "selection" && view.naming === null && !view.ask;
  const things = useMemo(() => (isFree ? thingsOn(drawing.elements) : []), [isFree, drawing]);
  const from = line && things.find(({ id }) => id === line.from);
  const selected = selectedThing(view.selected, drawing.selected, things, drawing.elements);
  // While the points of a line are edited a press beside it is for those.
  const isShown = isFree && !drawing.busy && !editor.getAppState().editingLinearElement;
  const shown = isShown ? shownFor(things.find(({ id }) => id === over), selected) : undefined;
  // Around a piece or a group that handle does nothing, and a button may lie over it.
  const handle = shown === selected && view.selected.what === "other" ? (HANDLE[kind.current] ?? 0) : 0;

  const now = useRef({ things, over, far: 0 });
  useEffect(() => {
    now.current = { things, over, far: (Math.max(OUT, handle) + SIZE + 2) / drawing.zoom };
  });
  const placeOf = (spot: Spot): Point => {
    const { x, y } = viewportCoordsToSceneCoords(spot, editor.getAppState());
    return [x, y];
  };
  const look = () => {
    const { things, over, far } = now.current;
    const at = pointer.current && followed(things, placeOf(pointer.current), things.find(({ id }) => id === over), far);
    setOver(at ? at.id : null);
  };
  // The board can move under a pointer that rests.
  useEffect(look, [drawing]);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      kind.current = e.pointerType;
      pointer.current = isBoard(e.target) && e.buttons === 0 && e.pointerType !== "touch" ? spotOf(e) : null;
      look();
    };
    const stop = new AbortController();
    window.addEventListener("pointermove", move, stop);
    // Not in capture: the button that is pressed must be there until it has heard of that.
    window.addEventListener("pointerdown", move, stop);
    // Excalidraw hears of a press next, and what is selected by it has its buttons where this kind of pointer needs them.
    window.addEventListener("pointerdown", (e) => void (kind.current = e.pointerType), { signal: stop.signal, capture: true });
    // As Excalidraw tells it.
    const space = (e: KeyboardEvent) => {
      if (e.key === " ") isSpaceDown.current = e.type === "keydown";
    };
    window.addEventListener("keydown", space, { signal: stop.signal, capture: true });
    window.addEventListener("keyup", space, { signal: stop.signal, capture: true });
    window.addEventListener("blur", () => void (isSpaceDown.current = false), stop);
    // The pointer has left the window: no move follows.
    document.documentElement.addEventListener("pointerleave", move, stop);
    return () => stop.abort();
  }, []);

  useEffect(() => () => giveUp.current?.(), []);
  // Another tool was picked, a name is typed, BOB asks something, or an undo took away what the line comes from.
  const isLost = line !== null && !from;
  useEffect(() => {
    if (isLost) giveUp.current?.();
  }, [isLost]);

  const movesBoard = ({ button }: { button: number }) => button === 1 || (button === 0 && isSpaceDown.current);
  const press = (e: ReactPointer, { id }: Thing, side: Side) => {
    if (giveUp.current) return;
    if (movesBoard(e)) return passOn(e.nativeEvent);
    // The first button alone, as for a grip.
    if (e.button !== 0 || e.ctrlKey) return;
    e.preventDefault();
    const start = spotOf(e);
    const { pointerType } = e;
    /** The pointers that are down, and where. A second one is another finger. */
    const down = new Map([[e.pointerId, start]]);
    let isDragged = false;
    /** The button was clicked, and the next press chooses. */
    let isWaiting = false;
    /** A press with another button ends it all. It does when it is let go of: a menu that opens on it finds the line still there. */
    let isLeaving = false;
    /** The press that is passed on is heard here again. */
    let isPassingOn = false;
    let pinch: { apart: number; zoom: number; at: Point } | null = null;

    const follow = (p: Spot) => setLine({ from: id, side, to: spotOf(p), isHere: isOverBoard(p) });
    const choose = (p: PointerEvent) => {
      const at = placeOf(p);
      const { things } = now.current;
      const from = things.find((thing) => thing.id === id);
      const to = from && isOverBoard(p) ? targetAt(things, from, at) : undefined;
      drop();
      if (to) bob.link(id, side, to.id, at);
    };
    /** Two fingers zoom and move the board, as they do on the drawing, and what was between them stays there. */
    const pinched = () => {
      const [a, b] = [...down.values()];
      if (!a || !b) return;
      const between = { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 };
      const { zoom, offsetLeft, offsetTop } = editor.getAppState();
      pinch ??= { apart: apart(a, b), zoom: zoom.value, at: placeOf(between) };
      const value = Math.min(ZOOM.most, Math.max(ZOOM.least, (pinch.zoom * apart(a, b)) / (pinch.apart || 1)));
      const [x, y] = pinch.at;
      editor.updateScene({ appState: { zoom: { value: value as typeof zoom.value }, scrollX: (between.clientX - offsetLeft) / value - x, scrollY: (between.clientY - offsetTop) / value - y } });
    };

    const move = (p: PointerEvent) => {
      if (down.has(p.pointerId)) down.set(p.pointerId, spotOf(p));
      else if (down.size > 0) return;
      if (pinch) return pinched();
      if (!isWaiting) isDragged ||= apart(start, p) >= DRAGGED;
      follow(p);
    };
    const up = (p: PointerEvent) => {
      if (!down.delete(p.pointerId)) return;
      if (isLeaving) return drop();
      if (pinch) {
        if (down.size === 0) pinch = null;
        return;
      }
      if (isWaiting || isDragged) return choose(p);
      isWaiting = true;
    };
    const again = (p: PointerEvent) => {
      if (isPassingOn) return;
      // While the button is held, a new press of the same pointer says that the release was never reported.
      if (!isWaiting) return void (p.isPrimary && p.pointerType === pointerType && drop());
      if (!isBoard(p.target)) return drop();
      if (movesBoard(p)) {
        isPassingOn = true;
        passOn(p);
        isPassingOn = false;
        return;
      }
      if (p.isPrimary) down.clear();
      down.set(p.pointerId, spotOf(p));
      isLeaving = p.button !== 0 || p.ctrlKey;
      if (down.size > 1) pinched();
      else follow(p);
    };
    const cancel = (p: PointerEvent) => void (down.has(p.pointerId) && drop());
    const key = (k: KeyboardEvent) => {
      if (k.key !== "Escape") return;
      k.preventDefault(); // or macOS leaves full screen
      k.stopPropagation(); // or Excalidraw deselects what is selected
      drop();
    };
    const listening = new AbortController();
    const drop = () => {
      listening.abort();
      giveUp.current = null;
      setLine(null);
      onHold(false);
    };
    window.addEventListener("pointermove", move, listening);
    window.addEventListener("pointerup", up, listening);
    window.addEventListener("pointercancel", cancel, listening);
    window.addEventListener("pointerdown", again, { signal: listening.signal, capture: true });
    // With a button held the release can get lost there. A line that only waits for the next press stays.
    window.addEventListener("blur", () => void (down.size > 0 && drop()), listening);
    window.addEventListener("keydown", key, { signal: listening.signal, capture: true });
    giveUp.current = drop;
    follow(start);
    onHold(true);
  };

  // A finger is held by the button that it was put on: that one stays, unseen, or no move of the finger would be heard.
  const marks = () => [...looseEnds(drawing.elements), ...handlesOf(drawing.selected, drawing.elements, drawing.zoom, GRIP[kind.current])];
  const buttons = line ? [{ side: line.side, left: 0, top: 0 }] : shown ? buttonsOn(shown, things, drawing, handle, marks()) : [];
  const thing = line ? from : shown;
  const all = useRef<HTMLDivElement>(null);
  // Once they are in their places, and before they are seen: what lies over the drawing has its place by then too.
  useLayoutEffect(() => {
    if (line) return;
    for (const button of all.current?.querySelectorAll("button") ?? []) button.style.visibility = isClear(button) ? "" : "hidden";
  });
  return (
    <div ref={all} className={line ? "reach linking" : "reach"}>
      {thing && buttons.map(({ side, left, top }) => <ArrowButton key={side} side={side} of={thing.name} left={left} top={top} onPress={(e) => press(e, thing, side)} />)}
      {line && from && <Line from={portOf(from, line.side).at} to={line.to} on={line.isHere ? targetAt(things, from, placeOf(line.to)) : undefined} drawing={drawing} offset={editor.getAppState()} />}
    </div>
  );
}

type LineProps = { from: Point; to: Spot; on: Thing | undefined; drawing: Drawing; offset: { offsetLeft: number; offsetTop: number } };
/** The line that follows the pointer, and an outline of what it would go to. */
function Line({ from: [x, y], to, on, drawing, offset }: LineProps): ReactNode {
  const start = boxOnScreen({ x, y, width: 0, height: 0 }, drawing);
  const box = on && boxOnScreen(on.box, drawing);
  return (
    <>
      <div className="reach-over" onMouseDown={keepFocus} onContextMenu={(e) => e.preventDefault()} />
      {box && <div className="reach-to" style={{ transform: `translate(${box.left}px, ${box.top}px)`, width: box.width, height: box.height }} />}
      <svg className="reach-line" aria-hidden="true">
        <line x1={start.left} y1={start.top} x2={to.clientX - offset.offsetLeft} y2={to.clientY - offset.offsetTop} />
      </svg>
    </>
  );
}

type ButtonProps = { side: Side; of: string; left: number; top: number; onPress: (e: ReactPointer) => void };
/** Not for the Tab key: all four would come and go with the pointer, and an arrow needs a second place. The arrow tool has a key. */
const ArrowButton = ({ side, of, left, top, onPress }: ButtonProps): ReactNode => (
  <button type="button" data-side={side} tabIndex={-1} aria-label={`Arrow from the ${side} of ${of}`} title={HOW} style={{ transform: `translate(${left}px, ${top}px)` }} onPointerDown={onPress} onMouseDown={keepFocus}>
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <path d="M6 10.5V2M2.5 5.5 6 2l3.5 3.5" />
    </svg>
  </button>
);
