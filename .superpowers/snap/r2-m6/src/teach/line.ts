// The line that lies over an arrow while its step shows, as the path of an SVG. It goes where Excalidraw 0.18.1 draws the arrow.
import type { Point } from "../pieces/bob.ts";

export type Bend = "sharp" | "right-angles" | "curved";
/** So round are the corners of a right-angle arrow, or half of the shorter stretch. */
const ROUND = 16;

const say = ([x, y]: Point): string => `${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`;
const far = ([ax, ay]: Point, [bx, by]: Point): number => Math.hypot(bx - ax, by - ay);
/** The point that lies so far from the first one on the way to the other. */
function towards(from: Point, to: Point, by: number): Point {
  const share = by / (far(from, to) || 1);
  return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
}

export function lineThrough(points: readonly Point[], bend: Bend): string {
  const [start, ...rest] = points;
  if (!start || rest.length === 0) return "";
  if (bend === "curved" && rest.length > 1) {
    const at = (n: number): Point => points[Math.max(0, Math.min(n, points.length - 1))]!;
    const by = (n: number, sign: 1 | -1): Point => [0, 1].map((axis) => at(n)[axis]! + (sign * (at(n + 1)[axis]! - at(n - 1)[axis]!)) / 6) as Point;
    return `M${say(start)}${rest.map((to, n) => `C${say(by(n, 1))} ${say(by(n + 1, -1))} ${say(to)}`).join("")}`;
  }
  const lines = rest.map((to, n) => {
    const [from, next] = [points[n]!, points[n + 2]];
    if (bend !== "right-angles" || !next) return `L${say(to)}`;
    const round = Math.min(ROUND, far(from, to) / 2, far(to, next) / 2);
    return `L${say(towards(to, from, round))}Q${say(to)} ${say(towards(to, next, round))}`;
  });
  return `M${say(start)}${lines.join("")}`;
}
