// Stands in for "@excalidraw/mermaid-to-excalidraw" (see vite.config.ts). Excalidraw calls it only to turn Mermaid text
// into a drawing; here it fails politely and pasted text stays text.
export async function parseMermaidToExcalidraw(): Promise<never> {
  throw new Error("Mermaid diagrams are not part of this trial");
}
