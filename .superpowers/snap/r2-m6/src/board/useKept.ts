import { useCallback, useEffect, useRef, useState } from "react";
import { call, errorText } from "../api/tauri.ts";
import type { Board, Reason } from "../api/types.ts";
import type { SaveState } from "../saving/saver.ts";
import { asideSince, forgetAside } from "./unanswered.ts";

/** Now, as the library counts the time. */
const seconds = () => Math.floor(Date.now() / 1000);

type Shown = {
  board: Board | null;
  state: SaveState;
  /** Changes with every save: a save can add a kept drawing. */
  savedAt: number;
  isBroken: boolean;
  show: (next: Board) => void;
  fail: (why: string) => void;
};

export type KeptDrawings = {
  /** The drawing that made way while the board is open and can be brought back, by its version. */
  aside: string | null;
  /** How many are offered, one after the other. */
  count: number;
  /** Whether the library has a drawing to show in place of a board that cannot be shown. Null until it has said so. */
  hasLast: boolean | null;
  /** What cannot be shown was itself brought back in place of one that could not. */
  isSecond: boolean;
  /** "Load theirs" was pressed. What it gives is called once theirs shows, and offers the drawing that was set aside. */
  loadsTheirs: () => () => void;
  /** "Keep mine" was pressed. Once mine is saved, theirs is offered. */
  keepsMine: () => void;
  /** Both put the present drawing aside in the same way, and throw when the library cannot do it. */
  bringBack: () => Promise<void>;
  bringLast: () => Promise<void>;
  /** The learner needs the drawing that is offered no more. The library keeps it all the same. */
  close: () => void;
  /** The learner draws, so what shows can be shown. */
  drawn: () => void;
};

/**
 * The drawings that the library keeps when one gives way to another, as far as the learner needs them: the one that was set aside
 * while the board is open, and the last one when the board cannot be shown.
 */
export function useKept(id: string, { board, state, savedAt, isBroken, show, fail }: Shown): KeptDrawings {
  // The newest at the end, which is offered. One that was not used is offered again after it: no other way leads to it.
  const [aside, setAside] = useState<readonly string[]>([]);
  const [hasLast, setHasLast] = useState<boolean | null>(null);
  const [isSecond, setIsSecond] = useState(false);
  /** What was tried in place of a board that could not be shown, and that board itself. */
  const tried = useRef(new Set<string>());
  const openedAt = useRef(0);
  /** When "Keep mine" was pressed, until mine is saved. */
  const keptAt = useRef<number | null>(null);
  const versions = useCallback(() => call("board_versions", { board_id: id }), [id]);
  /** Not one from an earlier visit: an empty drawing is not kept, and then there is none. */
  const newest = useCallback(async (reason: Reason, from: number) => (await versions()).find((each) => each.reason === reason && each.kept_at >= from)?.id, [versions]);
  const last = useCallback(async () => (await versions()).find((each) => !tried.current.has(each.id))?.id, [versions]);
  /** What to look for again: the library did not say which drawing was set aside. */
  const owed = useRef<{ reason: Reason; from: number } | null>(null);
  const offer = useCallback(
    (reason: Reason, from: number) =>
      void newest(reason, from).then(
        (found) => {
          owed.current = null;
          if (reason === "set_aside") forgetAside(id);
          if (found) setAside((all) => [...all.filter((each) => each !== found), found]);
        },
        (e: unknown) => {
          owed.current = { reason, from };
          fail(errorText(e));
        },
      ),
    [id, newest, fail],
  );
  // The next good save shows that the library answers again.
  useEffect(() => {
    if (owed.current) offer(owed.current.reason, owed.current.from);
  }, [savedAt, offer]);

  useEffect(() => {
    if (!board) return;
    openedAt.current = seconds();
    keptAt.current = null;
    const from = asideSince(id);
    if (from !== null) offer("set_aside", from);
  }, [id, board, offer]);

  // By the state and not by the answer to the press: the library can write mine after BOB gave up on it.
  useEffect(() => {
    if (state.name !== "saved" || keptAt.current === null) return;
    offer("replaced", keptAt.current);
    keptAt.current = null;
  }, [state, offer]);

  useEffect(() => {
    setHasLast(null);
    if (!isBroken) return;
    let live = true;
    last().then(
      (found) => live && setHasLast(found !== undefined),
      (e: unknown) => live && fail(errorText(e)),
    );
    return () => {
      live = false;
    };
  }, [isBroken, board, savedAt, last, fail]);

  const restore = async (version: string) => {
    const from = seconds();
    const next = await call("restore_board_version", { board_id: id, version_id: version });
    let gone: string | undefined;
    let why = "";
    const isTold = !(isBroken && isSecond);
    try {
      gone = await newest("before_restore", from);
    } catch (e) {
      why = errorText(e);
      if (isTold) owed.current = { reason: "before_restore", from };
    }
    if (isBroken) for (const each of [version, gone]) if (each) tried.current.add(each);
    show(next);
    setIsSecond(isBroken);
    // The board that could not be shown is offered too: it may be Excalidraw that failed, and not the drawing. One that was only
    // tried in its place is not.
    const isOffered = gone !== undefined && isTold;
    setAside((all) => [...all.filter((each) => each !== version), ...(isOffered ? [gone!] : [])]);
    if (why) fail(why);
  };

  return {
    aside: aside.at(-1) ?? null,
    count: aside.length,
    hasLast,
    isSecond,
    loadsTheirs: () => {
      const from = openedAt.current;
      return () => offer("set_aside", from);
    },
    keepsMine: () => {
      keptAt.current = seconds();
    },
    bringBack: async () => {
      const version = aside.at(-1);
      if (version) await restore(version);
    },
    bringLast: async () => {
      const version = await last();
      if (version) await restore(version);
      else setHasLast(false);
    },
    close: () => setAside((all) => all.slice(0, -1)),
    drawn: () => {
      if (isSecond) setIsSecond(false);
    },
  };
}
