// The pieces that no arrow touches, and the words about them. BOB looks for them itself: a solution that has left them out does not say so.
import type { Design } from "../api/types.ts";
import { ENTRIES } from "../catalogue/catalogue.ts";
import { first } from "../pieces/bob.ts";

/** So many names are said on the card, and so many go out: one solution cannot join more. Each is so long at most there. */
const SAID = 4;
const ASKED = 40;
const LONGEST = 60;

/** Notes, and the other parts of a flowchart: they can stand alone. A design has a part by its name. */
const ALONE: ReadonlySet<string> = new Set(ENTRIES.filter(({ id }) => id.startsWith("flow-")).map(({ name }) => name));

/**
 * The names of the pieces that no link touches. One that leads to a group from outside is for all that lies in it. One between a thing and
 * the group around it is for that thing alone.
 */
export function looseIn({ pieces, groups, drawn, links }: Design): string[] {
  const around = new Map([pieces, groups, drawn].flat().map(({ id, group }) => [id, group]));
  const isIn = (id: string | null, group: string): boolean => id !== null && (id === group || isIn(around.get(id) ?? null, group));
  const joined = new Set(links.flatMap(({ from, to }) => [...(isIn(to, from) ? [] : [from]), ...(isIn(from, to) ? [] : [to])]));
  const isJoined = (id: string | null): boolean => id !== null && (joined.has(id) || isJoined(around.get(id) ?? null));
  // One line: a name can have breaks in it.
  return pieces.filter(({ id, part, group }) => !ALONE.has(part) && !joined.has(id) && !isJoined(group)).map(({ label }) => label.replace(/\s+/g, " ").trim());
}

const listed = (names: readonly string[], most: number): string => names.slice(0, most).join(", ") + (names.length > most ? ` and ${names.length - most} more` : "");

/** What stands under a solution, or "" when every piece has an arrow. */
export const looseWords = (names: readonly string[]): string =>
  names.length === 0 ? "" : `${names.length === 1 ? "1 piece has" : `${names.length} pieces have`} no connection yet: ${listed(names, SAID)}.`;

export const JOIN = "Add the missing connections";
/** What stands in the chat as the learner's when they press that. */
export const joinWords = (names: readonly string[]): string => `${JOIN}: ${listed(names.map((name) => first(name, LONGEST)), ASKED)}`;
