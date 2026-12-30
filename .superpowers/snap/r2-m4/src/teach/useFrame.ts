// The place of the window that teaches: it finds one by itself, until the learner moves it or makes it larger. What it goes by is measured
// each time, for the panels beside the canvas have no fixed width.
import { useLayoutEffect, useMemo, useRef, type PointerEvent as ReactPointer, type RefObject } from "react";
import type { Bob } from "../canvas/bob.ts";
import { grown, moved, placeFor, type Area, type Place, type Size } from "./place.ts";

/** So far from the edges of the canvas, and from its top, where the tools are. */
const OFF = 12;
const TOOLS = 64;

/** What of the canvas is to be seen, between the panels. Without a canvas the whole page. */
function room(): Area {
  const at = (document.querySelector(".workspace") ?? document.querySelector(".work") ?? document.body).getBoundingClientRect();
  // In a narrow window they lie over the canvas.
  const [text, chat] = [".document.over", ".chat.over"].map((panel) => document.querySelector(panel)?.getBoundingClientRect());
  return { left: Math.max(at.left, text?.right ?? 0) + OFF, top: at.top + TOOLS, right: Math.min(at.right, chat?.left ?? innerWidth) - OFF, bottom: at.bottom - OFF };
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

export function useFrame(frame: RefObject<HTMLElement | null>, size: Size): Frame {
  const wanted = useRef(size);
  wanted.current = size;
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
      const [now, wasLaid] = [place, isLaid];
      lay(isOwn || !now ? moved(placeFor(wanted.current, room(), lit()), 0, 0, page()) : moved(now, 0, 0, page()));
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
    // The panels beside the canvas come, go and change their width, and a new drawing has a canvas of its own.
    const sizes = new ResizeObserver(does.find);
    for (const each of [document.querySelector(".workspace"), document.querySelector(".work"), document.documentElement]) if (each) sizes.observe(each);
    return () => {
      sizes.disconnect();
      letGo.current?.();
    };
  }, [does]);
  return does;
}
