// The learner's own question while Claude writes it, which takes a minute. It is kept outside the screen: Home can be left and
// shown again meanwhile. No React and nothing of the window's in here, so that Node can try it.
import type { caller } from "../api/commands.ts";
import { errorText } from "../api/tauri.ts";
import type { ChallengeSummary } from "../api/types.ts";

export type WritingNow = {
  /** What stands in the box. */
  draft: string;
  /** The request while Claude writes, or null. */
  id: string | null;
  /** What did not work, to be read under the box. It stays while the learner types: they have perhaps not read it yet. */
  why: string;
  /** Stop was pressed, and the request has not ended yet. */
  isStopping: boolean;
  /** The question that was written last since BOB started. A list that was read before it does not have it. */
  written: string | null;
  /** How the last one ended, to be said where it is not seen. A failure is in `why`. */
  end: "written" | "stopped" | null;
};

export type WritingPorts = {
  call: ReturnType<typeof caller>;
  newId: () => string;
  /** Nothing was written: how Claude stands may be the reason. */
  failed: () => void;
};

export type Writing = ReturnType<typeof createWriting>;

export function createWriting({ call, newId, failed }: WritingPorts) {
  let now: WritingNow = { draft: "", id: null, why: "", isStopping: false, written: null, end: null };
  const watching = new Set<() => void>();
  const show = (change: Partial<WritingNow>) => {
    now = { ...now, ...change };
    for (const changed of [...watching]) changed();
  };
  const ended = { id: null, isStopping: false };

  return {
    get: () => now,
    watch(changed: () => void): () => void {
      watching.add(changed);
      return () => {
        watching.delete(changed);
        // Home was left, and has shown the end. In development React goes and comes back at once: that is no leaving.
        queueMicrotask(() => {
          if (watching.size === 0) now = { ...now, end: null };
        });
      };
    },

    type: (draft: string) => show({ draft }),
    /** What did not work is over. */
    clear(): void {
      if (now.why) show({ why: "" });
    },

    /** Has Claude write what is in the box. One at a time. Null when nothing came of it: `why` says it, or it was stopped. */
    async send(): Promise<ChallengeSummary | null> {
      const { draft: question } = now;
      if (now.id !== null || !question.trim()) return null;
      const id = newId();
      show({ id, why: "", end: null });
      try {
        const made = await call("write_challenge", { request_id: id, question });
        // What was typed meanwhile is the next one. A line break is not: a second Enter on the button comes into the box.
        const isSame = now.draft.trim() === question.trim();
        show({ ...ended, why: "", end: "stopped", ...(made && { end: "written", written: made.id, draft: isSame ? "" : now.draft }) });
        return made;
      } catch (e) {
        show({ ...ended, why: errorText(e) });
        failed();
        return null;
      }
    },

    /** Ends what is being written. The words stay in the box. */
    stop(): void {
      const { id } = now;
      if (id === null || now.isStopping) return;
      show({ isStopping: true, why: "" });
      call("stop_chat", { request_id: id }).catch((e: unknown) => {
        if (now.id === id) show({ isStopping: false, why: errorText(e) });
      });
    },
  };
}
