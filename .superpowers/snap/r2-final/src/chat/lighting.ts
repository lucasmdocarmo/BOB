// The parts of the board that the newest explanation names: they are lit softly while the learner reads it. Until when is worked out here,
// and what it looks like in src/canvas/Soft.tsx. No React here.
import { isAboutStep } from "../teach/steps.ts";
import type { Chat } from "./asking.ts";
import { blocksOf, type Block, type Inline } from "./text.ts";

/** Whether a question asks for an explanation: by its first word, as Claude's rules in the core have it. "Teach Me" has a light of its own. */
export const isExplaining = (question: string): boolean => /^\s*explain(?![\p{L}\p{N}])/iu.test(question) && !isAboutStep(question);

const partsOf = (of: readonly Inline[]): string[] =>
  of.flatMap((each) => (typeof each === "string" || "code" in each ? [] : "part" in each ? [each.part] : partsOf("bold" in each ? each.bold : each.italic)));
const partsIn = (blocks: readonly Block[]): string[] =>
  blocks.flatMap((block) => {
    switch (block.is) {
      case "list":
        return block.items.flatMap(({ of, under }) => [...partsOf(of), ...partsIn(under)]);
      case "table":
        return [block.head, ...block.rows].flat().flatMap(partsOf);
      case "code":
        return [];
      default:
        return partsOf(block.of);
    }
  });
/** The elements that an answer names, each once, in the order of its words. `coming`: the end of the text is still on its way. */
export const namedIn = (text: string, parts: Readonly<Record<string, string>>, coming = false): string[] => [
  ...new Set(partsIn(blocksOf(text, coming)).flatMap((part) => (Object.hasOwn(parts, part) ? [parts[part]!] : []))),
];

/** `at` is the id of the answer, or of the question while that comes. */
export type Lit = { at: string; elements: readonly string[] };
export type Lighting = ReturnType<typeof createLighting>;

export function createLighting(chat: Pick<Chat, "get" | "watch">) {
  let now: Lit | null = null;
  /** What is read: an answer that is there, or the one that comes. Null once the learner has turned to something else. */
  let read: string | null = null;
  /** The question that is under way, and how much was said before it. */
  let asked: { id: string; before: number } | null = null;
  const watching = new Set<() => void>();
  const show = (next: Lit | null) => {
    if (JSON.stringify(next) === JSON.stringify(now)) return;
    now = next;
    for (const changed of [...watching]) changed();
  };
  const look = () => {
    const { asking, messages, parts } = chat.get();
    if (asking && asking.id === read) return show({ at: read, elements: namedIn(asking.text, parts, true) });
    const said = messages.find(({ id }) => id === read);
    show(said ? { at: said.id, elements: namedIn(said.text, said.parts) } : null);
  };
  const follow = () => {
    const { asking, messages } = chat.get();
    if (asking && asking.id !== asked?.id) {
      asked = { id: asking.id, before: messages.length };
      read = isExplaining(asking.question) ? asking.id : null;
    } else if (!asking && asked) {
      // The answer has an id of its own. A question that failed has none.
      if (read === asked.id) read = messages.slice(asked.before).find(({ role }) => role === "claude")?.id ?? null;
      asked = null;
    }
    // No answer is read as blocks while nothing is lit.
    if (read !== null || now) look();
  };
  chat.watch(follow);
  return {
    get: () => now,
    watch(changed: () => void): () => void {
      watching.add(changed);
      return () => void watching.delete(changed);
    },
    /** The learner goes back to an explanation. */
    on(message: string): void {
      read = message;
      look();
    },
    off(): void {
      read = null;
      show(null);
    },
  };
}
