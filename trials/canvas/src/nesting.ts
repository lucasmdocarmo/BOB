// What belongs to which group, and what a press takes along. Excalidraw knows nothing of this: to it, a group and the
// pieces drawn over it are separate shapes.
import type { El } from "./model.ts";

const roleOf = (el: El) => el.customData?.bob?.role;
const isPart = (el: El) => roleOf(el) === "body" || roleOf(el) === "icon" || roleOf(el) === "caption";
/** Parts of the same piece, or a group and its tag. A copy keeps its owner, so Excalidraw's own group id counts too. */
const together = (a: El, b: El) =>
  a.customData?.bob !== undefined && a.customData.bob.owner === b.customData?.bob?.owner && a.groupIds[0] === b.groupIds[0];

const area = (el: El) => el.width * el.height;
const holds = (group: El, el: El) => {
  const [x, y] = [el.x + el.width / 2, el.y + el.height / 2];
  return x >= group.x && x <= group.x + group.width && y >= group.y && y <= group.y + group.height;
};

/** The smallest group around the centre of a piece's body, or of a group. A group belongs only to a larger one. */
export function groupOf(el: El, all: El[]): string | null {
  const live = all.filter((e) => !e.isDeleted);
  const placed = isPart(el) ? (live.find((e) => roleOf(e) === "body" && together(e, el)) ?? el) : el;
  let smallest: El | null = null;
  for (const group of live) {
    if (roleOf(group) !== "group" || group.id === placed.id || !holds(group, placed)) continue;
    if (roleOf(placed) === "group" && area(group) <= area(placed)) continue;
    if (!smallest || area(group) < area(smallest)) smallest = group;
  }
  return smallest?.id ?? null;
}

/** The ids of everything in a group: pieces with their parts, groups with their tags and contents, arrows between them. */
export function contentsOf(groupId: string, all: El[]): Set<string> {
  const live = all.filter((e) => !e.isDeleted);
  // Only bodies and groups are asked where they are; the rest goes along with them.
  const parents = new Map(live.filter((e) => roleOf(e) === "body" || roleOf(e) === "group").map((e) => [e, groupOf(e, live)]));
  const inside = new Set<string>();
  const take = (id: string) => {
    for (const [el, parent] of parents) {
      if (parent !== id) continue;
      for (const e of live) if (together(e, el)) inside.add(e.id);
      if (roleOf(el) === "group") take(el.id);
    }
  };
  take(groupId);
  const attached = (end: El["startBinding"]) => !!end && inside.has(end.elementId);
  const arrows = live.filter((e) => attached(e.startBinding) && attached(e.endBinding));
  for (const e of arrows) inside.add(e.id);
  return inside;
}

/** What a press on a group or its tag takes: the group and its contents. Null leaves Excalidraw's own selection alone. */
export function pressed(hit: El | null, all: El[]): Set<string> | null {
  if (!hit || hit.isDeleted) return null;
  const group = roleOf(hit) === "tag" ? all.find((e) => !e.isDeleted && roleOf(e) === "group" && together(e, hit)) : hit;
  if (!group || roleOf(group) !== "group") return null;
  return new Set([...partsOf(group, all), ...contentsOf(group.id, all)]);
}

/** All the parts of what was hit: a whole piece, or a shape or arrow by itself. */
export const partsOf = (hit: El, all: El[]) => new Set([hit.id, ...all.filter((e) => !e.isDeleted && together(e, hit)).map((e) => e.id)]);

/**
 * What a press on anything else takes while a group is selected: that thing alone. A group stays selected after it was
 * moved, and Excalidraw would then drag the group by whatever is pressed inside it.
 */
export function alone(hit: El | null, all: El[], selected: ReadonlySet<string>): Set<string> | null {
  if (!hit || roleOf(hit) === "group" || roleOf(hit) === "tag") return null;
  if (!all.some((e) => roleOf(e) === "group" && selected.has(e.id))) return null;
  return partsOf(hit, all);
}
