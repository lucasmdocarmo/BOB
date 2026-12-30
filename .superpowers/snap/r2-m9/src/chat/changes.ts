// What Claude proposes, as a list in words under its answer. The marks on the board show the same steps; here stands also what
// a mark does not say.
import type { Design, Edit, Proposal } from "../api/types.ts";
import { entry } from "../catalogue/catalogue.ts";
import type { Step } from "../pieces/propose.ts";
import { NO_LONGER } from "./words.ts";

/** `by` is the place of its change in the whole proposal, and `also` are those of others that it tells too, if there are any: see `Step`. */
export type Line = { words: string; note: string; by: number; also?: number[] };

const oneLine = (words: string): string => words.replace(/\s+/g, " ").trim();
const its = (connections: number): string => (connections === 0 ? "" : connections === 1 ? " and its connection" : ` and its ${connections} connections`);

/** What a piece or a group was called or made of, and what it will be. The step says both as "Redis -> Valkey", and a name can have such an arrow in it too. */
function turned({ to, words }: Extract<Step, { do: "change" }>): { was: string; next: string } {
  const next = to.label ?? entry(to.catalogue ?? "")?.name ?? "";
  return { was: oneLine(words.slice(0, words.length - ` -> ${next}`.length)), next: oneLine(next) };
}

/**
 * The steps of a proposal, a line for each. `design` is the board on which they were worked out, before any of them is done, and
 * `arrows` are the arrows that they are about, by their elements: one that leads from nothing or to nothing is not in the design.
 */
export function changesIn(steps: readonly Step[], { pieces, groups, drawn, links }: Design, arrows: ReadonlySet<string>): Line[] {
  /** What each thing is called, by its element. What was drawn by hand goes by its shape when nothing is written on it. */
  const names = new Map([
    ...[...pieces, ...groups].map(({ element, label }) => [element, oneLine(label)] as const),
    ...drawn.map(({ element, label, shape }) => [element, oneLine(label) || `the ${shape}`] as const),
    ...steps.flatMap((step) => (step.do === "add" ? [[step.key, oneLine(step.label)] as const] : [])),
  ]);
  const nameOf = (id: string): string => names.get(id) ?? "something you drew";
  const notes = new Map(pieces.map(({ element, note }) => [element, note]));

  const elements = new Map([...pieces, ...groups, ...drawn].map(({ id, element }) => [id, element]));
  const joins = new Map(links.map(({ element, from, to }) => [element, [elements.get(from) ?? "", elements.get(to) ?? ""] as const]));
  const isArrow = (element: string): boolean => joins.has(element) || arrows.has(element);
  const arrow = (element: string): string => {
    const ends = joins.get(element);
    return ends ? `the connection from ${nameOf(ends[0])} to ${nameOf(ends[1])}` : "an arrow";
  };
  // A thing takes its connections along, and each has a step of its own. They are told with the first thing that goes.
  const going = steps.flatMap((step) => (step.do === "remove" ? [step.element] : []));
  const things = going.filter((element) => !isArrow(element));
  const holderOf = (element: string): string | undefined => things.find((thing) => joins.get(element)?.includes(thing));

  const renamed = steps.flatMap((step) => (step.do === "change" && turned(step).was === names.get(step.element) ? [step.element] : []));
  const leaving = new Set([...going, ...renamed]);
  /** The names of the pieces that stay, in small letters: two that differ only in their capitals are one for the reader. */
  const taken = new Set(pieces.filter(({ element }) => !leaving.has(element)).map(({ element }) => nameOf(element).toLowerCase()));

  return steps.flatMap((step): Line[] => {
    const line = (words: string, note = "", more: readonly number[] = []): Line[] => {
      const also = [...new Set([...(step.also ?? []), ...more])].filter((place) => place !== step.by).sort((one, other) => one - other);
      return [{ words, note, by: step.by, ...(also.length > 0 && { also }) }];
    };
    switch (step.do) {
      case "add": {
        const [name, what] = [nameOf(step.key), entry(step.entry)?.name];
        const into = step.inside !== null && step.outside === null ? ` to ${nameOf(step.inside)}` : "";
        const isTaken = taken.has(name.toLowerCase()) ? "There is one with that name already." : "";
        const isBeside = step.outside === null ? "" : `It stands beside ${nameOf(step.outside)}, which has no room for it.`;
        return line(`Add ${name}${what && what !== name ? ` (${what})` : ""}${into}`, [isTaken, isBeside].filter(Boolean).join(" "));
      }
      case "connect":
        return line(`Connect ${nameOf(step.from)} to ${nameOf(step.to)}${step.label && `: ${step.label}`}`, step.later ? "Later: nobody waits for the answer." : "");
      case "remove": {
        if (isArrow(step.element)) return holderOf(step.element) ? [] : line(`Remove ${arrow(step.element)}`);
        const along = steps.filter((other) => other.do === "remove" && joins.has(other.element) && holderOf(other.element) === step.element);
        return line(`Remove ${nameOf(step.element)}${its(along.length)}`, notes.get(step.element) ? "Its note goes too." : "", along.flatMap(({ by, also = [] }) => [by, ...also]));
      }
      case "change": {
        // Pieces and groups always have a name: anything else that a change is about is an arrow.
        if (!names.has(step.element)) return line(`On ${arrow(step.element)}: ${step.words}`);
        const { was, next } = turned(step);
        if (step.to.catalogue === undefined) return line(`Rename ${was} to ${next}`);
        // What a piece is made of can be the same in several. Its mark stands under it, a line in the list does not.
        const name = nameOf(step.element);
        return line(was === name ? `Change ${was} to ${next}` : `Change ${name} from ${was} to ${next}`);
      }
    }
  });
}

/** A line for the document as it is written there, where each is a point of a list: Claude can have begun it with the sign of one. */
export const lineOf = (text: string): string => text.trim().replace(/^[-*\u2022]\s+/, "");

/** The lines for the document, in the same words. They are no steps: the board has nothing to do for them. */
export const linesIn = (edits: readonly Edit[]): Line[] => edits.flatMap((edit, by) => (edit.do === "write" ? [{ words: `Write: ${lineOf(edit.text)}`, note: "", by }] : []));

/** How many changes a proposal has for the learner. A comment goes with its piece, and is none that they are asked about. */
export const numberOf = ({ edits, dropped }: Proposal): number => edits.filter((edit) => edit.do !== "comment").length + dropped;

/**
 * What of a proposal is not done, and why, a sentence for each reason: `dropped` changes that BOB could not use, because it could
 * not read them or they were too many, and `gone` ones that the board has no place for. `left` is how many others are still to be done.
 */
export function leftOut({ dropped, gone, left }: { dropped: number; gone: number; left: number }): string[] {
  const unread = (count: number) => (count === 1 ? "BOB could not use it." : "BOB could not use them.");
  /** Only beside changes that do fit: without any the learner has nothing to look for, and discards the card. */
  const unfit = (count: number) => `what ${count === 1 ? "it names" : "they name"} is gone or locked, it is there already, or it does not go with another change.`;
  if (left > 0) {
    const told = (count: number, why: string) => (count === 0 ? [] : [`${count === 1 ? "1 change is" : `${count} changes are`} left out: ${why}`]);
    return [...told(dropped, unread(dropped)), ...told(gone, unfit(gone))];
  }
  if (gone > 0) return [NO_LONGER];
  return dropped > 0 ? [unread(dropped)] : [];
}
