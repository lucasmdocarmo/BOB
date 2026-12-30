// A piece as Excalidraw's elements: an invisible body, and what shows of it. That is an icon with a caption, or a sketched
// outline with the name in it.
import { bobOf, type Body, type Box, type El, type Part, type Point, type Shown, type Skeleton } from "./bob.ts";
import { MOST, listName } from "./details.ts";
import { partsOf, startOf, type Run } from "./letters.ts";
import { familyColours, familyOf as familyOfPart, isFamilyColour } from "./family.ts";
import { lookOfInk } from "./look.ts";
import { CAP, TUBE_END, formOf, smallLine, strokeOf } from "./outline.ts";
import { LINES } from "./style.ts";

export { cleanName } from "./bob.ts";

/**
 * What a piece is made of. `gap` lies between icon and caption, `wrap` is the most units of a caption's line (a Latin letter
 * takes one, a Chinese letter or an emoji two), `lines` the most lines. `family` is Excalidraw's number for Helvetica, which every Mac and iPad has: a caption is measured right
 * before any font has loaded. `font` is even: with an odd size Excalidraw loses a row of the letters' pixels on the screen.
 */
export const PIECE = { icon: 48, gap: 8, font: 14, family: 2, wrap: 14, lines: 3 } as const;
/**
 * A piece that looks drawn. `family` is Excalidraw's number for Comic Shanns, which must have loaded before a name is measured.
 * `person` is the size of the figure of one, whose name stands under it as under an icon.
 */
export const DRAWN = { family: 8, name: 16, small: 12, wrap: 18, lines: 3, pad: 12, gap: 2, least: { width: 120, height: 60 }, person: { width: 36, height: 48 } } as const;
/** A body's fill. Excalidraw takes a shape without a fill for a hollow one: presses and arrows would pass through. */
export const HOLLOW = "#ffffff01";

const DOTS = "...";

/**
 * A name as the caption shows it: a word joins a line while the line stays within 14 units, and at most three lines show. A
 * longer word goes on in the next line where its letters allow it, as Chinese ones do, and is cut at 14 where they do not.
 * Whatever is cut ends in "...".
 */
export function captionLines(label: string, { wrap, lines: most }: { wrap: number; lines: number } = PIECE): string {
  const lines: Run[] = [];
  for (const word of label.split(/\s+/).filter(Boolean)) {
    for (const [n, { text, width }] of partsOf(word, wrap).entries()) {
      const space = n === 0 ? " " : "";
      const last = lines.at(-1);
      if (last && last.width + space.length + width <= wrap) {
        last.text += space + text;
        last.width += space.length + width;
      } else lines.push({ text: width > wrap ? startOf(text, wrap) + DOTS : text, width });
    }
  }
  const kept = lines.slice(0, most).map(({ text }) => text).join("\n");
  return lines.length > most && !kept.endsWith(DOTS) ? kept + DOTS : kept;
}

/** Where a body's icon belongs, and its caption's middle and top. */
export function under(body: Omit<Box, "id">): { icon: Omit<Box, "id">; middle: number; top: number } {
  const middle = body.x + body.width / 2;
  return {
    icon: { x: middle - PIECE.icon / 2, y: body.y, width: PIECE.icon, height: PIECE.icon },
    middle,
    top: body.y + PIECE.icon + PIECE.gap,
  };
}

type Size = Pick<Box, "width" | "height">;
/** How large Excalidraw makes these words in letters of this size. The family is that of an icon's caption when none is named. */
export type Measure = (words: string, font: number, family?: number) => Size;

/** Whether something has a size. What could not be measured has none: it is 0, or no number at all. */
export const isSized = ({ width, height }: Size): boolean => [width, height].every((size) => Number.isFinite(size) && size > 0);

type Place = Omit<Box, "id">;
/** What a body says of how its piece looks. */
export type Looks = Pick<Body, "catalogue" | "kind" | "generic" | "technology" | "label" | "shown" | "details">;
export type TextRole = Extract<Part["role"], "caption" | "small" | "kept">;
/** Words that show, and their letters. */
export type Words = { role: TextRole; words: string; font: number; family: number };

/** A body without `shown` is one from before there were drawn pieces. */
export const isDrawn = (body: Pick<Body, "shown">): boolean => body.shown === "drawn";

/** How high a line of Comic Shanns is, as a share of its letters. */
const LINE = 1.25;
/** The lines of a drawn piece's list that show. Its shape says how many. */
const listOf = (body: Looks): readonly string[] => (body.details ?? []).slice(0, MOST[formOf(body)]);
/**
 * How much higher a body is for a list under its outline, which is where a store or a queue has it: that of a box is in it.
 * Worked out and not measured, so that the outline can be told from the body alone.
 */
const listHeight = (body: Looks): number => {
  const { length } = listOf(body);
  return length > 0 && listName(formOf(body)) === "Keeps" ? 2 * DRAWN.gap + length * DRAWN.small * LINE : 0;
};

/** All the words that show of a piece, its name first. */
export function wordsOf(body: Looks): Words[] {
  if (!isDrawn(body)) return [{ role: "caption", words: captionLines(body.label), font: PIECE.font, family: PIECE.family }];
  const { family, name, small } = DRAWN;
  const kept = listOf(body);
  const product = captionLines(smallLine(body), { wrap: 26, lines: 1 });
  return [
    { role: "caption", words: captionLines(body.label, DRAWN), font: name, family },
    ...(product ? [{ role: "small" as const, words: product, font: small, family }] : []),
    ...(kept.length ? [{ role: "kept" as const, words: kept.join("\n"), font: small, family }] : []),
  ];
}

/** Where what shows of a piece lies, counted from the corner of its body. `outline` is the icon's place for a piece that shows one. */
export type Layout = { body: Size; outline: Place; name: Place; small: Place | null; kept: Place | null };
/** Where the words of this role lie. */
export const placeOf = (layout: Layout, role: TextRole): Place => (role === "caption" ? null : layout[role]) ?? layout.name;
/** The sizes of the words that show. One that is not known counts as none: a body must have a place. */
export type Sizes = Partial<Record<TextRole, Size>>;

const NONE: Size = { width: 0, height: 0 };
/** Of an element only its size: it has a place too, and that is not the one looked for. */
const known = (size: Size | undefined): Size => (size && isSized(size) ? { width: size.width, height: size.height } : NONE);
/** An even size has its middle on a whole pixel. */
const even = (size: number): number => 2 * Math.ceil(size / 2);

/** Words one under the other, each in the middle of `across`. The last ones stand `apart` from what is over them. */
function stacked(sizes: readonly Size[], across: number, top: number, apart = 0): Place[] {
  let y = top;
  return sizes.map((size, n) => {
    if (n > 0 && n === sizes.length - 1) y += apart;
    const place = { x: across - size.width / 2, y, ...size };
    y += size.height + DRAWN.gap;
    return place;
  });
}

/** How far words keep off the lines of a cylinder and of a tube: as rough as they are now, one comes up to 6 off its way. */
const CLEAR = { lid: 8, foot: 4, end: 8, rings: 10 } as const;
/** The same for a piece from before that, with thin lines: it keeps the size that it had. */
const CLEAR_BEFORE = { lid: 4, foot: 2, end: 4, rings: 4 } as const;

/** Lays out a piece whose words are this large. `isOpen`: its outline is a line that does not close, one from before there were fills. */
export function arranged(body: Looks, sizes: Sizes, isOpen = false): Layout {
  const [name, small] = [known(sizes.caption), sizes.small && known(sizes.small)];
  const list = sizes.kept && known(sizes.kept);
  const below = isDrawn(body) ? listHeight(body) : 0;
  const words = [name, ...(small ? [small] : []), ...(list && !below ? [list] : [])];
  const form = isDrawn(body) ? formOf(body) : null;
  const wide = Math.max(...words.map(({ width }) => width));
  // A list in a box is no third line of its name.
  const apart = list && !below ? 3 * DRAWN.gap : 0;
  const high = words.reduce((sum, { height }) => sum + height, DRAWN.gap * (words.length - 1) + apart);

  if (form === null || form === "person") {
    const figure = form ? DRAWN.person : { width: PIECE.icon, height: PIECE.icon };
    const top = figure.height + PIECE.gap;
    const width = Math.max(PIECE.icon, even(wide));
    const places = stacked(words, width / 2, top);
    return { body: { width, height: top + high }, outline: { x: (width - figure.width) / 2, y: 0, ...figure }, name: places[0]!, small: places[1] ?? null, kept: null };
  }

  const { pad, least } = DRAWN;
  const clear = isOpen ? CLEAR_BEFORE : CLEAR;
  // The lid and the open end belong to the shape: no word stands on them.
  const [over, under] = form === "cylinder" ? [2 * CAP + clear.lid, CAP + clear.foot] : [pad, pad];
  const [left, right] = form === "tube" ? [CAP + clear.end, TUBE_END + clear.rings] : [pad, pad];
  const width = Math.max(least.width, even(wide + left + right), even(below ? (list?.width ?? 0) : 0));
  const height = Math.max(least.height, even(high + over + under));
  const places = stacked(words, (left + width - right) / 2, over + (height - over - under - high) / 2, apart);
  const kept = list && (below ? { x: (width - list.width) / 2, y: height + 2 * DRAWN.gap, ...list } : places.at(-1)!);
  return { body: { width, height: height + below }, outline: { x: 0, y: 0, width, height }, name: places[0]!, small: small ? places[1]! : null, kept: kept ?? null };
}

/** Lays out a piece whose words have not been measured yet. */
export function layoutOf(body: Looks, measure: Measure): Layout {
  return arranged(body, Object.fromEntries(wordsOf(body).map(({ role, words, font, family }) => [role, measure(words, font, family)])));
}

/** The size of a piece's body. */
export const sizeOf = (body: Looks, measure: Measure): Size => layoutOf(body, measure).body;

/**
 * Where the figure of a piece on the board is, which arrows from the side go by: its icon, or its outline. The words of a drawn
 * piece stand in it, but for those of a person.
 */
export function figureOf(e: El): Place {
  const bob = bobOf(e) as Body;
  if (!isDrawn(bob)) return under(e).icon;
  const { x, y, width, height } = e;
  if (formOf(bob) !== "person") return { x, y, width, height: height - listHeight(bob) };
  return { x: x + (width - DRAWN.person.width) / 2, y, ...DRAWN.person };
}

/** What the parts of one piece, or of one group, have in common. */
export type Family = { owner: string; groupIds: readonly string[] };
export const familyOf = (owner: string): Family => ({ owner, groupIds: [`${owner}-parts`] });

/** The icon of the piece whose body is at `body`. */
export function iconSkeleton({ owner, groupIds }: Family, body: Omit<Box, "id">, icon: string): Skeleton {
  return {
    id: `${owner}-icon`,
    type: "image",
    ...under(body).icon,
    fileId: icon,
    status: "saved",
    groupIds: [...groupIds],
    customData: { bob: { v: 1, role: "icon", owner } },
  };
}

/** A whole number from a name, always the same: a piece is sketched with the same strokes wherever it is drawn. */
const seedOf = (owner: string): number => [...owner].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)!) % 2147483647, 7);

/** For Excalidraw: a line is a curve through its points. */
const CURVED = { type: 2 } as const;
/** The fields that make an outline what it is: its shape and its size. `isClosed` as for `strokeOf`. */
export function outlineShape(body: Looks, size: Size, isClosed = false): { type: string; width: number; height: number; strokeStyle: string; roundness: { type: number } | null; points?: Point[] } {
  const form = formOf(body);
  const points = strokeOf(form, size, isClosed);
  const { width, height } = size;
  return { type: points ? "line" : "rectangle", width, height, strokeStyle: form === "dashed" ? "dashed" : "solid", roundness: form === "cylinder" && isClosed ? CURVED : null, ...(points && { points }) };
}

/** How an outline is drawn and filled. */
export type Paint = Pick<El, "strokeColor" | "backgroundColor" | "fillStyle" | "strokeWidth" | "roughness" | "opacity">;
/** That of a new piece, on the board with this ink. */
export function newPaint(body: Looks, ink: string): Paint {
  const { line, fill } = familyColours(lookOfInk(ink), familyOfPart(body));
  return { strokeColor: line, backgroundColor: fill, fillStyle: "solid", ...LINES.drawn };
}

/** The outline of a drawn piece, at its place on the board. `isClosed` counts for one that has its paint already. */
export function outlineSkeleton({ owner, groupIds }: Family, body: Looks, place: Place, paint: Paint, isClosed = isFamilyColour(paint.backgroundColor)): Skeleton {
  const { points, ...shape } = outlineShape(body, place, isClosed);
  const [x, y] = points?.[0] ?? [0, 0];
  return {
    id: `${owner}-outline`,
    ...shape,
    // A line is placed by its first point, and its points are counted from there.
    x: place.x + x,
    y: place.y + y,
    ...(points && { points: points.map(([a, b]) => [a - x, b - y]) }),
    ...paint,
    seed: seedOf(owner),
    groupIds: [...groupIds],
    customData: { bob: { v: 1, role: "outline", owner } },
  };
}

/** Words of a drawn piece. `middle` and `top` are on the board. */
export function wordsSkeleton({ owner, groupIds }: Family, { role, words, font, family }: Words, middle: number, top: number, ink: string): Skeleton {
  return {
    id: `${owner}-${role}`,
    type: "text",
    text: words,
    x: middle,
    y: top,
    width: 0,
    height: 0,
    textAlign: "center",
    fontSize: font,
    fontFamily: family,
    strokeColor: ink,
    groupIds: [...groupIds],
    customData: { bob: { v: 1, role, owner } },
  };
}

/** The caption of the piece whose body is at `body`. */
export function captionSkeleton({ owner, groupIds }: Family, body: Omit<Box, "id">, label: string, ink: string): Skeleton {
  const { middle, top } = under(body);
  return {
    id: `${owner}-caption`,
    type: "text",
    text: captionLines(label),
    // A centred text is placed by its middle. Excalidraw measures it, whatever size stands here.
    x: middle,
    y: top,
    width: 0,
    height: 0,
    textAlign: "center",
    fontSize: PIECE.font,
    fontFamily: PIECE.family,
    strokeColor: ink,
    groupIds: [...groupIds],
    customData: { bob: { v: 1, role: "caption", owner } },
  };
}

/**
 * A piece, its body last and so on top: presses and arrows drawn by hand meet the body first. Ids are `${owner}-body` and
 * that with the role of each part, and all share the group `${owner}-parts`.
 */
export function pieceSkeletons(p: {
  owner: string;
  catalogue: string;
  kind: string;
  generic: string | null;
  technology: string | null;
  label: string;
  note?: string;
  shown?: Shown;
  details?: string[];
  /** The icon's file. */
  icon: string;
  /** The colour of the caption, and what says on which board an outline gets the colours of its family. */
  ink: string;
  measure: Measure;
  /** Where the middle of the icon goes, or that of the outline. */
  x: number;
  y: number;
}): Skeleton[] {
  const { owner, catalogue, kind, generic, technology, label, note = "", shown, details } = p;
  const family = familyOf(owner);
  const bob: Body = { v: 1, role: "body", owner, catalogue, kind, generic, technology, label, note, ...(shown && { shown }), ...(details?.length && { details }) };
  const layout = layoutOf(bob, p.measure);
  const { outline, body: size } = layout;
  const place = { x: p.x - size.width / 2, y: p.y - outline.height / 2, ...size };
  const body: Skeleton = {
    id: `${owner}-body`,
    type: "rectangle",
    ...place,
    strokeColor: "transparent",
    backgroundColor: HOLLOW,
    fillStyle: "solid",
    // Flat, without Excalidraw's hand-drawn look.
    roughness: 0,
    strokeWidth: 1,
    groupIds: [...family.groupIds],
    customData: { bob },
  };
  if (!isDrawn(bob)) return [iconSkeleton(family, place, p.icon), captionSkeleton(family, place, label, p.ink), body];
  return [
    outlineSkeleton(family, bob, { ...outline, x: place.x + outline.x, y: place.y + outline.y }, newPaint(bob, p.ink)),
    ...wordsOf(bob).map((words) => {
      const { x, y, width } = placeOf(layout, words.role);
      return wordsSkeleton(family, words, place.x + x + width / 2, place.y + y, p.ink);
    }),
    body,
  ];
}
