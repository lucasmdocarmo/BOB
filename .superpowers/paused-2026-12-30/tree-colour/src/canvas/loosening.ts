// The ends of right-angle arrows while Excalidraw moves things: a hair further off, or it can fail in the middle of the move.
import { loosened, tightened } from "../pieces/reach.ts";
import { mutateElement, type Editor } from "./editor.ts";
import { chosen, type Arrow, type Element, type Elements } from "./elements.ts";
import { isArrow } from "./linking.ts";

const FIELDS = ["startBinding", "endBinding"] as const;
const MIRRORS = [([across = 0, down = 0]: readonly number[]) => [1 - across, down], ([across = 0, down = 0]: readonly number[]) => [across, 1 - down]];

/**
 * All of it is done in place and without a new version, so it is no change to save and no step for undo. `tighten` has to come
 * before Excalidraw makes the step of the move.
 */
export function looseningFor(editor: Editor) {
  /** The places that the ends had, by those that they have now. By the place and not by the arrow, or a copy made meanwhile would keep it. */
  let was: Map<string, readonly number[]> | null = null;

  /**
   * `isFlip`: Excalidraw mirrors the ends of an arrow that is flipped too, so they are known by those places as well. It leads such
   * an arrow by where its line ends now, so that goes off along with them.
   */
  const loosen = (isFlip = false) => {
    if (was) return;
    was = new Map();
    const all = editor.getSceneElements();
    const by = new Map(isFlip ? all.map((e) => [e.id, e]) : []);
    const ids = chosen(editor.getAppState());
    for (const [arrow, held] of loosened(all)) {
      const isFlipped = isFlip && (ids.has(arrow.id) || ids.has((arrow as Arrow).frameId ?? ""));
      const next = new Map<string, readonly number[]>();
      for (const field of FIELDS) {
        const [before, now] = [arrow[field]?.fixedPoint, held[field]?.fixedPoint];
        if (!before || !now) continue;
        next.set(before.join(), now);
        was.set(now.join(), before);
        for (const mirror of isFlipped ? MIRRORS : []) {
          const place = mirror(now).join();
          if (!was.has(place)) was.set(place, mirror(before));
        }
      }
      Object.assign(arrow, isFlipped ? tightened(arrow, next, by) : held);
    }
  };
  /** What puts each arrow back that is among these elements. */
  const changes = (all: Elements): (readonly [Arrow, object])[] => {
    const [back, by] = [was, new Map(all.map((e) => [e.id, e]))];
    return back ? all.flatMap((e) => (isArrow(e) ? [[e, tightened(e, back, by) ?? {}] as const] : [])) : [];
  };
  /** `more`: elements that are about to take the place of those on the board. */
  const tighten = (more: Elements = []) => {
    if (!was) return;
    for (const [arrow, change] of changes([...new Set([...editor.getSceneElementsIncludingDeleted(), ...more])])) {
      Object.assign(arrow, change);
      if (!("points" in change) || arrow.isDeleted) continue;
      // Excalidraw leads it once more, so that it lies to the last digit as after an undo. Where it finds no way the line is right as it is.
      const { version, versionNonce, updated } = arrow;
      try {
        mutateElement(arrow, { points: [arrow.points[0], arrow.points.at(-1)] } as never, false);
      } catch {}
      Object.assign(arrow, { version, versionNonce, updated });
    }
    was = null;
  };
  /** These elements with the ends where they belong, for a drawing that is stored in the middle of a move. */
  const atRest = (all: Elements): Elements => {
    const back = new Map<Element, object>(changes(all));
    return back.size ? all.map((e) => ({ ...e, ...back.get(e) })) : all;
  };

  return { loosen, tighten, atRest };
}
