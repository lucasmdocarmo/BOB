// Where the bar, its windows, the name field and the marks lie over the canvas. Counted in the screen's pixels from the
// canvas's own top left corner. Nothing in here touches the page.
import { bobOf, boxOf, enclosing, isPlaced, roleOf, type Body, type Box, type El, type Group } from "../pieces/bob.ts";
import { GROUP } from "../pieces/group.ts";
import { halfAttached } from "../pieces/marks.ts";
import { badgeAt, boxOnScreen } from "../pieces/overlay.ts";
import { DRAWN, PIECE, figureOf, isDrawn, wordsOf, type Words } from "../pieces/piece.ts";
import { OUT, SIZE } from "../pieces/reach.ts";
import type { Selected } from "../pieces/select.ts";
import type { Dock } from "../palette/dock.ts";

/** The drawing as it is now, for what lies over it. The layer makes a new one with every report and every scroll. */
export type Drawing = {
  /** What is on the board, without what was erased. */
  elements: readonly El[];
  /** The ids of what is selected. */
  selected: ReadonlySet<string>;
  scrollX: number;
  scrollY: number;
  zoom: number;
  /** The canvas's size on the screen. */
  width: number;
  height: number;
  /** So much of it lies under the chat, at the right, in a window that has no room for both. */
  covered?: number;
  /** And so much under the document of an attempt, at the left. */
  coveredLeft?: number;
  /** Where the palette stands, or null when it does not show. */
  palette: Dock | null;
  /** The learner has not hidden the style panel. */
  panel: boolean;
  /** Something is being dragged, drawn or typed on the canvas. */
  busy: boolean;
  /** The arrow that is being drawn, or whose end is being dragged. */
  drawn: string | null;
};

export type Area = { left: number; top: number; right: number; bottom: number };
type Size = { width: number; height: number };
type Side = "above" | "below";

/** Left free at the canvas's edges, and what stands there: Excalidraw's tools above and its zoom buttons below. */
const EDGE = 8;
const TOOLS = 64;
/** Where less than this is seen of a canvas that lies under something, its tools stand in two rows, and in three where it is less than the second: seven of the thirteen no longer fit beside each other (see pieces.css). */
export const TIGHT = { two: 600, three: 358 };
const [TWO_ROWS, THREE_ROWS] = [92, 114];
/** Under the last row of the tools, with a little room, where so much of the canvas is seen. The same as `--tools` in pieces.css. */
export const underTools = (seen: number): number => (seen >= TIGHT.two ? TOOLS : seen >= TIGHT.three ? TWO_ROWS : THREE_ROWS);
/** In the phone layout its bar at the bottom is higher than those buttons, and three of its tools stand at the right edge. */
const PHONE = { below: 72, right: 33 };
/** So far from its side the palette reaches, and as wide is Excalidraw's style panel with its margin. */
const PALETTE = 188;
const PANEL = 222;
/** Whether Excalidraw 0.18.1 turns to its phone layout, which has no panel at the side: on a narrow canvas, and on a low one that is not wide. */
export const isPhone = ({ width, height }: Size): boolean => width < 730 || (height < 500 && width < 1000);
/** Between the bar and what is selected, and between the bar and its window. */
const GAP = 12;
const WINDOW_GAP = 6;
/** The smallest letters that are still read, however far the board is zoomed out. */
const SMALLEST_FONT = 12;
const LINE = 1.25;
/** A name field is at least so wide, and gets so wide for a longer name. */
const FIELD = 96;
const WIDEST_FIELD = 240;

const between = (at: number, low: number, high: number) => Math.max(low, Math.min(at, high));

const onScreen = (box: Omit<Box, "id">, drawing: Pick<Drawing, "scrollX" | "scrollY" | "zoom">): Area => {
  const { left, top, width, height } = boxOnScreen(box, drawing);
  return { left, top, right: left + width, bottom: top + height };
};

/** What of the canvas is free. `panel` is whether the style panel shows. */
export function freeRoom({ width, height, covered = 0, coveredLeft = 0, palette }: Pick<Drawing, "width" | "height" | "covered" | "coveredLeft" | "palette">, panel: boolean): Area {
  const isNarrow = isPhone({ width, height });
  const left = (palette === "left" ? PALETTE : 0) + (panel && !isNarrow ? PANEL : 0);
  const right = palette === "right" ? PALETTE : isNarrow ? PHONE.right : 0;
  const top = isNarrow ? TOOLS : underTools(width - covered - coveredLeft);
  return { left: coveredLeft + left + EDGE, top, right: width - covered - right - EDGE, bottom: height - (isNarrow ? PHONE.below : TOOLS) };
}

const isMeeting = (one: Area, other: Area): boolean => one.left < other.right && one.right > other.left && one.top < other.bottom && one.bottom > other.top;

/**
 * What a free palette leaves of the room for something of this size: the largest part beside it that has the place, or else the
 * largest that has it for the next size, or else the largest.
 */
function roomBeside(room: Area, over: Area | null, ...sizes: Size[]): Area {
  if (!over || !isMeeting(room, over)) return room;
  const size = ({ left, top, right, bottom }: Area): Size => ({ width: Math.max(0, right - left), height: Math.max(0, bottom - top) });
  const area = (part: Area) => size(part).width * size(part).height;
  const parts = [
    { ...room, right: over.left - EDGE },
    { ...room, left: over.right + EDGE },
    { ...room, bottom: over.top - EDGE },
    { ...room, top: over.bottom + EDGE },
  ].sort((a, b) => area(b) - area(a));
  const holding = sizes.map(({ width, height }) => parts.find((part) => size(part).width >= width && size(part).height >= height));
  return holding.find(Boolean) ?? parts[0]!;
}

/**
 * How far the board must be scrolled for a box to show whole: to the middle of the free room, or from its top left corner when it
 * is larger. Null when it shows whole already: then nothing jumps. `over` is a free palette, which takes no side of the room.
 */
export function scrollFor(box: Omit<Box, "id">, view: Pick<Drawing, "scrollX" | "scrollY" | "zoom">, room: Area, over: Area | null): { scrollX: number; scrollY: number } | null {
  const at = onScreen(box, view);
  const isWhole = at.left >= room.left && at.top >= room.top && at.right <= room.right && at.bottom <= room.bottom;
  if (isWhole && !(over && isMeeting(at, over))) return null;
  return inMiddle(box, view.zoom, roomBeside(room, over, { width: at.right - at.left, height: at.bottom - at.top }));
}
function inMiddle({ x, y, width, height }: Omit<Box, "id">, zoom: number, free: Area): { scrollX: number; scrollY: number } {
  const begin = (low: number, high: number, length: number) => Math.max(low, (low + high - length) / 2);
  return { scrollX: begin(free.left, free.right, width * zoom) / zoom - x, scrollY: begin(free.top, free.bottom, height * zoom) / zoom - y };
}
/**
 * As `scrollFor`, and zoomed out as far as it takes for the box to show whole, but to no less than `least`. Never zoomed in, and
 * not at all while there is room for it.
 */
export function showAll(
  box: Omit<Box, "id">,
  view: Pick<Drawing, "scrollX" | "scrollY" | "zoom">,
  room: Area,
  over: Area | null,
  least: number,
): { scrollX: number; scrollY: number; zoom: number } | null {
  const scroll = scrollFor(box, view, room, over);
  if (!scroll) return null;
  // `hasWidthFor` goes by the smallest zoom, and what has the room only there is to show whole too.
  const [now, smallest] = [view.zoom, Math.min(view.zoom, least)].map((at) => ({ width: box.width * at, height: box.height * at })) as [Size, Size];
  const free = roomBeside(room, over, now, smallest);
  // In whole percents, as Excalidraw shows it to the learner.
  const fits = Math.floor(100 * Math.min((free.right - free.left) / box.width, (free.bottom - free.top) / box.height)) / 100;
  const zoom = Math.min(view.zoom, Math.max(fits, least));
  return zoom === view.zoom ? { ...scroll, zoom } : { ...inMiddle(box, zoom, free), zoom };
}

/** Whether a box is no wider at this zoom than what is free. Only that: no other view of the board has a higher canvas. */
export function hasWidthFor(box: Omit<Box, "id">, zoom: number, room: Area, over: Area | null): boolean {
  const width = box.width * zoom;
  const free = roomBeside(room, over, { width, height: box.height * zoom });
  return width <= free.right - free.left;
}

/** Whether the style panel shows at the side now. */
export const panelShows = (drawing: Pick<Drawing, "width" | "height" | "panel">): boolean => drawing.panel && !isPhone(drawing);

/** Where the things are that the bar belongs to, or null when there is no bar for them. */
export function selectedArea(what: Selected, drawing: Drawing): Area | null {
  if (what.what === "nothing" || what.what === "other") return null;
  // A piece is its body and a group its rectangle: what a group holds may stand out of it.
  const ids = "box" in what ? new Set([what.box.id]) : drawing.selected;
  const boxes = drawing.elements.filter((e) => !e.isDeleted && ids.has(e.id)).map(boxOf).filter(isPlaced);
  return boxes.length ? onScreen(enclosing(boxes), drawing) : null;
}

/** Whether any of it shows on the canvas. */
export const shows = (area: Area, { width, height, covered = 0, coveredLeft = 0 }: Drawing): boolean => area.right > coveredLeft && area.bottom > 0 && area.left < width - covered && area.top < height;

/**
 * Where the bar lies: above these things, below when there is no room, and at the top of the room when there is none either.
 * `buttons`: they have the arrow buttons, and the bar keeps clear of the one that is on its side.
 */
export function barAt(over: Area, { width, height }: Size, room: Area, buttons = false): { left: number; top: number; side: Side } {
  const gap = buttons ? OUT + SIZE + WINDOW_GAP : GAP;
  const above = over.top - gap - height;
  const side = above >= room.top ? "above" : "below";
  const below = over.bottom + gap;
  const top = side === "above" ? above : below + height <= room.bottom ? below : buttons ? over.top + GAP : room.top;
  return {
    left: between((over.left + over.right - width) / 2, room.left, Math.max(room.left, room.right - width)),
    top: between(top, room.top, Math.max(room.top, room.bottom - height)),
    side,
  };
}

/**
 * Where a window opens from its button in the bar: on the side the bar lies on, which is away from what is selected, or on
 * the other when only that has the room. `edge` is the window's side next to the button, `most` how high it may be.
 */
export function windowAt(button: Area, { width, height }: Size, room: Area, wanted: Side): { left: number; side: Side; edge: number; most: number } {
  const free = { above: button.top - WINDOW_GAP - room.top, below: room.bottom - button.bottom - WINDOW_GAP };
  const other = wanted === "above" ? "below" : "above";
  const side = free[wanted] >= Math.min(height, free[other]) ? wanted : other;
  return {
    left: between((button.left + button.right - width) / 2, room.left, Math.max(room.left, room.right - width)),
    side,
    edge: side === "above" ? button.top - WINDOW_GAP : button.bottom + WINDOW_GAP,
    most: Math.min(height, free[side]),
  };
}

/** What is being named: its name, and the box of the words that show it, on the board. */
export type Named = { label: string; of: "piece" | "group"; box: Omit<Box, "id">; font: number; isDrawn: boolean };

/** The piece or the group of an owner, for the name field. Null when it is not on the board. */
export function named(all: readonly El[], owner: string): Named | null {
  const parts = all.filter((e) => !e.isDeleted && bobOf(e)?.owner === owner && isPlaced(e));
  const part = (...roles: string[]) => parts.find((e) => roles.includes(roleOf(e) ?? ""));
  const whole = part("body", "group");
  const bob = whole && (bobOf(whole) as Body | Group);
  if (!whole || !bob) return null;

  if (bob.role === "body") {
    const caption = part("caption");
    const [{ font }] = wordsOf(bob) as [Words];
    const [figure, height] = [figureOf(whole), Math.round(font * LINE)];
    // The name stands under an icon or a person, and in the middle of any other outline.
    const isUnder = figure.height < whole.height;
    const line = { x: whole.x, y: isUnder ? figure.y + figure.height + PIECE.gap : figure.y + (figure.height - height) / 2, width: whole.width, height };
    // As high as the caption, or its other lines would show under the field; and no narrower than the piece.
    const box = caption ? enclosing([{ ...line, y: caption.y, height: caption.height }, boxOf(caption)]) : line;
    return { label: bob.label, of: "piece", box, font, isDrawn: isDrawn(bob) };
  }
  const tag = part("tag");
  const corner = { x: whole.x + GROUP.tagLeft, y: whole.y + GROUP.tagTop, width: FIELD, height: GROUP.tagHeight };
  return { label: bob.label, of: "group", box: tag ? boxOf(tag) : corner, font: GROUP.font, isDrawn: part("title")?.fontFamily === DRAWN.family };
}

/**
 * Where the name field lies: over the old name, never too small to type in, and always whole on the canvas. `needs` is how wide
 * it must be to show all that is typed in it.
 */
export function fieldAt({ of, box, font: size }: Omit<Named, "label" | "isDrawn">, drawing: Drawing, needs = 0): { left: number; top: number; width: number; height: number; font: number } {
  const old = onScreen(box, drawing);
  const room = freeRoom(drawing, panelShows(drawing));
  const font = Math.max(SMALLEST_FONT, size * drawing.zoom);
  const width = Math.min(Math.max(FIELD, old.right - old.left, Math.min(Math.ceil(needs), WIDEST_FIELD)), room.right - room.left);
  const height = Math.max(Math.ceil(font * LINE) + 6, old.bottom - old.top);
  // A caption has its middle under the icon, a tag begins at the group's corner.
  const left = of === "piece" ? (old.left + old.right - width) / 2 : old.left;
  const top = (old.top + old.bottom - height) / 2;
  return { left: between(left, room.left, room.right - width), top: between(top, room.top, room.bottom - height), width, height, font };
}

/** A mark on the canvas: the id of the element it is for, what that is called, and the mark's middle. */
export type Mark = { id: string; of: string; left: number; top: number };

/** What the learner calls a piece or a group. Null for everything else. */
const nameOf = (e: El | undefined): string | null => {
  const bob = e && bobOf(e);
  return bob && "label" in bob ? bob.label : null;
};

/** The dots at the corners of what has a note, and the rings at the loose ends of arrows. */
export function marksOn(drawing: Drawing): { notes: Mark[]; loose: Mark[] } {
  const live = new Map(drawing.elements.filter((e) => !e.isDeleted).map((e) => [e.id, e]));
  const notes = [...live.values()].flatMap((e) => {
    const bob = bobOf(e);
    return bob && "note" in bob && bob.note && isPlaced(e) ? [{ id: e.id, of: bob.label, ...badgeAt(e, drawing) }] : [];
  });

  const nameAt = (to: El["startBinding"]) => nameOf(live.get(to?.elementId ?? ""));
  const loose = halfAttached(drawing.elements).flatMap(({ arrowId, x, y }) => {
    const end = { x, y, width: 0, height: 0 };
    if (arrowId === drawing.drawn || !isPlaced(end)) return [];
    const arrow = live.get(arrowId);
    const [from, to] = [nameAt(arrow?.startBinding), nameAt(arrow?.endBinding)];
    const of = from !== null ? `Arrow from ${from}` : to !== null ? `Arrow to ${to}` : "Arrow";
    return [{ id: arrowId, of, ...badgeAt(end, drawing) }];
  });
  return { notes, loose };
}
