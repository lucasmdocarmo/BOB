// Whether the learner wants the style panel beside the drawing. It is remembered on the device, for every board.
import { useSyncExternalStore } from "react";

const STORE = "bob.panel";

function remembered(): boolean {
  try {
    return localStorage.getItem(STORE) !== "hidden";
  } catch {
    return true;
  }
}

let isShown = remembered();
const watching = new Set<() => void>();
const watch = (changed: () => void) => {
  watching.add(changed);
  return () => void watching.delete(changed);
};

export function showPanel(on: boolean): void {
  isShown = on;
  try {
    localStorage.setItem(STORE, on ? "shown" : "hidden");
  } catch {
    // It holds until BOB is closed.
  }
  for (const changed of [...watching]) changed();
}

export const isPanelShown = (): boolean => isShown;
export const usePanel = (): boolean => useSyncExternalStore(watch, isPanelShown);
