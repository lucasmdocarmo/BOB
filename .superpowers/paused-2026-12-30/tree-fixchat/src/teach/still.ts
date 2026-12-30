// Whether macOS is set to "reduce motion". Then nothing here moves by itself, and what would have moved stands where it ends.
import { useSyncExternalStore } from "react";

const STILL = "(prefers-reduced-motion: reduce)";
const watch = (changed: () => void) => {
  const asks = matchMedia(STILL);
  asks.addEventListener("change", changed);
  return () => asks.removeEventListener("change", changed);
};

export const useStill = (): boolean => useSyncExternalStore(watch, () => matchMedia(STILL).matches);
