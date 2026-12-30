// Which ink can be read where something lies. Most of a board is its own ground, but a shape or a group that was filled by
// hand is a ground too: words in the board's ink may be as pale as the fill.
import { bobOf, drawnPoints, isNewer, roleOf, turnedBack, type Body, type El, type Point } from "./bob.ts";
import { listName } from "./details.ts";
import { isOfNow, repainted, showsFill } from "./family.ts";
import { LOOKS, inkFor, isGroupColour, laidOver, lookOf, type Look } from "./look.ts";
import { formOf } from "./outline.ts";
import { PIECE, captionLines, figureOf, isDrawn, under } from "./piece.ts";
import { isOwn } from "./select.ts";

/** What Excalidraw fills with a colour. */
const FILLED: ReadonlySet<string> = new Set(["rectangle", "diamond", "ellipse"]);
/** The parts of a piece that are in the ink of the board. */
export const INKED: ReadonlySet<unknown> = new Set(["caption", "outline", "small", "kept"]);
/** The height of a line of a caption: Helvetica's, as Excalidraw measures it. */
const LINE = 1.15 * PIECE.font;

/**
 * Whether a shape or a group was filled by hand. BOB's own tints are so thin that the board's ink is right on them. Between
 * the lines of a hatched fill lies the board, and they cover less than half of it: that is no ground of its own. Nor is a fill
 * that is no hex colour: `laidOver` passes over it.
 */
function isGround(e: El): boolean {
  const { type, width, height, backgroundColor: colour = "" } = e;
  if (isOwn(e) && roleOf(e) !== "group") return false; // a tag is too small, a body is hollow, and an outline is there for its own words
  return FILLED.has(type) && width * height > 0 && isSolid(e) && !isGroupColour(colour);
}
const isSolid = ({ fillStyle, backgroundColor = "transparent" }: El): boolean => fillStyle === "solid" && backgroundColor !== "transparent";

/** Whether a point lies in a shape as it is drawn. */
function isIn(shape: El, [px, py]: Point): boolean {
  const { x, y } = turnedBack(shape, { x: px, y: py });
  // From the middle: 1 is where the box ends.
  const across = Math.abs(x - shape.x - shape.width / 2) / (shape.width / 2);
  const down = Math.abs(y - shape.y - shape.height / 2) / (shape.height / 2);
  if (shape.type === "ellipse") return Math.hypot(across, down) <= 1;
  if (shape.type === "diamond") return across + down <= 1;
  return across <= 1 && down <= 1;
}

/** What shows of an element's fill over a ground. */
const over = (e: El, ground: string): string => laidOver(e.backgroundColor ?? "transparent", (e.opacity ?? 100) / 100, ground);

/** What the tag of a group lies on: the board, or the fill that the group was given by hand. */
export const groundIn = (group: El, look: Look): string => {
  const { canvas } = LOOKS[look];
  return isGround(group) ? over(group, canvas) : canvas;
};

const middleOf = (e: El): Point => [e.x + e.width / 2, e.y + e.height / 2];
const pointsOf = (e: El): Point[] => drawnPoints({ ...e, points: e.points ?? [] });

/** Where the words of an arrow stand. Their own place is out of date once Excalidraw has led the arrow another way. */
function halfWay(arrow: El): Point {
  const points = pointsOf(arrow);
  const half = (points.length - 1) / 2;
  const [[ax, ay], [bx, by]] = [points[Math.floor(half)] ?? middleOf(arrow), points[Math.ceil(half)] ?? middleOf(arrow)];
  return [(ax + bx) / 2, (ay + by) / 2];
}

/**
 * Gives the ink an element of this board should have, for this look of the board: the other look's ink becomes the one that
 * can be read on what lies under the element, and any other colour was picked by hand and stays. So do all colours of a
 * group, black too: `nameOn` in look.ts gives its name a colour that can be read on it.
 *
 * What lies under is the smallest filled shape or group that holds the middle of the words, or both ends of an arrow or a
 * line. The words in a shape lie on that shape. A fill that lets the ground through counts for as much as it covers.
 *
 * The words of a piece lie on the fill of its outline. A piece from before there were families keeps the ink that it has: it gets the
 * one for its fill when that has just been changed, which `refilled` says of its outline, and has it from then on.
 */
export function inkOver(all: readonly El[], look: Look, refilled: ReadonlySet<string> = new Set()): (e: El) => string {
  // The smallest last, as if it lay on top. Of two of one size the later one does, and a group lies under any shape.
  const isShape = (e: El) => Number(roleOf(e) !== "group");
  const grounds = all.filter((e) => !e.isDeleted && isGround(e)).sort((a, b) => b.width * b.height - a.width * a.height || isShape(a) - isShape(b));
  const byId = new Map(all.map((e) => [e.id, e]));
  const bodies = new Map(all.filter((e) => !e.isDeleted && roleOf(e) === "body" && !isNewer(e)).map((e) => [e.groupIds[0], e]));
  const outlines = new Map(all.filter((e) => !e.isDeleted && roleOf(e) === "outline" && !isNewer(e) && isSolid(e) && showsFill(e)).map((e) => [e.groupIds[0], e]));

  /** The outline that these words of a piece are written in, when it has a fill. A person's name and a store's list stand under it. */
  const outlineOf = (e: El): El | undefined => {
    const outline = e.type === "text" && INKED.has(roleOf(e)) ? outlines.get(e.groupIds[0]) : undefined;
    const body = outline && bodies.get(e.groupIds[0]);
    if (!body) return undefined;
    const form = formOf(bobOf(body) as Body);
    return form === "person" || (roleOf(e) === "kept" && listName(form) === "Keeps") ? undefined : outline;
  };

  /** The points that must lie on a ground, for an element to lie on it. */
  const spotsOf = (e: El, holder: El | undefined): Point[] => {
    const body = INKED.has(roleOf(e)) ? bodies.get(e.groupIds[0]) : undefined;
    if (body) {
      // Worked out from the body: the size of a caption that is new, or gets other words, is not known yet.
      const bob = bobOf(body) as Body;
      if (isDrawn(bob)) return [middleOf({ ...body, ...figureOf(body) })];
      const { middle, top } = under(body);
      return [[middle, top + (LINE * captionLines(bob.label).split("\n").length) / 2]];
    }
    if (holder?.type === "arrow") return [halfWay(holder)];
    if (e.points && e.points.length > 1) {
      const points = pointsOf(e);
      return [points[0]!, points.at(-1)!];
    }
    return [middleOf(e)];
  };

  return (e) => {
    const colour = e.strokeColor ?? "";
    if (isNewer(e) || (isOwn(e) && !INKED.has(roleOf(e)))) return colour;
    if (inkFor("dark", colour) === inkFor("light", colour)) return colour; // no ink of ours: nothing to find out
    const holder = e.type === "text" ? byId.get(e.containerId ?? "") : undefined;
    const isInShape = holder !== undefined && holder.type !== "arrow" && isGround(holder);
    const outline = outlineOf(e);
    if (grounds.length === 0 && !isInShape && !outline) return inkFor(look, colour);

    const spots = spotsOf(e, holder);
    const below = grounds.filter((ground) => ground.id !== e.id && ground.id !== holder?.id && spots.every((spot) => isIn(ground, spot)));
    // Also when the shape is erased: an undo brings both back.
    const shows = [...below, ...(isInShape ? [holder] : [])].reduce((ground, layer) => over(layer, ground), LOOKS[look].canvas);
    const usual = inkFor(lookOf(shows), colour);
    if (!outline) return usual;
    const onFill = inkFor(lookOf(over(outline, shows)), colour);
    return onFill === colour || refilled.has(outline.id) || isOfNow(outline) ? onFill : usual;
  };
}

/** What changes when all that is in an ink, and the families, take the colours of this look, by the ids of the elements. For when the rules cannot do it. */
export function inksOn(all: readonly El[], look: Look): Map<string, Partial<El>> {
  // The outlines first: the names are read on their fills.
  const next = all.map((e) => (roleOf(e) === "outline" ? { ...e, ...repainted(e, look) } : e));
  const ink = inkOver(next, look);
  return new Map(next.flatMap((e, n) => {
    const { strokeColor, backgroundColor } = all[n]!;
    const to = ink(e);
    return to === strokeColor && e.backgroundColor === backgroundColor ? [] : [[e.id, { strokeColor: to, backgroundColor: e.backgroundColor }] as const];
  }));
}
