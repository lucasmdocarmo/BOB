// Hides the comments beside the pieces, and shows them again. It is there only while a board has some.
import { useSyncExternalStore, type ReactNode } from "react";
import type { Bob } from "./bob.ts";

export function CommentsButton({ bob }: { bob: Bob }): ReactNode {
  const { comments } = useSyncExternalStore(bob.watch, bob.view);
  if (comments === "none") return null;
  const isShown = comments === "shown";
  return (
    <button type="button" className="btn" onClick={() => bob.comments(!isShown)}>
      {isShown ? "Hide comments" : "Show comments"}
    </button>
  );
}
