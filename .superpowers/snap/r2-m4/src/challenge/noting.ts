// Which results and lines have their note already, by board. A note on the canvas is not in safety yet: the canvas can still give way to
// another drawing, and would take the note along. So it counts for good only once the library has a drawing with it.
import { lastNoted } from "./notes.ts";

/** On the canvas and not saved yet: the newest result among them, and the stages with lines of a solution. */
type Made = { result: string | null; stages: Set<number> };
const made = new Map<string, Made>();
/** The stages whose applied lines have no note in safety, until BOB quits: the board can be left before there was a moment for it. */
const applied = new Map<string, Set<number>>();

const madeOn = (board: string): Made => {
  const own = made.get(board) ?? { result: null, stages: new Set() };
  made.set(board, own);
  return own;
};

export const noting = {
  /** Lines of a solution are in the document of this stage, and want a note, also when it has had one. */
  apply(board: string, stage: number): void {
    applied.set(board, (applied.get(board) ?? new Set()).add(stage));
    made.get(board)?.stages.delete(stage);
  },
  waiting: (board: string): number[] => [...(applied.get(board) ?? [])].filter((stage) => !made.get(board)?.stages.has(stage)),
  /** The result that was noted last, on this canvas or before it. */
  last: (board: string): string | null => made.get(board)?.result ?? lastNoted.get(board),
  madeResult: (board: string, id: string): void => void (madeOn(board).result = id),
  madeStage: (board: string, stage: number): void => void madeOn(board).stages.add(stage),
  /** Another canvas shows the board: what only the one before had is to be made again. */
  anew: (board: string): void => void made.delete(board),
  /** To be asked when a drawing is taken for the library. What it gives is called once the library has that drawing. */
  atSave(board: string): () => void {
    const own = made.get(board);
    if (!own) return () => {};
    const { result, stages } = { result: own.result, stages: [...own.stages] };
    return () => {
      if (result !== null) lastNoted.set(board, result);
      if (own.result === result) own.result = null;
      // One whose lines came anew meanwhile is not among them any more.
      for (const stage of stages) if (own.stages.delete(stage)) applied.get(board)?.delete(stage);
    };
  },
};
