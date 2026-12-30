import type { ReactNode } from "react";
import { familyColours, type Family } from "../pieces/family.ts";
import type { Look } from "../pieces/look.ts";

/** The colours of a family, small, as its pieces have them on a board of this look. The words beside it say the same. */
export function Dot({ family, look }: { family: Family; look: Look }): ReactNode {
  const { line, fill } = familyColours(look, family);
  return <span className="family-dot" style={{ borderColor: line, background: fill }} aria-hidden="true" />;
}
