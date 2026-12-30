import { useEffect, useRef, useState, type KeyboardEvent as ReactKey, type PointerEvent as ReactPointer, type ReactNode } from "react";
import type { Box } from "../pieces/bob.ts";
import { resized, type Grip } from "../pieces/grips.ts";
import type { Bob } from "./bob.ts";
import { viewportCoordsToSceneCoords, type Editor } from "./editor.ts";
import { focusOn, keepFocus } from "./field.ts";

/** The corners last, so that they lie over the sides of a small group. */
const GRIPS: readonly [Grip, string][] = [
  ["n", "top side"],
  ["s", "bottom side"],
  ["w", "left side"],
  ["e", "right side"],
  ["nw", "top left corner"],
  ["ne", "top right corner"],
  ["sw", "bottom left corner"],
  ["se", "bottom right corner"],
];
/** The one that the Tab key reaches. The arrow keys move it both ways, which is all that a keyboard needs. */
const BY_KEYS: Grip = "se";
/** How far an arrow key moves it, on the board. With Shift by one. */
const FAR = 10;
const ARROWS: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

type Place = Omit<Box, "id">;
type Props = {
  editor: Editor;
  bob: Bob;
  owner: string;
  /** The id of the group's rectangle. */
  on: string;
  /** Told when the pointer takes hold of a grip, and when it lets go. */
  onHold: (isHeld: boolean) => void;
};

/** The eight grips of a selected group. While one is dragged an outline shows the new size; the board changes at the end, once. */
export function Grips({ editor, bob, owner, on, onHold }: Props): ReactNode {
  /** The group as it is, and as it is going to be. */
  const [sizes, setSizes] = useState<{ from: Place; to: Place } | null>(null);
  const giveUp = useRef<(() => void) | null>(null);
  useEffect(() => () => giveUp.current?.(), []);
  /** How far the arrow keys have moved the corner since the first of them went down. */
  const byKeys = useRef<[number, number] | null>(null);

  /** Read each time: an undo can change the group under the pointer. */
  const show = (grip: Grip, dx: number, dy: number): Place | null => {
    const from = editor.getSceneElements().find((e) => e.id === on);
    const to = from ? resized(from, grip, dx, dy) : null;
    setSizes(from && to ? { from, to } : null);
    return to;
  };
  const end = (to: Place | null) => {
    setSizes(null);
    if (to) bob.resize(owner, to);
  };

  const press = (e: ReactPointer, grip: Grip) => {
    // The first button alone: with Ctrl or another a Mac opens a menu, and the release never comes.
    if (e.button !== 0 || e.ctrlKey || giveUp.current) return;
    e.preventDefault();
    const { pointerId, pointerType } = e;
    // On the board and not on the screen: it can be scrolled and zoomed meanwhile.
    const at = (p: { clientX: number; clientY: number }) => viewportCoordsToSceneCoords(p, editor.getAppState());
    const start = at(e);
    let isMoved = false;
    const follow = (p: PointerEvent) => {
      const { x, y } = at(p);
      return show(grip, x - start.x, y - start.y);
    };
    const move = (p: PointerEvent) => {
      if (p.pointerId !== pointerId) return;
      isMoved = true;
      follow(p);
    };
    const up = (p: PointerEvent) => {
      if (p.pointerId !== pointerId) return;
      const to = isMoved ? follow(p) : null;
      stop();
      end(to);
    };
    const cancel = (p: PointerEvent) => p.pointerId === pointerId && drop();
    // A new press of the same pointer says that the release of this one was never reported. As in `useDrag`, `move` does not
    // ask whether a button is still held: the Mac window can say none is, in the middle of a drag.
    const again = (p: PointerEvent) => p.isPrimary && p.pointerType === pointerType && drop();
    const key = (k: KeyboardEvent) => {
      if (k.key !== "Escape") return;
      k.preventDefault(); // or macOS leaves full screen
      k.stopPropagation(); // or Excalidraw deselects the group
      drop();
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("pointerdown", again, true);
      window.removeEventListener("blur", drop);
      window.removeEventListener("keydown", key, true);
      giveUp.current = null;
      onHold(false);
    };
    const drop = () => {
      stop();
      end(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("pointerdown", again, true);
    window.addEventListener("blur", drop);
    window.addEventListener("keydown", key, true);
    giveUp.current = stop;
    onHold(true);
  };

  // A key held down is one change, like a drag: it is made when the key is let go of.
  const keyDown = (e: ReactKey) => {
    if (e.key === "Escape") {
      e.preventDefault(); // or macOS leaves full screen
      if (!byKeys.current) return focusOn(null);
      byKeys.current = null;
      return end(null);
    }
    if (!e.metaKey && (e.key === "Delete" || e.key === "Backspace")) {
      e.preventDefault();
      // As on the canvas, and that is where the focus goes on from: this grip may be gone after it.
      focusOn(null);
      return bob.erase();
    }
    // With Cmd held a Mac does not tell of an arrow key's release.
    if (e.key === "Meta") return keyDone();
    const way = ARROWS[e.key];
    if (!way || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    const [dx, dy] = byKeys.current ?? [0, 0];
    const by = e.shiftKey ? 1 : FAR;
    byKeys.current = [dx + way[0] * by, dy + way[1] * by];
    show(BY_KEYS, ...byKeys.current);
  };
  const keyDone = () => {
    if (!byKeys.current) return;
    const to = show(BY_KEYS, ...byKeys.current);
    byKeys.current = null;
    end(to);
  };

  const share = (part: number, whole: number) => `${(part / whole) * 100}%`;
  return (
    <div className="grips" data-on={on}>
      {sizes && (
        <div
          className="new-size"
          style={{
            left: share(sizes.to.x - sizes.from.x, sizes.from.width),
            top: share(sizes.to.y - sizes.from.y, sizes.from.height),
            width: share(sizes.to.width, sizes.from.width),
            height: share(sizes.to.height, sizes.from.height),
          }}
        />
      )}
      {GRIPS.map(([grip, name]) => (
        <button
          key={grip}
          type="button"
          className={`grip ${grip}`}
          aria-label={grip === BY_KEYS ? "Size of the group: change it with the arrow keys" : `Drag the ${name}`}
          tabIndex={grip === BY_KEYS ? 0 : -1}
          onPointerDown={(e) => press(e, grip)}
          onMouseDown={keepFocus}
          {...(grip === BY_KEYS && { onKeyDown: keyDown, onKeyUp: (e: ReactKey) => e.key in ARROWS && keyDone(), onBlur: keyDone })}
        />
      ))}
    </div>
  );
}
