// The look of the page, which is the learner's choice in Settings: the class `light` on the page's root, for the styles. A board and
// the drawing of a lesson have a look of their own (see src/styles/base.css).
import type { settingsStore } from "./store.ts";

/** Read before the first paint too, by public/first-look.js. */
const STORE = "bob.theme";

type Followed = Pick<ReturnType<typeof settingsStore>, "failure" | "watch"> & { get: () => { theme: string } | null };

/** Once, for the life of the page. Until the settings are read it keeps the look of its first paint. */
export function followTheme(settings: Followed, root: Pick<HTMLElement, "classList"> = document.documentElement, kept: Pick<Storage, "setItem"> | null = storage()): void {
  const follow = () => {
    const chosen = settings.get();
    if (!chosen && !settings.failure()) return;
    const look = chosen?.theme === "light" ? "light" : "dark";
    root.classList.toggle("light", look === "light");
    if (!chosen) return;
    try {
      kept?.setItem(STORE, look);
    } catch {
      // The next start is dark until the settings are read.
    }
  };
  settings.watch(follow);
  follow();
}

function storage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}
