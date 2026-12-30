import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointer, type ReactNode } from "react";
import type { BoardFile } from "../api/types.ts";
import { isUndo } from "../chat/keys.ts";
import { isOnlyDrawings } from "../pieces/keys.ts";
import type { Snapshot } from "../saving/saver.ts";
import { isHeld } from "../lesson/keys.ts";
import { bobFor, type Bob } from "./bob.ts";
import { Excalidraw, MainMenu, fingerprint, opened, snapshotOf, type Editor, type Report } from "./editor.ts";
import { forDrawing, inTextField, onControl, onQuestion } from "./scene.ts";

/** The editor on the screen, and the rules at work on it. */
export type Working = { editor: Editor; bob: Bob };

type Props = {
  scene: string; // "" for a board never drawn on
  files: BoardFile[];
  viewOnly?: boolean; // for earlier versions
  onChange?: () => void; // a real change, not a scroll or a selection
  onReady?: (snapshot: () => Snapshot) => void; // neither this, onChange nor onWorking is called with `viewOnly`
  onWorking?: (working: Working | null) => void; // for what lies over the canvas; null when the editor goes
  children?: ReactNode; // what lies over the canvas: a piece dropped on it lands on the board
};

export default function Canvas({ scene, files, viewOnly = false, onChange, onReady, onWorking, children }: Props) {
  // Read here, while React draws, so that a scene that cannot be read reaches the guard around the canvas. Excalidraw
  // reads it again later, where nothing catches an error, and the screen would say "Loading scene..." for ever.
  const [initialData] = useState(() => opened(scene, files));
  // Null for an earlier version, which is only looked at.
  const working = useRef<Working | null>(null);
  // The one that `onWorking` was told of. Excalidraw gives its editor while React draws, too early to tell anyone; its
  // first report is the first moment to do so.
  const told = useRef<Working | null>(null);
  const shift = useRef(false);
  // With Space held down the drawing is scrolled, under the same cursor that shows on a handle.
  const isSpaceDown = useRef(false);
  /** Whether the last press was on one of Excalidraw's own handles, and stopped. */
  const wasOnHandle = useRef(false);
  // The drawing as Excalidraw last reported it. A save reads this, never the editor: Excalidraw empties its scene while
  // it closes, and the save made on leaving a board runs after that.
  const last = useRef<Report | null>(null);
  const seen = useRef<string | null>(null);
  // Shut before Excalidraw closes (a layout cleanup here runs before the editor's own), so that nothing it reports
  // while closing is taken for the drawing. Opened in the effect itself, or React's development mode, which runs the
  // cleanup once on the first showing, would shut it for good.
  const closed = useRef(false);
  useLayoutEffect(() => {
    closed.current = false;
    if (!viewOnly) onReady?.(() => (last.current ? snapshotOf(working.current?.bob.atRest(last.current) ?? last.current) : { scene, files }));
    return () => {
      closed.current = true;
      told.current = null;
      if (!viewOnly) onWorking?.(null);
    };
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const bob = working.current?.bob;
      bob?.touched();
      const command = (e.metaKey || e.ctrlKey) && !inTextField(e.target);
      // Behind a question Cmd+D would make a copy, and Cmd+G a group. Undo and redo do go on from there.
      if (command && onQuestion(e.target) && !isUndo(e)) {
        if (isOnlyDrawings({ key: e.key, code: e.code, meta: e.metaKey, ctrl: e.ctrlKey, shift: e.shiftKey, alt: e.altKey })) e.preventDefault();
        e.stopPropagation();
        return;
      }
      // Cmd+Backspace and Cmd+Delete open Excalidraw's own dialog, which resets the background and the pen with the
      // drawing. In a text field they erase a line, and stay.
      if (command && (e.key === "Backspace" || e.key === "Delete")) {
        e.stopPropagation();
        return;
      }
      // Nor does Cmd+X from a button outside the drawing cut what is selected behind it.
      if (command && e.key.toLowerCase() === "x" && !forDrawing(e.target)) {
        e.stopPropagation();
        return;
      }
      // Ctrl+Cmd+F is the Window menu's Full Screen. Excalidraw does not look at Ctrl, and would open its search.
      if (e.metaKey && e.ctrlKey && e.code === "KeyF") {
        e.stopPropagation();
        return;
      }
      // Only keys that Excalidraw would act on: this hears them before BOB's own buttons do. A key with Cmd reaches it
      // from those too (`keepKeys`).
      if (!bob || !(command || forDrawing(e.target)) || (e.key === "Enter" && onControl(e.target)) || !bob.key(e)) return;
      // Or the browser goes on: after Cmd+X with a `cut`, after Enter with a letter for the field that has just opened.
      e.preventDefault();
      e.stopPropagation();
    };
    // The Edit menu of a Mac sends this, without a key.
    const cut = (e: ClipboardEvent) => {
      if (inTextField(e.target) || !forDrawing(e.target) || !working.current?.bob.cut()) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const space = (e: KeyboardEvent) => {
      if (e.code === "Space") isSpaceDown.current = e.type === "keydown";
    };
    /** The arrow keys that went down for the drawing. */
    const moving = new Set<string>();
    const left = () => {
      isSpaceDown.current = false;
      moving.clear();
    };
    const begin = (e: KeyboardEvent) => {
      if (!e.repeat) moving.delete(e.key);
    };
    const move = (e: KeyboardEvent) => {
      if (e.key.startsWith("Arrow") && !(e.target instanceof Element && e.target.closest("input, textarea, select"))) moving.add(e.key);
    };
    // When an arrow key is let go of, Excalidraw attaches the selected arrows anew, wherever that key went down, and a
    // straight arrow is a changed one then: every arrow key in a name or on a button would be a step for undo. Of several
    // keys that are held at once the last one counts.
    const stay = (e: KeyboardEvent) => {
      // While Cmd is held a Mac says nothing of the other keys that are let go of.
      if (e.key === "Meta") moving.clear();
      if (e.key.startsWith("Arrow") && !(moving.delete(e.key) && moving.size === 0)) e.stopPropagation();
    };
    const press = ({ target }: PointerEvent) => {
      // Not on Excalidraw's message, which may say that a rule has failed: whoever closes that does not go on yet.
      if (!(target instanceof Element && target.closest(".Toast"))) working.current?.bob.touched();
      working.current?.bob.pointer.down();
      working.current?.bob.hold(target instanceof Element && target.closest(".workspace") !== null);
    };
    const click = ({ target }: MouseEvent) => {
      if (target instanceof Element && target.closest('[data-testid="button-undo"], [data-testid="button-redo"]')) working.current?.bob.undone();
    };
    const drag = (e: PointerEvent) => working.current?.bob.pointer.move(e);
    const drop = (e: PointerEvent) => {
      working.current?.bob.pointer.up(e);
      working.current?.bob.hold(false);
    };
    const lose = () => {
      working.current?.bob.pointer.up();
      working.current?.bob.hold(false);
    };
    const release = (e: KeyboardEvent) => working.current?.bob.released(e);
    /** Listens until this canvas goes, but not while a lesson lies over it. */
    const stop = new AbortController();
    const listen = <K extends keyof WindowEventMap & keyof HTMLElementEventMap>(on: Window | HTMLElement, kind: K, heard: (e: WindowEventMap[K] & HTMLElementEventMap[K]) => void, capture = false) =>
      on.addEventListener(kind, (e) => void (isHeld() || heard(e as WindowEventMap[K] & HTMLElementEventMap[K])), { signal: stop.signal, capture });
    listen(window, "keydown", key, true);
    // Not in capture: Excalidraw finishes what the key did first.
    listen(window, "keyup", release);
    // On the body BOB's own parts have heard a key, or kept it, and Excalidraw has not heard it yet.
    listen(window, "keydown", begin, true);
    listen(document.body, "keydown", move);
    listen(document.body, "keyup", stay);
    listen(window, "pointerdown", press, true);
    listen(window, "pointermove", drag, true);
    listen(window, "pointerup", drop, true);
    listen(window, "pointercancel", lose, true);
    listen(window, "click", click, true);
    listen(window, "cut", cut, true);
    listen(window, "keydown", space, true);
    listen(window, "keyup", space, true);
    listen(window, "blur", left);
    return () => stop.abort();
  }, []);

  /**
   * Whether a press is on one of the handles that Excalidraw draws around a piece or a group. It cannot be told not to, and
   * they would stretch a piece, or let go of all that is selected. Only the cursor says where they are, and a finger has none.
   */
  const isOnHandle = ({ target, button, pointerType }: ReactPointer): boolean => {
    const view = working.current?.bob.view();
    if (!view?.selected.bob || view.tool !== "selection" || button !== 0 || pointerType === "touch" || isSpaceDown.current) return false;
    return target instanceof HTMLCanvasElement && /resize|grab/.test(target.style.cursor);
  };

  return (
    <div
      className={viewOnly ? "canvas view-only" : "canvas"}
      // Excalidraw tells of a press without its keys.
      onPointerDownCapture={(e) => {
        shift.current = e.shiftKey;
        wasOnHandle.current = isOnHandle(e);
        if (wasOnHandle.current) e.stopPropagation();
      }}
      onDoubleClickCapture={(e) => {
        if (e.target instanceof HTMLCanvasElement && (wasOnHandle.current || working.current?.bob.doubleClicked(e))) e.stopPropagation();
      }}
    >
      <Excalidraw
        initialData={initialData}
        excalidrawAPI={(editor) => {
          if (!viewOnly) working.current = { editor, bob: bobFor(editor) };
        }}
        viewModeEnabled={viewOnly}
        // Excalidraw pastes only while the keyboard's focus is inside it, and nothing else puts it there when a board
        // opens. An earlier version leaves the focus on the list it was chosen from. Whoever writes beside a drawing that comes late
        // writes on.
        autoFocus={!viewOnly && !inTextField(document.activeElement)}
        onChange={(...report) => {
          const at = working.current;
          if (!at || closed.current) return;
          if (told.current !== at) {
            told.current = at;
            onWorking?.(at);
          }
          // Not the drawing yet: BOB has just put something right in it, and Excalidraw reports again.
          if (at.bob.reported(report)) return;
          last.current = report;
          const now = fingerprint(report);
          const before = seen.current;
          seen.current = now;
          // The first report is the board as it was opened.
          if (before !== null && before !== now) onChange?.();
        }}
        onPointerDown={(tool, down) => working.current?.bob.pressed(tool, down, shift.current)}
        onPointerUp={() => working.current?.bob.pointer.over()}
        onDuplicate={(next, before) => {
          working.current?.bob.arrived(next, before);
        }}
        // Real colours on a dark canvas. Excalidraw's dark theme only inverts the drawing with a filter.
        theme="light"
        langCode="en"
        // Undo works right after a press on BOB's own buttons too.
        handleKeyboardGlobally
        aiEnabled={false}
        validateEmbeddable={false}
        onLinkOpen={(_element, event) => event.preventDefault()}
        UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, export: false, saveAsImage: false, toggleTheme: null } }}
      >
        {/* In place of Excalidraw's own menu, whose items lead to its websites. An earlier version is only looked at. */}
        <MainMenu>
          {!viewOnly && <MainMenu.Item onSelect={() => working.current?.bob.eraseEverything()}>Erase everything</MainMenu.Item>}
        </MainMenu>
      </Excalidraw>
      {children}
    </div>
  );
}
