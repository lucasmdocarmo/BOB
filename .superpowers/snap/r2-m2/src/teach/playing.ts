// Which step shows, and whether the next one comes by itself. No React and no clock of its own, so that Node can try it.

type Later = (ms: number, then: () => void) => () => void;

/** Time to look at it, and to read it. */
export const timeFor = (letters: number): number => 6000 + 60 * letters;

export type Playing = ReturnType<typeof createPlaying>;

/** `times` has how long each step shows while it plays, in ms. */
export function createPlaying(times: readonly number[], later: Later) {
  const last = times.length - 1;
  let now = { at: 0, isPlaying: false };
  let cancel: (() => void) | null = null;
  const watching = new Set<() => void>();

  const show = (at: number, wants: boolean) => {
    cancel?.();
    cancel = null;
    const to = Math.max(0, Math.min(at, last));
    // After the last one nothing comes, so there is nothing to pause either.
    const isPlaying = wants && to < last;
    if (isPlaying) cancel = later(times[to]!, () => show(to + 1, true));
    if (to === now.at && isPlaying === now.isPlaying) return;
    now = { at: to, isPlaying };
    for (const changed of [...watching]) changed();
  };

  return {
    get: () => now,
    watch(changed: () => void): () => void {
      watching.add(changed);
      return () => void watching.delete(changed);
    },
    // Whoever turns a page wants to stay on it.
    next: () => show(now.at + 1, false),
    back: () => show(now.at - 1, false),
    go: (at: number) => show(at, false),
    pause: () => show(now.at, false),
    /** From the last step it begins anew. */
    play: () => show(now.at === last ? 0 : now.at, true),
    /** The window goes: no step comes any more, and nobody is told. */
    end() {
      cancel?.();
      cancel = null;
      now = { ...now, isPlaying: false };
    },
  };
}
