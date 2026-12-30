// What a press selects, and what is still selected after it. Excalidraw takes a group for a frame of three parts, and knows
// nothing of what it holds.
import { alone, among, heldBy, partsOf, pressed as heldByPress } from "../pieces/nesting.ts";
import { isOwn, whole } from "../pieces/select.ts";
import type { Editor, PointerDownState } from "./editor.ts";
import { chosen, type Elements, type State } from "./elements.ts";

type Ids = ReadonlySet<string>;
const isSame = (one: Ids, two: Ids) => one.size === two.size && [...one].every((id) => two.has(id));

/** A selection of the learner's with groups in it, by those groups: what they held then, and how it differs from just that. */
type Meant = { groups: string; held: Ids; ids: Ids; without: Ids; beside: Ids };
/** So many of them are kept. An undo that goes further back selects just what a group holds. */
const KEPT = 100;

/** The selected groups that lie in no other selected one, and all that they hold. Null when no group is selected. */
function framed(ids: Ids, elements: Elements): { groups: string; held: Ids } | null {
  const held = heldBy(ids, elements);
  const outer = [...held.keys()].filter((id) => ![...held].some(([other, inside]) => other !== id && inside.has(id)));
  return outer.length ? { groups: outer.sort().join(" "), held: new Set(outer.flatMap((id) => [...held.get(id)!])) } : null;
}

export function selectionFor(editor: Editor, select: (ids: ReadonlySet<string>, elements: Elements) => void) {
  /** What the last press on a group took: the group and all it holds. Null once that is settled. */
  let grasped: ReadonlySet<string> | null = null;
  /** The same for a press with Shift on a group that was selected already: a click takes it out again. */
  let released: { hit: string; all: ReadonlySet<string> } | null = null;
  /**
   * What was chosen with Cmd+A or a box drawn around it, for as long as just that is selected; "next" is what the next report
   * selects. It hangs on this whether BOB asks before it erases, so a press ends it at once: Delete can come before the release.
   */
  let gathered: ReadonlySet<string> | "next" | null = null;
  /** The last press of the selection tool, until it is over. */
  let press: PointerDownState | null = null;
  /** The selections that the learner made, the newest first. */
  const meant: Meant[] = [];
  /** An undo or a redo has just been asked for. */
  let isUndone = false;
  /** What was selected at the last report, and what of that is known already. */
  let looked: State["selectedElementIds"] | null = null;
  let known: Ids = new Set();
  /** What the last press on the canvas met. */
  let met: PointerDownState["hit"]["element"] = null;

  /** Excalidraw has chosen what is selected and has not started the drag, so what is selected here is what moves. */
  const pressed = (tool: { type: string }, down: PointerDownState, shift: boolean) => {
    const isSelecting = tool.type === "selection";
    met = isSelecting ? down.hit.element : null;
    if (!isSelecting) return;
    press = down;
    grasped = null;
    released = null;
    const all = editor.getSceneElements();
    // React has not updated the state yet: this is what was selected before the press.
    const before = editor.getAppState();
    const selected = chosen(before);
    if (all.some((e) => selected.has(e.id) && isOwn(e))) {
      // Excalidraw's handles would stretch a piece, and a group with all that is in it.
      down.resize.isResizing = false;
      down.resize.handleType = false;
    }
    const wasGathered = gathered !== null;
    gathered = null;
    if (down.withCmdOrCtrl) return;
    const hit = down.hit.element;
    const held = heldByPress(hit, all);
    let taken = held;
    if (shift) {
      if (hit && held && selected.has(hit.id)) released = { hit: hit.id, all: held };
      if (held) taken = new Set([...selected, ...held]);
    } else {
      grasped = held;
      // After a double click on shapes that are grouped, Excalidraw takes them one by one.
      const every = among(hit, all, selected, wasGathered);
      if (wasGathered && every) gathered = every;
      taken = every ?? held ?? (hit && before.editingGroupId ? partsOf(hit, all) : alone(hit, all, selected));
    }
    if (taken) select(taken, all);
  };

  /**
   * Where these ids are among the selections that the learner made. The same ids mean something else when the group holds
   * other things by now: one of them may lie beside it again. So what it held then counts too.
   */
  const placeOf = (ids: Ids, held: Ids): number => meant.findIndex((then) => isSame(then.ids, ids) && isSame(then.held, held));

  /** Keeps in mind what the learner has selected, for when an undo comes back to it. */
  const note = (ids: Ids, elements: Elements) => {
    const now = framed(ids, elements);
    if (!now) return;
    const before = placeOf(ids, now.held);
    if (before >= 0) meant.splice(before, 1);
    const without = new Set([...now.held].filter((id) => !ids.has(id)));
    const beside = new Set([...ids].filter((id) => !now.held.has(id)));
    meant.unshift({ groups: now.groups, held: now.held, ids, without, beside });
    if (meant.length > KEPT) meant.pop();
  };
  /**
   * What an undo or a redo should have selected. Excalidraw goes back by which ids came and went at each step, and BOB has
   * selected what a group holds without a step. So a group can come back without some of that, and with what was selected
   * after it. Only what the learner took out of it with Shift stays out, and only what was chosen beside it comes along.
   */
  const restored = (ids: Ids, elements: Elements): Ids | null => {
    const now = framed(ids, elements);
    if (!now || placeOf(ids, now.held) >= 0) return null;
    const last = meant.find((then) => then.groups === now.groups);
    const right = new Set([...now.held].filter((id) => ids.has(id) || !last?.without.has(id)));
    for (const id of last?.beside ?? []) if (ids.has(id)) right.add(id);
    return isSame(right, ids) ? null : right;
  };

  /** Selects the whole of a piece or a group of which only parts are: Cmd+click takes one part. */
  const complete = (elements: Elements, state: State): boolean => {
    const ids = chosen(state);
    // A click on a group that is selected already leaves only the group itself: Excalidraw takes it for a choice of one
    // among many. Delete would then take it without asking, and without what it holds.
    const narrowed = grasped !== null && ids.size > 0 && ids.size < grasped.size && [...ids].every((id) => grasped?.has(id));
    // Excalidraw takes out only the group's own parts, and knows nothing of what it holds.
    const out = released !== null && !ids.has(released.hit) ? released.all : null;
    const left = new Set([...ids].filter((id) => !out?.has(id)));
    let all = narrowed ? grasped : (whole(left, elements) ?? (left.size < ids.size ? left : null));
    if (isUndone || all || state.selectedElementIds !== looked) {
      if (isUndone) all = restored(all ?? ids, elements) ?? all;
      else if (!isSame(all ?? ids, known)) note(all ?? ids, elements);
      isUndone = false;
      looked = state.selectedElementIds;
      known = all ?? ids;
    }
    if (gathered === "next" || press?.boxSelection.hasOccurred) gathered = all ?? ids;
    else if (gathered && (gathered.size !== ids.size || ![...ids].every((id) => (gathered as ReadonlySet<string>).has(id)))) gathered = null;
    grasped = null;
    released = null;
    press = null;
    // Excalidraw is inside the piece's own group then, and a copy made there would join that group.
    const inside = state.editingGroupId !== null && elements.some((e) => !e.isDeleted && e.groupIds[0] === state.editingGroupId && isOwn(e));
    if (!all && !inside) return false;
    select(all ?? ids, elements);
    return true;
  };

  /** Cmd+A selects everything: what is selected then goes together. */
  const gather = () => {
    gathered = "next";
  };

  /** Whether just that is still selected. */
  const asMany = () => gathered !== null;

  /** Whether the next report comes from an undo or a redo. Any press and any key ends that. */
  const undone = (is: boolean) => {
    isUndone = is;
  };

  return { pressed, complete, met: () => met, gather, asMany, undone };
}
