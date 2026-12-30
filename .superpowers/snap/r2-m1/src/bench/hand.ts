// A hand for the bench: it sends the canvas the events that a mouse, a keyboard and a clipboard would.
import type { Editor } from "../canvas/editor.ts";

/** A place on the board, not on the screen. */
export type Spot = readonly [number, number];
/** `repeat` is what a key sends again and again while it is held down. */
type Held = { ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean; metaKey?: boolean; repeat?: boolean };

// Excalidraw writes every copy to the Mac's clipboard too. The bench keeps what is copied to itself.
let copied = "";
let refuses = false;
const ownClipboard = {
  writeText: async (text: string) => {
    if (refuses) throw new Error("The bench refuses to copy.");
    copied = text;
  },
  readText: async () => copied,
  write: async () => Promise.reject(new Error("The bench keeps only text.")),
  read: async () => Promise.reject(new Error("The bench keeps only text.")),
};
Object.defineProperty(navigator, "clipboard", { configurable: true, value: ownClipboard });
// Where that fails, Excalidraw copies the old way, which would reach the Mac's clipboard all the same.
const { execCommand } = document;
document.execCommand = (command, ...rest) => !/^(copy|cut)$/i.test(command) && execCommand.call(document, command, ...rest);

// A browser gives no frames to a page that it does not show, and Excalidraw then waits for ever. `?raf=timer` in the
// bench's address makes it follow a clock instead. Nor does a page without the window's focus hear where its own goes, with
// which a text being typed ends.
if (new URLSearchParams(location.search).get("raf") === "timer") {
  window.requestAnimationFrame = (then) => window.setTimeout(() => then(performance.now()), 16);
  window.cancelAnimationFrame = (id) => window.clearTimeout(id);
  const { blur, focus } = HTMLElement.prototype;
  const tell = (on: Element, types: readonly string[], relatedTarget: Element | null) => {
    for (const type of types) on.dispatchEvent(new FocusEvent(type, { relatedTarget, bubbles: type === "focusin" || type === "focusout", composed: true }));
  };
  /** What has the focus loses it, to `to` or to nothing. While it hears of that, nothing has the focus. */
  const lose = (to: Element | null) => {
    const had = document.activeElement;
    if (!(had instanceof HTMLElement) || had === document.body) return;
    blur.call(had);
    tell(had, ["blur", "focusout"], to);
  };
  HTMLElement.prototype.blur = function () {
    if (document.hasFocus()) blur.call(this);
    else if (document.activeElement === this) lose(null);
  };
  HTMLElement.prototype.focus = function (options) {
    // A browser gives nothing that is off the page the focus, such as a text editor that was closed, and takes none away.
    if (!this.isConnected) return;
    if (document.hasFocus() || document.activeElement === this) return focus.call(this, options);
    lose(this);
    // Whoever heard of it may have given the focus to something else, and a browser leaves it there.
    if (document.activeElement !== document.body) return;
    focus.call(this, options);
    if (document.activeElement === this) tell(this, ["focus", "focusin"], null);
  };
}

/** With `?letters=late` the font of drawn boards comes 4 seconds after the page. */
export const LETTERS_LATE = new URLSearchParams(location.search).get("letters") === "late";
if (LETTERS_LATE) {
  const { fonts } = document;
  const [add, load] = [fonts.add.bind(fonts), fonts.load.bind(fonts)];
  const there = new Promise<void>((done) => setTimeout(done, 4000));
  fonts.add = (face) => {
    if (!/Comic/.test(face.family)) return add(face);
    void there.then(() => add(face));
    return fonts;
  };
  fonts.load = (font, text) => (/Comic/.test(font) ? there.then(() => load(font, text)) : load(font, text));
}

export const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
/** Excalidraw follows the pointer once a frame. */
const frame = async () => {
  await new Promise<void>((done) => requestAnimationFrame(() => done()));
  await wait(8);
};

/** So often `quiet` looks for something new before it says that it never ends. */
const MOST_ROUNDS = 80;

export type Hand = ReturnType<typeof handOn>;

export function handOn(editor: Editor) {
  let reports = 0;
  const letGo = editor.onChange(() => {
    reports += 1;
  });

  /** Waits until Excalidraw has nothing more to report. */
  const quiet = async (ms = 60) => {
    const before = reports;
    let rounds = 0;
    for (let seen = -1; seen !== reports; rounds += 1) {
      // Rounds, and not the time: a page whose thread is kept busy is late, and at rest all the same.
      if (rounds === MOST_ROUNDS) throw new Error(`The canvas does not come to rest: ${reports - before} reports in ${rounds} rounds.`);
      seen = reports;
      await wait(ms);
    }
  };

  const onScreen = ([x, y]: Spot) => {
    const { scrollX, scrollY, zoom, offsetLeft, offsetTop } = editor.getAppState();
    return { clientX: (x + scrollX) * zoom.value + offsetLeft, clientY: (y + scrollY) * zoom.value + offsetTop };
  };
  const canvas = () => {
    const found = document.querySelector<HTMLCanvasElement>("canvas.interactive");
    if (!found) throw new Error("There is no canvas.");
    return found;
  };
  /** What the pointer meets there. Not always the canvas: something of BOB's or a control of Excalidraw's can lie over it. */
  const under = (at: Spot) => {
    const { clientX, clientY } = onScreen(at);
    return document.elementFromPoint(clientX, clientY) ?? canvas();
  };
  const pointer = (type: "pointerdown" | "pointermove" | "pointerup", on: Element, at: Spot, held: Held, pressed: boolean) =>
    on.dispatchEvent(
      new PointerEvent(type, {
        ...onScreen(at),
        ...held,
        bubbles: true,
        cancelable: true,
        composed: true,
        view: window,
        pointerId: 1,
        isPrimary: true,
        pointerType: "mouse",
        button: type === "pointermove" ? -1 : 0,
        buttons: pressed ? 1 : 0,
      }),
    );

  /** After a press a browser gives the focus to what was pressed, or to what that lies in, unless a `mousedown` was told not to. */
  const giveFocus = (on: Element, at: { clientX: number; clientY: number }) => {
    if (!on.dispatchEvent(new MouseEvent("mousedown", { ...at, bubbles: true, cancelable: true, composed: true, view: window, buttons: 1 }))) return;
    on.closest<HTMLElement>("[tabindex], button, input, textarea")?.focus({ preventScroll: true });
  };

  /** Moves the pointer there. Gives the cursor that shows, which tells a handle from the drawing. */
  const hover = async (at: Spot) => {
    pointer("pointermove", under(at), at, {}, false);
    await frame();
    return canvas().style.cursor;
  };
  const press = async (at: Spot, held: Held) => {
    await hover(at);
    const on = under(at);
    pointer("pointerdown", on, at, held, true);
    giveFocus(on, onScreen(at));
    await frame();
    return on;
  };

  /**
   * A press and a move in steps, without the release: a window that is left in mid-drag never hears of it. With no steps it
   * is there in one go, and Excalidraw, which follows once a frame, has not heard of that yet.
   */
  const grab = async (from: Spot, to: Spot, held: Held = {}, steps = 6) => {
    const on = await press(from, held);
    if (!steps) pointer("pointermove", on, to, held, true);
    for (let n = 1; n <= steps; n++) {
      pointer("pointermove", on, [from[0] + ((to[0] - from[0]) * n) / steps, from[1] + ((to[1] - from[1]) * n) / steps], held, true);
      await frame();
    }
    return on;
  };
  /** Moves on with the button held, while something is dragged. */
  const moveOn = async (at: Spot) => {
    pointer("pointermove", under(at), at, {}, true);
    await frame();
  };
  /** A press, a move in steps and a release. `during` is waited for before the release. */
  const drag = async (from: Spot, to: Spot, held: Held = {}, during?: () => unknown, steps?: number) => {
    const on = await grab(from, to, held, steps);
    await during?.();
    pointer("pointerup", on, to, held, false);
    await quiet();
  };
  const click = async (at: Spot, held: Held = {}) => {
    const on = await press(at, held);
    pointer("pointerup", on, at, held, false);
    await quiet();
  };
  const doubleClick = async (at: Spot) => {
    await click(at);
    await click(at);
    under(at).dispatchEvent(new MouseEvent("dblclick", { ...onScreen(at), bubbles: true, cancelable: true, view: window, detail: 2 }));
    await quiet();
  };

  /** A press with the second button. A Mac opens the menu on the press, not on the release. */
  const rightClick = async (at: Spot) => {
    await hover(at);
    const on = under(at);
    const right = { ...onScreen(at), bubbles: true, cancelable: true, composed: true, view: window, pointerId: 1, isPrimary: true, pointerType: "mouse", button: 2 };
    on.dispatchEvent(new PointerEvent("pointerdown", { ...right, buttons: 2 }));
    on.dispatchEvent(new PointerEvent("contextmenu", { ...right, buttons: 2 }));
    await frame();
    on.dispatchEvent(new PointerEvent("pointerup", { ...right, buttons: 0 }));
    await quiet();
  };

  const keyEvent = (event: "keydown" | "keyup", on: Element, name: string, held: Held) => {
    const code = /^[a-z]$/i.test(name) ? `Key${name.toUpperCase()}` : /^\d$/.test(name) ? `Digit${name}` : name;
    return on.dispatchEvent(new KeyboardEvent(event, { ...held, key: name, code, bubbles: true, cancelable: true, composed: true, view: window }));
  };
  const focused = () => document.activeElement ?? document.body;
  /** A key goes to what has the focus. False when it was taken: then the browser does nothing with it either. */
  const key = async (name: string, held: Held = {}) => {
    const on = focused();
    const free = keyEvent("keydown", on, name, held);
    await wait(8);
    keyEvent("keyup", on, name, held);
    await quiet();
    return free;
  };
  /** Presses a key without letting go of it, until it has come so many times. */
  const hold = async (name: string, held: Held = {}, times = 1) => {
    for (let n = 0; n < times; n++) {
      keyEvent("keydown", focused(), name, n > 0 ? { ...held, repeat: true } : held);
      await wait(8);
    }
    await quiet();
  };
  /** Lets go of it. */
  const letUp = async (name: string) => {
    keyEvent("keyup", focused(), name, {});
    await quiet();
  };
  /** A press on a button or a row of BOB's. The focus goes there, unless BOB keeps it where it is. */
  const push = async (on: HTMLElement) => {
    const { x, y, width, height } = on.getBoundingClientRect();
    const at = { clientX: x + width / 2, clientY: y + height / 2, bubbles: true, cancelable: true, composed: true, view: window };
    const mouse = { ...at, pointerId: 1, isPrimary: true, pointerType: "mouse" };
    on.dispatchEvent(new PointerEvent("pointerdown", { ...mouse, buttons: 1 }));
    giveFocus(on, at);
    on.dispatchEvent(new PointerEvent("pointerup", mouse));
    on.dispatchEvent(new MouseEvent("mouseup", at));
    on.click();
    await quiet();
  };
  /** Types into the field of BOB's that has the focus, in place of what is in it. */
  const fill = async (text: string) => {
    const field = focused();
    if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) throw new Error("No field has the focus.");
    // React keeps an eye on a field's own `value`, and would not hear of this one.
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")?.set?.call(field, text);
    field.dispatchEvent(new InputEvent("input", { bubbles: true }));
    await quiet();
  };
  /** Types into the text that is being written on the board. */
  const type = async (text: string) => {
    const field = document.querySelector<HTMLTextAreaElement>("textarea.excalidraw-wysiwyg");
    if (!field) throw new Error("No text is being written.");
    field.value = text;
    field.dispatchEvent(new InputEvent("input", { bubbles: true }));
    await quiet();
  };
  const undo = () => key("z", { metaKey: true });
  const redo = () => key("z", { metaKey: true, shiftKey: true });

  const clipboard = async (type: "copy" | "cut" | "paste") => {
    const data = new DataTransfer();
    if (type === "paste") data.setData("text/plain", copied);
    (document.activeElement ?? document.body).dispatchEvent(new ClipboardEvent(type, { clipboardData: data, bubbles: true, cancelable: true }));
    // Excalidraw reads and writes it in its own time, and only then changes the board.
    await wait(150);
    await quiet();
  };
  const copy = async () => {
    copied = "";
    await clipboard("copy");
    if (!copied) throw new Error("Nothing was copied.");
  };
  /** What the Mac's Edit menu sends for "Cut". */
  const cut = () => clipboard("cut");
  /** What was copied last, or puts something there. */
  const onClipboard = (text = copied) => (copied = text);
  /** Lets every copy fail, or work again. */
  const refuseCopies = (now: boolean) => void (refuses = now);
  /** Excalidraw pastes where the pointer is. */
  const paste = async (at: Spot) => {
    await hover(at);
    await clipboard("paste");
  };

  /** Pastes a picture, and does not wait for Excalidraw to read it. */
  const pasteFile = async (at: Spot, file: File) => {
    await hover(at);
    const there = editor.getSceneElements().length;
    const data = new DataTransfer();
    data.items.add(file);
    focused().dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    for (let n = 0; editor.getSceneElements().length === there; n++) {
      if (n > 1000) throw new Error("The picture was not pasted.");
      await wait(2);
    }
  };

  return { quiet, onScreen, hover, grab, moveOn, drag, click, doubleClick, rightClick, key, hold, letUp, push, fill, type, undo, redo, copy, cut, onClipboard, refuseCopies, paste, pasteFile, letGo };
}
