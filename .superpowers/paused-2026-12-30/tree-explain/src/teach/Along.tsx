// The light on the drawing while a step is taught: a veil over all that the step is not about, its arrows in blue, and a dot that goes the
// way of the first one. It lies in BOB's own layer over the canvas, so nothing of it is in the drawing, saved, or a step for undo.
import { useEffect, useId, useRef, type ReactNode } from "react";
import type { Drawing } from "../canvas/floating.ts";
import { boxOf, drawnPoints, isPlaced, type Box, type El } from "../pieces/bob.ts";
import { placeOf } from "../pieces/reach.ts";
import { lineThrough } from "./line.ts";
import { useStill } from "./still.ts";
import "./teach.css";

type Place = Omit<Box, "id">;
/** So much around a part stays bright, in the board's own measure: its lines are rough, and reach over its box. */
const AROUND = 8;
/** The dot goes so far in a second, but no way takes less or more time than this, in ms. Then it rests, and goes again. */
const PACE = 260;
const [SHORTEST, LONGEST, REST] = [1200, 3200, 500];
/** Where it stands when nothing may move: past the beginning, and before the words in the middle. */
const STANDS = 0.3;

type Way = { id: string; line: string; isLater: boolean; heads: [start: boolean, end: boolean]; words: Place[] };

/** How an arrow lies on the board, for a line over it. */
export function wayFor(arrow: El, all: readonly El[]): Way {
  const bend = arrow.elbowed ? "right-angles" : arrow.roundness ? "curved" : "sharp";
  return {
    id: arrow.id,
    line: lineThrough(drawnPoints({ ...arrow, points: arrow.points ?? [] }), bend),
    isLater: arrow.strokeStyle !== undefined && arrow.strokeStyle !== "solid",
    heads: [Boolean(arrow.startArrowhead), Boolean(arrow.endArrowhead)],
    words: all.filter((e) => !e.isDeleted && e.type === "text" && e.containerId === arrow.id).map(boxOf).filter(isPlaced),
  };
}

const Hole = ({ box: { x, y, width, height }, around, round }: { box: Place; around: number; round: number }): ReactNode => (
  <rect x={x - around} y={y - around} width={width + 2 * around} height={height + 2 * around} rx={round} fill="black" />
);

/** It is told where to go directly and not through React: sixty times a second nothing else changes. */
function Dot({ line, zoom }: { line: string; zoom: number }): ReactNode {
  const way = useRef<SVGPathElement>(null);
  const dot = useRef<SVGCircleElement>(null);
  const isStill = useStill();
  useEffect(() => {
    const [along, it] = [way.current, dot.current];
    if (!along || !it) return;
    const length = along.getTotalLength();
    const to = (share: number) => {
      const { x, y } = along.getPointAtLength(length * share);
      it.setAttribute("cx", String(x));
      it.setAttribute("cy", String(y));
    };
    if (isStill) return to(STANDS);
    const takes = Math.max(SHORTEST, Math.min((length / PACE) * 1000, LONGEST));
    const began = performance.now();
    let frame = 0;
    const go = () => {
      const share = Math.min(1, ((performance.now() - began) % (takes + REST)) / takes);
      // Slower at both ends, where it leaves one part and comes to the other.
      to(share * share * (3 - 2 * share));
      frame = requestAnimationFrame(go);
    };
    go();
    return () => cancelAnimationFrame(frame);
  }, [line, isStill]);
  return (
    <>
      <path ref={way} d={line} fill="none" stroke="none" />
      <circle ref={dot} className="dot" r={Math.max(8, 7 / zoom)} />
    </>
  );
}

export function Along({ spot, drawing }: { spot: readonly string[]; drawing: Drawing }): ReactNode {
  const id = useId().replace(/\W/g, "");
  const { elements, scrollX, scrollY, zoom, width, height } = drawing;
  const lit = spot.flatMap((each) => elements.find((e) => e.id === each && !e.isDeleted) ?? []);
  const ways = lit.filter((e) => e.type === "arrow").map((e) => wayFor(e, elements)).filter(({ line }) => line !== "");
  const boxes = lit.filter((e) => e.type !== "arrow").flatMap((e) => placeOf(e.id, elements) ?? []).filter(isPlaced);
  // What the step was about can have been erased. Then nothing is dimmed: there is nothing to look at instead.
  if (ways.length + boxes.length === 0) return null;
  const words = ways.flatMap((way) => way.words);
  const all = { x: -scrollX, y: -scrollY, width: width / zoom, height: height / zoom };
  const thick = Math.max(4, 3 / zoom);
  return (
    <svg className="along" aria-hidden="true" width={width} height={height} viewBox={`${all.x} ${all.y} ${all.width} ${all.height}`}>
      <defs>
        <mask id={`${id}veil`} maskUnits="userSpaceOnUse" {...all}>
          <rect {...all} fill="white" />
          {boxes.map((box, n) => (
            <Hole key={n} box={box} around={AROUND} round={12} />
          ))}
          {words.map((box, n) => (
            <Hole key={`words ${n}`} box={box} around={3} round={4} />
          ))}
        </mask>
        {/* The words on an arrow stand in a gap of it. */}
        <mask id={`${id}line`} maskUnits="userSpaceOnUse" {...all}>
          <rect {...all} fill="white" />
          {words.map((box, n) => (
            <Hole key={n} box={box} around={3} round={4} />
          ))}
        </mask>
        <marker id={`${id}head`} markerUnits="userSpaceOnUse" markerWidth="40" markerHeight="40" viewBox="-20 -20 40 40" refX="0" refY="0" orient="auto-start-reverse">
          <path className="line" d="M-16 -9L0 0L-16 9" strokeWidth={thick} />
        </marker>
      </defs>
      <rect className="veil" {...all} mask={`url(#${id}veil)`} />
      <g mask={`url(#${id}line)`}>
        {ways.map(({ id: of, line, isLater, heads: [start, end] }) => (
          <path
            key={of}
            className="line"
            data-way={of}
            d={line}
            strokeWidth={thick}
            strokeDasharray={isLater ? "12 9" : undefined}
            markerStart={start ? `url(#${id}head)` : undefined}
            markerEnd={end ? `url(#${id}head)` : undefined}
          />
        ))}
      </g>
      {ways[0] && <Dot line={ways[0].line} zoom={zoom} />}
    </svg>
  );
}
