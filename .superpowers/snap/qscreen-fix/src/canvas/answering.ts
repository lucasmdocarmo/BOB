// The lesson's design on the board: drawn once, and added to with each stage whose answer the learner puts there. What is missing
// and where it goes is decided in `src/pieces/answer.ts`.
import { NOTE } from "../challenge/notes.ts";
import { STAGES } from "../challenge/stages.ts";
import { FRAME, driftOf, grownAround, hasOthers, isAround, isFrameFree, isPutOn, isUntouched, lessonMark, missingAt, pairBetween, placedIn, saysNow, thereOn, wantedAt, type Drawings, type LessonMark } from "../pieces/answer.ts";
import { bobOf, boxOf, enclosing, isPlaced, roleOf, type Point, type Shown } from "../pieces/bob.ts";
import { GROUP, around } from "../pieces/group.ts";
import { lookOf } from "../pieces/look.ts";
import type { Step } from "../pieces/propose.ts";
import { leftAs } from "../pieces/touched.ts";
import { CaptureUpdateAction, newElementWith, type Editor } from "./editor.ts";
import { make, newGroup, reachOf, type Element, type Elements } from "./elements.ts";
import type { Applied } from "./proposing.ts";

/** What stands on the group around the lesson's design. */
const ANSWER = "BOB's answer";
/** So far right of what was there that group begins. */
const BESIDE = 80;
/** What the learner reads when Excalidraw finds no way for an arrow. */
const NOT_DRAWN = "The drawing could not be put on your board. Nothing on it has changed. Open the lesson and try again.";

type Does = {
  editor: Editor;
  shownNow: () => Shown;
  /** What Excalidraw must be told to select these and to bring them into view. */
  selectingAll: (ids: ReadonlySet<string>, now: Elements) => object;
  carryOut: (all: Elements, steps: readonly Step[], why: string, finish: (done: Applied) => Applied) => boolean;
};

export function answeringFor({ editor, shownNow, selectingAll, carryOut }: Does) {
  const reach = (step: Extract<Step, { do: "add" }>) => reachOf({ piece: step.entry, label: step.label, ...(step.details && { details: step.details }) }, shownNow());
  const marked = (e: Element, lesson: LessonMark): Element => newElementWith(e, { customData: { ...e.customData, lesson } });

  /** The upper left corner of each new piece. */
  const cornersOf = (steps: readonly Step[]): Point[] =>
    steps.flatMap((each): Point[] => {
      if (each.do !== "add") return [];
      const { side, above } = reach(each);
      return [[each.x - side, each.y - above]];
    });
  /** The whole design right of these things, if there are any, so far away and beginning so far below their top. `later` are pieces that may come at its left. */
  const besideAll = (things: Elements, steps: readonly Step[], [right, down]: Point, later: readonly Step[]): readonly Step[] => {
    const boxes = things.map(boxOf).filter(isPlaced);
    const corners = cornersOf(steps);
    if (boxes.length === 0 || corners.length === 0) return steps;
    const taken = enclosing(boxes);
    const by = [taken.x + taken.width + right - Math.min(...[...corners, ...cornersOf(later)].map(([x]) => x)), taken.y + down - Math.min(...corners.map(([, y]) => y))] as const;
    return steps.map((each) => (each.do === "add" ? { ...each, x: each.x + by[0], y: each.y + by[1] } : each));
  };

  /** What of this stage's drawing is on the board: its pieces with all their parts, and its arrows. */
  const partsAt = (stage: number, drawings: Drawings, all: Elements): ReadonlySet<string> => {
    const own = drawings(stage);
    const { pieces, arrows } = thereOn(all);
    const bodies = own.flatMap((step) => (step.do === "add" ? (pieces.get(step.key) ?? []) : []));
    const owners = new Set(bodies.map((e) => bobOf(e)?.owner));
    const joins = new Set(own.flatMap((step) => (step.do === "connect" ? (arrows.get(`${step.from} ${step.to}`)?.id ?? []) : [])));
    return new Set(all.filter((e) => joins.has(e.id) || owners.has(bobOf(e)?.owner ?? "")).map((e) => e.id));
  };

  /** The stage is noted on all the pieces that it has: on the board, so that it goes and comes back with them. */
  const noted = (stage: number, drawings: Drawings, elements: Elements): Elements => {
    const keys = new Set(drawings(stage).flatMap((step) => (step.do === "add" ? [step.key] : [])));
    return elements.map((e) => {
      const mark = roleOf(e) === "body" && !e.isDeleted ? lessonMark(e) : undefined;
      return mark && keys.has(mark.is) && !mark.stages?.includes(stage) ? marked(e, { ...mark, stages: [...(mark.stages ?? []), stage] }) : e;
    });
  };

  /**
   * What the steps have drawn, with the lesson's marks on it, and in the frame. The frame is there also when nothing else is on the
   * board: by its name Claude knows that the learner did not draw this. `was` is the drawing before the steps.
   */
  const framed = (done: Applied, was: Elements, steps: readonly Step[]): Applied => {
    const { frame, pieces } = thereOn(done.elements);
    const by = driftOf({ frame, pieces });
    const live = done.elements.filter((e) => !e.isDeleted);
    const keys = new Map([...[...pieces].map(([key, e]) => [e.id, key] as const), ...[...done.bodies].map(([key, id]) => [id, key] as const)]);
    const come = new Set(done.come.map((e) => e.id));
    const changed = new Set(steps.flatMap((step) => (step.do === "change" ? [step.element] : [])));
    const elements = done.elements.map((e) => {
      const now = lessonMark(e);
      if (changed.has(e.id) && now) {
        // An arrow can have words now that had none, which is no look that the learner gave it.
        const before = e.type === "arrow" ? was.find(({ id }) => id === e.id) : undefined;
        return marked(e, { ...now, says: saysNow(e, live), ...(before && isUntouched(before, was) && { left: leftAs(e, live, by) }) });
      }
      if (!come.has(e.id)) return e;
      const is = e.type === "arrow" ? pairBetween(e, keys) : roleOf(e) === "body" ? keys.get(e.id) : undefined;
      return is === undefined ? e : marked(e, { of: e.id, is, says: saysNow(e, live), left: leftAs(e, live, by) });
    });
    if (come.size === 0) return { ...done, elements };

    return inFrame({ ...done, elements }, by);
  };
  const inFrame = (done: Applied, by: Point): Applied => {
    const { elements } = done;
    const { frame } = thereOn(elements);
    const come = new Set(done.come.map((e) => e.id));
    const live = elements.filter((e) => !e.isDeleted);
    const boxesOf = (all: Elements) => all.map(boxOf).filter(isPlaced);
    const fresh = live.filter((e) => come.has(e.id));
    const bodies = fresh.filter((e) => roleOf(e) === "body");
    const before = frame && boxOf(frame);
    /** Around the new pieces, and around each of their arrows and its words where nothing of the learner's stands: one can lead round the outermost piece. */
    const next = (from: ReturnType<typeof boxOf> | null, those: Elements) => {
      const pieces = grownAround(from, boxesOf(those));
      const isWithin = (id: string | undefined) => live.some((e) => e.id === id && isAround(pieces, boxOf(e)));
      const lines = fresh.filter((e) => e.type === "arrow" && isWithin(e.startBinding?.elementId) && isWithin(e.endBinding?.elementId));
      const words = live.filter((e) => e.type === "text" && lines.some(({ id }) => id === e.containerId));
      return boxesOf([...lines, ...words]).reduce((box, each) => {
        const larger = grownAround(box, [each]);
        return isFrameFree(larger, live, from) ? larger : box;
      }, pieces);
    };
    if (frame && before) {
      const box = next(before, bodies);
      return { ...done, elements: elements.map((e) => (e.id === frame.id ? marked(newElementWith(e, box), { ...lessonMark(e)!, moored: { box, by } }) : e)) };
    }
    if (bodies.length === 0) return { ...done, elements };
    // Pieces that came before there was a frame go into it, unless something of the learner's stands among them.
    const every = live.filter((e) => roleOf(e) === "body" && lessonMark(e));
    const box = isFrameFree(around(boxesOf(every)), live, null) ? next(null, every) : next(null, bodies);
    const added = make(newGroup("plain", box, lookOf(editor.getAppState().viewBackgroundColor), shownNow(), ANSWER)).map((e) => (roleOf(e) === "group" ? marked(e, { of: e.id, is: FRAME, says: ANSWER, moored: { box: { x: e.x, y: e.y, width: e.width, height: e.height }, by } }) : e));
    return { ...done, elements: [...elements, ...added], come: [...done.come, ...added] };
  };

  return {
    draw(stage: number, drawings: Drawings): boolean {
      const all = editor.getSceneElementsIncludingDeleted();
      const { frame, pieces, last } = thereOn(all);
      const missing = missingAt(stage, drawings, all);
      if (missing.length === 0) {
        if (pieces.size === 0) return false;
        // Nothing of the drawing changes, so it is no step for undo: only the stage is noted.
        const now = noted(stage, drawings, all);
        editor.updateScene({ elements: now, appState: selectingAll(partsAt(stage, drawings, now), now) as never, captureUpdate: CaptureUpdateAction.NEVER });
        return true;
      }
      const isFirst = pieces.size === 0 && !frame;
      // Beside the notes alone it can begin closer than beside a drawing.
      const gap = hasOthers(all) ? BESIDE : NOTE.gap;
      const steps = isFirst
        ? besideAll(editor.getSceneElements(), missing, [gap + GROUP.pad, GROUP.padTop], STAGES.flatMap((_, n) => [...drawings(n + 1)]))
        : placedIn(missing, wantedAt(stage, drawings, last), all, frame && boxOf(frame), reach);
      return carryOut(all, steps, NOT_DRAWN, (done) => {
        const drawn = framed(done, all, steps);
        const elements = noted(stage, drawings, drawn.elements);
        // Where nothing has come the whole drawing is shown, or the learner would not see what has gone or has other words.
        const shown = partsAt(stage, drawings, elements);
        return { ...drawn, elements, come: drawn.come.length > 0 ? drawn.come : elements.filter((e) => shown.has(e.id)) };
      });
    },
    has: (stage: number): boolean => isPutOn(stage, editor.getSceneElements()),
    isWhole: (stage: number, drawings: Drawings): boolean => {
      const all = editor.getSceneElements();
      return thereOn(all).pieces.size > 0 && missingAt(stage, drawings, all).length === 0;
    },
  };
}
