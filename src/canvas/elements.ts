// The drawing's elements: made from descriptions, and changed as BOB's rules say. Nothing here reads or changes the editor,
// and nothing is remembered.
import { GROUPS, entry, iconOf, technologyOf } from "../catalogue/catalogue.ts";
import { gapFor } from "../pieces/aim.ts";
import { leadsNowhere, toFacing } from "../pieces/attach.ts";
import { boxOf, roleOf, stamp, type Box, type El, type End, type Point, type Shown, type Skeleton } from "../pieces/bob.ts";
import { withoutComments } from "../pieces/comment.ts";
import { GROUP, around, groupSkeletons } from "../pieces/group.ts";
import { inksOn } from "../pieces/ink.ts";
import { lane } from "../pieces/lanes.ts";
import { LOOKS, groupColours, lookOf, type Look } from "../pieces/look.ts";
import { PIECE, pieceSkeletons, type Measure } from "../pieces/piece.ts";
import { looksFor, sizedAs } from "../pieces/propose.ts";
import { STYLES, styleOf } from "../pieces/style.ts";
import { isOwn } from "../pieces/select.ts";
import { shapeSize, shapeSkeletons, type Pen } from "../pieces/shapes.ts";
import { type Around, type Tidied } from "../pieces/tidy.ts";
import type { Reach } from "../palette/dock.ts";
import { convertToExcalidrawElements, newElementWith, type Report } from "./editor.ts";

export type Elements = Report[0];
export type Element = Elements[number];
export type State = Report[1];
export type Arrow = Extract<Element, { type: "arrow" }>;

/** What can be placed: ids of the catalogue, of a type of group, or of a shape. A piece is called as its part is, or by a `label` of its own. */
export type New = { piece: string; label?: string; details?: string[] } | { group: string } | { shape: string };

/** No arrow is being drawn. Excalidraw 0.18.1 keeps one that a click has started when the tool changes, and then undo does nothing. */
export const NOT_DRAWING = { multiElement: null, newElement: null, startBoundElement: null, suggestedBindings: [], selectedLinearElement: null };
export const NOTHING_SELECTED = { selectedElementIds: {}, selectedGroupIds: {}, selectedLinearElement: null, editingGroupId: null };

/** What Excalidraw attaches arrows to. */
const HOLDS: ReadonlySet<string> = new Set(["rectangle", "diamond", "ellipse", "image", "text"]);
/** How near its beginning an arrow must end, in pixels on the screen, to count as closed. */
const CLOSED = 8;

/** Excalidraw's elements from descriptions. */
export function make(skeletons: Skeleton[]): Elements {
  const described = new Map(skeletons.map((s) => [s.id, s]));
  // Excalidraw checks the descriptions itself; the types it wants are its own.
  return convertToExcalidrawElements(skeletons as never, { regenerateIds: false }).map((e) => {
    // Converting pulls an arrow's ends in by half a pixel, which leaves a right-angle arrow slightly crooked.
    const arrow = e.type === "arrow" ? described.get(e.id) : undefined;
    const place = arrow && { x: arrow.x, y: arrow.y, width: arrow.width, height: arrow.height, points: arrow.points };
    // No order of its own: Excalidraw gives new elements their place after the others.
    return { ...e, ...place, index: null } as unknown as Element;
  });
}

/** What is picked in the style panel for the next shape. */
export const penOf = (state: State): Pen => ({
  strokeColor: state.currentItemStrokeColor,
  backgroundColor: state.currentItemBackgroundColor,
  fillStyle: state.currentItemFillStyle,
  strokeWidth: state.currentItemStrokeWidth,
  strokeStyle: state.currentItemStrokeStyle,
  roughness: state.currentItemRoughness,
  opacity: state.currentItemOpacity,
});

/** How large words of BOB's are. Excalidraw measures what it makes. When it makes nothing, that is no size of 0: the rules then rest and try again. */
export const measure: Measure = (text, fontSize, fontFamily = PIECE.family) => {
  const [made] = make([{ id: "measured", type: "text", x: 0, y: 0, width: 0, height: 0, text, fontSize, fontFamily }]);
  if (!made) throw new Error(`Excalidraw has not measured "${text}".`);
  return { width: made.width, height: made.height };
};

/** How far something new reaches on the board from where it is placed: a piece from its icon's middle, anything else from its own. */
export function reachOf(what: New, shown: Shown): Reach {
  if ("piece" in what) {
    const part = entry(what.piece) ?? { id: what.piece, name: "", kind: "", generic: null };
    const { width, height, half } = sizedAs({ ...looksFor(part, what.label ?? part.name, shown), ...(what.details && { details: what.details }) }, measure);
    return { side: width / 2, above: half, below: height - half };
  }
  const { width, height } = "group" in what ? GROUP : shapeSize(what.shape);
  return { side: width / 2, above: height / 2, below: height / 2 };
}

/** What is to be placed, with its middle at (x, y) on the board: of a piece the middle of its icon. Nothing for an id that is none. The pen is for a shape alone. */
export function described(what: New, x: number, y: number, { look, shown, pen }: { look: Look; shown: Shown; pen: Pen }): Skeleton[] {
  const owner = stamp();
  const { ink } = LOOKS[look];
  if ("piece" in what) {
    const part = entry(what.piece);
    if (!part) return [];
    const known = { catalogue: part.id, kind: part.kind, generic: part.generic };
    return pieceSkeletons({ ...known, owner, technology: technologyOf(part), label: what.label ?? part.name, icon: iconOf(known), ink, measure, x, y, ...(shown === "drawn" && { shown }), ...(what.details && { details: what.details }) });
  }
  if ("group" in what) return newGroup(what.group, { x: x - GROUP.width / 2, y: y - GROUP.height / 2, width: GROUP.width, height: GROUP.height }, look, shown);
  const { width, height } = shapeSize(what.shape);
  return shapeSkeletons({ owner, shape: what.shape, x: x - width / 2, y: y - height / 2, ink, pen, shown });
}

/** A new group of this type, by the name of the type or a `label` of its own. In the colours of an outer one: where it lies in another, the rules give it those of its depth. */
export function newGroup(id: string, box: Omit<Box, "id">, look: Look, shown: Shown, label?: string): Skeleton[] {
  const type = GROUPS.find((group) => group.id === id);
  return type ? groupSkeletons({ owner: stamp(), group: type.id, label: label ?? type.name, ...box, ...groupColours(look, 0), tagText: LOOKS[look].tagText, shown }) : [];
}

/**
 * A new group around those of these that have a place of their own: pieces, groups, and what is drawn by hand. An arrow goes
 * by what it is attached to, words by what they are written in, and a comment of BOB's by its piece.
 */
export function wrapped(ids: ReadonlySet<string>, elements: Elements, type: string, look: Look, shown: Shown): Skeleton[] {
  const things = withoutComments(elements).filter((e) => {
    if (e.isDeleted || !ids.has(e.id) || e.type === "arrow" || (e.type === "text" && e.containerId)) return false;
    return !isOwn(e) || roleOf(e) === "body" || roleOf(e) === "group";
  });
  return things.length ? newGroup(type, around(things.map(boxOf)), look, shown) : [];
}

export const samePlace = (a: Omit<Box, "id"> | undefined, b: Omit<Box, "id"> | undefined): boolean =>
  a !== undefined && b !== undefined && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

/** So far right and down of its original Excalidraw lays each element of a duplicate. */
const BESIDE = 10;
/** Whether these new elements are a duplicate made on this board, by Cmd+D or in the menu. Excalidraw tells of one as of a paste. */
export function areDuplicates(came: readonly El[], before: readonly El[]): boolean {
  const places = new Set(before.filter((e) => !e.isDeleted).map((e) => `${e.type} ${e.x + BESIDE} ${e.y + BESIDE}`));
  return came.every((e) => places.has(`${e.type} ${e.x} ${e.y}`));
}

/** What holds an arrow at its two ends. "" for a free end. */
export const holdersOf = ({ startBinding, endBinding }: El): [string, string] => [startBinding?.elementId ?? "", endBinding?.elementId ?? ""];

/** Where the ends of a right-angle arrow belong that were let go of at these places. Between two pieces it gets a lane of its own. */
export function endsOf(arrow: Arrow, elements: Elements, letGo: { [end in End]?: Point }): { start?: Point; end?: Point } {
  const [from, to] = holdersOf(arrow).map((id) => elements.find((e) => !e.isDeleted && e.id === id && roleOf(e) === "body")?.id);
  return toFacing(arrow, elements, from && to ? lane(arrow.id, from, to, elements) : undefined, letGo);
}

/**
 * The first and the last point of an arrow whose ends go to these places on what holds them. Excalidraw 0.18.1 must be told of
 * them together with the places: it asks how far the old points are from the box, and beside one that is higher than wide it
 * takes an end near the upper corner for one at the top when that is too far, as for an arrow drawn from the middle of an icon.
 */
export function pointsAt(arrow: Arrow, elements: Elements, places: { [end in End]?: Point }): Point[] {
  const at = (id: string, place: Point | undefined, point: readonly number[]): Point => {
    const box = place && elements.find((e) => e.id === id);
    return box ? [box.x + place[0] * box.width - arrow.x, box.y + place[1] * box.height - arrow.y] : [point[0] ?? 0, point[1] ?? 0];
  };
  const [from, to] = holdersOf(arrow);
  return [at(from, places.start, arrow.points[0] ?? []), at(to, places.end, arrow.points.at(-1) ?? [])];
}

export const chosen = (state: Pick<State, "selectedElementIds">): Set<string> => new Set(Object.keys(state.selectedElementIds));

/** Whether something is being drawn, typed or dragged. */
export const isBusy = ({ newElement, multiElement, editingTextElement, cursorButton }: State): boolean =>
  Boolean(newElement || multiElement || editingTextElement) || cursorButton === "down";

/** The part of Excalidraw's state that selects exactly these. */
export function selecting(ids: ReadonlySet<string>, elements: Elements) {
  const groups = elements.filter((e) => ids.has(e.id)).flatMap((e) => e.groupIds.slice(-1));
  return {
    ...NOTHING_SELECTED,
    selectedElementIds: Object.fromEntries([...ids].map((id) => [id, true as const])),
    selectedGroupIds: Object.fromEntries(groups.map((id) => [id, true])),
  };
}

type Pens = Pick<State, "currentItemRoughness" | "currentItemFontFamily">;
/** How a board without pieces looks: as the pen draws. Only BOB's own pen for icons means icons; one that was picked by hand says nothing of it. */
const emptyLook = ({ currentItemRoughness, currentItemFontFamily }: Pens): Shown =>
  currentItemRoughness === STYLES.icon.roughness && currentItemFontFamily === STYLES.icon.fontFamily ? "icon" : "drawn";
/** How a board looks: drawn, or with icons. */
export const shownOn = (elements: readonly El[], state: Pens): Shown => styleOf(elements, emptyLook(state));

export const aroundOf = (state: Pick<State, "viewBackgroundColor" | "activeTool"> & Pens): Around => ({
  empty: emptyLook(state),
  look: lookOf(state.viewBackgroundColor),
  tool: state.activeTool.type,
  iconOf,
  measure,
});

/**
 * The line or arrow of clicks on which nobody draws any more: another tool was chosen before it was finished, or it was
 * erased. Excalidraw 0.18.1 leaves it as it is, and undo then does nothing.
 */
export function abandoned({ multiElement, newElement, activeTool, cursorButton }: State, elements: Elements): string | null {
  const left = multiElement ?? newElement;
  if (left?.type !== "arrow" && left?.type !== "line") return null;
  const isDrawn = activeTool.type === left.type && (multiElement !== null || cursorButton === "down");
  return isDrawn && elements.some((e) => e.id === left.id && !e.isDeleted) ? null : left.id;
}

type Line = Pick<Arrow, "points" | "lastCommittedPoint"> & { elbowed?: boolean };
/** The points that clicks have set. The last one of a line still follows the pointer. */
const clicked = ({ points, lastCommittedPoint }: Line) => (points.at(-1) === lastCommittedPoint ? points : points.slice(0, -1));

/**
 * Whether nothing would show of the line or arrow that is being drawn, if it ended now. An ordinary arrow that began on
 * something does show: Excalidraw takes its beginning to the edge of that when it ends.
 */
export function isUnseen({ multiElement, newElement, startBoundElement }: State): boolean {
  const line = multiElement ?? newElement;
  if (line?.type !== "arrow" && line?.type !== "line") return false;
  const { elbowed = false }: Line = line;
  const points = multiElement && !elbowed ? clicked(line) : line.points;
  return points.length < 2 || (leadsNowhere({ ...line, points }) && (elbowed || !startBoundElement));
}

/**
 * The elements with a line or an arrow of clicks ended, as Excalidraw's Escape ends it: the last point, which still follows
 * the pointer, goes, and an arrow's end is attached where the last click was. Nothing is left of a line of a single click, or
 * of clicks in one place. A right-angle arrow never has more than one click: the second ends it.
 */
export function ended(id: string, elements: Elements, zoom: number): Elements {
  const line = elements.find((e) => e.id === id && !e.isDeleted);
  if (line?.type !== "arrow" && line?.type !== "line") return elements;
  const points = clicked(line);
  if (points.length < 2 || ("elbowed" in line && line.elbowed) || leadsNowhere({ ...line, points })) return without(id, elements);
  if (points === line.points) return elements;
  const span = (axis: 0 | 1) => Math.max(...points.map((p) => p[axis])) - Math.min(...points.map((p) => p[axis]));
  const cut = { points, width: span(0), height: span(1) };
  const held = line.type === "arrow" && { endBinding: heldEnd({ ...line, ...cut }, elements, zoom) };
  return elements.map((e) => (e === line ? newElementWith(e, { ...cut, ...held } as never) : e));
}

/** The elements without this line, and nothing that holds it knows of it any more. */
export function without(id: string, elements: Elements): Elements {
  return elements
    .filter((e) => e.id !== id)
    .map((e) => (e.boundElements?.some((bound) => bound.id === id) ? newElementWith(e, { boundElements: e.boundElements.filter((bound) => bound.id !== id) }) : e));
}

/** The point of a right-angle arrow around which Excalidraw shows its words. Their own place is out of date once the arrow has changed. */
function middleOf({ x, y, points }: Arrow): { x: number; y: number } {
  const half = points.length / 2;
  const [[x1, y1], [x2, y2]] = [points[Math.ceil(half) - 1] ?? [0, 0], points[Math.floor(half)] ?? [0, 0]];
  return { x: x + (x1 + x2) / 2, y: y + (y1 + y2) / 2 };
}

/**
 * Whether a double click there is for the words of a right-angle arrow. Excalidraw 0.18.1 takes one on the middle of a
 * segment for "let go of it", also when the learner has not moved it, and an arrow's words stand at just such a middle. Away
 * from the words it may still let go of what was moved.
 */
export function isForWords(id: string, { x, y }: Pick<Box, "x" | "y">, elements: readonly Element[]): boolean {
  const arrow = elements.find((e): e is Arrow => e.id === id && e.type === "arrow");
  if (!arrow?.elbowed) return false;
  // Excalidraw's own type of an arrow leaves this out.
  const { fixedSegments } = arrow as Arrow & { fixedSegments?: readonly unknown[] | null };
  const words = elements.find((e) => e.type === "text" && e.containerId === id);
  const mid = middleOf(arrow);
  const isOnWords = words !== undefined && Math.abs(x - mid.x) <= words.width / 2 && Math.abs(y - mid.y) <= words.height / 2;
  return isOnWords || !fixedSegments?.length;
}

/** How Excalidraw would hold the end of an ordinary arrow where it lies now. Null for an end near nothing. */
function heldEnd(arrow: Pick<Arrow, "id" | "x" | "y" | "width" | "height" | "points" | "startBinding">, elements: Elements, zoom: number): Arrow["endBinding"] {
  const { id, x, y, width, height, points, startBinding } = arrow;
  const [dx, dy] = points.at(-1)!;
  // An arrow that comes back to where it began ends free.
  if (points.length > 2 && Math.hypot(dx, dy) * zoom <= CLOSED) return null;
  // The front-most is the last.
  const at = elements.filter((e) => canHold(e, x + dx, y + dy, zoom)).at(-1);
  if (!at || (points.length === 2 && startBinding?.elementId === at.id)) return null;
  return heldAt({ id, x, y, width, height, points }, { end: at }).endBinding;
}

/** How Excalidraw holds an ordinary arrow at these, with its ends where they lie. */
export function heldAt({ id, x, y, width, height, points }: Pick<Arrow, "id" | "x" | "y" | "width" | "height" | "points">, on: { [end in End]?: Element }): Pick<Arrow, "startBinding" | "endBinding"> {
  // It works that out while it makes an arrow. For that everything but a circle and a diamond is a box.
  const boxes = [on.start, on.end].flatMap((e) => (e ? [{ id: e.id, type: e.type === "ellipse" || e.type === "diamond" ? e.type : "rectangle", x: e.x, y: e.y, width: e.width, height: e.height, angle: e.angle }] : []));
  const made = make([...boxes, { id, type: "arrow", x, y, width, height, points, ...(on.start && { start: { id: on.start.id } }), ...(on.end && { end: { id: on.end.id } }) }]);
  const { startBinding = null, endBinding = null } = made.find((e): e is Arrow => e.type === "arrow") ?? {};
  const kept = (binding: Arrow["startBinding"], end: End) => {
    const [e, [dx, dy]] = [on[end], points.at(end === "start" ? 0 : -1)!];
    return binding && e ? { ...binding, gap: gapFor([x + dx, y + dy], e, binding.gap) } : binding;
  };
  return { startBinding: kept(startBinding, "start"), endBinding: kept(endBinding, "end") };
}

/** Whether Excalidraw would attach an arrow that ends here: near the edge, or anywhere in something filled. A circle counts as its box. */
function canHold(e: Element, x: number, y: number, zoom: number): boolean {
  if (e.isDeleted || e.locked || !HOLDS.has(e.type) || (e.type === "text" && e.containerId)) return false;
  const reach = Math.max(16, Math.min(e.width / 4, e.height / 4, 32), 10 / Math.min(zoom, 1) + 4);
  // How far outside the box, or below zero how far inside.
  const [offX, offY] = [Math.max(e.x - x, x - e.x - e.width), Math.max(e.y - y, y - e.y - e.height)];
  const isInside = offX <= 0 && offY <= 0;
  const off = isInside ? -Math.max(offX, offY) : Math.hypot(Math.max(offX, 0), Math.max(offY, 0));
  return off <= reach || (isInside && e.fillStyle === "solid" && e.backgroundColor !== "transparent");
}

/** The elements with what `tidy` found put right. Never changes one in place: Excalidraw's undo would lose the next step on it. */
export function mended(all: Elements, { fixes, order }: Tidied): Elements {
  const next = new Map(all.map((e) => [e.id, e]));
  for (const fix of fixes) {
    if ("make" in fix) for (const e of make([fix.make])) next.set(e.id, e);
    if ("set" in fix) change(next, fix.id, fix.set);
  }
  return order ? inOrder([...next.values()], order, all) : [...next.values()];
}

function change(elements: Map<string, Element>, id: string, to: object): void {
  const old = elements.get(id);
  if (old) elements.set(id, newElementWith(old, to as never));
}

/** The elements in the inks that can be read on this look, and the families in its colours, and nothing else changed: for when the rules cannot do it. */
export function inInk(all: Elements, look: Look): Elements {
  const inks = inksOn(all, look);
  return all.map((e) => (inks.has(e.id) ? newElementWith(e, inks.get(e.id) as never) : e));
}

/** Puts the elements in this order. One whose place is another than in `before` loses its index, and Excalidraw gives it a new one. */
function inOrder(elements: Element[], order: readonly string[], before: Elements): Elements {
  const at = new Map(order.map((id, n) => [id, n]));
  const place = (e: Element) => at.get(e.id) ?? order.length;
  return elements.sort((a, b) => place(a) - place(b)).map((e, n) => (before[n]?.id === e.id ? e : newElementWith(e, { index: null } as never)));
}
