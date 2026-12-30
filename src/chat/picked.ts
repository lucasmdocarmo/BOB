// Which changes of a proposal the learner has ticked, and what goes along with one that is not. No React and no canvas here.
import type { Change, ChatMessage, Proposal } from "../api/types.ts";
import type { Offered, Step } from "../pieces/propose.ts";
import { lineOf, linesIn, type Line } from "./changes.ts";
import { needsWords } from "./words.ts";

/** The things that a change is about or leads to. What it only stands beside is none of them. */
const thingsOf = (edit: Change): readonly string[] => (edit.do === "connect" ? [edit.from, edit.to] : "of" in edit ? [edit.of] : []);

/** What is left when the changes in `off` are taken out. `needs`: each change that goes with one of them, and the place of that one. */
export function picked(edits: readonly Change[], off: ReadonlySet<number>): { edits: (Change & { at: number })[]; needs: ReadonlyMap<number, number> } {
  /** The new pieces that do not come, by the ids that the other changes know them by. No id is given twice. */
  const out = new Map(edits.flatMap((edit, at) => (edit.do === "add" && off.has(at) ? [[edit.id, at] as const] : [])));
  const needs = new Map<number, number>();
  /** The pieces that stay what they are: a comment on what one was to become goes along. */
  const same = new Set(edits.flatMap((edit, at) => (edit.do === "swap" && off.has(at) ? [edit.of] : [])));
  const left = edits.flatMap((edit, at) => {
    // One that is out by itself hangs on the piece as well: alone it could not be put back.
    const missing = thingsOf(edit).find((id) => out.has(id));
    if (missing !== undefined) needs.set(at, out.get(missing)!);
    if (missing !== undefined || off.has(at) || (edit.do === "comment" && same.has(edit.of))) return [];
    const isAlone = edit.do === "add" && edit.near !== null && out.has(edit.near);
    return [{ ...edit, ...(isAlone && { near: null }), at }];
  });
  return { edits: left, needs };
}

type Plan = { steps: readonly Step[]; gone: number };
const placesIn = ({ steps }: Plan): number[] => steps.flatMap(({ by, also = [] }) => [by, ...also]);

/**
 * What is left of a proposal, as the board does it. `plan` is what the board makes of some changes. What is taken out can make
 * room for a change that had none in the whole proposal, and so has no line that the learner could have read: it stays out, and
 * counts among those that are `gone`.
 */
export function fitted<P extends Plan>(edits: readonly Change[], off: ReadonlySet<number>, plan: (edits: Offered["edits"]) => P, whole = plan(edits)) {
  const known = new Set(placesIn(whole));
  for (let out = off; ; ) {
    const { edits: left, needs } = picked(edits, out);
    const part = off.size === 0 ? whole : plan(left);
    const unseen = placesIn(part).filter((place) => !known.has(place));
    if (unseen.length === 0) return { edits: left, needs, part, gone: part.gone + out.size - off.size };
    out = new Set([...out, ...unseen]);
  }
}

/**
 * `off` with all that its lines tell. The drawing can have put two changes into one line since the learner unticked one of them:
 * nothing of a line that shows as not ticked may be done.
 */
function withLines(edits: readonly Change[], off: ReadonlySet<number>, lines: readonly (readonly number[])[]): ReadonlySet<number> {
  for (let out = off; ; ) {
    const { needs } = picked(edits, out);
    const isOut = (place: number) => out.has(place) || needs.has(place);
    const more = lines.flatMap((places) => (places.some(isOut) ? places.filter((place) => !isOut(place)) : []));
    if (more.length === 0) return out;
    out = new Set([...out, ...more]);
  }
}

/** A line of the card, with one tick for all the changes that it tells. `places` are theirs, and `needs` says what one hangs on that is not ticked. */
export type Row = { places: number[]; words: string[]; notes: string[]; why: string[]; isTicked: boolean; needs: string };
/**
 * What the card says of a proposal: a row for each change, how many steps there are for the board and which lines for the document,
 * how many there would be with all of them ticked, how many changes the board has no place for, and how many BOB cannot use.
 * `left` is what the marks are for.
 */
export type Card = { left: Offered["edits"]; rows: Row[]; steps: number; lines: string[]; all: number; gone: number; dropped: number };

/** `plan` is what the board makes of some changes, and `tell` says that in words. The rows are always the same ones, whatever is ticked. */
export function offered<P extends Plan>({ edits, dropped }: Proposal, stage: number | null, off: ReadonlySet<number>, plan: (some: Offered) => P, tell: (of: P) => Line[]): Card {
  const planOf = (some: Offered["edits"]) => plan({ edits: some, dropped });
  const whole = planOf(edits);
  const written = linesIn(edits);
  const own = stage === null ? [] : written;
  const told = [...tell(whole), ...own].map((line) => ({ line, places: [line.by, ...(line.also ?? [])] }));
  const out = withLines(edits, off, told.map(({ places }) => places));
  const { edits: left, needs, part, gone } = fitted(edits, out, planOf, whole);
  const isTicked = (place: number) => !out.has(place) && !needs.has(place);
  const nameOf = (place: number) => whole.steps.flatMap((step) => (step.do === "add" && step.by === place ? [step.label.replace(/\s+/g, " ")] : [])).join();
  // Without another change the board can have something else to do for this one, and then the row says that.
  const now = part === whole ? [] : tell(part);
  const rows = told.map(({ line, places }): Row => {
    const done = isTicked(line.by) ? now.filter(({ by }) => places.includes(by)) : [];
    const says = done.length > 0 ? done : [line];
    const holder = places.map((place) => needs.get(place)).find((each) => each !== undefined);
    return {
      places,
      words: says.map(({ words }) => words),
      notes: says.flatMap(({ note }) => note || []),
      why: places.flatMap((place) => edits[place]?.why || []),
      isTicked: isTicked(line.by),
      needs: holder === undefined ? "" : needsWords(nameOf(holder)),
    };
  });
  rows.sort((one, other) => one.places[0]! - other.places[0]!);
  const lines = edits.flatMap((edit, place) => (edit.do === "write" && stage !== null && isTicked(place) ? [lineOf(edit.text)] : []));
  return { left, rows, steps: part.steps.length, lines, all: whole.steps.length + own.length, gone, dropped: dropped + written.length - own.length };
}

/** Whether a proposal has marks on the board. A line for the document has none, and a comment comes with its piece. */
export const isForBoard = ({ edits }: Proposal): boolean => edits.some(({ do: does }) => does !== "write" && does !== "comment");

type Offering = Pick<ChatMessage, "id" | "stage"> & { proposal: Proposal };
type Planning = ((some: Proposal) => Plan) | null;
/** Whether anything of a proposal can be done as the drawing is now. `plan` is null while there is no canvas: then nobody knows. */
export const fits = ({ stage, proposal }: Omit<Offering, "id">, plan: Planning): boolean =>
  !plan || plan(proposal).steps.length + (stage === null ? 0 : linesIn(proposal.edits).length) > 0;

/** What the learner can press on the card of an open proposal, beside "Discard", or that alone where nothing of it fits the drawing. */
export type CardButton = "Apply" | "Show these changes" | "Discard";
/** `shown` is the message whose marks are on the board. */
export function buttonOf(message: Offering, shown: string | null, plan: Planning): CardButton {
  if (isForBoard(message.proposal) && message.id !== shown) return "Show these changes";
  return fits(message, plan) ? "Apply" : "Discard";
}
