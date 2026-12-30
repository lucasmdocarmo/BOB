// The short comments of BOB's beside the pieces of a solution: a few words to remember a piece by, with a thin line to it. A comment is a
// text of Excalidraw's own with a mark of BOB's (`Comment` in bob.ts). `tidy` has these rules go over it after all others: it goes
// where its piece goes, makes way for whatever is drawn, and nothing ever makes way for it.
import { asideOf, bobOf, boxOf, drawnPoints, isPlaced, isReworded, roleOf, type Aside, type Box, type Comment, type El, type Leash, type Point, type Shown, type Skeleton } from "./bob.ts";
import { LOOKS, type Look } from "./look.ts";
import type { Measure } from "./piece.ts";
import { STYLES, lettersFor } from "./style.ts";
import { runsThrough } from "./ways.ts";

type Place = Omit<Box, "id">;
type Size = Pick<Box, "width" | "height">;
/** A line of any kind by the points through which it is drawn. */
export type Line = readonly Point[];

/** `gap` is from a piece to its comment, `off` the least from a comment and its line to anything else, and `letters` the most in one of its lines. */
export const COMMENT = { font: 14, gap: 20, off: 12, letters: 26 } as const;
/** So far the line of a comment ends before the words, and before the piece. */
const SPACE = 4;
/** By how much further off a comment may stand, where there is no room nearer by. */
const FURTHER = [0, 12, 26] as const;
/** By steps of this it is shifted along a side of its piece, and at least so much of it stays beside that. */
const STEP = 8;
const LEAST = 28;
/** In the most lines that a comment is broken into. */
const MOST_LINES = 3;

/** The ink of a comment: softer than that of the drawing, and still read on the board and in its groups. */
const SOFT: Readonly<Record<Look, string>> = { dark: "#a3a3a3", light: "#666666" };
const isSoft = (colour: string | undefined): boolean => colour === SOFT.dark || colour === SOFT.light;

export function commentOf(e: Pick<El, "type" | "customData">): Comment | undefined {
  const mark = asideOf(e);
  return mark?.role === "comment" ? mark : undefined;
}
export function leashOf(e: Pick<El, "type" | "customData">): Leash | undefined {
  const mark = asideOf(e);
  return mark?.role === "leash" ? mark : undefined;
}
/** All but BOB's comments and their lines. A comment with other words of the learner's in it is theirs. */
export const withoutComments = <T extends El>(all: readonly T[]): T[] => all.filter((e) => asideOf(e) === undefined || isReworded(e));

/** These, and with every piece its comment and the line to that, where they show. */
export function withTheirComments(ids: readonly string[], all: readonly El[]): string[] {
  const seen = all.filter((e) => asideOf(e) && !e.isDeleted && e.opacity !== 0);
  const next = (from: readonly string[], role: Aside["role"]) => from.flatMap((id) => seen.filter((e) => asideOf(e)!.role === role && asideOf(e)!.of === id).map((e) => e.id));
  return ids.flatMap((id) => {
    const its = next([id], "comment");
    return [id, ...its, ...next(its, "leash")];
  });
}

/** What BOB's comments say, by the bodies of their pieces. */
export function saidBeside(all: readonly El[]): Map<string, string> {
  return new Map(all.flatMap((e) => {
    const mark = e.isDeleted || isReworded(e) ? undefined : commentOf(e);
    return mark ? [[mark.of, mark.text] as const] : [];
  }));
}

/** A new comment. The rules find its place, or take it away again where there is none. */
export const commentSkeleton = ({ id, of, text, stage, look, shown }: { id: string; of: string; text: string; stage?: number | undefined; look: Look; shown: Shown }): Skeleton => ({
  id, type: "text", x: 0, y: 0, height: 0, text, fontSize: COMMENT.font, fontFamily: STYLES[shown].fontFamily, lineHeight: STYLES[shown].lineHeight, textAlign: "center", strokeColor: SOFT[look], customData: { bob: { role: "comment", of, text, ...(stage !== undefined && { stage }) } },
});

/**
 * What changes, by their ids, on the comments that make way for new ones: that of the piece `of`, or all from an earlier solution of this
 * `stage`. For good, also one that is gone and could come back. What the learner has written into one stays.
 */
export function retired(all: readonly El[], { of, stage }: { of?: string; stage?: number | undefined }): Map<string, Pick<El, "isDeleted" | "customData">> {
  return new Map(all.flatMap((e) => {
    const mark = commentOf(e);
    if (!mark || isReworded(e) || (e.isDeleted && !mark.gone) || !(mark.of === of || (stage !== undefined && mark.stage === stage))) return [];
    const { gone: _, ...bob } = mark;
    return [[e.id, { isDeleted: true, customData: { ...e.customData, bob } }] as const];
  }));
}

// --- Shown and hidden ------------------------------------------------------------------------------------------------------

/**
 * How much of a hidden comment showed before, or nothing for one that shows. It goes by all that hiding changes: how much shows of it, the lock
 * and the mark. Hiding is no step for undo, and an undo gives back only what its own step has changed, so one of the three can be another one.
 */
function hiddenBy(e: El): number | undefined {
  const [was, now] = [commentOf(e)?.hidden, e.opacity ?? 100];
  if (now === 0) return e.locked || was !== undefined ? was || 100 : undefined;
  return e.locked && was !== undefined ? now : undefined;
}
/** Whether comments of BOB's are on the board, and whether they show. One that shows is enough to hide. */
export function commentsOn(all: readonly El[]): "none" | "shown" | "hidden" {
  const comments = all.filter((e) => !e.isDeleted && commentOf(e) && !isReworded(e));
  if (comments.length === 0) return "none";
  return comments.every((e) => hiddenBy(e) !== undefined) ? "hidden" : "shown";
}
/** What changes on the comments, by their ids, when all are shown or hidden. A hidden one cannot be pressed, and so not erased either. Their lines follow by the rules. The learner's own words are not for BOB to hide. */
export function shownComments(all: readonly El[], shown: boolean): Map<string, Pick<El, "opacity" | "locked" | "customData">> {
  return new Map(all.flatMap((e) => {
    const mark = commentOf(e);
    const was = hiddenBy(e);
    if (!mark || (was === undefined) === shown || (!shown && isReworded(e))) return [];
    const { hidden: _, ...rest } = mark;
    const bob: Comment = shown ? rest : { ...rest, hidden: e.opacity ?? 100 };
    return [[e.id, { opacity: shown ? was! : 0, locked: !shown, customData: { ...e.customData, bob } }] as const];
  }));
}

// --- Room ------------------------------------------------------------------------------------------------------------------

const middleOf = ({ x, y, width, height }: Place): Point => [x + width / 2, y + height / 2];
const isWithin = (off: number, a: Place, b: Place): boolean => a.x < b.x + b.width + off && b.x < a.x + a.width + off && a.y < b.y + b.height + off && b.y < a.y + a.height + off;
const isAround = (outer: Place, { x, y, width, height }: Place): boolean => outer.x <= x && outer.y <= y && outer.x + outer.width >= x + width && outer.y + outer.height >= y + height;

/** The line from a comment to its piece: straight across where they lie side by side, else from corner to corner. Null where they are too near for one. */
export function leash(text: Place, piece: Place): [Point, Point] | null {
  /** Along one axis: the ends where the two are apart, or twice the middle of what they share. */
  const along = (at: number, size: number, to: number, long: number): [number, number, boolean] => {
    if (at + size <= to) return [at + size, to, true];
    if (to + long <= at) return [at, to + long, true];
    const middle = (Math.max(at, to) + Math.min(at + size, to + long)) / 2;
    return [middle, middle, false];
  };
  const [x1, x2, isAside] = along(text.x, text.width, piece.x, piece.width);
  const [y1, y2, isOver] = along(text.y, text.height, piece.y, piece.height);
  if (!isAside && !isOver) return null;
  const long = Math.hypot(x2 - x1, y2 - y1);
  if (long < 2 * SPACE + 2) return null;
  const share = SPACE / long;
  const between = (part: number): Point => [x1 + (x2 - x1) * part, y1 + (y2 - y1) * part];
  return [between(share), between(1 - share)];
}

/** Whether a comment here, with its line, keeps clear of all this. The line may cross the `edges` of what lies around the piece. */
function isFree(text: Place, piece: Place, others: readonly Place[], lines: readonly Line[], edges: readonly Line[]): boolean {
  const { off } = COMMENT;
  if (isWithin(SPACE, text, piece)) return false;
  if (others.some((other) => isWithin(off, text, other)) || [...lines, ...edges].some((line) => runsThrough(line, text, off))) return false;
  const way = leash(text, piece);
  if (!way) return true;
  const [[x1, y1], [x2, y2]] = way;
  const box = { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
  return !others.some((other) => runsThrough(way, other, off)) && !lines.some((line) => runsThrough(line, box, off));
}

/**
 * Where a comment of this size goes: right above its piece, or else below it, beside it, shifted along one of its sides or a little
 * further off, whichever is nearest to that. It and its line keep clear of all `others` and `lines`, and it itself of the `edges` of what is around the piece. Null where there is no room.
 */
export function placeOfComment(piece: Place, size: Size, others: readonly Place[], lines: readonly Line[], edges: readonly Line[] = []): Point | null {
  const [mx, my] = middleOf(piece);
  const [left, top] = [mx - size.width / 2, my - size.height / 2];
  const far = COMMENT.gap + FURTHER.at(-1)!;
  const reach = { x: piece.x - far - size.width, y: piece.y - far - size.height, width: piece.width + 2 * (far + size.width), height: piece.height + 2 * (far + size.height) };
  const near = others.filter((other) => isWithin(COMMENT.off, reach, other));
  const ways = lines.filter((line) => runsThrough(line, reach, COMMENT.off));

  const shifts = (own: number, its: number): number[] => {
    const most = (own + its) / 2 - Math.min(LEAST, own, its);
    return Array.from({ length: 2 * Math.floor(most / STEP) + 1 }, (_, n) => (n % 2 === 0 ? -1 : 1) * Math.ceil(n / 2) * STEP);
  };
  const [across, down] = [shifts(piece.width, size.width), shifts(piece.height, size.height)];
  const spots = FURTHER.flatMap((more) => {
    const gap = COMMENT.gap + more;
    return [
      ...across.flatMap((by) => [
        { cost: more + Math.abs(by) / 2, at: [left + by, piece.y - gap - size.height] as Point },
        { cost: 6 + more + Math.abs(by) / 2, at: [left + by, piece.y + piece.height + gap] as Point },
      ]),
      ...down.flatMap((by) => [
        { cost: 12 + more + Math.abs(by) / 2, at: [piece.x + piece.width + gap, top + by] as Point },
        { cost: 13 + more + Math.abs(by) / 2, at: [piece.x - gap - size.width, top + by] as Point },
      ]),
    ];
  });
  return spots.sort((a, b) => a.cost - b.cost).find(({ at: [x, y] }) => isFree({ x, y, ...size }, piece, near, ways, edges))?.at ?? null;
}

/** The points through which a line, an arrow or a pen stroke shows. Excalidraw rounds one with bends into a curve through them. */
export function linesOf(e: El): Line {
  const points = drawnPoints({ ...e, points: e.points ?? [] });
  if (!e.roundness || e.elbowed || points.length < 3 || e.type === "freedraw") return points;
  const at = (n: number): Point => points[Math.min(Math.max(n, 0), points.length - 1)]!;
  return points.slice(1).flatMap((to, n) => {
    const [before, from, after] = [at(n - 1), at(n), at(n + 2)];
    // The curve that Excalidraw's own drawing makes: from each point it sets out along the way from the one before to the one after.
    const [first, second] = [0, 1].map((k) => [from[k]! + (to[k]! - before[k]!) / 6, to[k]! - (after[k]! - from[k]!) / 6] as const);
    const bend = (t: number, k: 0 | 1): number => {
      const [one, two] = (k === 0 ? first : second)!;
      return (1 - t) ** 3 * from[k] + 3 * (1 - t) ** 2 * t * one + 3 * (1 - t) * t ** 2 * two + t ** 3 * to[k];
    };
    return Array.from({ length: n === 0 ? 9 : 8 }, (_, step): Point => {
      const t = (step + (n === 0 ? 0 : 1)) / 8;
      return [bend(t, 0), bend(t, 1)];
    });
  });
}

/** Where the words of an arrow show: in the middle of its way. The place that they keep can be one from before its last move. */
function wordsOn(line: Line, { width, height }: El): Place {
  const [one, other] = [line[Math.floor((line.length - 1) / 2)]!, line[Math.ceil((line.length - 1) / 2)]!];
  return { x: (one[0] + other[0] - width) / 2, y: (one[1] + other[1] - height) / 2, width, height };
}

/** What of a piece or a group lies within its body or its rectangle, or its tag. */
const WITHIN: ReadonlySet<string | undefined> = new Set(["icon", "caption", "outline", "small", "kept", "title"]);
const isWay = ({ type }: El): boolean => type === "arrow" || type === "line" || type === "freedraw";
type Kept = { boxes: Place[]; lines: Line[]; edges: Line[] };
/** What a comment keeps clear of, apart from other comments. What lies around its piece has only edges for it: it may stand in there beside the piece. */
export function inTheWay(all: Iterable<El>): (body: El) => Kept {
  const things: { id: string; box: Place }[] = [];
  const ways = new Map<string, Line>();
  const words: El[] = [];
  for (const e of all) {
    if (e.isDeleted || asideOf(e) || WITHIN.has(roleOf(e))) continue;
    if (isWay(e) && e.points?.length) ways.set(e.id, linesOf(e));
    else if (e.type === "text" && e.containerId) words.push(e);
    else if (isPlaced(boxOf(e))) things.push({ id: e.id, box: boxOf(e) });
  }
  for (const e of words) {
    const way = ways.get(e.containerId!);
    const box = way ? wordsOn(way, e) : boxOf(e);
    if (isPlaced(box)) things.push({ id: e.id, box });
  }
  return (body) => {
    const own = boxOf(body);
    const others = things.filter(({ id }) => id !== body.id);
    const around = others.filter(({ box }) => isAround(box, own)).map(({ box: { x, y, width, height } }): Line => [[x, y], [x + width, y], [x + width, y + height], [x, y + height], [x, y]]);
    return { boxes: others.filter(({ box }) => !isAround(box, own)).map(({ box }) => box), lines: [...ways.values()], edges: around };
  };
}

/** The words in so many lines, as even as they can be. Null when they have fewer words than that. */
function inLines(words: readonly string[], count: number): string[] | null {
  if (count === 1) return [words.join(" ")];
  let best: string[] | null = null;
  for (let n = 1; n <= words.length - count + 1; n += 1) {
    const rest = inLines(words.slice(n), count - 1);
    const lines = rest && [words.slice(0, n).join(" "), ...rest];
    if (lines && (!best || longest(lines) < longest(best))) best = lines;
  }
  return best;
}
const longest = (lines: readonly string[]): number => Math.max(...lines.map((line) => line.length));

// --- The rules -------------------------------------------------------------------------------------------------------------

/** What `tidy` gives its rules to work with. */
type Board = { now: ReadonlyMap<string, El>; get(id: string): El; put(id: string, change: Record<string, unknown>): void; make(skeleton: Skeleton): void; newId(want: string): string };
type Around = { look: Look; shown: Shown; measure: Measure };

/** So little is no move: places are worked out with fractions. */
const isSame = (a: readonly number[] | undefined, b: readonly number[]): boolean => a !== undefined && a.every((value, n) => Math.abs(value - b[n]!) < 0.05);
const minus = ([ax, ay]: Point, [bx, by]: Point): Point => [ax - bx, ay - by];

/**
 * Has every comment stand beside its piece, with its line. One that the learner has moved stays where it was put, and one with their
 * words or with an arrow of theirs too. One of BOB's goes when its piece becomes something else, of which it may be wrong. Any other looks for a new place when something is in its way, and goes when there is none; it comes back when there is
 * room again, or with its piece. One that the learner has erased does not.
 */
export function tidyComments(draft: Board, around: Around): void {
  const marked = [...draft.now.values()].filter((e) => asideOf(e));
  if (marked.length === 0) return;
  const of = inTheWay(draft.now.values());
  /** What the learner's arrows lead to. A comment among it stays: the arrow would point at nothing. */
  const met = new Set([...draft.now.values()].flatMap((e) => (e.type === "arrow" && !e.isDeleted ? [e.startBinding?.elementId, e.endBinding?.elementId] : [])));
  const waiting: { id: string; body: El; isOwn: boolean }[] = [];
  for (const e of marked) {
    const mark = commentOf(e);
    if (!mark) continue;
    const isTheirs = isReworded(e);
    const body = draft.now.get(mark.of);
    const isOther = !isTheirs && mark.what !== undefined && body !== undefined && mark.what !== whatOf(body);
    if (!body || body.isDeleted || roleOf(body) !== "body" || !isPlaced(boxOf(body)) || isOther) {
      if (e.isDeleted) continue;
      // What the learner has written is not for BOB to erase.
      if (isTheirs) draft.put(e.id, unmarked(e, around.look));
      else draft.put(e.id, { isDeleted: true, customData: { ...e.customData, bob: { ...mark, gone: true } } });
      continue;
    }
    if (!e.isDeleted || mark.gone) waiting.push({ id: e.id, body, isOwn: isTheirs || met.has(e.id) || hasMoved(e, mark, body) });
  }
  // All of BOB's are hidden, or none. An undo can bring one that shows among hidden ones, and what shows is not to be lost again.
  const own = marked.filter((e) => commentOf(e) && !e.isDeleted && !isReworded(e));
  const isHidden = own.length > 0 ? own.every((e) => hiddenBy(e) !== undefined) : undefined;
  // First those that stay in any case, last those that were gone. Each keeps clear only of the ones before it, so once is enough.
  const rank = ({ id, isOwn }: (typeof waiting)[number]): number => (isOwn ? 0 : draft.get(id).isDeleted ? 2 : 1);
  const boxes: Place[] = [];
  const lines: Line[] = [];
  for (const { id, body, isOwn } of waiting.sort((a, b) => rank(a) - rank(b))) {
    const all = of(body);
    setBeside(draft, id, body, isOwn, { boxes: [...all.boxes, ...boxes], lines: [...all.lines, ...lines], edges: all.edges }, isHidden, around);
    const e = draft.get(id);
    if (e.isDeleted) continue;
    boxes.push(boxOf(e));
    const way = leash(boxOf(e), boxOf(body));
    if (way) lines.push(way);
  }
  tidyLeashes(draft, marked, around.shown);
}

/** What a piece is, by the catalogue. */
function whatOf(body: El): string | undefined {
  const bob = bobOf(body);
  return bob?.role === "body" ? bob.catalogue : undefined;
}

/** What changes on a comment that is the learner's text from now on: it has no mark, shows, can be pressed, and is in the ink of the board. */
export function unmarked(e: El, look: Look): Pick<El, "opacity" | "locked" | "strokeColor" | "customData"> {
  const { bob: _, ...customData } = e.customData ?? {};
  const hidden = hiddenBy(e);
  return { customData, ...(hidden !== undefined && { opacity: hidden, locked: false }), ...(isSoft(e.strokeColor) && { strokeColor: LOOKS[look].ink }) } as ReturnType<typeof unmarked>;
}

/** Whether the learner has put it where it is: now, when it moved by itself and not with its piece, or before. */
function hasMoved(e: El, { at, body: was, hand }: Comment, body: El): boolean {
  if (e.isDeleted || !at || !was) return hand === true;
  const by = minus([e.x, e.y], at);
  return hand === true || !(isSame(by, [0, 0]) || isSame(by, minus(middleOf(boxOf(body)), was)));
}

/** Puts one comment where it belongs now. `isOwn`: its place is the learner's. `isHidden`: whether the others are, when there are any. */
function setBeside(draft: Board, id: string, body: El, isOwn: boolean, { boxes, lines, edges }: Kept, isHidden: boolean | undefined, { look, shown, measure }: Around): void {
  const e = draft.get(id);
  // What it knows keeps its order: in another one it would seem to be something else.
  const { gone: _, ...mark } = commentOf(e)!;
  const isTheirs = isReworded(e);
  const was = hiddenBy(e);
  // The learner's words are not hidden.
  const hides = !isTheirs && (isHidden ?? was !== undefined);
  if (hides) mark.hidden = was ?? e.opacity ?? 100;
  else delete mark.hidden;
  const what = whatOf(body);
  if (what !== undefined) mark.what ??= what;
  const showing = hides ? { opacity: 0, locked: true } : was !== undefined ? { opacity: was, locked: false } : {};
  const [piece, middle] = [boxOf(body), middleOf(boxOf(body))];
  const ink = isSoft(e.strokeColor) ? SOFT[look] : e.strokeColor;
  const owner = bobOf(body)?.owner;
  /** With what the comment remembers, each only where it is something else now: else the board would never come to rest. */
  const put = (change: Record<string, unknown>, home: Point, more: Partial<Comment> = {}) => {
    const { x, y } = { ...e, ...change } as El;
    const bob = { ...mark, ...more, owner, home: isSame(mark.home, home) ? mark.home : home, at: isSame(mark.at, [x, y]) ? mark.at : [x, y], body: isSame(mark.body, middle) ? mark.body : middle };
    draft.put(id, { ...change, ...showing, strokeColor: ink, isDeleted: false, customData: { ...e.customData, bob } });
  };

  // Moved by hand just now, it says itself where its place is. Else its place goes by its piece, also after the learner has moved it.
  const isPut = isOwn && !e.isDeleted && !isSame(mark.at, [e.x, e.y]) && !isSame(minus([e.x, e.y], mark.at ?? [NaN, NaN]), minus(middle, mark.body ?? [NaN, NaN]));
  const home = isPut || !mark.home ? undefined : mark.home;
  if (isPut) return put({}, minus(middleOf(e), middle), { hand: true });
  if (home) {
    const box = { x: middle[0] + home[0] - e.width / 2, y: middle[1] + home[1] - e.height / 2, width: e.width, height: e.height };
    if (isOwn || isFree(box, piece, boxes, lines, edges)) return put(isSame([e.x, e.y], [box.x, box.y]) ? {} : { x: box.x, y: box.y }, home, isOwn ? { hand: true } : {});
  }

  if (isTheirs) return;

  const letters = lettersFor(STYLES[shown].fontFamily, e.fontFamily);
  const words = mark.text.split(" ");
  for (let count = 1; count <= Math.min(MOST_LINES, words.length); count += 1) {
    const broken = inLines(words, count)!;
    // Longer than that a comment is wider than its piece, and seems to belong to the next one. The last way is taken as it is.
    if (longest(broken) > COMMENT.letters && count < Math.min(MOST_LINES, words.length)) continue;
    const text = broken.join("\n");
    const { width, height } = measure(text, e.fontSize ?? COMMENT.font, letters);
    if (!(width > 0 && height > 0)) return;
    const at = placeOfComment(piece, { width, height }, boxes, lines, edges);
    if (!at) continue;
    const [x, y] = at;
    // In several lines they begin or end at the piece.
    const textAlign = x >= piece.x + piece.width ? "left" : x + width <= piece.x ? "right" : "center";
    return put({ x, y, width, height, text, originalText: text, textAlign }, minus([x + width / 2, y + height / 2], middle));
  }
  // One that never had a place was not seen, and is not missed.
  if (!e.isDeleted) draft.put(id, { isDeleted: true, ...(mark.at && { customData: { ...e.customData, bob: { ...mark, gone: true } } }) });
}

/** One line for every comment that shows, and none beside. It looks as thin as it can and is locked: what a hand could pull off would only be put back. */
function tidyLeashes(draft: Board, marked: readonly El[], shown: Shown): void {
  const has = new Map<string, El[]>();
  for (const e of marked) {
    const mark: Aside = asideOf(e)!;
    if (mark.role === "leash") has.set(mark.of, [...(has.get(mark.of) ?? []), e]);
  }
  for (const { id } of marked) {
    const text = draft.get(id);
    const mark = commentOf(text);
    const way = mark && !text.isDeleted ? leash(boxOf(text), boxOf(draft.get(mark.of))) : null;
    if (!way) continue;
    const [kept, ...spare] = [...(has.get(id) ?? [])].sort((a, b) => Number(a.isDeleted) - Number(b.isDeleted));
    has.set(id, spare);
    const [[x, y], [x2, y2]] = way;
    const place = { x, y, width: Math.abs(x2 - x), height: Math.abs(y2 - y), points: [[0, 0], [x2 - x, y2 - y]] };
    const looks = { strokeColor: text.strokeColor, opacity: text.opacity ?? 100, strokeWidth: 1, roughness: shown === "icon" ? 0 : 1, strokeStyle: "solid", locked: true };
    if (kept) draft.put(kept.id, { ...place, ...looks, isDeleted: false, angle: 0, groupIds: [] });
    else draft.make({ ...place, ...looks, id: draft.newId(`${id}-line`), type: "line", customData: { bob: { role: "leash", of: id } } });
  }
  for (const spare of has.values()) for (const e of spare) if (!e.isDeleted) draft.put(e.id, { isDeleted: true });
}
