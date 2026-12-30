// The short sentences around a chat.
import type { Ended } from "../api/types.ts";
import { STAGES } from "../challenge/stages.ts";
import { first } from "../pieces/bob.ts";
import type { CardButton } from "./picked.ts";
import type { Settled } from "./talk.ts";

/** So many names are said, and each is so long at most. */
const NAMES = 3;
const LONGEST = 24;

const cut = (name: string): string => (first(name, LONGEST) === name ? name : `${first(name, LONGEST - 3).trimEnd()}...`);

/** What the question in the box is about: the board by its title, and in an attempt the open stage. "" until the title is read. */
export const subjectWords = (title: string, stage: number | null): string =>
  !title || stage === null ? title : `${title}, stage ${stage}: ${STAGES[stage - 1] ?? ""}`;

const listed = (is: string, names: readonly string[]): string => {
  if (names.length === 0) return "";
  const more = names.length - NAMES;
  return `${is}: ${names.slice(0, NAMES).map(cut).join(", ")}${more > 0 ? ` +${more}` : ""}`;
};
/** What a question is about when something is selected, or nothing. */
export const aboutWords = (names: readonly string[]): string => listed("About", names);
/** Which parts of the board an explanation has lit. */
export const litWords = (names: readonly string[]): string => listed("Lit", names);

/** What "Explain" asks. That the newest changes go along is told beside it, and not by these words. */
export const EXPLAIN = "Explain what you proposed, and why.";

/** What stands under an answer that is not whole. */
export const endedWords = (ended: Ended): string =>
  ({ whole: "", stopped: "Stopped", cut: "The answer reached its length limit. Ask Claude to continue." })[ended];

/** The design that Claude is given has a line for each thing on the board. */
export const leftOutWords = (lines: number): string => (lines > 0 ? `The board is large: Claude was not shown ${lines} of the things on it.` : "");

/** What stays under an answer when its changes are applied or discarded. */
export const settledWords = (state: Settled): string => ({ applied: "Applied", discarded: "Discarded" })[state];

export const proposedWords = (changes: number): string => `Claude proposed ${changes} ${changes === 1 ? "change" : "changes"}.`;

/** How many of the changes are ticked, once one is not. */
export const tickedWords = (ticked: number, all: number): string => (ticked === all ? "" : ticked === 0 ? "None is ticked." : `${ticked} of ${all} ${ticked === 1 ? "is" : "are"} ticked.`);

/** Of a change that hangs on a new piece which is not ticked. */
export const needsWords = (piece: string): string => `Needs ${piece}.`;

/** How many were not ticked when the others were applied. */
export const untickedWords = (count: number): string => (count > 0 ? `${count} left out.` : "");

// Why a press on a button of a stage does nothing. It stands under the buttons.
export const EMPTY = "Your answer is empty. Write or draw something first.";
/** In a stage that is written a drawing is no answer. */
export const EMPTY_WRITTEN = "Your answer is empty. Write something first.";
export const UNCHANGED = "Nothing has changed since you submitted this.";
/** A solution has a card that waits, with this button. */
export const waitsWords = (button: CardButton): string =>
  button === "Discard" ? "BOB's answer in the chat no longer fits your drawing. Press Discard there, then ask again." : `BOB's answer is waiting in the chat. Press ${button} there.`;
/** On the card itself, which has only "Discard" then. */
export const NO_LONGER = "This no longer fits your drawing.";
export const CHECKED = "Claude has checked this line already. Its answer is in the chat.";
/** Under the words about pieces without an arrow. */
export const ANSWERED = "Claude has answered this already. Its answer is in the chat.";
/** For a solution that brought nothing: as things stand another try would bring the same. */
export const SPENT = `${ANSWERED} Change something first to ask again.`;
export const STILL_ANSWERING = "Claude is still answering. Wait for the end, or press Stop in the chat.";

/** The way on from a solution that was applied. */
export const GO_ON = "Go on from here yourself. Then press Submit Answer.";

/** What the document says for a moment when lines of a solution come in. */
export const cameWords = (lines: number, stage: number): string => `${lines === 1 ? "1 line was" : `${lines} lines were`} added to stage ${stage}: ${STAGES[stage - 1] ?? ""}`;

/** What a review says of its stage. Null: Claude has not said it. */
export const verdictWords = (ready: boolean | null): string => (ready === null ? "Claude did not say whether this stage is ready." : ready ? "Ready" : "Not ready yet");

/** The way on from a stage, or nothing after the last one. */
export const nextWords = (stage: number): string => (stage < STAGES.length ? `Go to stage ${stage + 1}: ${STAGES[stage]}` : "");
