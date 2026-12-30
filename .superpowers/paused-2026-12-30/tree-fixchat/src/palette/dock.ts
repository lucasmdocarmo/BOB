// Where the palette stands: at a side of the canvas, or free on it. All in the screen's pixels from the canvas's own top
// left corner, and nothing in here touches the page.

export type Dock = "left" | "right" | "free";
/** A free one is kept as shares of the canvas, so that it means the same on another size of canvas. */
export type Place = { dock: "left" | "right" } | { dock: "free"; x: number; y: number };
type Canvas = { width: number; height: number };
type Spot = { left: number; top: number };

/** Excalidraw's drawing panel is at the left. */
export const START: Place = { dock: "right" };

/** As wide as `palette.css` makes it. */
const WIDTH = 176;
/** Let go of this near to a side, it docks there. */
const SNAP = 40;
/** Under a free one: Excalidraw's buttons at the canvas's lower edge. */
const BELOW = 64;
/** So much of a free one can always show, on a canvas that has the room. */
const LEAST = 240;

const between = (at: number, low: number, high: number) => Math.max(low, Math.min(at, high));

/** A spot moved as little as it takes for the palette to be whole on the canvas. */
const kept = ({ left, top }: Spot, { width, height }: Canvas, above = 0): Spot => ({
  left: between(left, 0, width - WIDTH),
  top: between(top, above, height - BELOW - LEAST),
});

/** Where the palette stays when it is let go of with its top left corner here, which may be off the canvas. */
export function landing(spot: Spot, canvas: Canvas): Place {
  const [atLeft, atRight] = [spot.left, canvas.width - WIDTH - spot.left];
  if (Math.min(atLeft, atRight) <= SNAP) return { dock: atLeft <= atRight ? "left" : "right" };
  const { left, top } = kept(spot, canvas);
  return { dock: "free", x: left / canvas.width, y: top / canvas.height };
}

/** Where a free palette shows on a canvas of this size, and how high it may be there. `above` is what the tools take where there is no room beside them. */
export function freeAt({ x, y }: { x: number; y: number }, canvas: Canvas, above = 0): Spot & { most: number } {
  const spot = kept({ left: x * canvas.width, top: y * canvas.height }, canvas, above);
  return { ...spot, most: Math.max(0, canvas.height - BELOW - spot.top) };
}

/** The side that the palette's button puts it to. */
export function otherSide(place: Place, width: number): "left" | "right" {
  if (place.dock !== "free") return place.dock === "left" ? "right" : "left";
  return place.x * width + WIDTH / 2 < width / 2 ? "right" : "left";
}

type Box = { left: number; top: number; right: number; bottom: number };

/** What a further click places lies this much further right and down on the screen, so that it does not hide the last one. */
export const STEP = 24;
/** After so many clicks the next one places at the first spot again, or the row would leave the screen. */
const IN_A_ROW = 8;

/** How far a thing reaches on the screen from where it is placed. A piece is placed by its icon, with its name below. */
export type Reach = { side: number; above: number; below: number };

/**
 * Where a click on a row places, and after how many clicks the row begins again. It is the middle of what shows, unless a
 * palette would cover the thing there or at a step after it: then it is the middle of the wider part of the canvas beside
 * the palette. `from` is where the canvas is free from at the left.
 */
export function clickSpot({ width, height }: Canvas, palette: Box | null, { side, above, below }: Reach, from = 0): { x: number; y: number; row: number } {
  const [x, y] = [width / 2, height / 2];
  // The lower edge makes a row shorter, wherever it starts, and is no reason to go beside the palette.
  const steps = between(Math.floor((height - y - below) / STEP) + 1, 1, IN_A_ROW);
  /** How many of a row that starts here stay clear of the palette, between these two sides. */
  const clear = (start: number, low: number, high: number) => {
    let row = 0;
    for (; row < steps; row++) {
      const [left, right] = [start + row * STEP - side, start + row * STEP + side];
      const [top, bottom] = [y + row * STEP - above, y + row * STEP + below];
      const isUnder = palette && right > palette.left && left < palette.right && bottom > palette.top && top < palette.bottom;
      if (isUnder || left < low || right > high) break;
    }
    return row;
  };
  const inMiddle = clear(x, -Infinity, Infinity);
  if (!palette || inMiddle === steps) return { x, y, row: steps };
  const [low, high] = palette.left - from >= width - palette.right ? [from, palette.left] : [palette.right, width];
  const beside = (low + high) / 2;
  const row = clear(beside, low, high);
  if (row) return { x: beside, y, row };
  // It fits nowhere beside: the middle where that is clear, and otherwise as far from the palette as the part has it.
  return inMiddle ? { x, y, row: inMiddle } : { x: beside, y, row: 1 };
}

export const writePlace = (place: Place): string => JSON.stringify(place);

const isShare = (value: unknown): value is number => typeof value === "number" && value >= 0 && value <= 1;

/** A kept place read back. Anything that cannot be understood is as if nothing was kept. */
export function readPlace(text: string | null): Place {
  try {
    const value: unknown = JSON.parse(text ?? "null");
    if (typeof value !== "object" || value === null || !("dock" in value)) return START;
    if (value.dock === "left" || value.dock === "right") return { dock: value.dock };
    if (value.dock !== "free" || !("x" in value) || !("y" in value) || !isShare(value.x) || !isShare(value.y)) return START;
    return { dock: "free", x: value.x, y: value.y };
  } catch {
    return START;
  }
}
