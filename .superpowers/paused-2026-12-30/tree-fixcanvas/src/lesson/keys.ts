// While a lesson lies over a board, its keys are not for the drawing under it. Excalidraw listens on the document; the lesson, and
// BOB's own parts, hear them below the body. What of BOB's listens before that asks `isHeld`.

const KINDS = ["keydown", "keyup", "cut", "copy", "paste"] as const;
const keep = (e: Event): void => e.stopPropagation();
let held = 0;

export const isHeld = (): boolean => held > 0;

/** Holds them until what it returns is called. */
export function holdKeys(): () => void {
  held += 1;
  // The same listener is only there once.
  for (const kind of KINDS) document.body.addEventListener(kind, keep);
  let isOver = false;
  return () => {
    if (isOver) return;
    isOver = true;
    held -= 1;
    if (held === 0) for (const kind of KINDS) document.body.removeEventListener(kind, keep);
  };
}
