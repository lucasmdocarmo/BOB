// How wide the learner wants the document and the chat. Remembered on the device, for every board. What a window has no room for is cut
// where it is shown (see layout.ts), and never here: in a larger window the panel has its width again.
import { CHAT, DOCUMENT, type Widths } from "./layout.ts";

const STORE = "bob.widths";
const USUAL: Widths = { document: DOCUMENT.usual, chat: CHAT.usual };

const within = (value: unknown, { usual, least, most }: typeof CHAT): number => (typeof value === "number" && Number.isFinite(value) ? Math.round(Math.max(least, Math.min(most, value))) : usual);

function remembered(): Widths {
  try {
    const kept = JSON.parse(localStorage.getItem(STORE) ?? "null") as Partial<Record<keyof Widths, unknown>> | null;
    return { document: within(kept?.document, DOCUMENT), chat: within(kept?.chat, CHAT) };
  } catch {
    return USUAL;
  }
}

let kept = remembered();
let now = kept;
const watching = new Set<() => void>();
const tell = () => {
  for (const changed of [...watching]) changed();
};

export const widths = {
  /** What was chosen last. */
  kept: (): Widths => kept,
  /** The same, and while an edge is pulled where it is by now. */
  now: (): Widths => now,
  watch(changed: () => void): () => void {
    watching.add(changed);
    return () => void watching.delete(changed);
  },
  /** An edge is on its way. Null: it goes back to where it was. */
  pull(to: Partial<Widths> | null): void {
    now = to ? { ...kept, ...to } : kept;
    tell();
  },
  keep(next: Partial<Widths>): void {
    kept = now = { ...kept, ...next };
    try {
      localStorage.setItem(STORE, JSON.stringify(kept));
    } catch {
      // It holds until BOB is closed.
    }
    tell();
  },
};
