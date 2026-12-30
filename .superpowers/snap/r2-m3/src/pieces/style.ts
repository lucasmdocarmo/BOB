// How a board looks: drawn by hand, or with icons. The pieces themselves say it, so an undo brings back the look too.
import { bobOf, isNewer, roleOf, type Body, type El, type Shown } from "./bob.ts";

type Line = Pick<El, "roughness" | "strokeWidth">;
/** The lines that BOB draws, and those of a drawn board from before they were strong. */
export const LINES = {
  icon: { roughness: 0, strokeWidth: 1 },
  before: { roughness: 1, strokeWidth: 1 },
  drawn: { roughness: 2, strokeWidth: 2 },
} as const satisfies Record<Shown | "before", Line>;
/** Whether a line is one of these. Rough or thick in any other way it was picked by hand. */
export const isLineOf = (which: keyof typeof LINES, { roughness, strokeWidth }: Line): boolean => roughness === LINES[which].roughness && strokeWidth === LINES[which].strokeWidth;

/** Excalidraw's numbers for how rough and how thick a line is, and for the letters: Helvetica, and Comic Shanns. `lineHeight` belongs to the letters. */
export const STYLES = {
  icon: { ...LINES.icon, fontFamily: 2, lineHeight: 1.15 },
  drawn: { ...LINES.drawn, fontFamily: 8, lineHeight: 1.25 },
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

/** What an element keeps of its line while it shows as icons do, where that does not tell how it was: how rough it was. */
export const roughAs = ({ customData, roughness }: Pick<El, "customData" | "roughness">): number | undefined => {
  const rough = (customData as { rough?: unknown } | undefined)?.rough;
  return typeof rough === "number" ? rough : roughness;
};
const without = ({ rough: _, ...rest }: Record<string, unknown>): Record<string, unknown> | undefined => (Object.keys(rest).length > 0 ? rest : undefined);

type Kept = Line & Pick<El, "customData">;
/**
 * How a line changes with the look. Back from the icons it is as rough and as thick as it was: a strong one is known by being thin and
 * flat then, one thicker by hand by its thickness, and for any other the element keeps it. `isTurning`: the board had the other look.
 */
function lineFor(to: Shown, e: El, isTurning: boolean): Kept {
  const { roughness, customData = {} } = e;
  if (to === "icon") {
    if (isLineOf("drawn", e)) return LINES.icon;
    if (roughness === LINES.icon.roughness) return isTurning ? { customData: { ...customData, rough: roughness } } : {};
    if (roughness !== LINES.before.roughness) return {};
    return { roughness: LINES.icon.roughness, ...(isLineOf("before", e) && { customData: { ...customData, rough: roughness } }) };
  }
  if (roughness !== LINES.icon.roughness) return {};
  if (customData.rough !== undefined) return { roughness: roughAs(e), customData: without(customData) };
  return isLineOf("icon", e) ? LINES.drawn : { roughness: LINES.before.roughness };
}

/** What changes on an element when the board takes this look. A value that is neither look's was picked by hand, and stays. */
export function styled(to: Shown, e: El, isTurning = false): Pick<El, "fontFamily" | "lineHeight"> & Kept {
  const { fontFamily, lineHeight } = STYLES[to];
  if (e.type === "text") return isOurs(e.fontFamily) && e.fontFamily !== fontFamily ? { fontFamily, lineHeight } : {};
  return RULED.has(e.type) && !FIXED.has(roleOf(e)) ? { ...lineFor(to, e, isTurning) } : {};
}
