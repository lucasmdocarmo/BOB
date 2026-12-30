// What follows Excalidraw's reports: BOB puts right what the rules find wrong, outside undo, and one thing at a time.
// What it must remember for that from one report to the next is here, and the brake.
import { flushSync } from "react-dom";
import { leadsNowhere } from "../pieces/attach.ts";
import { noteOf, roleOf, type El, type Point } from "../pieces/bob.ts";
import { inkOver } from "../pieces/ink.ts";
import { inkFor, lookOf, type Look } from "../pieces/look.ts";
import { tidy, type Around } from "../pieces/tidy.ts";
import { arrowEndFor } from "./arrowEnd.ts";
import { carried, inPlace, relinked } from "./comments.ts";
import { CaptureUpdateAction, iconFiles, mutateElement, newElementWith, settle, viewportCoordsToSceneCoords, type Editor, type PointerDownState } from "./editor.ts";
import { NOTHING_SELECTED, NOT_DRAWING, abandoned, areDuplicates, aroundOf, ended, endsOf, holdersOf, inInk, isBusy, isUnseen, mended, pointsAt, samePlace, selecting, without, type Arrow, type Elements, type State } from "./elements.ts";
import { ledAnew, ledClear } from "./leading.ts";
import { ledRound, routedAnyhow } from "./linking.ts";
import { looseningFor } from "./loosening.ts";
import { picturesOn } from "./pictures.ts";
import { selectionFor } from "./selection.ts";

/** How many corrections may follow each other. Two rules that disagree would otherwise freeze the window. */
const MOST = 5;
/** What the learner is told when the rules stop: a piece can look torn apart from then on. */
const STOPPED = "BOB could not tidy up your drawing just now. Drawing and saving still work, and BOB tries again when you go on.";

/** The pointer: each before Excalidraw hears of that press, move or release. Without an event the press was broken off. */
export type Pointer = {
  down(): void;
  move(e: { clientX: number; clientY: number }): void;
  up(e?: { clientX: number; clientY: number }): void;
  /** Excalidraw's onPointerUp: it has done what the release does, and makes its step for undo right after this. */
  over(): void;
};

export function correctionsFor(editor: Editor) {
  /** What is being drawn, until it is done. */
  let drawing: string | null = null;
  /** Where the last press was, where the pointer was seen last, and where the drawing began. */
  let [pressedAt, seenAt, beganAt]: [Point, Point, Point] = [[0, 0], [0, 0], [0, 0]];
  /** The last press, and the elements that showed just before it. */
  let [press, shown]: [PointerDownState | null, readonly El[]] = [null, []];
  /** The line of a drag of which nothing can be seen, until it is taken back. */
  let unseen: string | null = null;
  /** Puts back the points that a line of clicks had before `release` hid them. */
  let unhide = () => {};
  /** The drawing at the last press of the selection tool, until that press is over. */
  let atPress: PointerDownState["originalElements"] | null = null;
  /** The drawing as it was before the arrow key that is held down. */
  let atKey: readonly El[] | null = null;
  const pictures = picturesOn();
  /** The look whose ink the drawing has. Null before the first report: a board opens in the ink of its own. */
  let inked: Look | null = null;
  /** What `tidy` read when it last found nothing. */
  let clean = "";
  /** The fills of the outlines as `tidy` saw them last. Null before that: those of an opened board are no news. */
  let fills: ReadonlyMap<string, string> | null = null;
  /** The drawing in which `leadRound` last found nothing. */
  let led: number | null = null;
  let corrections = 0;
  let stopped = false;
  /** The learner knows that the rules rest, and hears of it again only when they have worked in between. */
  let isTold = false;
  /** In this report the rules looked at the whole drawing, and found nothing to put right. */
  let isDone = false;
  /** The icons that Excalidraw has read or is reading. Null before the first report: it reads those of the opened board by itself. */
  let read: Set<string> | null = null;
  /** The drawing in which `bringIcons` looked last. */
  let lookedAt: number | null = null;

  const touched = () => {
    corrections = 0;
    stopped = false;
    selection.undone(false);
  };
  /** The rules rest until the next press or key. The console is told of each rest, and the learner of the first in a row. */
  const stop = (...why: unknown[]) => {
    corrections = MOST;
    if (stopped) return;
    stopped = true;
    console.warn(...why);
    if (!isTold) editor.setToast({ message: STOPPED, closable: true });
    isTold = true;
  };
  /** Puts something right: no step for undo. */
  const correct = (now: { elements?: Elements; appState?: object }) =>
    editor.updateScene({ ...now, captureUpdate: CaptureUpdateAction.NEVER } as Parameters<Editor["updateScene"]>[0]);
  const selection = selectionFor(editor, (ids, elements) => correct({ appState: selecting(ids, elements) }));
  const arrowEnd = arrowEndFor(editor);
  const { loosen, tighten, atRest } = looseningFor(editor);
  /** The selection tool has pressed, and Excalidraw has not heard of a release: it can still move things. */
  let isHeld = false;
  const rest = () => {
    if (!isHeld) safely(tighten, undefined);
  };
  /**
   * Does a flip of Excalidraw's. The ends are back before it makes its step for undo, also those of the elements that an action of its menu
   * gives back: of arrows alone they are copies. With the button held the ends are off already, but not known by their mirrored places.
   */
  const flipping = <T>(flip: () => T): T => {
    safely(() => (tighten(), loosen(true)), undefined);
    let given: T | undefined;
    try {
      return (given = flip());
    } finally {
      const { elements } = (given || {}) as { elements?: Elements | null };
      safely(() => tighten(elements ?? []), undefined);
    }
  };
  /**
   * Gives Excalidraw each icon when it shows for the first time. Excalidraw reads a picture only for the elements that are on
   * the board at that moment, also one whose file it holds, and shows a grey box until it looks again: so this comes after them.
   */
  const bringIcons = (elements: Elements, version: number) => {
    if (version === lookedAt) return;
    lookedAt = version;
    const isOpening = read === null;
    const known = (read ??= new Set());
    const files = iconFiles(elements, known);
    for (const { id } of files) known.add(id);
    if (files.length && !isOpening) editor.addFiles(files);
  };

  /**
   * Does something with the rules. When one of them throws, Excalidraw would take the canvas off the screen with all that
   * was not saved yet; so the rules then rest like after too many corrections, and `otherwise` counts.
   */
  const safely = <T>(work: () => T, otherwise: T): T => {
    try {
      return work();
    } catch (e) {
      stop("One of BOB's rules has failed, and all of them wait for the next press or key.", e);
      return otherwise;
    }
  };
  /**
   * The elements as the rules want them. As they are when a rule throws. `now`: what has changed just now. When the look is another one, the
   * drawing's ink turns with it, whatever the rules do: it could not be read on the new ground.
   */
  const ruled = (elements: Elements, state: State, now: Partial<Pick<Around, "turned" | "shown">> = {}): Elements => {
    const around = aroundOf(state);
    return safely(() => ledAnew(editor, mended(elements, tidy(elements, { ...around, ...now }))), null) ?? (now.turned ? safely(() => inInk(elements, around.look), elements) : elements);
  };

  /** Takes back a line of which nothing is to stay: the board is as if it had never been begun, without a step for undo. */
  const drop = (id: string, elements: Elements, next = without(id, elements)) => {
    drawing = null;
    // Excalidraw has noted the arrow, in place, on what it is attached to. `settle` would make a step of that which nobody
    // made, so the undo store takes it in here: it does for what is not on the canvas just before.
    const line = elements.find((e) => e.id === id);
    const touched = new Set([id, ...(line ? holdersOf(line) : [])]);
    editor.updateScene({ elements: elements.filter((e) => !touched.has(e.id)) });
    correct({ elements: next, appState: { ...NOT_DRAWING, ...NOTHING_SELECTED } });
  };
  /** Ends the line or the arrow that was left half drawn. It is the learner's drawing, so with two clicks or more it is a step. */
  const finish = (elements: Elements, state: State): boolean => {
    const left = abandoned(state, elements) ?? unseen;
    unseen = null;
    if (!left) return false;
    drawing = null;
    const next = ended(left, elements, state.zoom.value);
    if (next.some((e) => e.id === left && !e.isDeleted)) {
      settle(editor, ruled(next, state));
      correct({ appState: NOT_DRAWING });
    } else drop(left, elements, next);
    return true;
  };

  /**
   * When a press has ended a line of which nothing can be seen. Excalidraw has not reported it yet, nor made its step: that
   * finds nothing new any more, and what could be redone still can.
   */
  const dropPressed = () => {
    // The state is still the one before the press. Only when Excalidraw ends a line it puts the elements on the board anew.
    const line = editor.getAppState().multiElement;
    if (!line || editor.getSceneElements() === shown) return;
    const now = editor.getSceneElements().find((e) => e.id === line.id);
    if (!now || leadsNowhere(now)) drop(line.id, editor.getSceneElementsIncludingDeleted());
  };
  /**
   * The release of a line of which nothing can be seen, just before Excalidraw makes a step of it. Of a line with one point it
   * makes none. A drag then is a click for it, and what a click begins is ended with the next report. A line of clicks goes on,
   * and has its points back by then.
   */
  const release = () => {
    const { newElement: line, multiElement, startBoundElement, suggestedBindings } = editor.getAppState();
    if (!press || (line?.type !== "arrow" && line?.type !== "line") || !(multiElement || press.drag.hasOccurred)) return;
    // An arrow that will join two things stays, also when their edges are one place: Excalidraw attaches its end only after
    // this. Nor must it make the move below then, at which it fails when they lie just 10 apart.
    if (startBoundElement && suggestedBindings.some((to) => "id" in to && to.id !== startBoundElement.id)) return;
    const before = { ...line };
    const { points } = before;
    // Excalidraw brings the end of a right-angle arrow to a side only from the second move on, and a quick drag has one: so
    // this is one more, in the same place.
    if ("elbowed" in line && line.elbowed) mutateElement(line, { points: [points[0], points.at(-1)] } as never, false, { isDragging: true });
    if (!isUnseen(editor.getAppState())) {
      Object.assign(line, before);
      return;
    }
    if (multiElement) unhide = () => Object.assign(line, { points });
    else [unseen, press.drag.hasOccurred] = [line.id, false];
    Object.assign(line, { points: points.slice(0, 1) });
  };

  /** Brings the ends of a right-angle arrow just drawn by hand to where they belong. */
  const turn = (id: string | null, elements: Elements): boolean => {
    const arrow = elements.find((e): e is Arrow => e.id === id && !e.isDeleted && e.type === "arrow");
    if (!arrow) return false;
    const { start, end } = endsOf(arrow, elements, { start: beganAt, end: seenAt });
    if (!start && !end) return false;
    const sides = {
      points: pointsAt(arrow, elements, { start, end }),
      ...(start && { startBinding: { ...arrow.startBinding, fixedPoint: start } }),
      ...(end && { endBinding: { ...arrow.endBinding, fixedPoint: end } }),
    };
    const right = routedAnyhow(arrow, elements, sides as never);
    correct({ elements: elements.map((e) => (e === arrow ? right : e)) });
    return true;
  };

  /** Leads the arrows round the shapes that a part of them holds. Excalidraw knows only that part. */
  const leadRound = (elements: Elements, version: number): boolean => {
    if (version === led) return false;
    const next = ledRound(elements);
    if (next) correct({ elements: next });
    else led = version;
    return next !== null;
  };

  /**
   * Gives an arrow back the way it had, after a copy made with Alt. Excalidraw 0.18.1 moves the original a little before it
   * leaves a copy in its place. The arrows go over to that copy, but would stay bent towards the original.
   */
  const straighten = (elements: Elements): boolean => {
    const was = atPress;
    atPress = null;
    if (!was) return false;
    const now = new Map(elements.map((e) => [e.id, e]));
    const set = new Map<string, object>();
    for (const arrow of elements) {
      const old = was.get(arrow.id);
      if (arrow.isDeleted || arrow.type !== "arrow" || old?.type !== "arrow") continue;
      const [before, after] = [holdersOf(old), holdersOf(arrow)];
      const handedOver = before.some((id, end) => id !== after[end]);
      const inPlace = before.every((id, end) => id === after[end] || samePlace(was.get(id), now.get(after[end] ?? "")));
      const asItWas = samePlace(old, arrow) && JSON.stringify(old.points) === JSON.stringify(arrow.points);
      if (!handedOver || !inPlace || asItWas) continue;
      const { x, y, width, height, points } = old;
      set.set(arrow.id, { x, y, width, height, points });
      for (const { id } of arrow.boundElements ?? []) {
        const label = was.get(id);
        if (label) set.set(id, { x: label.x, y: label.y });
      }
    }
    if (!set.size) return false;
    correct({ elements: elements.map((e) => (set.has(e.id) ? newElementWith(e, set.get(e.id) as never) : e)) });
    return true;
  };

  /** The lettering has come only now: with the next report all words are measured again. */
  let isAnew = false;
  const measureAnew = () => {
    [isAnew, clean] = [true, ""];
    editor.updateScene({ appState: {}, captureUpdate: CaptureUpdateAction.NEVER });
  };

  /** The outlines that the learner has filled anew since the rules last looked: the names in them go by that. */
  const refilledIn = (elements: Elements): ReadonlySet<string> => {
    const had = fills;
    fills = new Map(elements.flatMap((e) => (roleOf(e as El) === "outline" ? [[e.id, e.backgroundColor] as const] : [])));
    return new Set([...fills].flatMap(([id, fill]) => ((had?.get(id) ?? fill) !== fill ? [id] : [])));
  };

  /** The body decides: icons, captions, tags, arrows and the order follow. */
  const mend = (elements: Elements, state: State, version: number): boolean => {
    const now = `${version}:${state.viewBackgroundColor}:${state.activeTool.type}`;
    if (now === clean) return false;
    const found = tidy(elements, { ...aroundOf(state), anew: isAnew, refilled: refilledIn(elements) });
    isAnew = false;
    const wrong = found.fixes.length > 0 || found.order !== null;
    if (wrong) correct({ elements: ledAnew(editor, mended(elements, found)) });
    else clean = now;
    return wrong;
  };

  /** Puts right the first thing that is wrong. */
  const putRight = (elements: Elements, state: State, version: number): boolean => {
    if (finish(elements, state)) return true;
    const drawn = state.newElement ?? state.multiElement;
    if (drawn && drawn.id !== drawing) [drawing, beganAt] = [drawn.id, pressedAt];
    if (drawn || state.editingTextElement || state.cursorButton === "down") return false;
    const done = drawing;
    drawing = null;
    const wasWrong = turn(done, elements) || straighten(elements) || mend(elements, state, version) || leadRound(elements, version) || selection.complete(elements, state);
    isDone = !wasWrong;
    return wasWrong;
  };

  /**
   * The ink of the drawing and of the pen follows a change of the look, once: afterwards the other look's ink is a colour
   * picked by hand. An undo changes the look too, and the pen is no part of Excalidraw's undo.
   */
  const ink = (elements: Elements, state: State): boolean => {
    const look = lookOf(state.viewBackgroundColor);
    inked ??= look;
    if (look === inked || isBusy(state)) return false;
    inked = look;
    const next = ruled(elements, state, { turned: true });
    const currentItemStrokeColor = inkFor(look, state.currentItemStrokeColor);
    if (currentItemStrokeColor === state.currentItemStrokeColor && next.every((e, n) => e === elements[n])) return false;
    correct({ elements: next, appState: { currentItemStrokeColor } });
    return true;
  };

  /**
   * What comes onto the board from elsewhere, by a paste or out of Excalidraw's library, gets the ink that can be read where
   * it lands. Excalidraw goes on with just these elements and has not put them on the board yet: so they change in place, and
   * all is one step. A copy that is made here keeps the ink of its original, which may have been picked by hand.
   */
  const arrived = (next: readonly El[], before: readonly El[]) => safely(() => {
    const state = editor.getAppState();
    const had = new Set(before.map((e) => e.id));
    const came = next.filter((e) => !had.has(e.id));
    // A copy of a stage's note is the learner's own text: the next result goes into the note alone.
    for (const e of came) {
      if (noteOf(e) === undefined) continue;
      const { bob: _, ...rest } = e.customData ?? {};
      Object.assign(e, { customData: rest });
    }
    relinked(came, lookOf(state.viewBackgroundColor));
    // With the button down it is a copy made by dragging with Alt.
    if (state.cursorButton === "down" || areDuplicates(came, before)) return;
    const ink = inkOver(next, lookOf(state.viewBackgroundColor));
    for (const e of came) Object.assign(e, { strokeColor: ink(e) });
  }, undefined);

  /** Every report goes through here. True: something was put right, and another report follows. */
  const reported = (elements: Elements, state: State, version: number): boolean => {
    isDone = false;
    rest();
    // Here and not with the pointer: Excalidraw has moved the pieces by now.
    if (isHeld || atKey) safely(() => carried(editor), undefined);
    unhide();
    unhide = () => {};
    // Before a rule brings icons that Excalidraw does not read by itself.
    if (read === null) safely(() => bringIcons(elements, version), undefined);
    // Before the rules and outside their count: it changes nothing that shows.
    const next = pictures(elements);
    if (next) {
      correct({ elements: next });
      return true;
    }
    // Outside it as well: also while the rules rest the board must be one that can be read.
    if (ink(elements, state)) return true;
    if (corrections < MOST) {
      if (safely(() => putRight(elements, state, version), false)) {
        corrections += 1;
        return true;
      }
      // Nothing was wrong, which ends the row. Or a rule threw, and the row stays full.
      if (!stopped) corrections = 0;
    } else stop("BOB has corrected this drawing five times in a row and waits for the next press or key. Two of its rules may disagree.");
    // After the rules: Excalidraw clears the grey box only of the element for which it began to read, and a rule may put
    // another in its place. Not in the middle of a drag, where nothing new shows. Also while the rules rest.
    if (state.cursorButton !== "down") safely(() => bringIcons(elements, version), undefined);
    return false;
  };

  /** The end of a report, after all that goes by it: the rules have worked when none of it has failed. */
  const passed = () => {
    if (isDone && !stopped) isTold = false;
  };

  /** Excalidraw tells of a press before it waits for the release. Were an error to reach it, the button would stay down for good. */
  const pressed = (tool: { type: string }, down: PointerDownState, shift: boolean) => safely(() => {
    isHeld = tool.type === "selection";
    if (isHeld) atPress = down.originalElements;
    pressedAt = [down.origin.x, down.origin.y];
    press = down;
    atKey = null;
    arrowEnd.pressed(tool, down);
    selection.pressed(tool, down, shift);
    dropPressed();
  }, undefined);

  const see = (e: { clientX: number; clientY: number }) => {
    const { x, y } = viewportCoordsToSceneCoords(e, editor.getAppState());
    seenAt = [x, y];
  };
  const pointer: Pointer = {
    down: () => safely(() => {
      rest();
      arrowEnd.forget();
      shown = editor.getSceneElements();
    }, undefined),
    move: (e) => safely(() => {
      arrowEnd.moved();
      see(e);
      if (isHeld) loosen();
    }, undefined),
    up: (e) => safely(() => {
      if (e) see(e);
      arrowEnd.letGo();
      takeLastMove();
    }, undefined),
    over: () => safely(() => {
      const isMoving = isHeld;
      isHeld = false;
      tighten();
      arrowEnd.landed(seenAt);
      release();
      if (isMoving) carried(editor);
      const led = press && ledClear(editor, [...press.originalElements.values()]);
      const next = isMoving ? (withCommentsOn(led) ?? led) : led;
      if (next) editor.updateScene({ elements: next });
    }, undefined),
  };

  /** What a move has come to, with the comments where they belong by then: one step with it. Null when they are there. */
  const withCommentsOn = (led: Elements | null | undefined) => inPlace(led ?? editor.getSceneElementsIncludingDeleted(), editor.getAppState());

  /**
   * An arrow key, before Excalidraw hears of it and when it has heard that it is let go of. It moves things in place, so what is
   * to be known of them from before is copied. The answer is the drawing as it is to be after all that the key did.
   */
  const arrowKey = {
    down: () => {
      atKey ??= editor.getSceneElements().map((e) => ({ ...e }));
      loosen();
    },
    up: (): Elements | undefined => {
      rest();
      const before = atKey;
      atKey = null;
      if (!before) return undefined;
      const led = safely(() => ledClear(editor, before), null);
      return safely(() => withCommentsOn(led), null) ?? led ?? undefined;
    },
  };

  /** The last move can still wait for the next frame, and `release` must know what the arrow has come to by it. */
  const takeLastMove = () => {
    if (editor.getAppState().newElement?.type !== "arrow") return;
    try {
      flushSync(() => press?.eventListeners.onMove?.flush());
    } catch {
      // Excalidraw makes that move again as it hears of the release, and fails there as it does without BOB.
    }
  };

  /** Whether nothing would show of the line that is being drawn by clicks, if a key ended it now. */
  const drawsNothing = () => editor.getAppState().multiElement !== null && isUnseen(editor.getAppState());

  return {
    measureAnew, touched, drawsNothing, safely, ruled, arrived, reported, passed, pressed, pointer, arrowKey, flipping, atRest: (elements: Elements) => safely(() => atRest(elements), elements), met: selection.met, gather: selection.gather, asMany: selection.asMany, undone: () => selection.undone(true) };
}
