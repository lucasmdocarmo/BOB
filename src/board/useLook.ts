import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { Bob } from "../canvas/bob.ts";
import { storedLook } from "../canvas/scene.ts";
import type { Shown } from "../pieces/bob.ts";
import type { Look } from "../pieces/look.ts";

/**
 * The look of the board that is open. What lies on or over the canvas has it, by the class `on-light` or `on-dark` around them; the
 * page has its own. `bob` knows it once the canvas is there. Until then it is that of `scene`.
 */
export function useLook(scene: string, bob: Bob | null): Look {
  const stored = useMemo(() => storedLook(scene), [scene]);
  const watch = useCallback((changed: () => void) => bob?.watch(changed) ?? (() => {}), [bob]);
  return useSyncExternalStore(watch, () => bob?.view().look ?? stored);
}

/** Whether the board that is open is drawn or shows icons. */
export function useStyle(bob: Bob | null): Shown {
  const watch = useCallback((changed: () => void) => bob?.watch(changed) ?? (() => {}), [bob]);
  return useSyncExternalStore(watch, () => bob?.view().style ?? "drawn");
}
