// A whole solution on a board, as its marks show it before "Apply", and as the judge reads it.
import { judged } from "../../../src/bench/judged.ts";
import { SOLUTIONS } from "../../../src/bench/solutions.ts";
import { entry, iconOf, technologyOf } from "../../../src/catalogue/catalogue.ts";
import { boxOf, isPlaced, roleOf } from "../../../src/pieces/bob.ts";
import { clearedOf } from "../../../src/pieces/clear.ts";
import { groupSkeletons } from "../../../src/pieces/group.ts";
import { LOOKS } from "../../../src/pieces/look.ts";
import { pieceSkeletons } from "../../../src/pieces/piece.ts";
import { planned } from "../../../src/pieces/propose.ts";
import { marksOf } from "../../../src/pieces/proposed.ts";
import { WORDS, wordsAlong } from "../../../src/pieces/ways.ts";
import { arrow, made } from "./elements.mjs";

/** Measures words in letters that are so wide for each px of their height. */
const inLetters = (wide) => (text, font) => {
  const lines = text.split("\n");
  return { width: wide * font * Math.max(...lines.map((line) => line.length)), height: 1.25 * font * lines.length };
};
/** About as wide as the letters of a drawn board are. */
export const measure = inLetters(0.55);
const { ink, outer, tagText } = LOOKS.light;

/** The board with what these steps made, as elements. The ids of the bodies are "p" and the number of the piece. */
function drawn(steps, marks, all, shown, measure) {
  const own = (key) => key.replace(/^n/, "p");
  const pieces = steps.flatMap((step) => {
    if (step.do !== "add") return [];
    const { id, kind, generic } = entry(step.entry);
    const looks = { catalogue: id, kind, generic, technology: technologyOf(entry(id)), label: step.label, shown };
    const parts = pieceSkeletons({ ...looks, owner: own(step.key), icon: iconOf(looks), ink, measure, x: step.x, y: step.y }).flatMap(made);
    return parts.map((e) => (roleOf(e) === "body" ? { ...e, id: own(step.key) } : e));
  });
  const arrows = marks.flatMap((mark) => {
    if (mark.do !== "connect") return [];
    const [x, y] = mark.way[0];
    const id = mark.id.replace(/n/g, "p").replace(" ", "-");
    const [from, to] = id.split("-");
    const words = wordsAlong(mark.label, measure, mark.way);
    const line = arrow(id, from, to, { x, y, points: mark.way.map(([px, py]) => [px - x, py - y]) });
    return words ? [line, { ...made({ type: "text", id: `${id}-words`, text: mark.label, fontSize: WORDS.font })[0], containerId: id, ...words }] : [line];
  });
  return [...all, ...pieces, ...arrows];
}

/** The board on which this solution comes, and what each id in it stands for there. */
export function boardFor({ groups = [], after }, shown = "drawn", wide = 0.55) {
  const all = groups.flatMap(({ id, ...box }) => groupSkeletons({ owner: id, group: "plain", ...box, ...outer, tagText, shown }).flatMap(made));
  const parts = Object.fromEntries(groups.map(({ id }) => [id, all.find((e) => e.id.startsWith(`${id}-`) && roleOf(e) === "group").id]));
  if (!after) return { all, parts };
  const { steps, marks } = solved(SOLUTIONS[after], shown, { wide });
  const board = drawn(steps, marks, all, shown, inLetters(wide));
  return { all: board, parts: Object.fromEntries(board.filter((e) => roleOf(e) === "body").map((e) => [e.id, e.id])) };
}

/** What the learner sees marked, and what the judge says of the whole board. `clear`: BOB puts it in order, as in the app. `wide`: how wide the letters are. `own`: what else the learner has there. */
export function solved(solution, shown = "drawn", { clear = true, isSquare = true, wide = 0.55, own = [] } = {}) {
  const measure = inLetters(wide);
  const { all: before, parts } = boardFor(solution, shown, wide);
  const all = [...before, ...own];
  const { steps: plain } = planned({ edits: solution.edits }, parts, all, measure, shown);
  const began = performance.now();
  const steps = clear ? clearedOf(plain, all, measure, isSquare, shown) : plain;
  const took = performance.now() - began;
  const marks = marksOf(steps, all, measure, isSquare, shown);
  const lines = all.filter((e) => e.type === "arrow" && e.startBinding && e.endBinding);
  const pieces = [
    ...all.filter((e) => (roleOf(e) === "body" || roleOf(e) === "tag") && isPlaced(e)).map((e) => ({ id: e.id, box: boxOf(e) })),
    ...marks.flatMap((mark) => (mark.do === "add" ? [{ id: mark.id, box: mark.box }] : [])),
  ];
  const arrows = [
    ...lines.map((e) => {
      const words = all.find((text) => text.containerId === e.id);
      return { id: e.id, from: e.startBinding.elementId, to: e.endBinding.elementId, way: e.points.map(([x, y]) => [e.x + x, e.y + y]), words: words ? boxOf(words) : null };
    }),
    ...marks.flatMap((mark) => {
      if (mark.do !== "connect") return [];
      const [from, to] = mark.id.split(" ");
      return [{ id: mark.id, from, to, way: mark.way, words: wordsAlong(mark.label, measure, mark.way) }];
    }),
  ];
  return { all, plain, steps, marks, pieces, arrows, took, judged: judged({ pieces, arrows }) };
}
