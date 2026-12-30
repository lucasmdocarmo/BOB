// The steps by which BOB goes through a stage: Claude's, as the library has them, or those of a lesson, which ask nobody.
import type { Scene, Step } from "../api/types.ts";
import { STAGES } from "../challenge/stages.ts";
import type { Lesson, Part, StepOf, Told } from "../lesson/lesson.ts";
import { writtenSum } from "../lesson/sums.ts";
import { first } from "../pieces/bob.ts";

/** More are too many for one sitting. The whole of a lesson is a press away. */
const MOST = 8;
/** The library takes a question of 8,000 characters. */
const QUESTION = 7900;

const plain = (title: string, what: string, more: Partial<Step> = {}): Step => ({ title, what, why: "", theory: "", if_not: "", show: [], scene: null, ...more });

/** An arrow of a lesson is known by the keys of both its ends, as the mark on the board has it. */
const pair = ({ from, to }: Pick<Told, "from" | "to">): string => `${from} ${to}`;
/** What of the drawing a step of the lesson is about: the way of its request, and what is new. */
function partsOf({ grows, path }: StepOf): string[] {
  const ends = path.flatMap(({ from, to }) => [from, to]);
  return [...new Set([...path.map(pair), ...(grows.join ?? []).map(pair), ...ends, ...(grows.add ?? []).map(({ key }) => key)])];
}
const told = (path: readonly Told[]): string => path.map(({ says }) => says).join(" ");

function stepsIn(lesson: Lesson, part: Part): Step[] {
  switch (part.is) {
    case "words":
      return [plain(part.title, part.lines.join("\n"))];
    case "needs":
      return [plain("What it has to do", "The design is good when it does all of this.", { scene: { is: "lines", lines: lesson.needs.map(({ says }) => says) } })];
    case "sum":
      return [plain(part.sum.title, part.sum.settles, { scene: { is: "lines", lines: part.sum.lines.map(writtenSum) } })];
    case "calls":
      return part.lines.map(({ call, says }) => plain(call, `This call ${says}.`, { scene: { is: "call", from: "Client", to: "Server", asks: call, gets: "" } }));
    case "flow": {
      const nameOf = (key: string) => part.sketch.pieces.find((piece) => piece.key === key)?.name ?? key;
      return part.path.map(({ from, to, says }) => {
        const [a, b] = [nameOf(from), nameOf(to)];
        return plain(`${a} to ${b}`, says, { show: [pair({ from, to }), from, to], scene: { is: "flow", from: a, to: b, words: "" } });
      });
    }
    case "step": {
      const { step } = part;
      return [plain(step.title, [step.isNew, told(step.path)].filter(Boolean).join("\n"), { why: step.why, show: partsOf(step) })];
    }
    case "hard": {
      const { title, theory, ways, step } = part.hard;
      const weak = ways.find(({ mark }) => mark === "weak");
      return [plain(title, [step.isNew, told(step.path)].filter(Boolean).join("\n"), { why: step.why, theory, if_not: weak ? `${weak.name}: ${weak.costs}` : "", show: partsOf(step) })];
    }
    // A choice, a practice and what others would say are for the lesson itself: there the learner answers.
    default:
      return [];
  }
}

/** The steps of the chapter for this stage. `show` has the lesson's own keys: `bob.ofLesson` knows what they are on the board. */
export function stepsOfLesson(lesson: Lesson, stage: number): Step[] {
  const parts = (lesson.chapters[stage - 1] ?? []).map((part) => ({ isWords: part.is === "words", steps: stepsIn(lesson, part) }));
  // What is only said goes before what happens.
  while (parts.reduce((sum, { steps }) => sum + steps.length, 0) > MOST) {
    const last = parts.map(({ isWords }) => isWords).lastIndexOf(true);
    if (last < 0) break;
    parts.splice(last, 1);
  }
  return parts.flatMap(({ steps }) => steps).slice(0, MOST);
}

type Flow = Extract<Scene, { is: "flow" }>;
/** What went from one to another before this step: it stays in a list, so that the way can be read as one. */
export const flowsBefore = (steps: readonly Step[], at: number): Flow[] => steps.slice(0, at).flatMap(({ scene }) => (scene?.is === "flow" ? [scene] : []));

/** How much there is to read of a step before anything is pressed. */
export const lettersIn = ({ title, what, why, theory }: Step): number => title.length + what.length + why.length + theory.length;

/** What the learner can ask about a step. The words begin the question in the chat. */
export const ASKS = ["Explain more", "Make it simpler", "Give an example"] as const;
export type Asks = (typeof ASKS)[number];

/** Whether a question is about a step: the window that teaches has asked it. */
export const isAboutStep = (question: string): boolean => ASKS.some((asks) => question.startsWith(`${asks}: "`));

/** The question in the chat, with all that the step says: Claude does not see the window. */
export function questionAbout(asks: Asks, stage: number, { title, what, why, theory, if_not }: Step): string {
  const about = `${asks}: "${title}", a step of Stage ${stage}: ${STAGES[stage - 1] ?? ""}.`;
  return first([about, what, why && `Why: ${why}`, theory && `Theory: ${theory}`, if_not && `If not: ${if_not}`].filter(Boolean).join("\n"), QUESTION);
}
