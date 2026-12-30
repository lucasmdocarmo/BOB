// The notes of the written stages on the board. A note is Excalidraw's own box with words in it, which the learner may move, colour,
// write in and erase like any other. src/challenge/notes.ts says what is in one, and where it goes.
import { NOTE, madeRoom, placeOf, type Noted } from "../challenge/notes.ts";
import { boxOf, isPlaced, noteOf, stamp, withoutNotes, type Box, type Point, type Shown } from "../pieces/bob.ts";
import { STYLES } from "../pieces/style.ts";
import { newElementWith } from "./editor.ts";
import { holdersOf, make, type Element, type Elements } from "./elements.ts";
import { movedBy } from "./moving.ts";
import { groupAt } from "./resizing.ts";

type Text = Extract<Element, { type: "text" }>;
type Wording = Partial<Pick<Text, "fontSize" | "fontFamily" | "textAlign" | "verticalAlign" | "strokeColor">>;

/** A line that can be seen on a dark board and on a light one, and so thin a tint that the board's own ink is read on both. */
const COLOURS = { strokeColor: "#9a7420", backgroundColor: "#d9a62e1f" } as const;

/** These words in a box of this width, as Excalidraw breaks and measures them. The box is as high as they need, and at least `height`. */
function worded(words: string, { width }: { width: number }, how: Wording, height: number): { box: Element; text: Text } {
  const made = make([{ id: "note", type: "rectangle", x: 0, y: 0, width, height, label: { ...how, text: words } }]);
  const [box, text] = [made.find((e) => e.id === "note"), made.find((e): e is Text => e.type === "text")];
  if (!box || !text) throw new Error("Excalidraw has not made the words of a note.");
  return { box, text };
}

const liveNotes = (all: Elements): Elements => all.filter((e) => !e.isDeleted && noteOf(e) !== undefined);
const wordsIn = (all: Elements, note: Element): Text | undefined => all.find((e): e is Text => e.type === "text" && !e.isDeleted && e.containerId === note.id);

/** The notes, and all else that has a place. An arrow at a note goes with the notes: it would hide where the drawing begins. */
function placesOn(all: Elements): { notes: Noted[]; others: Box[] } {
  const live = all.filter((e) => !e.isDeleted);
  const at = (e: Element): Box => ({ id: e.id, ...boxOf(e) });
  const notes = liveNotes(live).map((e) => ({ ...at(e), stage: noteOf(e)! }));
  const ids = new Set(notes.map(({ id }) => id));
  const others = withoutNotes(live).filter((e) => !(e.type === "arrow" && holdersOf(e).some((id) => ids.has(id)))).map(at);
  return { notes: notes.filter(isPlaced), others: others.filter(isPlaced) };
}

/** `all` with room made for this note, whose box was another one, or none, before. */
function withRoom(all: Elements, now: Noted, was: Omit<Box, "id"> | null): Elements {
  const { notes, others } = placesOn(all);
  const down = madeRoom(now, was, others, notes);
  if (down.size === 0) return all;
  const shifts = new Map<string, Point>();
  for (const e of all) {
    const by = down.get(e.id) ?? (e.type === "text" ? down.get(e.containerId ?? "") : undefined);
    if (by !== undefined) shifts.set(e.id, [0, by]);
  }
  return movedBy(shifts, all);
}

const howIn = ({ fontSize = NOTE.font, fontFamily = STYLES.drawn.fontFamily, textAlign = "left", verticalAlign = "top" }: Wording = {}): Wording => ({ fontSize, fontFamily, textAlign, verticalAlign });
/** Whether a note is as high as its words. If not, the learner has made it higher. */
function isFit(all: Elements, note: Element): boolean {
  const old = wordsIn(all, note);
  return old === undefined || note.height <= worded(old.originalText, note, howIn(old), 1).box.height + 1;
}

/** `all` with these words in a note that is there. Its place, its width and its colours stay, and its height too if it was not `fit` to the words before. */
function reworded(all: Elements, note: Element, words: string, ink: string, fit = isFit(all, note)): Elements {
  const old = wordsIn(all, note);
  const how = howIn(old);
  const needs = worded(words, note, how, 1).box.height;
  const height = fit ? needs : Math.max(note.height, needs);
  const { text } = worded(words, note, how, height);
  const place = { x: note.x + text.x, y: note.y + text.y, width: text.width, height: text.height };
  const said = { text: text.text, originalText: text.originalText, ...place };

  const { x, y, width } = note;
  let next = height === note.height ? all : groupAt({ x, y, width, height }, note, all);
  if (old) next = next.map((e) => (e.id === old.id ? newElementWith(old, said) : e));
  else {
    const id = `${note.id}-${stamp()}`;
    const its = (e: Element) => [...(e.boundElements ?? []).filter((bound) => bound.type !== "text"), { id, type: "text" as const }];
    next = [...next.map((e) => (e.id === note.id ? newElementWith(e, { boundElements: its(e) }) : e)), { ...text, ...place, id, containerId: note.id, groupIds: note.groupIds, angle: note.angle, strokeColor: ink }];
  }
  return height > note.height ? withRoom(next, { ...note, height, stage: noteOf(note)! }, boxOf(note)) : next;
}

/**
 * `all` with this stage's note saying these words. Null when it says them already: nothing is to be done then. `start` is the place on
 * a board with nothing on it.
 */
export function noted(all: Elements, stage: number, words: string, { shown, ink, start }: { shown: Shown; ink: string; start: Point }): Elements | null {
  const [note] = all.filter((e) => !e.isDeleted && noteOf(e) === stage);
  if (note) return wordsIn(all, note)?.originalText === words ? null : reworded(all, note, words, ink);

  const { roughness, fontFamily } = STYLES[shown];
  const how = { fontSize: NOTE.font, fontFamily, textAlign: "left", verticalAlign: "top", strokeColor: ink };
  const { height } = worded(words, NOTE, how as Wording, 1).box;
  const { notes, others } = placesOn(all);
  const [x, y] = placeOf(stage, others, notes, height, start);
  const id = `note-${stamp()}`;
  const made = make([{ id, type: "rectangle", x, y, width: NOTE.width, height, ...COLOURS, fillStyle: "solid", strokeWidth: 1, strokeStyle: "solid", roughness, roundness: null, customData: { bob: { role: "note", stage } }, label: { ...how, text: words } }]);
  return [...withRoom(all, { id, stage, x, y, width: NOTE.width, height }, null), ...made];
}

/** `all` with the words of each note broken anew: the board has taken other letters, and they are wider or narrower than those in `was`. */
export const refitted = (was: Elements, all: Elements): Elements =>
  liveNotes(was).reduce((next, before) => {
    const note = next.find((e) => e.id === before.id && !e.isDeleted);
    const words = note && wordsIn(next, note);
    return words ? reworded(next, note, words.originalText, words.strokeColor, isFit(was, before)) : next;
  }, all);
