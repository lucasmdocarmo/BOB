import { useEffect, useRef, useState, type RefObject } from "react";
import { call } from "../api/tauri.ts";
import type { Board } from "../api/types.ts";
import { keepTyped } from "../canvas/field.ts";
import { createSaver, type Saver, type SaverPorts, type SaveState, type Snapshot } from "../saving/saver.ts";
import { noting } from "../challenge/noting.ts";
import { asideSince, forgetAside, noteAside } from "./unanswered.ts";

export const later: SaverPorts["later"] = (ms, then) => {
  const timer = window.setTimeout(then, ms);
  return () => window.clearTimeout(timer);
};

const SAVED: SaveState = { name: "saved", missing: 0 };

export type BoardSaving = {
  /** The saver of the canvas that shows now; null while there is none. */
  saver: RefObject<Saver | null>;
  state: SaveState;
  /** The same, at once: for who has waited for a save, and goes on before the screen is drawn anew. */
  now: RefObject<SaveState>;
  /** Why the last save failed; "" once one went well, and before any has failed. */
  why: string;
  /** When the library last held all of the drawing, in milliseconds: the last good save, or the moment the board opened. */
  savedAt: number;
};

/**
 * Saves in the last moments in which the page still runs: when the window is hidden, and when the page goes away. And when
 * the window loses the focus: quitting from the Dock, logging out and shutting down end BOB without asking the page.
 * What is being typed in a field is put on the board first. Returns how to stop.
 */
export function atLastMoments(save: () => void): () => void {
  const last = () => {
    keepTyped();
    save();
  };
  const hidden = () => {
    if (document.visibilityState === "hidden") last();
  };
  document.addEventListener("visibilitychange", hidden);
  window.addEventListener("pagehide", last);
  window.addEventListener("blur", last);
  return () => {
    document.removeEventListener("visibilitychange", hidden);
    window.removeEventListener("pagehide", last);
    window.removeEventListener("blur", last);
  };
}

/**
 * Saves the board that one canvas shows. `snapshot` is that canvas's own, and null until the canvas is there. A new
 * board object, or a new canvas, gets a new saver: an old saver with a new canvas would save the wrong drawing.
 */
export function useBoardSaving(board: Board | null, snapshot: (() => Snapshot) | null): BoardSaving {
  const saver = useRef<Saver | null>(null);
  const [state, setState] = useState<SaveState>(SAVED);
  const now = useRef<SaveState>(SAVED);
  const [why, setWhy] = useState("");
  const [savedAt, setSavedAt] = useState(0);
  // Made here, inside the effect: React's development mode runs every effect twice, and a saver made outside would
  // stay stopped after the first cleanup.
  useEffect(() => {
    // What the saver of the canvas before said is not about this one.
    now.current = SAVED;
    setState(SAVED);
    setWhy("");
    if (!board || !snapshot) return;
    setSavedAt(Date.now());
    // That saver may still be waiting for an answer when its canvas has gone: it is not shown any more.
    let shown = true;
    let isAside = false;
    /** Tells that the notes on the drawing that was taken last are in the library. */
    let noted = () => {};
    const made = createSaver(
      board.id,
      { version: board.version, stored: board.files.map((f) => f.file_id) },
      {
        save: async (ask) => {
          const own = noted;
          // Before the library has it: BOB can end before the answer comes, and then nobody would look for the drawing. Where none was
          // set aside after all, none is found.
          if (ask.on_conflict === "set_aside") {
            isAside ||= asideSince(board.id) === null;
            noteAside(board.id, Math.floor(Date.now() / 1000));
          }
          const answer = await call("save_board", ask);
          // Also when the canvas has gone meanwhile. Once mine is the board after all, there is nothing to tell.
          if (answer.outcome === "saved") {
            own();
            if (isAside) forgetAside(board.id);
            isAside = false;
          }
          if (shown && answer.outcome !== "changed_elsewhere") setSavedAt(Date.now());
          return answer;
        },
        snapshot: () => {
          noted = noting.atSave(board.id);
          return snapshot();
        },
        show: (next) => {
          if (!shown) return;
          now.current = next;
          setState(next);
          if (next.name === "saved") setWhy("");
          else if ((next.name === "failed" || next.name === "conflict") && next.why) setWhy(next.why);
        },
        now: Date.now,
        later,
      },
    );
    saver.current = made;
    const stop = atLastMoments(() => void made.flush());
    return () => {
      stop();
      shown = false;
      void made.flush();
      made.stop();
      if (saver.current === made) saver.current = null;
    };
  }, [board, snapshot]);
  return { saver, state, now, why, savedAt };
}
