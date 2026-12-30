// What the learner wants to see of an attempt: its document, the canvas, or both. Remembered on the device, for every attempt.
import type { Wants } from "./layout.ts";

export type View = Wants["view"];

export const VIEWS: readonly { id: View; name: string }[] = [
  { id: "document", name: "Document" },
  { id: "both", name: "Both" },
  { id: "canvas", name: "Canvas" },
];
const STORE = "bob.view";

function remembered(): View {
  try {
    const kept = localStorage.getItem(STORE);
    return VIEWS.find(({ id }) => id === kept)?.id ?? "both";
  } catch {
    return "both";
  }
}

let shown = remembered();
const watching = new Set<() => void>();

export const view = {
  get: (): View => shown,
  watch(changed: () => void): () => void {
    watching.add(changed);
    return () => void watching.delete(changed);
  },
  set(next: View): void {
    shown = next;
    try {
      localStorage.setItem(STORE, next);
    } catch {
      // It holds until BOB is closed.
    }
    for (const changed of [...watching]) changed();
  },
};
