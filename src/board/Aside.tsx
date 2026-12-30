import type { ReactNode } from "react";

/** With their number: else closing the line for the last one would seem to do nothing, while that for the one before it comes. */
export const asideWords = (count: number): string => (count > 1 ? `${count} drawings were set aside.` : "Your other drawing was set aside.");
export const NOT_PUT = "Nothing was put on your board yet.";

type Props = { says: string; act: string; isBusy: boolean; onAct: () => void; onClose: () => void };

/**
 * One line with one thing to do: a drawing that had to make way, with the way back to it, or a lesson's answer that is not on the board.
 * It stands in a line under the bar, or in the row at the bottom. A screen reader hears it from the board, where its place is before
 * there are words for it: words that come together with their place are not always read out.
 */
export function Aside({ says, act, isBusy, onAct, onClose }: Props): ReactNode {
  return (
    <div className="aside">
      <span aria-hidden="true">{says}</span>
      {/* The second half of a double click would undo the first: by then the button is for the drawing that made way. */}
      <button type="button" className="btn" disabled={isBusy} onClick={(e) => e.detail < 2 && onAct()}>
        {act}
      </button>
      <button type="button" className="x" aria-label="Close" onClick={onClose}>
        &times;
      </button>
    </div>
  );
}
