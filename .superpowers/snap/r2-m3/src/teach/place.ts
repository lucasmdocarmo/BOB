// Where the window that teaches lies, in the pixels of BOB's window. Nothing in here touches the page.

export type Area = { left: number; top: number; right: number; bottom: number };
export type Size = { width: number; height: number };
export type Place = Size & { left: number; top: number };

/** Its buttons take four rows at this width, and leave a few lines of the text. */
const LEAST: Size = { width: 320, height: 320 };

const between = (at: number, low: number, high: number) => Math.max(low, Math.min(at, high));

/** How much of the one lies over the other. */
function shared({ left, top, width, height }: Place, area: Area): number {
  const across = Math.min(left + width, area.right) - Math.max(left, area.left);
  const down = Math.min(top + height, area.bottom) - Math.max(top, area.top);
  return Math.max(0, across) * Math.max(0, down);
}

/** In the corner of the room where it covers least of what is lit: the lower right one, if nothing speaks against it. */
export function placeFor(size: Size, room: Area, lit: Area | null): Place {
  const width = between(room.right - room.left, LEAST.width, size.width);
  const height = between(room.bottom - room.top, LEAST.height, size.height);
  const [right, bottom] = [Math.max(room.left, room.right - width), Math.max(room.top, room.bottom - height)];
  const corners = [[right, bottom], [room.left, bottom], [right, room.top], [room.left, room.top]].map(([left, top]) => ({ left: left!, top: top!, width, height }));
  if (!lit) return corners[0]!;
  return corners.reduce((best, each) => (shared(each, lit) < shared(best, lit) ? each : best));
}

/** Moved so far, and never out of the page. It gets smaller where the page has become smaller. */
export function moved({ left, top, width, height }: Place, x: number, y: number, page: Size): Place {
  const size = { width: Math.min(width, page.width), height: Math.min(height, page.height) };
  return { left: between(left + x, 0, page.width - size.width), top: between(top + y, 0, page.height - size.height), ...size };
}

/** Its lower right corner moved so far, and no further than the page goes. */
export function grown({ left, top, width, height }: Place, x: number, y: number, page: Size): Place {
  return { left, top, width: between(width + x, LEAST.width, page.width - left), height: between(height + y, LEAST.height, page.height - top) };
}
