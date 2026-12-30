// The state of one chat, apart from any screen: what is said, what is typed and what is under way.
import type { ChatMessage, ProposalState } from "../api/types.ts";
import { isWritten } from "../challenge/stages.ts";

/** `isPressed`: a button asked it with words of its own, and the box has never had them. */
type Asking = { id: string; question: string; text: string; isPressed?: true };
export type Talk = { messages: ChatMessage[]; draft: string; asking: Asking | null; notice: string };
/** What becomes of a proposal in the end. */
export type Settled = Exclude<ProposalState, "open">;
export type Happening =
  | { is: "loaded"; messages: ChatMessage[] } | { is: "typed"; draft: string } | { is: "sent"; id: string; question: string; isPressed?: boolean }
  | { is: "text"; id: string; text: string; again: boolean } | { is: "answered"; id: string; messages: ChatMessage[]; notice: string }
  | { is: "failed"; id: string; why: string } | { is: "cleared" }
  /** `id` is the message's. */
  | { is: "settled"; id: string; state: Settled };

/** Whether the learner can still say yes or no to what came with a message. */
export const isOpen = ({ proposal, state }: ChatMessage): boolean => proposal !== null && state === "open";

const solves = ({ role, aim, stage: of }: ChatMessage, stage: number): boolean => role === "claude" && aim === "solve" && of === stage;
/** The newest solution of a stage that came whole, whatever became of its changes. */
export const solutionIn = (messages: readonly ChatMessage[], stage: number): ChatMessage | undefined =>
  messages.filter((message) => solves(message, stage) && message.ended === "whole").at(-1);
/** The newest one that waits for "Apply" or "Discard": to ask for another would cost a request, and this one has not been looked at. */
export const waitingIn = (messages: readonly ChatMessage[], stage: number): ChatMessage | undefined =>
  messages.filter((message) => solves(message, stage) && isOpen(message) && message.proposal!.edits.length > 0).at(-1);
/** The newest one that is on the board, or none while another waits: that may have what this one lacks. */
export const appliedIn = (messages: readonly ChatMessage[], stage: number): ChatMessage | undefined =>
  waitingIn(messages, stage) ? undefined : messages.filter((message) => solves(message, stage) && message.state === "applied").at(-1);

export const proposes = ({ proposal }: ChatMessage): boolean => proposal !== null && proposal.edits.length > 0;
/** The message whose changes can be applied, if that is the newest that has any: those are what Claude and the learner speak of now. */
export const newestOpen = (messages: readonly ChatMessage[]): ChatMessage | undefined => {
  const newest = messages.filter(proposes).at(-1);
  return newest && isOpen(newest) ? newest : undefined;
};
/**
 * Whether "Explain" stands under this message. Claude is given the newest changes of a stage, or of a board of the learner's own, and no
 * others: under older ones, or while the newest are discarded, the answer would be about something else.
 */
export const canExplain = (messages: readonly ChatMessage[], message: ChatMessage): boolean =>
  (message.state === "open" || message.state === "applied") && messages.filter((each) => each.stage === message.stage && proposes(each)).at(-1) === message;

/** Whether nothing comes, and no solution of this stage waits for a yes or a no. */
export const isQuiet = ({ asking, messages }: Pick<Talk, "asking" | "messages">, stage: number): boolean => !asking && !waitingIn(messages, stage);
const lastAt = (messages: readonly ChatMessage[], is: (message: ChatMessage) => boolean): number => messages.map(is).lastIndexOf(true);
/**
 * Whether the newest solution that the learner has of a stage came after its newest verdict, which is about something else then. One in
 * words alone is none for a drawn stage: there Claude says so that nothing is missing, or that no other way is worth it.
 */
export const isUnjudged = (messages: readonly ChatMessage[], stage: number): boolean =>
  lastAt(messages, (each) => solves(each, stage) && each.ended === "whole" && (each.state === "applied" || (!each.proposal && isWritten(stage)))) >
  lastAt(messages, ({ role, aim, stage: of, ready }) => role === "claude" && aim === "review" && of === stage && ready !== null);

/** The newest whole review of a stage, or the newest comparison, which is of all nine. Null when the chat has none any more. */
export const judgedIn = (messages: readonly ChatMessage[], stage: number, judging: "review" | "compare"): string | null =>
  messages.filter(({ role, aim, stage: of, ended }) => role === "claude" && aim === judging && (aim === "compare" || of === stage) && ended === "whole").at(-1)?.id ?? null;

/**
 * A question that got no answer is in the box again, above anything new that was typed meanwhile. The words of a button are not:
 * from there the next Enter would send them as a question like any other.
 */
function back(draft: string, { question, isPressed }: Asking): string {
  if (isPressed) return draft;
  if (!draft.trim()) return question;
  return draft.trim() === question.trim() ? draft : `${question}\n\n${draft}`;
}

export function next(talk: Talk, now: Happening): Talk {
  switch (now.is) {
    case "loaded":
      return { ...talk, messages: now.messages };
    case "typed":
      // The notice stays until the next question: whoever types on has perhaps not read it yet.
      return { ...talk, draft: now.draft };
    case "sent": {
      if (talk.asking) return talk;
      // A question that was offered, not typed, leaves what is in the box.
      const draft = !now.isPressed && talk.draft.trim() === now.question.trim() ? "" : talk.draft;
      return { ...talk, draft, notice: "", asking: { id: now.id, question: now.question, text: "", ...(now.isPressed && { isPressed: true }) } };
    }
    case "cleared":
      return { ...talk, messages: [], notice: "" };
    case "settled":
      return { ...talk, messages: talk.messages.map((message) => (message.id === now.id && isOpen(message) ? { ...message, state: now.state } : message)) };
  }
  // The rest is news of one question: of another one, or of one that has ended, it says nothing.
  const { asking } = talk;
  if (asking?.id !== now.id) return talk;
  switch (now.is) {
    case "text":
      return { ...talk, asking: { ...asking, text: now.again ? now.text : asking.text + now.text } };
    case "failed":
      return { ...talk, asking: null, draft: back(talk.draft, asking), notice: now.why };
    case "answered": {
      // The chat may have been read again meanwhile and hold them already.
      const there = new Set(talk.messages.map((message) => message.id));
      const messages = [...talk.messages, ...now.messages.filter((message) => !there.has(message.id))];
      const draft = now.messages.length ? talk.draft : back(talk.draft, asking);
      return { messages, draft, asking: null, notice: now.notice };
    }
  }
}
