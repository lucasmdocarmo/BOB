// What a selection is. Excalidraw knows only which elements are selected; BOB's bar, layer and keys ask what they make up.
import { bobOf, roleOf, type Body, type Box, type El, type Group } from "./bob.ts";
import { withoutComments } from "./comment.ts";
import { contentsOf, partsOf, pressed } from "./nesting.ts";

type Ids = ReadonlySet<string>;

/** Whether an element is a part of a piece or a group. A shape from the palette is Excalidraw's own once it is drawn. */
export const isOwn = (e: El): boolean => {
  const role = roleOf(e);
  return role !== undefined && role !== "shape";
};
const chosen = (selected: Ids, all: readonly El[]) => all.filter((e) => !e.isDeleted && selected.has(e.id));

/** What must be selected when these ids are: every part of each piece and group that one of them belongs to. Null when the selection is whole already. */
export function whole(selected: Ids, all: readonly El[]): Set<string> | null {
  // One key for all the parts of a piece, as `together` compares them: this runs on every change, also with all selected.
  const family = (e: El) => JSON.stringify([bobOf(e)?.owner, e.groupIds[0]]);
  const families = new Set(chosen(selected, all).filter(isOwn).map(family));
  if (families.size === 0) return null;
  const next = new Set(selected);
  for (const e of all) if (!e.isDeleted && isOwn(e) && families.has(family(e))) next.add(e.id);
  return next.size === selected.size ? null : next;
}

/** What is selected for whoever is led to an element: what a press on it selects. Null when it is not on the board. */
export function ledTo(id: string, all: readonly El[]): Set<string> | null {
  const hit = all.find((e) => !e.isDeleted && e.id === id);
  if (!hit) return null;
  if (isOwn(hit)) return pressed(hit, all) ?? partsOf(hit, all);
  // Shapes that are grouped are one for Excalidraw.
  const group = hit.groupIds.at(-1);
  return new Set([id, ...all.filter((e) => !e.isDeleted && group !== undefined && e.groupIds.at(-1) === group).map((e) => e.id)]);
}

/** How many things these are: pieces, groups, arrows and shapes, not their parts. Shapes that are grouped are one. */
export function count(ids: Ids, all: readonly El[]): number {
  const things = new Set<string>();
  for (const e of withoutComments(chosen(ids, all))) {
    const isWrittenIn = e.type === "text" && ids.has(e.containerId ?? "");
    if (isWrittenIn) continue;
    if (!isOwn(e)) things.add(e.groupIds.at(-1) ?? e.id);
    else if (roleOf(e) === "body" || roleOf(e) === "group") things.add(e.id);
  }
  return things.size;
}

/** The one selected group that holds everything else that is selected, with its own parts and all that it holds. */
export function oneGroup(selected: Ids, all: readonly El[]): { group: El; parts: Set<string>; inside: Set<string> } | null {
  const live = chosen(selected, all);
  // A group holds only smaller ones, so it can only be the largest.
  const [group] = live.filter((e) => roleOf(e) === "group").sort((a, b) => b.width * b.height - a.width * a.height);
  if (!group) return null;
  const [parts, inside] = [partsOf(group, all), contentsOf(group.id, all)];
  return live.every((e) => parts.has(e.id) || inside.has(e.id)) ? { group, parts, inside } : null;
}

/** What a selection is, for the bar and the layer. `bob` says whether one of BOB's parts is in it: then the style panel shows only what is for those. */
export type Selected =
  | { what: "nothing"; bob: false }
  | { what: "piece"; bob: true; owner: string; body: Body; box: Box }
  /** One group, alone or with what it holds. */
  | { what: "group"; bob: true; owner: string; group: Group; box: Box; holds: number }
  /** More of BOB's, or BOB's among other things. */
  | { what: "many"; bob: true; pieces: number }
  /** Arrows and their labels only. `later` is a dashed arrow: nobody waits for the answer. */
  | { what: "arrows"; bob: false; later: boolean | "mixed" }
  /** Drawn by hand. */
  | { what: "other"; bob: false };

const boxFor = ({ id, x, y, width, height }: El): Box => ({ id, x, y, width, height });

export function selectedOf(selected: Ids, all: readonly El[]): Selected {
  const live = chosen(selected, all);
  if (live.length === 0) return { what: "nothing", bob: false };
  return live.some(isOwn) ? ownSelection(whole(selected, all) ?? selected, all) : drawnSelection(live);
}

/** A selection with one of BOB's parts in it, whole. */
function ownSelection(selected: Ids, all: readonly El[]): Selected {
  const held = oneGroup(selected, all);
  const group = held && bobOf(held.group);
  if (held && group?.role === "group") {
    return { what: "group", bob: true, owner: group.owner, group, box: boxFor(held.group), holds: count(held.inside, all) };
  }

  const live = chosen(selected, all);
  const bodies = live.filter((e) => roleOf(e) === "body");
  const [first] = bodies;
  const body = first && bobOf(first);
  if (first && body?.role === "body") {
    const parts = partsOf(first, all);
    if (live.every((e) => parts.has(e.id))) return { what: "piece", bob: true, owner: body.owner, body, box: boxFor(first) };
  }
  return { what: "many", bob: true, pieces: bodies.length };
}

/** A selection of nothing that is BOB's. */
function drawnSelection(live: readonly El[]): Selected {
  const arrows = live.filter((e) => e.type === "arrow");
  const ids = new Set(arrows.map((arrow) => arrow.id));
  const onlyArrows = arrows.length > 0 && live.every((e) => ids.has(e.id) || ids.has(e.containerId ?? ""));
  if (!onlyArrows) return { what: "other", bob: false };
  const later = arrows.filter((arrow) => arrow.strokeStyle === "dashed").length;
  return { what: "arrows", bob: false, later: later === 0 ? false : later === arrows.length ? true : "mixed" };
}
