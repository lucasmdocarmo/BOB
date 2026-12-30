// The body decides: whatever a copy, an undo, the eraser or a stray key did to a piece or a group, its body or rectangle
// says what the rest must look like. `tidy` reads only what is on the board now and never what was there before, so it gives
// the same answer after an undo, a redo, a paste and a reload. One pass is enough: a tidied board needs nothing.
import { landOn, toBodies } from "./attach.ts";
import { bobOf, boxOf, drawnPoints, isNewer, listIn, namedAfter, newerOwner, roleOf, tip, turnedBack, type Bob, type Body, type El, type End, type Group, type Point, type Shown, type Skeleton } from "./bob.ts";
import { tidyComments } from "./comment.ts";
import { familyOf, isFamilyColour, isOfNow, isOpen, repainted, showsFill } from "./family.ts";
import { followed } from "./follow.ts";
import { GROUP, lineStyle, tagSkeleton } from "./group.ts";
import { INKED, groundIn, inkOver } from "./ink.ts";
import { LOOKS, groupColours, inkFor, isGroupColour, nameOn, type Look } from "./look.ts";
import { depthsOf, together } from "./nesting.ts";
import { placeOf, HOLLOW, PIECE, arranged, figureOf, iconSkeleton, isDrawn, isSized, layoutOf, newPaint, outlineShape, outlineSkeleton, wordsOf, wordsSkeleton, type Measure, type Paint, type Sizes, type Words } from "./piece.ts";
import { wholeAround } from "./reach.ts";
import { isOwn } from "./select.ts";
import { STYLES, lettersFor, shownBy, styleOf, styled } from "./style.ts";
import { runsThrough } from "./ways.ts";

export type Fix =
  /** Plain fields of an element that is there. */
  | { id: string; set: Record<string, unknown> }
  /** An element that is missing. A tag brings its title. */
  | { make: Skeleton };
/** What is wrong with a board. `order` is every id in the order the elements must have, or null when the order is right. */
export type Tidied = { fixes: Fix[]; order: string[] | null };
/**
 * `measure` is asked only for words that are new, and for those whose size is not known: Excalidraw keeps the size of a text
 * with it. `turned`: the look has changed just now, so the drawing's own ink turns too. `empty`: how a board without pieces
 * looks, drawn or with icons. `shown`: the board takes that look just now, with all that is on it. `anew`: the
 * letters have come only now, and all words are measured again. `refilled`: the outlines whose fill the learner has just changed.
 */
export type Around = { look: Look; tool: string; iconOf: (body: Body) => string; measure: Measure; turned?: boolean; empty: Shown; shown?: Shown; anew?: boolean; refilled?: ReadonlySet<string> };

type Role = Bob["role"];
type Change = Partial<El> & { [more: string]: unknown };
/**
 * A live body or group's rectangle, and the ids of its parts: as many as there are, and all of them once it is whole.
 * `hasNewer`: a newer BOB wrote one of them. It is there but not among the parts, so none is made or brought back in its place,
 * and the others keep their order beside it.
 */
type Unit = { id: string; parts: Map<Role, string>; hasNewer: boolean };

const ENDS = ["start", "end"] as const;
const BINDING = { start: "startBinding", end: "endBinding" } as const;
/** How far off a free end may lie, to be attached again. Excalidraw holds a right-angle arrow at 5, and any other up to 32 from something large. */
const REACH = { rightAngle: 10, other: 32 } as const;

export function tidy(all: readonly El[], around: Around): Tidied {
  const draft = draftOf(all);
  setWordsFree(draft);
  const groupFor = familyGroups(draft);
  const pieces = identify(draft, groupFor, "body", ["icon", "outline", "caption", "small", "kept"], false);
  const groups = identify(draft, groupFor, "group", ["tag", "title"], around.tool === "eraser");
  sendStrangersOut(draft, [...pieces, ...groups]);
  const had = styleOf(all, around.empty);
  const style = around.shown ?? had;
  for (const piece of pieces) tidyPiece(draft, piece, style, around);
  if (around.shown || around.anew) restyle(draft, around.shown, around.measure, had !== style);
  // The inks come after the arrows: they go by what is attached to what, and by where everything lies.
  tidyArrows(draft);
  turnInk(draft, around);
  tidyGroups(draft, groups, style, around);
  // Last: they keep clear of everything, and nothing goes by them.
  tidyComments(draft, { ...around, shown: style });
  tellBothSides(draft);
  return { fixes: draft.fixes(), order: orderOf(draft, pieces, groups) };
}

/** Only the comments put right, for the end of a move: it is one step with what moved. */
export function tidiedComments(all: readonly El[], around: Around): Tidied {
  const draft = draftOf(all);
  tidyComments(draft, { ...around, shown: styleOf(all, around.empty) });
  return { fixes: draft.fixes(), order: null };
}

// --- The board while it is put right ---------------------------------------------------------------------------------

type Draft = ReturnType<typeof draftOf>;

/** A board that takes corrections, so that each rule sees what the ones before it have put right. `all` stays as it is. */
function draftOf(all: readonly El[]) {
  const now = new Map(all.map((e) => [e.id, e]));
  const changes = new Map<string, Change>();
  const makes: Skeleton[] = [];
  const ids = new Set(now.keys());

  return {
    now,
    makes,
    /** Whether an element was there before anything was put right. */
    wasThere: (id: string): boolean => all.some((e) => e.id === id && !e.isDeleted),
    /** The element as it is by now. Asked only for ids that are known to be there. */
    get: (id: string): El => now.get(id)!,
    /** Puts fields of an element right. What a newer BOB wrote is never touched. */
    put(id: string, change: Change): void {
      const e = now.get(id);
      if (!e || isNewer(e)) return;
      const wrong = Object.entries(change).filter(([field, value]) => !same(value, fieldOf(e, field)));
      if (wrong.length === 0) return;
      const right = Object.fromEntries(wrong);
      now.set(id, { ...e, ...right });
      changes.set(id, { ...changes.get(id), ...right });
    },
    make(skeleton: Skeleton): void {
      makes.push(skeleton);
    },
    /** An id for something new: the one that is wanted, or that with a number when an element has it, erased ones included. */
    newId(want: string): string {
      const id = free(want, ids);
      ids.add(id);
      return id;
    },
    /** What is different now, each element once. A field that ended as it began is left out. */
    fixes(): Fix[] {
      const sets = all.flatMap((e) => {
        const changed = Object.entries(changes.get(e.id) ?? {}).filter(([field, value]) => !same(value, fieldOf(e, field)));
        return changed.length > 0 ? [{ id: e.id, set: Object.fromEntries(changed) }] : [];
      });
      return [...sets, ...makes.map((make) => ({ make }))];
    },
  };
}

const fieldOf = (e: El, field: string): unknown => (e as Record<string, unknown>)[field];

/** Whether two values of a field are the same. Places are worked out with fractions, so they may differ by a hair. NaN is the same as NaN. */
function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 0.01;
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** Whether a damaged element still has these. Without them everything worked out from it would be NaN. */
const areNumbers = (...values: readonly unknown[]): boolean => values.every((value) => Number.isFinite(value));

/** The name that is wanted, or that name with `-2`, `-3` and so on when it is taken. */
function free(want: string, taken: ReadonlySet<string | undefined>): string {
  let name = want;
  for (let n = 2; taken.has(name); n += 1) name = `${want}-${n}`;
  return name;
}

// --- Who belongs to whom ---------------------------------------------------------------------------------------------

/**
 * Says which Excalidraw group a body or a rectangle shares with its parts. That is the innermost it is in, but not one that
 * is another's already, or that is named after an owner who has it too. A copy's group has a name that Excalidraw made up,
 * like the groups of the learner: it is the copy's own when a part is in it as well (`isShared`), and no other piece has it
 * further out.
 */
function familyGroups(draft: Draft): (head: El, owner: string, own: string, isShared: boolean) => string {
  const live = [...draft.now.values()].filter((e) => !e.isDeleted);
  const heads = live.filter((e) => isHead(e) && !isNewer(e));
  const taken = new Set([...heads, ...live.filter((e) => newerOwner(e) !== undefined)].map((e) => e.groupIds[0]));
  const rightful = new Set<string>();
  for (const e of live) {
    const [owner, inner] = [bobOf(e)?.owner, e.groupIds[0]];
    if (owner !== undefined && inner !== undefined && namedAfter(inner) === owner) rightful.add(inner);
  }
  const outer = new Set(heads.flatMap((e) => e.groupIds.slice(1)));
  const given = new Set<string>();
  return (head, owner, own, isShared) => {
    const [inner = ""] = head.groupIds;
    const name = namedAfter(inner);
    const isIts = name === undefined ? isShared && !outer.has(inner) : name === owner || !rightful.has(inner);
    const id = isIts && !given.has(inner) ? inner : free(`${own}-parts`, taken);
    taken.add(id);
    given.add(id);
    return id;
  };
}

/**
 * Finds the parts of each live body, or of each live rectangle of a group, and gives every one an owner and a group of its
 * own. This is how a copy becomes a piece of its own, whichever way it was made: it comes with the owner of the original, and
 * the first in the list keeps it. Parts are brought back with their body, and erased without one, unless a newer BOB wrote it.
 */
function identify(draft: Draft, groupFor: ReturnType<typeof familyGroups>, main: "body" | "group", roles: readonly Role[], locked: boolean): Unit[] {
  const heads = new Map<string, El[]>();
  const parts = new Map<string, El[]>();
  for (const e of draft.now.values()) {
    const bob = bobOf(e);
    if (bob?.role === main && !e.isDeleted && !isNewer(e)) listIn(heads, bob.owner).push(e);
    else if (bob && roles.includes(bob.role)) listIn(parts, bob.owner).push(e);
  }

  // What a newer BOB wrote keeps its owner, its group and its parts. So does a head without a place.
  const newer = [...draft.now.values()].filter((e) => !e.isDeleted && newerOwner(e) !== undefined);
  const newerOwners = new Set(newer.map(newerOwner));
  const owners = new Set([...heads.keys(), ...newerOwners]);
  const units: Unit[] = [];

  for (const [owner, sameOwner] of heads) {
    const shares = share(sameOwner, parts.get(owner) ?? [], newer.filter((e) => newerOwner(e) === owner));
    parts.delete(owner);
    for (const [n, head] of sameOwner.entries()) {
      const own = n === 0 ? owner : free(head.id, owners);
      owners.add(own);
      const its = shares.get(head.id) ?? [];
      const isShared = head.groupIds.length > 0 && [...its, ...newer].some((e) => e.groupIds[0] === head.groupIds[0]);
      const group = groupFor(head, owner, own, isShared);

      const common = { angle: 0, locked, groupIds: [group, ...head.groupIds.filter((id) => id !== group)] };
      draft.put(head.id, { ...common, customData: ownedBy(head, own) });
      const unit: Unit = { id: head.id, parts: new Map(), hasNewer: newer.some((e) => e.groupIds[0] === group) };
      for (const role of roles) {
        const [kept, ...spare] = its.filter((e) => roleOf(e) === role).sort(liveFirst);
        for (const e of spare) draft.put(e.id, { isDeleted: true });
        if (!kept || (kept.isDeleted && unit.hasNewer)) continue;
        draft.put(kept.id, { ...common, isDeleted: false, customData: ownedBy(kept, own) });
        unit.parts.set(role, kept.id);
      }
      units.push(unit);
    }
  }
  for (const [owner, left] of parts) {
    if (!newerOwners.has(owner)) for (const e of left) draft.put(e.id, { isDeleted: true });
  }
  return units;
}

const liveFirst = (a: El, b: El) => Number(a.isDeleted) - Number(b.isDeleted);

const ownedBy = (e: El, owner: string): El["customData"] => {
  const bob = bobOf(e);
  return bob?.owner === owner ? e.customData : { ...e.customData, bob: { ...bob, owner } };
};

/**
 * Which parts go with which of the heads that have the same owner: those of its group, and to the first also those of no
 * head's group. `newer` is what a newer BOB wrote for that owner: the parts in its group are left alone.
 */
function share(heads: readonly El[], parts: readonly El[], newer: readonly El[]): Map<string, El[]> {
  const shares = new Map<string, El[]>();
  for (const part of parts) {
    const head = heads.find((h) => h.groupIds.length > 0 && together(h, part));
    if (head) listIn(shares, head.id).push(part);
  }
  const [first] = heads;
  const isNewers = (part: El) => newer.some((e) => e.groupIds[0] === part.groupIds[0]);
  const lost = parts.filter((part) => !isNewers(part) && !heads.some((h) => h.groupIds.length > 0 && together(h, part)));
  if (first) listIn(shares, first.id).push(...lost);
  return shares;
}

/**
 * The group of a piece, a group or a shape from the palette is for its own parts alone. Excalidraw gives a new text the groups
 * of the shape under it: a remark in a group would be one more part of the frame, and nobody could open it again. Whatever
 * else carries such an id loses it, and stays in the groups that the learner made.
 */
function sendStrangersOut(draft: Draft, units: readonly Unit[]): void {
  const families = new Map<string, string | undefined>();
  for (const { id, parts } of units) for (const part of [id, ...parts.values()]) families.set(part, draft.get(id).groupIds[0]);
  const names = new Set(families.values());

  for (const e of draft.now.values()) {
    if (e.isDeleted || e.groupIds.length === 0) continue;
    const family = families.get(e.id);
    if (family === undefined && isOwn(e)) continue; // a part beside a body or a rectangle that a newer BOB wrote
    const owner = shapeOwner(e, draft.now);
    const kept = e.groupIds.filter((id) => {
      if (names.has(id)) return id === family;
      const name = namedAfter(id);
      return name === undefined || name === owner;
    });
    if (kept.length < e.groupIds.length) draft.put(e.id, { groupIds: kept });
  }
}

/** The owner of a shape from the palette. What is written in one goes with it. */
function shapeOwner(e: El, all: ReadonlyMap<string, El>): string | undefined {
  const bob = bobOf((e.type === "text" && all.get(e.containerId ?? "")) || e);
  return bob?.role === "shape" ? bob.owner : undefined;
}

// --- Pieces ----------------------------------------------------------------------------------------------------------

/**
 * A text with the words it must show, in the right letters, and as large as Excalidraw makes it with them. When it cannot be
 * measured it gets no size, and so it is measured again the next time. True when it did not show these words, that large.
 */
function sayIn(draft: Draft, id: string, { words, font, family }: Omit<Words, "role">, { measure, anew }: Pick<Around, "measure" | "anew">): boolean {
  const was = draft.get(id);
  const letters = lettersFor(family, was.fontFamily);
  const isOther = was.fontFamily !== undefined && letters !== was.fontFamily;
  if (was.text === words && was.fontSize === font && !isOther && isSized(was) && !anew) return false;
  const size = measure(words, font, letters);
  if (anew && was.text === words && !isOther && same([was.width, was.height], [size.width, size.height])) return false;
  const lineHeight = Object.values(STYLES).find((style) => style.fontFamily === letters)?.lineHeight;
  draft.put(id, { text: words, originalText: words, fontSize: font, ...(isOther && { fontFamily: letters, lineHeight }), ...(isSized(size) ? size : { width: 0, height: 0 }) });
  return true;
}

/**
 * A body is hollow and as large as what shows, and that lies under it and shows what it says: an icon and a caption, or an
 * outline and its words. It takes the look of the board, `style`, unless it chose alone.
 */
function tidyPiece(draft: Draft, piece: Unit, style: Shown, { look, iconOf, measure, anew }: Around): void {
  draft.put(piece.id, { strokeColor: "transparent", backgroundColor: HOLLOW, fillStyle: "solid" });
  const before = draft.get(piece.id);
  const said = bobOf(before) as Body;
  const was = figureBefore(draft, piece, said);
  const takes = !said.alone && shownBy(said) !== style;
  if (takes) {
    const { shown: _, ...rest } = said;
    draft.put(piece.id, { customData: { ...before.customData, bob: style === "drawn" ? { ...rest, shown: style } : rest } });
  }
  const bob = bobOf(draft.get(piece.id)) as Body;
  const texts = wordsOf(bob);
  // What only the other look has goes, and so do words that this piece has none of.
  const drawn = isDrawn(bob);
  const shows = new Set<Role>([drawn ? "outline" : "icon", ...texts.map(({ role }) => role)]);
  for (const [role, id] of piece.parts) {
    if (shows.has(role)) continue;
    draft.put(id, { isDeleted: true });
    piece.parts.delete(role);
  }

  let isNew = takes || was.shown !== shownBy(bob);
  const sizes: Sizes = {};
  for (const text of texts) {
    const id = piece.parts.get(text.role);
    if (id) {
      draft.put(id, { containerId: null });
      isNew = sayIn(draft, id, text, { measure, anew }) || isNew;
    }
    sizes[text.role] = id ? draft.get(id) : measure(text.words, text.font, text.family);
  }
  const paint = drawn ? paintFor(draft, piece, bob, look) : null;
  const layout = arranged(bob, sizes, paint?.isOpen);
  // The body first: what lies under it goes by its corner.
  fit(draft, piece.id, layout, was, isNew);
  const body = draft.get(piece.id);
  const family = { owner: bob.owner, groupIds: body.groupIds };
  const { ink } = LOOKS[look];

  const place = { ...layout.outline, x: body.x + layout.outline.x, y: body.y + layout.outline.y };
  if (paint) tidyOutline(draft, piece, bob, place, paint);
  else tidyIcon(draft, piece, iconSkeleton(family, place, iconOf(bob)));

  for (const text of texts) {
    const at = placeOf(layout, text.role);
    const id = piece.parts.get(text.role);
    if (id) {
      draft.put(id, { x: body.x + at.x, y: body.y + at.y });
    } else if (!piece.hasNewer) {
      makePart(draft, piece, text.role, wordsSkeleton(family, text, body.x + at.x + at.width / 2, body.y + at.y, ink));
    }
  }
}

function makePart(draft: Draft, piece: Unit, role: Role, skeleton: Skeleton): void {
  const id = draft.newId(skeleton.id);
  draft.make({ ...skeleton, id });
  piece.parts.set(role, id);
}

function tidyIcon(draft: Draft, piece: Unit, skeleton: Skeleton): void {
  const icon = piece.parts.get("icon");
  const { x, y, width, height } = skeleton;
  const fileId = skeleton.fileId as string;
  if (icon) draft.put(icon, { x, y, width, height, scale: [1, 1], crop: null, status: "saved", fileId });
  else if (!piece.hasNewer) makePart(draft, piece, "icon", skeleton);
}

type Painted = { paint: Paint; isOpen: boolean };
/**
 * How the outline of a piece is painted: as it is, but that the colours which BOB gave are those of the family that the piece has now,
 * on the board as it is now. A line from before there were fills stays open: closed it would show a fill that was picked and never
 * seen. One that takes the place of an outline of another type is closed when that had a fill.
 */
function paintFor(draft: Draft, piece: Unit, bob: Body, look: Look): Painted {
  const outline = piece.parts.get("outline");
  // One that a newer BOB wrote is not to be read: its piece keeps its size.
  if (!outline) return { paint: newPaint(bob, LOOKS[look].ink), isOpen: piece.hasNewer };
  const was = draft.get(outline);
  const { strokeColor, backgroundColor, fillStyle, strokeWidth, roughness, opacity } = was;
  const paint = { ...repainted({ strokeColor, backgroundColor }, look, familyOf(bob)), fillStyle, strokeWidth, roughness, opacity };
  const isSame = was.type === outlineShape(bob, was).type;
  return { paint, isOpen: !isFamilyColour(paint.backgroundColor) && (isSame ? isOpen(was) : !showsFill(was) && !isOfNow(was)) };
}

/** An element cannot become another type: a piece that was a box and is a cylinder now gets a new outline, painted as the old one was. */
function tidyOutline(draft: Draft, piece: Unit, bob: Body, place: Parameters<typeof outlineSkeleton>[2], { paint, isOpen: isHollow }: Painted): void {
  const outline = piece.parts.get("outline");
  const skeleton = outlineSkeleton({ owner: bob.owner, groupIds: draft.get(piece.id).groupIds }, bob, place, paint, !isHollow);
  const { type, x, y, width, height } = skeleton;
  const strokeStyle = skeleton.strokeStyle as string;
  const points = skeleton.points as El["points"];
  const roundness = skeleton.roundness as El["roundness"];
  if (outline && draft.get(outline).type === type) {
    const { strokeColor, backgroundColor } = paint;
    draft.put(outline, { x, y, width, height, strokeStyle, strokeColor, backgroundColor, ...(points !== undefined && { points }), ...(points !== undefined && !isHollow && { roundness }) });
    return;
  }
  if (outline) draft.put(outline, { isDeleted: true });
  if (!piece.hasNewer) makePart(draft, piece, "outline", skeleton);
}

type Figure = Pick<El, "y" | "height"> & { shown: Shown };
/** The figure of a piece until now, up and down: what the body says can be newer than what shows. An outline that was pulled larger with its body counts as it is. */
function figureBefore(draft: Draft, piece: Unit, said: Body): Figure {
  const body = draft.get(piece.id);
  const there = (role: Role) => {
    const id = piece.parts.get(role);
    return id !== undefined && draft.wasThere(id) ? draft.get(id) : undefined;
  };
  const [outline, icon] = [there("outline"), there("icon")];
  if (outline && isSized(outline) && (isDrawn(said) || !icon)) return { y: body.y, height: outline.height, shown: "drawn" };
  if (icon && isDrawn(said)) return { y: body.y, height: PIECE.icon, shown: "icon" };
  const { y, height } = figureOf(body);
  return { y, height, shown: shownBy(said) };
}

/** What every body measured before they fitted. Arrows had their places along its whole sides, and now have them along the icon. */
const ONCE = { width: 96, height: 104 } as const;

/**
 * Makes a body as large as what shows of its piece, and takes along what is attached to it. The middle of its figure stays.
 * `isNew`: the words are others, or the look is.
 */
function fit(draft: Draft, id: string, layout: ReturnType<typeof layoutOf>, was: Pick<El, "y" | "height">, isNew: boolean): void {
  const body = draft.get(id);
  const side = layout.outline.height;
  // A damaged body can have no size, and then only its corner is known.
  const [isWide, isHigh] = [body.width, was.height].map((size) => Number.isFinite(size) && size > 0);
  const to = {
    x: isWide ? body.x + (body.width - layout.body.width) / 2 : body.x,
    y: isHigh ? was.y + (was.height - side) / 2 : body.y,
    ...layout.body,
  };
  if (same([body.x, body.y, body.width, body.height], [to.x, to.y, to.width, to.height])) return;
  // With other words the ends beside the figure stay where they are on it. With the same ones the body was pulled larger, and they with it.
  const isOld = same([body.width, body.height], [ONCE.width, ONCE.height]);
  const whole = isOld ? PIECE.icon : isNew ? (body.height * side) / was.height : to.height;
  // An arrow at a body without a size keeps its way: nobody knows where that body's edges were.
  const arrows = isSized(body) ? followed(body, to, whole, [...draft.now.values()], side) : [];
  for (const { id: each, set } of [{ id, set: to }, ...arrows]) draft.put(each, set);
}

/** Words in a shape or on an arrow go by their middle, words of their own by where they begin. */
const isCentred = (e: El): boolean => Boolean(e.containerId) || roleOf(e) === "shape";

/**
 * Gives all that is not a piece the lines and the letters of a look, and measures its words. Without a look it only measures.
 * Words keep their place, their breaks, and a width given by hand. `isTurning`: the board had the other look. Erased ones too, or an undo would bring them back in the other look.
 */
function restyle(draft: Draft, shown: Shown | undefined, measure: Measure, isTurning: boolean): void {
  for (const e of draft.now.values()) {
    const set = shown ? styled(shown, e, isTurning) : {};
    const isText = e.type === "text" && Boolean(e.text);
    if (isText && INKED.has(roleOf(e))) continue;
    // Of a tag's title the rules for groups take care.
    if (isText && (shown ? set.fontFamily : roleOf(e) !== "title")) {
      const size = measure(e.text!, e.fontSize ?? PIECE.font, set.fontFamily ?? e.fontFamily);
      const width = e.autoResize === false ? e.width : size.width;
      if (isSized(size)) Object.assign(set, { width, height: size.height, ...(isCentred(e) && { x: e.x + (e.width - width) / 2, y: e.y + (e.height - size.height) / 2 }) });
    }
    if (Object.keys(set).length > 0) draft.put(e.id, set);
  }
}

// --- Groups ----------------------------------------------------------------------------------------------------------

/** A rectangle has the colours of its depth, unless they were picked by hand, and its tag and title follow it. */
function tidyGroups(draft: Draft, groups: readonly Unit[], style: Shown, { look, tool, measure, anew }: Around): void {
  const ids = new Set(groups.map(({ id }) => id));
  // In the order of the board, by which `nesting` tells copies apart. `groups` go by their owners.
  const depths = depthsOf([...draft.now.values()].filter((e) => ids.has(e.id)));

  for (const group of groups) {
    const { strokeColor = "", backgroundColor = "" } = draft.get(group.id);
    const colours = groupColours(look, depths.get(group.id) ?? 0);
    const line = isGroupColour(strokeColor) ? colours.line : strokeColor;
    const fill = isGroupColour(backgroundColor) ? colours.fill : backgroundColor;
    const bob = bobOf(draft.get(group.id)) as Group;
    draft.put(group.id, { strokeColor: line, backgroundColor: fill, strokeStyle: lineStyle(bob.group) });

    const [tag, title] = [group.parts.get("tag"), group.parts.get("title")];
    if (tag && title) tidyTag(draft, group.id, tag, title, line, look, { measure, anew });
    else if (!group.hasNewer) makeTag(draft, group, line, look, style, tool === "eraser");
  }
}

/** A tag in the corner of its group, as wide as its title needs, and the title in its middle. */
function tidyTag(draft: Draft, group: string, tag: string, title: string, line: string, look: Look, measuring: Pick<Around, "measure" | "anew">): void {
  const box = draft.get(group);
  sayIn(draft, title, { words: (bobOf(box) as Group).label, font: GROUP.font, family: draft.get(title).fontFamily ?? PIECE.family }, measuring);
  const { width, height } = draft.get(title);
  const [x, y] = [box.x + GROUP.tagLeft, box.y + GROUP.tagTop];
  const others = (draft.get(tag).boundElements ?? []).filter((bound) => bound.type !== "text");
  draft.put(tag, {
    x,
    y,
    width: width + 2 * GROUP.tagPad,
    height: GROUP.tagHeight,
    strokeColor: "transparent",
    backgroundColor: line,
    fillStyle: "solid",
    boundElements: [{ id: title, type: "text" }, ...others],
  });
  draft.put(title, { containerId: tag, strokeColor: nameOn(line, look, groundIn(box, look)), x: x + GROUP.tagPad, y: y + (GROUP.tagHeight - height) / 2 });
}

/** Excalidraw makes a title only together with its tag. When one of them is missing, the other goes and both are made. */
function makeTag(draft: Draft, group: Unit, line: string, look: Look, style: Shown, locked: boolean): void {
  for (const id of group.parts.values()) draft.put(id, { isDeleted: true });
  const box = draft.get(group.id);
  const { owner, label } = bobOf(box) as Group;
  const [tag, title] = [draft.newId(`${owner}-tag`), draft.newId(`${owner}-title`)];
  const skeleton = tagSkeleton({ owner, groupIds: box.groupIds }, box, label, line, nameOn(line, look, groundIn(box, look)), style);
  draft.make({ ...skeleton, id: tag, locked, label: { ...(skeleton.label as object), id: title, locked } });
  group.parts.set("tag", tag).set("title", title);
}

// --- Words, arrows and ink -------------------------------------------------------------------------------------------

/** Whether an element is one that decides for others: the body of a piece, or the rectangle of a group. */
const isHead = (e: El | undefined): boolean => e !== undefined && (roleOf(e) === "body" || roleOf(e) === "group");

/**
 * Words typed into a body or a group's rectangle become a text of their own, with the lines that they were broken into: left
 * to size itself, such a text would become one long line when it is opened again. The other way round, a caption or a title that
 * was put into a shape leaves it: the shape must forget it too, because Excalidraw goes by what the shape lists. It also
 * forgets a text that is not there any more, or a part that is made again under that id would become its text.
 */
function setWordsFree(draft: Draft): void {
  const isNotIts = (text: El | undefined) => !text || ["caption", "small", "kept", "title"].includes(roleOf(text) ?? "");
  for (const e of draft.now.values()) {
    if (e.type === "text" && !bobOf(e) && isHead(draft.now.get(e.containerId ?? ""))) {
      const isBroken = e.originalText !== undefined && e.originalText !== e.text;
      draft.put(e.id, { containerId: null, ...(isBroken && { autoResize: false }) });
    }
    if (!e.boundElements || roleOf(e) === "tag") continue;
    const kept = e.boundElements.filter(({ id, type }) => type !== "text" || !(isHead(e) || isNotIts(draft.now.get(id))));
    if (kept.length < e.boundElements.length) draft.put(e.id, { boundElements: kept });
  }
}

/** Lets go of what is erased, attaches again what an undo left hanging, and moves ends from a part to what stands for it. */
function tidyArrows(draft: Draft): void {
  const isThere = (id: string) => draft.now.get(id)?.isDeleted === false;
  for (const arrow of draft.now.values()) {
    if (arrow.type !== "arrow" || arrow.isDeleted) continue;
    for (const end of ENDS) {
      const binding = arrow[BINDING[end]];
      if (binding && !isThere(binding.elementId)) draft.put(arrow.id, { [BINDING[end]]: null });
    }
  }

  // The eraser leaves an arrow's end in what it erases. Let go above, the end is still free when an undo brings that back.
  // This is for shapes drawn by hand as well: their arrows were let go in the same way. A shape can also list an arrow whose
  // end was dragged from it to another shape. Its other end may be free on purpose, and stays so unless it lies at the shape.
  for (const box of draft.now.values()) {
    if (box.isDeleted || box.points) continue; // nothing is attached to a line
    for (const { id } of box.boundElements ?? []) {
      const arrow = draft.now.get(id);
      if (arrow?.type === "arrow" && !arrow.isDeleted) attachAgain(draft, arrow, box);
    }
  }

  // After the above, so that an end that was attached inside a piece is moved out in the same pass.
  for (const { arrowId, end, bodyId } of toBodies([...draft.now.values()])) {
    const [arrow, box] = [draft.get(arrowId), draft.get(bodyId)];
    if (isNewer(box)) continue; // it has no place, so the end stays on the part
    if (comesFromInside(box, arrow, end)) {
      draft.put(arrowId, { [BINDING[end]]: holdAt(box, arrow, end) });
      continue;
    }
    const { binding, ...geometry } = landOn({ ...arrow, points: arrow.points ?? [] }, end, box);
    const way = arrow.elbowed ? { fixedSegments: null } : {}; // the stretches that were moved by hand lead to the old place
    const hold = orLetGo({ elementId: bodyId, ...binding });
    draft.put(arrowId, hold ? { ...geometry, ...way, [BINDING[end]]: hold } : { [BINDING[end]]: null });
  }
}

/** Whether an arrow to a group's tag begins in that group. Its end lands outside the rectangle, and the arrow would be drawn across the group. */
function comesFromInside(box: El, arrow: El, end: End): boolean {
  return roleOf(box) === "group" && offEdge(box, arrow, end === "start" ? "end" : "start") <= 0;
}

/** What attaches an end of an arrow to a box where it lies. Null when nothing can. */
function holdAt(box: El, arrow: El, end: End): El["startBinding"] {
  if (!arrow.elbowed) return orLetGo({ elementId: box.id, focus: 0, gap: gapTo(box, arrow, end) });
  const { x, y } = turnedBack(box, tip(arrow, end));
  return orLetGo({ elementId: box.id, fixedPoint: [(x - box.x) / box.width, (y - box.y) / box.height], focus: 0, gap: 0 });
}

/**
 * What attaches an end, or null to let it go when it says no place. A right-angle end is kept as shares of a width and a
 * height, and something flat has none to share.
 */
const orLetGo = (binding: NonNullable<El["startBinding"]>): El["startBinding"] =>
  areNumbers(...(binding.fixedPoint ?? []), binding.gap) ? binding : null;

/**
 * The gap that Excalidraw stores. It is never 0, which would mean the middle of the box, and it is 14 for an end that lies
 * further off than a box of this size holds one: with the whole distance the arrow would stop that far from the box.
 */
function gapTo(box: El, arrow: El, end: End): number {
  const off = Math.abs(offEdge(box, arrow, end));
  const smaller = Math.min(box.width, box.height) * (box.type === "diamond" ? Math.SQRT1_2 : 1);
  const most = Math.max(16, Math.min(smaller / 4, 32));
  return off > most ? 14 : Math.max(1, off);
}

/**
 * Attaches the free end that lies nearer to the edge, inside or outside, of an arrow that something still lists. An end that
 * was pulled off by hand is no longer listed. Deep inside, an end is only at a shape that is filled, as in Excalidraw.
 */
function attachAgain(draft: Draft, arrow: El, box: El): void {
  if (arrow.startBinding?.elementId === box.id || arrow.endBinding?.elementId === box.id) return;
  const reach = arrow.elbowed ? REACH.rightAngle : REACH.other;
  const [nearest, other] = ENDS.filter((end) => !arrow[BINDING[end]])
    .map((end) => ({ end, off: offEdge(box, arrow, end) }))
    .map(({ end, off }) => ({ end, off: isAtWhole(draft, arrow, end, box) ? 0 : off }))
    .filter(({ off }) => Math.abs(off) <= reach || (off < 0 && isFilled(box)))
    .sort((a, b) => Math.abs(a.off) - Math.abs(b.off));
  if (nearest) draft.put(arrow.id, { [BINDING[nearest.end]]: holdAt(box, arrow, nearest.end) });
  if (other && leadsBack(draft, arrow, box)) draft.put(arrow.id, { [BINDING[other.end]]: holdAt(box, arrow, other.end) });
}

/** Whether an end lies where an arrow button puts it: at the outline of the whole shape that this is a part of. */
function isAtWhole(draft: Draft, arrow: El, end: End, box: El): boolean {
  if (!arrow.elbowed || roleOf(box) !== "shape") return false;
  const found = wholeAround({ ...arrow, [BINDING[end]]: holdAt(box, arrow, end) }, end, [...draft.now.values()]);
  return found !== undefined && offEdge({ ...box, type: "rectangle", ...found.whole }, arrow, end) <= REACH.rightAngle;
}

/**
 * Whether an arrow with both ends free at one box led from it back to it. Otherwise the other end belongs to something that
 * lists the arrow too, erased or not. Excalidraw never holds a straight arrow of two points at one box with both ends.
 */
function leadsBack(draft: Draft, arrow: El, box: El): boolean {
  if (!arrow.elbowed && (arrow.points?.length ?? 0) < 3) return false;
  return ![...draft.now.values()].some((e) => e.id !== box.id && e.boundElements?.some((bound) => bound.id === arrow.id));
}

/** Whether Excalidraw attaches an end anywhere in a shape, and not only at its edge. Not in a frame, and here not in a piece or a group. */
function isFilled(box: El): boolean {
  const { type, fillStyle, backgroundColor: colour = "transparent" } = box;
  const isClear = colour === "transparent" || (colour.length === 5 && colour.endsWith("0")) || (colour.length === 9 && colour.endsWith("00"));
  return fillStyle === "solid" && !isClear && type !== "frame" && type !== "magicframe" && !isHead(box);
}

/** How far an end of an arrow lies from the line of a shape, which may be turned. Inside the shape it is less than zero. */
function offEdge(box: El, arrow: El, end: End): number {
  const { x, y } = turnedBack(box, tip(arrow, end));
  const corners = outlineOf(box).map(([across, down]): Point => [box.x + across * box.width - x, box.y + down * box.height - y]);
  const sides = corners.map((from, n) => [from, corners[(n + 1) % corners.length]!] as const);
  const away = Math.min(...sides.map(([from, to]) => fromHere(from, to)));
  // The corners go round clockwise, so what is inside has every side on the same hand. So has a point in line with something flat.
  const isInside = box.width > 0 && box.height > 0 && sides.every(([[ax, ay], [bx, by]]) => ax * by - ay * bx >= 0);
  return isInside ? -away : away;
}

/** How far a stretch from one point to another is from [0, 0]. */
function fromHere([ax, ay]: Point, [bx, by]: Point): number {
  const [dx, dy] = [bx - ax, by - ay];
  const share = -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1);
  const at = Math.min(1, Math.max(0, share));
  return Math.hypot(ax + at * dx, ay + at * dy);
}

// The lines that Excalidraw draws, clockwise, as shares of the width and the height. A curve is many short sides.
const RECTANGLE: readonly Point[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
const DIAMOND: readonly Point[] = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]];
const ELLIPSE = Array.from({ length: 64 }, (_, n): Point => [0.5 + Math.cos((n * Math.PI) / 32) / 2, 0.5 + Math.sin((n * Math.PI) / 32) / 2]);
/** Excalidraw's own round corners: a curve from a quarter of the side before a corner to a quarter of the side after it. */
const ROUND_DIAMOND = DIAMOND.flatMap(([x, y], n) => {
  const [[ax, ay], [bx, by]] = [DIAMOND[(n + 3) % 4]!, DIAMOND[(n + 1) % 4]!];
  return Array.from({ length: 9 }, (_, step): Point => {
    const [before, after] = [(1 - step / 8) ** 3 / 4, (step / 8) ** 3 / 4];
    return [x + before * (ax - x) + after * (bx - x), y + before * (ay - y) + after * (by - y)];
  });
});

/** Everything else is drawn as its box. The round corners of a rectangle are too small to matter here. */
function outlineOf({ type, roundness }: El): readonly Point[] {
  if (type === "ellipse") return ELLIPSE;
  if (type === "diamond") return roundness ? ROUND_DIAMOND : DIAMOND;
  return RECTANGLE;
}

/** Everything attached to an element is listed by it, and nothing else is. Only for live elements: undo reads what an erased one lists. */
function tellBothSides(draft: Draft): void {
  const attached = new Map<string, string[]>();
  for (const arrow of draft.now.values()) {
    if (arrow.type !== "arrow" || arrow.isDeleted) continue;
    const ids = new Set([arrow.startBinding?.elementId, arrow.endBinding?.elementId]);
    for (const id of ids) if (id) listIn(attached, id).push(arrow.id);
  }
  for (const e of draft.now.values()) {
    if (e.isDeleted) continue;
    const listed = e.boundElements ?? [];
    const arrows = attached.get(e.id) ?? [];
    const kept = listed.filter((bound) => bound.type !== "arrow" || arrows.includes(bound.id));
    const missing = arrows.filter((id) => !listed.some((bound) => bound.id === id));
    if (kept.length === listed.length && missing.length === 0) continue;
    draft.put(e.id, { boundElements: [...kept, ...missing.map((id) => ({ id, type: "arrow" }))] });
  }
}

/**
 * An ink of the looks becomes the one that can be read on what lies under it: always on a caption, on the words in a shape,
 * and on an arrow of the design with its label. A fill comes and goes, and words must not vanish with it. On everything else
 * only when the look has just changed, because black may have been picked by hand. Erased elements turn then too, or an undo
 * would bring them back in the old ink.
 */
function turnInk(draft: Draft, { look, turned = false, refilled }: Around): void {
  const ofBob = (end: End, arrow: El) => {
    const on = draft.now.get(arrow[BINDING[end]]?.elementId ?? "");
    const role = on && roleOf(on);
    return role !== undefined && role !== "shape";
  };
  const isOfDesign = (e: El | undefined) => e?.type === "arrow" && ENDS.some((end) => ofBob(end, e));
  /** An arrow of the design, or a shape that is there. A free arrow and its label turn with the look only. */
  const holdsWords = (e: El | undefined) => isOfDesign(e) || (e !== undefined && e.type !== "arrow" && !e.isDeleted);
  // An outline that is made anew is what the words of its piece lie on.
  const ink = inkOver([...draft.now.values(), ...draft.makes.map((made) => ({ ...made, isDeleted: false }) as unknown as El)], look, refilled);
  for (const e of draft.now.values()) {
    if (!e.strokeColor) continue;
    const always = !e.isDeleted && (INKED.has(roleOf(e)) || isOfDesign(e) || (e.type === "text" && holdsWords(draft.now.get(e.containerId ?? ""))));
    if (always || turned) draft.put(e.id, { strokeColor: ink(e) });
  }
  // A caption that is made anew lies on the same ground as the one that was lost.
  for (const made of draft.makes) {
    const colour = typeof made.strokeColor === "string" ? made.strokeColor : "";
    if (!INKED.has(made.customData?.bob.role) || inkFor("light", colour) === inkFor("dark", colour)) continue;
    made.strokeColor = ink({ ...made, width: 0, points: undefined, isDeleted: false, groupIds: made.groupIds ?? [], strokeColor: LOOKS[look].ink });
  }
}

// --- The order -------------------------------------------------------------------------------------------------------

/**
 * Groups under everything, the larger under the smaller: so an outer one lies under all that it holds. Not by their depths,
 * which hang on this order where copies overlap: the two then changed each other for ever. Then the rest in the order it has,
 * the parts of a piece where its body is. Last the arrows that a piece would hide with its fill.
 */
function orderOf(draft: Draft, pieces: readonly Unit[], groups: readonly Unit[]): string[] | null {
  const partOf = (unit: Unit, role: Role) => (unit.hasNewer ? [] : (unit.parts.get(role) ?? []));
  const areaOf = ({ id }: Unit) => {
    const { width, height } = draft.get(id);
    return areNumbers(width, height) ? width * height : 0;
  };
  // Of one size they stay in the order of the board, by which `nesting` tells copies apart. `groups` go by their owners.
  const at = new Map([...draft.now.keys()].map((id, n) => [id, n]));
  const lowest = [...groups].sort((a, b) => areaOf(b) - areaOf(a) || at.get(a.id)! - at.get(b.id)!);
  const below = lowest.flatMap((group) => [group.id, partOf(group, "tag"), partOf(group, "title")].flat());
  const byBody = new Map(pieces.map((piece) => [piece.id, [...(["icon", "outline", "caption", "small", "kept"] as const).map((role) => partOf(piece, role)), piece.id].flat()]));

  const placed = new Set([...below, ...[...byBody.values()].flat()]);
  const above = [...draft.now.keys()].flatMap((id) => byBody.get(id) ?? (placed.has(id) ? [] : [id]));
  const covered = coveredBy(draft, pieces, above);
  // What is made comes last, a title right after its tag. Where an erased element lies does not matter.
  const made = draft.makes.flatMap(({ id, label }) => [id, ...(label ? [(label as { id: string }).id] : [])]);
  const known = [...below, ...above.filter((id) => !covered.has(id)), ...above.filter((id) => covered.has(id))];
  // The line of a comment is no part of a piece or a group.
  const wanted = [...known, ...made.filter((id) => !known.includes(id))];
  const had = [...draft.now.keys(), ...made];
  const shows = (id: string) => draft.now.get(id)?.isDeleted !== true;
  return same(wanted.filter(shows), had.filter(shows)) ? null : wanted;
}

/** An arrow comes so far into a piece before that hides it: its line is not where it is by a hair. */
const INTO = 4;
/** The arrows, with their words, over which a piece with a fill lies. `above` is the order of all but the groups. */
function coveredBy(draft: Draft, pieces: readonly Unit[], above: readonly string[]): ReadonlySet<string> {
  const covered = new Set<string>();
  const at = new Map(above.map((id, n) => [id, n]));
  const makes = new Map(draft.makes.map((made) => [made.id, made]));
  const filled = pieces.flatMap(({ id, parts }) => {
    const outline = parts.get("outline") ?? "";
    const e = (draft.now.get(outline) ?? makes.get(outline)) as El | undefined;
    // One from before has never hidden an arrow without the learner's doing: it stays in its order.
    return e && showsFill(e) && isOfNow(e) ? [{ at: at.get(id)!, box: figureOf(draft.get(id)) }] : [];
  });
  if (filled.length === 0) return covered;
  for (const arrow of draft.now.values()) {
    if (arrow.type !== "arrow" || arrow.isDeleted || !arrow.points) continue;
    const words = (arrow.boundElements ?? []).flatMap(({ id, type }) => (type === "text" && draft.now.get(id)?.isDeleted === false ? [draft.get(id)] : []));
    const [way, first] = [drawnPoints({ ...arrow, points: arrow.points }), at.get(arrow.id)!];
    const isHidden = filled.some(({ at: over, box }) => (over > first && runsThrough(way, box, -INTO)) || words.some((text) => over > (at.get(text.id) ?? over) && liesIn(boxOf(text), box)));
    if (isHidden) for (const id of [arrow.id, ...words.map((text) => text.id)]) covered.add(id);
  }
  return covered;
}
const liesIn = (words: ReturnType<typeof boxOf>, { x, y, width, height }: ReturnType<typeof figureOf>): boolean =>
  words.x < x + width - INTO && x + INTO < words.x + words.width && words.y < y + height - INTO && y + INTO < words.y + words.height;

// --- For the tests ---------------------------------------------------------------------------------------------------

/** The elements with the fixes made. Only the tests use it. `make` turns a description into elements. The canvas has its own, with Excalidraw's helpers. */
export function applied(all: readonly El[], tidied: Tidied, make: (s: Skeleton) => El[]): El[] {
  const now = new Map(all.map((e) => [e.id, e]));
  const change = (id: string, set: Record<string, unknown>) => now.set(id, { ...now.get(id)!, ...set });

  for (const fix of tidied.fixes) {
    if ("set" in fix) change(fix.id, fix.set);
    if ("make" in fix) for (const e of make(fix.make)) now.set(e.id, e);
  }
  return tidied.order ? tidied.order.map((id) => now.get(id)!) : [...now.values()];
}
