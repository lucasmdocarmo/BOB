// A group as Excalidraw's elements: a rectangle, and a tag in its corner with the title inside.
import { enclosing, type Box, type Shown, type Skeleton } from "./bob.ts";
import { familyOf, type Family } from "./piece.ts";
import { STYLES } from "./style.ts";

/**
 * A new group is `width` by `height`. `pad` is the room it leaves around what it is drawn around, `padTop` the room above,
 * for the tag. The tag lies at `tagLeft` and `tagTop` from the corner, with `tagPad` on both sides of its title.
 */
export const GROUP = { width: 320, height: 200, minWidth: 120, minHeight: 80, pad: 24, padTop: 44, tagLeft: 10, tagTop: 10, tagHeight: 22, tagPad: 10, font: 12 } as const;

/** Straight lines, flat fills and round corners. */
const FLAT = { type: "rectangle", roughness: 0, strokeWidth: 1, fillStyle: "solid", roundness: { type: 3 } } as const;

/** The line of a group's rectangle. A service boundary is dashed: it is no place where things run. */
export const lineStyle = (group: string): "dashed" | "solid" => (group === "boundary" ? "dashed" : "solid");

/**
 * The tag of the group whose rectangle is at `box`, with its title. `line` is the colour of the rectangle's line. It has no
 * width: Excalidraw then makes it as wide as the title. In one that is too narrow it would break the title.
 */
export function tagSkeleton({ owner, groupIds }: Family, box: Omit<Box, "id">, label: string, line: string, tagText: string, shown: Shown = "icon"): Skeleton {
  return {
    ...FLAT,
    id: `${owner}-tag`,
    x: box.x + GROUP.tagLeft,
    y: box.y + GROUP.tagTop,
    height: GROUP.tagHeight,
    strokeColor: "transparent",
    backgroundColor: line,
    groupIds: [...groupIds],
    customData: { bob: { v: 1, role: "tag", owner } },
    // Excalidraw makes the title from this and keeps the id, the group and the data given here.
    label: {
      id: `${owner}-title`,
      text: label,
      fontSize: GROUP.font,
      fontFamily: STYLES[shown].fontFamily,
      strokeColor: tagText,
      groupIds: [...groupIds],
      customData: { bob: { v: 1, role: "title", owner } },
    },
  };
}

/** A group: its rectangle (`${owner}-group`), then its tag (`${owner}-tag`) with the title inside. A service boundary has a dashed line. */
export function groupSkeletons(g: {
  owner: string;
  /** The type of the group. */
  group: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  line: string;
  tagText: string;
  /** The look of the board. */
  shown?: Shown;
}): Skeleton[] {
  const family = familyOf(g.owner);
  const place = { x: g.x, y: g.y, width: g.width, height: g.height };
  const box: Skeleton = {
    ...FLAT,
    roughness: STYLES[g.shown ?? "icon"].roughness,
    id: `${g.owner}-group`,
    ...place,
    strokeColor: g.line,
    strokeStyle: lineStyle(g.group),
    backgroundColor: g.fill,
    groupIds: [...family.groupIds],
    customData: { bob: { v: 1, role: "group", owner: g.owner, group: g.group, label: g.label, note: "" } },
  };
  return [box, tagSkeleton(family, place, g.label, g.line, g.tagText, g.shown)];
}

/** The rectangle of a group drawn around these boxes, of which there must be one: 24 to the sides and below, 44 above for the tag. */
export function around(boxes: readonly Omit<Box, "id">[]): Omit<Box, "id"> {
  const inner = enclosing(boxes);
  return {
    x: inner.x - GROUP.pad,
    y: inner.y - GROUP.padTop,
    width: inner.width + 2 * GROUP.pad,
    height: inner.height + GROUP.padTop + GROUP.pad,
  };
}
