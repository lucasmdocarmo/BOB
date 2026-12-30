// The second rows of colours that the pickers for stroke and background show under Excalidraw's own, as in Owl.

/** Livelier than the first row's dark strokes. From Excalidraw's own palette (open colour 6). */
const STROKE_MORE = ["#e64980", "#be4bdb", "#7950f2", "#15aabf", "#12b886"];
/** Livelier than the first row's pale fills (open colour 4). */
const BACKGROUND_MORE = ["#f783ac", "#da77f2", "#9775fa", "#3bc9db", "#ffa94d"];

/** A picker's colours with the second row after them, told apart by their first colour. Any other list as it is. */
export function withMorePicks(colours: readonly string[]): readonly string[] {
  const more = colours[0] === "#1e1e1e" ? STROKE_MORE : colours[0] === "transparent" ? BACKGROUND_MORE : null;
  return more ? [...colours, ...more] : colours;
}
