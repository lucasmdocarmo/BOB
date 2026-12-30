// Escape in a lesson closes what is open in it, the last thing first, and then the lesson itself.
import { useEffect, useRef } from "react";
import { settingsWindow } from "../settings/store.ts";

/** Whether the settings lie over the lesson, or the board has taken its place to ask something: then no key is for the lesson. */
export const isCovered = (): boolean => settingsWindow.get() !== null || document.querySelector(".lesson")?.closest("[hidden]") != null;

/** Closes something in the lesson with Escape, while it is open. It hears the key before the lesson does, which leaves a used one alone. */
export function useEscape(isOpen: boolean, close: () => void): void {
  const now = useRef(close);
  useEffect(() => {
    now.current = close;
  });
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.isComposing || e.defaultPrevented || isCovered()) return;
      e.preventDefault();
      if (!e.repeat) now.current();
    };
    document.body.addEventListener("keydown", onKey, true);
    return () => document.body.removeEventListener("keydown", onKey, true);
  }, [isOpen]);
}
