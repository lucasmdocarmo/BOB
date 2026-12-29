// Pieces, groups and arrows as descriptions that Excalidraw turns into elements. No Excalidraw in here, so it can be
// tested without a page.

export type Part = "body" | "icon" | "caption";
/** What an element is, kept in its `customData.bob`. */
export type Bob = { v: 1; role: "piece" | "group" | "tag" | Part; owner: string; kind: string; name: string };

/** The few fields of Excalidraw's elements that the logic reads. */
export type El = {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isDeleted: boolean;
  groupIds: readonly string[];
  customData?: { bob?: Bob; [more: string]: unknown };
  startBinding?: Binding | null;
  endBinding?: Binding | null;
  /** Arrows only: whether it keeps to right angles, and its points, counted from its x and y. */
  elbowed?: boolean;
  points?: readonly (readonly number[])[];
};
/** `fixedPoint` is where a right-angle arrow ends, as shares of the size of what it is attached to. */
type Binding = { elementId: string; fixedPoint?: readonly number[] | null };
export type Box = Pick<El, "id" | "x" | "y" | "width" | "height">;

/** An element as `convertToExcalidrawElements` takes it. */
export type Skeleton = Box & {
  type: string;
  groupIds?: string[];
  customData?: { bob: Bob };
  points?: [number, number][];
  [more: string]: unknown;
};

export type Kind = "gateway" | "service" | "queue" | "cache" | "database";
export type Finding = { bodyId: string; level: "warning" | "mistake" | "critical"; title: string; why: string; fix: string; hook: string };

export const PIECE = { width: 96, height: 104, icon: 48 };
/** The gap Excalidraw keeps between a right-angle arrow and what it is attached to. An end at any other distance is moved. */
export const OFF = 5;
export const TEXT = "#e6e6e6";
/** Helvetica, which every Mac and iPad has: captions are measured right before any font has loaded. */
const FONT = 2;
const LEVELS = [
  { line: "#b5762a", fill: "#3a2f1c" },
  { line: "#5b3fd6", fill: "#261d3d" },
  { line: "#2f6fb0", fill: "#1a2a35" },
];
/** Straight lines and flat fills, without Excalidraw's hand-drawn look. */
const PLAIN = { roughness: 0, strokeWidth: 1, fillStyle: "solid" };

/** A name on as many lines as the width of a piece needs. */
function lines(name: string): string {
  const out: string[] = [];
  for (const word of name.split(" ")) {
    const last = out.at(-1);
    if (last !== undefined && last.length + word.length < 14) out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out.join("\n");
}

/** A piece, its body last and so on top: presses and hand-drawn arrows meet the body first. */
export function pieceSkeletons(p: { id: string; kind: string; name: string; x: number; y: number }): Skeleton[] {
  const part = (role: Part) => ({
    id: `${p.id}-${role}`,
    groupIds: [`${p.id}-parts`],
    customData: { bob: { v: 1 as const, role, owner: p.id, kind: p.kind, name: p.name } },
  });
  const middle = p.x + PIECE.width / 2;
  return [
    { ...part("icon"), type: "image", fileId: `icon-${p.kind}`, status: "saved", x: middle - PIECE.icon / 2, y: p.y, width: PIECE.icon, height: PIECE.icon },
    {
      ...part("caption"),
      type: "text",
      text: lines(p.name),
      // Text is placed by its middle, and Excalidraw measures it.
      x: middle,
      y: p.y + PIECE.icon + 8,
      textAlign: "center",
      fontSize: 13,
      fontFamily: FONT,
      strokeColor: TEXT,
    } as unknown as Skeleton,
    {
      ...part("body"),
      ...PLAIN,
      type: "rectangle",
      x: p.x,
      y: p.y,
      width: PIECE.width,
      height: PIECE.height,
      strokeColor: "transparent",
      // Excalidraw takes a fully transparent shape for a hollow one, and a press inside it would miss.
      backgroundColor: "#ffffff01",
    },
  ];
}

export function groupSkeletons(g: { id: string; name: string; x: number; y: number; width: number; height: number; level: number }): Skeleton[] {
  const look = LEVELS[Math.min(g.level, LEVELS.length - 1)]!;
  const part = (role: "group" | "tag") => ({
    ...PLAIN,
    type: "rectangle",
    groupIds: [`${g.id}-parts`],
    strokeColor: look.line,
    roundness: { type: 3 },
    customData: { bob: { v: 1 as const, role, owner: g.id, kind: "group", name: g.name } },
  });
  return [
    { ...part("group"), id: g.id, x: g.x, y: g.y, width: g.width, height: g.height, backgroundColor: look.fill },
    {
      ...part("tag"),
      id: `${g.id}-tag`,
      x: g.x + 10,
      y: g.y + 10,
      width: Math.round(g.name.length * 7.5) + 20,
      height: 22,
      backgroundColor: look.line,
      label: { text: g.name, fontSize: 12, fontFamily: FONT, strokeColor: "#ffffff" },
    },
  ];
}

/** Which sides of two boxes face each other: left and right (`across`) or top and bottom, and whether `to` comes second. */
export function facing(from: Omit<Box, "id">, to: Omit<Box, "id">): { across: boolean; forward: boolean } {
  const apartX = Math.max(to.x - from.x - from.width, from.x - to.x - to.width);
  const apartY = Math.max(to.y - from.y - from.height, from.y - to.y - to.height);
  const across = apartX >= apartY;
  return { across, forward: across ? to.x > from.x : to.y > from.y };
}

/** A right-angle arrow between the facing sides of two bodies. `later` is dashed: nobody waits for the answer. */
export function arrowSkeleton(a: { id: string; from: Box; to: Box; label?: string; later?: boolean }): Skeleton {
  const { from, to } = a;
  const { across, forward } = facing(from, to);
  const side = (b: Box, far: boolean): [number, number] =>
    across
      ? [far ? b.x + b.width + OFF : b.x - OFF, b.y + b.height / 2]
      : [b.x + b.width / 2, far ? b.y + b.height + OFF : b.y - OFF];
  const start = side(from, forward);
  const end = side(to, !forward);
  const [dx, dy] = [end[0] - start[0], end[1] - start[1]];
  const bend: [number, number][] = across ? [[dx / 2, 0], [dx / 2, dy]] : [[0, dy / 2], [dx, dy / 2]];
  return {
    id: a.id,
    type: "arrow",
    x: start[0],
    y: start[1],
    width: Math.abs(dx),
    height: Math.abs(dy),
    points: [[0, 0], ...((across ? dy : dx) === 0 ? [] : bend), [dx, dy]],
    elbowed: true,
    start: { id: from.id },
    end: { id: to.id },
    endArrowhead: "arrow",
    strokeColor: TEXT,
    strokeWidth: 1,
    roughness: 0,
    strokeStyle: a.later ? "dashed" : "solid",
    ...(a.label ? { label: { text: a.label, fontSize: 12, fontFamily: FONT, strokeColor: TEXT } } : {}),
  };
}

const bodyOf = (piece: Skeleton[]) => piece[piece.length - 1]!;

/** The drawing the trial starts with. `stamp` keeps its ids apart from an earlier copy's, which undo still knows. */
export function urlShortener(stamp: string): { skeletons: Skeleton[]; findings: Finding[] } {
  const piece = (id: string, kind: Kind, name: string, x: number, y: number) => pieceSkeletons({ id: `${stamp}-${id}`, kind, name, x, y });
  const group = (id: string, name: string, level: number, x: number, y: number, width: number, height: number) =>
    groupSkeletons({ id: `${stamp}-${id}`, name, level, x, y, width, height });
  const gateway = piece("gateway", "gateway", "API gateway", 72, 92);
  const redirect = piece("redirect", "service", "Redirect service", 328, 92);
  const clicks = piece("clicks", "queue", "Click queue", 584, 92);
  const cache = piece("cache", "cache", "Link cache", 72, 368);
  const links = piece("links", "database", "Links", 584, 368);
  const arrow = (id: string, from: Skeleton[], to: Skeleton[], label: string, later = false) =>
    arrowSkeleton({ id: `${stamp}-${id}`, from: bodyOf(from), to: bodyOf(to), label, later });
  return {
    skeletons: [
      ...group("region", "Region", 0, 0, 0, 752, 528),
      ...group("services", "Services", 1, 40, 48, 672, 172),
      ...group("data", "Data", 1, 40, 324, 672, 172),
      arrow("open", gateway, redirect, "open link"),
      arrow("count", redirect, clicks, "count click", true),
      arrow("lookup", redirect, cache, "look up"),
      arrow("miss", redirect, links, "on a miss"),
      ...gateway,
      ...redirect,
      ...clicks,
      ...cache,
      ...links,
    ],
    findings: [
      {
        bodyId: bodyOf(links).id,
        level: "critical",
        title: "One database holds every link",
        why: "If this server stops, no link opens. The goal is 99.99% of the time, which allows about 4 minutes a month.",
        fix: "Keep a standby copy, and switch to it when the first one fails.",
        hook: "One copy is no copy.",
      },
      {
        bodyId: bodyOf(clicks).id,
        level: "mistake",
        title: "Nothing reads this queue",
        why: "Clicks go in and never come out, so the counts stay at zero.",
        fix: "Add a worker that takes clicks from the queue and saves the totals.",
        hook: "A queue without a worker is only a pile.",
      },
      {
        bodyId: bodyOf(cache).id,
        level: "warning",
        title: "A popular link can expire for everyone at once",
        why: "When a busy link leaves the cache, every request for it goes to the database together.",
        fix: "Let one request fetch it again while the others wait.",
        hook: "One goes to the well, the rest wait for the bucket.",
      },
    ],
  };
}

const KINDS: { kind: Kind; name: string }[] = [
  { kind: "service", name: "Service" },
  { kind: "database", name: "Store" },
  { kind: "cache", name: "Cache" },
  { kind: "queue", name: "Queue" },
  { kind: "gateway", name: "Gateway" },
];
const IN_A_ROW = 15;

/** `count` more pieces in rows, under what the region holds now, and the size the region needs to hold them too. */
export function filling(region: Box, count: number, stamp: string): { skeletons: Skeleton[]; width: number; height: number } {
  if (count <= 0) return { skeletons: [], width: region.width, height: region.height };
  const [stepX, stepY] = [PIECE.width + 56, 184];
  const [x, y] = [region.x + 40, region.y + region.height];
  const rows = Math.ceil(count / IN_A_ROW);
  const rowWidth = IN_A_ROW * stepX - 56 + 40;
  const [width, height] = [rowWidth + 48, 40 + rows * stepY];
  const groups = groupSkeletons({ id: `${stamp}-more`, name: "More services", level: 1, x, y, width, height });
  const arrows: Skeleton[] = [];
  const pieces: Skeleton[] = [];
  for (let row = 0; row < rows; row++) {
    const [left, top] = [x + 24, y + 40 + row * stepY];
    groups.push(...groupSkeletons({ id: `${stamp}-row${row}`, name: `Row ${row + 1}`, level: 2, x: left, y: top, width: rowWidth, height: 164 }));
    let before: Skeleton | null = null;
    for (let n = row * IN_A_ROW; n < Math.min(count, (row + 1) * IN_A_ROW); n++) {
      const { kind, name } = KINDS[n % KINDS.length]!;
      const piece = pieceSkeletons({ id: `${stamp}-p${n}`, kind, name: `${name} ${n + 1}`, x: left + 20 + (n % IN_A_ROW) * stepX, y: top + 40 });
      if (before) arrows.push(arrowSkeleton({ id: `${stamp}-a${n}`, from: before, to: bodyOf(piece), later: n % 3 === 0 }));
      before = bodyOf(piece);
      pieces.push(...piece);
    }
  }
  return { skeletons: [...groups, ...arrows, ...pieces], width: Math.max(region.width, width + 80), height: region.height + height + 32 };
}
