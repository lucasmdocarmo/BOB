// The adding and removing of packs, kept outside the screen: the picker can stay open for minutes, and Home can be left
// and shown again meanwhile.
import type { PackAdded } from "../api/types.ts";
import { errorText } from "../api/tauri.ts";
import { addedWords } from "./packWords.ts";

export type PackState = {
  /** What is on its way. While something is, nothing else is started: Rust would open a second picker. */
  busy: "add" | "remove" | null;
  said: string;
  failed: string;
  /** How often the list may have changed. The screen reads it anew each time. */
  changes: number;
};

type Does = {
  add: () => Promise<PackAdded | null>;
  remove: (id: string) => Promise<unknown>;
  page: (id: string) => Promise<unknown>;
  load: () => Promise<void>;
};

export function packWork(does: Does) {
  let state: PackState = { busy: null, said: "", failed: "", changes: 0 };
  const listeners = new Set<() => void>();
  const set = (next: Partial<PackState>) => {
    state = { ...state, ...next };
    listeners.forEach((told) => told());
  };

  /** One change from the press to the answer. `work` gives what to say, or null when nothing has changed. */
  const change = async (busy: "add" | "remove", work: () => Promise<string | null>) => {
    if (state.busy) return;
    set({ busy, said: "", failed: "" });
    try {
      const said = await work();
      set(said === null ? { busy: null } : { busy: null, said, changes: state.changes + 1 });
    } catch (e) {
      set({ busy: null, failed: errorText(e), changes: state.changes + 1 });
    }
  };
  // Why the icons cannot be read is asked of the loader, by the screen: the pack has come or gone all the same.
  const load = () => does.load().catch(() => {});

  return {
    state: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        // What was said has been seen once Home is left, also while a pack is read: an answer that comes later is kept.
        // React can stop and start again at once, so this waits a moment.
        queueMicrotask(() => {
          if (!listeners.size) set({ said: "", failed: "" });
        });
      };
    },
    add: () =>
      change("add", async () => {
        const added = await does.add();
        if (added === null) return null;
        await load();
        return addedWords(added);
      }),
    remove: ({ id, name }: { id: string; name: string }) =>
      change("remove", async () => {
        await does.remove(id);
        await load();
        return `${name} removed.`;
      }),
    async openPage(id: string) {
      set({ failed: "" });
      try {
        await does.page(id);
      } catch (e) {
        set({ failed: errorText(e) });
      }
    },
  };
}
