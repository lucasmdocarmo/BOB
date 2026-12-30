// The learner's settings as the screens know them, and whether the Settings window shows. The chat uses both.
import { call, errorText } from "../api/tauri.ts";
import type { Settings } from "../api/types.ts";

export type Section = "general" | "claude" | "shortcuts";

type Asks = { load: () => Promise<Settings>; change: (key: string, value: string) => Promise<Settings> };

export function settingsStore(ask: Asks) {
  let value: Settings | null = null;
  let failure = "";
  let loading = false;
  // One after the other: each answer holds every setting, and an older one must not come last.
  let queue: Promise<unknown> = Promise.resolve();
  const watchers = new Set<() => void>();
  const tell = () => watchers.forEach((changed) => changed());

  const run = (work: () => Promise<Settings>): Promise<void> => {
    const done = queue.then(work).then((next) => {
      value = next;
      failure = "";
      tell();
    });
    queue = done.catch(() => {});
    return done;
  };

  /** Reads them, unless they are there or on their way. */
  const load = () => {
    if (value !== null || loading) return;
    loading = true;
    void run(ask.load).then(
      () => (loading = false),
      (e: unknown) => {
        loading = false;
        failure = errorText(e);
        tell();
      },
    );
  };

  return {
    /** Null until they are read. */
    get: () => value,
    /** Why they could not be read, or nothing. */
    failure: () => failure,
    /** Once more, after they could not be read. */
    load,
    /** The first who watches has them read. */
    watch(changed: () => void): () => void {
      watchers.add(changed);
      load();
      return () => void watchers.delete(changed);
    },
    /** A change that fails leaves what was there, and fails with Rust's sentence. */
    change: (key: string, next: string): Promise<void> => run(() => ask.change(key, next)),
  };
}

export const settings = settingsStore({
  load: () => call("settings"),
  change: (key, value) => call("change_setting", { key, value }),
});

/** Changes a setting. Why it did not work goes to `say`, which shows it where the learner is. */
export const changing = (say: (why: string) => void, key: string, value: string) => settings.change(key, value).catch((e: unknown) => say(errorText(e)));

/** The section of the window that shows, or null while it is closed. */
function windowStore() {
  let at: Section | null = null;
  const watchers = new Set<() => void>();
  const show = (next: Section | null) => {
    if (next === at) return;
    at = next;
    watchers.forEach((changed) => changed());
  };
  return {
    get: () => at,
    watch(changed: () => void): () => void {
      watchers.add(changed);
      return () => void watchers.delete(changed);
    },
    open: (next?: Section) => show(next ?? at ?? "claude"),
    close: () => show(null),
  };
}

export const settingsWindow = windowStore();

/** Opens Settings over whatever shows. While they are open, a section changes what shows in them. */
export function openSettings(at?: Section): void {
  settingsWindow.open(at);
}
