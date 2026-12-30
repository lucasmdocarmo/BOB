// The line under an explanation that says which parts of the board it has lit. The light is there for as long as the line is.
import { useLayoutEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import type { Bob } from "../canvas/bob.ts";
import { designOf } from "../canvas/designOf.ts";
import { namesAt } from "../pieces/design.ts";
import type { Lit } from "./lighting.ts";
import { litWords } from "./words.ts";

export function LitParts({ lit, bob, onClear }: { lit: Lit; bob: Bob; onClear: () => void }): ReactNode {
  const version = useSyncExternalStore(bob.watchDrawing, bob.version);
  /** As they are called on the board, for the answer can bend a name. What was erased is no longer lit. */
  const names = useMemo(() => {
    const design = designOf(bob);
    return design ? namesAt(design, lit.elements) : [];
  }, [bob, lit, version]);
  useLayoutEffect(() => {
    bob.glow(lit.elements);
    return () => bob.glow([]);
  }, [bob, lit]);
  if (names.length === 0) return null;
  return (
    <p className="lit-parts" title={names.join(", ")}>
      <span>{litWords(names)}</span>
      <button type="button" className="link" onClick={onClear}>
        Clear
      </button>
    </p>
  );
}
