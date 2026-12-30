// The comments beside the pieces, on the canvas: how they come with a solution, move with a hand, and are copied and hidden. Where one
// stands is for the rules: src/pieces/comment.ts.
import { asideOf, bobOf, boxOf, isReworded, roleOf, stamp, type Comment, type El, type Point, type Shown } from "../pieces/bob.ts";
import { commentOf, commentSkeleton, leash, leashOf, retired, shownComments, unmarked } from "../pieces/comment.ts";
import type { Look } from "../pieces/look.ts";
import type { Said } from "../pieces/propose.ts";
import { tidiedComments } from "../pieces/tidy.ts";
import { mutateElement, newElementWith, type Editor } from "./editor.ts";
import { aroundOf, make, mended, type Elements, type State } from "./elements.ts";
import type { Applied } from "./proposing.ts";

const middleOf = (e: El): Point => {
  const { x, y, width, height } = boxOf(e);
  return [x + width / 2, y + height / 2];
};

/** `all` with all its comments shown or hidden. The rules have not been over their lines yet. */
export function withComments(all: Elements, shown: boolean): Elements {
  const to = shownComments(all, shown);
  return to.size === 0 ? all : all.map((e) => (to.has(e.id) ? newElementWith(e, to.get(e.id) as never) : e));
}

/**
 * What a proposal came to, with its comments. A piece has one: the new one takes the place of BOB's old one, and none comes where the
 * learner has written into that. Those from an earlier solution of the same `stage` go as well. The new ones are not selected with what else is new. Those that were hidden show again, or nobody would see the new ones.
 */
export function commented(done: Applied, said: readonly Said[], { look, shown, stage }: { look: Look; shown: Shown; stage?: number | undefined }): Applied {
  const without = (all: Elements, gone: ReturnType<typeof retired>): Elements => (gone.size === 0 ? all : all.map((e) => (gone.has(e.id) ? newElementWith(e, gone.get(e.id) as never) : e)));
  let elements = without(done.elements, retired(done.elements, { stage }));
  for (const { of, text } of said) {
    const id = done.bodies.get(of) ?? of;
    const its = elements.filter((e) => !e.isDeleted && commentOf(e)?.of === id);
    if (its.some(isReworded) || !elements.some((e) => e.id === id && !e.isDeleted && roleOf(e) === "body")) continue;
    elements = [...without(elements, retired(elements, { of: id })), ...make([commentSkeleton({ id: `comment-${stamp()}`, of: id, text, stage, look, shown })])];
  }
  if (elements === done.elements) return done;
  return { ...done, elements: said.length > 0 ? withComments(elements, true) : elements };
}

/**
 * Brings the comments and their lines along with pieces that are being moved, in place as Excalidraw moves what is selected: so they are
 * part of its step. They stand still under a hand that moves nothing of theirs.
 */
export function carried(editor: Editor): void {
  const all = editor.getSceneElements();
  const comments = all.filter((e) => commentOf(e));
  if (comments.length === 0) return;
  const at = new Map(all.map((e) => [e.id, e]));
  const lines = new Map(all.flatMap((e) => (leashOf(e) ? [[leashOf(e)!.of, e] as const] : [])));
  for (const e of comments) {
    const mark = commentOf(e)!;
    const body = at.get(mark.of);
    if (!body || !mark.home || !mark.body) continue;
    const middle = middleOf(body);
    if (Math.hypot(middle[0] - mark.body[0], middle[1] - mark.body[1]) < 0.05) continue;
    const [x, y] = [middle[0] + mark.home[0] - e.width / 2, middle[1] + mark.home[1] - e.height / 2];
    const bob: Comment = { ...mark, at: [x, y], body: middle };
    const by: Point = [x - e.x, y - e.y];
    mutateElement(e as Mutable, { x, y, customData: { ...e.customData, bob } } as never);
    for (const arrow of all) if (arrow.type === "arrow") led(arrow as Arrow, e.id, by);
    const [line, way] = [lines.get(e.id), leash(boxOf(e), boxOf(body))];
    if (line && way) mutateElement(line as Mutable, { x: way[0][0], y: way[0][1], points: [[0, 0], [way[1][0] - way[0][0], way[1][1] - way[0][1]]] } as never);
  }
}
type Mutable = Parameters<typeof mutateElement>[0];
type Arrow = Extract<Elements[number], { type: "arrow" }>;

/** An arrow that the learner has drawn to a comment, with that end of it as far on as the comment. Excalidraw leads a right-angle one itself, from end to end. */
function led(arrow: Arrow, id: string, [dx, dy]: Point): void {
  const [atStart, atEnd] = [arrow.startBinding?.elementId === id, arrow.endBinding?.elementId === id];
  if (!atStart && !atEnd) return;
  const last = arrow.points.at(-1)!;
  // The points count from the first one.
  const to = (atEnd ? 1 : 0) - (atStart ? 1 : 0);
  const end: Point = [last[0] + dx * to, last[1] + dy * to];
  const between = arrow.elbowed ? [] : arrow.points.slice(1, -1).map(([x, y]): Point => (atStart ? [x - dx, y - dy] : [x, y]));
  mutateElement(arrow as Mutable, { ...(atStart && { x: arrow.x + dx, y: arrow.y + dy }), points: [[0, 0], ...between, end] } as never);
}

/** `all` with the comments where they belong, for the end of a move. Null when they are there. */
export function inPlace(all: Elements, state: State): Elements | null {
  if (!all.some((e) => asideOf(e))) return null;
  const found = tidiedComments(all, aroundOf(state));
  return found.fixes.length > 0 ? mended(all, found) : null;
}

/**
 * What arrives as a copy, changed in place: the comment of a piece that came along is for that one, by the owner that both still have from
 * their originals. One that came alone is the learner's own text from now on, like the copy of a note.
 */
export function relinked(came: readonly El[], look: Look): void {
  for (const e of came) {
    const mark = commentOf(e);
    if (!mark) continue;
    const body = came.find((each) => roleOf(each) === "body" && bobOf(each)?.owner === mark.owner);
    Object.assign(e, body ? { customData: { ...e.customData, bob: { ...mark, of: body.id } } } : unmarked(e, look));
  }
}
