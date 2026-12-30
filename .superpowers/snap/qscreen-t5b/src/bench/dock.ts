// The palette stands where the learner puts it: dragged by its top edge, or moved by its button.
import { PIECE } from "../pieces/piece.ts";
import type { Bench, Scenario } from "./scenarios.ts";
import { wait } from "./hand.ts";

const STORE = "bob.palette.place";
type OnScreen = { clientX: number; clientY: number };

const find = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const palette = () => find(".palette");
const canvas = () => find(".workspace").getBoundingClientRect();
/** Where the palette is, from the canvas's top left corner. */
export const at = () => {
  const [box, around] = [palette().getBoundingClientRect(), canvas()];
  return { left: Math.round(box.left - around.left), top: Math.round(box.top - around.top), right: Math.round(around.right - box.right), under: Math.round(around.bottom - box.bottom), height: Math.round(box.height) };
};
const kept = () => localStorage.getItem(STORE);
const outline = () => document.querySelector(".palette-outline")?.classList[1] ?? null;
const panelLeft = () => document.querySelector(".App-menu__left")?.getBoundingClientRect().left ?? null;

/** A pointer on the palette's top edge, as a mouse or a finger. Positions are those of the palette's left edge and top. */
export function hold(b: Bench, pointerType: "mouse" | "touch" = "mouse") {
  const box = palette().getBoundingClientRect();
  const grip = { x: 40, y: 12 };
  const send = (type: string, on: Element | Window, spot: OnScreen) =>
    on.dispatchEvent(new PointerEvent(type, { ...spot, bubbles: true, cancelable: true, pointerId: 7, isPrimary: true, pointerType, button: type === "pointermove" ? -1 : 0, buttons: 1 }));
  let spot: OnScreen = { clientX: box.left + grip.x, clientY: box.top + grip.y };
  send("pointerdown", find(".palette .title"), spot);
  return {
    async to(left: number, top: number) {
      const around = canvas();
      spot = { clientX: around.left + left + grip.x, clientY: around.top + top + grip.y };
      send("pointermove", window, spot);
      await wait(50);
    },
    async letGo() {
      send("pointerup", window, spot);
      await b.hand.quiet();
    },
  };
}

type Run = Parameters<Scenario>[0];
type Check = Run["check"];

/** A row of the first section, which is open on a device that remembers nothing. */
const rowNamed = (name: string) => [...document.querySelectorAll<HTMLElement>(".palette .part")].find((row) => row.textContent === name)!;

/** Whether what lies on top at these places inside an element is that element. */
const onTop = (selector: string, within = selector) => {
  const box = document.querySelector(within)?.getBoundingClientRect();
  if (!box) return false;
  return [[0.5, 0.5], [0.95, 0.5], [0.1, 0.1], [0.9, 0.9]].every(([x, y]) => document.elementFromPoint(box.left + box.width * x!, box.top + box.height * y!)?.closest(selector));
};

/** Excalidraw's context menu and its panel of properties are not to lie under the palette, wherever it stands. */
const windows = async (open: Run["open"], check: Check) => {
  const { width: across } = canvas();
  // The free one lies where the menu and the panel open.
  for (const [where, place] of [["at the right", { dock: "right" }], ["free", { dock: "free", x: (across - 260) / across, y: 0.1 }]] as const) {
    localStorage.setItem(STORE, JSON.stringify(place));
    const b = await open("", true);
    // Just beside the palette, so that the menu opens under it.
    await b.hand.rightClick([palette().getBoundingClientRect().left - canvas().left - 40, 180]);
    check(`a palette ${where} makes way for the context menu`, onTop(".context-menu"));
    document.querySelector<HTMLElement>('.context-menu [data-testid="stats"]')?.click();
    await b.hand.quiet();
    check(`${where}: and for the panel of properties`, onTop(".exc-stats", ".exc-stats .title"));
    document.querySelector<HTMLElement>(".exc-stats .title button, .exc-stats .close, .exc-stats .title > div:last-child")?.click();
    await b.hand.quiet();
    check(`${where}: and is back when that is closed`, document.querySelector(".exc-stats") === null && getComputedStyle(palette()).visibility === "visible");
  }
};

/** A row that is clicked does not put its piece where a free palette hides it. */
const clicks = async (b: Bench) => {
  const { width, height } = canvas();
  const bodies = () => b.editor.getSceneElements().filter((e) => e.customData?.bob && (e.customData.bob as { role?: string }).role === "body");
  // A piece is placed by its icon, below which its name can be of any length.
  const middles = () => bodies().map((e) => b.hand.onScreen([e.x + e.width / 2, e.y + PIECE.icon / 2]));
  const press = async () => {
    rowNamed("Client").click();
    await b.hand.quiet();
  };
  const held = hold(b);
  await held.to(width / 2 - 60, 70);
  await held.letGo();
  return { bodies, middles, press, width, height };
};

/** The bar wraps where it is wider than the room for it. */
const narrowBar = async (open: Run["open"], check: Check) => {
  const work = find(".work");
  localStorage.setItem(STORE, '{"dock":"right"}');
  try {
    // 730 px less the drawing panel's 222, the palette's 188 and the edges leave 304. A canvas of 508 px leaves as much here.
    for (const wide of [730, 508]) {
      work.style.maxWidth = `${wide}px`;
      const b = await open("", true);
      b.editor.updateScene({ appState: { scrollX: 0, scrollY: 0 } });
      b.bob.place({ piece: "gcp-managed-kafka" }, b.hand.onScreen([200, 300]));
      await b.hand.quiet();
      const [bar, around] = [find(".selection-bar").getBoundingClientRect(), canvas()];
      const room = wide - 188 - 16;
      check(`a canvas of ${wide} px: the bar is ${Math.round(bar.width)} wide and ${Math.round(bar.height)} high, in a room of ${room}`, bar.width > 0 && bar.width <= room && bar.left >= around.left + 8 && bar.right <= around.right - 188 - 8 + 1);
      check(`and it ${wide === 508 ? "wraps" : "is one line"}`, wide === 508 ? bar.height > 50 : bar.height < 45);
      const buttons = [...document.querySelectorAll(".selection-bar button")].map((button) => button.getBoundingClientRect());
      check("with every button inside it", buttons.every((button) => button.left >= bar.left && button.right <= bar.right && button.bottom <= bar.bottom));
    }
  } finally {
    work.style.maxWidth = "";
  }
};

/** A screen reader hears where the button has put the palette. */
const status = async (open: Run["open"], check: Check) => {
  localStorage.setItem(STORE, '{"dock":"right"}');
  const b = await open("", true);
  const said = () => [...document.querySelectorAll(".palette [role=status]")].map((e) => e.textContent).filter(Boolean).join();
  check(`where it is can be read: ${said()}`, said() === "Pieces at the right side");
  find(".palette .to-side").click();
  await b.hand.quiet();
  check(`and after the button: ${said()}`, said() === "Pieces at the left side" && find(".palette .to-side").title === "Move to the right side");
};

export const docking: Scenario = async ({ open, check }) => {
  const before = kept();
  localStorage.removeItem(STORE);
  try {
    const b = await open("", true, true);
    const { width, height } = canvas();
    const changes = b.changes();
    const press = async () => {
      find(".palette .to-side").click();
      await b.hand.quiet();
    };
    const name = () => find(".palette .to-side").getAttribute("aria-label");

    check(`at first it stands at the right: ${at().right} px from it`, at().right === 12 && at().top === 64);
    check("its button says where it puts it", name() === "Move to the left side" && find(".palette .to-side").title === name());
    check(`its top edge says Pieces`, find(".palette .top").textContent === "Pieces");
    await press();
    check(`the button puts it to the left: ${at().left} px`, at().left === 12 && kept() === '{"dock":"left"}' && name() === "Move to the right side");

    // The drawing panel keeps beside it at the left, and is where Excalidraw has it otherwise.
    await b.hand.key("r");
    await b.hand.quiet();
    const beside = panelLeft();
    check(`the drawing panel lies beside it: ${beside}`, beside !== null && beside >= palette().getBoundingClientRect().right);
    await press();
    const home = panelLeft();
    check(`and at the side when the palette is at the right: ${home}`, home !== null && home - canvas().left < 40);
    // Without it the whole canvas is free for what follows.
    await b.hand.push(find(".panel-button"));
    await b.hand.key("v");

    let held = hold(b);
    await held.to(300, 150);
    check(`it follows the pointer: ${at().left}, ${at().top}`, at().left === 300 && at().top === 150 && outline() === null);
    await held.letGo();
    check(`let go of, it stays there: ${at().left}, ${at().top}`, at().left === 300 && at().top === 150 && JSON.parse(kept()!).dock === "free");
    check(`it ends 64 px above the lower edge: ${at().under}`, at().under >= 64);

    held = hold(b);
    await held.to(20, 200);
    check(`near the left side an outline shows: ${outline()}`, outline() === "left");
    await held.to(width - 200, 200);
    check(`and near the right side: ${outline()}`, outline() === "right");
    await b.hand.key("Escape");
    check(`Escape gives the drag up: ${at().left}, ${at().top}`, at().left === 300 && at().top === 150 && outline() === null);
    await held.letGo();
    check("and the release after it moves nothing", at().left === 300 && at().top === 150);

    held = hold(b, "touch");
    await held.to(15, 200);
    await held.letGo();
    check(`let go of near the left with a finger, it docks: ${at().left}`, at().left === 12 && at().top === 64 && kept() === '{"dock":"left"}' && outline() === null);
    held = hold(b);
    await held.to(width, 300);
    await held.letGo();
    check(`let go of off the right side, it docks there: ${at().right}`, at().right === 12 && kept() === '{"dock":"right"}');

    held = hold(b);
    await held.to(400, height + 50);
    await held.letGo();
    check(`let go of at the bottom, 240 px of it show: ${at().height}`, at().height === 240 && at().under === 64);
    palette().scrollTop = 200;
    await b.hand.quiet();
    check("it scrolls inside itself, and its top edge stays", palette().scrollTop === 200 && Math.round(find(".palette .top").getBoundingClientRect().top - palette().getBoundingClientRect().top) === 0);
    palette().scrollTop = 0;

    held = hold(b);
    await held.to(width - 230, 100);
    await held.letGo();
    const free = at();
    const work = find(".workspace");
    work.style.right = `${width - 500}px`;
    await wait(300);
    check(`on a narrower canvas it is moved in: ${at().left} of 500`, at().left === 500 - 176);
    work.style.right = "0";
    await wait(300);
    check(`and back where it was on the wide one: ${at().left}`, at().left === free.left && at().top === free.top);

    // The board's own Escape, which closes "Earlier versions", listens on the document: a drag's comes before it.
    let heard = 0;
    const listen = (e: KeyboardEvent) => void (e.key === "Escape" && heard++);
    document.addEventListener("keydown", listen, true);
    held = hold(b);
    await held.to(300, 150);
    await b.hand.key("Escape");
    document.removeEventListener("keydown", listen, true);
    await held.letGo();
    check(`the Escape of a drag is the drag's alone: the board heard ${heard}`, heard === 0 && outline() === null);

    // A drag whose release was never reported is ended by the next press.
    const before = at();
    held = hold(b);
    await held.to(300, 150);
    hold(b).letGo();
    await b.hand.quiet();
    check(`a new press in the middle of a drag gives it up: ${at().left}, ${at().top}`, at().left === before.left && at().top === before.top && outline() === null);
    await held.to(100, 100);
    await held.letGo();
    check("and nothing follows the pointer after it", at().left === before.left && at().top === before.top);

    // The canvas can change its size in the middle of a drag.
    held = hold(b);
    await held.to(width - 300, 100);
    const narrowed = find(".workspace");
    narrowed.style.right = `${width - 500}px`;
    await wait(300);
    check(`a canvas that shrinks under a drag keeps the palette on it: ${at().left} of 500`, at().left >= 0 && at().left + 176 <= 500);
    await held.to(500, 100);
    check(`and its right side is the one that counts: ${outline()}`, outline() === "right");
    await held.letGo();
    check(`let go of there it docks: ${kept()}`, kept() === '{"dock":"right"}');
    narrowed.style.right = "0";
    await wait(300);
    held = hold(b);
    await held.to(width - 230, 100);
    await held.letGo();

    // A row is dragged out of a free palette as out of a docked one, and a drop over the palette places nothing.
    const row = () => find(".palette .part");
    const drag = async (spot: OnScreen) => {
      const box = row().getBoundingClientRect();
      const from = { clientX: box.left + 30, clientY: box.top + box.height / 2 };
      const send = (type: string, on: Element, where: OnScreen) =>
        on.dispatchEvent(new PointerEvent(type, { ...where, bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, pointerType: "mouse", button: 0, buttons: 1 }));
      send("pointerdown", row(), from);
      send("pointermove", document.body, spot);
      send("pointerup", document.body, spot);
      await b.hand.quiet();
    };
    const elements = () => b.editor.getSceneElements().length;
    const over = palette().getBoundingClientRect();
    await drag({ clientX: over.left + 80, clientY: over.top + 150 });
    check("a row let go of over the palette places nothing", elements() === 0);
    await drag({ clientX: canvas().left + 200, clientY: canvas().top + 300 });
    check(`a row dragged onto the canvas places its piece: ${elements()}`, elements() === 3);

    const c = await clicks(b);
    await b.hand.key("a", { metaKey: true });
    await b.hand.key("Delete");
    const under = () => {
      const box = palette().getBoundingClientRect();
      return c.middles().filter((m) => m.clientX > box.left - 48 && m.clientX < box.right + 48 && m.clientY > box.top - 52 && m.clientY < box.bottom + 52).length;
    };
    await c.press();
    await c.press();
    const [first, second] = c.middles();
    const paletteBox = palette().getBoundingClientRect();
    check(`a click with the palette over the middle places beside it: ${c.bodies().length} pieces, ${under()} under it`, c.bodies().length === 2 && under() === 0);
    // The wider part is the one at the left of the palette here.
    check(`in the middle of the wider part: ${Math.round(first!.clientX)}`, Math.abs(first!.clientX - (canvas().left + (paletteBox.left - canvas().left) / 2)) < 2 && Math.abs(first!.clientY - (canvas().top + c.height / 2)) < 2);
    check(`and the next a step further: ${Math.round(second!.clientX - first!.clientX)}, ${Math.round(second!.clientY - first!.clientY)}`, Math.abs(second!.clientX - first!.clientX - 24) < 1 && Math.abs(second!.clientY - first!.clientY - 24) < 1);
    await windows(open, check);
    await narrowBar(open, check);
    await status(open, check);

    localStorage.setItem(STORE, JSON.stringify({ dock: "free", x: free.left / width, y: free.top / height }));
    // The place is kept for the next board.
    await open("", true);
    check(`the next board has it in the same place: ${at().left}, ${at().top}`, at().left === free.left && at().top === free.top);
    localStorage.setItem(STORE, "nonsense");
    await open("", true);
    check(`what cannot be read is as if nothing was kept: ${at().right}`, at().right === 12);
    check(`moving the palette is no change of the board: ${changes}`, changes === 0);
  } finally {
    if (before === null) localStorage.removeItem(STORE);
    else localStorage.setItem(STORE, before);
  }
};
