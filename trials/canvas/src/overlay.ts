import type { Box } from "./model.ts";

/** Where an element's top right corner shows, from the canvas's own top left corner. */
export function badgeAt(el: Omit<Box, "id">, view: { scrollX: number; scrollY: number; zoom: number }): { left: number; top: number } {
  return { left: (el.x + el.width + view.scrollX) * view.zoom, top: (el.y + view.scrollY) * view.zoom };
}
