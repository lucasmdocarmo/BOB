// How a board looks: drawn by hand, or with icons. The pieces themselves say it, so an undo brings back the look too.
import { bobOf, isNewer, roleOf, type Body, type El, type Shown } from "./bob.ts";

/** Excalidraw's numbers for how rough a line is, and for the letters: Helvetica, and Comic Shanns. `lineHeight` belongs to the letters. */
export const STYLES = {
  icon: { roughness: 0, fontFamily: 2, lineHeight: 1.15 },
  drawn: { roughness: 1, fontFamily: 8, lineHeight: 1.25 },
} as const satisfies Record<Shown, object>;

/** The look of a piece. One from before there were drawn pieces says nothing, and shows its icon. */
export const shownBy = ({ shown }: Pick<Body, "shown">): Shown => (shown === "drawn" ? "drawn" : "icon");

/** The look of a board: that of the hindmost piece that did not choose alone. `empty` is for a board without one. */
export function styleOf(all: readonly El[], empty: Shown): Shown {
  for (const e of all) {
    if (e.isDeleted || roleOf(e) !== "body" || isNewer(e)) continue;
    const bob = bobOf(e) as Body;
    if (!bob.alone) return shownBy(bob);
  }
  return empty;
}

const isOurs = (family: number | undefined): boolean => family === STYLES.icon.fontFamily || family === STYLES.drawn.fontFamily;
/** The letters that words should have: the look's, unless others were picked by hand. */
export const lettersFor = (to: number, now: number | undefined): number => (now === undefined || isOurs(now) ? to : now);

const RULED: ReadonlySet<string> = new Set(["rectangle", "ellipse", "diamond", "arrow", "line"]);
/** Parts whose lines never change: a body and a tag have none, and an outline is always a sketch. */
const FIXED: ReadonlySet<unknown> = new Set(["body", "tag", "outline"]);

/** What changes on an element when the board takes this look. A value that is neither look's was picked by hand, and stays. */
export function styled(to: Shown, e: El): Pick<El, "roughness" | "fontFamily" | "lineHeight"> {
  const { roughness, fontFamily, lineHeight } = STYLES[to];
  if (e.type === "text") return isOurs(e.fontFamily) && e.fontFamily !== fontFamily ? { fontFamily, lineHeight } : {};
  const other = STYLES[to === "drawn" ? "icon" : "drawn"].roughness;
  return RULED.has(e.type) && !FIXED.has(roleOf(e)) && e.roughness === other ? { roughness } : {};
}
