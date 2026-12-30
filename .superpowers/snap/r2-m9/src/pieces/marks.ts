// Which arrows hang loose, and what a piece or a group becomes when the learner changes it.
import { GROUPS, entry, technologyOf, type Entry } from "../catalogue/catalogue.ts";
import { cleanName, tip, type Body, type El, type Group, type Shown } from "./bob.ts";

/** The arrows attached at exactly one end, and where their free end lies on the board. An end whose piece was erased, or is not there, is free. */
export function halfAttached(all: readonly El[]): { arrowId: string; x: number; y: number }[] {
  const live = all.filter((e) => !e.isDeleted);
  const ids = new Set(live.map((e) => e.id));
  const isOn = (to: El["startBinding"]) => ids.has(to?.elementId ?? "");
  return live.flatMap((e) => {
    if (e.type !== "arrow") return [];
    const [start, end] = [isOn(e.startBinding), isOn(e.endBinding)];
    if (start === end) return [];
    const { x, y } = tip(e, start ? "end" : "start");
    return [{ arrowId: e.id, x, y }];
  });
}

/** What a piece becomes when it is switched to another entry. The name follows only while it is still the old entry's own name. */
export function switched(body: Body, to: Entry, from: Entry | undefined): Body {
  // The catalogue can have renamed the entry since, or dropped it. The piece remembers what its technology was called.
  const isOwn = body.label === from?.name || body.label === body.technology;
  return {
    ...body,
    catalogue: to.id,
    kind: to.kind,
    generic: to.generic,
    technology: technologyOf(to),
    label: isOwn ? to.name : body.label,
  };
}

/** What the learner can change on a piece or a group: `catalogue` is a piece's entry, `group` a group's type, and `look` how a piece looks. */
export type Change = { label?: string; note?: string; catalogue?: string; group?: string; look?: { shown: Shown; alone: boolean }; details?: string[] };

/** The group as another type. As with a piece, its name follows only while it is still the old type's own. */
function retyped(group: Group, id: string): Group {
  const to = GROUPS.find((type) => type.id === id);
  if (!to) return group;
  const isOwn = group.label === GROUPS.find((type) => type.id === group.group)?.name;
  return { ...group, group: to.id, label: isOwn ? to.name : group.label };
}

/** What a piece or a group says of itself after a change, or null when that makes no difference. */
export function changed(bob: Body | Group, { label, note, catalogue, group, look, details }: Change): Body | Group | null {
  let next = bob;
  const part = catalogue === undefined ? undefined : entry(catalogue);
  if (next.role === "body" && part) next = switched(next, part, entry(next.catalogue));
  if (next.role === "group" && group !== undefined) next = retyped(next, group);
  if (label !== undefined) next = { ...next, label: cleanName(label, next.label) };
  if (note !== undefined) next = { ...next, note };
  if (next.role === "body" && details) {
    const { details: _, ...rest } = next;
    next = { ...rest, ...(details.length > 0 && { details }) };
  }
  if (next.role === "body" && look) {
    const { shown: _, alone: __, ...rest } = next;
    next = { ...rest, ...(look.shown === "drawn" && { shown: look.shown }), ...(look.alone && { alone: true }) };
  }
  return JSON.stringify(next) === JSON.stringify(bob) ? null : next;
}
