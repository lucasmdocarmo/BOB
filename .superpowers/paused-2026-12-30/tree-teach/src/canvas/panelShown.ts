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
/** It makes room for something else for a while, whatever the learner has chosen. That is not remembered. */
let isAside = false;
const watching = new Set<() => void>();
const watch = (changed: () => void) => {
  watching.add(changed);
  return () => void watching.delete(changed);
};

export function showPanel(on: boolean): void {
  isShown = on;
  // Whoever calls it now wants it now.
  isAside = false;
  try {
    localStorage.setItem(STORE, on ? "shown" : "hidden");
  } catch {
    // It holds until BOB is closed.
  }
  for (const changed of [...watching]) changed();
}

export function setPanelAside(aside: boolean): void {
  if (aside === isAside) return;
  isAside = aside;
  for (const changed of [...watching]) changed();
}

export const isPanelShown = (): boolean => isShown && !isAside;
export const usePanel = (): boolean => useSyncExternalStore(watch, isPanelShown);
