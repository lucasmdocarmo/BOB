// The letters of a drawn board. Excalidraw adds a font to the page only once it draws or exports with it, and until the font is
// there it measures with another one: names would be cut, or stick out of their boxes.
import { exportToCanvas } from "@excalidraw/excalidraw";
import { STYLES } from "../pieces/style.ts";
import { make } from "./elements.ts";

/** So long a board waits for its letters before it opens without them. */
const MOST = 3000;
const FONT = '16px "Comic Shanns"';

let there = false;
let coming: Promise<boolean> | null = null;

async function brought(): Promise<boolean> {
  try {
    const elements = make([{ id: "letter", type: "text", x: 0, y: 0, width: 0, height: 0, text: "a", fontSize: 16, fontFamily: STYLES.drawn.fontFamily }]);
    // Into a canvas: into an SVG it exports without adding the font, when it does not have to write the font into it.
    await exportToCanvas({ elements: elements as never, files: null });
    there = (await document.fonts.load(FONT)).length > 0;
  } catch (e) {
    console.warn("The lettering of drawn boards could not be loaded.", e);
  }
  // Another board tries again.
  if (!there) coming = null;
  return there;
}

/** Whether words are measured right by now. */
export const isLetteringThere = (): boolean => there;
/** Once the letters are there, however late. False when they do not come. */
export const letteringComes = (): Promise<boolean> => (coming ??= brought());
/** Waits for the letters, but not for long. It never fails. */
export const lettering = (): Promise<void> => Promise.race([letteringComes().then(() => {}), new Promise<void>((done) => setTimeout(done, MOST))]);
