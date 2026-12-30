// The edge between a panel and the canvas. The learner pulls it to make the panel wider or narrower, moves it with the arrow keys, and a
// double click gives the panel its usual width back.
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { keepFocus } from "../canvas/field.ts";
import { keepKeys } from "../canvas/scene.ts";
import { CHAT, DOCUMENT, fitted, mostOf, type Wants, type Widths } from "../challenge/layout.ts";
import { widths } from "../challenge/widths.ts";
import { useWidth } from "../chat/shown.ts";
import "../styles/edge.css";

/** How far one arrow key moves it. */
const STEP = 24;
/** What ends a pull of the pointer that began it. */
const ENDS = ["pointerup", "pointercancel", "lostpointercapture"] as const;
const PANEL = { document: { ...DOCUMENT, name: "document" }, chat: { ...CHAT, name: "chat" } };

/** It stands in the `.body` of a board just before its panel, so that the Tab key goes from a panel where it went without edges. The panel's width is the variable `--document` or `--chat` of the `.board`. */
export function Edge({ of, wants }: { of: keyof Widths; wants: Wants }): ReactNode {
  const { usual, least, name } = PANEL[of];
  const shown = useWidth(of, wants);
  const bar = useRef<HTMLDivElement>(null);
  /** Lets go of the edge, while it is held. */
  const letGo = useRef<(() => void) | null>(null);
  /** How wide the panel is in this window, and how wide it can be. Asked anew each time: between two moves nothing is drawn yet. */
  const now = () => {
    const all = fitted(innerWidth, wants, widths.now());
    return { width: all[of], most: mostOf(innerWidth, wants, all)[of] };
  };
  const { most } = now();

  // Straight on the screen: the panels follow the pointer, and the board and the chat are not drawn anew for each step of it.
  useLayoutEffect(() => bar.current?.closest<HTMLElement>(".board")?.style.setProperty(`--${of}`, `${shown}px`), [of, shown]);
  // The panel can go while its edge is held.
  useEffect(() => () => letGo.current?.(), []);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    // With Ctrl the Mac opens a menu, and the release never comes.
    if (e.button !== 0 || e.ctrlKey || letGo.current) return;
    const { currentTarget: edge, pointerId, pointerType } = e;
    const { width: from, most: limit } = now();
    const start = e.clientX;
    let to = from;
    const move = (at: globalThis.PointerEvent) => {
      // `buttons` is not asked whether one is still held: the Mac window can say none is, in the middle of a pull (see palette/useDrag.ts).
      if (at.pointerId !== pointerId) return;
      const by = of === "document" ? at.clientX - start : start - at.clientX;
      const next = Math.round(Math.max(least, Math.min(limit, from + by)));
      if (next === to) return;
      to = next;
      widths.pull({ [of]: to });
    };
    const stop = () => {
      letGo.current = null;
      window.removeEventListener("pointermove", move, true);
      for (const name of ENDS) window.removeEventListener(name, over, true);
      window.removeEventListener("pointerdown", again, true);
      window.removeEventListener("blur", end);
      window.removeEventListener("keydown", key, true);
      edge.classList.remove("held");
    };
    const end = () => {
      stop();
      // A press that moved nothing chooses nothing: in a small window the panel may be narrower than the learner wants it.
      if (to !== from) widths.keep({ [of]: to });
      else widths.pull(null);
    };
    const over = (at: globalThis.PointerEvent) => {
      if (at.pointerId === pointerId) end();
    };
    // A new press of the same kind says that the end of this one was never told. A second finger is not the first of its kind.
    const again = (at: globalThis.PointerEvent) => {
      if (at.isPrimary && at.pointerType === pointerType) end();
    };
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Not for the drawing either, nor for macOS, which would leave full screen.
      e.preventDefault();
      e.stopPropagation();
      stop();
      widths.pull(null);
    };
    letGo.current = end;
    window.addEventListener("pointermove", move, true);
    for (const name of ENDS) window.addEventListener(name, over, true);
    window.addEventListener("pointerdown", again, true);
    window.addEventListener("blur", end);
    window.addEventListener("keydown", key, true);
    edge.classList.add("held");
    try {
      // The pointer keeps its look over the canvas, and is heard of outside the window.
      edge.setPointerCapture(pointerId);
    } catch {
      // Without it the window still hears of all that happens in it.
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    keepKeys(e);
    // Nothing here closes by it, and macOS would leave full screen.
    if (e.key === "Escape") e.preventDefault();
    if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    if (letGo.current) return;
    const { width, most: limit } = now();
    // The arrow is the way of the edge: to the left the document gets narrower, and the chat wider.
    const by = (e.key === "ArrowRight") === (of === "document") ? STEP : -STEP;
    const next = Math.max(least, Math.min(limit, width + by));
    if (next !== width) widths.keep({ [of]: next });
  };

  return (
    <div
      ref={bar}
      className={`edge of-${of}${wants.view === "document" ? " beside-page" : ""}`}
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={`Width of the ${name}`}
      aria-valuemin={least}
      aria-valuemax={most}
      aria-valuenow={shown}
      aria-valuetext={`${shown} pixels`}
      title="Drag to resize. Double-click to reset."
      onMouseDown={keepFocus}
      onPointerDown={onPointerDown}
      onDoubleClick={() => widths.keep({ [of]: usual })}
      onKeyDown={onKeyDown}
    />
  );
}
