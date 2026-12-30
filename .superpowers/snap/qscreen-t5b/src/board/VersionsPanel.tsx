import { useEffect, useState } from "react";
import { call, errorText } from "../api/tauri.ts";
import type { VersionSummary } from "../api/types.ts";
import { keepKeys } from "../canvas/scene.ts";
import { whenText } from "../home/when.ts";
import { reasonText } from "./reason.ts";

type Props = {
  boardId: string;
  /** Changes with every save of the board, and the list is read again: a save can add a version. */
  fresh: number;
  chosen: string | null;
  onChoose: (id: string) => void;
  onClose: () => void;
};

/**
 * The earlier versions of one board, newest first as the library gives them. The list is read when the panel appears
 * and after every save; the one that shows stays until the new one has arrived.
 */
export function VersionsPanel({ boardId, fresh, chosen, onChoose, onClose }: Props) {
  const [versions, setVersions] = useState<VersionSummary[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    call("board_versions", { board_id: boardId }).then(
      (all) => live && setVersions(all),
      (e: unknown) => live && setError(errorText(e)),
    );
    return () => {
      live = false;
    };
  }, [boardId, fresh]);
  const now = new Date();
  return (
    <aside className="side" aria-label="Earlier versions" onKeyDown={keepKeys}>
      <h2>Earlier versions</h2>
      <button type="button" className="x" aria-label="Close" onClick={onClose}>
        &times;
      </button>
      {error && <p role="alert">{error}</p>}
      {versions?.length === 0 && <p className="soft">BOB keeps one after every ten minutes of drawing, and before much is erased.</p>}
      {versions?.map((v) => (
        <button type="button" key={v.id} className={v.id === chosen ? "ver on" : "ver"} aria-pressed={v.id === chosen} onClick={() => onChoose(v.id)}>
          {whenText(v.drawn_at, now)}
          <span>{reasonText(v.reason)}</span>
          <span>{v.elements === 1 ? "1 element" : `${v.elements} elements`}</span>
        </button>
      ))}
    </aside>
  );
}
