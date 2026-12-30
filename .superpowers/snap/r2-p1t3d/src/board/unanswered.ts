// The boards that were left while BOB asked about another screen. What the learner had drawn was set aside then, and nobody has told
// them: that is done when the board is opened again, also after a new start of BOB.
const STORE = "bob.aside";

/** Since when to look for that drawing among the kept ones, in the library's seconds, by the id of its board. */
function read(): Record<string, number> {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(STORE) ?? "{}");
    return kept !== null && typeof kept === "object" ? (kept as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function write(all: Record<string, number>): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(all));
  } catch {
    // The library has the drawing all the same.
  }
}

export function noteAside(board: string, from: number): void {
  const all = read();
  // The first time counts: a drawing that is set aside again unchanged is not kept twice.
  write({ ...all, [board]: all[board] ?? from });
}

/** What was noted. It stays until it is forgotten: whoever looks for the drawing may not get an answer. */
export function asideSince(board: string): number | null {
  const from = read()[board];
  return typeof from === "number" ? from : null;
}

/** The learner has been told, or there is nothing to tell. */
export function forgetAside(board: string): void {
  const { [board]: _, ...others } = read();
  write(others);
}
