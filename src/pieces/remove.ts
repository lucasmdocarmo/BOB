// What erasing takes, and when BOB asks first.
import { bobOf, type El } from "./bob.ts";
import { count, oneGroup, whole } from "./select.ts";

export type Removal = {
  /** The question to ask first: the group that was pressed, and how many things it holds. Null when there is nothing to ask. */
  ask: { owner: string; label: string; holds: number } | null;
  /** The ids to erase for "everything": what is selected, whole, with the text inside each shape and arrow. */
  all: string[];
  /** The ids to erase for "only the group": its rectangle, tag and title. */
  groupOnly: string[];
};

/** BOB asks when the selection is one group and things that it holds, which is what a press on a group selects. */
export function removal(selected: ReadonlySet<string>, all: readonly El[]): Removal {
  const full = whole(selected, all) ?? selected;
  const gone = new Set(all.filter((e) => !e.isDeleted && (full.has(e.id) || full.has(e.containerId ?? ""))).map((e) => e.id));

  const found = oneGroup(gone, all);
  const group = found && bobOf(found.group);
  if (!found || group?.role !== "group") return { ask: null, all: [...gone], groupOnly: [] };

  // Only what is selected goes. With nothing of it selected both answers would be the same, so there is no question.
  const holds = count(new Set([...found.inside].filter((id) => gone.has(id))), all);
  const ask = holds > 0 ? { owner: group.owner, label: group.label, holds } : null;
  return { ask, all: [...gone], groupOnly: [...found.parts] };
}

type Loose = { startBinding?: null; endBinding?: null };

/**
 * The arrow ends that must be let go in the same step in which these ids are erased. An arrow that keeps its hold on an
 * erased piece can lose it for good when the piece is brought back by an undo.
 */
export function loosened(erased: ReadonlySet<string>, all: readonly El[]): { id: string; set: Loose }[] {
  return all.flatMap((arrow) => {
    if (arrow.type !== "arrow" || arrow.isDeleted || erased.has(arrow.id)) return [];
    const set: Loose = {};
    if (erased.has(arrow.startBinding?.elementId ?? "")) set.startBinding = null;
    if (erased.has(arrow.endBinding?.elementId ?? "")) set.endBinding = null;
    return Object.keys(set).length > 0 ? [{ id: arrow.id, set }] : [];
  });
}
