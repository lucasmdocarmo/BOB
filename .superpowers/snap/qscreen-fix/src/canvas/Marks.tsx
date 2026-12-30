import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Mark } from "./floating.ts";

const LOOSE = "Not connected, so Claude can't see it";
/** How near the pointer comes to a ring before it says what it means. */
const NEAR = 10;
/** The room that the tooltip needs to the right of its ring, and below it. */
const TIP = { width: 250, height: 60 };

const at = ({ left, top }: Mark) => ({ transform: `translate(${left}px, ${top}px)` });

/** The dots of what has a note, and a ring at every loose end of an arrow. All of them let a press through to the drawing. */
export function Marks({ notes, loose }: { notes: readonly Mark[]; loose: readonly Mark[] }): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState<string | null>(null);
  const rings = useRef(loose);
  useEffect(() => {
    rings.current = loose;
  });

  // A ring takes no clicks, because the learner takes hold of the arrow's end just there. So it hears of no pointer either,
  // and its tooltip goes by where the pointer is over the canvas.
  const isWatching = loose.length > 0;
  useEffect(() => {
    if (!isWatching) return;
    const move = (e: PointerEvent) => {
      const { left = 0, top = 0 } = box.current?.getBoundingClientRect() ?? {};
      const isLooking = e.target instanceof HTMLCanvasElement && e.buttons === 0;
      const ring = isLooking && rings.current.find((r) => Math.hypot(left + r.left - e.clientX, top + r.top - e.clientY) <= NEAR);
      setNear(ring ? ring.id : null);
    };
    // On a scroll the rings move away under the pointer, and no move follows.
    const scroll = () => setNear(null);
    const stop = new AbortController();
    window.addEventListener("pointermove", move, stop);
    window.addEventListener("pointerdown", move, stop);
    window.addEventListener("wheel", scroll, { signal: stop.signal, capture: true, passive: true });
    // The pointer has left the window: no move follows.
    document.documentElement.addEventListener("pointerleave", move, stop);
    return () => stop.abort();
  }, [isWatching]);

  const told = loose.find((ring) => ring.id === near);
  // Under its ring, and so that no edge of the canvas cuts it off.
  const { clientWidth = 0, clientHeight = 0 } = box.current ?? {};
  const sides = told && [told.left > clientWidth - TIP.width && "to-left", told.top > clientHeight - TIP.height && "over"].filter(Boolean).join(" ");
  return (
    <div className="marks" ref={box}>
      {notes.map((note) => (
        <i key={note.id} className="note-dot" role="img" aria-label={`${note.of}: has a note`} style={at(note)} />
      ))}
      {loose.map((ring) => (
        <i key={ring.id} className="loose-end" role="img" aria-label={`${ring.of}. ${LOOSE}`} style={at(ring)} />
      ))}
      {told && (
        <div className="mark-tip" aria-hidden="true" style={at(told)}>
          <span className={sides}>{LOOSE}</span>
        </div>
      )}
    </div>
  );
}
