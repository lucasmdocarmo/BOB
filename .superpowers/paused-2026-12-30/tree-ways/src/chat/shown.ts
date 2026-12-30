// Whether the learner wants the chat beside the drawing, and where the chat and the document of an attempt stand in the window as it
// is now. The choice is remembered on the device, for every board.
import { useSyncExternalStore } from "react";
import { fitted, layoutOf, type Layout, type Wants, type Widths } from "../challenge/layout.ts";
import { widths } from "../challenge/widths.ts";

const STORE = "bob.chat";

function remembered(): boolean {
  // Before there is a choice, it shows where it takes nothing from the drawing.
  const wants: Wants = { view: "canvas", chat: true };
  const hasRoom = () => layoutOf(innerWidth, wants, fitted(innerWidth, wants, widths.kept())).chat === "beside";
  try {
    const kept = localStorage.getItem(STORE);
    return kept === null ? hasRoom() : kept !== "hidden";
  } catch {
    return hasRoom();
  }
}

let isShown = remembered();
const watching = new Set<() => void>();
const watch = (changed: () => void) => {
  watching.add(changed);
  return () => void watching.delete(changed);
};

export function showChat(on: boolean): void {
  isShown = on;
  try {
    localStorage.setItem(STORE, on ? "shown" : "hidden");
  } catch {
    // It holds until BOB is closed.
  }
  for (const changed of [...watching]) changed();
}

export const useChatShown = (): boolean => useSyncExternalStore(watch, () => isShown);

const watchWidth = (changed: () => void) => {
  window.addEventListener("resize", changed);
  const stop = widths.watch(changed);
  return () => {
    window.removeEventListener("resize", changed);
    stop();
  };
};

/**
 * What stands where, and how wide the panels are. As words, so that a window whose edge is dragged draws nothing anew until something
 * has to move. While a panel's edge is pulled `wide` stays as it was: the edge itself gives the style sheets the width.
 */
export function useLayout(wants: Wants): { at: Layout; wide: Widths } {
  return JSON.parse(
    useSyncExternalStore(watchWidth, () => JSON.stringify({ at: layoutOf(innerWidth, wants, fitted(innerWidth, wants, widths.now())), wide: fitted(innerWidth, wants, widths.kept()) })),
  ) as { at: Layout; wide: Widths };
}

/** How wide one panel is in this window, at every moment. */
export const useWidth = (of: keyof Widths, wants: Wants): number => useSyncExternalStore(watchWidth, () => fitted(innerWidth, wants, widths.now())[of]);
