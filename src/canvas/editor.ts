// Every call into Excalidraw that the canvas needs. Excalidraw is loaded only when a board opens, and its fonts' path
// is set before it.
import "./excalidrawAssets.ts";
import "@excalidraw/excalidraw/index.css";
import { CaptureUpdateAction, hashElementsVersion, restore, serializeAsJSON } from "@excalidraw/excalidraw";
import type { BinaryFileData, BinaryFiles, ExcalidrawImperativeAPI, ExcalidrawInitialDataState, ExcalidrawProps } from "@excalidraw/excalidraw/types";
import type { BoardFile } from "../api/types.ts";
import { iconOf } from "../catalogue/catalogue.ts";
import { iconFile } from "../catalogue/icons.ts";
import { leadsNowhere } from "../pieces/attach.ts";
import { isIcon, type El } from "../pieces/bob.ts";
import { withIcons } from "../pieces/icons.ts";
import { LOOKS, lookOf } from "../pieces/look.ts";
import { STYLES, styleOf } from "../pieces/style.ts";
import type { Snapshot } from "../saving/saver.ts";
import { BLANK, ownFiles, picturesInUse, type Pictures } from "./scene.ts";

export {
  CaptureUpdateAction,
  Excalidraw,
  MainMenu,
  convertToExcalidrawElements,
  exportToClipboard,
  hashElementsVersion,
  mutateElement,
  newElementWith,
  viewportCoordsToSceneCoords,
} from "@excalidraw/excalidraw";
export type Editor = ExcalidrawImperativeAPI;
/** What Excalidraw gives with every report: the elements, its state, and the pictures it holds. */
export type Report = Parameters<NonNullable<ExcalidrawProps["onChange"]>>;
export type { PointerDownState } from "@excalidraw/excalidraw/types";

/** Excalidraw does not save these with a board, so every board opens with them, and with the ink and the lines of its look. Words are written as on the pieces, in Excalidraw's "Small". */
const PEN = { currentItemArrowType: "elbow", currentItemFontSize: 16 } as const;

/** The files of the icons that show on these elements, but for those that are `known`. */
export function iconFiles(elements: readonly El[], known: ReadonlySet<string>): BinaryFileData[] {
  const ids = elements.flatMap((e) => (!e.isDeleted && isIcon(e.fileId) && !known.has(e.fileId) ? [e.fileId] : []));
  // Excalidraw's types want ids and data that only it can have made.
  return [...new Set(ids)].map((id) => iconFile(id) as BinaryFileData);
}

/**
 * A stored scene and its pictures, as Excalidraw takes them to start with. It throws when the scene cannot be read as
 * a drawing.
 */
export function opened(scene: string, files: BoardFile[]): ExcalidrawInitialDataState {
  const stored = scene ? (JSON.parse(scene) as { elements?: unknown; appState?: unknown }) : { elements: [], appState: { viewBackgroundColor: BLANK } };
  // A scene without a list of elements is not a drawing. Excalidraw would show it as an empty board, which the next
  // stroke would then save over it.
  if (!Array.isArray(stored.elements)) throw new Error("This scene has no list of elements.");
  // Excalidraw checks and mends what it is given; the types it wants are its own.
  const { elements: restored, appState } = restore({ elements: stored.elements, appState: stored.appState ?? null } as never, null, null);
  // Boards were stored with arrows that nobody can see. Here there is no undo yet that could want one back.
  // And with the icons of the packs that were there then. Put right here, it is no change of the board.
  const elements = withIcons(restored.filter((e) => !leadsNowhere(e)), iconOf);
  const { roughness, strokeWidth, fontFamily } = STYLES[styleOf(elements as readonly El[], "drawn")];
  const pictures = Object.fromEntries(files.map((f) => [f.file_id, { id: f.file_id, mimeType: f.mime, dataURL: f.data_url, created: Date.now() }]));
  const icons = Object.fromEntries(iconFiles(elements, new Set(Object.keys(pictures))).map((f) => [f.id, f]));
  return {
    elements,
    appState: { ...appState, ...PEN, currentItemRoughness: roughness, currentItemStrokeWidth: strokeWidth, currentItemFontFamily: fontFamily, currentItemStrokeColor: LOOKS[lookOf(appState.viewBackgroundColor)].ink },
    files: { ...pictures, ...icons } as BinaryFiles,
    scrollToContent: true,
  };
}

/**
 * What tells one drawing from another: the elements that show, the background, and how many pictures of the learner's
 * there are. An element that is erased, or a text without a letter, does not count: a double click on the canvas makes
 * such a text. Nor does an icon, which arrives with the first piece that shows it.
 */
export function fingerprint([elements, appState, files]: Report): string {
  const shown = elements.filter((e) => !e.isDeleted && !(e.type === "text" && !e.text));
  return `${hashElementsVersion(shown)}:${appState.viewBackgroundColor}:${ownFiles(Object.keys(files)).length}`;
}

/**
 * A report as the library keeps it: the scene without what is erased, and the pictures that the scene shows. A line of which
 * nothing can be seen is left out too: with one click made and the second to come, there is one.
 */
export function snapshotOf([elements, appState, files]: Report): Snapshot {
  const live = elements.filter((e) => !e.isDeleted && !leadsNowhere(e));
  // Excalidraw writes it with line breaks and spaces, which a scene of some megabytes need not carry.
  const scene = JSON.stringify(JSON.parse(serializeAsJSON(live, appState, {}, "database")));
  return { scene, files: picturesInUse(live, files as Pictures) };
}

/** A key for Excalidraw, as if it had been pressed on the drawing: for what it does by a key alone. */
export function press(key: string, held: { metaKey?: boolean; shiftKey?: boolean } = {}): void {
  document.querySelector(".excalidraw-container")?.dispatchEvent(new KeyboardEvent("keydown", { key, ...held, bubbles: true, cancelable: true }));
}

/**
 * Makes a step for undo of what Excalidraw has changed in place without one, as it does for the arrow keys; or of these
 * elements, which take that in. When there is nothing of the kind, there is no step.
 *
 * It must come before any step from code. Excalidraw takes an element that is newer on the canvas than in its undo store
 * for one that is still being changed, and leaves it out of `updateScene`'s step: no undo would bring back what was done to it.
 */
export function settle(editor: Editor, elements = editor.getSceneElementsIncludingDeleted()): void {
  const before = editor.getSceneElementsIncludingDeleted();
  // On an empty canvas nothing is newer. Excalidraw draws only after both calls, so nobody sees it empty.
  editor.updateScene({ elements: [] });
  try {
    editor.updateScene({ elements, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
  } catch (e) {
    editor.updateScene({ elements: before });
    throw e;
  }
}
