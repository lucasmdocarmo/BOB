import { useCallback, useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import type { Bob } from "../canvas/bob.ts";
import { storedLook } from "../canvas/scene.ts";
import type { Shown } from "../pieces/bob.ts";
import type { Look } from "../pieces/look.ts";

/**
 * The look of the board that is open, which the whole page has as long as it is: the class `light`, for the styles. `bob`
 * knows it once the canvas is there. Until then, and for an earlier version, it is that of `scene`.
 */
export function useLook(scene: string, bob: Bob | null): Look {
  const stored = useMemo(() => storedLook(scene), [scene]);
  const watch = useCallback((changed: () => void) => bob?.watch(changed) ?? (() => {}), [bob]);
  const look = useSyncExternalStore(watch, () => bob?.view().look ?? stored);
  // Before the page is painted, or a light board would open with a dark flash around it.
  useLayoutEffect(() => {
    const { classList } = document.documentElement;
    classList.toggle("light", look === "light");
    return () => classList.remove("light");
  }, [look]);
  return look;
}

/** Whether the board that is open is drawn or shows icons. */
export function useStyle(bob: Bob | null): Shown {
  const watch = useCallback((changed: () => void) => bob?.watch(changed) ?? (() => {}), [bob]);
  return useSyncExternalStore(watch, () => bob?.view().style ?? "drawn");
}
