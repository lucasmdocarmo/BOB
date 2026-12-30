// The right-click menu over pieces and groups: without the actions of Excalidraw's that would break one, and with BOB's own
// erase and cut, which ask first.
import { menuFor } from "../pieces/menu.ts";
import { heldBy } from "../pieces/nesting.ts";
import { selectedOf, whole } from "../pieces/select.ts";
import { CaptureUpdateAction, type Editor } from "./editor.ts";
import { chosen, selecting, type Elements, type State } from "./elements.ts";

type Menu = NonNullable<State["contextMenu"]>;
type Item = Menu["items"][number];
type Action = Exclude<Item, string | false | null | undefined>;

/** `flipping` does a flip of Excalidraw's. */
export function menuOn(editor: Editor, own: { erase(): void; cut(): void; flipping<T>(flip: () => T): T }) {
  // Excalidraw shows the first of these names in red. It translates a label, and words of BOB's own would be an empty row.
  const action = (name: "deleteSelectedElements" | "cut", label: string, does: () => void): Action => ({
    name,
    label,
    trackEvent: false,
    perform: () => {
      does();
      return false; // nothing for Excalidraw to change
    },
  });
  const actions = { erase: action("deleteSelectedElements", "labels.delete", own.erase), cut: action("cut", "labels.cut", own.cut) };

  /** Were a flip to fail, Excalidraw would take the canvas off the screen: from this menu it does it while React works. */
  const safeFlip = (item: Item): Item =>
    item && typeof item === "object" && item.name.startsWith("flip") ? { ...item, perform: (...now) => own.flipping(() => item.perform(...now)) } : item;

  /** The items that show and were looked at already. */
  let seen: Menu["items"] | null = null;
  /** The items whose place was looked at. Once for each opening, or a rounding error could go on for ever. */
  let placed: Menu["items"] | null = null;
  /** The menu that BOB shows in the next report. */
  let next: Menu | null = null;

  const update = (appState: object) => editor.updateScene({ appState, captureUpdate: CaptureUpdateAction.NEVER } as Parameters<Editor["updateScene"]>[0]);

  /**
   * Excalidraw keeps a menu inside the window, but takes the canvas's place on the page for part of its height. Under a bar
   * the menu would hang out below by as much as the bar is high.
   */
  const pulledIn = (menu: Menu): Menu | null => {
    const canvas = document.querySelector(".excalidraw");
    const box = canvas?.querySelector(".context-menu")?.closest(".popover")?.getBoundingClientRect();
    if (!canvas || !box) return null;
    const room = canvas.getBoundingClientRect();
    const [right, below] = [Math.max(0, box.right - room.right), Math.max(0, box.bottom - room.bottom)];
    return right || below ? { ...menu, left: box.left - room.left - right, top: Math.max(0, box.top - room.top - below) } : null;
  };

  return {
    /** True: BOB has changed the menu, or what is selected under it, and another report follows. */
    reported(elements: Elements, state: State): boolean {
      if (next) {
        const contextMenu = next;
        next = null;
        seen = contextMenu.items;
        update({ contextMenu });
        return true;
      }
      const menu = state.contextMenu;
      if (!menu) {
        seen = null;
        return false;
      }
      if (menu.items !== seen) {
        seen = menu.items;
        // Excalidraw takes the button for held down until the next press, and BOB's rules would wait as long.
        const cursorButton = "up";
        const ids = chosen(state);
        if (!selectedOf(ids, elements).bob) {
          seen = menu.items.map(safeFlip);
          update({ contextMenu: { ...menu, items: seen }, cursorButton });
          return true;
        }
        // Excalidraw does not tell of this press, and takes a group without what it holds.
        const things = whole(ids, elements) ?? ids;
        const all = new Set([...things, ...[...heldBy(things, elements).values()].flatMap((held) => [...held])]);
        next = { ...menu, items: menuFor(menu.items, actions) as Menu["items"] };
        // Away for a moment, which nobody sees: a menu is measured only when it opens, and this one was longer.
        update({ contextMenu: null, cursorButton, ...(all.size > ids.size && selecting(all, elements)) });
        return true;
      }
      if (menu.items === placed) return false;
      placed = menu.items;
      const inside = pulledIn(menu);
      if (inside) update({ contextMenu: inside });
      return inside !== null;
    },
    /** Takes the menu away: when BOB asks something, or when a rule fails and Excalidraw's own erase must not show. */
    close() {
      next = null;
      update({ contextMenu: null, cursorButton: "up" });
    },
  };
}
