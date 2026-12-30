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
  /** It makes room for something else for a while, whatever the learner has chosen. That is not remembered. */
  let isAside = false;
  const watching = new Set<() => void>();
  const watch = (changed: () => void) => {
    watching.add(changed);
    return () => void watching.delete(changed);
  };
  const is = (): boolean => isShown && !isAside;
  const tell = () => {
    for (const changed of [...watching]) changed();
  };
  return {
    is,
    show(on: boolean): void {
      isShown = on;
      // Whoever calls it now wants it now.
      isAside = false;
      try {
        localStorage.setItem(store, on ? "shown" : "hidden");
      } catch {
        // It holds until BOB is closed.
      }
      tell();
    },
    setAside(aside: boolean): void {
      if (aside === isAside) return;
      isAside = aside;
      tell();
    },
    use: (): boolean => useSyncExternalStore(watch, is),
  };
}

export const { is: isPanelShown, show: showPanel, setAside: setPanelAside, use: usePanel } = shownAs("bob.panel");
export const { show: showKey, use: useKey } = shownAs("bob.key");
