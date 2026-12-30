import type { BoardFile, BoardSave, SaveBoard } from "../api/types.ts";

export type SaveState =
  | { name: "unsaved" | "saving" }
  | { name: "saved"; missing: number } // how many pictures of the board the library did not keep
  | { name: "failed"; why: string }
  // why: the last answer to the question failed. aside: all of the drawing is set aside, but for the pictures that are missing.
  | { name: "conflict"; why?: string; aside: boolean; missing: number };
export type Snapshot = { scene: string; files: BoardFile[] }; // the files its picture elements use
export type SaverPorts = {
  save: (ask: SaveBoard) => Promise<BoardSave>;
  snapshot: () => Snapshot;
  show: (state: SaveState) => void;
  now: () => number; // milliseconds
  /** Runs `then` after `ms`, unless the function it gives back is called first. */
  later: (ms: number, then: () => void) => () => void;
};
export type Saver = {
  changed: () => void; // the drawing changed
  flush: () => Promise<boolean>; // puts everything in safety now: saves, or sets aside while a question is open
  keepMine: () => Promise<boolean>; // the answer to a conflict
  stop: () => void; // no timer runs any more; `flush` still works
};

// The waits after one, two, three and more failures in a row.
const RETRY = [2000, 5000, 15000, 30000];

export function createSaver(id: string, start: { version: number; stored: readonly string[] }, ports: SaverPorts): Saver {
  let version = start.version;
  let stored = new Set(start.stored);
  let changes = 0;
  let safe = 0;
  let missing = 0;
  let failures = 0;
  let waitingSince: number | null = null;
  let conflict = false;
  let unanswered = ""; // why the last answer to the question failed
  let stopped = false;
  let running: Promise<boolean> | null = null;
  let cancel: (() => void) | null = null;
  // A save BOB gave up on after 20 seconds. The library may still write it; true once it has, and BOB has taken it.
  let late: Promise<boolean> | null = null;

  const clear = () => { cancel?.(); cancel = null; };
  const plan = (ms: number) => {
    clear();
    if (stopped) return;
    cancel = ports.later(ms, () => { cancel = null; void alone(async () => changes === safe || conflict || send("ask")); });
  };
  const planChange = () => {
    // The ten seconds count from the first change, or someone who draws without a pause is never saved.
    waitingSince ??= ports.now();
    plan(Math.max(0, Math.min(1000, waitingSince + 10000 - ports.now())));
  };

  const tellConflict = () => ports.show({ name: "conflict", ...(unanswered && { why: unanswered }), aside: changes === safe, missing });
  const tell = () => {
    unanswered = "";
    if (conflict) tellConflict();
    else if (changes > safe) { ports.show({ name: "unsaved" }); if (!cancel) planChange(); }
    else ports.show({ name: "saved", missing });
  };

  /** `takeLate` is given the answer that comes after the 20 seconds, and says whether the library wrote the save. */
  function answered(ask: SaveBoard, takeLate: (answer: BoardSave) => boolean): Promise<BoardSave> {
    return new Promise((ok, no) => {
      const going = ports.save(ask);
      const stop = ports.later(20000, () => {
        const mine: Promise<boolean> = going.then(takeLate, () => false).then((taken) => {
          if (late === mine) late = null;
          // A save that runs now shows the new state itself when it ends.
          if (taken && !running) tell();
          return taken;
        });
        late = mine;
        no("BOB's library does not answer.");
      });
      going.then((a) => { stop(); ok(a); }, (e) => { stop(); no(e); });
    });
  }

  /** Waits for the save BOB gave up on, at most as long again. True when the library wrote it after all. */
  function landed(given: Promise<boolean>): Promise<boolean> {
    return new Promise((ok) => {
      const stop = ports.later(20000, () => { if (late === given) late = null; ok(false); });
      void given.then((taken) => { stop(); ok(taken); });
    });
  }

  async function send(on_conflict: SaveBoard["on_conflict"]): Promise<boolean> {
    clear();
    waitingSince = null;
    const upTo = changes;
    ports.show({ name: "saving" });
    try {
      const { scene, files } = ports.snapshot();
      // One save at a time, also after BOB gave up on one. If the library wrote that one after all, the version, the
      // question and what is in safety are new: whoever asked for this save looks again.
      if (late && (await landed(late))) { tell(); return true; }
      const base_version = version;
      const new_files = on_conflict === "ask" ? files.filter((f) => !stored.has(f.file_id)) : files;
      const answer = await answered({ id, scene, base_version, new_files, on_conflict }, (lateAnswer) => {
        if (lateAnswer.outcome !== "saved" || lateAnswer.version <= version) return false;
        conflict = false;
        failures = 0;
        version = lateAnswer.version;
        stored = new Set(lateAnswer.kept_files);
        missing = files.filter((f) => !stored.has(f.file_id)).length;
        // Not what was set aside after it: the board has this drawing now, and an older one than the screen is not all.
        safe = upTo;
        return true;
      });
      failures = 0;
      if (answer.outcome === "changed_elsewhere") {
        // The drawing in the way is BOB's own save, written after BOB gave up on it and taken meanwhile: not a
        // question for anyone. This save goes out again, on top of it.
        if (answer.version === version && version !== base_version) return await send(on_conflict);
        // The version of the answer is not taken: with it the next save would be an ordinary one, over the other drawing.
        conflict = true;
        clear();
      } else safe = upTo;
      if (answer.outcome === "saved") {
        conflict = false;
        version = answer.version;
        stored = new Set(answer.kept_files);
        missing = files.filter((f) => !stored.has(f.file_id)).length;
      }
      tell();
      return true;
    } catch (e) {
      // A save BOB gave up on landed meanwhile with all there is to save. That this one failed, mostly because the library
      // has moved on, then loses nothing, and nothing would try again that could put the state right.
      if (!conflict && changes === safe) { tell(); return true; }
      const why = e instanceof Error ? e.message : String(e);
      if (conflict) {
        unanswered = why;
        tellConflict();
      } else {
        ports.show({ name: "failed", why });
        if (!cancel) plan(RETRY[Math.min(failures, RETRY.length - 1)] ?? 30000);
        failures += 1;
      }
      return false;
    }
  }

  async function alone(work: () => Promise<boolean>): Promise<boolean> {
    // A loop, not one wait: another may have started while this one waited.
    while (running) await running;
    running = work();
    try { return await running; } finally { running = null; }
  }

  return {
    changed: () => {
      const wasSafe = changes === safe;
      changes += 1;
      if (conflict) {
        // Nothing saves it before the question is answered or the board is left.
        if (wasSafe && !running) tellConflict();
        return;
      }
      if (!running) ports.show({ name: "unsaved" });
      planChange();
    },
    flush: () => alone(async () => {
      while (changes > safe) if (!(await send(conflict ? "set_aside" : "ask"))) return false;
      return missing === 0;
    }),
    keepMine: () => alone(() => send("keep_mine")),
    stop: () => { stopped = true; clear(); },
  };
}
