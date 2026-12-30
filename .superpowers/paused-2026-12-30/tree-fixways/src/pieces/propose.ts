// What Claude proposes, as steps on this drawing: the changes that still fit, and a good place for each new piece. The board
// can have changed since Claude saw it. Nothing is drawn here, and nothing on the board is changed.
import type { Change as Proposed, Edit, Proposal } from "../api/types.ts";
import { entry, technologyOf, type Entry } from "../catalogue/catalogue.ts";
import { known, named } from "../catalogue/named.ts";
import { OFF } from "./attach.ts";
import { bindingOf, bobOf, boxOf, cleanName, drawnPoints, isNewer, isPlaced, roleOf, type Body, type Box, type El, type Group, type Point, type Shown } from "./bob.ts";
import { withoutComments } from "./comment.ts";
import { GROUP } from "./group.ts";
import { changed, type Change } from "./marks.ts";
import { placedOn } from "./nesting.ts";
import { figureOf, layoutOf, type Looks, type Measure } from "./piece.ts";
import { isOver, thingsOn, type Thing } from "./reach.ts";
import { styleOf } from "./style.ts";
import { runsThrough, wordsOn as sizeOnArrow, type Over } from "./ways.ts";

type Place = Omit<Box, "id">;

/** A proposal, or what is left of one. `at` is the place of a change in the whole proposal, where that is another one than here. */
export type Offered = Omit<Proposal, "edits"> & { edits: readonly (Proposed & { at?: number })[] };

/**
 * One step of a proposal. An `element` is a piece's body, a group's rectangle, an arrow, or the first part of a shape, which
 * stands for the whole shape. `from` and `to` are such an element or the `key` of a new piece. `by` is the place in the whole
 * proposal of the change that it does. `also` are those of later ones that it does too, if there are any: another name for a new
 * piece, or more words on a connection.
 */
export type Step = Work & { by: number; also?: number[] };
type Work =
  /**
   * `x` and `y` are where the middle of its icon goes, as for `pieceSkeletons`. `inside` is the rectangle of the group that it lies
   * in there, and `outside` that of the group that it was meant for, when that has no room. `details` come from a lesson, never from Claude.
   */
  | { do: "add"; key: string; entry: string; label: string; x: number; y: number; inside: string | null; outside: string | null; details?: string[] }
  /** `over` is how its arrow goes, when that was chosen together with all the others: see clear.ts. */
  | { do: "connect"; from: string; to: string; label: string; later: boolean; over?: Over }
  /** The connections of what goes have a step of their own. */
  | { do: "remove"; element: string }
  /** For a piece and a group what `changed` takes. For an arrow `to.label` is what is written on it. `words` say it to the learner: "Redis -> Valkey". */
  | { do: "change"; element: string; to: Change; words: string };

/** What a comment says, and of which piece: a body, or the `key` of a new one. */
export type Said = { of: string; text: string };

/** A piece that is to come. `name` is what Claude calls it, if anything, and `called` what it is called without that. */
type New = { do: "add"; key: string; entry: Entry; name: string; called: string; group: El | null; near: string | null; by: number; also?: number[] };
/** The steps while the proposal is read: the new pieces have no place yet. */
type Draft = New | Exclude<Step, { do: "add" }>;

const isNew = (it: El | New): it is New => "key" in it;
const labelOf = ({ name, called }: New): string => name || called;
/** What Claude means by a part, and what a piece of it is called: a name that nobody knows is kept beside the generic part. */
function meaning(part: string, kind: string): Pick<New, "entry" | "called"> {
  const found = known(part, kind);
  if (found) return { entry: found, called: found.name };
  const generic = named(part, kind);
  return { entry: generic, called: cleanName(part, generic.name) };
}
/** The words on a connection, one by one: "get, set". A comma in a number is a part of it. */
const split = (label: string): string[] => label.split(/,(?!\d)/).map((word) => word.trim()).filter(Boolean);
/** Whether a step is about this element or this new piece. */
const isAbout = (step: Draft, id: string): boolean =>
  step.do === "add" ? step.key === id : step.do === "connect" ? step.from === id || step.to === id : step.element === id;

/**
 * A connection by what it joins, and the ways in which it leads. `is` is the id of its arrow, or the step that makes a new one.
 * `later` is that of the connection in this proposal that has become this one. Without any its words are the learner's alone.
 */
type Link = { is: string | Extract<Draft, { do: "connect" }>; from: string; to: string; there: boolean; back: boolean; later?: boolean };
const leads = (link: Link, from: string, to: string): boolean => (link.there && link.from === from && link.to === to) || (link.back && link.from === to && link.to === from);

/**
 * The steps that a proposal comes to on this board, in its own order, and how many of its changes are `gone`: no step does
 * them. They name something that is not there any more, or that the learner has locked, or it is as they want it already, or a
 * later change undoes them, or BOB has no way to do them.
 *
 * `parts` says which element each id in the changes stands for. The changes are done one after the other, so a later one finds
 * what an earlier one made. What goes takes its connections along; an arrow that hangs on it alone is no connection, and stays,
 * and so does a locked one.
 */
export function planned({ edits }: Offered, parts: Readonly<Record<string, string>>, board: readonly El[], measure: Measure, empty: Shown = "icon"): { steps: Step[]; gone: number; comments?: Said[] } {
  // A comment makes way for whatever comes.
  const all = withoutComments(board);
  const live = new Map<string, El>();
  for (const e of all) if (!e.isDeleted) live.set(e.id, e);
  /** What an arrow can be joined to, by the id of each of its parts: a shape from the palette has several. */
  const things = new Map<string, Thing>();
  for (const thing of thingsOn(all)) for (const part of thing.parts) things.set(part.id, thing);
  const news = new Map<string, New>();
  /** What an earlier change takes away, and the step that does it. A new piece that is taken back has none. */
  const going = new Map<string, Draft | undefined>();
  /** What pieces and groups say of themselves after the changes so far, and what is written on arrows. */
  const says = new Map<string, Body | Group>();
  const written = new Map<string, string>();
  let drafts: Draft[] = [];
  let links: Link[] = [];
  /** The place of the change that is being done. */
  let by = 0;
  for (const arrow of live.values()) {
    if (arrow.type !== "arrow") continue;
    const [from, to] = [things.get(bindingOf(arrow, "start")?.elementId ?? ""), things.get(bindingOf(arrow, "end")?.elementId ?? "")];
    // An arrow that says nothing of its heads has one at its end, as Excalidraw opens it.
    const { startArrowhead = null, endArrowhead = "arrow" } = arrow;
    if (from && to) links.push({ is: arrow.id, from: from.id, to: to.id, there: endArrowhead !== null, back: startArrowhead !== null });
  }

  /** What an id of the proposal stands for, also when an earlier change takes it away. Nothing when it is gone, or when this BOB cannot read it. */
  const meant = (id: string): El | New | undefined => {
    const it = news.get(id) ?? live.get(parts[id] ?? "");
    return it && !isNew(it) && isNewer(it) ? undefined : it;
  };
  const idOf = (it: El | New): string => (isNew(it) ? it.key : (things.get(it.id)?.id ?? it.id));
  /** Whether the learner has locked it, or a part of it. A group is locked by BOB alone, while the learner holds the eraser. */
  const isLocked = (it: El): boolean => roleOf(it) !== "group" && (things.get(it.id)?.parts ?? [it]).some((e) => e.locked);

  // Each of the following gives the step that does a change, or nothing when none does.

  const remove = (id: string): Draft | undefined => {
    const step: Draft | undefined = news.has(id) ? undefined : { do: "remove", element: id, by };
    going.set(id, step);
    says.delete(id);
    drafts = drafts.filter((other) => !isAbout(other, id));
    if (step) drafts.push(step);
    const its = links.filter(({ from, to }) => from === id || to === id);
    links = links.filter((link) => link.is !== id && !its.includes(link));
    for (const { is } of its) if (typeof is === "string" && !isLocked(live.get(is)!)) remove(is);
    return step;
  };

  /** What holds an end of a new connection. Nothing for what Excalidraw attaches no arrow to: an arrow, what is locked, a shape of lines alone. */
  const holder = (id: string): string | undefined => {
    const it = meant(id);
    if (!it || going.has(idOf(it))) return undefined;
    return isNew(it) || things.get(it.id)?.holds.length ? idOf(it) : undefined;
  };

  /** A change of a piece or a group. Anything else has nothing that `changed` could change. */
  const change = (it: El, to: Change, words: string): Draft | undefined => {
    const bob = says.get(it.id) ?? bobOf(it);
    if (bob?.role !== "body" && bob?.role !== "group") return undefined;
    const next = changed(bob, to);
    if (!next) return undefined;
    says.set(it.id, next);
    const step: Draft = { do: "change", element: it.id, to, words, by };
    drafts.push(step);
    return step;
  };

  /** What is written on an arrow. */
  const wordsOn = (id: string): string => {
    const typed = () => [...live.values()].filter((e) => e.type === "text" && e.containerId === id).map((e) => e.originalText ?? e.text ?? "");
    return written.get(id) ?? cleanName(typed().join(" "), "");
  };
  /** Puts words on an arrow. Without any there is nothing to do, as for a piece that would lose its name. */
  const write = (it: El, name: string): Draft | undefined => {
    const was = wordsOn(it.id);
    const label = cleanName(name, was);
    if (label === was || isLocked(it)) return undefined;
    written.set(it.id, label);
    const step: Draft = { do: "change", element: it.id, to: { label }, words: was ? `${was} -> ${label}` : label, by };
    drafts.push(step);
    return step;
  };

  /**
   * A new connection. Where one leads there already, that one gets the words, unless there are none or it has them. Words that this
   * proposal has given it before stay, also when they stood there already, and the new ones come after them: "read link, write link".
   * That needs room for both, and somebody who waits for the answer of both or of neither.
   */
  const connect = (from: string, to: string, words: string, later: boolean): Draft | undefined => {
    const label = cleanName(words, "");
    const there = links.filter((link) => leads(link, from, to));
    const wordsOf = ({ is }: Link): string => (typeof is === "string" ? wordsOn(is) : is.label);
    /** What of the label a connection does not say yet. Its words stand between commas. */
    const newOn = (link: Link): string[] => {
      const has = split(wordsOf(link));
      return split(label).filter((word) => !has.includes(word));
    };
    const [first] = there;
    if (!first) {
      const step = { do: "connect" as const, from, to, label, later, by };
      links.push({ is: step, from, to, there: true, back: false, later });
      drafts.push(step);
      return step;
    }
    if (!label) return undefined;
    const same = there.find((link) => newOn(link).length === 0);
    if (same) {
      same.later ??= later;
      return undefined;
    }
    const before = first.later === undefined ? "" : wordsOf(first);
    const both = before ? [before, ...newOn(first)].join(", ") : label;
    if ((first.later ?? later) !== later || cleanName(both, "") !== both) return undefined;
    if (typeof first.is !== "string") {
      first.is.label = both;
      return first.is;
    }
    const step = write(live.get(first.is)!, both);
    if (step) first.later = later;
    return step;
  };

  const add = (edit: Extract<Edit, { do: "add" }>): Draft | undefined => {
    const [group, near] = [edit.group, edit.near].map((id) => (id === null ? null : meant(id)));
    if (group === undefined || near === undefined || news.has(edit.id) || Object.hasOwn(parts, edit.id)) return undefined;
    if (group && (isNew(group) || roleOf(group) !== "group")) return undefined;
    const piece: New = { do: "add", key: edit.id, ...meaning(edit.part, edit.kind), name: cleanName(edit.name, ""), group, near: near && idOf(near), by };
    news.set(edit.id, piece);
    drafts.push(piece);
    return piece;
  };

  const swap = (it: El, { entry: to, called }: ReturnType<typeof meaning>): Draft | undefined => {
    const bob = says.get(it.id) ?? bobOf(it);
    if (bob?.role !== "body") return undefined;
    const was = entry(bob.catalogue)?.name ?? bob.technology ?? bob.label;
    // Its name follows only while it is still that of what it was, as `switched` has it. Then a name that nobody knows is kept too.
    const isKept = called !== to.name && bob.label === was;
    if (to.id === bob.catalogue && !isKept) return undefined;
    return change(it, { catalogue: to.id, ...(isKept && { label: called }) }, `${was} -> ${isKept ? called : to.name}`);
  };

  const take = (edit: Exclude<Edit, { do: "write" | "comment" }>): Draft | undefined => {
    if (edit.do === "add") return add(edit);
    if (edit.do === "connect") {
      const [from, to] = [holder(edit.from), holder(edit.to)];
      return from === undefined || to === undefined || from === to ? undefined : connect(from, to, edit.label, edit.later);
    }

    const it = meant(edit.of);
    if (!it || (!isNew(it) && isLocked(it))) return undefined;
    const isGoing = going.has(idOf(it));
    if (edit.do === "remove") {
      if (!isNew(it) && roleOf(it) === "group") return undefined;
      return isGoing ? going.get(idOf(it)) : remove(idOf(it));
    }
    if (isGoing) return undefined;
    // What is done to a new piece is done before it comes.
    if (isNew(it)) {
      if (edit.do === "swap") ({ entry: it.entry, called: it.called } = meaning(edit.part, edit.kind));
      else it.name = cleanName(edit.name, it.name);
      return it;
    }
    if (edit.do === "swap") return swap(it, meaning(edit.part, edit.kind));
    if (it.type === "arrow") return write(it, edit.name);
    const bob = says.get(it.id) ?? bobOf(it);
    const was = bob && "label" in bob ? bob.label : "";
    const label = cleanName(edit.name, was);
    return change(it, { label }, `${was} -> ${label}`);
  };

  // A line for the document is nothing for the board, and so it is not gone from it either.
  const done = edits.flatMap((edit, place) => {
    if (edit.do === "write" || edit.do === "comment") return [];
    by = edit.at ?? place;
    const step = take(edit);
    // Worked into the step of an earlier one.
    if (step && step.by !== by) step.also = [...(step.also ?? []), by];
    return [step];
  });
  // A later change can have taken a step away again.
  const gone = done.filter((step) => !step || !drafts.includes(step)).length;
  const waiting = drafts.filter((step) => step.do === "add");
  const spots = waiting.length > 0 ? placesFor(waiting, { drafts, live, all, says, measure, shown: styleOf(all, empty) }) : new Map<string, Found>();
  const steps = drafts.map((step): Step => {
    if (step.do !== "add") return step;
    const { at: [x, y], inside, outside } = spots.get(step.key)!;
    return { do: "add", key: step.key, entry: step.entry.id, label: labelOf(step), x, y, inside, outside, by: step.by, ...(step.also && { also: step.also }) };
  });
  // They are no steps: each goes with its piece, when that is there after all of them.
  const comments = edits.flatMap((edit): Said[] => {
    const it = edit.do === "comment" ? meant(edit.of) : undefined;
    if (edit.do !== "comment" || !it || going.has(idOf(it)) || (!isNew(it) && roleOf(it) !== "body")) return [];
    // One that was written for what the piece was to become says nothing true of what it still is.
    const swapped = edits.filter((other) => other.do === "swap" && other.of === edit.of).at(-1);
    const bob = isNew(it) ? undefined : (says.get(it.id) ?? bobOf(it));
    if (swapped?.do === "swap" && bob?.role === "body" && bob.catalogue !== meaning(swapped.part, swapped.kind).entry.id) return [];
    return [{ of: idOf(it), text: edit.text }];
  });
  return { steps, gone, ...(comments.length > 0 && { comments }) };
}

// --- Where a new piece goes ----------------------------------------------------------------------------------------------

/** From middle to middle of two pieces that stand side by side. */
const APART = 140;
/** The sides in the order in which they are tried: right, below, left, above. */
const WAYS: readonly Point[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/** Something with a place: its middle, with which others are lined up, and all that it covers. The middle of a piece is that of its icon. */
type Spot = { at: Point; box: Place; group?: El };
type Found = Spot & { inside: string | null; outside: string | null };
const pointAt = (at: Point): Spot => ({ at, box: { x: at[0], y: at[1], width: 0, height: 0 } });

const middleOf = ({ x, y, width, height }: Place): Point => [x + width / 2, y + height / 2];
const areaOf = ({ width, height }: Place): number => width * height;
const holds = ({ x, y, width, height }: Place, [px, py]: Point): boolean => px >= x && px <= x + width && py >= y && py <= y + height;
const touches = (a: Place, b: Place): boolean => a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height;
/** Whether two boxes lie less than this far apart. */
const isWithin = (off: number, a: Place, b: Place): boolean => a.x < b.x + b.width + off && b.x < a.x + a.width + off && a.y < b.y + b.height + off && b.y < a.y + a.height + off;
const isAround = (outer: Place, { x, y, width, height }: Place): boolean => holds(outer, [x, y]) && holds(outer, [x + width, y + height]);

type Size = Pick<Place, "width" | "height">;
/** The size of a piece, and how far below its top the middle of its figure is, by which it is placed. */
type Sized = Size & { half: number };
/** What a new piece looks like, or one that was changed. */
export const looksFor = ({ id, kind, generic }: Pick<Entry, "id" | "kind" | "generic">, label: string, shown: Shown): Looks =>
  ({ catalogue: id, kind, generic, technology: technologyOf(entry(id)!), label, shown });
export function sizedAs(looks: Looks, measure: Measure): Sized {
  const { body, outline } = layoutOf(looks, measure);
  return { ...body, half: outline.height / 2 };
}
/** What a piece of this size covers when the middle of its figure is there. */
export const covering = ([x, y]: Point, { width, height, half }: Sized): Place => ({ x: x - width / 2, y: y - half, width, height });

/**
 * Where something is, in the size that it has after the changes: a name makes a piece wider or narrower, and a tag. `says` has what
 * the pieces and groups that change will say of themselves, by their ids.
 */
export function sizedBy(says: ReadonlyMap<string, Body | Group>, measure: Measure): (e: El) => Place {
  /** The names of the groups that get another one, by their owners. Their tags have those too. */
  const titles = new Map([...says.values()].flatMap((bob) => (bob.role === "group" ? [[bob.owner, bob.label] as const] : [])));
  return (e) => {
    const box = boxOf(e);
    const role = roleOf(e);
    const next = role === "body" ? says.get(e.id) : undefined;
    if (next) return covering(middleOf(figureOf(e)), sizedAs(next as Body, measure));
    const title = role === "tag" ? titles.get(bobOf(e)?.owner ?? "") : undefined;
    return title === undefined ? box : { ...box, width: measure(title, GROUP.font).width + 2 * GROUP.tagPad };
  };
}

/** How much of a connection shows beside its words, on both sides of them together: to the left and the right, and above and below. */
const LINE = { beside: 70, above: 48 };

/**
 * The places beside something for a piece of this size, the best first: on its four sides, APART from middle to middle, then
 * once more that far. From something so large that the two would touch there it stands clear of it, and further off where the
 * words on the new connection between them need it.
 */
function beside({ at: [x, y], box }: Spot, { width, height, half }: Sized, words: Size | null = null): Point[] {
  const far = ([dx, dy]: Point): number => {
    const own = dx ? width / 2 : dy > 0 ? half : height - half;
    const its = dx > 0 ? box.x + box.width - x : dx < 0 ? x - box.x : dy > 0 ? box.y + box.height - y : y - box.y;
    const room = !words ? 0 : dx ? words.width + LINE.beside : words.height + LINE.above;
    return Math.max(its + own < APART ? APART : its + own + GROUP.pad, its + own + room);
  };
  return [0, APART].flatMap((more) => WAYS.map(([dx, dy]): Point => [x + dx * (far([dx, dy]) + more), y + dy * (far([dx, dy]) + more)]));
}

/** So far apart are the places that are tried in a group in which nothing beside the neighbours is free. */
const STEP = 20;
/** The places in a group for a piece of this size, wholly in it and clear of its border, the nearest to `by` first. */
function within({ x, y, width, height }: Place, size: Sized, by: Point): Point[] {
  const found: Point[] = [];
  const [right, bottom] = [x + width - size.width / 2 - GROUP.pad, y + height - size.height + size.half - GROUP.pad];
  for (let px = x + size.width / 2 + GROUP.pad; px <= right; px += STEP) for (let py = y + size.half + GROUP.pad; py <= bottom; py += STEP) found.push([px, py]);
  const far = ([px, py]: Point): number => Math.hypot(px - by[0], py - by[1]);
  return found.sort((a, b) => far(a) - far(b));
}

/** Lines cover next to nothing of the box around them. As parts of a shape from the palette they do count. */
const isLine = (e: El): boolean => (e.type === "arrow" || e.type === "line") && roleOf(e) !== "shape";
const isPen = (e: El): boolean => e.type === "freedraw";

/**
 * What a new piece may not lie on. `drawn` has the parts of what was drawn by hand or comes from the palette, and nothing for
 * anything else. Beside what an arrow can lead to, `isThing`, it leaves room for one.
 */
type Solid = { box: Place; drawn: readonly El[]; isThing: boolean };

/**
 * Whether something drawn lies around the neighbour, and around this box too. What the pen drew around the neighbour is a
 * circle and no writing: it may be crossed.
 */
function isDrawnAround(e: El, neighbour: Place, box: Place): boolean {
  const own = boxOf(e);
  if (e.type === "text" || !isAround(own, neighbour)) return false;
  if (isPen(e)) return true;
  if (e.points) return isAround(own, box);
  const [right, bottom] = [box.x + box.width, box.y + box.height];
  const corners: Point[] = [[box.x, box.y], [right, box.y], [box.x, bottom], [right, bottom]];
  return corners.every((at) => isOver({ box: own, parts: [e] }, at));
}

/**
 * Whether there is room in this box for a new piece, although something reaches into it. A shape that was drawn around the
 * neighbour is around the new piece as well, as long as that lies wholly in it.
 */
function leavesRoom({ box: own, drawn }: Solid, neighbour: Place, box: Place): boolean {
  if (drawn.length === 0 || !isAround(own, neighbour)) return false;
  return drawn.every(isPen) || drawn.every((e) => !touches(boxOf(e), box) || isDrawnAround(e, neighbour, box));
}

type Around = {
  drafts: readonly Draft[];
  live: ReadonlyMap<string, El>;
  all: readonly El[];
  /** What the pieces and groups that change will say of themselves. */
  says: ReadonlyMap<string, Body | Group>;
  measure: Measure;
  /** The look that new pieces will have. */
  shown: Shown;
};

/**
 * A place for each of these new pieces, by its key. A piece stands beside its neighbour, else beside what it is connected to,
 * else in the middle of its group, and else right of everything. The neighbour can lie in another group than the piece is
 * meant for, and then the next of these has to do. A group without room for it has it right beside.
 */
function placesFor(pieces: readonly New[], { drafts, live, all, says, measure, shown }: Around): Map<string, Found> {
  const groups: El[] = [];
  /** Pieces, the tags of groups, what was drawn, and the words on arrows and in shapes. */
  const solid: Solid[] = [];
  /** The ways of the arrows that stay, by their ids: a piece on one of them would seem to belong to it. */
  const ways = new Map<string, readonly Point[]>();
  const going = new Set(drafts.flatMap((step) => (step.do === "remove" ? [step.element] : [])));
  /** Where each thing on the board is, with the ids of its parts, and the one that reaches furthest to the right. */
  const onBoard: { spot: Spot; ids: readonly string[] }[] = [];
  let last: Spot | undefined;
  const reach = (spot: Spot) => {
    if (!last || spot.box.x + spot.box.width > last.box.x + last.box.width) last = spot;
  };
  const sized = sizedBy(says, measure);
  const spotOf = (e: El): Spot => {
    const box = sized(e);
    const role = roleOf(e);
    if (role === "body") return { at: middleOf(figureOf({ ...e, ...box, customData: { bob: says.get(e.id) ?? bobOf(e) } })), box };
    return { at: middleOf(box), box, ...(role === "group" && { group: e }) };
  };
  for (const { place, ids } of placedOn(all)) {
    const own = place.type === "drawing" ? undefined : live.get(place.id);
    const spot: Spot = own ? spotOf(own) : { at: middleOf(place), box: place };
    if (!isPlaced(spot.box)) continue;
    onBoard.push({ spot, ids });
    reach(spot);
    const drawn = own ? [] : ids.flatMap((id) => live.get(id) ?? []);
    if (spot.group) groups.push(spot.group);
    else if (own || !drawn.every(isLine)) solid.push({ box: spot.box, drawn, isThing: true });
  }
  for (const e of live.values()) {
    if (e.type === "arrow" && e.points && isPlaced(boxOf(e)) && !going.has(e.id)) ways.set(e.id, drawnPoints({ ...e, points: e.points }));
    // The title of a group is in its tag. The words on an arrow go with it.
    const on = e.type === "text" ? live.get(e.containerId ?? "") : undefined;
    const isInWay = e.type === "text" ? on && roleOf(e) !== "title" && !(on.type === "arrow" && going.has(on.id)) : e.type === "rectangle" && roleOf(e) === "tag";
    if (!isInWay || !isPlaced(e)) continue;
    const spot = spotOf(e);
    solid.push({ box: spot.box, drawn: [], isThing: false });
    reach(spot);
  }

  const found = new Map<string, Found>();
  const looked = new Map<string, Spot>();
  /** Where something is, once it has a place. Of a connection it is the middle of its line. What is damaged never has one. */
  const spotAt = (id: string): Spot | undefined => {
    const before = found.get(id) ?? looked.get(id);
    const e = live.get(id);
    if (before || !e) return before;
    const spot = onBoard.find(({ ids }) => ids.includes(id))?.spot ?? pointAt(middleOf(boxOf(e)));
    if (!isPlaced(spot.box)) return undefined;
    looked.set(id, spot);
    return spot;
  };

  /** The arrows that run through this box, or right beside it. */
  const crossing = (box: Place): string[] => [...ways].flatMap(([id, way]) => (runsThrough(way, box, OFF) ? [id] : []));
  /** What has to hold a new piece: a group, with the whole of the piece or at least with the middle of its icon. */
  type Into = { group: El; whole: boolean } | null;
  /**
   * The first of these places beside `by` that touches nothing and lies on no arrow, but for the one that is `spared`. One with
   * room to all other things comes before one without. Without `into` it may lie in the groups that `by` lies in, or outside them,
   * but not in any other, and not on a frame.
   */
  const free = (places: readonly Point[], size: Sized, by: Spot, into: Into, spared?: string): Point | undefined => {
    const inner = into ? spotOf(into.group) : by;
    const open = new Set(groups.filter((group) => group === into?.group || (holds(group, inner.at) && (!inner.group || areaOf(group) > areaOf(inner.group)))));
    const isFree = (at: Point, room: number): boolean => {
      const box = covering(at, size);
      if (into && !(into.whole ? isAround(into.group, box) : holds(into.group, at))) return false;
      const isAt = (group: El) => touches(group, box) || (group !== by.group && isWithin(room, group, box));
      if (groups.some((group) => isAt(group) && !(open.has(group) && (into || holds(group, at))))) return false;
      const isInWay = (thing: Solid) => touches(thing.box, box) || (thing.isThing && thing.box !== by.box && isWithin(room, thing.box, box));
      if (solid.some((thing) => isInWay(thing) && !leavesRoom(thing, by.box, box))) return false;
      return crossing(box).every((id) => id === spared);
    };
    return places.find((at) => isFree(at, GROUP.pad)) ?? places.find((at) => isFree(at, 0));
  };

  /** Right of what reaches furthest, where there is nothing but arrows that go round it, and right of those too. */
  const furthest = (size: Sized): Point => {
    let at = last ? beside(last, size)[0]! : ([0, 0] as Point);
    for (let over = crossing(covering(at, size)); over.length > 0; over = crossing(covering(at, size))) {
      at = [Math.max(...over.flatMap((id) => ways.get(id)!.map(([x]) => x))) + size.width / 2 + GROUP.pad, at[1]];
    }
    return at;
  };

  const partnersOf = ({ key }: New): string[] => drafts.flatMap((step) => (step.do !== "connect" || !isAbout(step, key) ? [] : step.from === key ? [step.to] : [step.from]));
  /** The room for the words between a new piece and something else, when a new connection joins them: for the widest and the highest of them. */
  const wordsBetween = ({ key }: New, id: string): Size | null => {
    const sizes = drafts.flatMap((step) => (step.do === "connect" && isAbout(step, key) && isAbout(step, id) ? (sizeOnArrow(step.label, measure) ?? []) : []));
    return sizes.length ? { width: Math.max(...sizes.map(({ width }) => width)), height: Math.max(...sizes.map(({ height }) => height)) } : null;
  };
  const place = (piece: New): Found => {
    const size = sizedAs(looksFor(piece.entry, labelOf(piece), shown), measure);
    const neighbours = [...(piece.near === null ? [] : [piece.near]), ...partnersOf(piece)].flatMap((id) => {
      const by = spotAt(id);
      return by ? [{ id, by, places: beside(by, size, wordsBetween(piece, id)) }] : [];
    });
    const { group } = piece;
    /** Beside a connection it stands clear of its line, or else on it. */
    const besideThem = (into: Into) =>
      neighbours.map(({ id, by, places }) => () => free(places, size, by, into) ?? (ways.has(id) ? free(places, size, by, into, id) : undefined));
    const tries: (() => Point | undefined)[] = [];
    let outside: string | null = null;
    if (group) {
      const own = spotOf(group);
      // All that would have it wholly in the group first, and then also what only has its middle there.
      for (const whole of [true, false]) {
        tries.push(...besideThem({ group, whole }));
        tries.push(() => free([own.at, ...beside(pointAt(own.at), size)], size, own, { group, whole }));
        if (whole) tries.push(() => free(within(own.box, size, neighbours[0]?.by.at ?? own.at), size, own, { group, whole }));
      }
      tries.push(() => {
        outside = group.id;
        return free(beside(own, size), size, own, null);
      });
    } else tries.push(...besideThem(null));
    tries.push(() => furthest(size));
    let at: Point | undefined;
    for (const each of tries) if ((at = each())) break;
    // The smallest of the groups around it holds it, as on the board.
    const [around] = groups.filter((each) => holds(each, at!)).sort((a, b) => areaOf(a) - areaOf(b));
    return { at: at!, box: covering(at!, size), inside: around?.id ?? null, outside };
  };

  // One whose neighbour has no place yet waits for it. Where all of them wait, one begins that hangs on something with a place.
  const hasPlace = (id: string) => spotAt(id) !== undefined;
  // A neighbour that will never have a place is none.
  const waiting = pieces.map((piece) => (piece.near === null || hasPlace(piece.near) || pieces.some(({ key }) => key === piece.near) ? piece : { ...piece, near: null }));
  while (waiting.length > 0) {
    const next =
      waiting.find((piece) => (piece.near !== null ? hasPlace(piece.near) : partnersOf(piece).length === 0 || partnersOf(piece).some(hasPlace))) ??
      waiting.find((piece) => partnersOf(piece).some(hasPlace)) ??
      waiting[0]!;
    waiting.splice(waiting.indexOf(next), 1);
    const spot = place(next);
    found.set(next.key, spot);
    solid.push({ box: spot.box, drawn: [], isThing: true });
    reach(spot);
  }
  return found;
}
