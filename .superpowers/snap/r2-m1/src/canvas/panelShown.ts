// What of BOB's own over the drawing the learner wants to see: the style panel beside it, and the key of the colours under it. It is
// remembered on the device, for every board.
import { useSyncExternalStore } from "react";

function shownAs(store: string) {
  const remembered = (): boolean => {
    try {
      return localStorage.getItem(store) !== "hidden";
    } catch {
      return true;
    }
  };
  let isShown = remembered();
  const watching = new Set<() => void>();
  const watch = (changed: () => void) => {
    watching.add(changed);
    return () => void watching.delete(changed);
  };
  const is = (): boolean => isShown;
  return {
    is,
    show(on: boolean): void {
      isShown = on;
      try {
        localStorage.setItem(store, on ? "shown" : "hidden");
      } catch {
        // It holds until BOB is closed.
      }
      for (const changed of [...watching]) changed();
    },
    use: (): boolean => useSyncExternalStore(watch, is),
  };
}

export const { is: isPanelShown, show: showPanel, use: usePanel } = shownAs("bob.panel");
export const { show: showKey, use: useKey } = shownAs("bob.key");
