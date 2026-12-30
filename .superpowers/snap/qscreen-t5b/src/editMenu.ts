// Undo, Redo and Select All of the Mac's Edit menu. Tauri's ready-made items go to WebKit, which undoes only what was typed
// in a field, and marks the words of the page. So the menu (`src-tauri/src/menu.rs`) tells the page which one was chosen.
import { inTextField } from "./canvas/scene.ts";

/** The keys of each, by the name that the menu and `execCommand` have for it. */
export const EDITS: Readonly<Record<string, { key: string; code: string; shiftKey?: boolean }>> = {
  undo: { key: "z", code: "KeyZ" },
  redo: { key: "z", code: "KeyZ", shiftKey: true },
  selectAll: { key: "a", code: "KeyA" },
};

/**
 * Does what the item's keys do, where the focus is: on a board they reach BOB and Excalidraw as if they had been pressed.
 * A text field leaves them to the browser, so there the item is for its words. Anywhere else nobody takes them.
 *
 * The keys themselves come here only when that is so. WebKit gives a key to the page first, and to the menu only when the
 * page has not taken it: one press never does two things.
 */
export function chosenInMenu(item: string): void {
  const keys = Object.hasOwn(EDITS, item) ? EDITS[item] : undefined;
  if (!keys) return;
  const at = document.activeElement ?? document.body;
  const isFree = at.dispatchEvent(new KeyboardEvent("keydown", { ...keys, metaKey: true, bubbles: true, cancelable: true, composed: true }));
  if (isFree && inTextField(at)) document.execCommand(item);
}
