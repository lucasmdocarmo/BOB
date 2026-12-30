import type { BoardFile } from "../api/types.ts";
import { isIcon } from "../pieces/bob.ts";
import { LOOKS, lookOf, type Look } from "../pieces/look.ts";

export type Pictures = Readonly<Record<string, { id: string; mimeType: string; dataURL: string }>>;

/** The canvas a new board starts with. */
export const BLANK = LOOKS.light.canvas;
export const DARK = LOOKS.dark.canvas;

/** The look of a stored scene. White for a board never drawn on. Dark for one that cannot be read: in its place stands a message. */
export function storedLook(scene: string): Look {
  if (!scene) return "light";
  try {
    return lookOf((JSON.parse(scene) as { appState?: { viewBackgroundColor?: unknown } | null } | null)?.appState?.viewBackgroundColor);
  } catch {
    return "dark";
  }
}

/** The ids of the pictures that are the learner's own. The icons come with the app. */
export const ownFiles = (ids: readonly string[]): string[] => ids.filter((id) => !isIcon(id));

/**
 * The learner's pictures that elements still on the board show, as the library takes them. Excalidraw keeps a picture
 * after its element is erased, for undo; those are left out, or every save would carry them again.
 */
export function picturesInUse(elements: readonly { type: string; isDeleted?: boolean; fileId?: string | null }[], files: Pictures): BoardFile[] {
  const used = new Set(elements.flatMap((e) => (!e.isDeleted && e.type === "image" && e.fileId ? [e.fileId] : [])));
  return ownFiles([...used]).flatMap((id) => {
    const file = files[id];
    return file ? [{ file_id: file.id, mime: file.mimeType, data_url: file.dataURL }] : [];
  });
}

// Inputs that take no text: Excalidraw's style panel has sliders and choices.
const NO_TEXT = ["range", "radio", "checkbox", "button", "color", "file"].map((type) => `input[type="${type}"]`).join(", ");

/** Whether a key or a click is meant for a text field, Excalidraw's own included: those keep the keys and the menu of a text field. */
export const inTextField = (target: EventTarget | null): boolean => {
  const field = target instanceof Element ? target.closest("input, textarea, [contenteditable]") : null;
  return field !== null && !field.matches(NO_TEXT);
};

/** Whether a key is meant for the drawing: nothing has the focus, or something of Excalidraw's has it. */
export const forDrawing = (target: EventTarget | null): boolean => target === document.body || (target instanceof Element && target.closest(".excalidraw") !== null);

const CONTROLS = `button, a[href], select, summary, [role="button"], [role="menuitem"], [role="option"], [role="tab"], ${NO_TEXT}`;

/** Whether Enter is for a control that has the focus, one of Excalidraw's tools too: there it presses that control. */
export const onControl = (target: EventTarget | null): boolean => target instanceof Element && target.closest(CONTROLS) !== null;

/**
 * For BOB's own parts on a screen with a canvas, as their `onKeyDown`. Excalidraw listens on the whole page: without
 * this, Enter on a button opens a text editor in the selected shape, and Delete erases the drawing behind a question.
 * A key with Cmd or Ctrl still passes, so that undo works from anywhere; but not from a text field, where it is for the words.
 */
export const keepKeys = (e: { target: EventTarget | null; metaKey: boolean; ctrlKey: boolean; stopPropagation: () => void }): void => {
  if ((!e.metaKey && !e.ctrlKey) || inTextField(e.target)) e.stopPropagation();
};

/** Whether the focus is in a question of BOB's, which stands before something is lost. Of the keys only undo and redo go on from there. */
export const onQuestion = (target: EventTarget | null): boolean => target instanceof Element && target.closest('[role="alertdialog"]') !== null;

/** Whether the focus is in something of BOB's that lies over the drawing: Escape closes that, and nothing beside the drawing. */
export const onLayer = (target: EventTarget | null): boolean => target instanceof Element && target.closest(".layer") !== null;

/**
 * Ends what is being typed, a name or a note of BOB's or a text on the canvas, by taking the focus from its field. Excalidraw
 * tells of that change only once it has drawn it, so whoever saves the drawing next waits for this.
 */
export async function finishTyping(): Promise<void> {
  const focused = document.activeElement;
  if (!(focused instanceof HTMLElement) || !inTextField(focused)) return;
  focused.blur();
  await new Promise<void>((done) => setTimeout(done));
}
