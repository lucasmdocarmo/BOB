// Counts what makes a drawing hard to read, by nothing but what shows: boxes and lines. It shares no code with what draws the
// arrows, or a fault in that would hide itself here.
type Box = { x: number; y: number; width: number; height: number };
type Point = readonly [number, number];
export type Shown = {
  /** Pieces, and what else no arrow may run through: the tag of a group. */
  pieces: readonly { id: string; box: Box }[];
  /** `from` and `to` are the ids of what it joins, `words` the box of what is written on it. */
  arrows: readonly { id: string; from: string; to: string; way: readonly Point[]; words: Box | null }[];
};
/** What is wrong, in words: arrows through pieces, words that lie on something, arrows on each other. And where two of them cross. */
export type Judged = { through: string[]; words: string[]; along: string[]; crossings: string[] };

/** The letters stand this far within their box, and an end this near to its own piece belongs there. */
const LEAD = 2;
const HAIR = 1;
/** Nearer than this to a piece that is not its own an arrow seems to touch it. */
const TOUCH = 8;
/** And so do words that are nearer than this. */
const CLOSE = 3;

const less = ({ x, y, width, height }: Box, by: number): Box => ({ x: x + by, y: y + by, width: width - 2 * by, height: height - 2 * by });
const meet = (a: Box, b: Box): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const stretches = (way: readonly Point[]): (readonly [Point, Point])[] => way.slice(1).map((to, n) => [way[n]!, to] as const);
/** On which side of the line from a to b a point lies. */
const side = ([ax, ay]: Point, [bx, by]: Point, [x, y]: Point): number => Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));

function cuts([a, b]: readonly [Point, Point], box: Box): boolean {
  const { x, y, width, height } = box;
  const isIn = ([px, py]: Point) => px > x && px < x + width && py > y && py < y + height;
  if (isIn(a) || isIn(b)) return true;
  const corners: Point[] = [[x, y], [x + width, y], [x + width, y + height], [x, y + height]];
  if (Math.max(a[0], b[0]) <= x || Math.min(a[0], b[0]) >= x + width || Math.max(a[1], b[1]) <= y || Math.min(a[1], b[1]) >= y + height) return false;
  return new Set(corners.map((corner) => side(a, b, corner))).size > 1;
}
const lies = (way: readonly Point[], box: Box): boolean => stretches(way).some((each) => cuts(each, box));

/** Two stretches in one line that share more than a corner. */
function isOneLine([a, b]: readonly [Point, Point], [c, d]: readonly [Point, Point]): boolean {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (length < 1) return false;
  const [dx, dy] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  const at = ([x, y]: Point) => [(x - a[0]) * dx + (y - a[1]) * dy, Math.abs((x - a[0]) * dy - (y - a[1]) * dx)] as const;
  const [[from, off], [to, other]] = [at(c), at(d)];
  return off < 3 && other < 3 && Math.min(length, Math.max(from, to)) - Math.max(0, Math.min(from, to)) > 6;
}
const isCrossing = ([a, b]: readonly [Point, Point], [c, d]: readonly [Point, Point]): boolean => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;

export function judged({ pieces, arrows }: Shown): Judged {
  const found: Judged = { through: [], words: [], along: [], crossings: [] };
  for (const [n, { id, from, to, way, words }] of arrows.entries()) {
    for (const piece of pieces) {
      // Its own two it only touches.
      const box = piece.id === from || piece.id === to ? less(piece.box, HAIR) : less(piece.box, -TOUCH);
      if (lies(way, box)) found.through.push(`${id} through ${piece.id}`);
      if (words && meet(less(words, -CLOSE), piece.box)) found.words.push(`words of ${id} on ${piece.id}`);
    }
    for (const [k, other] of arrows.entries()) {
      if (k === n) continue;
      if (words && lies(other.way, less(words, LEAD))) found.words.push(`words of ${id} on ${other.id}`);
      if (k < n) continue;
      if (words && other.words && meet(less(words, LEAD), less(other.words, LEAD))) found.words.push(`words of ${id} on those of ${other.id}`);
      const pairs = stretches(way).flatMap((one) => stretches(other.way).map((two) => [one, two] as const));
      if (pairs.some(([one, two]) => isOneLine(one, two))) found.along.push(`${id} along ${other.id}`);
      for (const [one, two] of pairs) if (isCrossing(one, two)) found.crossings.push(`${id} across ${other.id}`);
    }
  }
  return found;
}

export const countOf = ({ through, words, along, crossings }: Judged): string => `${through.length} through, ${words.length} words, ${along.length} along, ${crossings.length} crossings`;
