// From Owl. Dragging a thing: it follows the pointer itself instead of using the browser's drag and drop, whose events
// the Mac window takes for files dropped from outside. So it works alike in the window, on Windows and with a finger.

import { useCallback, useEffect, useRef, type PointerEvent as ReactPointer } from "react";

/** How far the pointer moves before a press is a drag and not a click. */
const START_PX = 4;

/** A browser sends a click after a drag that is let go of, or given up, over the thing it began on. That is no click. */
function swallowClick() {
  const swallow = (e: MouseEvent) => {
    // A click from the keyboard has no count of presses, and is meant.
    if (e.detail > 0) {
      e.preventDefault();
      e.stopPropagation();
    }
    done();
  };
  const done = () => {
    window.removeEventListener("click", swallow, true);
    window.removeEventListener("pointerdown", done, true);
  };
  window.addEventListener("click", swallow, true);
  // No click came: the next press is a new one.
  window.addEventListener("pointerdown", done, true);
}

type Options<S> = {
  /** Where `id` would land if let go of with the pointer here; null for nowhere. */
  at: (id: string, x: number, y: number) => S | null;
  /** Let go of, over a place to land, and where in the window the pointer was then. */
  drop: (id: string, spot: S, x: number, y: number) => void;
  /** When the thing itself follows the pointer, not a label: told where the pointer is, and at the end that it is over. */
  carry?: { to: (x: number, y: number) => void; over: () => void };
};

/** `start` goes on the press. What follows the pointer is `picture` with its middle under it, or without one the name beside it. */
export function useDrag<S extends object>(options: Options<S>) {
  // The newest ones, should the screen be drawn again during a drag.
  const latest = useRef(options);
  latest.current = options;
  const giveUp = useRef<(() => void) | null>(null);
  useEffect(() => () => giveUp.current?.(), []);

  const start = useCallback((e: ReactPointer<HTMLElement>, id: string, name: string, picture?: string) => {
    // The first button alone: with Ctrl or another, the Mac opens a menu, and the release never comes.
    if (e.button !== 0 || e.ctrlKey || giveUp.current) return;
    // No text is selected and nothing is focused by the press.
    e.preventDefault();
    const { pointerId, pointerType, clientX: fromX, clientY: fromY } = e;
    let isDragged = false;
    let label: HTMLElement | null = null;

    // Every pointer event is asked whose it is: a second finger or a palm does not steer or end the drag.
    const move = (m: PointerEvent) => {
      // `buttons` is not asked whether one is still held: the Mac window can say none is, in the middle of a drag.
      if (m.pointerId !== pointerId) return;
      const [x, y] = [m.clientX, m.clientY];
      if (!isDragged) {
        if (Math.hypot(x - fromX, y - fromY) < START_PX) return;
        isDragged = true;
        document.body.classList.add("drag-on");
      }
      m.preventDefault();
      const { carry } = latest.current;
      if (carry) return carry.to(x, y);
      if (!label) {
        label = document.createElement("div");
        label.className = "drag-label";
        if (picture) {
          const image = document.createElement("img");
          image.src = picture;
          image.alt = "";
          label.classList.add("pictured");
          label.append(image);
        } else label.textContent = name;
        document.body.append(label);
      }
      // Half of the picture's own size back and up, or a little beside the pointer.
      label.style.transform = picture ? `translate(${x}px, ${y}px) translate(-50%, -50%)` : `translate(${x + 14}px, ${y + 10}px)`;
    };
    // Ends the drag, or the press that has not become one. Nothing is placed by this.
    const finish = (clickMayFollow: boolean) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("pointerdown", again, true);
      window.removeEventListener("contextmenu", end, true);
      window.removeEventListener("blur", end);
      window.removeEventListener("keydown", key, true);
      giveUp.current = null;
      if (!isDragged) return;
      label?.remove();
      document.body.classList.remove("drag-on");
      latest.current.carry?.over();
      if (clickMayFollow) swallowClick();
    };
    const end = () => finish(true);
    // A new press of the same pointer says that the release of this one was never reported. Its click is its own, and
    // stays. A second finger is not the first of its kind, and a palm beside a pen is of another kind.
    const again = (p: PointerEvent) => {
      if (p.isPrimary && p.pointerType === pointerType) finish(false);
    };
    const up = (u: PointerEvent) => {
      if (u.pointerId !== pointerId) return;
      const dragged = isDragged;
      end();
      if (!dragged) return;
      // Where it was let go of, which the last move need not have said.
      const spot = latest.current.at(id, u.clientX, u.clientY);
      if (spot) latest.current.drop(id, spot, u.clientX, u.clientY);
    };
    const cancel = (c: PointerEvent) => {
      if (c.pointerId === pointerId) end();
    };
    const key = (k: KeyboardEvent) => {
      if (k.key !== "Escape") return;
      // Escape has an action of its own in the search field, which would clear it.
      k.preventDefault();
      k.stopPropagation();
      end();
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("pointerdown", again, true);
    window.addEventListener("contextmenu", end, true);
    window.addEventListener("blur", end);
    window.addEventListener("keydown", key, true);
    giveUp.current = end;
  }, []);

  return { start };
}
