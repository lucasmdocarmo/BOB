// The keys that BOB takes from Excalidraw 0.18.1: those that would break a piece, and those of features that BOB leaves out.
import type { How } from "./align.ts";

/**
 * `meta` is Cmd alone, `event.metaKey`. On a Mac, Excalidraw does not look at Ctrl for any key in here: Ctrl+S does what S
 * does. So Ctrl has no field, and a key held with it is judged as the key without it.
 */
export type Key = { key: string; code: string; meta: boolean; shift: boolean; alt: boolean };
/** What BOB does with a key in place of Excalidraw. */
export type Does = "stop" | "rename" | "wrap" | "erase" | "cut" | { align: How };

/** A key's name, a letter in lower case. With Alt held a Mac puts another sign in `key`, so the name is then read from the key's place. */
function nameOf({ key, code, alt }: Key): string {
  if (alt) return code.startsWith("Key") ? code.slice(3).toLowerCase() : code;
  return key.length === 1 ? key.toLowerCase() : key;
}

/** What BOB does with a key in place of Excalidraw. Null lets Excalidraw have it. `hidden`: the style panel is hidden. */
export function keyFor(key: Key, on: { bob: boolean; one: "piece" | "group" | null; typing: boolean; hidden?: boolean }): Does | null {
  if (on.typing) return null;
  const align = howFor(key);
  if (align) return { align };
  const does = on.bob ? onOwn(key, on.one) : null;
  return does ?? (isLeftOut(key) || (on.hidden && opensPicker(key)) ? "stop" : null);
}

/**
 * The colours of the stroke and of the ground, and the fonts. These pickers open beside the panel: with that hidden nobody sees
 * them, and they take the next keys all the same. With Shift, S and G pick a colour from the board, which needs no panel.
 */
function opensPicker(key: Key): boolean {
  const { meta, shift, alt } = key;
  if (meta) return false;
  const sign = key.key.toLowerCase();
  return shift ? sign === "f" : !alt && (sign === "s" || sign === "g");
}

const EDGES: Readonly<Record<string, How>> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "top", ArrowDown: "bottom" };

/** How a key lines things up. Excalidraw's own keys for it, on what is drawn by hand too: it knows nothing of what belongs together. */
function howFor(key: Key): How | null {
  const { code, meta, shift, alt } = key;
  if (meta) return (shift && EDGES[nameOf(key)]) || null;
  if (!alt || shift) return null;
  return code === "KeyH" ? "across" : code === "KeyV" ? "down" : null;
}

/** With one of BOB's parts selected. */
function onOwn(key: Key, one: "piece" | "group" | null): Does | null {
  const { meta, shift, alt } = key;
  const name = nameOf(key);
  if (meta && !alt && name === "g") return shift ? "stop" : "wrap";
  if (meta && !alt && !shift && name === "x") return "cut";
  if (!meta && name === "Enter") return one ? "rename" : "stop";
  if (!meta && (name === "Delete" || name === "Backspace")) return "erase";
  return isFlip(key) || isStyle(key) || isOther(key) ? "stop" : null;
}

/** Shift+H and Shift+V flip. Excalidraw reads these from the key's place, and flips with Cmd+Shift+H as well. */
export const isFlip = ({ code, meta, shift }: Key) => shift && (code === "KeyH" || (code === "KeyV" && !meta));

/** The colour pickers, the fonts, the size of text, and a style copied or pasted. */
function isStyle(key: Key): boolean {
  const { meta, shift, alt } = key;
  const name = nameOf(key);
  if (meta && alt) return name === "c" || name === "v";
  if (meta && shift) return [",", "<", ".", ">"].includes(name);
  if (alt) return false;
  if (name === "i") return !shift; // with Cmd too: Excalidraw asks for nothing but the "i"
  if (meta) return false;
  return name === "s" || name === "g" || (shift && name === "f");
}

/** Lock, link, and the arrow keys with Cmd, which add boxes for a flowchart. */
function isOther(key: Key): boolean {
  const name = nameOf(key);
  return key.meta && ((key.shift && name === "l") || name === "k" || name.startsWith("Arrow"));
}

/** The help, frames, the laser, the search, saving to a file, exporting a picture, and the panel in which sizes can be typed. */
function isLeftOut(key: Key): boolean {
  const { meta, shift, alt } = key;
  const name = nameOf(key);
  if (name === "?" || (alt && name === "Slash")) return true; // Excalidraw's help opens with any "?", whatever is held
  if (alt && shift && name === "c") return true; // it copies the drawing as a picture, with Cmd held or not
  if (meta) return shift ? name === "s" || name === "e" : name === "f";
  return !shift && !alt && (name === "f" || name === "k");
}

// The places of keys, which are the same with Shift and Alt: the zoom, the order, the grid, lining up and the boxes of a flowchart,
// the bends of a line, and the dialog that clears the board.
const PLACES: ReadonlySet<string> = new Set([
  ...["Digit0", "Numpad0", "Equal", "NumpadAdd", "Minus", "NumpadSubtract", "BracketLeft", "BracketRight", "Quote"],
  ...["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Enter", "NumpadEnter", "Backspace", "Delete"],
]);

/**
 * Whether a key with Cmd does something in the drawing, by Excalidraw or by BOB in its place, and no menu of the app has it
 * (`src-tauri/src/menu.rs`, with Ctrl+Cmd+F and Cmd+Alt+H of the items that Tauri has ready). Where the drawing is not to hear such
 * a key it is taken all the same: one that nobody takes makes the Mac play its warning sound.
 */
export function isOnlyDrawings(key: Key & { ctrl: boolean }): boolean {
  const { code, meta, ctrl, shift, alt } = key;
  if (!meta || ctrl) return false;
  const names = alt ? "cv" : shift ? "deghkls,<.>?" : "defgikps";
  const name = nameOf(key);
  return PLACES.has(code) || (name.length === 1 && names.includes(name));
}
