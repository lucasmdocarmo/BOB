// The icons of the pieces, from data inside the app.
import { ICONS } from "./icons.gen.ts";
import { packIcon } from "./packs.ts";

const UNKNOWN = "icon-unknown";

/** BOB's own icon, else a pack's. The unknown icon for an id that neither has, as for a board of a newer BOB. */
export function iconSvg(id: string): string {
  return (Object.hasOwn(ICONS, id) ? ICONS[id] : (packIcon(id)?.svg ?? ICONS[UNKNOWN])) ?? "";
}

/** Excalidraw takes an SVG picture only as base64. BOB's icons and the packs' are plain ASCII, as btoa needs. */
export function iconUrl(id: string): string {
  return `data:image/svg+xml;base64,${btoa(iconSvg(id))}`;
}

/** As Excalidraw keeps a picture. `created` does not change, so that an icon never looks edited. */
export function iconFile(id: string): { id: string; mimeType: "image/svg+xml"; dataURL: string; created: number } {
  return { id, mimeType: "image/svg+xml", dataURL: iconUrl(id), created: 1 };
}
