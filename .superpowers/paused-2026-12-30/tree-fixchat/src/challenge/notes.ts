// The notes of the written stages on the canvas: what one says, where it goes, and which results still want one. No Excalidraw in
// here; src/canvas/notes.ts puts them on the board.
import type { ChatMessage } from "../api/types.ts";
import { first, type Box, type Point } from "../pieces/bob.ts";
import { STAGES, isWritten } from "./stages.ts";

/** So wide that one shows whole between the palette and the chat, in a window of 1320 pixels with the document open. */
export const NOTE = { width: 380, font: 16, gap: 24 } as const;
/** The most of an answer that a note has. All of it stands in the document. */
const LINES = 8;
const LETTERS = 400;
const CUT = "...";
/** The last line of a note that leaves something out. A press on it opens the document at the stage: src/canvas/NoteMore.tsx. */
export const MORE = "more";

/** The words of a stage's note: the stage, and below it the beginning of the answer. "" where nothing is written: then there is no note. */
export function noteText(stage: number, answer: string): string {
  // Excalidraw would rewrite tabs, ends of lines and loose accents, and the note would seem to have other words than these.
  const all = answer.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\t/g, " ").split("\n").map((line) => line.trimEnd()).filter(Boolean);
  if (all.length === 0) return "";
  const lines = all.slice(0, LINES).join("\n");
  const isWhole = all.length <= LINES && first(lines, LETTERS) === lines;
  const said = isWhole ? lines : `${beginning(all)}\n${MORE}`;
  return `Stage ${stage}: ${STAGES[stage - 1] ?? ""}\n${said}`;
}

const sentences = new Intl.Segmenter("en", { granularity: "sentence" });
/** With one of these at its end a piece of text is no whole sentence: the segmenter takes the point for its end. */
const SHORT = /(?:^|[^\p{L}\p{N}])(?:e\.g|i\.e|approx|vs|(?:\p{L}\.)+\p{L})\.\s*$/iu;
/** This one can end a sentence, unless what follows goes on with a small letter or a number. */
const ETC = /(?:^|[^\p{L}\p{N}])etc\.\s*$/iu;
const isEnd = (text: string, after: string): boolean =>
  /[.!?\u2026\u3002\uff01\uff1f]["')\]\u201d\u2019]*\s*$/u.test(text) && !SHORT.test(text) && !(ETC.test(text) && /^[\p{Ll}\p{N}]/u.test(after));
/** The whole sentences at the beginning of a line, in at most so many letters. "" for none, and where they say nothing, like the number of a point. */
function wholeIn(line: string, most: number): string {
  let [kept, read] = ["", ""];
  for (const { segment } of sentences.segment(line)) {
    read += segment;
    if (first(read.trimEnd(), most) !== read.trimEnd()) break;
    if (isEnd(read, line.slice(read.length))) kept = read;
  }
  return /\p{L}{2}/u.test(kept) ? kept.trimEnd() : "";
}
/** The beginning of a long answer: its whole points, and of one that is too long the whole sentences. A line is left for `MORE`. */
function beginning(all: readonly string[]): string {
  const kept: string[] = [];
  let left = LETTERS;
  for (const line of all.slice(0, LINES - 1)) {
    const isWhole = first(line, left) === line;
    const said = isWhole ? line : wholeIn(line, left);
    if (said) kept.push(said);
    if (!isWhole) break;
    // With the end of the line.
    left -= [...line].length + 1;
    if (left <= 0) break;
  }
  // A title without what it is the title of.
  while (kept.at(-1)?.endsWith(":")) kept.pop();
  if (kept.length > 0) return kept.join("\n");
  // One sentence that is longer than a note, with its title when it has one. It ends at a word, unless it is all one.
  const lines = all.slice(0, LINES - 1).join("\n");
  const cut = first(lines, LETTERS - CUT.length);
  const isInWord = /\S/.test(lines.charAt(cut.length));
  return `${((isInWord && /^.*\S(?=\s+\S*$)/su.exec(cut)?.[0]) || cut).trimEnd()}${CUT}`;
}

type Place = Omit<Box, "id">;
/** A note on the board, by its stage. */
export type Noted = Box & { stage: number };

/** Whether two boxes lie less than this far apart. */
const isWithin = (off: number, a: Place, b: Place): boolean => a.x < b.x + b.width + off && b.x < a.x + a.width + off && a.y < b.y + b.height + off && b.y < a.y + a.height + off;

/**
 * Where a new note goes: into the column of the notes left of the drawing, by its number, and else at the top of a new column there.
 * `others` is everything that is no note. A note that stands in or behind the drawing is no part of the column. `start` is for a board
 * with nothing on it. The notes that come after it may have to make room: `madeRoom`.
 */
export function placeOf(stage: number, others: readonly Box[], notes: readonly Noted[], height = 0, start: Point = [0, 0]): Point {
  const edge = Math.min(...others.map((each) => each.x));
  const column = notes.filter((note) => note.stage !== stage && note.x + note.width <= edge).sort((a, b) => a.stage - b.stage);
  const before = column.filter((note) => note.stage < stage).at(-1);
  const after = column.find((note) => note.stage > stage);
  const { width, gap } = NOTE;
  const beside = edge - gap - width;

  const x = Math.min((before ?? after)?.x ?? (others.length ? beside : start[0]), beside);
  const isUp = !before && after !== undefined;
  let y = before ? before.y + before.height + gap : after ? after.y - gap - height : others.length ? Math.min(...others.map((each) => each.y)) : start[1];
  // Those after it go down for it. Past any other note it goes on itself. Nothing that is drawn lies so far to the left.
  const fixed = notes.filter((note) => note.stage !== stage && (note.stage < stage || !column.includes(note)));
  const met = () => fixed.filter((each) => isWithin(0, each, { x, y, width, height }));
  // Each turn takes it past at least one of them for good.
  for (let over = met(); over.length > 0; over = met()) {
    y = isUp ? Math.min(...over.map((each) => each.y)) - gap - height : Math.max(...over.map((each) => each.y + each.height)) + gap;
  }
  return [x, y];
}

/**
 * How far down the other notes go to make room for one that is new, or that has become higher: by their ids, and only those that it
 * would come too near to. `was` is its box before, null for a new one that is not among `notes`. What the learner drew never moves: a note goes past it.
 */
export function madeRoom(now: Noted, was: Place | null, others: readonly Box[], notes: readonly Noted[]): Map<string, number> {
  const shifts = new Map<string, number>();
  const done: { now: Place; was: Place | null }[] = [{ now, was }];
  for (const note of [...notes].sort((a, b) => a.y - b.y)) {
    /** Two that the learner has put that near to each other stay so. */
    const isNew = (off: number, each: (typeof done)[number], at: Place) => isWithin(off, each.now, at) && !(each.was && isWithin(off, each.was, note));
    let at: Place = note;
    const met = () => [
      ...done.filter((each) => isNew(NOTE.gap, each, at) || isNew(0, each, at)).map((each) => each.now),
      ...(at === note ? [] : others.filter((each) => isWithin(0, each, at))),
    ];
    for (let over = met(); over.length > 0; over = met()) {
      const y = Math.max(...over.map((each) => each.y + each.height)) + NOTE.gap;
      if (y <= at.y) break;
      at = { ...at, y };
    }
    if (at !== note) shifts.set(note.id, at.y - note.y);
    done.push({ now: at, was: note });
  }
  return shifts;
}

/** A result that wants a note. `id` is the message that says it. */
export type Result = { id: string; stage: number };
/** The reviews of written stages that came to their end, also those in which Claude does not say whether the stage is ready. */
const results = (messages: readonly ChatMessage[]): Result[] =>
  messages.flatMap(({ id, role, aim, stage, ended }) => (role === "claude" && aim === "review" && ended === "whole" && stage !== null && isWritten(stage) ? [{ id, stage }] : []));
/**
 * The results that came after the one that was noted last, in their order. All of them when that one is not among them: the chat was
 * cleared since. None when nothing is remembered (`null`): on a board from before there were notes BOB draws nothing by itself.
 */
export function unnoted(messages: readonly ChatMessage[], last: string | null): Result[] {
  if (last === null) return [];
  const all = results(messages);
  return all.slice(all.findIndex(({ id }) => id === last) + 1);
}
/** What a board remembers when it is opened for the first time: its newest result, as if that had its note. "" when it has none yet. */
export const newest = (messages: readonly ChatMessage[]): string => results(messages).at(-1)?.id ?? "";

const STORE = "bob.noted";
/** By board: for as long as BOB runs, also where the device keeps nothing. */
const noted = new Map<string, string>();
function kept(): Record<string, unknown> {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(STORE) ?? "{}");
    return typeof all === "object" && all !== null && !Array.isArray(all) ? (all as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
/** The result that was noted last on each board, by its message. Kept on the device. */
export const lastNoted = {
  get(board: string): string | null {
    const id = noted.get(board) ?? kept()[board];
    return typeof id === "string" ? id : null;
  },
  set(board: string, id: string): void {
    noted.set(board, id);
    try {
      // Read again: another board can have been kept since.
      localStorage.setItem(STORE, JSON.stringify({ ...kept(), [board]: id }));
    } catch {
      // It holds until BOB is closed.
    }
  },
};
