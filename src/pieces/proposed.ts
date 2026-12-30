// How the steps of a proposal show on the board before they are applied, and what goes along with a thing that one of them takes
// away. Nothing is drawn here.
import { bobOf, drawnPoints, boxOf, enclosing, isPlaced, roleOf, type Body, type Box, type El, type Group, type Point, type Shown } from "./bob.ts";
import { entry } from "../catalogue/catalogue.ts";
import { drawnOn } from "./design.ts";
import { followed, onMiddle } from "./follow.ts";
import { changed } from "./marks.ts";
import { partsOf, together } from "./nesting.ts";
import { figureOf, type Measure } from "./piece.ts";
import { covering, looksFor, sizedAs, sizedBy, type Step } from "./propose.ts";
import { thingsOn, type Port, type Thing } from "./reach.ts";
import { isOwn } from "./select.ts";
import { STYLES, styleOf } from "./style.ts";
import { over, wordsAlong, type Over } from "./ways.ts";

type Place = Omit<Box, "id">;
type Add = Extract<Step, { do: "add" }>;
type Connect = Extract<Step, { do: "connect" }>;

/**
 * A mark on the board, in the board's own measure. `id` is the element or the `key` that it is about, and of a connection both:
 * `planned` never makes two from the one to the other.
 */
export type Mark =
  | { do: "add"; id: string; entry: string; label: string; shown?: Shown; box: Place }
  /** `way` is where its arrow will run, from corner to corner. Its words will stand on the middle of that. */
  | { do: "connect"; id: string; way: readonly Point[]; label: string }
  /** `way` is where an arrow runs: the box around that would lie over things that stay. */
  | { do: "remove"; id: string; box: Place; way: readonly Point[] | null }
  /** `at` is the middle of its lower edge, or of the words that it has already. All the changes of one thing are one mark. */
  | { do: "change"; id: string; at: Point; words: string[] };

/** A new piece as the body that it will have. */
function bodyFor({ key, entry: id, label, x, y, details }: Add, measure: Measure, shown: Shown): El {
  const looks = { ...looksFor(entry(id) ?? { id, kind: "", generic: null }, label, shown), ...(details && { details }) };
  const bob = { v: 1, role: "body", owner: key, note: "", ...looks };
  return { id: key, type: "rectangle", isDeleted: false, groupIds: [], ...covering([x, y], sizedAs(looks, measure)), customData: { bob } };
}

/** The bodies of the new pieces, by their keys. */
const bodiesOf = (steps: readonly Step[], measure: Measure, shown: Shown) => new Map(steps.flatMap((step) => (step.do === "add" ? [[step.key, bodyFor(step, measure, shown)] as const] : [])));
/**
 * The board as large as it will be: a name makes a piece wider, narrower or higher, and its arrows go along, as the rules have it.
 * A tag and the words on an arrow get another size too.
 */
function resized(steps: readonly Step[], all: readonly El[], measure: Measure): readonly El[] {
  const next = new Map(all.map((e) => [e.id, e]));
  const says = new Map<string, Body | Group>();
  for (const step of steps) {
    const e = step.do === "change" ? next.get(step.element) : undefined;
    if (step.do !== "change" || !e) continue;
    const bob = says.get(e.id) ?? bobOf(e);
    if (bob?.role === "body" || bob?.role === "group") says.set(e.id, changed(bob, step.to) ?? bob);
    if (e.type !== "arrow" || !e.points) continue;
    for (const [id, text] of next) if (text.type === "text" && text.containerId === e.id) next.delete(id);
    const words = wordsAlong(step.to.label ?? "", measure, drawnPoints({ ...e, points: e.points }));
    if (words) next.set(`${e.id} words`, { id: `${e.id} words`, type: "text", isDeleted: false, groupIds: [], containerId: e.id, ...words });
  }
  if (says.size === 0) return [...next.values()];
  const sized = sizedBy(says, measure);
  for (const e of all) {
    const role = roleOf(e);
    if (role !== "tag" && !(role === "body" && says.has(e.id))) continue;
    const to = sized(e);
    const bob = role === "body" && says.get(e.id);
    const side = bob ? figureOf({ ...e, ...to, customData: { bob } }).height : 0;
    const along = bob ? followed(e, to, (e.height * side) / figureOf(e).height, [...next.values()], side) : [];
    for (const { id, set } of [{ id: e.id, set: to }, ...along]) next.set(id, { ...next.get(id)!, ...set });
  }
  return [...next.values()];
}

/** What stands for a connection among the steps: the ids of both its ends. */
export const pairOf = ({ from, to }: Pick<Connect, "from" | "to">): string => `${from} ${to}`;

/** What a mark and the step that it stands for have in common. */
export const keyOf = ({ do: what, id }: Pick<Mark, "do" | "id">): string => `${what} ${id}`;
const markOf = (step: Step): string => keyOf({ do: step.do, id: step.do === "add" ? step.key : step.do === "connect" ? pairOf(step) : step.element });
/** The marks of the changes at these places in the proposal. */
export function marksAt({ steps, marks }: { steps: readonly Step[]; marks: readonly Mark[] }, places: readonly number[]): Mark[] {
  const own = new Set(steps.filter(({ by, also = [] }) => [by, ...also].some((place) => places.includes(place))).map(markOf));
  return marks.filter((mark) => own.has(keyOf(mark)));
}

/** The board with the new pieces on it, without what the steps take away, and in its new sizes. The words on arrows are in its own letters: `measure`. */
export function boardOf(steps: readonly Step[], all: readonly El[], measured: Measure, empty: Shown, come: ReadonlyMap<string, El> = bodiesOf(steps, measured, styleOf(all, empty))): { board: El[]; measure: Measure } {
  const { fontFamily } = STYLES[styleOf(all, empty)];
  const measure: Measure = (words, font, family = fontFamily) => measured(words, font, family);
  const gone = goingWith(steps.flatMap((step) => (step.do === "remove" ? [step.element] : [])), all);
  return { board: [...resized(steps, all.filter((e) => !e.isDeleted && !gone.has(e.id)), measure), ...come.values()], measure };
}

/**
 * How the arrows of the new connections go, by their `pairOf`: worked out one after the other, so that they keep clear of each
 * other too. Both the marks and the arrows go by this, and so the arrows come where the marks were. What the steps take away is
 * not in their way, and what they change has its new size. `isSquare` is whether the pen draws right angles. A way that was chosen
 * before, with all the others, stays.
 */
export function waysOf(steps: readonly Step[], all: readonly El[], measured: Measure, isSquare = true, empty: Shown = "icon", come?: ReadonlyMap<string, El>): Map<string, Over> {
  const found = new Map<string, Over>();
  const wanted = steps.filter((step) => step.do === "connect");
  if (wanted.length === 0) return found;
  const { board, measure } = boardOf(steps, all, measured, empty, come);
  const things = thingsOn(board);
  const thingOf = (id: string): Thing | undefined => things.find(({ parts, holds }) => holds.length > 0 && parts.some((part) => part.id === id));
  for (const step of wanted) {
    const [one, other] = [thingOf(step.from), thingOf(step.to)];
    if (!one || !other) continue;
    const id = pairOf(step);
    const next = step.over ?? over(one, other, things, board, step.label, measure, isSquare);
    found.set(id, next);
    // An arrow without right angles has no place of its own on what holds it.
    const held = ({ id: elementId, fixedPoint }: Port) => ({ elementId, ...(next.isSquare && { fixedPoint }) });
    const plain = { isDeleted: false, groupIds: [], x: 0, y: 0, width: 0, height: 0 };
    board.push({ ...plain, id, type: "arrow", points: next.way, startBinding: held(next.start), endBinding: held(next.end) });
    const words = wordsAlong(step.label, measure, next.way);
    if (words) board.push({ ...plain, id: `${id} words`, type: "text", containerId: id, ...words });
  }
  return found;
}

/** The marks for these steps, in their order. None for a step whose thing is gone, or lies nowhere because it is damaged. */
export function marksOf(steps: readonly Step[], all: readonly El[], measure: Measure, isSquare = true, empty: Shown = "icon"): Mark[] {
  if (steps.length === 0) return [];
  const live = all.filter((e) => !e.isDeleted);
  const byId = new Map(live.map((e) => [e.id, e]));
  const shown = styleOf(all, empty);
  const come = bodiesOf(steps, measure, shown);
  const ways = waysOf(steps, live, measure, isSquare, shown, come);
  const things = new Map<string, Thing>();
  for (const thing of thingsOn(live)) for (const part of thing.parts) things.set(part.id, thing);

  /** Where the words about a change begin, right under what they are about. */
  const under = (e: El): Point => {
    if (e.type === "arrow") {
      const { x, y } = onMiddle({ width: 0, height: 0 }, drawnPoints({ ...e, points: e.points ?? [[0, 0]] }));
      const own = live.filter((text) => text.type === "text" && text.containerId === e.id).map(({ height }) => height / 2);
      return [x, y + Math.max(0, ...own)];
    }
    // The name of a group is in its tag.
    const tag = roleOf(e) === "group" ? live.find((other) => roleOf(other) === "tag" && together(other, e)) : undefined;
    const { x, y, width, height } = boxOf(tag ?? e);
    return [x + width / 2, y + height];
  };

  const changes = new Map<string, string[]>();
  return steps.flatMap((step): Mark[] => {
    if (step.do === "add") {
      const { x, y, width, height } = come.get(step.key)!;
      return [{ do: "add", id: step.key, entry: step.entry, label: step.label, ...(shown === "drawn" && { shown }), box: { x, y, width, height } }];
    }
    if (step.do === "connect") {
      const found = ways.get(pairOf(step));
      return found ? [{ do: "connect", id: pairOf(step), way: found.way, label: step.label }] : [];
    }
    const e = byId.get(step.element);
    const box = e && (things.get(e.id)?.box ?? boxOf(e));
    if (!e || !isPlaced(box!)) return [];
    if (step.do === "remove") return [{ do: "remove", id: e.id, box: box!, way: e.type === "arrow" && e.points ? drawnPoints({ ...e, points: e.points }) : null }];
    const words = changes.get(e.id);
    if (words) {
      words.push(step.words);
      return [];
    }
    const own = [step.words];
    changes.set(e.id, own);
    return [{ do: "change", id: e.id, at: under(e), words: own }];
  });
}

/** So far a sign at a corner stands out of its mark, in pixels: see `.sign` in pieces.css. */
const SIGN = 20;
/** A tag as `.says` in pieces.css has it, in pixels: what it takes `beside` its words is its sign and the room around both. */
const TAG = { font: 12, line: 16.2, widest: 260, beside: 35, around: 6, under: 8 };

/** The box around all these marks on a board at this zoom, at which the signs and the tags keep their size. Null for none. */
export function aroundMarks(marks: readonly Mark[], measure: Measure, zoom: number): Place | null {
  const dot = ([x, y]: Point): Place => ({ x, y, width: 0, height: 0 });
  const signed = ({ x, y, width, height }: Place): Place => ({ x: x - SIGN / zoom, y: y - SIGN / zoom, width: width + (2 * SIGN) / zoom, height: height + (2 * SIGN) / zoom });
  /** A tag with its middle at `x`, and its upper edge or its middle at `y`. */
  const tag = (words: readonly string[], { x, y }: Pick<Place, "x" | "y">, isUnder: boolean): Place => {
    const room = TAG.widest - TAG.beside;
    const widths = words.map((each) => measure(each, TAG.font).width);
    const width = (Math.min(Math.max(...widths), room) + TAG.beside) / zoom;
    const lines = widths.reduce((sum, each) => sum + Math.max(1, Math.ceil(each / room)), 0);
    const height = (lines * TAG.line + TAG.around) / zoom;
    return { x: x - width / 2, y: isUnder ? y + TAG.under / zoom : y - height / 2, width, height };
  };
  const boxes = marks.flatMap((mark): Place[] => {
    switch (mark.do) {
      case "add":
        return [signed(mark.box)];
      case "remove":
        return mark.way ? mark.way.map(dot) : [signed(mark.box)];
      case "connect":
        return [...mark.way.map(dot), tag([mark.label], onMiddle({ width: 0, height: 0 }, mark.way), false)];
      case "change":
        return [tag(mark.words, { x: mark.at[0], y: mark.at[1] }, true)];
    }
  });
  return boxes.length ? enclosing(boxes) : null;
}

/**
 * The ids of all that goes when these elements are taken away: with a part of a piece the whole of it, with a part of a shape all
 * its parts and the words that Claude knows as its name, and what is written in a shape or on an arrow.
 */
export function goingWith(elements: readonly string[], all: readonly El[]): Set<string> {
  const live = all.filter((e) => !e.isDeleted);
  const named = new Set(elements);
  const gone = new Set(elements);
  for (const e of live) if (named.has(e.id) && isOwn(e)) for (const id of partsOf(e, live)) gone.add(id);
  for (const { parts } of drawnOn(live)) if (parts.some((id) => named.has(id))) for (const id of parts) gone.add(id);
  for (const e of live) if (e.type === "text" && gone.has(e.containerId ?? "")) gone.add(e.id);
  return gone;
}
