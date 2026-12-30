// An attempt at a question while it is open: its stage, its answers, and their saving. Each stage is saved as a drawing is, by a
// saver of its own with its own version. No React here, so that typing does not draw the canvas anew.
import type { Attempt } from "../api/types.ts";
import { createSaver, type Saver, type SaverPorts, type SaveState } from "../saving/saver.ts";

export type AttemptPorts = {
  load(): Promise<Attempt | null>; // null: the board has no question
  save(stage: number, text: string, base_version: number): Promise<{ version: number }>;
  open(stage: number): Promise<unknown>;
  now(): number; // milliseconds
  later: SaverPorts["later"];
};
export type AttemptNow = { state: "reading" | "none" | "ready" | "unread"; why: string; attempt: Attempt | null; saving: SaveState };

// The library's limit, counted as Rust counts: by characters, not by the units of `length`.
const LIMIT = 10_000;
export const TOO_LONG = "This answer is too long to be saved. The limit is 10,000 characters.";
export const tooLong = (text: string) => text.length > LIMIT && Array.from(text).length > LIMIT;
const sentence = (e: unknown) => (e instanceof Error ? e.message : String(e));

type Stage = { saver: Saver; state: SaveState };
type Timer = { ms: number; then: () => void; cancel: (() => void) | null };

export function createAttempt(ports: AttemptPorts) {
  let now: AttemptNow = { state: "reading", why: "", attempt: null, saving: { name: "saved", missing: 0 } };
  const watching = new Set<() => void>();
  const stages = new Map<number, Stage>();

  // The savers' timers, so that they can rest while the board is left and go on when it is back. A saver that was stopped
  // would never save by itself again.
  const timers = new Set<Timer>();
  let resting = false;
  const arm = (timer: Timer) => {
    timer.cancel = ports.later(timer.ms, () => { timers.delete(timer); timer.then(); });
  };
  const later: SaverPorts["later"] = (ms, then) => {
    const timer: Timer = { ms, then, cancel: null };
    timers.add(timer);
    if (!resting) arm(timer);
    return () => { timers.delete(timer); timer.cancel?.(); };
  };
  const wake = () => {
    if (!resting) return;
    resting = false;
    for (const timer of timers) arm(timer);
  };

  /** One state for all stages: the worst of them. */
  const saving = (attempt: Attempt | null): SaveState => {
    if (attempt?.answers.some((a) => tooLong(a.text))) return { name: "failed", why: TOO_LONG };
    const states = [...stages.values()].map((s) => s.state);
    for (const name of ["failed", "saving", "unsaved"] as const) {
      const found = states.find((s) => s.name === name);
      if (found) return found;
    }
    return { name: "saved", missing: 0 };
  };
  const tell = (next: Partial<AttemptNow> = {}) => {
    const all = { ...now, ...next };
    now = { ...all, saving: saving(all.attempt) };
    for (const changed of [...watching]) changed();
  };

  // What was opened, chosen or judged while a load runs: what it read may be from before, so these go on top of it.
  let since: ((attempt: Attempt) => Attempt)[] | null = null;
  const change = (how: (attempt: Attempt) => Attempt) => {
    since?.push(how);
    if (now.attempt) tell({ attempt: how(now.attempt) });
  };
  const withAnswer = (stage: number, part: Partial<Attempt["answers"][number]>) => (attempt: Attempt): Attempt =>
    ({ ...attempt, answers: attempt.answers.map((a, i) => (i === stage - 1 ? { ...a, ...part } : a)) });

  function stageOf(stage: number, board_id: string, version: number): Stage {
    const found = stages.get(stage);
    if (found) return found;
    const text = () => now.attempt?.answers[stage - 1]?.text ?? "";
    const made: Stage = {
      state: { name: "saved", missing: 0 },
      saver: createSaver(board_id, { version, stored: [] }, {
        async save(ask) {
          const kept = await ports.save(stage, ask.scene, ask.base_version);
          if (now.attempt) tell({ attempt: withAnswer(stage, { version: kept.version })(now.attempt) });
          return { outcome: "saved", version: kept.version, kept_files: [] };
        },
        snapshot() {
          // The library would refuse it, so it does not go out.
          if (tooLong(text())) throw new Error(TOO_LONG);
          return { scene: text(), files: [] };
        },
        show(state) { made.state = state; tell(); },
        now: () => ports.now(),
        later,
      }),
    };
    stages.set(stage, made);
    return made;
  }

  // An input method that composes a word in a field loses it when BOB changes the words there.
  /** The stage in whose field that goes on. */
  let composed: number | null = null;
  /** The lines that wait for its end. */
  let waiting: (() => void)[] = [];
  const letIn = () => {
    const all = waiting;
    waiting = [];
    for (const then of all) then();
  };

  /** What the library has, but never over words that it does not have yet. */
  function merged(read: Attempt): Attempt {
    const answers = read.answers.map((theirs, i) => {
      const stage = stages.get(i + 1);
      const mine = now.attempt?.answers[i];
      if (mine && (composed === i + 1 || (stage && (stage.state.name !== "saved" || mine.version > theirs.version)))) return { ...theirs, text: mine.text, version: mine.version };
      // Nothing of this stage is waiting: the next change starts a saver on the version read now.
      stages.delete(i + 1);
      return theirs;
    });
    return { ...read, answers };
  }

  // What the library did not take or give, one reason for each kind, so that a success of one kind does not wipe what another
  // has to say. The newest stands.
  type Kind = "load" | "open";
  const refused = new Map<Kind, { why: string }>();
  const why = () => [...refused.values()].at(-1)?.why ?? "";
  const refuse = (kind: Kind, e: unknown) => {
    refused.delete(kind);
    refused.set(kind, { why: sentence(e) });
  };

  /** What the library answers, or a refusal when it has not within the time that a save has. `late` runs when it takes it after that. */
  const answered = <T>(work: () => Promise<T>, late: () => void = () => {}): Promise<T> =>
    new Promise((ok, no) => {
      let isOver = false;
      const stop = later(20000, () => { isOver = true; no(new Error("BOB's library does not answer.")); });
      work().then((given) => { stop(); if (isOver) late(); else ok(given); }, (e) => { stop(); no(e); });
    });

  // The open stage goes to the library one at a time, so that it keeps the stages in the order they were opened, and only
  // the newest of those that wait.
  type Work = { how: (attempt: Attempt) => Attempt; go: () => Promise<unknown>; isShown: () => boolean };
  type Line = { going: Work | null; next: Work | null; last: Work | null }; // last: the newest that went out
  const line: Line = { going: null, next: null, last: null };
  const taken = () => {
    refused.delete("open");
    // The library works again, so that it could not be read before is over too.
    refused.delete("load");
  };
  const tellWhy = () => { if (why() !== now.why) tell({ why: why() }); };
  async function send(): Promise<void> {
    while (line.next) {
      const work = (line.going = line.last = line.next);
      line.next = null;
      let failed: { e: unknown } | null = null;
      try { await answered(work.go, () => landed(work)); } catch (e) { failed = { e }; }
      // With a newer one waiting, that one's answer is what counts.
      if (line.next) continue;
      // Before anyone hears of it: what is opened from now on starts afresh.
      line.going = null;
      if (failed) refuse("open", failed.e);
      else taken();
      tellWhy();
    }
  }
  function open(stage: number): void {
    if (!now.attempt) return;
    line.next = { how: (a) => ({ ...a, stage }), go: () => ports.open(stage), isShown: () => now.attempt?.stage === stage };
    change(line.next.how);
    if (!line.going) void send();
  }
  /** Sends what shows once more. */
  const repeat = () => {
    if (now.attempt) open(now.attempt.stage);
  };
  /** The library took one after BOB gave up on it, and it may have undone a newer one. */
  function landed(work: Work): void {
    const { next, last } = line;
    // One that waits goes after it anyway.
    if (next) return;
    // While the attempt is read an older one goes once more too: what is read may be from before it, and show that stage again.
    if (!work.isShown() || (since && work !== last)) return repeat();
    // Its answer does not tell when the library took it, so what a newer one is told counts.
    if (work !== last) return;
    since?.push(work.how);
    taken();
    tellWhy();
  }

  async function read(): Promise<void> {
    if (now.state !== "ready") tell({ state: "reading", why: "" });
    // What the library has not answered yet may not be in what it gives.
    const unanswered = line.next ?? line.going;
    since = unanswered ? [unanswered.how] : [];
    const before = [...refused];
    try {
      const found = await answered(() => ports.load());
      if (found) {
        // The screen shows what the library has again, so what it refused before this is over.
        for (const [kind, given] of before) if (refused.get(kind) === given) refused.delete(kind);
        refused.delete("load");
        tell({ state: "ready", why: why(), attempt: since.reduce((a, how) => how(a), merged(found)) });
      } else if (now.state !== "ready") tell({ state: "none" });
    } catch (e) {
      refuse("load", e);
      tell({ state: now.state === "ready" ? "ready" : "unread", why: why() });
    } finally {
      since = null;
    }
  }

  let reading: Promise<void> | null = null;
  const load = (): Promise<void> => {
    wake();
    return (reading ??= read().finally(() => void (reading = null)));
  };

  let typed = 0; // changes so far, of any stage
  function type(stage: number, text: string): void {
    const answer = now.attempt?.answers[stage - 1];
    if (!now.attempt || !answer || answer.text === text) return;
    wake();
    typed += 1;
    // The saver comes first: it starts from the version of the words that the library has.
    const { saver } = stageOf(stage, now.attempt.board_id, answer.version);
    tell({ attempt: withAnswer(stage, { text })(now.attempt) });
    saver.changed();
  }

  /** The answer of a stage with each of these lines under it, as a point of a list. Undefined when it stays as it is. */
  function withLines(stage: number, lines: readonly string[]): string | undefined {
    const old = now.attempt?.answers[stage - 1]?.text;
    if (old === undefined || lines.length === 0) return undefined;
    const above = old === "" || old.endsWith("\n") ? old : `${old}\n`;
    return above + lines.map((line) => `- ${line}`).join("\n");
  }
  function append(stage: number, lines: readonly string[]): void {
    const next = withLines(stage, lines);
    if (next !== undefined) type(stage, next);
  }

  return {
    get: (): AttemptNow => now,
    watch(changed: () => void): () => void {
      watching.add(changed);
      return () => void watching.delete(changed);
    },
    load,
    open,
    /** Tries once more what `why` is about. A stage that was refused still shows, so it is sent as it shows. */
    again(): Promise<void> {
      if (refused.has("open")) repeat();
      return refused.has("load") ? load() : Promise.resolve();
    },
    type,
    /** Adds each line under what is there, as a point of a list. `then` runs once they are in. */
    append(stage: number, lines: readonly string[], then: () => void = () => {}): void {
      const add = () => (append(stage, lines), then());
      if (composed === stage) waiting.push(add);
      else add();
    },
    /** Whether the library would still take the answer with these lines in it. */
    fits: (stage: number, lines: readonly string[]): boolean => !tooLong(withLines(stage, lines) ?? ""),
    /** The stage in whose field a word is being composed, or null at its end. BOB changes nothing in that field meanwhile. */
    composing(stage: number | null): void {
      composed = stage;
      if (stage === null) letIn();
    },
    // The library keeps these by itself, with the answer of Claude or by a command of its own. This shows them.
    /** `print` is of what was judged, and not of what stands there by now. A review can lack its verdict. */
    judged(stage: number, ready: boolean | null, print: string | null): void {
      change(withAnswer(stage, { ready, judged: print }));
    },
    /** The learner has a solution of BOB's for the stage. */
    solved(stage: number): void {
      change(withAnswer(stage, { solved: true }));
    },
    compared(print: string | null): void {
      change((attempt) => ({ ...attempt, compared: print }));
    },
    /** `at` is in seconds, or null for a question that goes on. */
    finished(at: number | null): void {
      change((attempt) => ({ ...attempt, finished_at: at }));
    },
    /** True when the library has every word. */
    async flush(): Promise<boolean> {
      wake();
      // The board may be left right after this.
      letIn();
      for (;;) {
        const before = typed;
        // Side by side, as their timers save: in the last moments every stage goes out, and one that the library does not
        // answer holds back no other. A saver with nothing to do sends nothing.
        const safe = await Promise.all([...stages.values()].map(({ saver }) => saver.flush()));
        if (!safe.every(Boolean)) return false;
        // Words typed into a stage that had had its turn get another one.
        if (typed === before) return true;
      }
    },
    /** For leaving the board: nothing starts by itself until `load`, `type` or `flush`. It does not save. */
    stop(): void {
      resting = true;
      for (const timer of timers) {
        timer.cancel?.();
        timer.cancel = null;
      }
    },
  };
}
export type OpenAttempt = ReturnType<typeof createAttempt>;
