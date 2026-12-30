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

/** What lies around the window, each part a little smaller than it is, for the window does not touch what it lies beside. */
export type Around = {
  /** What is seen of the canvas between the panels, without its tools. Null where the document has its place. */
  canvas: Area | null;
  /** What is seen of the document above the buttons of its stage, and of the stage that is open in it. Null without a document. */
  text: Area | null;
  read: Area | null;
  /** The buttons of the stage, wherever they are. */
  buttons: Area | null;
  /** So far the page goes, or up to the chat. */
  right: number;
};

/** So much of the canvas is to be left beside the window or above it, or there is no place for what is lit. */
const STRIP: Size = { width: 260, height: 240 };

const wideOf = ({ left, right }: Area) => right - left;
const highOf = ({ top, bottom }: Area) => bottom - top;

/** In the corner of the room where it covers least of what is to be seen: the lower right one, if nothing speaks against it. */
function cornerOf(size: Size, room: Area, keep: Area | null): Place {
  const width = between(wideOf(room), LEAST.width, size.width);
  const height = between(highOf(room), LEAST.height, size.height);
  const [right, bottom] = [Math.max(room.left, room.right - width), Math.max(room.top, room.bottom - height)];
  const corners = [[right, bottom], [room.left, bottom], [right, room.top], [room.left, room.top]].map(([left, top]) => ({ left: left!, top: top!, width, height }));
  if (!keep) return corners[0]!;
  return corners.reduce((best, each) => (shared(each, keep) < shared(best, keep) ? each : best));
}

/**
 * Over the canvas where that is large enough. Where it is not, over the document, for the chat has the questions about a step and their
 * Stop, and the canvas what is lit. `isDrawn`: the steps of this stage light something.
 */
export function placeFor(size: Size, { canvas, text, read, buttons, right }: Around, lit: Area | null, isDrawn: boolean): Place {
  const isLeft = canvas && (!isDrawn || wideOf(canvas) - size.width >= STRIP.width || highOf(canvas) - size.height >= STRIP.height);
  if (canvas && (!text || (isLeft && wideOf(canvas) >= LEAST.width))) {
    // Without a document there is nothing else that it could lie over.
    const at = cornerOf(size, canvas, lit);
    return { ...at, left: Math.min(at.left, right - at.width) };
  }
  if (!text) return cornerOf(size, { left: 0, top: 0, right, bottom: size.height }, null);
  // Nothing is lit, and the text is the learner's own: it lies over the canvas, and over the text as far as it must.
  if (canvas && !isDrawn) {
    const room = { ...canvas, left: right - LEAST.width, right, bottom: Math.min(canvas.bottom, buttons ? text.bottom : canvas.bottom) };
    return cornerOf(size, room, read);
  }
  // A document that is narrower than the window leaves it standing out over the canvas.
  return cornerOf(size, text, read);
}

/** Beside a chat that has come, or has become wider, where the learner had put the window. */
export function besideChat({ left, top, width, height }: Place, right: number): Place {
  const wide = Math.min(width, right);
  return { left: Math.min(left, right - wide), top, width: wide, height };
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
