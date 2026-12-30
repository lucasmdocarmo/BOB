import type { Design } from "../api/types.ts";
import type { Bob } from "./bob.ts";

/** The board in words, or null when it cannot be put into any: that may not take away the chat, the buttons or the board itself. */
export function designOf(bob: Pick<Bob, "design">): Design | null {
  try {
    return bob.design();
  } catch (e) {
    console.warn("BOB could not put the drawing into words.", e);
    return null;
  }
}
