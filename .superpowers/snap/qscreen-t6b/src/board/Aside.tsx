import type { ReactNode } from "react";

type Props = { isBusy: boolean; onBringBack: () => void; onClose: () => void };

/** Says that a drawing had to make way, with the way back to it. It stands in a line under the bar, or in the row at the bottom. */
export function Aside({ isBusy, onBringBack, onClose }: Props): ReactNode {
  return (
    <div className="aside">
      <span role="status">Your other drawing was set aside.</span>
      {/* The second half of a double click would undo the first: by then the button is for the drawing that made way. */}
      <button type="button" className="btn" disabled={isBusy} onClick={(e) => e.detail < 2 && onBringBack()}>
        Bring it back
      </button>
      <button type="button" className="x" aria-label="Close" onClick={onClose}>
        &times;
      </button>
    </div>
  );
}
