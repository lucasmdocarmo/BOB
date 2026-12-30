// Whether the learner has touched what the lesson drew. A later chapter takes away what it has no more, but nothing that the learner
// has made their own. So each thing keeps with its mark how the lesson has left it, and here that is held against how it is now.
import { bobOf, boxOf, roleOf, type Body, type Box, type El, type Point } from "./bob.ts";
import { LOOKS, inkFor } from "./look.ts";
import { figureOf } from "./piece.ts";
import { STYLES } from "./style.ts";

type Place = Omit<Box, "id">;
/** How the lesson has left a thing. `at` is the middle of a piece, as it would be if the design had never been moved as a whole. */
export type Left = { look: string; bends: number; at?: Point };
/** Where BOB has left the frame, and how far the learner had moved the whole design by then. */
export type Moored = { box: Place; by: Point };

const isPoint = (value: unknown): value is Point => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);
/** What a mark says of it. Undefined when that cannot be read: such a thing counts as touched. */
export function leftIn(value: unknown): Left | undefined {
  const left = value as Partial<Left> | null | undefined;
  if (typeof left !== "object" || left === null || typeof left.look !== "string" || !Number.isInteger(left.bends)) return undefined;
  return { look: left.look, bends: left.bends!, ...(isPoint(left.at) && { at: [...left.at] }) };
}
export function mooredIn(value: unknown): Moored | undefined {
  const moored = value as Partial<Moored> | null | undefined;
  if (typeof moored !== "object" || moored === null || !isPoint(moored.by) || typeof moored.box !== "object" || moored.box === null) return undefined;
  const { x, y, width, height } = moored.box;
  return [x, y, width, height].every(Number.isFinite) ? { box: { x, y, width, height }, by: [...moored.by] } : undefined;
}

/** A colour without the look of the board: both inks are one. */
const colourOf = (e: El): string => inkFor("light", (e.strokeColor ?? "").toLowerCase());
const lettersOf = ({ fontFamily }: El): unknown => (fontFamily === STYLES.icon.fontFamily || fontFamily === STYLES.drawn.fontFamily ? "" : fontFamily);
const roughOf = ({ roughness }: El): unknown => (roughness === STYLES.icon.roughness || roughness === STYLES.drawn.roughness ? "" : roughness);

/**
 * How a piece or an arrow looks, so far as only the learner changes that. Dark or light, icons or drawn makes no difference: BOB
 * draws the parts of a piece anew then, all of them in ink.
 */
function lookOf(e: El, all: readonly El[]): string {
  if (e.type === "arrow") {
    const words = all.filter((text) => !text.isDeleted && text.type === "text" && text.containerId === e.id);
    const line = [colourOf(e), e.strokeStyle, e.strokeWidth, e.opacity, roughOf(e), e.startArrowhead ?? null, e.endArrowhead, e.elbowed === true, e.roundness?.type ?? null, e.locked === true];
    return JSON.stringify([line, words.map((text) => [colourOf(text), text.opacity, text.fontSize, lettersOf(text)])]);
  }
  const { owner, catalogue, kind, generic, technology, note, alone } = bobOf(e) as Body;
  const parts = all.filter((part) => !part.isDeleted && bobOf(part)?.owner === owner);
  const colours = parts.filter((part) => part.id !== e.id && part.type !== "image").flatMap((part) => [colourOf(part), ...(part.type === "text" ? [] : [part.backgroundColor])]);
  const rest = parts.flatMap((part) => [part.opacity ?? 100, part.locked === true, part.type === "text" ? lettersOf(part) : ""]);
  const once = (values: readonly unknown[]) => [...new Set(values.map((value) => JSON.stringify(value) ?? ""))].sort();
  return JSON.stringify([catalogue, kind, generic, technology, note, alone === true, once(colours.filter((colour) => colour !== "transparent" && colour !== LOOKS.light.ink)), once(rest)]);
}
/** The bends that stay where a hand has moved them, or BOB when it drew the arrow. An arrow without right angles has all its points so. */
const bendsOf = (e: El): number => (e.type !== "arrow" ? 0 : e.elbowed ? (e.fixedSegments?.length ?? 0) : (e.points?.length ?? 0));

const middleOf = (e: El): Point => {
  const { x, y, width, height } = figureOf(e);
  return [x + width / 2, y + height / 2];
};
/** How a thing is now, for its mark. `by` is how far the whole design was moved. */
export function leftAs(e: El, all: readonly El[], by: Point): Left {
  const left: Left = { look: lookOf(e, all), bends: bendsOf(e) };
  if (roleOf(e) !== "body") return left;
  const [x, y] = middleOf(e);
  return { ...left, at: [x - by[0], y - by[1]] };
}

/** So little is no move: BOB puts a piece right by parts of a pixel when its words are measured. */
const STILL = 1.5;
const isNear = (a: Point, b: Point): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) < STILL;
/**
 * How far the learner has moved the whole design, which touches no piece of it: as far as its frame, which takes all in it along.
 * Without a frame all pieces have to have moved alike, and one alone tells nothing.
 */
export function movedBy(frame: { e: El; moored: Moored | undefined } | null, pieces: readonly { e: El; left: Left | undefined }[]): Point {
  if (frame?.moored) {
    const { box, by } = frame.moored;
    const now = boxOf(frame.e);
    // One that was made larger or smaller has not moved.
    const isMoved = isNear([now.width, now.height], [box.width, box.height]);
    return isMoved ? [by[0] + now.x - box.x, by[1] + now.y - box.y] : by;
  }
  const moves = pieces.flatMap(({ e, left }): Point[] => {
    if (!left?.at) return [];
    const [x, y] = middleOf(e);
    return [[x - left.at[0], y - left.at[1]]];
  });
  const [first] = moves;
  return first && moves.length > 1 && moves.every((move) => isNear(move, first)) ? first : [0, 0];
}

/** Whether a piece or an arrow is not as the lesson has left it: its look, its place, its bends, or a group that it was put into. Words and ends are not looked at. */
export function isAltered(e: El, left: Left | undefined, all: readonly El[], by: Point): boolean {
  if (!left || left.look !== lookOf(e, all) || bendsOf(e) > left.bends) return true;
  // The parts of a piece are one group already.
  if (e.groupIds.length > (e.type === "arrow" ? 0 : 1)) return true;
  if (e.type === "arrow") return false;
  const [x, y] = middleOf(e);
  return !left.at || !isNear([x - by[0], y - by[1]], left.at);
}
