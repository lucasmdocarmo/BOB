// Whether the learner has touched what the lesson drew. A later chapter takes away what it has no more, but nothing that the learner
// has made their own. So each thing keeps with its mark how the lesson has left it, and here that is held against how it is now.
import { bobOf, boxOf, roleOf, type Body, type Box, type El, type Point } from "./bob.ts";
import { LOOKS, inkFor } from "./look.ts";
import { figureOf } from "./piece.ts";
import { isFamilyColour } from "./family.ts";
import { LINES, STYLES, isLineOf, roughAs, shownBy } from "./style.ts";

type Place = Omit<Box, "id">;
/**
 * How the lesson has left a thing. `at` is the middle of a piece, as it would be if the design had never been moved as a whole. `more`
 * came later: marks from before it have none, and nothing is said by that. Of an arrow it is its link and the side at each end, of a
 * piece the look that it was drawn in and the lines of its parts. Last, what of it is as BOB draws since there are families.
 */
export type Left = { look: string; bends: number; more?: readonly string[]; at?: Point };
/** Where BOB has left the frame, and how far the learner had moved the whole design by then. */
export type Moored = { box: Place; by: Point };

const isPoint = (value: unknown): value is Point => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);
/** What a mark says of it. Undefined when that cannot be read: such a thing counts as touched. */
export function leftIn(value: unknown): Left | undefined {
  const left = value as Partial<Left> | null | undefined;
  if (typeof left !== "object" || left === null || typeof left.look !== "string" || !Number.isInteger(left.bends)) return undefined;
  const isMore = Array.isArray(left.more) && left.more.every((each) => typeof each === "string");
  return { look: left.look, bends: left.bends!, ...(isMore && { more: [...left.more!] }), ...(isPoint(left.at) && { at: [...left.at] }) };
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
/** How thick and how rough a line is. All the lines that BOB draws are one, those from before they were strong too: marks from then say it so. */
function lineOf(e: El): [unknown, unknown] {
  if (isLineOf("drawn", e)) return [LINES.before.strokeWidth, ""];
  const { strokeWidth, roughness } = e;
  return [strokeWidth, roughness === LINES.icon.roughness || roughness === LINES.before.roughness ? "" : roughness];
}

/**
 * How a piece or an arrow looks, so far as only the learner changes that. Dark or light, icons or drawn makes no difference: BOB
 * draws the parts of a piece anew then, all of them in ink or in the colours of its family, which are no choice of the learner's.
 */
function lookOf(e: El, all: readonly El[]): string {
  if (e.type === "arrow") {
    const words = all.filter((text) => !text.isDeleted && text.type === "text" && text.containerId === e.id);
    const [thick, rough] = lineOf(e);
    const line = [colourOf(e), e.strokeStyle, thick, e.opacity, rough, e.startArrowhead ?? null, e.endArrowhead, e.elbowed === true, e.roundness?.type ?? null, e.locked === true];
    return JSON.stringify([line, words.map((text) => [colourOf(text), text.opacity, text.fontSize, lettersOf(text)])]);
  }
  const { owner, catalogue, kind, generic, technology, note, alone } = bobOf(e) as Body;
  const parts = all.filter((part) => !part.isDeleted && bobOf(part)?.owner === owner);
  const colours = parts.filter((part) => part.id !== e.id && part.type !== "image").flatMap((part) => (part.type === "text" ? [colourOf(part)] : [colourOf(part), part.backgroundColor].filter((colour) => !isFamilyColour(colour))));
  const rest = parts.flatMap((part) => [part.opacity ?? 100, part.locked === true, part.type === "text" ? lettersOf(part) : ""]);
  const once = (values: readonly unknown[]) => [...new Set(values.map((value) => JSON.stringify(value) ?? ""))].sort();
  return JSON.stringify([catalogue, kind, generic, technology, note, alone === true, once(colours.filter((colour) => colour !== "transparent" && colour !== LOOKS.light.ink)), once(rest)]);
}
/** The side of its piece at which a right-angle arrow ends. Another place on the same side can be BOB's doing. */
function sideAt(binding: El["startBinding"]): string {
  const [x, y] = binding?.fixedPoint ?? [];
  if (x === undefined || y === undefined) return "";
  const [across, down] = [x - 0.5, y - 0.5];
  // Beside the piece it is at that side, however far up or down.
  const isAcross = x < 0 || x > 1 || (y >= 0 && y <= 1 && Math.abs(across) > Math.abs(down));
  return isAcross ? (across < 0 ? "left" : "right") : down < 0 ? "top" : "bottom";
}
/**
 * What of a line and a fill is as BOB makes them now, a letter for each: the family's line and fill, and that it is strong. What the
 * mark of a thing has of these it must still have. That it has more is `Colour by kind`: a mark from before says nothing of them.
 */
const strong = (e: El): string => (isLineOf("before", { ...e, roughness: roughAs(e) }) ? "" : "s");
const ownOf = (outline: El): string => `${isFamilyColour(outline.strokeColor) ? "l" : ""}${isFamilyColour(outline.backgroundColor) ? "f" : ""}${strong(outline)}`;
/** Of `more`, the place of these letters: the last. */
const OWN = { arrow: 3, piece: 2 } as const;
const keepsOwn = (now: string | undefined, left: string | undefined): boolean => [...(left ?? "")].every((letter) => now?.includes(letter));

function moreOf(e: El, all: readonly El[]): string[] {
  if (e.type === "arrow") return [e.link ?? "", e.elbowed ? sideAt(e.startBinding) : "", e.elbowed ? sideAt(e.endBinding) : "", strong(e)];
  const body = bobOf(e) as Body;
  const parts = all.filter((part) => !part.isDeleted && part.id !== e.id && part.type !== "image" && part.type !== "text" && bobOf(part)?.owner === body.owner);
  // One that BOB draws strong now counts as it was before, so that `Colour by kind` is no touch of the learner's.
  const lines = parts.map((part) => (isLineOf("drawn", part) ? { ...part, ...LINES.before } : part)).map((part) => JSON.stringify([part.strokeStyle, part.strokeWidth, part.fillStyle, part.roughness]));
  const outline = parts.find((part) => roleOf(part) === "outline");
  return [shownBy(body), [...new Set(lines)].sort().join(), outline ? ownOf(outline) : ""];
}
/** The bends that stay where a hand has moved them, or BOB when it drew the arrow. An arrow without right angles has all its points so. */
const bendsOf = (e: El): number => (e.type !== "arrow" ? 0 : e.elbowed ? (e.fixedSegments?.length ?? 0) : (e.points?.length ?? 0));

const middleOf = (e: El): Point => {
  const { x, y, width, height } = figureOf(e);
  return [x + width / 2, y + height / 2];
};
/** How a thing is now, for its mark. `by` is how far the whole design was moved. */
export function leftAs(e: El, all: readonly El[], by: Point): Left {
  const left: Left = { look: lookOf(e, all), bends: bendsOf(e), more: moreOf(e, all) };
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

/** Whether a piece lies elsewhere than where the lesson has left it. */
function isMoved(e: El, left: Left | undefined, by: Point): boolean {
  const [x, y] = middleOf(e);
  return !left?.at || !isNear([x - by[0], y - by[1]], left.at);
}
/** Whether an end of this arrow is on a piece that was moved. BOB leads an arrow anew then, if it must, and may take another side. */
const isLedAnew = (arrow: El, all: readonly El[], by: Point): boolean =>
  all.some((e) => (e.id === arrow.startBinding?.elementId || e.id === arrow.endBinding?.elementId) && roleOf(e) === "body" && isMoved(e, leftIn((e.customData?.lesson as { left?: unknown } | undefined)?.left), by));
function hasMore(e: El, more: readonly string[], all: readonly El[], by: Point): boolean {
  const now = moreOf(e, all);
  const own = OWN[e.type === "arrow" ? "arrow" : "piece"];
  const [first, ...rest] = now.slice(0, own);
  // An end that is on nothing has lost its piece, or was pulled off, and that is looked at elsewhere.
  const isSame = rest.every((each, n) => each === more[n + 1] || (e.type === "arrow" && each === ""));
  const isOwn = keepsOwn(now[own], more[own]);
  // The other look has other parts.
  return e.type === "arrow" ? first !== more[0] || !isOwn || (!isSame && !isLedAnew(e, all, by)) : first === more[0] && (!isSame || !isOwn);
}

/** Whether a piece or an arrow is not as the lesson has left it: its look, its place, its bends, or a group that it was put into. Words and ends are not looked at. */
export function isAltered(e: El, left: Left | undefined, all: readonly El[], by: Point): boolean {
  if (!left || left.look !== lookOf(e, all) || bendsOf(e) > left.bends || (left.more && hasMore(e, left.more, all, by))) return true;
  // The parts of a piece are one group already.
  if (e.groupIds.length > (e.type === "arrow" ? 0 : 1)) return true;
  return e.type !== "arrow" && isMoved(e, left, by);
}
