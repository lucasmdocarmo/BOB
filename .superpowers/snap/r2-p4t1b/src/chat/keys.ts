// The keys that mean something in the chat's panel, beside those that its fields and buttons know themselves.
type Key = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey" | "repeat">;

/** So long, in milliseconds, Enter can still be meant for a button that has just given the focus away. */
export const TOO_LATE = 1000;

const withCmd = (e: Key): boolean => (e.metaKey || e.ctrlKey) && !e.altKey;

/** Undo and redo: from the messages too they are for the drawing, and they are the only keys that are. */
export const isUndo = (e: Key): boolean => withCmd(e) && e.key.toLowerCase() === "z";

export const isAll = (e: Key): boolean => withCmd(e) && !e.shiftKey && e.key.toLowerCase() === "a";

/** A key that would press a button, and is held since before: whoever holds it has not meant the button that has the focus now. */
export const isHeldPress = (e: Key): boolean => e.repeat && (e.key === "Enter" || e.key === " ");

/**
 * For a field that takes the focus from a button: the keys that went down in it. Enter that is still held from the press on that button
 * would write lines there. Every other key that is held goes on as it does anywhere, such as Tab.
 */
export function ownKeys() {
  const down = new Set<string>();
  return {
    onKeyDown(e: Key & Pick<KeyboardEvent, "code" | "preventDefault">): void {
      if (!e.repeat) down.add(e.code);
      else if (isHeldPress(e) && !down.has(e.code)) e.preventDefault();
    },
    onKeyUp: (e: Pick<KeyboardEvent, "code">): void => void down.delete(e.code),
    onBlur: (): void => down.clear(),
  };
}
