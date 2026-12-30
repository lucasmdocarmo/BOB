import { useState, type Ref } from "react";
import type { BoardSummary } from "../api/types.ts";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { dayText } from "./when.ts";

/** How long a board stays in the Trash before the library deletes it, in seconds. */
const KEPT_FOR = 30 * 86_400;

type Props = {
  boards: BoardSummary[];
  onPutBack: (id: string) => void;
  onEmpty: () => void;
  /** The button that opens and closes the list: Home sends the keyboard's focus there when a row goes away. */
  toggle: Ref<HTMLButtonElement>;
};

export function TrashList({ boards, onPutBack, onEmpty, toggle }: Props) {
  const [open, setOpen] = useState(false);
  const now = new Date();
  return (
    <section className="trash">
      <p>
        <button ref={toggle} type="button" className="btn quiet" aria-expanded={open} onClick={() => setOpen(!open)}>
          Trash ({boards.length})
        </button>
      </p>
      {open && boards.length > 0 && (
        <>
          <ul className="rows">
            {boards.map((b) => (
              <li className="row" key={b.id}>
                <span className="title">{b.title}</span>
                <small>Will be deleted on {dayText((b.deleted_at ?? b.updated_at) + KEPT_FOR, now)}</small>
                <button type="button" className="btn quiet" onClick={() => onPutBack(b.id)}>
                  Put back
                </button>
              </li>
            ))}
          </ul>
          <p>
            <ConfirmButton confirm="Click again to delete them forever" onConfirm={onEmpty}>
              Empty Trash
            </ConfirmButton>
          </p>
        </>
      )}
    </section>
  );
}
