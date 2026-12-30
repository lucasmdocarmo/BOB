// Places on the screen, for what BOB shows over the canvas. Counted from the canvas's own top left corner.
import type { Box } from "./bob.ts";

/** What part of the drawing the canvas shows. */
type Shown = { scrollX: number; scrollY: number; zoom: number };

/** Where an element's top right corner shows. */
export function badgeAt(el: Omit<Box, "id">, view: Shown): { left: number; top: number } {
  return { left: (el.x + el.width + view.scrollX) * view.zoom, top: (el.y + view.scrollY) * view.zoom };
}

/** The box that covers an element. */
export function boxOnScreen(el: Omit<Box, "id">, view: Shown): { left: number; top: number; width: number; height: number } {
  return {
    left: (el.x + view.scrollX) * view.zoom,
    top: (el.y + view.scrollY) * view.zoom,
    width: el.width * view.zoom,
    height: el.height * view.zoom,
  };
}
