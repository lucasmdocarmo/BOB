// The short list of a piece: what a service does, or what a store keeps.
import type { Form } from "./outline.ts";

/** How many lines each shape shows. A person has none. */
export const MOST: Readonly<Record<Form, number>> = { person: 0, box: 3, dashed: 3, cylinder: 6, tube: 3 };
/** The most characters of a line. */
const LONGEST = 40;

const cleanLine = (line: string): string => Array.from(line.normalize("NFC").trim().replace(/\s+/g, " ")).slice(0, LONGEST).join("").trim();

/** What was typed, a line for each. */
export function cleanDetails(typed: string, form: Form): string[] {
  return typed.slice(0, 2000).split(/\r\n|\r|\n/).map(cleanLine).filter(Boolean).slice(0, MOST[form]);
}

/** Whether a stored list can be shown as it is. */
export const isDetails = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length <= MOST.cylinder && value.every((line) => typeof line === "string" && line !== "" && line === cleanLine(line));

/** What the list is called. Null for a shape without one. */
export const listName = (form: Form): string | null => (MOST[form] === 0 ? null : form === "box" || form === "dashed" ? "Duties" : "Keeps");
