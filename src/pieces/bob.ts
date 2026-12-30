// What BOB writes into Excalidraw's elements, and the few fields of them that the rules read. No Excalidraw in here or
// anywhere in this folder, so everything can be tested without a page.
import { isDetails } from "./details.ts";
import { segmenter } from "./letters.ts";

/**
 * The invisible body of a piece, which holds its data and its place. `catalogue` is the entry the piece shows, a generic
 * part or a technology. `kind` and `generic` are copies from that entry, for when it is gone. `technology` is null for a
 * generic part. `label` is the piece's name. The icon's file is not in here: it is worked out from the entry each time.
 * Without `shown` a body is one from before there were drawn pieces, and shows its icon. `alone`: how it looks was chosen for this piece only.
 * `details` is what it does or keeps, a line each: only a drawn piece shows them.
 */
export type Shown = "drawn" | "icon";
export type Body = { v: 1; role: "body"; owner: string; catalogue: string; kind: string; generic: string | null; technology: string | null; label: string; note: string; shown?: Shown; alone?: true; details?: string[] };
export type Part = { v: 1; role: "icon" | "caption" | "outline" | "small" | "kept"; owner: string };
/** The rectangle of a group. `group` is its type: a region, a VPC and so on. */
export type Group = { v: 1; role: "group"; owner: string; group: string; label: string; note: string };
export type Tag = { v: 1; role: "tag" | "title"; owner: string };
export type Shape = { v: 1; role: "shape"; owner: string; shape: string };
export type Bob = Body | Part | Group | Tag | Shape;

/** `fixedPoint` is where a right-angle arrow ends, as shares of the size of what it is attached to. Other arrows have `focus` and `gap`. */
export type Binding = { elementId: string; fixedPoint?: readonly number[] | null; focus?: number; gap?: number };

/** The fields of Excalidraw's elements that the rules read. */
export type El = {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isDeleted: boolean;
  /** The innermost group first. */
  groupIds: readonly string[];
  angle?: number;
  locked?: boolean;
  strokeColor?: string;
  backgroundColor?: string;
  /** From 0 to 100. */
  opacity?: number;
  fillStyle?: string;
  strokeStyle?: string;
  strokeWidth?: number;
  link?: string | null;
  /** Null for sharp corners. */
  roundness?: { type: number } | null;
  // Pictures.
  fileId?: string | null;
  status?: string;
  scale?: readonly number[];
  crop?: unknown;
  // Texts. `containerId` is the shape or the arrow that a text is written in.
  text?: string;
  /** The words as they were typed. `text` has them with the breaks that the width of a shape made. */
  originalText?: string;
  fontSize?: number;
  /** Excalidraw's number for the letters, and how high a line of them is, as a share of their size. */
  fontFamily?: number;
  /** False for words that were given a width by hand: their lines break at it. */
  autoResize?: boolean;
  lineHeight?: number;
  /** How rough a line is drawn: 0 is straight. */
  roughness?: number;
  containerId?: string | null;
  /** The arrows attached to this, and the text inside it. */
  boundElements?: readonly { id: string; type: string }[] | null;
  // Arrows. Lines and pen strokes have points too, counted from x and y.
  startBinding?: Binding | null;
  endBinding?: Binding | null;
  elbowed?: boolean;
  /** What is drawn at an end: an arrow, a dot and so on. Null for nothing. */
  startArrowhead?: string | null;
  endArrowhead?: string | null;
  /** The stretches of a right-angle arrow that stay where a hand has moved them, or BOB, from point `index - 1` to point `index`. */
  fixedSegments?: readonly { index: number; start: readonly number[]; end: readonly number[] }[] | null;
  points?: readonly (readonly number[])[];
  customData?: { bob?: unknown; [more: string]: unknown };
};
export type Box = Pick<El, "id" | "x" | "y" | "width" | "height">;
/** An element as Excalidraw's `convertToExcalidrawElements` takes it. A tag has no `width`: Excalidraw makes it as wide as its title. */
export type Skeleton = Omit<Box, "width"> & { width?: number; type: string; groupIds?: string[]; customData?: { bob: Bob | Note | Aside }; [more: string]: unknown };

const ROLES: ReadonlySet<unknown> = new Set<Bob["role"]>(["body", "icon", "caption", "outline", "small", "kept", "group", "tag", "title", "shape"]);

type Mark = Pick<Bob, "v" | "role" | "owner">;

/** The mark on an element, when this BOB can read it. What else it says is not looked at yet. */
function markOf(e: El): Mark | undefined {
  const bob = e.customData?.bob as Partial<Mark> | null | undefined;
  if (typeof bob !== "object" || bob === null) return undefined;
  return bob.v === 1 && ROLES.has(bob.role) && typeof bob.owner === "string" ? (bob as Mark) : undefined;
}

/**
 * What BOB wrote into an element. Nothing for an element that is not BOB's, or whose `v` is not 1: that one a newer BOB wrote.
 * A field of a body or a group that is missing or damaged has a default, and a name comes out as clean as a typed one. Refused,
 * such a body would leave its icon and caption without a piece, and they would be erased. What is stored stays as it is.
 */
export function bobOf(e: El): Bob | undefined {
  const mark = markOf(e);
  if (mark?.role === "body") return wholeBody(mark as Partial<Body>, mark.owner);
  if (mark?.role === "group") return wholeGroup(mark as Partial<Group>, mark.owner);
  return mark as Bob | undefined;
}
/** Only the role, which is asked far more often than the rest. */
export const roleOf = (e: El): Bob["role"] | undefined => markOf(e)?.role;

/**
 * Whether BOB's mark is on an element that this BOB cannot go by: a newer one wrote it, or it is a damaged body or rectangle
 * without a place, and nothing can be laid out by that. Both are left as they are.
 */
export const isNewer = (e: El): boolean => (e.customData?.bob ?? null) !== null && noteOf(e) === undefined && asideOf(e) === undefined && (!markOf(e) || !hasPlace(e));

/** The mark on the box of a stage's note. */
export type Note = { role: "note"; stage: number };
/**
 * The stage of which this box is the note. For every rule a note is a box with words like one drawn by hand, so `bobOf` and
 * `roleOf` say nothing of it: only what writes notes, and what leaves them out, asks for this.
 */
export function noteOf(e: Pick<El, "type" | "customData">): number | undefined {
  const bob = e.customData?.bob as Partial<Note> | null | undefined;
  return e.type === "rectangle" && bob?.role === "note" && Number.isInteger(bob.stage) ? bob.stage : undefined;
}
/** All but the notes and their words, and the comments: what BOB has written on the board as words of its own. */
export function withoutNotes<T extends Pick<El, "id" | "type" | "customData" | "containerId" | "text" | "originalText">>(all: readonly T[]): T[] {
  const notes = new Set(all.filter((e) => noteOf(e) !== undefined).map((e) => e.id));
  return all.filter((e) => !notes.has(e.id) && !(e.type === "text" && notes.has(e.containerId ?? "")) && (asideOf(e) === undefined || isReworded(e)));
}

/**
 * The mark on a comment, a few words of BOB's beside a piece, and on the thin line that leads from it to the piece. Like a note a
 * comment is none of the parts that `bobOf` and `roleOf` tell of. `of` is the piece's body, and for the line the comment. `text` has the words that BOB
 * wrote. The rest is for src/pieces/comment.ts: `home` is where the comment's middle is, counted from that of its piece; `at` and `body` are where
 * its corner and the middle of the piece were last; `hand`: the learner has put it there; `gone`: BOB took it away, and not the
 * learner; `hidden`: how much of it showed before all were hidden. `owner` is the
 * piece's, by which a copy finds its own, and `what` the piece's entry in the catalogue, of which the words are true. `stage` is that of the solution.
 */
export type Comment = { role: "comment"; of: string; text: string; owner?: string; home?: Point; at?: Point; body?: Point; hand?: true; gone?: true; hidden?: number; what?: string; stage?: number };
export type Leash = { role: "leash"; of: string };
export type Aside = Comment | Leash;
export function asideOf(e: Pick<El, "type" | "customData">): Aside | undefined {
  const bob = e.customData?.bob as Partial<Aside> | null | undefined;
  if (typeof bob?.of !== "string") return undefined;
  if (e.type === "line" && bob.role === "leash") return bob as Leash;
  return e.type === "text" && bob.role === "comment" && typeof bob.text === "string" ? (bob as Comment) : undefined;
}
/** Whether the learner has written other words into a comment. They are theirs then. */
export function isReworded(e: Pick<El, "type" | "customData" | "text" | "originalText">): boolean {
  const mark = asideOf(e);
  // BOB breaks its lines, and that changes no word.
  const plain = (text: string) => text.replace(/\s+/g, " ").trim();
  return mark?.role === "comment" && plain(e.originalText ?? e.text ?? "") !== plain(mark.text);
}

/** Whether the place of a body or a rectangle is in numbers, and the size of a rectangle too. A body's size is always put right. */
function hasPlace(e: El): boolean {
  const role = roleOf(e);
  if (role !== "body" && role !== "group") return true;
  const isKnown = Number.isFinite(e.x) && Number.isFinite(e.y);
  return isKnown && (role === "body" || (Number.isFinite(e.width) && Number.isFinite(e.height)));
}

/**
 * The owner that the mark on such an element names. The other parts of that piece or group may still have marks that this BOB
 * reads, and they are no orphans.
 */
export function newerOwner(e: El): string | undefined {
  if (!isNewer(e)) return undefined;
  const { owner } = e.customData?.bob as { owner?: unknown };
  return isText(owner) ? owner : undefined;
}

/** The owner after whom BOB named an Excalidraw group: `p` for `p-parts`, and for `p-parts-2` too. Nothing for any other name. */
export const namedAfter = (groupId: string): string | undefined => /^(.*)-parts(?:-\d+)?$/s.exec(groupId)?.[1];

const isText = (value: unknown): value is string => typeof value === "string";
const isTextOrNull = (value: unknown): value is string | null => value === null || isText(value);

/** The most characters of a name. */
export const NAME_LIMIT = 60;
/** The most characters of a note. */
export const NOTE_LIMIT = 500;

/**
 * The first characters of a text, without a letter or an emoji that would be cut in half. Half of an emoji cannot be saved.
 * It reads no further than it must: a stored name is cut anew at every change, however long it is.
 */
export function first(text: string, count: number): string {
  // An emoji has a length of two, so a text that is longer than this has too many characters in any case.
  if (text.length <= 2 * count && [...text].length <= count) return text;
  let kept = "";
  let length = 0;
  for (const { segment } of segmenter.segment(text)) {
    length += [...segment].length;
    if (length > count) break;
    kept += segment;
  }
  return kept || [...text.slice(0, 2 * count)].slice(0, count).join(""); // a single letter with more marks than that
}

/**
 * What was typed as a name: trimmed, one space between words, at most NAME_LIMIT characters; `instead` when nothing is left.
 * Excalidraw then has nothing to rewrite. It turns a tab into eight spaces, changes ends of lines, and writes a letter and its
 * accent as one, and BOB would put its own words back each time.
 */
export function cleanName(typed: string, instead: string): string {
  // The start is enough: at most four characters become one, so a thousand without the blanks leave far more than are kept.
  const start = typed.length > 1000 ? (/^(?:\s*\S){0,1000}/u.exec(typed)?.[0] ?? "") : typed;
  const words = start.normalize("NFC").trim().replace(/\s+/g, " ");
  return first(words, NAME_LIMIT).trim() || instead;
}

/** A stored name, cleaned. Never empty: Excalidraw erases an empty text when it opens a board. */
const nameFrom = (stored: unknown, instead: string): string => cleanName(isText(stored) ? stored : "", instead);

function wholeBody(bob: Partial<Body>, owner: string): Body {
  const { catalogue, kind, generic, technology, note } = bob;
  const label = nameFrom(bob.label, "Piece");
  if (isText(catalogue) && isText(kind) && isTextOrNull(generic) && isTextOrNull(technology) && label === bob.label && isText(note) && (bob.details === undefined || isDetails(bob.details))) return bob as Body;
  return {
    v: 1,
    role: "body",
    owner,
    catalogue: isText(catalogue) ? catalogue : "unknown",
    kind: isText(kind) ? kind : "unknown",
    generic: isText(generic) ? generic : null,
    technology: isText(technology) ? technology : null,
    label,
    note: isText(note) ? note : "",
    ...((bob.shown === "drawn" || bob.shown === "icon") && { shown: bob.shown }),
    ...(bob.alone === true && { alone: true }),
    ...(isDetails(bob.details) && { details: bob.details }),
  };
}

function wholeGroup(bob: Partial<Group>, owner: string): Group {
  const { group, note } = bob;
  const label = nameFrom(bob.label, "Group");
  if (isText(group) && label === bob.label && isText(note)) return bob as Group;
  return { v: 1, role: "group", owner, group: isText(group) ? group : "plain", label, note: isText(note) ? note : "" };
}

/** Whether a picture's file is one of BOB's icons, and not a picture of the learner's. */
export const isIcon = (id: unknown): id is string => typeof id === "string" && id.startsWith("icon-");

let stamped = 0;
/** New for every piece. `crypto.randomUUID` is missing on the iPad, where the page is not served over https. */
export const stamp = (): string => `${Date.now().toString(36)}-${(stamped += 1)}`;

export type End = "start" | "end";
/** x and y. */
export type Point = [number, number];
type Line = Pick<El, "x" | "y" | "angle"> & { points: readonly (readonly number[])[] };

/** Points turned round a middle, by an angle in radians. */
function turned(points: readonly Point[], [cx, cy]: Point, angle: number): Point[] {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return points.map(([x, y]) => [cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos]);
}

/** The smallest box around these boxes, of which there must be one. */
export function enclosing(boxes: readonly Omit<Box, "id">[]): Omit<Box, "id"> {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  return { x, y, width: right - x, height: bottom - y };
}
const aroundPoints = (points: readonly Point[]) => enclosing(points.map(([x, y]) => ({ x, y, width: 0, height: 0 })));
const middleOf = (box: Omit<Box, "id">): Point => [box.x + box.width / 2, box.y + box.height / 2];

/**
 * The points of a line, an arrow or a pen stroke where they are drawn. Its x and y are the first point, the others are counted
 * from there, and Excalidraw keeps them as they were before it was turned: it turns them round the middle of all of them.
 */
export function drawnPoints(line: Line): Point[] {
  const flat = line.points.map(([x = 0, y = 0]): Point => [line.x + x, line.y + y]);
  return line.angle ? turned(flat, middleOf(aroundPoints(flat)), line.angle) : flat;
}

/** Where a point lies for an element as it was before it was turned. Excalidraw keeps the place of an arrow's end on a shape like this. */
export function turnedBack(e: Omit<Box, "id"> & Pick<El, "angle">, { x, y }: Pick<Box, "x" | "y">): Pick<Box, "x" | "y"> {
  if (!e.angle) return { x, y };
  return aroundPoints(turned([[x, y]], middleOf(e), -e.angle));
}

/** What an end of an arrow is attached to, and how. */
export const bindingOf = (arrow: El, end: End): Binding | null | undefined => (end === "start" ? arrow.startBinding : arrow.endBinding);

/** Where an end of an arrow is drawn, as a box without a size. */
export function tip(arrow: El, end: End): Omit<Box, "id"> {
  const [x, y] = drawnPoints({ ...arrow, points: arrow.points ?? [] }).at(end === "start" ? 0 : -1) ?? [arrow.x, arrow.y];
  return { x, y, width: 0, height: 0 };
}

/** A damaged element can have a place that is no number. */
export const isPlaced = ({ x, y, width, height }: Omit<Box, "id">): boolean => [x, y, width, height].every(Number.isFinite);

/** The box an element is drawn in, turned as it is. */
export function boxOf(e: El): Omit<Box, "id"> {
  if (e.points?.length) return aroundPoints(drawnPoints({ ...e, points: e.points }));
  const { x, y, width, height, angle } = e;
  if (!angle) return { x, y, width, height };
  const corners: Point[] = [[x, y], [x + width, y], [x, y + height], [x + width, y + height]];
  return aroundPoints(turned(corners, middleOf(e), angle));
}

/** The list that a map keeps under a key, made when it is not there yet. */
export function listIn<K, T>(map: Map<K, T[]>, key: K): T[] {
  const list = map.get(key) ?? [];
  map.set(key, list);
  return list;
}
