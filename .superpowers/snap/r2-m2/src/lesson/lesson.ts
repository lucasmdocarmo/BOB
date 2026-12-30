// What a lesson is: a chapter for each stage of a question, one drawing that grows through them, and the choices made on the way. `wrongIn` finds what
// is wrong in one before a learner does.
import { ENTRIES, entry, typesOf } from "../catalogue/catalogue.ts";
import { STAGES } from "../challenge/stages.ts";
import { NAME_LIMIT } from "../pieces/bob.ts";
import { cleanDetails } from "../pieces/details.ts";
import { formOf } from "../pieces/outline.ts";
import { kinds, list, maybe, number, oneOf, record, text, type Form } from "./shape.ts";
import { comesTo, valueOf } from "./sums.ts";

export { valueOf };

/** A piece of a drawing, with the middle of its figure at (x, y). `later` is the id of the hard part that takes care of what is still wrong with it. */
export type PieceAt = { key: string; entry: string; name: string; x: number; y: number; details?: string[]; later?: string };
/** An arrow. A `later` one is dashed: nobody waits for the answer. */
export type Joint = { from: string; to: string; says: string; later?: true };
/** `breaks` are the keys of what does not work in it. */
export type Sketch = { pieces: PieceAt[]; joints: Joint[]; breaks?: string[] };
/**
 * What a step does to the drawing. `part` takes arrows away, and `settles` the "later" marks of these hard parts. `change` gives a piece
 * that is there another list, or a "later" mark: each comes with the step whose words speak of it.
 */
export type Growth = { add?: PieceAt[]; change?: Change[]; join?: Joint[]; part?: { from: string; to: string }[]; settles?: string[] };
export type Change = { key: string; details?: string[]; later?: string };
/** One stop on the way of a request. */
export type Told = { from: string; to: string; says: string };

/** `work` is the sum as it is written, such as "1000000 / 500". */
export type SumLine = { says: string; work: string; is: number; unit: string };
export type Sum = { title: string; lines: SumLine[]; settles: string };
export type StepOf = { id: string; title: string; grows: Growth; isNew: string; why: string; breaks: string; path: Told[]; meets: string[]; loses?: string[]; cards: string[] };
export type Way = { id: string; name: string; mark: "weak" | "good" | "strong"; sketch: Sketch; how: string; costs: string; rightWhen: string };
export type Press = { button: string; asks: string; sketch: Sketch; works: string[]; fails: string[] };
export type Hard = {
  id: string; title: string; story: string[]; yourTurn: string; sum?: Sum; ways: Way[]; presses: Press[]; model?: "two-at-once";
  theory: string; heard?: { says: string; right: string }; remember: string; again: string[]; interview: string; step: StepOf;
};
/** `type` is a generic part of the catalogue, or what a way is called. `take` are entries of the catalogue; `leave` can be any product. */
export type Option = { type: string; fit: "fits" | "price" | "no"; why: string; take: string[]; leave?: { product: string; why: string }; sketch?: Sketch };
/** `choice` is its number in the list of choices that come back in one design after another. */
export type Card = { id: string; choice: number; job: string; decides: string[]; options: Option[]; switchWhen: string; interview: string; sources: Source[] };
/** `read` is the day on which the page said so, such as "2026-12-28". */
export type Source = { says: string; page: string; read: string };
export type Part =
  /** `answers` has the numbers, from 1, of those lines that are an answer to the stage, and not only said to the reader. */
  | { is: "words"; title: string; lines: string[]; answers?: number[] }
  | { is: "sum"; sum: Sum }
  | { is: "card"; card: string }
  | { is: "calls"; lines: { call: string; says: string }[] }
  | { is: "flow"; title: string; sketch: Sketch; path: Told[] }
  | { is: "step"; step: StepOf }
  | { is: "hard"; hard: Hard }
  | { is: "needs" }
  | { is: "levels"; middle: string[]; senior: string[]; leading: string[] }
  | { is: "practice"; sayings: string[]; sums: { asks: string; sum: Sum }[] };
/** `chapters` has one for each of `STAGES`. In form 1 there were seven. */
export type Lesson = { v: 2; id: string; title: string; needs: { id: string; says: string }[]; chapters: Part[][]; cards: Card[] };

// --- Its form -------------------------------------------------------------------------------------------------------------

/** So that nothing runs out of its place on the screen. */
const [title, story, line, onArrow, name] = [text(80), text(300), text(400), text(40), text(NAME_LIMIT)];
const lines = list(line, 1);
const id: Form = (value, place, say) => {
  if (typeof value !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(value)) say(`${place}: ${JSON.stringify(value)} is no id.`, typeof value !== "string");
};
const ids = list(id);
const matching = (of: RegExp, what: string): Form => (value, place, say) => {
  if (typeof value !== "string" || !of.test(value)) say(`${place}: ${JSON.stringify(value)} is no ${what}.`, typeof value !== "string");
};

const piece = record({ key: id, entry: id, name, x: number, y: number, details: maybe(list(line)), later: maybe(id) });
const joint = record({ from: id, to: id, says: onArrow, later: maybe(oneOf(true)) });
const sketch = record({ pieces: list(piece, 1), joints: list(joint), breaks: maybe(ids) });
const sum = record({ title, lines: list(record({ says: line, work: line, is: number, unit: text(40) }), 1), settles: line });
const stop = record({ from: id, to: id, says: line });
const step = record({
  id, title, isNew: line, why: line, breaks: line, meets: ids, loses: maybe(ids), cards: ids,
  grows: record({ add: maybe(list(piece)), change: maybe(list(record({ key: id, details: maybe(list(line)), later: maybe(id) }))), join: maybe(list(joint)), part: maybe(list(record({ from: id, to: id }))), settles: maybe(ids) }),
  path: list(stop),
});
const hard = record({
  id, title, story: list(story, 1), yourTurn: line, sum: maybe(sum), model: maybe(oneOf("two-at-once")), step,
  ways: list(record({ id, name: title, mark: oneOf("weak", "good", "strong"), sketch, how: line, costs: line, rightWhen: line })),
  presses: list(record({ button: title, asks: line, sketch, works: lines, fails: lines })),
  theory: line, heard: maybe(record({ says: line, right: line })), remember: line, again: lines, interview: line,
});
const card = record({
  id, choice: number, job: title, decides: lines, switchWhen: line, interview: line,
  options: list(record({ type: title, fit: oneOf("fits", "price", "no"), why: line, take: ids, leave: maybe(record({ product: name, why: line })), sketch: maybe(sketch) }), 2),
  sources: list(record({ says: line, page: matching(/^https:\/\/\S+$/, "address that begins with https://"), read: matching(/^\d{4}-\d{2}-\d{2}$/, "date such as 2026-12-28") }), 1),
});
const part = kinds({
  words: { title, lines, answers: maybe(list(number, 1)) },
  sum: { sum },
  card: { card: id },
  calls: { lines: list(record({ call: title, says: line }), 1) },
  flow: { title, sketch, path: list(stop, 1) },
  step: { step },
  hard: { hard },
  needs: {},
  levels: { middle: lines, senior: lines, leading: lines },
  practice: { sayings: lines, sums: list(record({ asks: line, sum })) },
});
const whole = record({ v: oneOf(2), id, title, needs: list(record({ id, says: title }), 1), chapters: list(list(part, 1)), cards: list(card) });

// --- What it comes to -----------------------------------------------------------------------------------------------------

const partsOf = (lesson: Lesson): Part[] => lesson.chapters.flat();
export const hardsOf = (lesson: Lesson): Hard[] => partsOf(lesson).flatMap((each) => (each.is === "hard" ? [each.hard] : []));

/** All steps in their order, with those that end the hard parts. */
export const stepsOf = (lesson: Lesson): StepOf[] => partsOf(lesson).flatMap((each) => (each.is === "step" ? [each.step] : each.is === "hard" ? [each.hard.step] : []));

/** The cards that these parts open: with a step, with the step of a hard part, or by themselves. */
export function cardsIn(lesson: Lesson, parts: readonly Part[]): Card[] {
  const opened = new Set(parts.flatMap((each) => (each.is === "step" ? each.step.cards : each.is === "hard" ? each.hard.step.cards : each.is === "card" ? [each.card] : [])));
  return lesson.cards.filter((card) => opened.has(card.id));
}

type Flow = Extract<Part, { is: "flow" }>;
/** The flow whose drawing belongs to this part of a chapter: its own, or that of the flow right before it. Words after a flow speak of its numbers. */
export function flowBy(parts: readonly Part[], at: number): Flow | null {
  const before = parts.slice(0, at + 1).reverse().find((each) => each.is !== "words");
  return before?.is === "flow" ? before : null;
}

const joins = (a: Told | Joint | { from: string; to: string }, b: { from: string; to: string }): boolean => a.from === b.from && a.to === b.to;
function grown({ pieces, joints }: Sketch, { add = [], change = [], join = [], part = [], settles = [] }: Growth): Sketch {
  const isAgain = (next: Joint): boolean => part.some((gone) => joins(next, gone)) && joints.some((each) => joins(each, next));
  return {
    pieces: [...pieces.map((each) => ({ ...each, ...change.find(({ key }) => key === each.key) })), ...add].map(({ later, ...rest }) => ({ ...rest, ...(later !== undefined && !settles.includes(later) && { later }) })),
    // One that goes and comes again only says something new. In its old place it also keeps its way.
    joints: [...joints.flatMap((each) => (part.some((gone) => joins(each, gone)) ? join.filter((next) => joins(each, next)) : [each])), ...join.filter((next) => !isAgain(next))],
  };
}
/** The steps up to this one, and with it. All of them for one that is not there. */
function until(lesson: Lesson, step: string): StepOf[] {
  const steps = stepsOf(lesson);
  const at = steps.findIndex((each) => each.id === step);
  return at < 0 ? steps : steps.slice(0, at + 1);
}
/** The drawing as it is with this step. */
export const sketchAt = (lesson: Lesson, step: string): Sketch => until(lesson, step).reduce<Sketch>((drawing, { grows }) => grown(drawing, grows), { pieces: [], joints: [] });

/** The needs that are met with this step: those that were met by then, without what was lost again. */
export function needsAt(lesson: Lesson, step: string): Set<string> {
  const met = new Set<string>();
  for (const { meets, loses = [] } of until(lesson, step)) {
    for (const each of meets) met.add(each);
    for (const each of loses) met.delete(each);
  }
  return met;
}

/** Every drawing that a lesson shows, and what it is called when something is wrong with it. */
export function everySketch(lesson: Lesson): { what: string; sketch: Sketch }[] {
  const ofParts = partsOf(lesson).flatMap((each) => {
    if (each.is === "flow") return [{ what: `flow ${each.title}`, sketch: each.sketch }];
    if (each.is === "step") return [{ what: `step ${each.step.id}`, sketch: sketchAt(lesson, each.step.id) }];
    if (each.is !== "hard") return [];
    const { ways, presses, step: last } = each.hard;
    return [
      ...ways.map((way) => ({ what: `way ${way.id}`, sketch: way.sketch })),
      ...presses.map((press) => ({ what: `press ${press.button}`, sketch: press.sketch })),
      { what: `step ${last.id}`, sketch: sketchAt(lesson, last.id) },
    ];
  });
  const ofCards = lesson.cards.flatMap(({ options }) => options.flatMap((option) => (option.sketch ? [{ what: `option ${option.type}`, sketch: option.sketch }] : [])));
  return [...ofParts, ...ofCards];
}

// --- What is wrong in it --------------------------------------------------------------------------------------------------

const twice = (all: readonly string[]): string[] => [...new Set(all.filter((each, n) => all.indexOf(each) !== n))];

function wrongInPieces(pieces: readonly PieceAt[]): string[] {
  return pieces.flatMap(({ key, entry: of, details }) => {
    const found = entry(of);
    if (!found) return [`"${of}" is not in the catalogue.`];
    const form = formOf({ catalogue: found.id, kind: found.kind, generic: found.generic });
    const isWhole = details === undefined || JSON.stringify(cleanDetails(details.join("\n"), form)) === JSON.stringify(details);
    return isWhole ? [] : [`"${key}" can't show its list as it is: it has too many lines, or a line is too long.`];
  });
}
function wrongInJoints(joints: readonly Joint[], keys: ReadonlySet<string>): string[] {
  const gone = joints.flatMap(({ from, to }) => [from, to]).filter((key) => !keys.has(key));
  // They would have one place in the drawing.
  const doubled = twice(joints.map(({ from, to }) => `${from} to ${to}`));
  return [...[...new Set(gone)].map((key) => `an arrow is joined to "${key}", which is not there.`), ...doubled.map((pair) => `there are two arrows from ${pair}: their words belong on one arrow.`)];
}
/** Every stop has an arrow of its own that points its way: its number stands on that arrow. */
const wrongInPath = (path: readonly Told[], { joints }: Sketch): string[] =>
  path.filter((each) => !joints.some((joint) => joins(joint, each))).map(({ from, to }) => `its path goes from ${from} to ${to}, where no arrow is.`);
function wrongInSketch({ pieces, joints, breaks = [] }: Sketch): string[] {
  const keys = new Set(pieces.map(({ key }) => key));
  return [
    ...wrongInPieces(pieces),
    ...twice(pieces.map(({ key }) => key)).map((key) => `the key "${key}" is there twice.`),
    ...wrongInJoints(joints, keys),
    ...breaks.filter((key) => !keys.has(key)).map((key) => `"${key}" breaks, and is not there.`),
  ];
}

/** Goes through the steps as the learner does. */
function wrongInSteps(lesson: Lesson): string[] {
  const found: string[] = [];
  const needs = new Set(lesson.needs.map((need) => need.id));
  const hards = new Set(hardsOf(lesson).map((each) => each.id));
  const met = new Set<string>();
  let drawing: Sketch = { pieces: [], joints: [] };
  for (const [n, { id: at, grows, path, meets, loses = [] }] of stepsOf(lesson).entries()) {
    const say = (fault: string) => found.push(`Step ${at}: ${fault}`);
    const { add = [], change = [], join = [], part: gone = [], settles = [] } = grows;
    if (n > 0 && add.length > 2) say(`it has ${add.length} new pieces, and two are the most.`);
    const had = new Set(drawing.pieces.map(({ key }) => key));
    for (const { key } of add) if (had.has(key)) say(`the key "${key}" is there already.`);
    for (const each of gone) if (!drawing.joints.some((joint) => joins(joint, each))) say(`it takes away an arrow from ${each.from} to ${each.to}, which is not there.`);
    for (const { key } of change) if (!had.has(key)) say(`it changes "${key}", which is not there.`);
    for (const { later } of [...add, ...change]) if (later !== undefined && !hards.has(later)) say(`"${later}" is to come later, and is no hard part.`);
    for (const each of settles) if (!hards.has(each)) say(`it settles "${each}", which is no hard part.`);

    drawing = grown(drawing, grows);
    wrongInPieces(drawing.pieces.filter(({ key }) => [...add, ...change].some((each) => each.key === key))).forEach(say);
    twice(add.map(({ key }) => key)).forEach((key) => say(`the key "${key}" is there twice.`));
    const touched = drawing.joints.filter((joint) => join.some((each) => joins(each, joint)));
    wrongInJoints(touched, new Set(drawing.pieces.map(({ key }) => key))).forEach(say);
    wrongInPath(path, drawing).forEach(say);

    for (const each of [...meets, ...loses]) if (!needs.has(each)) say(`"${each}" is none of the needs.`);
    for (const each of loses) if (!met.has(each)) say(`"${each}" was not met, so it can't lose it.`);
    for (const each of meets) met.add(each);
    for (const each of loses) met.delete(each);
  }
  for (const need of needs) if (!met.has(need)) found.push(`needs: "${need}" is not met at the end.`);
  for (const later of new Set(drawing.pieces.flatMap((each) => each.later ?? []))) if (hards.has(later)) found.push(`Hard part "${later}": its step does not settle its "later" mark.`);
  return found;
}

function wrongInCard({ id: at, options }: Card): string[] {
  const types = new Set(ENTRIES.filter((each) => each.generic === null).map((each) => each.id));
  return options.flatMap(({ type, take, sketch: drawing }) => {
    const say = (fault: string) => `Card ${at}: ${fault}`;
    const products = take.flatMap((product) => {
      const of = entry(product);
      if (!of) return [say(`"${product}" is not in the catalogue.`)];
      if (!types.has(type)) return [say(`"${type}" is no type of the catalogue, so it has no products to take.`)];
      return typesOf(of).includes(type) ? [] : [say(`"${product}" is no ${type}.`)];
    });
    return [...products, ...(drawing ? wrongInSketch(drawing).map(say) : [])];
  });
}

function wrongInHard({ id: at, ways, presses }: Hard): string[] {
  const count = ways.length < 2 || ways.length > 4 ? [`Hard part ${at}: it has ${ways.length} ways, and should have two to four.`] : [];
  const weak = ways.some(({ mark }) => mark === "weak") ? [] : [`Hard part ${at}: it has no weak way, which is what most people try first.`];
  return [
    ...count,
    ...weak,
    ...ways.flatMap((way) => wrongInSketch(way.sketch).map((fault) => `Way ${way.id}: ${fault}`)),
    ...presses.flatMap((press) => wrongInSketch(press.sketch).map((fault) => `Press ${press.button}: ${fault}`)),
  ];
}

function sumsOf(lesson: Lesson): Sum[] {
  return partsOf(lesson).flatMap((each) => {
    if (each.is === "sum") return [each.sum];
    if (each.is === "hard") return each.hard.sum ? [each.hard.sum] : [];
    return each.is === "practice" ? each.sums.map((own) => own.sum) : [];
  });
}

/** All that is wrong in a lesson, in words and with the place. Empty when all is well. Of what is no lesson at all only that is told. */
export function wrongIn(data: unknown): string[] {
  const found: string[] = [];
  let isWhole = true;
  whole(data, "", (fault, isBroken = false) => {
    found.push(fault);
    if (isBroken) isWhole = false;
  });
  const chapters = (data as Partial<Lesson> | null)?.chapters;
  if (Array.isArray(chapters) && chapters.length !== STAGES.length) found.push(`chapters: there are ${chapters.length}, and a lesson has ${STAGES.length}.`);
  if (!isWhole) return found;

  const lesson = data as Lesson;
  const [steps, hards] = [stepsOf(lesson), hardsOf(lesson)];
  const opened = [...steps.flatMap((each) => each.cards.map((of) => [`Step ${each.id}`, of])), ...partsOf(lesson).flatMap((each) => (each.is === "card" ? [["A chapter", each.card]] : []))] as [string, string][];
  const cards = new Set(lesson.cards.map((each) => each.id));
  const doubled = [steps, hards, hards.flatMap((each) => each.ways), lesson.cards, lesson.needs].flatMap((all) => twice(all.map((each) => each.id)));
  return [
    ...found,
    ...doubled.map((each) => `The id "${each}" is there twice.`),
    ...partsOf(lesson).flatMap((each) => (each.is === "flow" ? [...wrongInSketch(each.sketch), ...wrongInPath(each.path, each.sketch)].map((fault) => `Flow ${each.title}: ${fault}`) : [])),
    ...lesson.chapters.flatMap((parts, n) => parts.flatMap((each, m) => (each.is === "words" ? (each.answers ?? []).filter((of) => each.lines[of - 1] === undefined).map((of) => `chapters[${n}][${m}]: line ${of} is to answer the stage, and is not there.`) : []))),
    ...wrongInSteps(lesson),
    ...hards.flatMap(wrongInHard),
    ...sumsOf(lesson).flatMap((own) => own.lines.filter(({ work, is }) => !comesTo(work, is)).map(({ work, is }) => `Sum ${own.title}: ${work} is ${valueOf(work) ?? "no sum"}, and not ${is}.`)),
    ...opened.filter(([, of]) => !cards.has(of)).map(([where, of]) => `${where}: it opens the card "${of}", which is not there.`),
    ...[...cards].filter((of) => !opened.some(([, each]) => each === of)).map((of) => `Card "${of}": nothing opens it.`),
    ...lesson.cards.flatMap(wrongInCard),
  ];
}
