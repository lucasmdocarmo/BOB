// The eight grips of a group. BOB draws its own: Excalidraw's would stretch the tag and the pieces along with the group.
import type { Box } from "./bob.ts";
import { GROUP } from "./group.ts";

/** By compass: "n" is the middle of the top side, "se" the corner below on the right. */
export type Grip = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/** A group's rectangle after a grip was dragged by dx and dy. The opposite side stays, and it gets no smaller than 120 by 80. */
export function resized(box: Omit<Box, "id">, grip: Grip, dx: number, dy: number): Omit<Box, "id"> {
  let { x, y, width, height } = box;
  if (grip.includes("e")) width = Math.max(GROUP.minWidth, box.width + dx);
  if (grip.includes("s")) height = Math.max(GROUP.minHeight, box.height + dy);
  if (grip.includes("w")) {
    width = Math.max(GROUP.minWidth, box.width - dx);
    x = box.x + box.width - width;
  }
  if (grip.includes("n")) {
    height = Math.max(GROUP.minHeight, box.height - dy);
    y = box.y + box.height - height;
  }
  return { x, y, width, height };
}
