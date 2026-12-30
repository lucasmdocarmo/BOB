// What belongs to which group, and what a press takes along. Excalidraw knows nothing of this: to it, a group and the
// pieces drawn over it are separate shapes.
import { asideOf, bobOf, boxOf, enclosing, isReworded, listIn, roleOf, tip, type El } from "./bob.ts";
import { figureOf } from "./piece.ts";

/** Parts of the same piece, or a group and its tag. A copy keeps its owner, so Excalidraw's own group id counts too. */
export function together(a: El, b: El): boolean {
  const owner = bobOf(a)?.owner;
  return owner !== undefined && owner === bobOf(b)?.owner && a.groupIds[0] === b.groupIds[0];
}

const area = (el: El) => el.width * el.height;
/** Whether the middle of a box lies in a group's rectangle. The middle of an end of an arrow is the end itself. */
const holds = (group: El, box: Pick<El, "x" | "y" | "width" | "height">) => {
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  return x >= group.x && x <= group.x + group.width && y >= group.y && y <= group.y + group.height;
};

const near = (a: number, b: number) => Math.abs(a - b) < 0.01;
const isSameSize = (a: El, b: El) => near(a.width, b.width) && near(a.height, b.height);

/** Whether two things are the same but for this distance. Not by their names: one of a pair may be named anew. */
const isLike = (a: El, b: El, dx: number, dy: number) =>
  near(a.x, b.x + dx) && near(a.y, b.y + dy) && isSameSize(a, b) && a.type === b.type && roleOf(a) === roleOf(b);

/** The groups of one size, in the order of the board. */
type Size = {
  /** Where they lie, and how many at each place: a copy can lie right on its original. */
  spots: { x: number; y: number; groups: number }[];
  /** What `sharing` has found out, by the thing and its place in the group. */
  shared: Map<string, number>;
};

/**
 * Says for each of these places, or for one more, which group holds it: the smallest group around its middle. A group belongs
 * only to a larger one.
 *
 * A copied group lies over its original, and then both lie around the things of both. What tells them apart is where the
 * things lie: one that lies at the same place in two groups of one size is each group's own. The other group does not take
 * it, and no group in the other does. Where nothing tells, the first in the order holds it.
 *
 * Only what lies on the board now is asked, so this cannot tell apart, until one of them is moved:
 * - A group copied with Cmd+D, and then a piece in the copy too. The copies lie equally far on, so the first two of the three
 *   pieces look like the first group's, and the last like the copy's. The piece in the middle was the copy's.
 * - A group and an empty one of the same size, exactly as far apart as two pieces in the first. Each group gets one piece.
 * - Two groups of one size that overlap, and a copy of one of them anywhere else. The copy tells whose a piece in both is.
 *   When that piece is moved in the copy, nothing tells any more, and the first in the order holds it.
 */
function nesting(places: readonly El[]): (placed: El) => El | undefined {
  const groups = places.filter((e) => roleOf(e) === "group");
  const sizes = new Map<El, Size>();
  for (const group of groups) {
    const like = groups.find((other) => isSameSize(other, group))!;
    const size: Size = sizes.get(like) ?? { spots: [], shared: new Map() };
    sizes.set(group, size);
    const spot = size.spots.find(({ x, y }) => near(x, group.x) && near(y, group.y));
    if (spot) spot.groups += 1;
    else size.spots.push({ x: group.x, y: group.y, groups: 1 });
  }

  /** The places by the pixel they begin at: a twin is looked for often, while the bar follows a copy that is dragged. */
  const columns = new Map<number, El[]>();
  for (const e of places) listIn(columns, Math.round(e.x)).push(e);
  /** What is the same as this thing and lies this far from it, in the order of the board. With no distance the thing too. */
  const alikeAt = (placed: El, dx: number, dy: number): El[] => {
    const x = placed.x + dx;
    const [left, right] = [Math.round(x - 0.01), Math.round(x + 0.01)];
    const column = columns.get(left) ?? [];
    const both = left === right ? column : [...column, ...(columns.get(right) ?? [])];
    return both.filter((e) => isLike(e, placed, dx, dy));
  };
  const known = new Map<string, El | undefined>();
  const holderOf = (placed: El): El | undefined => {
    if (!known.has(placed.id)) known.set(placed.id, find(placed));
    return known.get(placed.id);
  };

  /** How many groups of this one's size have the same where `placed` lies in this one. This one is always among them. */
  const sharing = (group: El, placed: El): number => {
    const { spots, shared } = sizes.get(group)!;
    const [x, y] = [placed.x - group.x, placed.y - group.y];
    // Thirty copies of a group ask this again and again: each thing for each of them.
    const key = [placed.type, roleOf(placed), placed.width, placed.height, Math.round(x * 100), Math.round(y * 100)].join();
    const before = shared.get(key);
    if (before !== undefined) return before;
    // Where groups lie on each other, so many of them have one as there are things.
    const count = spots.reduce((sum, spot) => sum + Math.min(spot.groups, alikeAt(placed, spot.x + x - placed.x, spot.y + y - placed.y).length), 0);
    shared.set(key, count);
    return count;
  };

  /** The one of these groups of one size whose own it is. Nothing when no twin tells. */
  const ownerAmong = (rivals: readonly El[], placed: El): El | undefined => {
    const counts = rivals.map((group) => sharing(group, placed));
    const most = Math.max(...counts);
    if (most <= 1) return undefined;
    const best = rivals.filter((_, n) => counts[n] === most);
    // Of things that lie on each other, each of the groups has one.
    return best[alikeAt(placed, 0, 0).findIndex((e) => e.id === placed.id)] ?? best[0];
  };

  const find = (placed: El): El | undefined => {
    const isGroup = roleOf(placed) === "group";
    const around = groups
      .filter((group) => group.id !== placed.id && holds(group, placed) && !(isGroup && area(group) <= area(placed)))
      .sort((a, b) => area(a) - area(b));
    if (around.length < 2) return around[0];

    const bySize = new Map<Size, El[]>();
    for (const group of around) listIn(bySize, sizes.get(group)!).push(group);
    const owners = new Map<Size, El | undefined>();
    /** Whether this group, or one around it, is a copy of the group whose own it is. */
    const isOthers = (group: El): boolean => {
      for (let at: El | undefined = group; at; at = holderOf(at)) {
        const size = sizes.get(at)!;
        const rivals = bySize.get(size) ?? [];
        if (rivals.length === 0 || (rivals.length === 1 && rivals[0] === at)) continue;
        if (!owners.has(size)) owners.set(size, ownerAmong(rivals, placed));
        const owner = owners.get(size);
        if (owner && owner !== at) return true;
      }
      return false;
    };
    return around.find((group) => !isOthers(group)) ?? around[0];
  };
  return holderOf;
}

/** The group that holds a piece, a group or something drawn by hand. A part answers for its piece. Only the tests ask it. */
export function groupOf(el: El, all: readonly El[]): string | null {
  const live: Live = new Map(all.filter((e) => !e.isDeleted).map((e) => [e.id, e]));
  const things = thingsOn(live);
  const placed = things.find(({ ids }) => ids.includes(el.id))?.place ?? el;
  return nesting(things.map(({ place }) => place))(placed)?.id ?? null;
}

/** How many groups lie around each group, by its id: 0 for a group in no other. */
export function depthsOf(all: readonly El[]): Map<string, number> {
  const groups = all.filter((e) => !e.isDeleted && roleOf(e) === "group");
  const holderOf = nesting(groups);
  const depth = (group: El): number => {
    const outer = holderOf(group);
    return outer ? depth(outer) + 1 : 0;
  };
  return new Map(groups.map((group) => [group.id, depth(group)]));
}
/** The same for one group. Only the tests ask it. */
export const depthOf = (group: El, all: readonly El[]): number => depthsOf(all).get(group.id) ?? 0;

/** Something that has a place of its own, and the ids of all that goes along with it. */
type Thing = { place: El; ids: string[] };

/** The live elements by the id of what they are attached to or written in, when that is still there. */
type Live = ReadonlyMap<string, El>;
const attachedTo = (arrow: El, live: Live): [El | undefined, El | undefined] => [
  live.get(arrow.startBinding?.elementId ?? ""),
  live.get(arrow.endBinding?.elementId ?? ""),
];
/** Only an arrow goes by what it is attached to. A line can carry a binding too, and means nothing by it. */
const isAttached = (e: El, live: Live) => e.type === "arrow" && attachedTo(e, live).some(Boolean);
const isWrittenIn = (e: El, live: Live) => e.type === "text" && live.has(e.containerId ?? "");

/** Pieces and groups with their parts, in the order of the board: a copy that was not tidied yet has the owner of its original. */
function ownThings(live: Live): Thing[] {
  const byOwner = new Map<string, El[]>();
  const heads: { place: El; parts: El[] }[] = [];
  for (const e of live.values()) {
    const owner = bobOf(e)?.owner;
    if (owner === undefined) continue;
    const parts = listIn(byOwner, owner);
    parts.push(e);
    // A piece lies where its icon lies: a body goes by the name, which in a copy may be another by now.
    if (roleOf(e) === "body") heads.push({ place: { ...e, ...figureOf(e) }, parts });
    if (roleOf(e) === "group") heads.push({ place: e, parts });
  }
  return heads.map(({ place, parts }) => ({ place, ids: parts.filter((e) => together(e, place)).map((e) => e.id) }));
}

/** What was drawn by hand and is attached to nothing. Shapes that the learner grouped are one thing. */
function drawnThings(live: Live): Thing[] {
  const byGroup = new Map<string, El[]>();
  for (const e of live.values()) {
    const role = roleOf(e);
    if (role !== undefined && role !== "shape") continue;
    if (isWrittenIn(e, live) || isAttached(e, live)) continue;
    listIn(byGroup, e.groupIds.at(-1) ?? e.id).push(e);
  }
  return [...byGroup].map(([id, shapes]) => ({
    place: { id, type: "drawing", isDeleted: false, groupIds: [], ...enclosing(shapes.map(boxOf)) },
    ids: shapes.map((e) => e.id),
  }));
}

const thingsOn = (live: Live): Thing[] => [...ownThings(live), ...drawnThings(live)];
/** Every piece, every group and everything drawn by hand that has a place of its own, each with its parts. */
export const placedOn = (all: readonly El[]): Thing[] => thingsOn(new Map(all.filter((e) => !e.isDeleted).map((e) => [e.id, e])));

/** The same, each with the id of the group that holds it. Ask this for a whole board, and not `groupOf` for each: it reads the board once. */
export function heldOn(all: readonly El[]): (Thing & { group: string | null })[] {
  const things = placedOn(all);
  const holderOf = nesting(things.map(({ place }) => place));
  return things.map((thing) => ({ ...thing, group: holderOf(thing.place)?.id ?? null }));
}

/** Reads the board once, and then says for any of its groups what is in it. */
function contentsOn(all: readonly El[]): (group: El) => Set<string> {
  const live: Live = new Map(all.filter((e) => !e.isDeleted).map((e) => [e.id, e]));
  const things = thingsOn(live);
  const holderOf = nesting(things.map(({ place }) => place));
  const within = new Map<string, Thing[]>();
  for (const thing of things) {
    const holder = holderOf(thing.place);
    if (holder) listIn(within, holder.id).push(thing);
  }
  const arrows = [...live.values()].filter((e) => isAttached(e, live)); // one attached to nothing goes by its own middle
  const words = [...live.values()].filter((e) => isWrittenIn(e, live));

  return (group) => {
    const inside = new Set<string>();
    const take = (id: string) => {
      for (const { place, ids } of within.get(id) ?? []) {
        for (const each of ids) inside.add(each);
        if (roleOf(place) === "group") take(place.id);
      }
    };
    take(group.id);

    // A comment goes where its piece goes, and not with a group that it only happens to stand in.
    for (const e of live.values()) {
      const said = isReworded(e) ? undefined : asideOf(e);
      if (said?.role === "comment" && !inside.has(said.of)) inside.delete(e.id);
    }

    // The group goes too, so an arrow from a piece in it to the group itself is held at both ends.
    const goes = (e: El) => inside.has(e.id) || together(e, group);
    for (const arrow of arrows) {
      const [start, end] = attachedTo(arrow, live);
      const startGoes = start ? goes(start) : holds(group, tip(arrow, "start"));
      const endGoes = end ? goes(end) : holds(group, tip(arrow, "end"));
      if (startGoes && endGoes) inside.add(arrow.id);
    }
    for (const e of words) if (inside.has(e.containerId ?? "")) inside.add(e.id);
    return inside;
  };
}

/**
 * The ids of everything in a group. The group holds a thing when `nesting` says so, or when it holds the group that
 * does. What is written in a shape goes with it, and an arrow goes with what it is attached to.
 */
export function contentsOf(groupId: string, all: readonly El[]): Set<string> {
  const group = all.find((e) => !e.isDeleted && e.id === groupId);
  return group ? contentsOn(all)(group) : new Set();
}

/**
 * What each of these groups takes along, by the group's id: the group with its own parts, and all that it holds. An id that
 * is no group's is passed over. Ask this for many groups, and not `pressed` for each: it reads the board once.
 */
export function heldBy(ids: ReadonlySet<string>, all: readonly El[]): Map<string, Set<string>> {
  const groups = all.filter((e) => !e.isDeleted && ids.has(e.id) && roleOf(e) === "group");
  if (groups.length === 0) return new Map();
  const contents = contentsOn(all);
  return new Map(groups.map((group) => [group.id, new Set([...partsOf(group, all), ...contents(group)])]));
}

/** What a press on a group or its tag takes: the group and its contents. Null leaves Excalidraw's own selection alone. */
export function pressed(hit: El | null, all: readonly El[]): Set<string> | null {
  if (!hit || hit.isDeleted) return null;
  const group = roleOf(hit) === "tag" ? all.find((e) => !e.isDeleted && roleOf(e) === "group" && together(e, hit)) : hit;
  if (!group || roleOf(group) !== "group") return null;
  return new Set([...partsOf(group, all), ...contentsOf(group.id, all)]);
}

/** All the parts of what was hit: a whole piece, or a shape or arrow by itself. */
export function partsOf(hit: El, all: readonly El[]): Set<string> {
  return new Set([hit.id, ...all.filter((e) => !e.isDeleted && together(e, hit)).map((e) => e.id)]);
}

/**
 * What a press on one of several selected things takes: all of them, and what the groups among them hold. Null when no
 * group is selected, or when the pressed thing is not among them. Null too for a single group with nothing but what is in
 * it, which is one thing; unless the learner chose it `asMany`, with Cmd+A or a box drawn around it all.
 */
export function among(hit: El | null, all: readonly El[], selected: ReadonlySet<string>, asMany = false): Set<string> | null {
  if (!hit) return null;
  const live = all.filter((e) => !e.isDeleted && selected.has(e.id));
  const groups = [...heldBy(selected, all).values()];
  const taken = new Set([...live.map((e) => e.id), ...groups.flatMap((held) => [...held])]);
  if (!groups.length || (!asMany && groups.some((held) => held.size === taken.size))) return null;
  return taken.has(hit.id) ? taken : null;
}

/**
 * What a press on anything else takes while a group is selected: that thing alone. A group stays selected after it was
 * moved, and Excalidraw would then drag the group by whatever is pressed inside it.
 */
export function alone(hit: El | null, all: readonly El[], selected: ReadonlySet<string>): Set<string> | null {
  if (!hit || roleOf(hit) === "group" || roleOf(hit) === "tag") return null;
  if (!all.some((e) => roleOf(e) === "group" && selected.has(e.id))) return null;
  return partsOf(hit, all);
}
