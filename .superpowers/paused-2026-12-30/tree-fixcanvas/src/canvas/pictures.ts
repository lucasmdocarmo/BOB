// Pictures that Excalidraw is still reading. It writes what it has read into the very object that it put on the board. When
// a copy lies in that object's place by then, from a rule, a step or an undo, the picture would stay an empty frame for good.
import { newElementWith } from "./editor.ts";
import type { Element, Elements } from "./elements.ts";

type Picture = Extract<Element, { type: "image" }>;

/** Gives, for the elements of a report, those that must take their place. Null when all is as it should be. */
export function picturesOn(): (elements: Elements) => Elements | null {
  /** For each picture that was once without its file: the object that has the file, or that will get it. */
  const own = new Map<string, Picture>();

  return (elements) => {
    for (const e of elements) if (e.type === "image" && !e.fileId && !own.has(e.id)) own.set(e.id, e);
    if (!own.size) return null;
    let isRight = true;
    const next = elements.map((e) => {
      const first = own.get(e.id);
      if (!first || first === e || e.type !== "image") return e;
      if (e.fileId) {
        own.set(e.id, e);
        return e;
      }
      isRight = false;
      if (!first.fileId) return Object.assign(first, e);
      // It was read long ago, and an undo has gone back to before that.
      const { fileId, status, width, height } = first;
      return newElementWith(e, { fileId, status, width, height, x: e.x + (e.width - width) / 2, y: e.y + (e.height - height) / 2 } as never);
    });
    return isRight ? null : next;
  };
}
