// What stands beside the canvas, over it, or not at all, and how wide it is there.

export type Wants = { view: "document" | "both" | "canvas"; chat: boolean };

/** How wide each panel is until the learner pulls its edge, and between what it can be pulled. The usual width is also in the style sheets. */
export const DOCUMENT = { usual: 340, least: 260, most: 720 };
export const CHAT = { usual: 340, least: 280, most: 720 };
/** At least so much of the canvas is always seen beside the panels. Only two of the usual width leave less, in the smallest windows. */
export const SEEN = 360;
/** Below this width Excalidraw turns to its phone layout, so the canvas keeps at least this where something stands beside it. */
const CANVAS = 730;

export type Widths = { document: number; chat: number };
export type Layout = { document: "full" | "beside" | "over" | "gone"; chat: "beside" | "over" | "gone" };

/** What the learner chose, cut to what this window has room for. The choice itself stays. */
export function fitted(width: number, wants: Wants, chosen: Widths): Widths {
  // Over all of the canvas the document has no width of its own. The chat then stands as if the canvas showed.
  let over = (wants.view === "both" ? chosen.document : 0) + (wants.chat ? chosen.chat : 0) - (width - SEEN);
  const cut = (shows: boolean, now: number, usual: number): number => {
    const by = shows ? Math.max(0, Math.min(over, now - usual)) : 0;
    over -= by;
    return now - by;
  };
  // The document gives way last, as below, and none is ever cut below its usual width.
  const chat = cut(wants.chat, chosen.chat, CHAT.usual);
  return { document: cut(wants.view === "both", chosen.document, DOCUMENT.usual), chat };
}

/**
 * How wide each panel can be pulled in this window, when they are as wide as `shown`. The document presses a chat that is wider than
 * usual together, since that gives way first, and the chat has the document stay.
 */
export function mostOf(width: number, wants: Wants, shown: Widths): Widths {
  const room = width - SEEN;
  const most = (of: typeof CHAT, other: number) => Math.min(of.most, Math.max(of.usual, room - other));
  return { document: most(DOCUMENT, wants.chat ? Math.min(shown.chat, CHAT.usual) : 0), chat: most(CHAT, wants.view === "both" ? shown.document : 0) };
}

export function layoutOf(width: number, wants: Wants, widths: Widths): Layout {
  const room = width - CANVAS;
  // The document gives way last, so it takes its room first. In "document" the chat stands as in "canvas".
  const document = wants.view === "document" ? "full" : wants.view === "canvas" ? "gone" : room >= widths.document ? "beside" : "over";
  const taken = wants.view === "both" ? widths.document : 0;
  return { document, chat: !wants.chat ? "gone" : room - taken >= widths.chat ? "beside" : "over" };
}

/** How wide the canvas is in a window of this width, and how much of it lies under the chat, and under the document at the left. */
export function canvasIn(width: number, { document, chat }: Layout, widths: Widths): { width: number; covered: number; coveredLeft: number } {
  return {
    width: width - (document === "beside" ? widths.document : 0) - (chat === "beside" ? widths.chat : 0),
    covered: chat === "over" ? widths.chat : 0,
    coveredLeft: document === "over" ? widths.document : 0,
  };
}
