// The soft light on what the newest explanation in the chat names. It lies in BOB's own layer over the canvas, so nothing of it is in the
// drawing, saved, or a step for undo. A wide band without an edge, and it stands still: the marks of a proposal are thin dashed lines
// with a sign, and the two are often on the board together.
import type { ReactNode } from "react";
import { isPlaced } from "../pieces/bob.ts";
import { placeOf } from "../pieces/reach.ts";
import { wayFor } from "../teach/Along.tsx";
import type { Drawing } from "./floating.ts";

/** Between a part and its light, and as wide is the light, in the board's own measure. Zoomed far out it is still so many pixels wide. */
const OFF = 3;
const BAND = { wide: 9, least: 6 };

export function Soft({ glow, drawing }: { glow: readonly string[]; drawing: Drawing }): ReactNode {
  const { elements, scrollX, scrollY, zoom, width, height } = drawing;
  const lit = glow.flatMap((id) => elements.find((e) => e.id === id && !e.isDeleted) ?? []);
  if (lit.length === 0) return null;
  const band = Math.max(BAND.wide, BAND.least / zoom);
  const around = OFF + band / 2;
  return (
    <svg className="glow" aria-hidden="true" width={width} height={height} viewBox={`${-scrollX} ${-scrollY} ${width / zoom} ${height / zoom}`} strokeWidth={band}>
      {lit.map((e) => {
        if (e.type === "arrow") return <path key={e.id} data-lights={e.id} d={wayFor(e, elements).line} />;
        const box = placeOf(e.id, elements);
        return box && isPlaced(box) && <rect key={e.id} data-lights={e.id} x={box.x - around} y={box.y - around} width={box.width + 2 * around} height={box.height + 2 * around} rx={14} />;
      })}
    </svg>
  );
}
