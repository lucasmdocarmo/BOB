// The canvas as a design: what Claude is told of a board, as data. crates/bob-core/src/design.rs writes it as text.
import type { Design } from "../api/types.ts";
import { GROUPS, KINDS, entry, technologyOf } from "../catalogue/catalogue.ts";
import { bindingOf, bobOf, boxOf, enclosing, listIn, roleOf, withoutNotes, type Body, type Box, type El, type Group, type Point, type Shape } from "./bob.ts";
import { saidBeside } from "./comment.ts";
import { heldOn } from "./nesting.ts";
import { isOver } from "./reach.ts";
import { isOwn } from "./select.ts";
import { SHAPES } from "./shapes.ts";

type Heads = Design["links"][number]["heads"];

/** What Excalidraw's own shapes are called. */
const DRAWN: Readonly<Record<string, string>> = { rectangle: "box", ellipse: "ellipse", diamond: "diamond" };
/** The marks at the end of an arrow that point. A bar, a dot, a diamond or a crow's foot says something else, and no direction. */
const POINTS: ReadonlySet<string | null> = new Set(["arrow", "triangle", "triangle_outline"]);

/**
 * The design on a board. `selected` holds the ids of the elements that Excalidraw has selected. What Claude cannot be told in
 * words is not there: pen strokes, and arrows that do not lead from one thing to another. A picture and a shape without words are
 * there only when an arrow leads from or to them, or that arrow would be missing without a sign. The notes of the stages are left
 * out: Claude is given the document itself.
 */
export function designOf(board: readonly El[], selected: ReadonlySet<string>): Design {
  const all = withoutNotes(board);
  const comments = saidBeside(board);
  const live = all.filter((e) => !e.isDeleted);
  const things = heldOn(all);
  const thingAt = new Map(things.map((thing) => [thing.place.id, thing]));
  /** Only what is smaller than a group can lie in it: a box drawn around one lies where that one lies. */
  const holderOf = (place: El, group: string | null): string | null => {
    const holder = thingAt.get(group ?? "");
    return holder && areaOf(holder.place) <= areaOf(place) ? holderOf(place, holder.group) : group;
  };
  const groupAround = new Map(things.flatMap(({ place, ids, group }) => ids.map((id) => [id, holderOf(place, group)] as const)));

  /** The design's id of the thing that an element is a part of. */
  const ids = new Map<string, string>();
  const name = (letter: string, at: number, parts: readonly string[]): string => {
    const id = `${letter}${at + 1}`;
    for (const part of parts) ids.set(part, id);
    return id;
  };
  // All groups are named before anything says which one it is in.
  const inside = (element: string): string | null => ids.get(groupAround.get(element) ?? "") ?? null;

  const groups = things
    .filter(({ place }) => roleOf(place) === "group")
    .map(({ place, ids: parts }, at) => ({ id: name("g", at, parts), element: place.id, bob: bobOf(place) as Group }))
    .map(({ id, element, bob }) => ({ id, element, label: bob.label, kind: GROUPS.find((type) => type.id === bob.group)?.name ?? "Group", note: bob.note.trim(), group: inside(element) }));
  const pieces = things
    .filter(({ place }) => roleOf(place) === "body")
    .map(({ place, ids: parts }, at) => {
      const bob = bobOf(place) as Body;
      return { id: name("p", at, parts), element: place.id, label: bob.label, ...whatIs(bob), note: bob.note.trim(), details: bob.details ?? [], group: inside(place.id), ...(comments.has(place.id) && { comment: comments.get(place.id)! }) };
    });
  const drawings = drawnOn(live);
  const drawingAt = new Map(drawings.flatMap((each) => each.parts.map((id) => [id, each] as const)));
  // By the arrow's own bindings: the list that a piece keeps of its arrows can name one that is gone.
  const joined = live
    .filter((e) => e.type === "arrow")
    .map((arrow) => ({ arrow, start: bindingOf(arrow, "start")?.elementId ?? "", end: bindingOf(arrow, "end")?.elementId ?? "" }))
    .filter(({ start, end }) => [start, end].every((id) => ids.has(id) || drawingAt.has(id)));
  const held = new Set(joined.flatMap(({ start, end }) => [drawingAt.get(start), drawingAt.get(end)]));
  const drawn = drawings
    .filter((each) => each.isSaid || held.has(each))
    .map(({ parts, element, shape, label }, at) => ({ id: name("b", at, parts), element, shape, label, group: inside(element) }));

  const labels = new Map<string, El[]>();
  for (const e of live) if (e.type === "text" && e.containerId) listIn(labels, e.containerId).push(e);
  const links = joined
    .map(({ arrow, start, end }) => ({ arrow, from: ids.get(start)!, to: ids.get(end)!, words: labels.get(arrow.id) ?? [] }))
    .map(({ arrow, from, to, words }, at) => ({
      id: name("c", at, [arrow, ...words].map((e) => e.id)),
      element: arrow.id,
      from,
      to,
      label: typedIn(words),
      heads: headsOf(arrow),
      later: arrow.strokeStyle === "dashed",
    }));

  const design = { pieces, groups, drawn, links };
  return { ...design, selected: selectedIn(design, new Set([...selected].flatMap((id) => ids.get(id) ?? []))) };
}

const areaOf = ({ width, height }: El): number => width * height;

/** What the selected things are called, for the learner. Pieces and groups always have a name; anything else may go by what it is. */
export function namesOf({ pieces, groups, drawn, links, selected }: Design): string[] {
  const names = new Map([
    ...[...pieces, ...groups].map(({ id, label }) => [id, label] as const),
    ...drawn.map(({ id, label, shape }) => [id, label || shape.charAt(0).toUpperCase() + shape.slice(1)] as const),
    ...links.map(({ id, label }) => [id, label || "Arrow"] as const),
  ]);
  // One line: a name can have breaks in it.
  return selected.map((id) => (names.get(id) ?? "").replace(/\s+/g, " ").trim());
}

/** The same for these elements, each name once. One that is not in the design has none. */
export function namesAt(design: Design, elements: readonly string[]): string[] {
  const ids = new Map([...design.pieces, ...design.groups, ...design.drawn, ...design.links].map(({ element, id }) => [element, id]));
  return [...new Set(namesOf({ ...design, selected: elements.flatMap((element) => ids.get(element) ?? []) }))].filter(Boolean);
}

/**
 * What of the design is selected, in the order of its text. A selected group stands for all that it holds, as on the canvas: a
 * press on it selects that too. An arrow goes with a group when both its ends do.
 */
function selectedIn({ pieces, groups, drawn, links }: Omit<Design, "selected">, chosen: ReadonlySet<string>): string[] {
  const placed = [...groups, ...pieces, ...drawn];
  const around = new Map(placed.map(({ id, group }) => [id, group]));
  const chosenGroups = new Set(groups.map(({ id }) => id).filter((id) => chosen.has(id)));
  /** The selected groups from this one outwards. Something that is no group is passed over, and what lies around it counts. */
  const outwards = (id: string | null): string[] => (id === null ? [] : [...(chosenGroups.has(id) ? [id] : []), ...outwards(around.get(id) ?? null)]);

  const alone = placed.filter(({ group }) => outwards(group).length === 0);
  const loose = links.filter(({ from, to }) => {
    const holders = outwards(to);
    return !outwards(from).some((id) => holders.includes(id));
  });
  return [...alone, ...loose].map(({ id }) => id).filter((id) => chosen.has(id));
}

/**
 * The technology of a piece, and the generic part that it is one of. While its entry is found, that counts and not what the piece
 * remembers. What only a pack knows is a part of its own. Nothing is guessed for an entry that is gone without a generic part: its
 * kind is said then.
 */
function whatIs({ catalogue, kind, generic, technology }: Body): { technology: string | null; part: string } {
  const found = entry(catalogue);
  if (found) return { technology: technologyOf(found), part: entry(found.generic ?? found.id)?.name ?? found.name };
  const part = entry(generic ?? "") ?? KINDS.find((each) => each.id === kind);
  return { technology, part: part?.name ?? technology ?? "" };
}

/** At which ends an arrow points. One that does not say so points at its end: that is how Excalidraw 0.18.1 opens it. */
function headsOf({ startArrowhead = null, endArrowhead = "arrow" }: El): Heads {
  const [start, end] = [POINTS.has(startArrowhead), POINTS.has(endArrowhead)];
  if (start && end) return "both";
  return start ? "start" : end ? "end" : "none";
}

/** What was typed in these texts, without the breaks that the width of a shape made. */
const typedIn = (texts: readonly El[]): string =>
  texts
    .map((e) => (e.originalText ?? e.text ?? "").trim())
    .filter(Boolean)
    .join("\n");

/** `isSaid`: whether it is in the design by itself, and not only when an arrow leads from or to it. */
type Drawing = { parts: string[]; element: string; shape: string; label: string; isSaid: boolean };

/**
 * The shapes, the pictures and the words that stand alone, in the order of the board. `element` stands for the whole: its first
 * part, as for the arrow buttons.
 */
export function drawnOn(live: readonly El[]): Drawing[] {
  const byId = new Map(live.map((e) => [e.id, e]));
  const isLabel = (e: El): boolean => e.type === "text" && byId.get(e.containerId ?? "")?.type === "arrow";
  const words = live.filter((e) => e.type === "text" && !isOwn(e) && !isLabel(e));
  const shapeOfText = shapesOf(words, live, byId);

  const found = new Map<string, El[]>();
  for (const e of live) {
    if (isOwn(e) || isLabel(e)) continue;
    const key = e.type === "text" ? (shapeOfText.get(e.id) ?? e.id) : e.type === "image" ? e.id : shapeOf(e);
    if (key !== undefined) listIn(found, key).push(e);
  }
  return [...found.values()].map((parts) => {
    const first = parts.find((e) => e.type !== "text") ?? parts[0]!;
    const [palette, label] = [paletteOf(first), typedIn(parts.filter((e) => e.type === "text"))];
    const shape = palette ? (SHAPES.find(({ id }) => id === palette.shape)?.name.toLowerCase() ?? "shape") : (DRAWN[first.type] ?? (first.type === "image" ? "picture" : "words"));
    return { parts: parts.map((e) => e.id), element: first.id, shape, label, isSaid: palette !== undefined || label !== "" };
  });
}

/** What all parts of one shape have in common. A copy has the owner of its original, and a group of its own. */
function shapeOf(e: El): string | undefined {
  const palette = paletteOf(e);
  if (palette) return JSON.stringify([palette.owner, e.groupIds[0]]);
  return !isOwn(e) && Object.hasOwn(DRAWN, e.type) ? e.id : undefined;
}

/** The shape that each of these words belongs to, by the id of the text. Words that stand alone are not in it. */
function shapesOf(words: readonly El[], live: readonly El[], byId: ReadonlyMap<string, El>): Map<string, string> {
  const shapes = new Map<string, El[]>();
  const shapesIn = new Map<string, Set<string>>();
  for (const e of live) {
    const shape = shapeOf(e);
    if (shape === undefined) continue;
    listIn(shapes, shape).push(e);
    for (const id of e.groupIds) shapesIn.set(id, (shapesIn.get(id) ?? new Set()).add(shape));
  }

  // First what says so itself: words written in a shape, or grouped with only one.
  const found = new Map<string, string>();
  for (const text of words) {
    const holder = byId.get(text.containerId ?? "");
    const [only, ...more] = shapesIn.get(text.groupIds[0] ?? "") ?? [];
    const shape = (holder && shapeOf(holder)) ?? shapeOf(text) ?? (more.length === 0 ? only : undefined);
    if (shape !== undefined) found.set(text.id, shape);
  }

  // The others go by where they lie: Excalidraw 0.18.1 writes words in a shape only when they are typed within 30 pixels of its middle.
  const free = words.filter((text) => !found.has(text.id));
  if (free.length === 0) return found;
  const places = placesOf(live, shapes);
  const isSaid = (text: El): boolean => typedIn([text]) !== "";
  const named = new Set(words.filter(isSaid).map((text) => found.get(text.id)));
  const held = new Set(live.flatMap((e) => (e.type === "arrow" ? [bindingOf(e, "start")?.elementId, bindingOf(e, "end")?.elementId] : [])));
  /** Whether a shape holds these words and nothing else. What is larger than the shape lies around it, wherever its middle is. */
  const holdsOnly = (place: Place, text: El): boolean =>
    !named.has(place.shape) &&
    !free.some((other) => other !== text && isOver(place, middleOf(other)) && isSaid(other)) &&
    !places.some((other) => other !== place && other.area < place.area && isOver(place, middleOf(other.box)));
  for (const text of free) {
    const place = places.find((each) => isOver(each, middleOf(text)));
    // Words with an arrow of their own are a thing in the shape, unless they are all there is: then they are its name.
    if (place?.shape !== undefined && (!held.has(text.id) || holdsOnly(place, text))) found.set(text.id, place.shape);
  }
  return found;
}

/** Something that words can lie in. `shape`: only a shape can have them for its own. `parts` as `isOver` reads them: none for all of the box. */
type Place = { shape: string | undefined; box: Omit<Box, "id">; area: number; parts: readonly El[] };

/**
 * The shapes, the pieces, the groups and the pictures on a board, the smallest first. A shape from the palette is all of its box:
 * it is mostly lines, with nothing between them.
 */
function placesOf(live: readonly El[], shapes: ReadonlyMap<string, readonly El[]>): Place[] {
  const others = live.filter((e) => roleOf(e) === "body" || roleOf(e) === "group" || (e.type === "image" && !isOwn(e)));
  return [
    ...[...shapes].map(([shape, parts]) => ({ shape, box: enclosing(parts.map(boxOf)), parts: paletteOf(parts[0]!) ? [] : parts })),
    ...others.map((e) => ({ shape: undefined, box: boxOf(e), parts: [] })),
  ]
    .map((place) => ({ ...place, area: place.box.width * place.box.height }))
    .sort((a, b) => a.area - b.area);
}
const middleOf = ({ x, y, width, height }: Omit<Box, "id">): Point => [x + width / 2, y + height / 2];

/** What a part of a shape from the palette says of it, while Excalidraw has its parts in one group. Taken apart, each is a shape of its own. */
function paletteOf(e: El): Shape | undefined {
  const bob = bobOf(e);
  return bob?.role === "shape" && e.groupIds.length > 0 ? bob : undefined;
}
