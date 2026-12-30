// Why Claude cannot be asked, and what is shown before the first question ever.
import { useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { call, errorText } from "../api/tauri.ts";
import { claude, claudeWords } from "../claude/status.ts";
import { changing, openSettings } from "../settings/store.ts";

/** What is shown before the first question ever. BOB cannot see that setting of Claude's, so it asks. */
export function Credits({ onDone, say }: { onDone: () => void; say: (why: string) => void }): ReactNode {
  return (
    <div className="before">
      <p>BOB asks Claude through your own plan. Turn usage credits off on Claude's usage page, so that nothing is billed beyond your plan.</p>
      <button type="button" className="btn" onClick={() => void call("open_claude_page", { page: "usage" }).catch((e: unknown) => say(errorText(e)))}>
        Open Claude's usage page
      </button>
      <button type="button" className="btn main" onClick={() => void changing(say, "credits_noted", "true").then(onDone)}>
        Done, start
      </button>
    </div>
  );
}

/** Why Claude cannot be asked now: in place of the box, or above it. `says` can have the focus, and no button here gets it by itself. */
export function NotReady({ says }: { says: RefObject<HTMLDivElement | null> }): ReactNode {
  const status = useSyncExternalStore(claude.watch, claude.get);
  const unknown = useSyncExternalStore(claude.watch, claude.failure);
  const isLooking = useSyncExternalStore(claude.watch, claude.looking);
  const { title, help } = claudeWords(status);
  return (
    <div className="not-ready">
      <div role="status" tabIndex={-1} ref={says}>
        <strong>{status ? title : "BOB could not look for Claude"}</strong>
        <p className="soft">{status ? help : unknown}</p>
      </div>
      <div className="acts">
        {/* Not disabled while BOB looks: that would drop the focus. */}
        {status === null && (
          <button type="button" className="btn main" aria-disabled={isLooking} onClick={() => !isLooking && void claude.refresh()}>
            Check again
          </button>
        )}
        {/* Only Settings have the button that takes back the mark that keeps credits from paying. Here a press that was meant for
            something else could land on it, such as a second one on "Check again" or on "Done" of Settings. The second half of a
            double click on that "Done" does not open them again. */}
        <button type="button" className={status?.credits ? "btn main" : "btn"} onClick={(e) => e.detail <= 1 && openSettings("claude")}>
          Open Settings
        </button>
      </div>
    </div>
  );
}
