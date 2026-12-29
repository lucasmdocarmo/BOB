// How far the learner is in a lesson: their place, what they guessed, and which answers they have seen. Kept on the device.
import { stepsOf, type Hard, type Lesson, type StepOf } from "./lesson.ts";

/** `at` is a chapter and a part of it, both from 0. `seen` has the hard parts whose answers show. */
export type Going = { at: [chapter: number, part: number]; guesses: Record<string, string>; seen: string[] };
export type Goes = {
  get(): Going;
  watch(changed: () => void): () => void;
  go(chapter: number, part: number): void;
  /** What the learner would do in this hard part. Nothing typed is no guess. */
  guess(of: string, text: string): void;
  /** What is typed there and not yet given as a guess. It holds until BOB is closed. */
  draft(of: string): string;
  type(of: string, text: string): void;
  show(hard: string): void;
  /** Forgets all of this lesson. */
  again(): void;
};

/** The lessons that BOB has, by the ids of their questions. Read only when one is opened. */
export const LESSONS: Readonly<Record<string, () => Promise<Lesson>>> = {
  // `wrongIn` has read it in a test: a file gives only plain texts, where the form has fixed words.
  "ticket-sales": () => import("../../lessons/ticket-sales.json", { with: { type: "json" } }).then((file) => file.default as unknown as Lesson),
};
export const hasLesson = (question: string): boolean => Object.hasOwn(LESSONS, question);

/** By lesson and hard part. Another opening of the lesson finds them too. */
const drafts = new Map<string, Map<string, string>>();

const STORE = "bob.lesson";
/** The form of a lesson that a kept place belongs to. In another one the same numbers are another part. */
const FORM: Lesson["v"] = 2;
const start = (): Going => ({ at: [0, 0], guesses: {}, seen: [] });
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";

/** What is kept of all lessons. What cannot be read counts as nothing. */
function kept(): Record<string, unknown> {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(STORE) ?? "{}");
    return isRecord(all) ? all : {};
  } catch {
    return {};
  }
}
function read(value: unknown): Going {
  if (!isRecord(value)) return start();
  const { v, at, guesses, seen } = value;
  return {
    at: v === FORM && Array.isArray(at) && at.length === 2 && at.every((each) => Number.isInteger(each)) ? (at as [number, number]) : [0, 0],
    guesses: isRecord(guesses) ? Object.fromEntries(Object.entries(guesses).filter((each): each is [string, string] => isText(each[1]))) : {},
    seen: Array.isArray(seen) ? seen.filter(isText) : [],
  };
}

export function goingIn(id: string): Goes {
  let now = read(kept()[id]);
  const watching = new Set<() => void>();
  const set = (next: Going) => {
    now = next;
    try {
      // Read again: another lesson can have been kept since.
      localStorage.setItem(STORE, JSON.stringify({ ...kept(), [id]: { v: FORM, ...next } }));
    } catch {
      // It holds until the lesson is closed.
    }
    for (const changed of [...watching]) changed();
  };
  return {
    get: () => now,
    watch(changed) {
      watching.add(changed);
      return () => void watching.delete(changed);
    },
    go: (chapter, part) => set({ ...now, at: [chapter, part] }),
    guess: (of, text) => {
      const words = text.trim();
      if (words) set({ ...now, guesses: { ...now.guesses, [of]: words } });
    },
    draft: (of) => drafts.get(id)?.get(of) ?? "",
    type: (of, text) => void drafts.set(id, (drafts.get(id) ?? new Map<string, string>()).set(of, text)),
    show: (hard) => set({ ...now, seen: [...new Set([...now.seen, hard])] }),
    again: () => {
      drafts.delete(id);
      set(start());
    },
  };
}

/** This place, or the beginning when the lesson does not have it. */
export const placeIn = (lesson: Lesson, [chapter, part]: Going["at"]): Going["at"] => (lesson.chapters[chapter]?.[part] ? [chapter, part] : [0, 0]);

/** What of a hard part may be on the page. Before that not even a screen reader finds it. */
export function shows({ id }: Hard, { seen }: Going): { marks: boolean; ways: boolean; theory: boolean } {
  const isSeen = seen.includes(id);
  return { marks: isSeen, ways: isSeen, theory: isSeen };
}

/** The step whose drawing belongs to a place: that of the part, or the last one before it. The step of a hard part would give its answer away. */
export function drawnBy(lesson: Lesson, [chapter, part]: Going["at"], seen: readonly string[]): StepOf | undefined {
  const passed = lesson.chapters.flatMap((parts, n) => parts.filter((_, at) => n < chapter || (n === chapter && at <= part)));
  const here = lesson.chapters[chapter]?.[part];
  const steps = passed.flatMap((each) => {
    if (each.is === "step") return [each.step];
    return each.is === "hard" && (each !== here || seen.includes(each.hard.id)) ? [each.hard.step] : [];
  });
  return steps.at(-1);
}

/** The last step that meets a need. */
export const stepBy = (lesson: Lesson, need: string): StepOf | undefined => stepsOf(lesson).filter(({ meets }) => meets.includes(need)).at(-1);
