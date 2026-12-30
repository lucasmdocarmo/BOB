// The lesson's design on the learner's board: what of it is there, what a stage adds to it, and where that goes. It is there once,
// whatever stages were put on the board, and grows with them. Nothing is drawn here.
import { bobOf, boxOf, drawnPoints, enclosing, isPlaced, roleOf, withoutNotes, type Box, type El, type Point } from "./bob.ts";
import { around } from "./group.ts";
import { figureOf } from "./piece.ts";
import type { Step } from "./propose.ts";
import { pairOf } from "./proposed.ts";
import { isAltered, leftIn, mooredIn, movedBy, type Left, type Moored } from "./touched.ts";
import { runsThrough } from "./ways.ts";

type Place = Omit<Box, "id">;
type Add = Extract<Step, { do: "add" }>;
type Connect = Extract<Step, { do: "connect" }>;
/** The drawing that the lesson has for a stage, for an empty board. No steps for a stage without one. */
export type Drawings = (stage: number) => readonly Step[];

/**
 * What the lesson drew says so beside BOB's own mark, so that for every other rule it is a thing like any other. `is` is the key of
 * the piece, or both keys of an arrow, or FRAME. `says` are the words that the lesson gave it: with others on it the learner has
 * changed them. `stages` are those whose answer the learner has put on the board while this piece was in it. `of` is the element
 * itself: a copy has the mark too, and is the learner's own. `left` is how the lesson has left a piece or an arrow, and `moored` where
 * its frame was: src/pieces/touched.ts.
 */
export type LessonMark = { of: string; is: string; says: string; stages?: number[]; left?: Left; moored?: Moored };
export const FRAME = "";

export function lessonMark(e: El): LessonMark | undefined {
  const mark = e.customData?.lesson as Partial<LessonMark> | null | undefined;
  if (typeof mark !== "object" || mark === null || mark.of !== e.id || typeof mark.is !== "string") return undefined;
  const stages = Array.isArray(mark.stages) ? mark.stages.filter(Number.isInteger) : [];
  const [left, moored] = [leftIn(mark.left), mooredIn(mark.moored)];
  return { of: e.id, is: mark.is, says: typeof mark.says === "string" ? mark.says : "", stages, ...(left && { left }), ...(moored && { moored }) };
}

/** All words of a piece: its name, and its list a line each. */
const wordsOf = (label: string, details: readonly string[] = []): string => [label, ...details].join("\n");
/** What a piece or an arrow says now. */
export function saysNow(e: El, all: readonly El[]): string {
  const bob = bobOf(e);
  if (bob?.role === "body") return wordsOf(bob.label, bob.details);
  return all.filter((text) => !text.isDeleted && text.type === "text" && text.containerId === e.id).map((text) => text.originalText ?? text.text ?? "").join("\n");
}

/** What is left of the design on this board: its pieces by their keys, its arrows by the keys of both ends, and its frame. */
type There = { pieces: Map<string, El>; arrows: Map<string, El>; frame: El | null; /** The last stage that is in it, 0 for none. */ last: number };
export function thereOn(all: readonly El[]): There {
  const there: There = { pieces: new Map(), arrows: new Map(), frame: null, last: 0 };
  for (const e of all) {
    const mark = e.isDeleted ? undefined : lessonMark(e);
    if (!mark) continue;
    if (e.type === "arrow") there.arrows.set(mark.is, e);
    else if (roleOf(e) === "group") there.frame = e;
    else if (roleOf(e) === "body") {
      there.pieces.set(mark.is, e);
      there.last = Math.max(there.last, ...(mark.stages ?? []));
    }
  }
  return there;
}

/** Whether the learner has put the answer of this stage on the board, and something of it is left. */
export const isPutOn = (stage: number, all: readonly El[]): boolean => [...thereOn(all).pieces.values()].some((e) => lessonMark(e)?.stages?.includes(stage));

/** Whether there is something of the learner's own on the board, to set the design apart from. The notes are none, nor is an arrow between its pieces. */
export function hasOthers(all: readonly El[]): boolean {
  const live = withoutNotes(all.filter((e) => !e.isDeleted));
  const own = new Set(live.filter(lessonMark).map((e) => e.id));
  return live.some((e) => {
    const role = roleOf(e);
    if (own.has(e.id) || (role !== undefined && role !== "body" && role !== "group" && role !== "shape")) return false;
    if (e.type === "text" && e.containerId) return false;
    return !(e.type === "arrow" && [e.startBinding, e.endBinding].some((end) => own.has(end?.elementId ?? "")));
  });
}

const nameOf = (step: Step): string => (step.do === "add" ? step.key : step.do === "connect" ? pairOf(step) : "");

/**
 * What of the design this stage wants to see on the board. After a later one that is only what the later one has kept, with its words:
 * it has put something better in the place of the rest, and an earlier chapter brings nothing back.
 */
export function wantedAt(stage: number, drawings: Drawings, last: number): readonly Step[] {
  const own = drawings(stage);
  if (last <= stage) return own;
  const names = new Set(own.map(nameOf));
  return drawings(last).filter((step) => names.has(nameOf(step)));
}

/** Whether an arrow or a piece still looks and lies as the lesson has left it. */
export const isUntouched = (e: El, all: readonly El[]): boolean => !isAltered(e, lessonMark(e)?.left, all.filter((each) => !each.isDeleted), driftOf(thereOn(all)));

/** Whether an arrow leads from the one to the other already, whoever drew it. */
const isJoined = (from: string, to: string, all: readonly El[]): boolean =>
  all.some((e) => {
    if (e.isDeleted || e.type !== "arrow") return false;
    const [start, end] = [e.startBinding?.elementId, e.endBinding?.elementId];
    // An arrow that says nothing of its heads has one at its end, as Excalidraw opens it.
    return (start === from && end === to && e.endArrowhead !== null) || (start === to && end === from && (e.startArrowhead ?? null) !== null);
  });

/** How far the learner has moved the whole design since it came. */
export function driftOf({ frame, pieces }: Pick<There, "frame" | "pieces">): Point {
  return movedBy(frame && { e: frame, moored: lessonMark(frame)?.moored }, [...pieces.values()].map((e) => ({ e, left: lessonMark(e)?.left })));
}

/**
 * What the lesson has drawn and this drawing of a later chapter has no more, by the ids of its bodies and arrows. What the learner
 * has touched stays: moved, renamed, recoloured, put into a group of theirs, or joined to something else. That an arrow has followed
 * its piece does not count, nor that it lost an end with a piece that was taken away. A piece also stays while an arrow that stays
 * hangs on it.
 */
function replacedBy(own: readonly Step[], all: readonly El[]): string[] {
  const there = thereOn(all);
  const by = driftOf(there);
  const live = all.filter((e) => !e.isDeleted);
  const ids = new Set(live.map((e) => e.id));
  const names = new Set(own.map(nameOf));
  /** A group that the learner has drawn: not one around the whole design. */
  const groups = live.filter((e) => roleOf(e) === "group" && !lessonMark(e) && !(there.frame && isAround(boxOf(e), boxOf(there.frame)))).map(boxOf);
  const isLeft = (e: El, { is, says, left }: LessonMark): boolean => {
    if (says !== saysNow(e, live) || isAltered(e, left, live, by)) return false;
    if (e.type !== "arrow") return !groups.some((group) => isAround(group, boxOf(e)));
    const ends = [e.startBinding?.elementId, e.endBinding?.elementId];
    return is.split(" ").every((key, n) => (there.pieces.has(key) ? there.pieces.get(key)!.id === ends[n] : !ids.has(ends[n] ?? "")));
  };
  const goes = (e: El): boolean => {
    const mark = lessonMark(e);
    return mark !== undefined && !names.has(mark.is) && isLeft(e, mark);
  };
  const arrows = live.filter((e) => e.type === "arrow");
  const going = new Set(arrows.filter(goes).map((e) => e.id));
  const held = new Set(arrows.filter((e) => !going.has(e.id)).flatMap((e) => [e.startBinding?.elementId, e.endBinding?.elementId]));
  return [...going, ...live.filter((e) => roleOf(e) === "body" && !held.has(e.id) && goes(e)).map((e) => e.id)];
}

/**
 * The steps from this board to one that has the answer of the stage. First goes what this stage has no more, unless a later one is
 * there. Then come the pieces and arrows that are not there, and other words where the lesson has some by now and the learner has not
 * changed those that it gave. The ends of an arrow are the elements that are there, or the keys of new pieces. The new pieces have no
 * place on this board yet.
 */
export function missingAt(stage: number, drawings: Drawings, all: readonly El[]): Step[] {
  const { pieces, arrows, last } = thereOn(all);
  const live = all.filter((e) => !e.isDeleted);
  /** Whether the words on it are those that the lesson gave it, and it has others now. */
  const isOutdated = (e: El, says: string): boolean => {
    const given = lessonMark(e)!.says;
    return given !== says && given === saysNow(e, live);
  };
  const idOf = (key: string): string => pieces.get(key)?.id ?? key;
  const ids = new Set(live.map((e) => e.id));
  /** Whether an arrow is what was left over when the learner took a piece away at one of its ends: it leads nowhere there. */
  const isLeft = ({ from, to }: Connect, { startBinding, endBinding }: El): boolean =>
    ([[from, startBinding], [to, endBinding]] as const).some(([key, end]) => !pieces.has(key) && !ids.has(end?.elementId ?? ""));
  const own = drawings(stage);
  const replaced = stage < last || own.length === 0 ? [] : replacedBy(own, live).map((element, n): Step => ({ do: "remove", element, by: own.length + n }));
  const missing = wantedAt(stage, drawings, last).flatMap((step, by): Step[] => {
    if (step.do === "add") {
      const e = pieces.get(step.key);
      if (!e) return [{ ...step, by }];
      return isOutdated(e, wordsOf(step.label, step.details)) ? [{ do: "change", element: e.id, to: { label: step.label, details: step.details ?? [] }, words: step.label, by }] : [];
    }
    if (step.do !== "connect") return [];
    const arrow = arrows.get(pairOf(step));
    if (arrow && isLeft(step, arrow)) {
      // A new one takes its place, and says what this one does.
      const label = isOutdated(arrow, step.label) ? step.label : saysNow(arrow, live);
      return [{ do: "remove", element: arrow.id, by }, { ...step, label, from: idOf(step.from), to: idOf(step.to), by }];
    }
    if (arrow) return isOutdated(arrow, step.label) ? [{ do: "change", element: arrow.id, to: { label: step.label }, words: step.label, by }] : [];
    const [from, to] = [idOf(step.from), idOf(step.to)];
    return isJoined(from, to, live) ? [] : [{ ...step, from, to, by }];
  });
  return [...replaced, ...missing];
}

// --- Where the new pieces go ---------------------------------------------------------------------------------------------

/** How far a piece reaches from the middle of its figure. */
export type Reach = { side: number; above: number; below: number };
const covering = ([x, y]: Point, { side, above, below }: Reach): Place => ({ x: x - side, y: y - above, width: 2 * side, height: above + below });
const middleOf = ({ x, y, width, height }: Place): Point => [x + width / 2, y + height / 2];
const isSame = (a: Place, b: Place): boolean => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
const meets = (a: Place, b: Place, off = 0): boolean => a.x < b.x + b.width + off && b.x < a.x + a.width + off && a.y < b.y + b.height + off && b.y < a.y + a.height + off;
export const isAround = (outer: Place, { x, y, width, height }: Place): boolean => x >= outer.x && y >= outer.y && x + width <= outer.x + outer.width && y + height <= outer.y + outer.height;

/** So much stays free between a new piece and what is there. In a lesson it is 16 at the least, and the letters differ a little. */
const FREE = 12;
/** So much is left where a piece does not lie as in the lesson, if there is such a place: its arrows need the room. */
const ROOMY = 44;
/** The same beside a line, and beside words on one. */
const FREE_OF_LINES = 6;
/** So far from the frame everything stays that is not in it. */
const CLEAR = 16;

/** The places around a point, the nearest first, and of two that are equally near that to the right or below. */
const PACE = 20;
const FARTHEST = 80;
let places: Point[] | null = null;
function near(): Point[] {
  if (places) return places;
  const all: Point[] = [];
  for (let i = -FARTHEST; i <= FARTHEST; i++) for (let j = -FARTHEST; j <= FARTHEST; j++) all.push([i * PACE, j * PACE]);
  return (places = all.sort((a, b) => Math.hypot(...a) - Math.hypot(...b) || b[0] + b[1] - a[0] - a[1]));
}

/** What on a board a new piece must not lie on, and what must stay out of the frame. */
function takenOn(all: readonly El[], frame: Place | null) {
  const live = all.filter((e) => !e.isDeleted);
  const arrows = new Set(live.filter((e) => e.type === "arrow").map((e) => e.id));
  const [boxes, words, lines, outside]: [Place[], Place[], (readonly Point[])[], Place[]] = [[], [], [], []];
  for (const e of live) {
    const role = roleOf(e);
    const box = boxOf(e);
    // The parts of a piece lie in its body, and those of a group in its rectangle.
    if (!isPlaced(box) || (role !== undefined && role !== "body" && role !== "group" && role !== "shape")) continue;
    if (e.type === "text" && e.containerId) {
      if (arrows.has(e.containerId)) words.push(box);
      continue;
    }
    if (e.points?.length && e.type !== "freedraw") {
      lines.push(drawnPoints({ ...e, points: e.points }));
      continue;
    }
    // The frame itself, and a group that the learner has drawn around it.
    if (role === "group" && frame && isAround(box, frame)) continue;
    boxes.push(box);
    if (!lessonMark(e) && !(frame && meets(box, frame))) outside.push(box);
  }
  return { boxes, words, lines, outside };
}

/** The frame with room for these too. */
export const grownAround = (frame: Place | null, boxes: readonly Place[]): Place => (boxes.length === 0 && frame ? frame : enclosing([...(frame ? [frame] : []), around(boxes)]));
/** Whether something that is not in the frame would be in it, or right beside it, once it is as large as this. */
export const isFrameFree = (next: Place, all: readonly El[], frame: Place | null): boolean => !takenOn(all, frame).outside.some((box) => meets(next, box, CLEAR));

/** By how much most pieces lie elsewhere than in the lesson: the learner can have moved some of them, or the whole design. */
function shiftOf(pieces: ReadonlyMap<string, El>, wanted: readonly Step[]): Point | null {
  const found: { by: Point; times: number }[] = [];
  for (const step of wanted) {
    const e = step.do === "add" ? pieces.get(step.key) : undefined;
    if (step.do !== "add" || !e) continue;
    const { x, y, width, height } = figureOf(e);
    const by: Point = [x + width / 2 - step.x, y + height / 2 - step.y];
    if (!by.every(Number.isFinite)) continue;
    const same = found.find((each) => Math.hypot(each.by[0] - by[0], each.by[1] - by[1]) < 2);
    if (same) same.times += 1;
    else found.push({ by, times: 1 });
  }
  const most = Math.max(...found.map(({ times }) => times));
  return found.find(({ times }) => times === most)?.by ?? null;
}

/**
 * The steps with a place for each new piece: where the lesson has it beside the others, or as near to that as there is room. It lies
 * on nothing there, and the frame can grow around it without anything else coming into it, while there is such a place at all.
 */
export function placedIn(steps: readonly Step[], wanted: readonly Step[], all: readonly El[], frame: Place | null, reach: (step: Add) => Reach): Step[] {
  const adds = steps.filter((step) => step.do === "add");
  if (adds.length === 0) return [...steps];
  const { pieces } = thereOn(all);
  const shift = shiftOf(pieces, wanted) ?? cornerOf(adds, frame, reach);
  const going = new Set(steps.flatMap((step) => (step.do === "remove" ? [step.element] : [])));
  const taken = takenOn(all.filter((e) => !going.has(e.id) && !going.has(e.containerId ?? "")), frame);
  let now = frame;
  const at = new Map<string, Point>();
  const isFree = (box: Place, off = FREE): boolean => !taken.boxes.some((each) => meets(box, each, off)) && !taken.words.some((each) => meets(box, each, FREE_OF_LINES)) && !taken.lines.some((line) => runsThrough(line, box, FREE_OF_LINES));
  const fitsIn = (box: Place): boolean => {
    const next = grownAround(now, [box]);
    return !taken.outside.some((each) => meets(next, each, CLEAR));
  };
  /** The boxes of the pieces that are there, by their ids, and of the new ones by their keys. */
  const boxes = new Map([...pieces.values()].map((e) => [e.id, boxOf(e)]));
  /** Whether nothing stands between this box and the pieces that its arrows join it to. */
  const isInSight = (box: Place, key: string): boolean =>
    steps.every((step) => {
      if (step.do !== "connect" || (step.from !== key && step.to !== key)) return true;
      const other = boxes.get(step.from === key ? step.to : step.from);
      return !other || !taken.boxes.some((each) => !isSame(each, other) && runsThrough([middleOf(box), middleOf(other)], each));
    });
  const take = (step: Add, point: Point): void => {
    const box = covering(point, reach(step));
    at.set(step.key, point);
    taken.boxes.push(box);
    boxes.set(step.key, box);
    now = grownAround(now, [box]);
  };
  const homeOf = (step: Add): Point => [step.x + shift[0], step.y + shift[1]];
  // Those that can lie where the lesson has them come first, so that no other takes their place.
  for (const step of adds) {
    const box = covering(homeOf(step), reach(step));
    if (isFree(box) && fitsIn(box)) take(step, homeOf(step));
  }
  for (const step of adds) {
    if (at.has(step.key)) continue;
    const [x, y] = homeOf(step);
    const size = reach(step);
    const free = near().map(([dx, dy]): Point => [x + dx, y + dy]);
    const inFrame = (off: number) => free.find((each) => fitsIn(covering(each, size)) && isFree(covering(each, size), off));
    const inSight = free.find((each) => fitsIn(covering(each, size)) && isFree(covering(each, size), ROOMY) && isInSight(covering(each, size), step.key));
    const place = inSight ?? inFrame(ROOMY) ?? inFrame(FREE) ?? free.find((each) => isFree(covering(each, size)));
    if (place) {
      take(step, place);
      continue;
    }
    // A board that is full all around: right of everything there is.
    const all = enclosing(taken.boxes);
    take(step, [all.x + all.width + CLEAR + size.side, y]);
  }
  return steps.map((step) => (step.do === "add" ? { ...step, x: at.get(step.key)![0], y: at.get(step.key)![1] } : step));
}
/** An empty frame is filled from its corner. */
function cornerOf(adds: readonly Add[], frame: Place | null, reach: (step: Add) => Reach): Point {
  if (!frame) return [0, 0];
  const inner = around([enclosing(adds.map((step) => covering([step.x, step.y], reach(step))))]);
  return [frame.x - inner.x, frame.y - inner.y];
}

/** The keys of the ends of an arrow, by the bodies that it joins. Undefined when one of them is no piece of the lesson. */
export function pairBetween(arrow: El, keys: ReadonlyMap<string, string>): string | undefined {
  const [from, to] = [arrow.startBinding, arrow.endBinding].map((end) => keys.get(end?.elementId ?? ""));
  return from === undefined || to === undefined ? undefined : pairOf({ from, to } satisfies Pick<Connect, "from" | "to">);
}
