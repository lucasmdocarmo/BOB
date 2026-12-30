// The place of the window that teaches: it finds one by itself, until the learner moves it or makes it larger. What it goes by is measured
// each time, for the panels beside the canvas have no fixed width.
import { useLayoutEffect, useMemo, useRef, type PointerEvent as ReactPointer, type RefObject } from "react";
import type { Bob } from "../canvas/bob.ts";
import { besideChat, grown, moved, placeFor, type Area, type Around, type Place, type Size } from "./place.ts";

/** So far from the edges of what it lies over, and from the top of the canvas, where the tools are. */
const OFF = 12;
const TOOLS = 64;

const rectOf = (selector: string): DOMRect | null => document.querySelector(selector)?.getBoundingClientRect() ?? null;
const within = ({ left, top, right, bottom }: Area, down = OFF): Area => ({ left: left + OFF, top: top + down, right: right - OFF, bottom: bottom - OFF });

/** What is there now. The panels lie beside the canvas or over it, and a document that has all the place lies where the canvas was. */
function around(): Around {
  const [work, text, chat, buttons] = [rectOf(".workspace") ?? rectOf(".work") ?? document.body.getBoundingClientRect(), rectOf(".document"), rectOf(".chat"), rectOf(".document .do")];
  const edge = Math.min(chat?.left ?? innerWidth, innerWidth);
  const isFull = document.querySelector(".document.full") !== null;
  return {
    canvas: isFull ? null : within({ left: Math.max(work.left, text?.right ?? 0), top: work.top, right: Math.min(work.right, edge), bottom: work.bottom }, TOOLS),
    text: text && within({ left: text.left, top: text.top, right: Math.min(text.right, edge), bottom: buttons?.top ?? text.bottom }),
    read: rectOf(".document .stage.open"),
    buttons,
    right: edge - OFF,
  };
}
const page = (): Size => ({ width: innerWidth, height: innerHeight });

export type Frame = {
  /** Lies where these elements are not, if it still finds its place by itself. */
  keepOff(bob: Bob | null, elements: readonly string[]): void;
  /** Calls back when it has found another place by itself. Null for nobody. */
  onPlaced(then: (() => void) | null): void;
  /** For a press on its head, and on its lower right corner. */
  move(e: ReactPointer): void;
  resize(e: ReactPointer): void;
};

/** `isDrawn`: the steps light parts of the drawing. `panels` says which of them stand where, and changes with that. */
export function useFrame(frame: RefObject<HTMLElement | null>, size: Size, isDrawn: boolean, panels: string): Frame {
  const wanted = useRef({ size, isDrawn });
  wanted.current = { size, isDrawn };
  const letGo = useRef<(() => void) | null>(null);
  const does = useMemo(() => {
    let place: Place | null = null;
    /** The page has it there. The first one is found before there is a window on the page. */
    let isLaid = false;
    let isOwn = true;
    let lit: () => Area | null = () => null;
    let hears: (() => void) | null = null;
    const lay = (next: Place) => {
      place = next;
      const style = frame.current?.style;
      if (!style) return;
      for (const side of ["left", "top", "width", "height"] as const) style[side] = `${Math.round(next[side])}px`;
      isLaid = true;
    };
    const find = () => {
      const [now, wasLaid, there] = [place, isLaid, around()];
      lay(moved(isOwn || !now ? placeFor(wanted.current.size, there, lit(), wanted.current.isDrawn) : besideChat(now, there.right), 0, 0, page()));
      if (isLaid && isOwn && (!wasLaid || now?.left !== place!.left || now.top !== place!.top)) hears?.();
    };
    /** The pointer is followed on the window: it can leave what it began on. */
    const drag = (to: typeof moved) => (e: ReactPointer) => {
      // On a button in the head it is a press on that.
      if (e.button !== 0 || e.ctrlKey || !place || (e.target as Element).closest("button")) return;
      letGo.current?.();
      const [from, x, y, id] = [place, e.clientX, e.clientY, e.pointerId];
      const go = (now: PointerEvent) => {
        if (now.pointerId !== id) return;
        isOwn = false;
        lay(to(from, now.clientX - x, now.clientY - y, page()));
      };
      const end = (now?: PointerEvent) => {
        if (now && now.pointerId !== id) return;
        removeEventListener("pointermove", go);
        removeEventListener("pointerup", end);
        removeEventListener("pointercancel", end);
        letGo.current = null;
      };
      addEventListener("pointermove", go);
      addEventListener("pointerup", end);
      addEventListener("pointercancel", end);
      letGo.current = end;
    };
    return {
      find,
      keepOff(bob: Bob | null, elements: readonly string[]) {
        lit = () => bob?.areaOf(elements) ?? null;
        find();
      },
      onPlaced: (then: (() => void) | null) => void (hears = then),
      move: drag(moved),
      resize: drag(grown),
    };
  }, [frame]);

  useLayoutEffect(() => {
    does.find();
    // An edge that is pulled changes a panel and not what it lies over, and a new drawing has a canvas of its own.
    const sizes = new ResizeObserver(does.find);
    for (const each of [".workspace", ".work", ".document", ".document .do", ".chat"].map((one) => document.querySelector(one))) if (each) sizes.observe(each);
    sizes.observe(document.documentElement);
    return () => sizes.disconnect();
  }, [does, panels]);
  useLayoutEffect(() => () => letGo.current?.(), []);
  return does;
}
