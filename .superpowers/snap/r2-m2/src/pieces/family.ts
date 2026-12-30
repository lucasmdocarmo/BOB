// The families of the pieces, and their colours: one colour for each, the same on every board. A colour says by itself whether BOB
// gave it, as those in look.ts do. So a copy, an undo and another look of the board need no note of it, and a piece from before there
// were families, which is in ink, stays as it is until the learner asks for the colours.
import { KINDS, entry } from "../catalogue/catalogue.ts";
import { bobOf, isNewer, noteOf, roleOf, type Body, type El } from "./bob.ts";
import { LOOKS, inkFor, type Look } from "./look.ts";
import { LINES, isLineOf } from "./style.ts";

export type Family = "client" | "net" | "service" | "store" | "cache" | "queue" | "watch" | "secure" | "other";
export type Paint = { line: string; fill: string };

/** In the order in which the key names them: from who asks to who watches. */
export const FAMILIES: readonly { id: Family; name: string }[] = [
  { id: "client", name: "Clients" },
  { id: "net", name: "Entry and network" },
  { id: "service", name: "Services and workers" },
  { id: "store", name: "Databases and files" },
  { id: "cache", name: "Cache" },
  { id: "queue", name: "Queues and logs" },
  { id: "watch", name: "Monitoring" },
  { id: "secure", name: "Security" },
  { id: "other", name: "Other" },
];

/** The generic parts of each family. What is in none is "other": another company's service, a step of a flowchart. */
const PARTS: Readonly<Record<Exclude<Family, "other">, readonly string[]>> = {
  client: ["user", "client", "browser", "mobile"],
  net: ["dns", "cdn", "api-gateway", "load-balancer", "reverse-proxy", "ingress", "rate-limiter", "realtime-gateway"],
  service: ["service", "worker", "scheduled-job", "batch-job", "function", "container", "vm", "ml-model", "stream-processing", "batch-processing", "workflow", "coordination", "platform-tool", "container-registry"],
  store: ["database", "sql", "document-db", "key-value", "wide-column", "graph-db", "search", "time-series", "vector-db", "object-storage", "warehouse", "file-storage"],
  cache: ["cache"],
  queue: ["queue", "event-log", "pubsub"],
  watch: ["metrics", "logs", "traces", "dashboards", "alerts"],
  secure: ["firewall", "sign-in", "permissions", "secrets", "keys"],
};
const BY_PART = new Map(Object.entries(PARTS).flatMap(([family, parts]) => parts.map((part) => [part, family as Family] as const)));

/** Each line has a contrast of at least 3 on its fill and on its board, and the ink of the board one of at least 4.5 on each fill. */
const COLOURS: Readonly<Record<Look, Readonly<Record<Family, Paint>>>> = {
  light: {
    client: { line: "#1f5fcc", fill: "#dfeaff" },
    net: { line: "#7a3fc4", fill: "#efe5ff" },
    service: { line: "#1f7a39", fill: "#dcf4e2" },
    store: { line: "#b85309", fill: "#ffe8d2" },
    cache: { line: "#c02f3c", fill: "#ffe0e3" },
    queue: { line: "#8a6d00", fill: "#fff1b8" },
    watch: { line: "#0f766e", fill: "#d5f3ef" },
    secure: { line: "#b02a7c", fill: "#ffe1f2" },
    other: { line: "#5b5f68", fill: "#eeeff2" },
  },
  dark: {
    client: { line: "#7fb0ff", fill: "#14233d" },
    net: { line: "#c09bff", fill: "#2a1b40" },
    service: { line: "#6fd08c", fill: "#12301c" },
    store: { line: "#ffa866", fill: "#3a2110" },
    cache: { line: "#ff8f99", fill: "#3d161b" },
    queue: { line: "#e6c84f", fill: "#332a08" },
    watch: { line: "#5fd0c5", fill: "#0d2e2b" },
    secure: { line: "#f590cb", fill: "#3a1230" },
    other: { line: "#b4b7bf", fill: "#24262b" },
  },
};

/** The family of a generic part of the catalogue, by its id. */
export const familyOfKind = (kind: string): Family => BY_PART.get(kind) ?? "other";
/** The family of a piece. Of one whose part is gone from the catalogue it is that of what its kind falls back on. */
export function familyOf({ catalogue, kind, generic }: Pick<Body, "catalogue" | "kind" | "generic">): Family {
  const part = entry(generic ?? catalogue);
  return familyOfKind(part ? (part.generic ?? part.id) : (KINDS.find(({ id }) => id === kind)?.fallback ?? ""));
}

export const familyColours = (look: Look, family: Family): Paint => COLOURS[look][family];

/** Which family has this line or this fill, in either look. */
const OF_LINE = new Map(Object.values(COLOURS).flatMap((all) => Object.entries(all).map(([family, { line }]) => [line, family as Family] as const)));
const OF_FILL = new Map(Object.values(COLOURS).flatMap((all) => Object.entries(all).map(([family, { fill }]) => [fill, family as Family] as const)));
const familyIn = (colours: ReadonlyMap<string, Family>, colour: string | undefined) => colours.get((colour ?? "").toLowerCase());
/** Whether a colour of an outline is one that BOB gives. Any other was picked by hand, but for the ink of a piece from before. */
export const isFamilyColour = (colour: string | undefined): boolean => familyIn(OF_LINE, colour) !== undefined || familyIn(OF_FILL, colour) !== undefined;

type Painted = Pick<El, "strokeColor" | "backgroundColor">;
/** The colours that an outline should have on a board of this look: those of `family`, or else of the family that it has, where BOB gave them. */
export function repainted({ strokeColor, backgroundColor }: Painted, look: Look, family?: Family): Painted {
  const [line, fill] = [familyIn(OF_LINE, strokeColor), familyIn(OF_FILL, backgroundColor)];
  return {
    strokeColor: line ? COLOURS[look][family ?? line].line : strokeColor,
    backgroundColor: fill ? COLOURS[look][family ?? fill].fill : backgroundColor,
  };
}

/** Whether an outline is as BOB drew it before there were families: in ink, and hollow. One with a strong line was made so by hand. */
export const isFromBefore = ({ strokeColor = "", backgroundColor = "transparent", ...line }: Painted & Pick<El, "strokeWidth" | "roughness">): boolean =>
  !isLineOf("drawn", line) && backgroundColor === "transparent" && inkFor("light", strokeColor.toLowerCase()) === LOOKS.light.ink;

/** Whether a line ends where it began. Excalidraw fills no other. */
const isLoop = ({ points }: Pick<El, "points">): boolean => {
  const [first, last] = [points?.[0], points?.at(-1)];
  return first !== undefined && last !== undefined && points!.length > 2 && Math.hypot(last[0]! - first[0]!, last[1]! - first[1]!) < 0.01;
};
/** Whether an outline is a line that does not close, as BOB drew them before there were fills. Its piece has the size of then. */
export const isOpen = (outline: Pick<El, "type" | "points">): boolean => outline.type === "line" && !isLoop(outline);
/** Whether the fill of an outline shows: one of a line that does not close was picked, and is not drawn. */
export const showsFill = (outline: El): boolean => (outline.backgroundColor ?? "transparent") !== "transparent" && !isOpen(outline);
/**
 * Whether an outline is one that BOB drew since there are families. A closed line and a colour of a family say so. Of a box whose
 * colours were picked by hand its line does, when more of it is as BOB draws it now than as it was before. When neither is, it counts
 * as one from before, which is left as it is.
 */
export function isOfNow(outline: El): boolean {
  if (outline.type === "line" ? isLoop(outline) : isFamilyColour(outline.strokeColor) || isFamilyColour(outline.backgroundColor)) return true;
  const like = ({ roughness, strokeWidth }: Pick<El, "roughness" | "strokeWidth">) => Number(outline.roughness === roughness) + Number(outline.strokeWidth === strokeWidth);
  return like(LINES.drawn) > like(LINES.before);
}

const isOutline = (e: El): boolean => !e.isDeleted && roleOf(e) === "outline" && !isNewer(e);

/** The families whose colours show on a board, in the order of the key. */
export function familiesOn(all: readonly El[]): Family[] {
  const there = new Set(all.filter(isOutline).flatMap((e) => familyIn(OF_LINE, e.strokeColor) ?? familyIn(OF_FILL, e.backgroundColor) ?? []));
  return FAMILIES.flatMap(({ id }) => (there.has(id) ? [id] : []));
}

/** The outlines from before there were families, each with the body of its piece. */
function uncoloured(all: readonly El[]): Map<string, Body> {
  const plain = all.filter((e) => isOutline(e) && isFromBefore(e));
  if (plain.length === 0) return new Map();
  const bodies = new Map(all.flatMap((e) => (!e.isDeleted && roleOf(e) === "body" && !isNewer(e) ? [[bobOf(e)!.owner, bobOf(e) as Body] as const] : [])));
  return new Map(plain.flatMap((e) => (bodies.has(bobOf(e)!.owner) ? [[e.id, bodies.get(bobOf(e)!.owner)!] as const] : [])));
}
/** Whether a board has a piece from before there were families, which `colouredByKind` would colour. */
export const hasUncoloured = (all: readonly El[]): boolean => uncoloured(all).size > 0;

/**
 * What changes on a board from before when its pieces get the colours of their families, by the ids of the elements. Its lines become
 * as strong as those that BOB draws now: of these pieces, of the groups and the notes, and of the arrows at a piece or a group. What
 * the learner has coloured stays as it is, and so does a line that is not as BOB drew it. Nothing when no piece is left to colour.
 */
export function colouredByKind(all: readonly El[], look: Look): Map<string, Partial<El>> {
  const next = new Map<string, Partial<El>>();
  const pieces = uncoloured(all);
  if (pieces.size === 0) return next;
  const live = all.filter((e) => !e.isDeleted && !isNewer(e));
  const heads = new Set(live.flatMap((e) => (roleOf(e) === "body" || roleOf(e) === "group" ? [e.id] : [])));
  const isHeld = ({ startBinding, endBinding }: El) => [startBinding, endBinding].some((held) => held && heads.has(held.elementId));
  for (const e of live) {
    const body = pieces.get(e.id);
    const isBobs = body || roleOf(e) === "group" || noteOf(e) !== undefined || (e.type === "arrow" && isHeld(e));
    if (!isBobs) continue;
    const { line, fill } = body ? familyColours(look, familyOf(body)) : { line: undefined, fill: undefined };
    const set = { ...(body && { strokeColor: line, backgroundColor: fill, fillStyle: "solid" }), ...(isLineOf("before", e) && LINES.drawn) };
    if (Object.keys(set).length > 0) next.set(e.id, set);
  }
  return next;
}
