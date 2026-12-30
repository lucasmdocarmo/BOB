// What stands beside the canvas, over it, or not at all.

export type Wants = { view: "document" | "both" | "canvas"; chat: boolean };

/** As wide as their style sheets make them. */
export const DOCUMENT = 340;
export const CHAT = 340;
/** Below this width Excalidraw turns to its phone layout, so the canvas keeps at least this where something stands beside it. */
const CANVAS = 730;

export type Layout = { document: "full" | "beside" | "over" | "gone"; chat: "beside" | "over" | "gone" };

export function layoutOf(width: number, wants: Wants): Layout {
  const room = width - CANVAS;
  // The document gives way last, so it takes its room first. In "document" the chat stands as in "canvas".
  const document = wants.view === "document" ? "full" : wants.view === "canvas" ? "gone" : room >= DOCUMENT ? "beside" : "over";
  const taken = wants.view === "both" ? DOCUMENT : 0;
  return { document, chat: !wants.chat ? "gone" : room - taken >= CHAT ? "beside" : "over" };
}

/** How wide the canvas is in a window of this width, and how much of it lies under the chat, and under the document at the left. */
export function canvasIn(width: number, { document, chat }: Layout): { width: number; covered: number; coveredLeft: number } {
  return {
    width: width - (document === "beside" ? DOCUMENT : 0) - (chat === "beside" ? CHAT : 0),
    covered: chat === "over" ? CHAT : 0,
    coveredLeft: document === "over" ? DOCUMENT : 0,
  };
}
