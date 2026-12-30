// Whether the learner wants the chat beside the drawing, and where the chat and the document of an attempt stand in the window as it
// is now. The choice is remembered on the device, for every board.
import { useSyncExternalStore } from "react";
import { layoutOf, type Layout, type Wants } from "../challenge/layout.ts";

const STORE = "bob.chat";

function remembered(): boolean {
  // Before there is a choice, it shows where it takes nothing from the drawing.
  const hasRoom = () => layoutOf(innerWidth, { view: "canvas", chat: true }).chat === "beside";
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
  return () => window.removeEventListener("resize", changed);
};

/** What stands where. While Earlier versions are open they have the chat's place, and the document is there only where all three have room beside each other. */
function placed({ view, chat, versions }: Wants & { versions: boolean }): Layout {
  if (!versions) return layoutOf(innerWidth, { view, chat });
  const hasRoom = view !== "canvas" && layoutOf(innerWidth, { view: "both", chat: true }).chat === "beside";
  return { document: hasRoom ? "beside" : "gone", chat: "gone" };
}

/** As words, so that a window whose edge is dragged draws nothing anew until something has to move. */
export function useLayout(wants: Wants & { versions: boolean }): Layout {
  return JSON.parse(useSyncExternalStore(watchWidth, () => JSON.stringify(placed(wants)))) as Layout;
}
