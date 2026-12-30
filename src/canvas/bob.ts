// The one place where BOB's rules meet Excalidraw. The rules are in `src/pieces` and only decide. Here is what BOB's own
// controls do and show; `corrections.ts` puts right what Excalidraw reports, and `removing.ts` erases.
import { flushSync } from "react-dom";
import type { Design } from "../api/types.ts";
import { NOTE } from "../challenge/notes.ts";
import { isWritten } from "../challenge/stages.ts";
import { thereOn, type Drawings } from "../pieces/answer.ts";
import { shiftsFor, thingsIn, type How } from "../pieces/align.ts";
import { bobOf, boxOf, drawnPoints, enclosing, isNewer, isPlaced, noteOf, roleOf, withoutNotes, type Box, type El, type Point, type Shown } from "../pieces/bob.ts";
import { STEP, clickSpot } from "../palette/dock.ts";
import { commentsOn, saidBeside, withoutComments } from "../pieces/comment.ts";
import { designOf, namesOf } from "../pieces/design.ts";
import { colouredByKind, familiesOn, hasUncoloured, type Family } from "../pieces/family.ts";
import { isFlip, keyFor } from "../pieces/keys.ts";
import { LOOKS, inkFor, lookOf, type Look } from "../pieces/look.ts";
import { changed, type Change } from "../pieces/marks.ts";
import { pressed } from "../pieces/nesting.ts";
import { PIECE } from "../pieces/piece.ts";
import { planned, type Offered, type Step } from "../pieces/propose.ts";
import { aroundMarks, marksAt, marksOf, type Mark } from "../pieces/proposed.ts";
import { clearedOf, keptOf, type Settled } from "../pieces/clear.ts";
import { placeOf, type Side } from "../pieces/reach.ts";
import type { Removal } from "../pieces/remove.ts";
import { isOwn, ledTo, selectedOf, type Selected } from "../pieces/select.ts";
import { STYLES } from "../pieces/style.ts";
import { answeringFor } from "./answering.ts";
import { commented, withComments } from "./comments.ts";
import { correctionsFor, type Pointer } from "./corrections.ts";
import { CaptureUpdateAction, hashElementsVersion, newElementWith, press, settle, viewportCoordsToSceneCoords, type Editor, type PointerDownState, type Report } from "./editor.ts";
import { NOTHING_SELECTED, chosen, described, isBusy, isForWords, make, measure, penOf, reachOf, samePlace, selecting, shownOn, wrapped, type Elements, type New, type State } from "./elements.ts";
import { focusOn } from "./field.ts";
import { freeRoom, hasWidthFor, isPhone, panelShows, scrollFor, showAll, type Area, type Drawing } from "./floating.ts";
import { isLetteringThere, letteringComes } from "./lettering.ts";
import { isArrow, linked, selectingArrow } from "./linking.ts";
import { menuOn } from "./menu.ts";
import { movedBy } from "./moving.ts";
import { noted, refitted } from "./notes.ts";
import { isPanelShown } from "./panelShown.ts";
import { applied, hasRightAngles, type Applied } from "./proposing.ts";
import { removingFor } from "./removing.ts";
import { groupAt } from "./resizing.ts";
import { inTextField } from "./scene.ts";

/** What a proposal comes to on the board as it is now: its steps, how many of its changes no step does, the marks for the steps, and how many comments come with them. */
export type Proposed = { steps: readonly Step[]; gone: number; marks: readonly Mark[]; comments: number };

/**
 * What BOB's own parts of the screen show. A new object whenever one of these changes. `align` is how many of the selected things
 * can be lined up. `lit` holds the elements that a ring lies around, `proposed` the proposal that is marked on the board, and
 * `pointed` the places of the changes in it whose marks stand out. `families` are those whose colours are on the board, and `isPlain`
 * is whether a piece from before there were colours is there, for `colourByKind`. `comments` says whether some are
 * on the board, for `comments`. `spot` has what stays bright while a step is taught, null for all. `glow` holds the
 * elements that the explanation in the chat names.
 */
export type View = { look: Look; style: Shown; families: readonly Family[]; isPlain: boolean; selected: Selected; align: number; ask: Removal["ask"]; naming: string | null; tool: string; lit: readonly string[]; proposed: Proposed | null; pointed: readonly number[]; spot: readonly string[] | null; comments: ReturnType<typeof commentsOn>; glow: readonly string[] };

export type Bob = {
  view(): View;
  /** Calls back after every change of the view; returns how to stop. For React's useSyncExternalStore. */
  watch(changed: () => void): () => void;
  /**
   * Every report of Excalidraw goes through here first. True: BOB has corrected the drawing, another report follows, and
   * this one is not a change to save.
   */
  reported(report: Report): boolean;
  /** A report as it is to be stored. In the middle of a move the ends of arrows lie a hair off their places. */
  atRest(report: Report): Report;
  /** Excalidraw's onPointerDown. */
  pressed(tool: { type: string }, down: PointerDownState, shift: boolean): void;
  pointer: Pointer;
  /** A press on the canvas, or on what lies over it, begins, or is over. */
  hold(isHeld: boolean): void;
  isHeld(): boolean;
  /** Excalidraw's onDuplicate, just before new elements go onto the board: by a paste, out of its library, or as a copy. */
  arrived(next: readonly El[], before: readonly El[]): void;
  /**
   * A double click on the canvas, after both of its presses. On a part of a piece or a group it opens the name. True: BOB took
   * it, and Excalidraw must not hear of it. It would go into its own group, where a drag pulls the piece apart and Delete takes
   * a group without what it holds.
   */
  doubleClicked(event: { clientX: number; clientY: number; metaKey: boolean }): boolean;
  /** A key, before Excalidraw hears of it. True: BOB took it. */
  key(event: KeyboardEvent): boolean;
  /** Cuts what is selected, for a `cut` event that Excalidraw has not heard of yet. False: it is Excalidraw's to cut. */
  cut(): boolean;
  /** The end of a key, after Excalidraw has heard of it. */
  released(event: KeyboardEvent): void;
  /** A press or a key anywhere in the window. After five corrections in a row, BOB corrects again only from here on. */
  touched(): void;
  /** An undo or a redo follows, by one of Excalidraw's own buttons. */
  undone(): void;

  // What the learner does through BOB's own controls. Each is one step for undo.
  /** `at` is where on the screen its middle goes; null for the middle of what shows. */
  place(what: New, at: { clientX: number; clientY: number } | null): void;
  /** Draws a group around what is selected. */
  wrap(type: string): void;
  /** Gives a group another place and size. What lies in it stays. */
  resize(owner: string, box: Omit<Box, "id">): void;
  /** Erases what is selected, or sets `view().ask` when there is something to ask first. */
  erase(): void;
  /** One undo brings all back. Excalidraw's own "Reset the canvas" also resets the background and the pen. */
  eraseEverything(): void;
  answer(choice: "everything" | "group" | "cancel"): void;
  /** Does nothing for an owner that is gone: a field can ask for this while its piece goes away. */
  change(owner: string, to: Change): void;
  /** Opens the name field of a piece or a group, and closes it. */
  name(owner: string | null): void;
  /** Makes the arrow that the arrow tool would make from a side of one thing to another, and selects it. */
  link(from: string, side: Side, to: string, at: Point): void;
  /** Makes the selected arrows dashed, for an answer that nobody waits for, or solid. */
  later(on: boolean): void;
  /** Lines up what is selected, or spreads it evenly. Nothing happens, and no step, where all is in its place or there is too little for it. */
  align(how: How): void;
  duplicate(): void;
  /** Makes the board a dark or a light one, in BOB's own background. */
  look(look: Look): void;
  /** Has the whole board drawn by hand, or with icons. */
  show(to: Shown): void;
  /** Gives the pieces from before there were families their colours, and strong lines. False, and no step, when there is none. */
  colourByKind(): boolean;
  /** Has one piece look like this, whatever the board does; or like the board again, when it does that already. */
  showAlone(owner: string, to: Shown): void;
  /** What Cmd+Z does on the drawing, and what Shift+Cmd+Z does. */
  undo(): void;
  redo(): void;

  // What the chat asks of the drawing. None of it changes the board, and none is a step for undo.
  /** The design on the board as it is now. What is being typed is not in it yet: `finishTyping` comes first. */
  design(): Design;
  /** What is selected, by its names, as `design().selected` has it. The same list until something else is selected or drawn. */
  about(): readonly string[];
  /** Whether an element is on the board. */
  has(element: string): boolean;
  /** Another number whenever the drawing is another one, a name in it too. While something is dragged it stays, until that is let go of. */
  version(): number;
  /** Calls back whenever `about`, `has` and `version` may say something else; returns how to stop. The view's own watchers do not hear of every change. */
  watchDrawing(changed: () => void): () => void;
  /** A ring around each of these, in BOB's own layer and never in the drawing. None for []. */
  light(elements: readonly string[]): void;
  /** Lights these softly, in BOB's own layer and never in the drawing, until it is told otherwise. Nothing moves by it. None for []. */
  glow(elements: readonly string[]): void;
  /**
   * Dims all but these for a step of "Teach Me", in BOB's own layer and never in the drawing, and brings them into view beside the
   * window that teaches. What is selected is let go of with the first one. None is dimmed for null, nor when none of them is there.
   */
  spotlight(elements: readonly string[] | null): void;
  /** Remembers what of the board is in view. What it gives brings that back, unless anybody but `spotlight` has moved the view since. */
  holdView(): () => void;
  /** The way of an arrow in the window's pixels, from where it begins. Null for what is no arrow on the board. */
  wayOf(element: string): Point[] | null;
  /** The box around these in the window's pixels, or null when none is on the board. */
  areaOf(elements: readonly string[]): Area | null;
  /** The element that has this key of a lesson: a piece, or an arrow by the keys of both its ends in either order. */
  ofLesson(key: string): string | null;
  /** Selects what an element stands for, and scrolls so that it shows beside what lies over the canvas. False when it is gone. */
  goTo(element: string): boolean;
  /**
   * Marks a proposal on the board, in BOB's own layer and never in the drawing, in place of the one before. `parts` says which
   * element each id in it stands for. The marks go by the drawing as the learner changes it. None for null.
   */
  preview(shown: Previewed | null): void;
  /** What a proposal would come to on the board as it is now. Nothing of it shows. */
  wouldBe(shown: Previewed): Proposed;
  /** Has the marks of these changes stand out, by their places in the whole proposal. None for [], and when the marks go. */
  point(at: readonly number[]): void;
  /**
   * Brings the marks into view beside what lies over the canvas, zoomed out if they need it. With `places` those of these changes at least,
   * and nothing moves when they are seen already. No step for undo, and nothing is selected.
   */
  goToMarks(places?: readonly number[]): void;
  /** Whether the marks of these changes are in view now. */
  seesMarks(places: readonly number[]): boolean;
  /**
   * Whether a canvas that is so wide, with so much of it covered, has the width for this: for something on the board as it is
   * zoomed, or for marks, for which it can be zoomed out.
   */
  fits(what: string | readonly Mark[], on: Pick<Drawing, "width" | "covered" | "coveredLeft">): boolean;
  /** Nothing is on the board but the notes of the stages, if any. */
  isEmpty(): boolean;
  /**
   * Has the note of a written stage say these words, as one step for undo, and makes it when there is none. Nothing is selected by
   * it, the view stays, and so does the focus. True once it says them. False while the learner is drawing, dragging or typing on the
   * board, which it would break off: ask again then. False too for a stage without a note, and for no words.
   */
  note(stage: number, text: string): boolean;
  /** Whether the learner is drawing, dragging or typing on the board, or has something in hand there. */
  isInUse(): boolean;
  /**
   * Does what is marked, as one step for undo, and takes the marks away. The new things are selected then, and in view: the
   * board is zoomed out for them if it must be. False, and no step, when nothing of it is left on the board to do, or nothing is
   * marked; when a step of "Teach Me" hid the marks, which come back then; and when Excalidraw finds no way for one of the arrows. The learner has been told that then, and the marks stay.
   */
  apply(): boolean;
  /**
   * Puts the lesson's answer to a stage on the board, as one step for undo, selects what is new and shows it. The design of a lesson
   * is there once: a stage adds what is not there yet, and nothing of the learner's changes, nor what they changed of the lesson's.
   * On an empty board it lies right of the notes. Else it lies right of everything, in a group of its own that grows with it. When
   * nothing is to add it is only selected and shown, without a step. False as for `apply`.
   */
  drawAnswer(stage: number, drawings: Drawings): boolean;
  /** Whether the learner has put the answer of this stage there, and something of it is left. */
  hasAnswer(stage: number): boolean;
  /** Whether all that this stage would draw is there, whichever stage has drawn it. */
  isDrawn(stage: number, drawings: Drawings): boolean;
  /** Whether a written stage has its note. */
  hasNote(stage: number): boolean;
  /** Shows all comments of BOB's, or hides them. No step for undo: nothing of the drawing is another one. */
  comments(shown: boolean): void;
};

/** A proposal or what is left of one, and which element each id in it stands for. */
export type Previewed = { proposal: Offered; parts: Readonly<Record<string, string>>; solves?: number | undefined };

/** What the learner reads who applies changes whose marks a step of "Teach Me" has hidden. */
const UNSEEN = "These changes are marked on the board now. Look at them, then press Apply again.";
/** What the learner reads when Excalidraw finds no way for an arrow of a proposal. */
const NOT_APPLIED = "The changes could not be applied. Nothing on the board has changed. Move things a little apart and press Apply again.";
/** The board is zoomed out for what is new so far at most: the letters of a piece's name are 9 pixels high then. */
const LEAST_ZOOM = 9 / PIECE.font;
/** While a step is taught all of its parts are to be seen at once, and the window beside them has their names in its own size. */
const LEAST_TAUGHT = 7 / PIECE.font;

/** A selection on a drawing, by which BOB knows what it has worked out already. */
type Looked = { ids: State["selectedElementIds"]; version: number };

type Pen = { currentItemRoughness: number; currentItemStrokeWidth: number; currentItemFontFamily: number };
/** The pen for a board that shows its pieces so. It follows, but for what was picked by hand. */
function penFor(shown: Shown, now: Pen): Pen {
  const [is, was] = [STYLES[shown], STYLES[shown === "drawn" ? "icon" : "drawn"]];
  return {
    currentItemRoughness: now.currentItemRoughness === was.roughness ? is.roughness : now.currentItemRoughness,
    currentItemStrokeWidth: now.currentItemStrokeWidth === was.strokeWidth ? is.strokeWidth : now.currentItemStrokeWidth,
    currentItemFontFamily: now.currentItemFontFamily === was.fontFamily ? is.fontFamily : now.currentItemFontFamily,
  };
}

export function bobFor(editor: Editor): Bob {
  let view: View = { look: "dark", style: "drawn", families: [], isPlain: false, selected: { what: "nothing", bob: false }, align: 0, ask: null, naming: null, tool: "selection", lit: [], proposed: null, pointed: [], spot: null, comments: "none", glow: [] };
  let isHeld = false;
  const watching = new Set<() => void>();
  const show = (now: Partial<View>) => {
    const next = { ...view, ...now };
    if (JSON.stringify(next) === JSON.stringify(view)) return;
    view = next;
    for (const changed of [...watching]) changed();
  };

  const shownNow = (): Shown => shownOn(editor.getSceneElements(), editor.getAppState());

  /** What `view().selected` was worked out from. */
  let looked: Looked | null = null;
  /** How many were placed by a click in the part of the board that shows. */
  let clicked = { view: "", at: new Map<number, number>() };

  /** What lies over the canvas is asked where it is, from the canvas's own corner. */
  const over = (selector: string, { offsetLeft, offsetTop }: State): Area | null => {
    const found = document.querySelector(selector);
    // What is there and hidden covers nothing: BOB hides Excalidraw's panel for what is its own.
    // Not `checkVisibility`, which an older macOS that BOB runs on does not have.
    const shows = found && getComputedStyle(found).visibility !== "hidden" && found.getClientRects().length > 0;
    const box = shows ? found.getBoundingClientRect() : null;
    return box ? { left: box.left - offsetLeft, top: box.top - offsetTop, right: box.right - offsetLeft, bottom: box.bottom - offsetTop } : null;
  };
  /** How much of the canvas lies under the chat, and under the document at the left: the workspace is what is between them. */
  const coveredOf = (state: State): { covered: number; coveredLeft: number } => {
    const { left, right } = over(".workspace", state) ?? { left: 0, right: state.width };
    return { covered: Math.max(0, state.width - right), coveredLeft: Math.max(0, left) };
  };
  /** Only a free palette. A docked one is clear of the middle, but on a narrow canvas, where it is closed at first. */
  const FREE_PALETTE = ".workspace > .palette.free";

  /** Where the next click places this: the middle of what shows, or beside the palette, and a step on for each click before it. */
  const nextSpot = (what: New, state: State) => {
    const { scrollX, scrollY, zoom, offsetLeft, offsetTop, height } = state;
    // Counted from where the canvas is free from at the left.
    const { covered, coveredLeft } = coveredOf(state);
    const width = state.width - covered - coveredLeft;
    const [palette, panel] = [over(FREE_PALETTE, state), over(".workspace .App-menu__left", state)];
    const beside = palette && { ...palette, left: palette.left - coveredLeft, right: palette.right - coveredLeft };
    const { side, above, below } = reachOf(what, shownNow());
    const reach = { side: side * zoom.value, above: above * zoom.value, below: below * zoom.value };
    const { x, y, row } = clickSpot({ width, height }, beside, reach, panel ? panel.right - coveredLeft : undefined);
    const view = `${scrollX}:${scrollY}:${zoom.value}`;
    if (view !== clicked.view) clicked = { view, at: new Map() };
    // Counted for each first spot: a small thing can stay in the middle while a large one goes beside the palette.
    const times = clicked.at.get(x) ?? 0;
    clicked.at.set(x, times + 1);
    const off = (times % row) * STEP;
    return { clientX: offsetLeft + coveredLeft + x + off, clientY: offsetTop + y + off };
  };

  const corrections = correctionsFor(editor);

  /** What is half done is finished first, and is a step of its own: a text being typed, or a line of clicks. */
  const finish = () => {
    const { editingTextElement, multiElement } = editor.getAppState();
    if (editingTextElement && document.activeElement instanceof HTMLElement) document.activeElement.blur();
    // At once, and not after this step: Excalidraw attaches the line's end and reports, and `corrections` ends it.
    if (multiElement) flushSync(() => editor.setActiveTool({ type: "selection" }));
    settle(editor);
  };
  /**
   * Something the learner did: one step for undo, together with what the rules find wrong after it. `appState` can hang on
   * how the drawing is by then.
   */
  const step = (change: (all: Elements) => Elements, appState: object | ((now: Elements) => object) = {}) => {
    corrections.touched();
    finish();
    const elements = corrections.ruled(change(editor.getSceneElementsIncludingDeleted()), editor.getAppState());
    editor.updateScene({ elements, appState: typeof appState === "function" ? appState(elements) : appState, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
  };
  /** Selects a group with all that it holds, as a press on it does. */
  const withContents = (id: string) => (now: Elements) => selecting(pressed(now.find((e) => e.id === id) ?? null, now) ?? new Set(), now);
  /** Excalidraw's menu would stay open behind a question, and over a name. */
  const closeMenu = () => {
    if (editor.getAppState().contextMenu) menu.close();
  };
  const ask = (about: Removal["ask"]) => {
    if (about) closeMenu();
    show({ ask: about });
  };
  const name = (naming: string | null) => {
    if (naming !== null) closeMenu();
    show({ naming });
  };
  const removing = removingFor(editor, { step, ask, asMany: corrections.asMany });
  const erase = () => corrections.safely(removing.erase, undefined);
  /** The copy takes its time, so a rule that throws in there is caught here. */
  const startCut = () => {
    removing.cut().catch((e: unknown) =>
      corrections.safely(() => {
        throw e;
      }, undefined),
    );
  };
  /** The key for a flip is on its way to Excalidraw. */
  let isFlipping = false;
  const menu = menuOn(editor, { erase, cut: startCut, flipping: corrections.flipping });

  /** What is selected. When a rule throws, a part of BOB's may be: Excalidraw must not erase or cut that. */
  const selected = () => corrections.safely((): Selected => selectedOf(chosen(editor.getAppState()), editor.getSceneElements()), { what: "many", bob: true, pieces: 0 });
  const cut = (): boolean => {
    const { what, bob } = selected();
    if (bob) startCut();
    // With nothing selected Excalidraw would still write, and empty the clipboard of what was cut just before.
    return bob || what === "nothing";
  };
  const wrap = (type: string) => {
    const state = editor.getAppState();
    const made = make(wrapped(chosen(state), editor.getSceneElements(), type, lookOf(state.viewBackgroundColor), shownNow()));
    const [group] = made;
    const owner = group && bobOf(group)?.owner;
    if (!group || !owner) return;
    step((all) => [...all, ...made], withContents(group.id));
    name(owner);
  };

  const align = (how: How) =>
    corrections.safely(() => {
      const shifts = shiftsFor(thingsIn(chosen(editor.getAppState()), editor.getSceneElements()), how);
      if (shifts.size) step((all) => movedBy(shifts, all));
    }, undefined);

  /** What shows beside and over the drawing, worked out from it. */
  const follow = (elements: Elements, state: State, version: number) => {
    removing.reported(version);
    const same = looked?.ids === state.selectedElementIds;
    // While something is dragged only its place changes, and what shows over it follows the drawing itself.
    const dragging = same && state.cursorButton === "down";
    const isKnown = dragging || (same && looked?.version === version);
    const selected = isKnown ? view.selected : selectedOf(chosen(state), elements);
    // By itself: when this rule fails the panel must still know that a piece is selected, or it offers its colours and its trash.
    const align = isKnown ? view.align : corrections.safely(() => thingsIn(chosen(state), elements).length, 0);
    // A picker stays open while the keyboard selects something else, and would then change the parts of a piece.
    if (selected.bob && state.openPopup) editor.updateScene({ appState: { openPopup: null } });
    if (!dragging) looked = { ids: state.selectedElementIds, version };
    // An undo can take away what is being named. A redo must not open the field again.
    const naming = view.naming !== null && elements.some((e) => !e.isDeleted && bobOf(e)?.owner === view.naming) ? view.naming : null;
    const colours = isKnown ? {} : corrections.safely<Partial<Pick<View, "families" | "isPlain">>>(() => ({ families: familiesOn(elements), isPlain: hasUncoloured(elements) }), {});
    const comments = isKnown ? view.comments : corrections.safely(() => commentsOn(elements), "none");
    show({ tool: state.activeTool.type, selected, align, naming, ...colours, comments, proposed: proposedOn(elements, state, version) });
  };

  /**
   * The steps of a proposal on this drawing, put in order. The marks and "Apply" both go by these, so that all comes where it was marked.
   * With `last` they stay as they were put in order then.
   */
  const stepsOf = ({ proposal, parts }: Previewed, elements: Elements, isSquare: boolean, last?: Settled) => {
    const shown = shownOn(elements, editor.getAppState());
    const { steps: plan, comments: all = [], ...rest } = planned(proposal, parts, elements, measure, shown);
    // One that is there already is nothing to do, unless something else changes with it.
    const said = plan.length === 0 ? saidBeside(elements) : null;
    const comments = all.filter(({ of, text }) => said?.get(of) !== text);
    // By itself: when this fails they still go as each of them would alone.
    const steps = corrections.safely(() => (last ? keptOf(last, plan, elements) : clearedOf(plan, withoutComments(elements), measure, isSquare, shown)), plan);
    return { ...rest, comments, plan, steps, shown };
  };
  const wouldBe = (what: Previewed, elements: Elements, isSquare: boolean, last?: Settled) => {
    const { steps, gone, comments, shown, plan } = stepsOf(what, elements, isSquare, last);
    return { plan, steps, gone, comments: comments.length, marks: marksOf(steps, elements, measure, isSquare, shown) };
  };
  /** The proposal that is marked, and the drawing and the pen for which `view().proposed` was worked out. */
  let previewed: { what: Previewed; for: string | null; last?: Settled; isKept?: boolean } | null = null;
  const proposedOn = (elements: Elements, state: State, version: number): Proposed | null => {
    if (!previewed) return null;
    const isSquare = hasRightAngles(state);
    const now = `${version}:${isSquare}`;
    // Nothing is put in order anew while the pointer is down: that takes too long for each move, and the marks would jump.
    const last = state.cursorButton === "down" ? previewed.last : undefined;
    if (previewed.for === now && (last || !previewed.isKept)) return view.proposed;
    const own = Object.assign(previewed, { for: now, isKept: last !== undefined });
    // By itself: when this fails, everything else that shows still goes by the drawing.
    return corrections.safely(() => {
      const { plan, ...proposed } = wouldBe(own.what, elements, isSquare, last);
      // Excalidraw changes what is dragged in place.
      if (!last) own.last = { planned: plan, steps: proposed.steps, all: elements.map((e) => ({ ...e })) };
      return proposed;
    }, null);
  };
  const preview = (what: Previewed | null) => {
    previewed = what && { what, for: null };
    const elements = editor.getSceneElementsIncludingDeleted();
    show({ proposed: proposedOn(elements, editor.getAppState(), hashElementsVersion(elements)), ...(!what && { pointed: [] }) });
  };

  const design = () => designOf(editor.getSceneElements(), chosen(editor.getAppState()));
  /** The names of what is selected, and for which selection. Read only when somebody asks: it takes the whole board. */
  let named: { at: Looked | null; names: readonly string[] } = { at: null, names: [] };
  const about = () => {
    const { at } = named;
    if (looked && !(at?.ids === looked.ids && at.version === looked.version)) {
      const names = chosen(editor.getAppState()).size ? corrections.safely(() => namesOf(design()), []) : [];
      named = { at: looked, names: JSON.stringify(names) === JSON.stringify(named.names) ? named.names : names };
    }
    return named.names;
  };
  /** The ids of what is on the board. Excalidraw gives another list whenever something comes or goes. */
  let there: { of: Elements; ids: ReadonlySet<string> } | null = null;
  const has = (element: string): boolean => {
    const of = editor.getSceneElements();
    if (there?.of !== of) there = { of, ids: new Set(of.map((e) => e.id)) };
    return there.ids.has(element);
  };

  /** Ends what is half done, and has the selection tool in hand: the chat asks for something on the board, whatever the learner is at. */
  const comeBack = () => {
    corrections.touched();
    finish();
    if (editor.getAppState().activeTool.type !== "selection") flushSync(() => editor.setActiveTool({ type: "selection" }));
  };
  /** What of the canvas is free, as it is or as it would be so wide and so covered, and the free palette, which takes no side of it. */
  const roomIn = (state: State, { width, covered, coveredLeft }: Pick<Drawing, "width" | "covered" | "coveredLeft"> = { width: state.width, ...coveredOf(state) }): [Area, Area | null] => {
    const { height } = state;
    const palette = (["left", "right"] as const).find((side) => over(`.workspace > .palette.${side}`, state)) ?? null;
    return [freeRoom({ width, height, covered, coveredLeft, palette }, panelShows({ width, height, panel: isPanelShown() })), over(FREE_PALETTE, state)];
  };
  /**
   * The part of Excalidraw's state that has this box in view, beside what lies over the canvas. Nothing when it shows already.
   * `whole`: a box that is too large for that is zoomed out too, as far as a piece's name can still be read. `beside` is a window over
   * the canvas that counts in place of the free palette.
   */
  const showing = (box: Omit<Box, "id">, state: State, whole = false, beside: Area | null = null, least = LEAST_ZOOM) => {
    if (!isPlaced(box)) return null;
    const { scrollX, scrollY, zoom } = state;
    const view = { scrollX, scrollY, zoom: zoom.value };
    const [room, palette] = roomIn(state);
    const free = beside ?? palette;
    if (!whole) return scrollFor(box, view, room, free);
    const to = showAll(box, view, room, free, least);
    return to && { ...to, zoom: { value: to.zoom } };
  };

  const goTo = (element: string): boolean => {
    if (!has(element)) return false;
    comeBack();
    const elements = editor.getSceneElements();
    const [ids, box, hit] = [ledTo(element, elements), placeOf(element, elements), elements.find((e) => e.id === element)];
    // Ending what was half done can take it away.
    if (!ids || !box || !hit) return false;
    const selection = isArrow(hit) ? selectingArrow(hit, elements) : selecting(ids, elements);
    // The undo store takes it in as it is: going somewhere is no step.
    editor.updateScene({ appState: { ...selection, ...showing(box, editor.getAppState()) } as never, captureUpdate: CaptureUpdateAction.NEVER });
    return true;
  };

  /** Signs and tags take the more of the board the further it is zoomed out: measured where that ends, they fit at any zoom before it. */
  const farthest = ({ zoom }: State) => Math.min(zoom.value, LEAST_ZOOM);
  const fits: Bob["fits"] = (what, on) => {
    const state = editor.getAppState();
    const isMarks = typeof what !== "string";
    const box = isMarks ? aroundMarks(what, measure, farthest(state)) : placeOf(what, editor.getSceneElements());
    return !box || !isPlaced(box) || hasWidthFor(box, isMarks ? farthest(state) : state.zoom.value, ...roomIn(state, on));
  };
  /** All that is marked, or the marks of the changes at these places. */
  const aroundAt = (places?: readonly number[]) => view.proposed && aroundMarks(places ? marksAt(view.proposed, places) : view.proposed.marks, measure, farthest(editor.getAppState()));
  const showMarks = (places?: readonly number[]): void => {
    const box = aroundAt(places);
    const to = box && showing(box, editor.getAppState(), true);
    if (to) editor.updateScene({ appState: to as never, captureUpdate: CaptureUpdateAction.NEVER });
  };
  const seesMarks = (places: readonly number[]): boolean => {
    const box = aroundAt(places);
    // Under a document that has all the place nothing is seen, wherever it lies.
    return box !== null && document.querySelector(".document.full") === null && showing(box, editor.getAppState()) === null;
  };
  /** The marks are away while a step is taught. This takes its light off the board for them, until the next step. True when they were away. */
  const uncover = (): boolean => {
    if (!view.spot || !view.proposed?.marks.length) return false;
    show({ spot: null });
    return true;
  };
  const goToMarks = (places?: readonly number[]): void => {
    uncover();
    if (places && seesMarks(places)) return;
    // All of them together say the most. What does not come into view by that is gone to by itself.
    showMarks();
    if (places) showMarks(places);
  };

  /** The window that teaches, src/teach/Teach.tsx. */
  const TEACHES = ".teach";
  const placed = (ids: readonly string[]): Omit<Box, "id"> | null => {
    const elements = editor.getSceneElements();
    const boxes = ids.map((id) => placeOf(id, elements)).filter((box) => box !== null && isPlaced(box)) as Omit<Box, "id">[];
    return boxes.length > 0 ? enclosing(boxes) : null;
  };
  const viewOf = ({ scrollX, scrollY, zoom }: Pick<State, "scrollX" | "scrollY" | "zoom">) => `${scrollX} ${scrollY} ${zoom.value}`;
  /** The views since it was held that are not the learner's. More than one: until React has drawn the board it still tells the one before. */
  let ours = new Set<string>();
  let isTheirs = false;
  const holdView = () => {
    const { scrollX, scrollY, zoom } = editor.getAppState();
    const mine = (ours = new Set([viewOf({ scrollX, scrollY, zoom })]));
    isTheirs = false;
    return () =>
      corrections.safely(() => {
        const state = editor.getAppState();
        if (mine !== ours || isTheirs || !ours.has(viewOf(state)) || isHeld || isBusy(state)) return;
        editor.updateScene({ appState: { scrollX, scrollY, zoom } as never, captureUpdate: CaptureUpdateAction.NEVER });
      }, undefined);
  };
  const spotlight = (ids: readonly string[] | null): void => {
    const isFirst = view.spot === null;
    show({ spot: ids && [...new Set(ids)] });
    const state = editor.getAppState();
    const box = ids && placed(ids);
    // Whoever draws or types meanwhile is not to lose their place.
    if (!box || isHeld || isBusy(state)) return;
    const to = { ...(isFirst && chosen(state).size > 0 && NOTHING_SELECTED), ...showing(box, state, true, over(TEACHES, state), LEAST_TAUGHT) };
    if (!ours.has(viewOf(state))) isTheirs = true;
    ours.add(viewOf({ ...state, ...(to as object) }));
    if (Object.keys(to).length > 0) editor.updateScene({ appState: to as never, captureUpdate: CaptureUpdateAction.NEVER });
  };
  const wayOf = (element: string): Point[] | null => {
    const arrow = editor.getSceneElements().find((e) => e.id === element);
    if (!arrow || !isArrow(arrow)) return null;
    const { scrollX, scrollY, zoom, offsetLeft, offsetTop } = editor.getAppState();
    return drawnPoints(arrow).map(([x, y]) => [(x + scrollX) * zoom.value + offsetLeft, (y + scrollY) * zoom.value + offsetTop]);
  };
  const areaOf = (ids: readonly string[]): Area | null => {
    const box = placed(ids);
    if (!box) return null;
    const { scrollX, scrollY, zoom, offsetLeft, offsetTop } = editor.getAppState();
    const [left, top] = [(box.x + scrollX) * zoom.value + offsetLeft, (box.y + scrollY) * zoom.value + offsetTop];
    return { left, top, right: left + box.width * zoom.value, bottom: top + box.height * zoom.value };
  };
  const ofLesson = (key: string): string | null => {
    const { pieces, arrows } = thereOn(editor.getSceneElements());
    return (pieces.get(key) ?? arrows.get(key) ?? arrows.get(key.split(" ").reverse().join(" ")))?.id ?? null;
  };

  const change = (owner: string, to: Change): void => {
    // A field asks for this also while React takes it away, where an error would take the canvas along.
    corrections.safely(() => {
      for (const e of editor.getSceneElements()) {
        const bob = bobOf(e);
        if (bob?.owner !== owner || (bob.role !== "body" && bob.role !== "group")) continue;
        const now = changed(bob, to);
        if (now) step((all) => all.map((each) => (each.id === e.id ? newElementWith(each, { customData: { ...each.customData, bob: now } }) : each)));
        return;
      }
    }, undefined);
  };

  const apply = (): boolean => {
    if (!previewed) return false;
    const { what } = previewed;
    // Nothing is applied that cannot be seen.
    if (uncover()) {
      showMarks();
      editor.setToast({ message: UNSEEN, closable: true });
      return false;
    }
    comeBack();
    const all = editor.getSceneElementsIncludingDeleted();
    // Anew: ending what was half done can have changed the drawing.
    const state = editor.getAppState();
    const { steps, comments, shown } = stepsOf(what, all, hasRightAngles(state));
    if (steps.length + comments.length === 0 || !carryOut(all, steps, NOT_APPLIED, (done) => commented(done, comments, { look: lookOf(state.viewBackgroundColor), shown, stage: what.solves }))) return false;
    preview(null);
    return true;
  };
  /** Selects these, and brings them into view. */
  const selectingAll = (ids: ReadonlySet<string>, now: Elements) => ({ ...selecting(ids, now), ...showing(enclosing(now.filter((e) => ids.has(e.id)).map(boxOf)), editor.getAppState(), true) });
  /**
   * Does all these steps as one for undo. False, and the learner reads `why`, when Excalidraw finds no way for an arrow. `finish` can
   * change what is done, and add to it, before the rules have been over it.
   */
  const carryOut = (all: Elements, steps: readonly Step[], why: string, finish: (done: Applied) => Applied = (done) => done): boolean => {
    let made: Applied;
    try {
      made = applied(editor, all, steps);
    } catch (e) {
      // No rule has failed, and nothing is torn apart. The marks stay, for another try once the learner has moved something.
      console.warn("A proposal could not be applied.", e);
      editor.setToast({ message: why, closable: true });
      return false;
    }
    const done = finish(made);
    const come = new Set(done.come.map((e) => e.id));
    step(
      () => done.elements,
      // As they lie once the rules have been over them.
      (now) => {
        const fresh = now.filter((e) => come.has(e.id));
        const [only, ...others] = fresh;
        if (!only) return NOTHING_SELECTED;
        const all = selectingAll(come, now);
        return others.length === 0 && isArrow(only) ? { ...all, ...selectingArrow(only, now) } : all;
      },
    );
    return true;
  };
  const isEmpty = (): boolean => withoutNotes(editor.getSceneElements()).length === 0;
  const answering = answeringFor({ editor, shownNow, selectingAll, carryOut });
  const drawAnswer: Bob["drawAnswer"] = (stage, drawings) => {
    comeBack();
    return answering.draw(stage, drawings);
  };

  /** So much lower than the tools a first note begins, in px of the screen: Excalidraw writes a line of help there while the board is empty. */
  const HINT = 32;
  /** The top left of what shows of the canvas, beside what lies over it at this moment: where a first note is seen at once. */
  const topLeft = (state: State): Point => {
    const { width, height, offsetLeft, offsetTop } = state;
    const palette = (["left", "right"] as const).find((side) => over(`.workspace > .palette.${side}`, state)) ?? null;
    const [room, free] = [freeRoom({ width, height, ...coveredOf(state), palette }, over(".workspace .App-menu__left", state) !== null), over(FREE_PALETTE, state)];
    const wide = NOTE.width * state.zoom.value;
    const isUnder = free !== null && free.left < room.left + wide && free.right > room.left;
    const left = isUnder && free.right + wide <= room.right ? free.right + NOTE.gap : room.left;
    const { x, y } = viewportCoordsToSceneCoords({ clientX: offsetLeft + left, clientY: offsetTop + room.top + HINT }, state);
    return [Math.round(x), Math.round(y)];
  };
  const note = (stage: number, text: string): boolean => {
    const state = editor.getAppState();
    if (!isWritten(stage) || !text.trim() || isHeld || isBusy(state)) return false;
    const to = { shown: shownNow(), ink: LOOKS[lookOf(state.viewBackgroundColor)].ink, start: topLeft(state) };
    if (noted(editor.getSceneElementsIncludingDeleted(), stage, text, to)) step((all) => noted(all, stage, text, to) ?? all);
    return true;
  };

  // The board opened without its letters, and its words are measured with others.
  if (!isLetteringThere()) void letteringComes().then((came) => came && corrections.measureAnew());

  return {
    view: () => view,
    watch(changed) {
      watching.add(changed);
      return () => void watching.delete(changed);
    },

    reported([elements, state]) {
      // Before the rules: the page has the look of the board's ground also while they rest.
      const look = lookOf(state.viewBackgroundColor);
      const style = corrections.safely(() => shownOn(elements, state), view.style);
      // Undo and a paste can change how a board shows its pieces. The pen is in no step to undo, so it is brought along here.
      if (style !== view.style) editor.updateScene({ appState: penFor(style, state), captureUpdate: CaptureUpdateAction.NEVER });
      if (look !== view.look || style !== view.style) show({ look, style });
      const opened = corrections.safely(() => menu.reported(elements, state), null);
      if (opened === null) menu.close();
      if (opened !== false) return true;
      const version = hashElementsVersion(elements);
      if (corrections.reported(elements, state, version)) return true;
      corrections.safely(() => follow(elements, state, version), undefined);
      corrections.passed();
      return false;
    },

    atRest: ([elements, ...rest]) => [corrections.atRest(elements), ...rest],
    pressed: corrections.pressed,
    pointer: corrections.pointer,
    hold: (on) => void (isHeld = on),
    isHeld: () => isHeld,
    arrived: corrections.arrived,
    doubleClicked(event) {
      return corrections.safely(() => {
        const met = corrections.met();
        if (!met) return false;
        const owner = isOwn(met) ? bobOf(met)?.owner : undefined;
        if (owner !== undefined) {
          name(owner);
          return true;
        }
        // It cannot be read, and is a piece or a group all the same.
        if (isNewer(met)) return true;
        const state = editor.getAppState();
        const ids = chosen(state);
        const isAlone = ids.size === 1 && ids.has(met.id);
        if (event.metaKey || !isAlone || !isForWords(met.id, viewportCoordsToSceneCoords(event, state), editor.getSceneElements())) return false;
        // As Enter does with the arrow selected.
        press("Enter");
        return true;
      }, true);
    },

    key(event) {
      const now = selected();
      const { what, bob } = now;
      const key = { key: event.key, code: event.code, meta: event.metaKey, shift: event.shiftKey, alt: event.altKey };
      const typing = inTextField(event.target);
      // Asked as if something of BOB's were selected: `cut` says whose it is, and what happens with nothing selected.
      if (keyFor(key, { bob: true, one: null, typing }) === "cut") return cut();
      // Excalidraw would select a line that is gone, make a step of one that nobody can see, or fail to end it at all.
      if (!typing && (event.key === "Escape" || event.key === "Enter") && corrections.drawsNothing()) {
        finish();
        return true;
      }
      // In the middle of a drag Excalidraw would make an eraser of it, before the groups are locked against that.
      const letter = event.key.toLowerCase(); // a capital with Caps Lock on
      if (letter === "e" && !typing && editor.getAppState().cursorButton === "down") return true;
      // The phone layout has a panel of its own, which the learner's choice does not hide.
      const hidden = !isPanelShown() && !isPhone(editor.getAppState());
      const does = keyFor(key, { bob, one: what === "piece" || what === "group" ? what : null, typing, hidden });
      if (does === "erase") erase();
      // Held down, a key comes again: it would draw a group around the new group, and open the name that Enter has just ended.
      if (does === "wrap" && !event.repeat) corrections.safely(() => wrap("plain"), undefined);
      if (does === "rename" && !event.repeat && "owner" in now) name(now.owner);
      if (typeof does === "object" && does) align(does.align);
      if (!typing && key.meta && !key.shift && letter === "a") corrections.gather();
      if (!typing && key.meta && letter === "z") corrections.undone();
      if (!typing && does === null && event.key.startsWith("Arrow") && chosen(editor.getAppState()).size) corrections.arrowKey.down();
      if (!typing && does === null && isFlip(key) && !isFlipping) {
        // Excalidraw hears this key now, within `flipping`, and not the one that was pressed.
        isFlipping = true;
        corrections.flipping(() => event.target?.dispatchEvent(new KeyboardEvent("keydown", event)));
        isFlipping = false;
        return true;
      }
      return does !== null;
    },
    cut,
    released({ key }) {
      const state = editor.getAppState();
      // Excalidraw moves with the arrow keys and makes no step of it, so not even Cmd+Z right after would take it back.
      if (key.startsWith("Arrow") && !isBusy(state) && chosen(state).size) settle(editor, corrections.arrowKey.up());
    },
    touched: corrections.touched,
    undone: corrections.undone,

    place(what, at) {
      const state = editor.getAppState();
      const { x, y } = viewportCoordsToSceneCoords(at ?? nextSpot(what, state), state);
      const skeletons = described(what, x, y, { look: lookOf(state.viewBackgroundColor), shown: shownNow(), pen: penOf(state) });
      if (!skeletons.length) return;
      const placed = make(skeletons);
      step((all) => [...all, ...placed], selecting(new Set(placed.map((e) => e.id)), placed));
      editor.setActiveTool({ type: "selection" });
      // It can be in the palette's search still, and the next keys are for what was placed.
      focusOn(null);
    },

    erase,
    eraseEverything: () => step((all) => all.map((e) => newElementWith(e, { isDeleted: true }))),
    answer: removing.answer,

    change,

    wrap,
    resize(owner, box) {
      const group = editor.getSceneElements().find((e) => roleOf(e) === "group" && bobOf(e)?.owner === owner);
      if (!group || samePlace(group, { ...box })) return;
      step((all) => groupAt(box, group, all), withContents(group.id));
    },
    name,

    link(from, side, to, at) {
      corrections.safely(() => {
        let made: ReturnType<typeof linked> = null;
        step((all) => (made = linked(editor, all, { from, side, to, at }))?.elements ?? all, (now) => (made ? selectingArrow(made.arrow, now) : {}));
      }, undefined);
    },
    later(on) {
      const strokeStyle = on ? "dashed" : "solid";
      const ids = chosen(editor.getAppState());
      const isOther = (e: Elements[number]) => ids.has(e.id) && e.type === "arrow" && e.strokeStyle !== strokeStyle;
      if (editor.getSceneElements().some(isOther)) step((all) => all.map((e) => (isOther(e) ? newElementWith(e, { strokeStyle }) : e)));
    },
    align,
    /** Excalidraw's own, so that there is one way of copying. */
    duplicate() {
      finish();
      press("d", { metaKey: true });
    },

    look(look) {
      corrections.touched();
      finish();
      const now = editor.getAppState();
      const to = { viewBackgroundColor: LOOKS[look].canvas, currentItemStrokeColor: inkFor(look, now.currentItemStrokeColor) };
      const elements = corrections.ruled(editor.getSceneElementsIncludingDeleted(), { ...now, ...to }, { turned: true });
      editor.updateScene({ elements, appState: to, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
    },
    show(shown) {
      corrections.touched();
      finish();
      const now = editor.getAppState();
      const to = penFor(shown, now);
      const was = editor.getSceneElementsIncludingDeleted();
      const ruled = corrections.ruled(was, { ...now, ...to }, { shown });
      const elements = corrections.safely(() => refitted(was, ruled), ruled);
      editor.updateScene({ elements, appState: to, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
    },
    colourByKind: () =>
      corrections.safely(() => {
        const next = colouredByKind(editor.getSceneElements(), lookOf(editor.getAppState().viewBackgroundColor));
        if (next.size) step((all) => all.map((e) => (next.has(e.id) ? newElementWith(e, next.get(e.id) as never) : e)));
        return next.size > 0;
      }, false),
    showAlone(owner, to) {
      const isAsBoard = shownOn(editor.getSceneElements().filter((e) => bobOf(e)?.owner !== owner), editor.getAppState()) === to;
      change(owner, { look: { shown: to, alone: !isAsBoard } });
    },
    undo: () => press("z", { metaKey: true }),
    redo: () => press("z", { metaKey: true, shiftKey: true }),

    design,
    about,
    has,
    version: () => looked?.version ?? 0,
    // Excalidraw tells `reported` first, and these after it.
    watchDrawing: (changed) => editor.onChange(changed),
    light: (elements) => show({ lit: [...new Set(elements)] }),
    glow: (elements) => show({ glow: elements }),
    spotlight: (elements) => corrections.safely(() => spotlight(elements), undefined),
    holdView: () => corrections.safely(holdView, () => {}),
    wayOf: (element) => corrections.safely(() => wayOf(element), null),
    areaOf: (elements) => corrections.safely(() => areaOf(elements), null),
    ofLesson: (key) => corrections.safely(() => ofLesson(key), null),
    goTo: (element) => corrections.safely(() => goTo(element), false),
    preview,
    wouldBe: (what) => corrections.safely(() => wouldBe(what, editor.getSceneElementsIncludingDeleted(), hasRightAngles(editor.getAppState())), { plan: [], steps: [], gone: 0, marks: [], comments: 0 }),
    point: (at) => show({ pointed: at }),
    fits: (what, on) => corrections.safely(() => fits(what, on), true),
    isEmpty,
    seesMarks: (places) => corrections.safely(() => seesMarks(places), false),
    goToMarks: (places) => corrections.safely(() => goToMarks(places), undefined),
    apply: () => corrections.safely(apply, false),
    drawAnswer: (stage, drawings) => corrections.safely(() => drawAnswer(stage, drawings), false),
    hasAnswer: (stage) => corrections.safely(() => answering.has(stage), false),
    isDrawn: (stage, drawings) => corrections.safely(() => answering.isWhole(stage, drawings), false),
    isInUse: () => corrections.safely(() => isHeld || isBusy(editor.getAppState()), false),
    hasNote: (stage) => corrections.safely(() => editor.getSceneElements().some((e) => noteOf(e) === stage), false),
    note: (stage, text) => corrections.safely(() => note(stage, text), false),
    comments: (shown) => corrections.safely(() => {
      corrections.touched();
      finish();
      const [all, state] = [editor.getSceneElementsIncludingDeleted(), editor.getAppState()];
      const next = withComments(all, shown);
      if (next === all) return;
      const elements = corrections.ruled(next, state);
      // What cannot be seen is not selected.
      const seen = new Set([...chosen(state)].filter((id) => next.find((e) => e.id === id)?.locked !== true));
      const appState = shown || seen.size === chosen(state).size ? {} : selecting(seen, elements);
      editor.updateScene({ elements, appState: appState as never, captureUpdate: CaptureUpdateAction.NEVER });
    }, undefined),
  };
}
