// What the fields and the windows over the canvas have in common.
import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { NOTE_LIMIT, first } from "../pieces/bob.ts";

/**
 * Whether a key belongs to a word that is being composed (Chinese, Japanese, accents): its Enter ends the word and not the
 * field. WebKit has ended the composing by then, and marks the key with the code 229 instead.
 */
export const isComposing = (e: KeyboardEvent): boolean => e.nativeEvent.isComposing || e.keyCode === 229;

/**
 * As `onMouseDown` of BOB's buttons over the canvas: the focus stays where it is. With the focus on such a button, Delete,
 * the arrow keys and Cmd+V would no longer reach the drawing after a click.
 */
export const keepFocus = (e: MouseEvent): void => e.preventDefault();

/**
 * Gives the focus back to what had it before, and to the drawing when that is gone or was nothing at all. With the focus on
 * the page itself Cmd+C, Cmd+X and Cmd+V do nothing.
 */
export const focusOn = (before: Element | null): void => {
  if (before instanceof HTMLElement && before !== document.body) {
    before.focus({ preventScroll: true });
    if (document.activeElement === before) return;
  }
  document.querySelector<HTMLElement>(".excalidraw-container")?.focus({ preventScroll: true });
};

let measuring: CanvasRenderingContext2D | null = null;
/** How wide a field must be on the screen to show all that is typed in it, with room for the cursor at its end. */
export function neededWidth(field: HTMLInputElement): number {
  measuring ??= document.createElement("canvas").getContext("2d");
  if (!measuring) return 0;
  const { fontWeight, fontSize, fontFamily, paddingLeft, paddingRight } = getComputedStyle(field);
  measuring.font = `${fontWeight} ${fontSize} ${fontFamily}`;
  return Math.ceil(measuring.measureText(field.value).width + parseFloat(paddingLeft) + parseFloat(paddingRight)) + 2;
}

/** Where the up and down arrows go from one of `count` places, round and round. `at` is -1 beside them all. Null for any other key. */
export function goneTo(key: string, at: number, count: number): number | null {
  if (key === "ArrowDown") return (at + 1) % count;
  if (key === "ArrowUp") return at > 0 ? at - 1 : count - 1;
  return null;
}

/** As the `onKeyDown` of what holds a list of buttons, and maybe a field: the up and down arrows go through all of them. */
export function walk(e: KeyboardEvent<HTMLElement>): void {
  if (isComposing(e) || e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) return;
  const places = [...e.currentTarget.querySelectorAll<HTMLElement>("li button, input")];
  const to = goneTo(e.key, places.findIndex((place) => place === e.target), places.length);
  if (to === null) return;
  // Or the list scrolls as well, and in the field the cursor jumps.
  e.preventDefault();
  places[to]?.focus();
}

/**
 * What to keep of a note, or null when there is nothing new. `shown` is what the field held before the learner typed: an
 * untouched note stays as it is stored, however that is.
 */
export function noteToKeep(typed: string, shown: string, stored: string): string | null {
  const note = first(typed.trim(), NOTE_LIMIT);
  return typed === shown || note === stored ? null : note;
}

/**
 * Whether a field that says it has lost the focus has it still: then the window has lost it, and the learner comes back to
 * the field as it was.
 */
export const isWaiting = (field: Element): boolean => document.activeElement === field;

/** How each open field puts on the board what is typed in it. */
const open = new Set<() => void>();

/**
 * Puts on the board what is being typed, and leaves the field as it is. For whoever saves in what may be the last moment of
 * BOB. It is asked for, because the order in which the window tells its listeners is not the same in every browser.
 */
export function keepTyped(): void {
  if (open.size > 0) flushSync(() => open.forEach((keep) => keep()));
}

/** Calls `keep` when the board is about to be saved like that: then not every browser has told the field that it lost the focus. */
export function useKeepTyped(keep: () => void): void {
  const now = useRef(keep);
  useEffect(() => {
    now.current = keep;
  });
  useEffect(() => {
    const own = () => now.current();
    open.add(own);
    return () => void open.delete(own);
  }, []);
}

/**
 * Calls `leave` on a press anywhere else, before Excalidraw hears of that press. On it Excalidraw selects something else, and
 * a field would be gone, with what was typed, before it could lose the focus.
 */
export function useOutside(isInside: (target: Node) => boolean, leave: () => void): void {
  const now = useRef({ isInside, leave });
  useEffect(() => {
    now.current = { isInside, leave };
  });
  useEffect(() => {
    const press = ({ target }: PointerEvent) => {
      if (!(target instanceof Node) || !now.current.isInside(target)) now.current.leave();
    };
    window.addEventListener("pointerdown", press, true);
    return () => window.removeEventListener("pointerdown", press, true);
  }, []);
}
