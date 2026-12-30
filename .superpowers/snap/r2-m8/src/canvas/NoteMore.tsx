// The way from the note of a stage to the rest of what is written there: the word "more", with which the note of a long answer ends.
import type { ReactNode } from "react";
import { MORE } from "../challenge/notes.ts";
import { STAGES } from "../challenge/stages.ts";
import { noteOf, type El } from "../pieces/bob.ts";
import { boxOnScreen } from "../pieces/overlay.ts";
import type { Drawing } from "./floating.ts";
import "../styles/notes.css";

/** How wide "more" is, as a share of the size of its letters, in the widest of those that BOB has. */
const WIDE = 2.6;

/** The last line of each note that says "more", in the board's own places. One that is turned has none: a button on it would lie askew. */
function linesOn(elements: readonly El[]): { stage: number; box: { x: number; y: number; width: number; height: number } }[] {
  const notes = new Map(elements.flatMap((e) => (noteOf(e) === undefined || e.isDeleted || e.angle ? [] : [[e.id, noteOf(e)!] as const])));
  if (notes.size === 0) return [];
  return elements.flatMap((e) => {
    const stage = e.type === "text" && !e.isDeleted ? notes.get(e.containerId ?? "") : undefined;
    const { fontSize = 0, lineHeight = 1.25, x, y, height } = e;
    if (stage === undefined || !e.text?.endsWith(`\n${MORE}`)) return [];
    const high = fontSize * lineHeight;
    return [{ stage, box: { x: x - 4, y: y + height - high, width: fontSize * WIDE + 8, height: high } }];
  });
}

/** `onMore` opens the document at a stage. While something is drawn, dragged or typed, the canvas has the pointer to itself. */
export function NoteMore({ tool, drawing, onMore }: { tool: string; drawing: Drawing; onMore: (stage: number) => void }): ReactNode {
  if (tool !== "selection" || drawing.busy) return null;
  return linesOn(drawing.elements).map(({ stage, box }) => {
    const { left, top, width, height } = boxOnScreen(box, drawing);
    const name = `More of stage ${stage}: ${STAGES[stage - 1] ?? ""}`;
    return <button key={stage} type="button" className="note-more" title="Open the document at this stage" aria-label={name} style={{ transform: `translate(${left}px, ${top}px)`, width, height }} onClick={() => onMore(stage)} />;
  });
}
