// The state of a stage, and the presses that follow it: so that no button offers again what was just done, and no answer goes to Claude
// twice. BOB knows it by a print, a short stand-in for what was judged last.
import type { Answer, Design } from "../api/types.ts";
import { STAGES, isWritten } from "./stages.ts";

/** changed: judged once, and not what stands there now. */
export type StageName = "empty" | "own" | "solved" | "submitted" | "changed";
/** `ready` is the last verdict, whatever has changed since. An empty stage has none. */
export type StageState = { name: StageName; ready: boolean | null };

/** Claude would be told of nothing that is on the board. */
export const isBare = ({ pieces, groups, drawn, links }: Design): boolean => [pieces, groups, drawn, links].every((things) => things.length === 0);

/** What a thing says by itself, and one that it is tied to: by an arrow, or by lying in it. */
type Thing = { id: string; says: string };
type Tie = { from: string; to: string; says: string };

/** Numbers for these texts by their order: the same number for the same text, wherever it stands in the list. */
function ranked(texts: readonly string[]): number[] {
  const at = new Map([...new Set(texts)].sort().map((text, n) => [text, n]));
  return texts.map((text) => at.get(text)!);
}

/**
 * A drawing as one text that is the same wherever its things lie, and in whatever order. Their ids go by that order, so a thing is known by
 * what it says, and by what it is tied to: two pieces of one name are told apart by their arrows.
 */
function written({ pieces, groups, drawn, links }: Design): string {
  const says = (...all: unknown[]) => JSON.stringify(all);
  const things: Thing[] = [
    ...pieces.map(({ id, label, technology, part, note, details }) => ({ id, says: says("piece", label, technology, part, note, details) })),
    ...groups.map(({ id, label, kind, note }) => ({ id, says: says("group", label, kind, note) })),
    ...drawn.map(({ id, shape, label }) => ({ id, says: says("drawn", shape, label) })),
  ];
  const ties: Tie[] = [
    ...[...pieces, ...groups, ...drawn].flatMap(({ id, group }) => (group === null ? [] : [{ from: id, to: group, says: says("in") }])),
    ...links.map(({ from, to, label, heads, later }) => ({ from, to, says: says("link", label, heads, later) })),
  ];
  const tiesOf = new Map(things.map(({ id }) => [id, [] as { isOut: boolean; other: string; says: string }[]]));
  for (const tie of ties) {
    tiesOf.get(tie.from)?.push({ isOut: true, other: tie.to, says: tie.says });
    tiesOf.get(tie.to)?.push({ isOut: false, other: tie.from, says: tie.says });
  }

  let ranks = ranked(things.map((thing) => thing.says));
  let rankOf = new Map<string, number>();
  // With each round a thing is known by what lies one tie further away, until that tells no more of them apart.
  for (let known = 0; known < new Set(ranks).size; ) {
    known = new Set(ranks).size;
    rankOf = new Map(things.map(({ id }, n) => [id, ranks[n]!]));
    ranks = ranked(things.map(({ id }, n) => says(ranks[n], tiesOf.get(id)!.map((tie) => says(tie.isOut, rankOf.get(tie.other), tie.says)).sort())));
  }
  return says(things.map((thing) => says(rankOf.get(thing.id), thing.says)).sort(), ties.map((tie) => says(rankOf.get(tie.from), rankOf.get(tie.to), tie.says)).sort());
}

/** A drawing never changes once it is worked out, and is asked for with every letter that is typed beside it. */
const known = new WeakMap<Design, string>();
function drawingOf(design: Design): string {
  const text = known.get(design) ?? written(design);
  known.set(design, text);
  return text;
}

/** Two numbers of 32 bits and the length. It only has to tell one's own answers apart: nobody tries to make two that are alike. */
function short(text: string): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let n = 0; n < text.length; n++) {
    const unit = text.charCodeAt(n);
    a = Math.imul(a ^ unit, 2654435761);
    b = Math.imul(b ^ unit, 1597334677);
    a ^= b >>> 13;
    b ^= a >>> 16;
  }
  return [a >>> 0, b >>> 0, text.length].map((part) => part.toString(36)).join("-");
}

/** Of what a review would see: the words, and in stages 5 to 8 also the drawing, without places, ids' order, colours and selection. */
export function printOf(stage: number, text: string, design: Design): string {
  return short(JSON.stringify([text.trim(), isWritten(stage) ? "" : drawingOf(design)]));
}

/** Of what a comparison would see: the words of all nine stages, and the drawing. */
export function printOfAll(texts: readonly string[], design: Design): string {
  return short(JSON.stringify([texts.map((text) => text.trim()), drawingOf(design)]));
}

/** `print` is of the answer as it is now, and `isBare` says that nothing is drawn that Claude would be told of. */
export function stateOf({ text, ready, solved, judged }: Pick<Answer, "text" | "ready" | "solved" | "judged">, isBare: boolean, print: string, stage: number): StageState {
  // Also without a verdict: Claude can forget it, and the review is there.
  if (judged !== null && judged === print) return { name: "submitted", ready };
  // With nothing there is nothing that a mark could be about.
  if (!text.trim() && (isWritten(stage) || isBare)) return { name: "empty", ready: null };
  if (ready !== null || judged !== null) return { name: "changed", ready };
  return { name: solved ? "solved" : "own", ready };
}

/**
 * The mark of a stage, beside its verdict. Of an attempt from before BOB kept prints nobody knows whether it has changed. Only the open one
 * says that it has: stages 5 to 8 share one drawing, and what was drawn for one of them would mark the others.
 */
export function markOf({ name }: StageState, judged: string | null, isOpen: boolean): string {
  if (name === "solved") return "Solved";
  if (name === "submitted") return "Submitted";
  if (name !== "changed" || judged === null) return "";
  return isOpen ? "Submitted, changed since" : "Submitted";
}

/** The small way to a solution that stands beside the buttons: to BOB's, or to another one for whoever has that. */
export function wayOf({ name }: StageState, isSolved: boolean): "answer" | "another" | null {
  if (name === "empty" || name === "own") return null;
  return isSolved ? "another" : "answer";
}

export type Press = "solve" | "teach" | "submit" | "next" | "finish" | "result";

/** The buttons for a stage, from left to right. */
export function pressesOf({ name }: StageState, stage: number, isFinished: boolean): readonly Press[] {
  const isLast = stage === STAGES.length;
  const first: Press = name === "empty" || name === "own" ? "solve" : "teach";
  const then: readonly Press[] = name !== "submitted" ? ["submit"] : isLast ? [] : ["next"];
  return [first, ...then, ...(isLast ? [isFinished ? "result" : "finish"] as const : [])];
}
