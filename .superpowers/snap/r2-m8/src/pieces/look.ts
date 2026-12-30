// The two looks of a board. Its background says which one it has, and a colour says by itself whether BOB gave it: nothing
// about colours is written into an element, so this also holds for copies and after an undo.

export type Look = "dark" | "light";
export type Colours = { canvas: string; ink: string; outer: { fill: string; line: string }; inner: { fill: string; line: string }; tagText: string };

/** `ink` is the pen a board starts with, and the colour of captions and arrows. The light one is Excalidraw's own black. */
export const LOOKS: Readonly<Record<Look, Colours>> = {
  dark: { canvas: "#121212", ink: "#e6e6e6", outer: { fill: "#deb85c14", line: "#8a7440" }, inner: { fill: "#7e8eff17", line: "#5b67b8" }, tagText: "#ffffff" },
  light: { canvas: "#ffffff", ink: "#1e1e1e", outer: { fill: "#be922817", line: "#8a6d2c" }, inner: { fill: "#5060d212", line: "#5f6bc4" }, tagText: "#ffffff" },
};

/** The luminance under which a background is dark. About there both inks are read equally well. */
const DARK_UNDER = 0.18;

/** The red, green, blue and opacity of `#rgb`, `#rrggbb` or `#rrggbbaa`, each from 0 to 1. Null for any other way to write a colour. */
function channels(colour: string): [number, number, number, number] | null {
  const digits = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(colour)?.[1];
  if (!digits) return null;
  const long = digits.length === 3 ? digits.replace(/./g, "$&$&") : digits;
  const share = (at: number) => parseInt(long.slice(at, at + 2), 16) / 255;
  return [share(0), share(2), share(4), long.length > 6 ? share(6) : 1];
}

/** How bright a colour is, from 0 for black to 1 for white: WCAG's relative luminance. */
function luminance([red, green, blue]: readonly [number, number, number, number]): number {
  const linear = (share: number) => (share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}

/**
 * The look a board's background means: dark when the background is darker than both inks can be read on equally well, a
 * relative luminance under 0.18. Anything that is no hex colour means light, which is Excalidraw's own.
 */
export function lookOf(background: unknown): Look {
  const colour = typeof background === "string" ? channels(background) : null;
  return colour && luminance(colour) < DARK_UNDER ? "dark" : "light";
}

/**
 * The colour that shows where a fill lies over a ground. `opacity`, from 0 to 1, counts with the fill's own. A fill that is no
 * hex colour ("navy") cannot be judged, so the ground counts as if the fill were not there.
 */
export function laidOver(fill: string, opacity: number, ground: string): string {
  const [over, under] = [channels(fill), channels(ground)];
  if (!over || !under) return ground;
  const share = opacity * over[3];
  const mixed = [0, 1, 2].map((n) => Math.round(255 * (over[n]! * share + under[n]! * (1 - share))));
  return `#${mixed.map((part) => part.toString(16).padStart(2, "0")).join("")}`;
}

/** A group's colours at a depth: outer at 0, 2 and 4, inner at 1 and 3. */
export function groupColours(look: Look, depth: number): { fill: string; line: string } {
  return depth % 2 === 0 ? LOOKS[look].outer : LOOKS[look].inner;
}

/** The look whose ink this is. A piece is made in the ink of its board, and has its other colours by that. */
export const lookOfInk = (ink: string): Look => (ink === LOOKS.dark.ink ? "dark" : "light");

/** A stroke colour as `look` wants it: the look's ink when it is the other look's ink, else itself. */
export function inkFor(look: Look, colour: string): string {
  const other = LOOKS[look === "dark" ? "light" : "dark"];
  return colour.toLowerCase() === other.ink ? LOOKS[look].ink : colour;
}

/** How well one colour can be read on another, from 1 to 21: WCAG's contrast. */
function contrast(one: string, two: string): number {
  const [deep = 0, pale = 0] = [one, two].map((colour) => luminance(channels(colour) ?? [1, 1, 1, 1])).sort((a, b) => a - b);
  return (pale + 0.05) / (deep + 0.05);
}

const GROUP_COLOURS: ReadonlySet<string> = new Set(
  Object.values(LOOKS).flatMap(({ outer, inner }) => [outer.fill, outer.line, inner.fill, inner.line]),
);
/** Whether a colour is one of the eight that BOB gives a group in either look. A group's colour that is none of them was picked by hand. */
export const isGroupColour = (colour: string): boolean => GROUP_COLOURS.has(colour.toLowerCase());

/**
 * The colour of the name on a tag, which has the colour of the group's line. On BOB's own lines it is white. On one that was
 * picked by hand it is white or the dark ink, whichever stands out more from what shows there: where the line lets it through,
 * that is `ground`, what lies under the tag. On a colour that cannot be judged, because it is no hex colour, it is white.
 */
export function nameOn(line: string, look: Look, ground: string): string {
  const { tagText } = LOOKS[look];
  if (isGroupColour(line) || (line !== "transparent" && !channels(line))) return tagText;
  const shows = laidOver(line, 1, ground);
  const dark = LOOKS.light.ink;
  return contrast(tagText, shows) >= contrast(dark, shows) ? tagText : dark;
}
