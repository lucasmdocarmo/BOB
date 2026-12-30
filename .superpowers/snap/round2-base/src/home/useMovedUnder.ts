// A press that was meant for what lay under the pointer before the page moved.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

type Spot = { x: number; y: number };

/** So many pixels are a move. A hand that only presses moves the pointer by one or two. */
const MOVED = 4;

/**
 * Whether something has come to lie under a pointer that rests: from a change of `place` until the pointer moves, the page is scrolled, or `lift`
 * is called. `place` says where things stand, and is asked each time the component is drawn. Whatever moves them has to draw it. Scrolling is no
 * such change. `isHeld` is the same for what is drawn, a moment later: a press goes by `isMovedUnder`.
 */
export function useMovedUnder(place: () => string): { isMovedUnder: () => boolean; isHeld: boolean; lift: () => void } {
  const [isHeld, setIsHeld] = useState(false);
  const pointer = useRef<Spot | null>(null);
  const restsAt = useRef<Spot | null>(null);
  const stood = useRef<string | null>(null);
  const lift = useCallback(() => {
    restsAt.current = null;
    setIsHeld(false);
  }, []);
  useEffect(() => {
    // WebKit tells of a move after a change of the page too, at the same place: only another place counts.
    const follow = ({ clientX: x, clientY: y }: PointerEvent) => {
      pointer.current = { x, y };
      const from = restsAt.current;
      if (from && Math.hypot(x - from.x, y - from.y) > MOVED) lift();
    };
    const names = ["pointermove", "pointerdown"] as const;
    for (const name of names) window.addEventListener(name, follow, true);
    window.addEventListener("wheel", lift, true);
    return () => {
      for (const name of names) window.removeEventListener(name, follow, true);
      window.removeEventListener("wheel", lift, true);
    };
  }, [lift]);
  useLayoutEffect(() => {
    const now = place();
    if (stood.current !== null && stood.current !== now) {
      restsAt.current = pointer.current;
      setIsHeld(pointer.current !== null);
    }
    stood.current = now;
  });
  return { isMovedUnder: () => restsAt.current !== null, isHeld, lift };
}
