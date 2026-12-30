// The right-click menu of a selection with one of BOB's parts.

/** Excalidraw's actions that such a selection must not offer, by their names in 0.18.1: they would turn, regroup, lock or restyle parts, or put them where BOB does not follow. */
export const NOT_FOR_BOB: readonly string[] = [
  "flipHorizontal",
  "flipVertical",
  "group",
  "ungroup",
  "toggleElementLock",
  "unlockAllElements",
  "copyStyles",
  "pasteStyles",
  "addToLibrary",
  "hyperlink",
  "copyElementLink",
  "wrapSelectionInFrame",
  "cropEditor",
  "wrapTextInContainer",
  "bindText",
  "unbindText",
];

/**
 * The right-click menu for a selection with one of BOB's parts. `items` are Excalidraw's: an action with a `name`, the
 * text "separator", or nothing. BOB's own erase and cut take the places of Excalidraw's, which would not ask.
 */
export function menuFor<T extends { name: string }>(items: readonly (T | string | null | undefined | false)[], own: { erase: T; cut: T }): (T | string)[] {
  const menu: (T | string)[] = [];
  let separator: string | null = null;
  for (const item of items) {
    if (!item) continue;
    if (typeof item === "string") {
      separator = item;
      continue;
    }
    if (NOT_FOR_BOB.includes(item.name)) continue;
    // A line is drawn only once something follows it, so none is left at an end or next to another.
    if (separator && menu.length > 0) menu.push(separator);
    separator = null;
    menu.push(item.name === "deleteSelectedElements" ? own.erase : item.name === "cut" ? own.cut : item);
  }
  return menu;
}
