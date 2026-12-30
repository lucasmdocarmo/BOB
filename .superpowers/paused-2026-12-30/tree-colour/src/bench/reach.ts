// The arrow buttons on the four sides of a thing, tried as a hand would.
import { OFF } from "../pieces/attach.ts";
import { boxOf, enclosing, roleOf, tip, turnedBack, type Box, type El, type Skeleton } from "../pieces/bob.ts";
import { PIECE } from "../pieces/piece.ts";
import { shapeSkeletons } from "../pieces/shapes.ts";
import type { Spot } from "./hand.ts";
import { barWords, box, group, hasFocus, picture, piece, stepping, stored, type Bench, type Scenario } from "./scenarios.ts";

type Side = "top" | "right" | "bottom" | "left";
type Place = Omit<Box, "id">;
const SIDES: Readonly<Record<Side, Spot>> = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] };
const EVERY = Object.keys(SIDES) as Side[];

const live = (b: Bench): readonly El[] => b.editor.getSceneElements();
const the = (b: Bench, id: string): El => {
  const found = live(b).find((e) => e.id === id);
  if (!found) throw new Error(`There is no "${id}".`);
  return { ...found };
};
const arrows = (b: Bench) => live(b).filter((e) => e.type === "arrow");
const middle = ({ x, y, width, height }: Place): Spot => [x + width / 2, y + height / 2];
const round = (n: number) => Math.round(n * 10) / 10;

/** What the bench tries: how it is made with its top left corner at a place, and which elements are its outline. */
type Kind = { make(x: number, y: number): Skeleton[]; parts: string };
const drawn = (type: string, more: object = {}): Kind => ({ make: (x, y) => [{ ...box("t", x, y), type, ...more }], parts: "t" });
export const palette = (shape: string): Kind => ({ make: (x, y) => shapeSkeletons({ owner: "t", shape, x, y, ink: "#ecebe6" }), parts: "t-" });
const KINDS: Readonly<Record<string, Kind>> = {
  "a piece": { make: (x, y) => piece("t", "cache", "Cache", x, y), parts: "t-body" },
  "a group": { make: (x, y) => group("t", "plain", "Data", 0, x, y, 180, 130), parts: "t-group" },
  "a cylinder": palette("cylinder"),
  "a user": palette("user"),
  "a data store": palette("datastore"),
  "a titled box": palette("container"),
  "a parallel mode": palette("parallel"),
  "a rectangle": drawn("rectangle"),
  "a circle": drawn("ellipse"),
  "a diamond": drawn("diamond"),
  "free words": { make: (x, y) => [{ id: "t", type: "text", x, y, width: 90, height: 20, text: "Some words", fontSize: 16, fontFamily: 2 }], parts: "t" },
};
/** The outline of the thing that the bench tries, as it is now. */
export const outline = (b: Bench, { parts }: Kind): Place => {
  if (!parts.endsWith("-")) return the(b, parts);
  return enclosing(live(b).filter((e) => e.id.startsWith(parts)).map(boxOf));
};
/** 5 off the middle of a side. At the left and the right of a piece that is the middle of its icon. */
export const port = (on: Place | El, side: Side): Spot => {
  const { x, y, width, height } = on;
  const [dx, dy] = SIDES[side];
  const tall = "type" in on && roleOf(on) === "body" ? PIECE.icon : height;
  return [x + width / 2 + dx * (width / 2 + OFF), dy ? y + height / 2 + dy * (height / 2 + OFF) : y + tall / 2];
};

const buttons = () => [...document.querySelectorAll<HTMLElement>(".reach button")].filter((e) => e.checkVisibility({ visibilityProperty: true }));
const sidesShown = () => buttons().map((e) => e.dataset.side).join(" ");
const buttonAt = (side: Side): HTMLElement => {
  const found = buttons().find((e) => e.dataset.side === side);
  if (!found) throw new Error(`There is no button at the ${side}, only: ${sidesShown() || "none"}.`);
  return found;
};
/** Where a button lies on the board. */
const spotOf = (b: Bench, on: HTMLElement): Spot => {
  const { left, top, width, height } = on.getBoundingClientRect();
  const { scrollX, scrollY, zoom, offsetLeft, offsetTop } = b.editor.getAppState();
  return [(left + width / 2 - offsetLeft) / zoom.value - scrollX, (top + height / 2 - offsetTop) / zoom.value - scrollY];
};
const isGoing = () => document.querySelector(".reach-line") !== null;
const aimedAt = () => document.querySelector<HTMLElement>(".reach-to");

type Way = "by a click" | "by a drag";
/** Goes to the thing with the pointer, then to its button, and from there to a place. `during` is asked before the end. */
export async function reach(b: Bench, thing: Place, side: Side, to: Spot, way: Way, during?: () => unknown): Promise<void> {
  await b.hand.hover(middle(thing));
  const from = spotOf(b, buttonAt(side));
  if (way === "by a drag") return b.hand.drag(from, to, {}, during);
  await b.hand.click(from);
  await b.hand.hover([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]);
  await b.hand.hover(to);
  await during?.();
  await b.hand.click(to);
}

/** Whether any stretch of an arrow runs through a box. */
export function runsThrough(e: El, { x, y, width, height }: Place): boolean {
  const points = (e.points ?? []).map(([px = 0, py = 0]): Spot => [e.x + px, e.y + py]);
  return points.slice(1).some(([x2, y2], n) => {
    const [x1, y1] = points[n]!;
    return Math.min(x1, x2) < x + width - 1 && Math.max(x1, x2) > x + 1 && Math.min(y1, y2) < y + height - 1 && Math.max(y1, y2) > y + 1;
  });
}
export const isAt = (e: El, end: "start" | "end", [x, y]: Spot, within = 0.2) => {
  const at = tip(e, end);
  return Math.hypot(at.x - x, at.y - y) <= within;
};
export const wayOf = (e: El) => JSON.stringify(e.points?.map((p) => p.map(Math.round)));

/** Every side of every kind of thing, and every kind as what is gone to. */
const joins: Scenario = async ({ open, check }) => {
  let turn = 0;
  for (const [name, kind] of Object.entries(KINDS)) {
    const b = await open(stored([...kind.make(400, 280), ...piece("q", "queue", "Queue", 760, 420)]));
    const { step } = stepping(b, check);
    const [t, q] = [outline(b, kind), the(b, "q-body")];
    for (const side of EVERY) {
      const way: Way = (turn += 1) % 2 ? "by a click" : "by a drag";
      const what = `${name}, ${side}, ${way}`;
      const [before, changes] = [picture(b), b.changes()];
      await step(what, () => reach(b, t, side, middle(q), way, () => check(`${what}: a line goes along, and the piece is outlined`, isGoing() && aimedAt() !== null && picture(b) === before)));
      const [arrow, ...more] = arrows(b);
      if (!arrow || more.length) return check(`${what}: ${more.length + (arrow ? 1 : 0)} arrows`, false);
      check(`${what}: it begins 5 off the middle of that side: ${round(tip(arrow, "start").x)}, ${round(tip(arrow, "start").y)}, not ${port(t, side)}`, isAt(arrow, "start", port(t, side)));
      check(`${what}: and ends 5 off the side that faces it`, isAt(arrow, "end", port(q, "left")) && arrow.endBinding?.elementId === "q-body");
      check(`${what}: attached at both ends, and round both things: ${wayOf(arrow)}`, Boolean(arrow.startBinding) && !runsThrough(arrow, t) && !runsThrough(arrow, q));
      const state = b.editor.getAppState();
      check(`${what}: it alone is selected, and the tool is still ${state.activeTool.type}`, Object.keys(state.selectedElementIds).join() === arrow.id && state.activeTool.type === "selection");
      check(`${what}: one change to save: ${b.changes() - changes}`, b.changes() - changes === 1);
      const after = picture(b);
      await step(`${what}: undo`, b.hand.undo);
      check(`${what}: one undo takes it back`, picture(b) === before);
      await step(`${what}: redo`, b.hand.redo);
      check(`${what}: one redo brings it again`, picture(b) === after);
      await b.hand.undo();
    }
    for (const way of ["by a click", "by a drag"] as const) {
      const what = `from a piece to ${name}, ${way}`;
      const before = picture(b);
      await step(what, () => reach(b, q, "left", middle(t), way));
      const arrow = arrows(b)[0];
      check(`${what}: ${arrow && round(tip(arrow, "end").x)}, ${arrow && round(tip(arrow, "end").y)}, not ${port(t, "right")}`, arrow !== undefined && isAt(arrow, "start", port(q, "left")) && isAt(arrow, "end", port(t, "right")) && arrow.endBinding !== null);
      check(`${what}: round both things: ${arrow && wayOf(arrow)}`, arrow !== undefined && !runsThrough(arrow, t) && !runsThrough(arrow, q));
      await b.hand.undo();
      check(`${what}: undone`, picture(b) === before);
    }
  }
};

/** When the buttons show, and where. */
const shows: Scenario = async ({ open, check }) => {
  const b = await open(stored([
    ...group("g", "plain", "Data", 0, 100, 100, 480, 300), ...piece("p", "cache", "Cache", 200, 180), ...piece("q", "queue", "Queue", 440, 180),
    ...shapeSkeletons({ owner: "n", shape: "annotation", x: 700, y: 60, ink: "#ecebe6" }), box("s", 700, 300),
  ]));
  const [p, g, s] = [the(b, "p-body"), the(b, "g-group"), the(b, "s")];
  const rim: Spot = [g.x + 30, g.y + g.height - 30];
  const far: Spot = [640, 470];
  const all = EVERY.join(" ");
  check(`nothing shows at first: ${sidesShown()}`, sidesShown() === "");
  await b.hand.hover(middle(p));
  check(`a piece under the pointer has four: ${sidesShown()}`, sidesShown() === all);
  for (const button of buttons()) {
    // Between two pixels the page counts with a hair less.
    const { width: w, height: h } = button.getBoundingClientRect();
    const [width, height] = [round(w), round(h)];
    const side = button.dataset.side as Side;
    const [x, y] = spotOf(b, button);
    const [px, py] = port(p, side);
    check(`${side}: ${button.getAttribute("aria-label")}, "${button.title}", ${width} by ${height}, ${round(Math.hypot(x - px, y - py) + OFF)} off`, button.getAttribute("aria-label") === `Arrow from the ${side} of Cache` && button.title === "Click, then click what it goes to. Or drag." && width === 20 && height === 20 && round(Math.hypot(x - px, y - py)) === 21);
  }
  const faint = Number(getComputedStyle(buttonAt("right").querySelector("svg")!).opacity);
  check(`they are faint: ${faint}`, faint < 0.7);
  await b.hand.hover([p.x + p.width + 8, p.y + p.height / 2]);
  check("they stay on the way to a button", sidesShown() === all && buttonAt("top").getAttribute("aria-label") === "Arrow from the top of Cache");
  await b.hand.hover(spotOf(b, buttonAt("right")));
  check("and under the pointer", sidesShown() === all);
  await b.hand.hover(rim);
  check(`the group has its own: ${buttons()[0]?.getAttribute("aria-label")}`, buttons()[0]?.getAttribute("aria-label") === "Arrow from the top of Data" && sidesShown() === all);
  await b.hand.hover(far);
  check(`over the empty board nothing shows: ${sidesShown()}`, sidesShown() === "");
  await b.hand.hover([725, 120]);
  check(`nor for a note, which holds no arrow: ${sidesShown()}`, sidesShown() === "");
  await b.hand.hover(middle(s));
  check("a drawn box has four", sidesShown() === all);

  // What they have to keep off.
  await b.hand.click(middle(p));
  await b.hand.hover(far);
  check(`a piece that is selected has them without the pointer: ${sidesShown()}`, sidesShown() === all);
  const overlaps = (selector: string) =>
    [...document.querySelectorAll<HTMLElement>(selector)].filter((e) => e.checkVisibility()).some((e) => {
      const one = e.getBoundingClientRect();
      return buttons().some((button) => {
        const other = button.getBoundingClientRect();
        return one.left < other.right && other.left < one.right && one.top < other.bottom && other.top < one.bottom;
      });
    });
  check(`the bar lies clear of them: ${barWords()}`, barWords() !== "" && !overlaps(".selection-bar"));
  await b.hand.hover(rim);
  check(`and its group does not take them away: ${buttons()[0]?.getAttribute("aria-label")}`, buttons()[0]?.getAttribute("aria-label") === "Arrow from the top of Cache");
  // A press that no move came before, as a finger's after the mouse was used.
  await b.hand.hover(middle(the(b, "q-body")));
  for (const type of ["pointerdown", "pointerup"] as const) {
    const at = { ...b.hand.onScreen(middle(p)), bubbles: true, cancelable: true, composed: true, view: window, pointerId: 1, isPrimary: true, pointerType: "mouse", button: 0, buttons: type === "pointerdown" ? 1 : 0 };
    document.elementFromPoint(at.clientX, at.clientY)?.dispatchEvent(new PointerEvent(type, at));
    await b.hand.quiet();
  }
  check(`after a press elsewhere the buttons are there: ${buttons()[0]?.getAttribute("aria-label")}`, buttons()[0]?.getAttribute("aria-label") === "Arrow from the top of Cache");
  await b.hand.click(rim);
  await b.hand.hover(far);
  check(`a selected group has four: ${sidesShown()}`, sidesShown() === all && buttons()[0]?.getAttribute("aria-label") === "Arrow from the top of Data");
  check("clear of its grips and of its bar", document.querySelectorAll(".grip").length === 8 && !overlaps(".grip") && !overlaps(".selection-bar"));
  await b.hand.click(far);
  check(`nothing is selected, and nothing shows: ${sidesShown()}`, sidesShown() === "");
  await b.hand.click(middle(p), { shiftKey: true });
  await b.hand.click(middle(the(b, "q-body")), { shiftKey: true });
  await b.hand.hover(far);
  check(`two that are selected have none: ${sidesShown()}`, sidesShown() === "");
  await b.hand.click(far);
  await b.hand.click([s.x, s.y + 20]);
  await b.hand.hover(far);
  const [turner, top] = [[s.x + s.width / 2, s.y - 22] as Spot, spotOf(b, buttonAt("top"))];
  check(`above a selected box the button lies over the handle that turns it: ${round(s.y - top[1])} off`, s.y - top[1] >= 36 && /grab/.test(await b.hand.hover(turner)));
  await b.hand.click(far);

  // While something else goes on.
  let during = "";
  await b.hand.drag(middle(p), [middle(p)[0], middle(p)[1] + 20], {}, () => void (during = sidesShown()));
  check(`none while the piece is dragged: ${during}`, during === "");
  await b.hand.undo();
  await b.hand.click(far);
  for (const [key, back] of [["a", "v"], ["r", "v"], ["h", "v"]] as const) {
    await b.hand.key(key);
    await b.hand.hover(middle(p));
    check(`none with the tool ${b.editor.getAppState().activeTool.type}: ${sidesShown()}`, sidesShown() === "");
    await b.hand.key(back);
  }
  await b.hand.hover(middle(p));
  await b.hand.click(middle(p));
  await b.hand.key("Enter");
  await b.hand.hover(middle(p));
  check(`none while a name is typed: ${sidesShown()}`, document.querySelector(".name-field") !== null && sidesShown() === "");
  await b.hand.key("Escape");
  await b.hand.click(rim);
  await b.hand.key("Delete");
  await b.hand.hover(middle(p));
  check(`none while BOB asks: ${sidesShown()}`, document.querySelector(".ask-delete") !== null && sidesShown() === "");
  b.bob.answer("cancel");
  await b.hand.quiet();
  await b.hand.click(far);

  // With large letters the bar is higher, and still clear of them.
  document.body.style.fontSize = "26px";
  await b.hand.click(middle(p));
  await b.hand.hover(far);
  const high = document.querySelector(".selection-bar")?.getBoundingClientRect().height ?? 0;
  check(`with large letters the bar is ${high} high and clear of them: ${sidesShown()}`, high > 44 && sidesShown() === all && !overlaps(".selection-bar"));
  document.body.style.fontSize = "";
  await b.hand.click(far);

  // One size at every zoom, and none for what is tiny.
  for (const [zoom, four] of [[2, true], [0.5, true], [0.2, false]] as const) {
    b.editor.updateScene({ appState: { zoom: { value: zoom as never }, scrollX: -p.x + 300 / zoom, scrollY: -p.y + 300 / zoom } });
    await b.hand.quiet();
    await b.hand.hover(middle(p));
    const widths = new Set(buttons().map((e) => e.getBoundingClientRect().width));
    check(`at ${zoom * 100}%: ${sidesShown() || "none"}, ${[...widths].join()} px`, four ? sidesShown() === all && [...widths].join() === "20" : sidesShown() === "");
  }
};

/** Pieces that nearly touch, and what a press beside a button does. */
const close: Scenario = async ({ open, check }) => {
  // As large as they are on a board, whatever the rules make of them there.
  const alone = await open(stored([...piece("p", "cache", "Cache", 300, 200), ...piece("q", "queue", "Queue", 600, 200), ...piece("r", "worker", "Worker", 300, 500)]));
  const [first, second, third] = [the(alone, "p-body"), the(alone, "q-body"), the(alone, "r-body")];
  const { width, height } = first;
  for (const gap of [3, 6, 9]) {
    const [right, below] = [600 + first.x + width + gap - second.x, 500 + first.y + height + gap - third.y];
    const b = await open(stored([...piece("p", "cache", "Cache", 300, 200), ...piece("q", "queue", "Queue", right, 200), ...piece("r", "worker", "Worker", 300, below)]));
    const { step } = stepping(b, check);
    const of = (id: string) => the(b, `${id}-body`);
    const { x, y } = of("p");
    await b.hand.hover(middle(of("p")));
    check(`${gap} apart: no button covers a piece beside it: ${sidesShown()}`, sidesShown() === "top left");
    // Where a button would be if nothing lay there: the piece hears that press.
    await b.hand.click(middle(of("p")));
    await b.hand.click([x + width + 26, y + height / 2]);
    check(`${gap} apart: a press on the piece beside it selects that`, "q-body" in b.editor.getAppState().selectedElementIds && arrows(b).length === 0);
    await b.hand.click([700, 460]);
    for (const [side, to] of [["top", "q"], ["left", "r"]] as const) {
      const before = picture(b);
      await step(`${gap} apart: from the ${side} to the piece beside it`, () => reach(b, of("p"), side, middle(of(to)), side === "top" ? "by a click" : "by a drag"));
      const arrow = arrows(b)[0];
      check(`${gap} apart, ${side}: they are joined`, arrow?.startBinding?.elementId === "p-body" && arrow.endBinding?.elementId === `${to}-body` && isAt(arrow, "start", port(of("p"), side)));
      await b.hand.undo();
      check(`${gap} apart, ${side}: undone`, picture(b) === before);
    }
  }
};

/** Groups, a second arrow, a board that is scrolled and zoomed meanwhile, and the same fields as the arrow tool's. */
const between: Scenario = async ({ open, check }) => {
  const scene = () => stored([
    ...group("g", "plain", "Data", 0, 100, 100, 300, 260), ...piece("p", "cache", "Cache", 200, 170), ...piece("q", "queue", "Queue", 620, 170),
    ...group("h", "plain", "Far", 0, 560, 420, 300, 130), ...piece("r", "worker", "Worker", 110, 420),
  ]);
  const b = await open(scene());
  const { step } = stepping(b, check);
  const tries: readonly [string, string, Side, string, Spot, Side][] = [
    ["a piece in a group to one outside", "p-body", "right", "q-body", middle(the(b, "q-body")), "left"],
    ["a group to a piece", "g-group", "right", "q-body", middle(the(b, "q-body")), "left"],
    ["a piece to a group", "r-body", "right", "h-group", [830, 530], "left"],
    ["a group to a piece in it", "g-group", "top", "p-body", middle(the(b, "p-body")), "left"],
  ];
  for (const [what, from, side, to, at, meets] of tries) {
    for (const way of ["by a click", "by a drag"] as const) {
      const before = picture(b);
      await step(`${what}, ${way}`, async () => {
        if (from !== "g-group") return reach(b, the(b, from), side, at, way);
        await b.hand.hover([120, 340]);
        const button = spotOf(b, buttonAt(side));
        if (way === "by a drag") return b.hand.drag(button, at);
        await b.hand.click(button);
        await b.hand.click(at);
      });
      const [arrow] = arrows(b);
      const [starts, ends] = [the(b, from), the(b, to)];
      check(`${what}, ${way}: from the ${side} to the ${meets}: ${arrow && wayOf(arrow)}`, arrow?.startBinding?.elementId === from && arrow.endBinding?.elementId === to && isAt(arrow, "start", port(starts, side)) && (to === "p-body" || isAt(arrow, "end", port(ends, meets))));
      await b.hand.undo();
      check(`${what}, ${way}: undone`, picture(b) === before);
    }
  }
  {
    const before = picture(b);
    await reach(b, the(b, "p-body"), "right", [370, 340], "by a drag");
    check("inside its own group a piece finds the empty board", picture(b) === before && !isGoing());
  }
  {
    const [p, q] = [the(b, "p-body"), the(b, "q-body")];
    // Each is selected once it is made, and the next one is drawn right after it.
    for (let n = 0; n < 3; n++) {
      await step(`arrow ${n + 1} between the same two`, () => reach(b, p, "right", middle(q), n % 2 ? "by a drag" : "by a click"));
    }
    const heights = arrows(b).map((e) => round((tip(e, "start").y - p.y) / PIECE.icon));
    check(`each has a lane of its own: ${heights.join(", ")}`, heights.join() === "0.5,0.3,0.7" && arrows(b).every((e) => Math.abs(tip(e, "start").y - tip(e, "end").y) < 0.5));
  }

  // From one button twice, and both let go of beside the name of the same piece.
  for (const side of ["top", "right", "bottom"] as const) {
    const twice = await open(scene());
    const [p, q] = [the(twice, "p-body"), the(twice, "q-body")];
    for (const way of ["by a click", "by a drag"] as const) {
      await reach(twice, p, side, [q.x + 1, q.y + PIECE.icon + 16], way);
      // While it is selected, the way of an arrow over the top keeps the button there away.
      await twice.hand.click([500, 420]);
    }
    const [one, two] = arrows(twice).map((e) => (["start", "end"] as const).map((end) => `${round(tip(e, end).x)}, ${round(tip(e, end).y)}`));
    check(`two from the ${side}, both let go of beside the other's name: ${one?.join(" to ")}, and ${two?.join(" to ")}`, arrows(twice).length === 2 && one![0] !== two![0] && one![1] !== two![1]);
  }

  for (const [scrollX, scrollY, zoom] of [[-60, 10, 1.5], [200, 120, 0.6]] as const) {
    const zoomed = await open(scene());
    zoomed.editor.updateScene({ appState: { scrollX, scrollY, zoom: { value: zoom as never } } });
    await zoomed.hand.quiet();
    const [p, r] = [the(zoomed, "p-body"), the(zoomed, "r-body")];
    await reach(zoomed, p, "bottom", middle(r), zoom > 1 ? "by a click" : "by a drag");
    const [arrow] = arrows(zoomed);
    check(`at ${zoom * 100}%, scrolled: ${arrow && wayOf(arrow)}`, arrow !== undefined && isAt(arrow, "start", port(p, "bottom")) && isAt(arrow, "end", port(r, "top")));
  }
  for (const way of ["by a click", "by a drag"] as const) {
    const moving = await open(scene());
    const [p, q] = [the(moving, "p-body"), the(moving, "q-body")];
    const wheel = async (dy: number, ctrlKey = false) => {
      const { left, top, width, height } = document.querySelector("canvas.interactive")!.getBoundingClientRect();
      const [clientX, clientY] = [left + width / 2, top + height / 2];
      (document.elementFromPoint(clientX, clientY) ?? document.body).dispatchEvent(new WheelEvent("wheel", { deltaY: dy, ctrlKey, clientX, clientY, bubbles: true, cancelable: true }));
      await moving.hand.quiet();
    };
    const view = () => {
      const { scrollX, scrollY, zoom } = moving.editor.getAppState();
      return [round(scrollX), round(scrollY), Math.round(zoom.value * 100)].join();
    };
    const before = view();
    let [line, lineAfter, after] = ["", "", ""];
    const go = async () => {
      line = document.querySelector(".reach-line line")?.getAttribute("y1") ?? "";
      await wheel(60);
      await wheel(-20, true);
      after = view();
      lineAfter = document.querySelector(".reach-line line")?.getAttribute("y1") ?? "";
    };
    if (way === "by a drag") {
      await moving.hand.hover(middle(p));
      const from = spotOf(moving, buttonAt("right"));
      // The hand counts on the board, which moves under it.
      const on = await moving.hand.grab(from, [450, 230]);
      await go();
      await moving.hand.moveOn(middle(q));
      on.dispatchEvent(new PointerEvent("pointerup", { ...moving.hand.onScreen(middle(q)), pointerId: 1, isPrimary: true, bubbles: true, composed: true, pointerType: "mouse" }));
      await moving.hand.quiet();
    } else {
      await moving.hand.hover(middle(p));
      await moving.hand.click(spotOf(moving, buttonAt("right")));
      await go();
      await moving.hand.click(middle(q));
    }
    const [arrow] = arrows(moving);
    check(`${way}, the board is scrolled and zoomed meanwhile, from ${before} to ${after}, and the line from ${line} to ${lineAfter}: ${arrow && wayOf(arrow)}`, before !== after && line !== lineAfter && arrow !== undefined && isAt(arrow, "start", port(p, "right")) && isAt(arrow, "end", port(q, "left")));
  }

  // The same arrow as the tool makes, with whatever pen is picked.
  const pens: Record<string, object> = {
    "BOB's own pen": {},
    "a dashed red one with a dot": { currentItemStrokeColor: "#e03131", currentItemStrokeStyle: "dashed", currentItemStrokeWidth: 2, currentItemOpacity: 70, currentItemStartArrowhead: "dot", currentItemEndArrowhead: "triangle" },
    "a straight one": { currentItemArrowType: "sharp" },
    "a round one": { currentItemArrowType: "round", currentItemRoughness: 1 },
  };
  for (const [name, appState] of Object.entries(pens)) {
    const each: El[] = [];
    const lines: string[] = [];
    for (const how of ["the tool", "a button"]) {
      const drawn = await open(stored([box("s", 300, 260), box("e", 620, 260)]));
      drawn.editor.updateScene({ appState });
      await drawn.hand.quiet();
      if (how === "the tool") {
        await drawn.hand.key("a");
        await drawn.hand.drag([385, 290], [615, 290]);
      } else await reach(drawn, the(drawn, "s"), "right", [660, 290], "by a click");
      const arrow = arrows(drawn)[0];
      if (!arrow) return check(`${name}: ${how} makes no arrow`, false);
      each.push(arrow);
      const { selectedLinearElement, activeTool, selectedElementIds } = drawn.editor.getAppState();
      lines.push(JSON.stringify([{ ...selectedLinearElement, elementId: 0 }, activeTool, Object.keys(selectedElementIds).length], (key, value: unknown) => (key === "origin" ? null : value)));
      const { x, y } = tip(arrow, "end");
      await drawn.hand.click([500, 500]);
      await drawn.hand.click([500, 290]);
      await drawn.hand.drag([x, y], [x, y + 90]);
      check(`${name}, ${how}: its end can be taken hold of afterwards`, arrows(drawn)[0]?.endBinding == null);
    }
    const [tool, button] = each as [El, El];
    const plain = (e: El) => Object.entries(e).filter(([field]) => !["id", "seed", "version", "versionNonce", "updated", "index"].includes(field));
    const told = (value: unknown) => JSON.stringify(value, (_, each: unknown) => (typeof each === "number" ? each.toFixed(Math.abs(each) < 2 ? 1 : 0) : each));
    const other = plain(tool).filter(([field, value]) => told(value) !== told((button as unknown as Record<string, unknown>)[field]));
    check(`${name}: the same fields as with the tool: ${other.map(([field, value]) => `${field} ${JSON.stringify(value)} is ${JSON.stringify((button as unknown as Record<string, unknown>)[field])}`).join("; ") || "all"}`, other.length === 0 && plain(tool).length === plain(button).length);
    check(`${name}: and the same state after it: ${lines[0] === lines[1] || lines.join(" is ")}`, lines[0] === lines[1]);
  }
};

/** What makes no arrow. */
const nothing: Scenario = async ({ open, check }) => {
  const scene = () => stored([...piece("p", "cache", "Cache", 300, 200), ...piece("q", "queue", "Queue", 620, 200)]);
  const empty: Spot = [520, 420];
  const undoes = () => !document.querySelector<HTMLButtonElement>('[data-testid="button-undo"]')?.disabled;
  const blur = () => window.dispatchEvent(new Event("blur"));
  const ends: Readonly<Record<string, (b: Bench) => unknown>> = { Escape: (b) => b.hand.key("Escape"), "the window loses the focus": blur };
  for (const way of ["by a click", "by a drag"] as const) {
    // A new board each time: with Excalidraw a press that selects something is a step for undo too.
    const begin = async () => {
      const b = await open(scene());
      const before = picture(b);
      const still = (what: string) => check(`${way}, ${what}: nothing is made, and no step`, picture(b) === before && !isGoing() && !undoes() && b.changes() === 0 && hasFocus());
      return { b, still, p: the(b, "p-body"), q: the(b, "q-body") };
    };
    for (const where of ["the empty board", "the thing itself"]) {
      const { b, still, p } = await begin();
      await reach(b, p, "right", where === "the empty board" ? empty : middle(p), way, () => check(`${way}: over ${where} nothing is outlined`, isGoing() && !aimedAt()));
      still(`over ${where}`);
    }
    for (const [what, end] of Object.entries(ends)) {
      // With the button up no release can get lost.
      if (way === "by a click" && end === blur) continue;
      const { b, still, p, q } = await begin();
      const during = async () => {
        check(`${way}: meanwhile the buttons and the bar are away: ${sidesShown()} ${barWords()}`, isGoing() && aimedAt() !== null && sidesShown() === "" && barWords() === "");
        await end(b);
        await b.hand.quiet();
      };
      if (way === "by a drag") await reach(b, p, "right", middle(q), way, during);
      else {
        await b.hand.hover(middle(p));
        await b.hand.click(spotOf(b, buttonAt("right")));
        await b.hand.hover(middle(q));
        await during();
      }
      still(what);
    }
  }
  {
    const b = await open(scene());
    const [p, q] = [the(b, "p-body"), the(b, "q-body")];
    await b.hand.hover(middle(p));
    await b.hand.click(spotOf(b, buttonAt("right")));
    await b.hand.hover(middle(q));
    blur();
    await b.hand.quiet();
    check("a line that waits for a click stays when the window loses the focus", isGoing() && aimedAt() !== null);
    await b.hand.click(middle(q));
    check("and that click makes the arrow", !isGoing() && arrows(b).length === 1 && arrows(b)[0]!.endBinding != null);
  }
  const b = await open(scene());
  const p = the(b, "p-body");
  const before = picture(b);
  // A tool that is picked meanwhile is what the learner wants now.
  await b.hand.hover(middle(p));
  await b.hand.click(spotOf(b, buttonAt("right")));
  await b.hand.key("r");
  check(`another tool ends it: ${b.editor.getAppState().activeTool.type}`, !isGoing() && b.editor.getAppState().activeTool.type === "rectangle");
  await b.hand.key("v");
  await b.hand.hover(middle(p));
  await b.hand.click(spotOf(b, buttonAt("right")));
  document.querySelector<HTMLElement>('[data-testid="toolbar-ellipse"]')?.closest("label")?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, isPrimary: true, pointerId: 1, pointerType: "mouse" }));
  await b.hand.quiet();
  check("so does a press beside the board", !isGoing());
  await b.hand.key("v");
  // The second button, and Ctrl with the first, which is the same on a Mac.
  await b.hand.hover(middle(p));
  await b.hand.rightClick(spotOf(b, buttonAt("right")));
  check("the second button does not begin one", !isGoing());
  await b.hand.key("Escape");
  await b.hand.hover(middle(p));
  await b.hand.click(spotOf(b, buttonAt("right")), { shiftKey: true });
  await b.hand.rightClick(empty);
  check("and ends one that is going on", !isGoing() && picture(b) === before && !document.querySelector(".context-menu"));
  // What it came from is gone.
  await b.hand.hover(middle(p));
  await b.hand.click(spotOf(b, buttonAt("right")));
  b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().filter((e) => !e.id.startsWith("p-")) });
  await b.hand.quiet();
  check("a thing that goes away takes its line along", !isGoing() && sidesShown() === "");
};

/** A right-angle arrow at the outline of a shape of several parts, whatever is done to the shape. */
const round_: Scenario = async ({ open, check }) => {
  for (const shape of ["cylinder", "user", "datastore", "parallel"] as const) {
    const kind = palette(shape);
    const scene = () => stored([...kind.make(420, 220), box("s", 760, 420)]);
    for (const side of EVERY) {
      const b = await open(scene());
      const { step, back } = stepping(b, check);
      const stands = (what: string, within = 0.5) => {
        const [arrow, box] = [arrows(b)[0], outline(b, kind)];
        if (!arrow) return check(`${shape}, ${side}, ${what}: the arrow is gone`, false);
        const { x, y } = tip(arrow, "start");
        const [px, py] = port(box, side);
        check(`${shape}, ${side}, ${what}: ${round(x - px)}, ${round(y - py)} from its place, ${wayOf(arrow)}`, arrow.startBinding !== null && arrow.endBinding != null && Math.hypot(x - px, y - py) <= within && !runsThrough(arrow, box) && !runsThrough(arrow, the(b, "s")));
      };
      await step(`${shape}, ${side}`, () => reach(b, outline(b, kind), side, middle(the(b, "s")), "by a drag"));
      stands("made");
      await b.hand.click([300, 560]);
      const from = outline(b, kind);
      // On one of its lines: nothing in it is filled.
      const grab: Spot = shape === "user" || shape === "parallel" ? [from.x + from.width / 2 + 9, from.y + from.height] : [from.x, from.y + 100];
      await step(`${shape}, ${side}: move it`, () => b.hand.drag(grab, [grab[0] + 40, grab[1] + 30]));
      stands("moved");
      const moved = outline(b, kind);
      check(`${shape}, ${side}: it did move`, round(moved.x - from.x) === 40 && round(moved.y - from.y) === 30);
      const corner: Spot = [moved.x + moved.width + 9, moved.y + moved.height + 9];
      await step(`${shape}, ${side}: stretch it`, () => b.hand.drag(corner, [corner[0] + 30, corner[1] + 40]));
      const wide = outline(b, kind);
      check(`${shape}, ${side}: it did get larger`, wide.width > moved.width + 10);
      stands("stretched", 5);
      await back("undo", `${shape}, ${side}`);
      stands("stretching undone");
      await back("undo", `${shape}, ${side}`);
      stands("moving undone");
      await back("redo", `${shape}, ${side}`);
      stands("moved again");
      const { x, y, width } = the(b, "s");
      await b.hand.click([300, 560]);
      await step(`${shape}, ${side}: move the other thing`, () => b.hand.drag([x + width / 2 + 11, y], [x + width / 2 + 31, y + 20]));
      stands("the other moved");
      const opened = b.snapshot().scene;
      const way = wayOf(arrows(b)[0]!);
      const again = await open(opened);
      check(`${shape}, ${side}: opened again it is as it was, and nothing is to be saved: ${wayOf(arrows(again)[0]!)}, ${again.changes()}`, wayOf(arrows(again)[0]!) === way && again.changes() === 0);
    }
  }
};

/** What else can be done to such an arrow and its shape. */
const held: Scenario = async ({ open, check }) => {
  const kind = palette("cylinder");
  const begin = async (side: Side) => {
    const b = await open(stored([...kind.make(420, 220), box("s", 760, 420), box("u", 760, 150)]));
    await reach(b, outline(b, kind), side, middle(the(b, "s")), "by a click");
    await b.hand.click([300, 560]);
    return b;
  };
  const stands = (b: Bench, what: string, side: Side, on = kind, arrow = arrows(b)[0]) => {
    const box = outline(b, on);
    const at = arrow && tip(arrow, "start");
    const [px, py] = port(box, side);
    check(`${side}, ${what}: ${at && round(at.x - px)}, ${at && round(at.y - py)} from its place, ${arrow && wayOf(arrow)}`, arrow !== undefined && isAt(arrow, "start", port(box, side), 0.5) && Boolean(arrow.startBinding) && !runsThrough(arrow, box));
  };
  for (const side of ["bottom", "right"] as const) {
    {
      const b = await begin(side);
      const { step, back } = stepping(b, check);
      const arrow = arrows(b)[0]!;
      const { x, y } = tip(arrow, "end");
      await b.hand.click([x - 20, y]);
      await step(`${side}: drag its other end to another box`, () => b.hand.drag([x, y], [780, 180]));
      check(`${side}: it goes there: ${arrows(b)[0]?.endBinding?.elementId}`, arrows(b)[0]?.endBinding?.elementId === "u");
      stands(b, "the other end dragged", side);
      await back("undo", `${side}: the dragged end`);
      stands(b, "that undone", side);
    }
    {
      const b = await begin(side);
      const { step, back } = stepping(b, check);
      await b.hand.click([420, 300]);
      await step(`${side}: copy the cylinder with its arrow and the box`, async () => {
        await b.hand.click([770, 420], { shiftKey: true });
        // In the middle of its last stretch, or the press is on a button of the box.
        const { x, y, points = [] } = arrows(b)[0]!;
        const [[x1 = 0, y1 = 0] = [], [x2 = 0, y2 = 0] = []] = points.slice(-2);
        await b.hand.click([x + (x1 + x2) / 2, y + (y1 + y2) / 2], { shiftKey: true });
        await b.hand.key("d", { metaKey: true });
      });
      check(`${side}: there are two arrows`, arrows(b).length === 2);
      const copies = live(b).filter((e) => e.id !== "s" && e.id !== "u" && !e.id.startsWith("t-") && e.type !== "arrow" && e.customData?.bob);
      const ofCopy = enclosing(copies.map(boxOf));
      const copied = arrows(b).find((e) => copies.some(({ id }) => id === e.startBinding?.elementId));
      check(`${side}: the copy's arrow is at the copy`, copied !== undefined && isAt(copied, "start", port(ofCopy, side), 0.5) && !runsThrough(copied, ofCopy));
      stands(b, "copied", side, kind, arrows(b).find((e) => e !== copied));
      await back("undo", `${side}: the copy`);
      stands(b, "the copy undone", side);
    }
    {
      const b = await begin(side);
      const { step, back } = stepping(b, check);
      await b.hand.key("e");
      await step(`${side}: erase the cylinder`, () => b.hand.drag([410, 300], [430, 300]));
      check(`${side}: it is gone, and the arrow stays`, !live(b).some((e) => e.id.startsWith("t-")) && arrows(b).length === 1);
      await back("undo", `${side}: the eraser`);
      await b.hand.key("v");
      stands(b, "erased and brought back", side);
    }
  }
  for (const pen of ["elbow", "sharp", "round"] as const) {
    const user = { ...palette("user"), parts: "w-" };
    const b = await open(stored([...kind.make(420, 220), ...shapeSkeletons({ owner: "w", shape: "user", x: 760, y: 420, ink: "#ecebe6" })]));
    b.editor.updateScene({ appState: { currentItemArrowType: pen } });
    await b.hand.quiet();
    const { step, back } = stepping(b, check);
    for (const side of EVERY) {
      const before = picture(b);
      await step(`${pen}: from the ${side} of a cylinder to a user`, () => reach(b, outline(b, kind), side, middle(outline(b, user)), "by a click"));
      const arrow = arrows(b)[0];
      if (!arrow) return check(`${pen}, ${side}: there is no arrow`, false);
      const holds = [arrow.startBinding, arrow.endBinding].map((held) => held?.elementId.slice(0, 2)).join();
      check(`${pen}, ${side}: it holds on to both, ${holds}, ${wayOf(arrow)}`, holds === "t-,w-");
      if (pen === "elbow") {
        check(`${side}: at both outlines, and through neither`, isAt(arrow, "start", port(outline(b, kind), side)) && isAt(arrow, "end", port(outline(b, user), "left")) && !runsThrough(arrow, outline(b, kind)) && !runsThrough(arrow, outline(b, user)));
      }
      // Excalidraw moves the arrow itself, so its place is noted first.
      const was = tip(arrow, "start");
      await b.hand.click([300, 560]);
      await step(`${pen}, ${side}: move the cylinder`, () => b.hand.drag([420, 300], [440, 290]));
      const { x, y } = tip(arrows(b)[0]!, "start");
      // Without right angles Excalidraw finds the place anew, wherever the line to the other end leaves the part, as for one of its own.
      if (pen === "elbow") check(`${side}: the arrow goes along: ${round(x - was.x)}, ${round(y - was.y)}`, Math.abs(x - was.x - 20) < 0.5 && Math.abs(y - was.y + 10) < 0.5);
      await back("undo", `${pen}, ${side}: the move`);
      // To deselect the arrow was a step too.
      for (let n = 0; n < 2; n++) await b.hand.undo();
      check(`${pen}, ${side}: undone`, picture(b) === before);
    }
  }
  {
    const b = await begin("bottom");
    const { step } = stepping(b, check);
    const before = picture(b);
    await b.hand.click([420, 300]);
    for (const key of ["ArrowRight", "ArrowDown", "ArrowDown"]) await step(`move the cylinder with ${key}`, () => b.hand.key(key));
    stands(b, "moved with the keys", "bottom");
    for (let n = 0; n < 3; n++) await b.hand.undo();
    check("three undos take the three keys back", picture(b) === before);
    stands(b, "the keys undone", "bottom");
  }
  {
    const b = await begin("bottom");
    const { step } = stepping(b, check);
    await b.hand.click([420, 300]);
    const box = outline(b, kind);
    const [mx, my] = middle(box);
    // Excalidraw's handle that turns it lies above its middle.
    let from: Spot = [mx, box.y - 22];
    for (let off = 14; off < 34 && !/grab/.test(await b.hand.hover(from)); off += 2) from = [mx, box.y - off];
    await step("turn the cylinder by a quarter", () => b.hand.drag(from, [mx + 200, my]));
    const turned = outline(b, kind);
    check(`it is turned: ${round(turned.width)} by ${round(turned.height)}`, turned.width > turned.height);
    stands(b, "turned by a quarter, where its bottom is on the left", "left");
  }
};

/** The ends and the bends of arrows, which lie where the buttons would be. */
const beside: Scenario = async ({ open, check }) => {
  const small = (id: string, x: number, y: number): Skeleton => ({ ...box(id, x, y), width: 80, height: 60 });
  const begin = async (...boxes: Skeleton[]) => {
    const b = await open(stored(boxes));
    b.editor.updateScene({ appState: { currentItemArrowType: "sharp" } });
    await b.hand.quiet();
    return b;
  };
  {
    const b = await begin(small("t", 300, 200), small("u", 600, 200));
    const t = the(b, "t");
    const end: Spot = [406, 230];
    await b.hand.key("a");
    await b.hand.drag([595, 230], end);
    check(`the arrow's end is loose: ${wayOf(arrows(b)[0]!)}`, arrows(b).length === 1 && isAt(arrows(b)[0]!, "end", end) && !arrows(b)[0]!.endBinding);
    await b.hand.hover(middle(t));
    check(`while it is selected the button over its end is left out, and no other: ${sidesShown()}`, sidesShown() === "top bottom left");
    await b.hand.hover(end);
    await b.hand.drag(end, [450, 330], {}, () => check("a drag of its loose end begins no line", !isGoing()));
    check(`the end went along: ${wayOf(arrows(b)[0]!)}`, arrows(b).length === 1 && isAt(arrows(b)[0]!, "end", [450, 330], 1));
    await b.hand.undo();
    await b.hand.click([500, 480]);
    for (const what of ["under the pointer", "selected"]) {
      await b.hand.hover(middle(t));
      check(`with the box ${what} the button over the loose end is left out: ${sidesShown()}`, sidesShown() === "top bottom left");
      await b.hand.click([300, 215]);
    }
    await b.hand.hover(middle(the(b, "u")));
    check(`the box that holds the other end has all four: ${sidesShown()}`, sidesShown() === EVERY.join(" "));
  }
  for (const type of ["arrow", "line"] as const) {
    const b = await begin(small("t", 300, 200), small("u", 432, 200));
    const from: Spot = type === "arrow" ? [385, 230] : [383, 230];
    await b.hand.key(type === "arrow" ? "a" : "l");
    await b.hand.drag(from, [427, 230]);
    await b.hand.key("v");
    const drawn = () => live(b).find((e) => e.type === type)!;
    if (type === "line") {
      await b.hand.click([500, 480]);
      await b.hand.click([(from[0] + 427) / 2, 230]);
    }
    const [[x = 0] = [], [far = 0] = []] = drawn().points ?? [];
    const bend: Spot = [drawn().x + (x + far) / 2, 230];
    await b.hand.hover(middle(the(b, "t")));
    await b.hand.hover(bend);
    check(`${type}: no button lies on the place where it bends: ${sidesShown()}`, sidesShown() === "top bottom left");
    await b.hand.drag(bend, [bend[0], 320]);
    check(`${type}: a drag there bends it: ${wayOf(drawn())}`, drawn().points?.length === 3 && live(b).length === 3);
  }
  {
    // Excalidraw's editor for the points of a line.
    const b = await begin(small("t", 300, 200));
    await b.hand.key("l");
    await b.hand.drag([500, 300], [700, 300]);
    await b.hand.key("v");
    await b.hand.click([500, 480]);
    await b.hand.click([560, 300]);
    await b.hand.hover(middle(the(b, "t")));
    check(`beside a selected line that is far off the box has all four: ${sidesShown()}`, sidesShown() === EVERY.join(" "));
    await b.hand.key("Enter", { metaKey: true });
    await b.hand.hover(middle(the(b, "t")));
    check(`while its points are edited there are none: ${sidesShown()}`, b.editor.getAppState().editingLinearElement !== null && sidesShown() === "");
    await b.hand.key("Escape");
    await b.hand.hover([290, 230]);
    await b.hand.hover(middle(the(b, "t")));
    check(`and after that they are back: ${sidesShown()}`, sidesShown() === EVERY.join(" "));
  }
};

/** Things just 10 apart, where Excalidraw finds no way when both ends lie in one line. */
const near: Scenario = async ({ open, check }) => {
  const small = (id: string, x: number, y: number): Skeleton => ({ ...box(id, x, y), width: 80, height: 60 });
  const told = () => document.querySelector(".Toast__message")?.textContent ?? "";
  for (const [dx, dy, side] of [[90, 35, "bottom"], [90, 34, "bottom"], [90, 0, "right"], [0, 70, "bottom"], [-90, -36, "top"], [-90, 36, "bottom"]] as const) {
    const b = await open(stored([small("t", 400, 260), small("u", 400 + dx, 260 + dy)]));
    const { step, back } = stepping(b, check);
    const what = `${dx}, ${dy} apart, from the ${side}`;
    const before = picture(b);
    // Not with the button, which would cover the other box in two of these.
    await step(what, () => b.bob.link("t", side, "u", [...middle(the(b, "u"))]));
    const [arrow] = arrows(b);
    check(`${what}: there is an arrow, and nothing has failed: ${arrow && wayOf(arrow)} ${told()}`, arrow !== undefined && told() === "" && arrow.startBinding?.elementId === "t" && arrow.endBinding?.elementId === "u");
    if (!arrow) continue;
    const meets: Side = Math.abs(dx) === 90 ? (dx > 0 ? "left" : "right") : "top";
    check(`${what}: from the middle of that side to the middle of the other`, isAt(arrow, "start", port(the(b, "t"), side)) && isAt(arrow, "end", port(the(b, "u"), meets)));
    const way = wayOf(arrow);
    await back("undo", what);
    check(`${what}: one undo takes it back`, picture(b) === before);
    await back("redo", what);
    const again = await open(b.snapshot().scene);
    check(`${what}: opened again it is as it was: ${wayOf(arrows(again)[0]!)}`, wayOf(arrows(again)[0]!) === way && again.changes() === 0 && told() === "");
  }
  {
    const b = await open(stored([small("t", 400, 260), small("u", 490, 295)]));
    await reach(b, the(b, "t"), "bottom", middle(the(b, "u")), "by a click");
    check(`with the button: ${told()}`, arrows(b).length === 1 && told() === "");
  }
  // An end that is dragged from elsewhere into the second of two such boxes, for each of the two ends.
  for (const end of ["end", "start"] as const) {
    const b = await open(stored([small("t", 200, 200), small("u", 290, 235), small("far", 560, 420)]));
    const { step } = stepping(b, check);
    const [from, to] = end === "end" ? (["t", "far"] as const) : (["far", "t"] as const);
    b.bob.link(from, end === "end" ? "bottom" : "left", to, end === "end" ? [...middle(the(b, "far"))] : [240, 258]);
    await b.hand.quiet();
    const [arrow] = arrows(b);
    if (!arrow) return check(`${end}: there is no arrow`, false);
    const before = picture(b);
    const at = tip(arrow, end);
    await step(`its ${end} is dragged into the box beside`, () => b.hand.drag([at.x, at.y], middle(the(b, "u"))));
    const now = the(b, arrow.id);
    const held = (end === "end" ? now.endBinding : now.startBinding)?.elementId;
    check(`its ${end} is on that box, at the side that faces the other: ${held}, ${round(tip(now, end).x)}, ${round(tip(now, end).y)}, ${wayOf(now)} ${told()}`, held === "u" && told() === "" && isAt(now, end, port(the(b, "u"), "left")));
    const way = wayOf(now);
    await b.hand.undo();
    check(`${end}: one undo takes it back`, picture(b) === before);
    await b.hand.redo();
    check(`${end}: and one redo brings it again: ${wayOf(the(b, arrow.id))}`, wayOf(the(b, arrow.id)) === way);
  }
  {
    // Let go of a little beside something in a group, and not in it: the group around it was not meant.
    const b = await open(stored([...group("g", "plain", "Data", 0, 400, 100, 300, 260), small("in", 520, 200), small("far", 60, 420)]));
    b.bob.link("far", "right", "g-group", [410, 230]);
    await b.hand.quiet();
    const [arrow] = arrows(b);
    if (!arrow) return check("there is no arrow to the group", false);
    const { x, y } = tip(arrow, "end");
    await b.hand.drag([x, y], [512, 228]);
    const now = the(b, arrow.id);
    check(`let go of 8 beside a box in a group, an end is on the box: ${now.endBinding?.elementId}, ${wayOf(now)}`, now.endBinding?.elementId === "in");
    const at = tip(now, "end");
    await b.hand.drag([at.x, at.y], [430, 330]);
    check(`and let go of far from it, on the group: ${the(b, arrow.id).endBinding?.elementId}`, the(b, arrow.id).endBinding?.elementId === "g-group");
  }
  // Drawn by hand, from above a piece into one that lies just 10 beside it. BOB brings the end to the side that faces the other.
  for (const by of [-3, 0, 3]) {
    const b = await open(stored([...piece("p", "cache", "Cache", 300, 200), ...piece("q", "queue", "Queue", 620, 200)]));
    const [p, q] = [the(b, "p-body"), the(b, "q-body")];
    const to: Spot = [p.x + p.width + 10, p.y - 5 + by - q.height / 2];
    b.editor.updateScene({ elements: b.editor.getSceneElements().map((e) => (e.id.startsWith("q-") ? { ...e, x: e.x + to[0] - q.x, y: e.y + to[1] - q.y } : e)) });
    await b.hand.quiet();
    await b.hand.key("a");
    // In one step: on the way there, beside its near side, Excalidraw's own move finds no way.
    await b.hand.drag([p.x + p.width / 2, p.y - 3], [to[0] + q.width / 2, to[1] + 15], {}, undefined, 1);
    const [arrow] = arrows(b);
    check(`drawn by hand to a piece just 10 beside, ${by} off one line: ${arrow && wayOf(arrow)} ${told()}`, arrow !== undefined && told() === "" && isAt(arrow, "start", port(p, "top")) && isAt(arrow, "end", port(the(b, "q-body"), "left")));
  }

  // The way round a whole shape is found anew after a move: one arrow for which there is none leaves the others alone.
  const kind = palette("cylinder");
  const b = await open(stored([...kind.make(300, 200), small("u", 500, 315), small("v", 760, 180)]));
  for (const id of ["u", "v"]) {
    b.bob.link("t-1", "bottom", id, [...middle(the(b, id))]);
    await b.hand.quiet();
  }
  await b.hand.click([200, 600]);
  await b.hand.drag([300, 280], [370, 280]);
  const now = outline(b, kind);
  const [to, other] = ["u", "v"].map((id) => arrows(b).find((e) => e.endBinding?.elementId === id)) as [El, El];
  check(`the box is just 10 beside the cylinder now: ${the(b, "u").x - now.x - now.width}`, the(b, "u").x - now.x - now.width === 10);
  check(`nothing has failed: ${told()}`, told() === "");
  check(`the arrow without a way stays on both: ${wayOf(to)}`, to.startBinding?.elementId === "t-1" && isAt(to, "start", port(now, "bottom"), 0.5));
  check(`and the other one is led round the cylinder: ${wayOf(other)}`, isAt(other, "start", port(now, "bottom"), 0.5) && !runsThrough(other, now));
};

/**
 * A shape of several parts whose end of an arrow lies just half way between the part that holds it and the other thing. Excalidraw
 * finds no way for an end there, and fails with each move: only the parts that it had moved by then would go along.
 */
const halfWay: Scenario = async ({ open, check }) => {
  // Beside or below the box at (500, 420), and by how much each is moved across to that.
  const [below, beside]: [Spot, Spot] = [[130, 0], [0, -130]];
  const boards = [
    ["cylinder", [480, 160], "bottom", "end", below], ["cylinder", [480, 160], "bottom", "start", below], ["datastore", [480, 160], "bottom", "end", below],
    ["user", [510, 280], "bottom", "start", below], ["parallel", [287, 425], "right", "end", beside], ["parallel", [633, 425], "left", "start", beside],
  ] as const;
  const failed: string[] = [];
  const hear = (e: ErrorEvent) => void failed.push(e.message);
  window.addEventListener("error", hear);
  try {
    for (const [shape, [x, y], side, end, across] of boards) {
      const kind = palette(shape);
      const parts = (b: Bench) => live(b).filter((e) => e.id.startsWith(kind.parts));
      const line = ({ x, y, width, height }: Place): Spot => (shape === "user" ? [x + width / 2 + 9, y + height] : shape === "parallel" ? [x + 20, y] : [x, y + 100]);
      /** The shape so far off that place, with its arrow, and nothing selected. */
      const begin = async ([dx, dy]: Spot = [0, 0]) => {
        const b = await open(stored([...kind.make(x + dx, y + dy), box("s", 500, 420), box("u", 860, 600)]));
        const [first] = parts(b);
        const other = side === "bottom" ? "top" : side === "right" ? "left" : "right";
        if (end === "start") b.bob.link(first!.id, side, "s", [...middle(the(b, "s"))]);
        else b.bob.link("s", other, first!.id, [...middle(outline(b, kind))]);
        await b.hand.quiet();
        await b.hand.key("Escape");
        await b.hand.click([300, 640]);
        return b;
      };
      const moves = async (b: Bench, how: string, by: Spot | null, doing: () => unknown) => {
        const what = `${shape}, ${side}, by its ${end}, ${how}`;
        const was = parts(b);
        const at = was.map((e): Spot => [e.x, e.y]);
        failed.length = 0;
        await doing();
        await b.hand.quiet();
        const went = new Set(parts(b).map((e, n) => `${round(e.x - at[n]![0])},${round(e.y - at[n]![1])}`));
        const [arrow, all] = [arrows(b)[0], outline(b, kind)];
        check(`${what}: every part goes by ${[...went].join(" and ")}, ${failed.length} failed`, went.size === 1 && !went.has("0,0") && (!by || went.has(by.join())) && failed.length === 0);
        check(`${what}: and the arrow with it: ${arrow && wayOf(arrow)}`, arrow !== undefined && isAt(arrow, end, port(all, side), 0.5) && !runsThrough(arrow, all) && !runsThrough(arrow, the(b, "s")));
      };
      const pull = (b: Bench, [dx, dy]: Spot) => {
        const from = line(outline(b, kind));
        return b.hand.drag(from, [from[0] + dx, from[1] + dy]);
      };
      {
        const b = await begin();
        const before = picture(b);
        await moves(b, "straight across", across, () => pull(b, across));
        await b.hand.undo();
        check(`${shape}, ${side}, by its ${end}: undone`, picture(b) === before);
        await b.hand.click(line(outline(b, kind)));
        const [dx, dy] = across;
        await moves(b, "with an arrow key", [Math.sign(dx) * 5, Math.sign(dy) * 5], () => b.hand.key(dx ? "ArrowRight" : "ArrowUp", { shiftKey: true }));
        await b.hand.click([860, 620], { shiftKey: true });
        await moves(b, "lined up", null, () => b.bob.align(dx ? "right" : "bottom"));
      }
      {
        const [outX, outY] = SIDES[side];
        const off: Spot = [across[0] / 2 - outX * 30, across[1] / 2 - outY * 30];
        const b = await begin(off);
        await moves(b, "aslant to there", [-off[0], -off[1]], () => pull(b, [-off[0], -off[1]]));
        // As boards were stored before: at whole pixels.
        const scene = JSON.parse(b.snapshot().scene) as { elements: El[] };
        for (const e of scene.elements) {
          const held = e.type === "arrow" && (end === "start" ? e.startBinding : e.endBinding);
          const part = held && the(b, held.elementId);
          if (held && part) held.fixedPoint = [Math.round(held.fixedPoint![0]! * part.width) / part.width, Math.round(held.fixedPoint![1]! * part.height) / part.height];
        }
        const old = await open(JSON.stringify(scene));
        check(`${shape}, ${side}, by its ${end}: a board from before opens with nothing to save, ${old.changes()}`, old.changes() === 0);
        await moves(old, "straight across on that board", across, () => pull(old, across));
      }
    }
  } finally {
    window.removeEventListener("error", hear);
  }
};

/**
 * The same wherever such an end may lie: on a shape that was stretched, on one that is turned, at places between two pixels, at the
 * end of an arrow that a hand drew, and on the thing that stays. And what a move is beside that: it ends with the release, it is one
 * step, and it leaves every end of an arrow at the place on its thing that it had.
 */
const anyPlace: Scenario = async ({ open, check }) => {
  const [cylinder, process] = [palette("cylinder"), palette("process")];
  const parts = (b: Bench) => live(b).filter((e) => e.id.startsWith("t-"));
  const shares = (b: Bench) => JSON.stringify(arrows(b).map((e) => [e.startBinding?.fixedPoint, e.endBinding?.fixedPoint]));
  /** How far the lines of the arrows end from those places at most, away from the thing. Along its side Excalidraw may be a hundredth off. */
  const astray = (all: readonly El[]) =>
    Math.max(...all.filter((e) => e.type === "arrow").flatMap((e) => (["start", "end"] as const).map((end) => {
      const held = end === "start" ? e.startBinding : e.endBinding;
      const on = all.find((each) => each.id === held?.elementId)!;
      const [at, [across, down]] = [turnedBack(on, tip(e, end)), held!.fixedPoint as Spot];
      return across < 0 || across > 1 ? Math.abs(at.x - on.x - across * on.width) : Math.abs(at.y - on.y - down * on.height);
    })));
  const failed: string[] = [];
  const hear = (e: ErrorEvent) => void failed.push(e.message);

  type Case = { shape: Skeleton[]; side: Side; box: Spot; from: Spot; to: Spot; stored?: (all: El[]) => void; isByHand?: true; within?: number };
  /** The board with an arrow from a side of the shape to the box, changed as it is stored, and nothing selected. */
  const begin = async ({ shape, side, box: at, stored: change, isByHand }: Case) => {
    const b = await open(stored([...shape, box("s", ...at)]));
    if (isByHand) {
      const { x, y, width } = outline(b, process);
      b.editor.setActiveTool({ type: "arrow" });
      await b.hand.drag([x + width / 2, y - 3], [at[0] + 40, at[1] - 3]);
    } else b.bob.link(parts(b)[0]!.id, side, "s", [...middle(the(b, "s"))]);
    await b.hand.quiet();
    const scene = JSON.parse(b.snapshot().scene) as { elements: El[] };
    change?.(scene.elements);
    const now = await open(JSON.stringify(scene));
    await now.hand.click([300, 660]);
    return now;
  };
  /**
   * Does something that moves the shape, and looks whether all of it went the same way, and what became of the rest. `within`: how far
   * off an undo draws an arrow. Excalidraw leaves an end there that is nearer than OFF, which it draws at OFF in a move.
   */
  const moves = async (b: Bench, what: string, by: Spot, doing: () => unknown, within = 0) => {
    const [before, held, changes] = [picture(b), shares(b), b.changes()];
    const [was, starts] = [parts(b).map((e): Spot => [e.x, e.y]), arrows(b).map((e): Spot => [e.x, e.y])];
    const gone = () => [...new Set(parts(b).map((e, n) => `${round(e.x - was[n]![0])},${round(e.y - was[n]![1])}`))].join(" and ");
    failed.length = 0;
    await doing();
    await b.hand.quiet();
    check(`${what}: every part goes by ${gone()}, not ${by}, ${failed.length} failed`, gone() === by.join() && failed.length === 0);
    await b.hand.hover([700, 90]);
    await b.hand.quiet();
    check(`${what}: with the release it has ended, and nothing goes on with the pointer: ${gone()}`, b.editor.getAppState().cursorButton === "up" && gone() === by.join());
    check(`${what}: the ends are where they were on their things, ${shares(b)}, not ${held}`, shares(b) === held);
    // On a shape that has shrunk they are nearer than OFF, and are drawn at OFF.
    check(`${what}: and the line of the arrow goes to there, ${astray(live(b))} off`, what.startsWith("shrunk") || astray(live(b)) < 1e-6);
    check(`${what}: something to save, ${b.changes() - changes}`, b.changes() > changes);
    await b.hand.undo();
    check(`${what}: one undo takes it back, ${gone()}`, (within ? gone() === "0,0" && arrows(b).every((e, n) => isAt(e, "start", starts[n]!, within)) : picture(b) === before) && shares(b) === held);
    await b.hand.redo();
    check(`${what}: one redo brings it again, ${gone()}`, gone() === by.join() && shares(b) === held);
    await b.hand.undo();
  };

  /** As Excalidraw stretches a shape by its lower right corner. */
  const stretched = (all: Skeleton[], by: number): Skeleton[] => {
    const [{ x: left, y: top }] = all as [Skeleton];
    return all.map((e) => ({
      ...e, x: left + (e.x - left) * by, y: top + (e.y - top) * by, width: e.width! * by, height: e.height! * by, ...("points" in e && { points: (e.points as Spot[]).map(([x, y]) => [x * by, y * by]) }),
    }));
  };
  /** The end keeps its share of what holds it, so it is 5 times the scale off the whole. */
  const startsAt = (...fixedPoint: Spot) => (all: El[]) => {
    for (const e of all) if (e.type === "arrow") e.startBinding = { ...e.startBinding!, fixedPoint };
  };
  const cylinderBy = (by: number): Case => ({
    shape: stretched(cylinder.make(480, 60), by), side: "bottom", box: [100, 60 + 260 * by], from: [480, 60 + 60 * by], to: [420, 60 + 60 * by], stored: startsAt(0.5001, 145 / 30),
  });
  /** A quarter of a turn round the middle of the whole. */
  const turned = (all: Skeleton[], [mx, my]: Spot): Skeleton[] => all.map((e) => {
    const [across, down] = [e.x + e.width! / 2 - mx, e.y + e.height! / 2 - my];
    return { ...e, x: mx - down - e.width! / 2, y: my + across - e.height! / 2, angle: Math.PI / 2 } as Skeleton;
  });
  const lower = (all: El[]) => {
    for (const e of all) e.y += 0.25;
  };
  const low = { shape: process.make(240, 230), side: "top", box: [300, 320], from: [240, 250] } as const;
  const CASES: Readonly<Record<string, Case>> = {
    "shrunk to half of it": cylinderBy(0.5),
    "half as large again": cylinderBy(1.5),
    "twice as large": cylinderBy(2),
    "shrunk to half of it, 10 above the box": { ...low, shape: stretched(process.make(240, 270), 0.5), from: [240, 280], to: [300, 280], stored: startsAt(0.5001, -5 / 80), within: 2.6 },
    "at a quarter of a pixel": { shape: cylinder.make(280, 60), side: "bottom", box: [300, 320], from: [280, 160.25], to: [380, 160.25], stored: lower },
    "10 above the box, by 17": { ...low, to: [257, 250] },
    "10 above the box, by 20": { ...low, to: [260, 250] },
    "10 above the box, drawn by hand": { ...low, to: [260, 250], isByHand: true },
    "turned, 10 above the box": { shape: turned(process.make(240, 190), [320, 230]), side: "top", box: [300, 320], from: [280, 190], to: [300, 190] },
  };

  window.addEventListener("error", hear);
  try {
    for (const [what, each] of Object.entries(CASES)) {
      const b = await begin(each);
      check(`${what}: one arrow, held at both ends`, arrows(b).length === 1 && Boolean(arrows(b)[0]!.startBinding && arrows(b)[0]!.endBinding));
      await moves(b, what, [each.to[0] - each.from[0], each.to[1] - each.from[1]], () => b.hand.drag(each.from, each.to), each.within);
    }
    {
      const b = await begin({ ...low, to: [240, 250] });
      const [held, changes] = [shares(b), b.changes()];
      await b.hand.click([240, 250]);
      check(`a press without a move is nothing to save, ${b.changes() - changes}, and leaves the ends`, b.changes() === changes && shares(b) === held);
      await moves(b, "10 above the box, with the arrow keys", [30, 0], async () => {
        await b.hand.hold("ArrowRight", { shiftKey: true }, 6);
        await b.hand.letUp("ArrowRight");
      });
      for (let n = 0; n < 6; n++) await b.hand.drag([240 + (n % 2) * 20, 250], [240 + ((n + 1) % 2) * 20, 250]);
      check(`dragged there and back three times, the ends are where they were: ${shares(b)}, ${failed.length} failed`, shares(b) === held && parts(b)[0]!.x === 240 && failed.length === 0);
      failed.length = 0;
      await b.hand.drag([240, 250], [260, 250], { altKey: true });
      check(`a copy made with Alt leaves the ends too: ${shares(b)}, ${failed.length} failed`, shares(b) === held && parts(b).length === 3 && live(b).filter((e) => e.type === "rectangle").length === 3 && failed.length === 0);
    }
    // A drag that ends in another way than with its release, and a board that is stored in the middle of one.
    const send = (type: string, more: PointerEventInit = {}) =>
      document.querySelector("canvas.interactive")!.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, view: window, pointerId: 1, isPrimary: true, pointerType: "mouse", clientX: 640, clientY: 400, ...more }));
    const finger = { pointerId: 2, isPrimary: false, pointerType: "touch", buttons: 1 };
    const kept = (b: Bench) => {
      const { elements } = JSON.parse(b.snapshot().scene) as { elements: El[] };
      const xs = elements.filter((e) => e.id.startsWith("t-")).map(({ x }) => x);
      return { off: astray(elements), ends: JSON.stringify(elements.filter((e) => e.type === "arrow").map((e) => [e.startBinding?.fixedPoint, e.endBinding?.fixedPoint])), by: [...new Set(parts(b).map((e, n) => round(xs[n]! - e.x)))].join() };
    };
    const ENDINGS: Readonly<Record<string, (b: Bench) => unknown>> = {
      "Escape, and the release": async (b) => {
        await b.hand.key("Escape");
        await b.hand.moveOn([260, 250]);
        send("pointerup");
      },
      "another window, and the release": async (b) => {
        window.dispatchEvent(new Event("blur"));
        await b.hand.moveOn([260, 250]);
        send("pointerup");
      },
      "no release, and the next press": async (b) => {
        window.dispatchEvent(new Event("blur"));
        await b.hand.click([300, 660]);
      },
      "a break by the system, and the next press": async (b) => {
        send("pointercancel");
        await b.hand.click([300, 660]);
      },
      "a second finger, both releases and the next press": async (b) => {
        send("pointerdown", finger);
        await b.hand.moveOn([260, 250]);
        send("pointerup", { ...finger, buttons: 0 });
        send("pointerup");
        await b.hand.click([300, 660]);
      },
      "another tool, and the release": async (b) => {
        b.editor.setActiveTool({ type: "hand" });
        await b.hand.moveOn([260, 250]);
        send("pointerup");
      },
    };
    // There is no such finger for the browser.
    const { setPointerCapture } = Element.prototype;
    Element.prototype.setPointerCapture = () => {};
    for (const [what, ending] of Object.entries(ENDINGS)) {
      const b = await begin({ ...low, to: [240, 250] });
      const held = shares(b);
      failed.length = 0;
      await b.hand.grab([240, 250], [260, 250]);
      await b.hand.quiet();
      check(`a drag that ends with ${what}: in the middle of it the ends lie further off, ${shares(b)}`, shares(b) !== held && parts(b)[0]!.x === 260);
      check(`a drag that ends with ${what}: stored in the middle of it they lie where they were, ${kept(b).ends}, and the line ${kept(b).off} off`, kept(b).ends === held && kept(b).off < 1e-6 && kept(b).by === "0");
      await ending(b);
      await b.hand.quiet();
      const went = [...new Set(parts(b).map((e, n) => round(e.x - [240, 256, 384][n]!)))];
      check(`a drag that ends with ${what}: every part goes by ${went.join(" and ")}, and the ends are where they were, ${shares(b)}, ${failed.length} failed`, went.length === 1 && shares(b) === held && kept(b).ends === held && b.editor.getAppState().cursorButton === "up" && failed.length === 0);
    }
    Element.prototype.setPointerCapture = setPointerCapture;
    {
      const b = await begin({ ...low, to: [240, 250] });
      const held = shares(b);
      await b.hand.grab([240, 250], [260, 250]);
      await b.hand.quiet();
      await open(stored([]));
      const { ends } = kept(b);
      check(`a board that is closed in the middle of a drag has them where they were: ${ends}`, ends === held);
    }
    {
      // What puts the ends back can fail as well.
      const b = await begin({ ...low, to: [240, 250] });
      const held = shares(b);
      const { warn } = console;
      const arrow = arrows(b)[0]!;
      let [points, isArmed] = [arrow.points, true];
      Object.defineProperty(arrow, "points", {
        configurable: true,
        enumerable: true,
        get() {
          if (isArmed && new Error().stack?.includes("tightened")) throw new Error("This rule throws.");
          return points;
        },
        set(now) {
          points = now;
        },
      });
      console.warn = () => {};
      try {
        await b.hand.grab([240, 250], [260, 250]);
        await b.hand.quiet();
        const saved = (() => {
          try {
            return kept(b).by;
          } catch (e) {
            return String(e);
          }
        })();
        check(`while the way back of an end fails the drawing is stored all the same, with the shape where it is: ${saved}`, saved === "0");
        send("pointerup");
        await b.hand.quiet();
        check(`and after the release the canvas ${document.querySelector("canvas.interactive") ? "stays" : "is gone"}`, document.querySelector("canvas.interactive") !== null);
      } finally {
        [console.warn, isArmed] = [warn, false];
      }
      await b.hand.click([300, 660]);
      check(`when it works again the ends come back: ${shares(b)}, not ${held}`, shares(b) === held && kept(b).ends === held);
    }
    {
      // Two ends on things of one size, one of them nearer than OFF, while something else moves.
      const c = await open(stored([box("q", 100, 60), box("r", 300, 60), box("s", 100, 320), box("t", 300, 320), box("free", 600, 200)]));
      for (const [from, to] of [["q", "s"], ["r", "t"]] as const) c.bob.link(from, "bottom", to, [...middle(the(c, to))]);
      await c.hand.quiet();
      const scene = JSON.parse(c.snapshot().scene) as { elements: El[] };
      const near = scene.elements.find((e) => e.type === "arrow" && e.startBinding?.elementId === "q")!;
      near.startBinding = { ...near.startBinding!, fixedPoint: [near.startBinding!.fixedPoint![0]!, 1 + OFF / 2 / 60] };
      const b = await open(JSON.stringify(scene));
      const held = shares(b);
      await b.hand.drag([600, 230], [640, 230]);
      check(`an end that is nearer than ${OFF} and one at ${OFF} each keep their place while something else is dragged: ${shares(b)}, not ${held}`, shares(b) === held);
      await b.hand.key("a", { metaKey: true });
      await b.hand.drag([100, 90], [120, 100], { altKey: true });
      const now = arrows(b).map((e) => JSON.stringify([e.startBinding?.fixedPoint, e.endBinding?.fixedPoint]));
      const [one, two] = (JSON.parse(held) as unknown[]).map((e) => JSON.stringify(e));
      check(`and so does each of their copies: ${now.join(" ")}`, now.length === 4 && [one, two].every((e) => now.filter((each) => each === e).length === 2));
    }
    // Excalidraw mirrors the ends of an arrow that is flipped too.
    const FLIPS = { "with Shift+H": "H", "with Shift+H, all together": "H", "with Shift+V, all together": "V", "in the menu": "", "in the menu, all together": "" };
    for (const [way, key] of Object.entries(FLIPS)) {
      const isAll = way.includes("all");
      const b = await begin({ shape: cylinder.make(280, 60), side: "bottom", box: [300, 320], from: [280, 160], to: [280, 160] });
      await (isAll ? b.hand.key("a", { metaKey: true }) : b.hand.click([280, 160]));
      const flip = async () => {
        if (!key) {
          await b.hand.rightClick([280, 160]);
          document.querySelector<HTMLElement>('.context-menu [data-testid="flipHorizontal"]')!.click();
        } else await b.hand.key(key, { shiftKey: true });
        await b.hand.quiet();
      };
      const [before, held] = [picture(b), shares(b)];
      const other = (share: number, isIt: boolean) => (isIt && isAll ? 1 - share : share);
      const wanted = JSON.stringify((JSON.parse(held) as Spot[][]).map((ends) => ends.map(([across, down]) => [other(across, key !== "V"), other(down, key === "V")])));
      const boxes = (at: (box: Omit<Box, "id">) => Spot) => parts(b).map(boxOf).map((e) => [...at(e), e.width, e.height].map(Math.round).join()).sort().join(" ");
      const mirrored = boxes(({ x, y, width, height }) => (key === "V" ? [x, 440 - y - height] : [680 - x - width, y]));
      const places = () => boxes(({ x, y }) => [x, y]);
      failed.length = 0;
      await flip();
      check(`flipped ${way}: ${places()}, not ${mirrored}, ${failed.length} failed`, places() === mirrored && failed.length === 0);
      check(`flipped ${way}: the ends are as far off as they were: ${shares(b)}, not ${wanted}`, shares(b) === wanted);
      const now = picture(b);
      await b.hand.undo();
      check(`flipped ${way}: one undo takes it back: ${shares(b)}, not ${held}`, picture(b) === before && shares(b) === held);
      await b.hand.redo();
      check(`flipped ${way}: one redo brings it again: ${shares(b)}`, picture(b) === now && shares(b) === wanted);
      for (let n = 0; n < 4; n++) await flip();
      check(`flipped ${way} five times: ${astray(live(b))} off, ${kept(b).ends}, not ${wanted}`, picture(b) === now && kept(b).ends === wanted);
    }
    {
      // Of an arrow alone Excalidraw only swaps the heads, and gives back copies.
      const b = await begin({ shape: cylinder.make(280, 60), side: "bottom", box: [300, 320], from: [280, 160], to: [280, 160] });
      const [before, held] = [picture(b), shares(b)];
      const { x, y, width, height } = arrows(b)[0]!;
      const on: Spot = [x + Math.min(width, 2) / 2, y + height / 4];
      const heads = () => arrows(b).map((e) => [e.startArrowhead, e.endArrowhead].join()).join();
      await b.hand.click(on);
      const had = heads();
      const found: string[] = [];
      for (let n = 0; n < 3; n++) {
        await b.hand.rightClick(on);
        document.querySelector<HTMLElement>('.context-menu [data-testid="flipHorizontal"]')!.click();
        await b.hand.quiet();
        found.push(shares(b));
      }
      check(`an arrow alone, flipped three times in the menu: ${had} is ${heads()}, and its ends are at ${found.join(" ")}, not ${held}`, heads() === had.split(",").reverse().join() && found.every((each) => each === held) && kept(b).ends === held);
      for (let n = 0; n < 3; n++) await b.hand.undo();
      check(`three undos take it back: ${shares(b)}`, picture(b) === before && shares(b) === held);
    }
    for (const [name, key] of [["Shift+H", "H"], ["Shift+V", "V"]] as const) {
      // With the button held on everything the ends are off already when the key comes.
      const b = await begin({ shape: cylinder.make(280, 60), side: "bottom", box: [300, 320], from: [280, 160], to: [280, 160] });
      await b.hand.key("a", { metaKey: true });
      const [before, held] = [picture(b), shares(b)];
      const boxes = (at: (box: Omit<Box, "id">) => Spot) => parts(b).map(boxOf).map((e) => [...at(e), e.width, e.height].map(Math.round).join()).sort().join(" ");
      const mirrored = boxes(({ x, y, width, height }) => (key === "V" ? [x, 440 - y - height] : [680 - x - width, y]));
      failed.length = 0;
      await b.hand.grab([280, 160], [280, 160], {}, 1);
      await b.hand.key(key, { shiftKey: true });
      send("pointerup", { ...b.hand.onScreen([280, 160]) });
      await b.hand.quiet();
      const places = boxes(({ x, y }) => [x, y]);
      check(`${name} with the button held on everything: ${places}, not ${mirrored}, ${failed.length} failed`, places === mirrored && failed.length === 0);
      check(`${name} with the button held: the ends are as far off as they were: ${shares(b)}, before ${held}`, (JSON.parse(shares(b)) as Spot[][]).flat(2).every((share) => (JSON.parse(held) as Spot[][]).flat(2).some((was) => share === was || share === 1 - was)));
      const now = shares(b);
      await b.hand.undo();
      check(`${name} with the button held: one undo takes it back: ${shares(b)}`, picture(b) === before && shares(b) === held);
      await b.hand.redo();
      check(`${name} with the button held: one redo brings it again, with the ends where they were: ${shares(b)}, not ${now}`, shares(b) === now);
    }
  } finally {
    window.removeEventListener("error", hear);
  }
};

/** What lies over the board where the pointer lets go, and the board that is moved while the line waits. */
const passing: Scenario = async ({ open, check }) => {
  const at = async (b: Bench, scrollX = 0, scrollY = 0) => {
    b.editor.updateScene({ appState: { scrollX, scrollY, zoom: { value: 1 as never } } });
    await b.hand.quiet();
  };
  {
    // The palette stands at the right.
    const right = document.querySelector(".workspace")!.getBoundingClientRect().width;
    const b = await open(stored([...piece("p", "cache", "Cache", 500, 260), ...piece("q", "queue", "Queue", right - 150, 260), ...piece("r", "worker", "Worker", 500, -90)]), true);
    await at(b);
    const before = picture(b);
    for (const [over, id, side] of [["the palette", "q-body", "right"], ["the header", "r-body", "top"]] as const) {
      const to = middle(the(b, id));
      const { clientX, clientY } = b.hand.onScreen(to);
      check(`${over} lies over a piece`, !document.elementFromPoint(clientX, clientY)?.closest(".canvas"));
      await reach(b, the(b, "p-body"), side, to, "by a drag", () => check(`over ${over} nothing is outlined`, isGoing() && !aimedAt()));
      check(`let go of over ${over}, nothing is made`, picture(b) === before && !isGoing() && arrows(b).length === 0);
    }
    // All events of a finger go to the button, also over the palette.
    await b.hand.hover(middle(the(b, "p-body")));
    const button = buttonAt("right");
    const [first, last] = [b.hand.onScreen(spotOf(b, button)), b.hand.onScreen(middle(the(b, "q-body")))];
    const touch = (type: string, { clientX, clientY }: typeof first) =>
      button.dispatchEvent(new PointerEvent(type, { clientX, clientY, bubbles: true, cancelable: true, composed: true, view: window, pointerId: 10, isPrimary: true, pointerType: "touch", button: type === "pointermove" ? -1 : 0, buttons: type === "pointerup" ? 0 : 1 }));
    touch("pointerdown", first);
    for (const share of [0.5, 1]) {
      touch("pointermove", { ...first, clientX: first.clientX + share * (last.clientX - first.clientX), clientY: first.clientY + share * (last.clientY - first.clientY) });
      await b.hand.quiet();
    }
    check("a finger over the palette: nothing is outlined", isGoing() && !aimedAt());
    touch("pointerup", last);
    await b.hand.quiet();
    check("let go of there, nothing is made", picture(b) === before && !isGoing() && arrows(b).length === 0);
  }
  const b = await open(stored([...piece("p", "cache", "Cache", 300, 200), ...piece("q", "queue", "Queue", 620, 200)]));
  await at(b);
  const before = picture(b);
  const q = middle(the(b, "q-body"));
  /** With a mouse, on the screen: the board moves under it. */
  const pan = async (button: 0 | 1, from: Spot = q) => {
    const { clientX, clientY } = b.hand.onScreen(from);
    const send = (type: string, by: number, buttons: number) =>
      document.elementFromPoint(clientX + by, clientY + by / 2)?.dispatchEvent(new PointerEvent(type, { clientX: clientX + by, clientY: clientY + by / 2, bubbles: true, cancelable: true, composed: true, view: window, pointerId: 1, isPrimary: true, pointerType: "mouse", button: type === "pointermove" ? -1 : button, buttons }));
    send("pointerdown", 0, button === 1 ? 4 : 1);
    for (const by of [20, 50, 80]) {
      send("pointermove", by, button === 1 ? 4 : 1);
      await b.hand.quiet();
    }
    send("pointerup", 80, 0);
    await b.hand.quiet();
  };
  const WAYS = [["Space and a drag", 0], ["the middle button", 1]] as const;
  for (const [what, button] of WAYS) {
    await at(b);
    await b.hand.hover(middle(the(b, "p-body")));
    const from = spotOf(b, buttonAt("right"));
    if (button === 0) await b.hand.hold(" ");
    await pan(button, from);
    if (button === 0) await b.hand.letUp(" ");
    const { scrollX, scrollY } = b.editor.getAppState();
    check(`${what} from a button: the board moves by ${round(scrollX)}, ${round(scrollY)}, and no line begins`, round(scrollX) === 80 && round(scrollY) === 40 && !isGoing() && picture(b) === before);
    await b.hand.key("Escape");
  }
  await at(b);
  await b.hand.hover(middle(the(b, "p-body")));
  await b.hand.click(spotOf(b, buttonAt("right")));
  for (const [what, button] of WAYS) {
    await at(b);
    if (button === 0) await b.hand.hold(" ");
    await pan(button);
    if (button === 0) await b.hand.letUp(" ");
    const { scrollX, scrollY } = b.editor.getAppState();
    check(`${what}: the board moves by ${round(scrollX)}, ${round(scrollY)}, and the line still waits`, round(scrollX) === 80 && round(scrollY) === 40 && isGoing() && picture(b) === before);
  }
  await b.hand.click(q);
  check("the next click chooses", arrows(b).length === 1 && arrows(b)[0]?.endBinding?.elementId === "q-body");
  await b.hand.undo();
  await at(b);
  await b.hand.hover(middle(the(b, "p-body")));
  await b.hand.click(spotOf(b, buttonAt("right")));
  await b.hand.key("h");
  await pan(0);
  check(`the hand tool ends the line and moves the board: ${round(b.editor.getAppState().scrollX)}`, !isGoing() && picture(b) === before && round(b.editor.getAppState().scrollX) === 80);
};

/** A finger has no pointer to show the buttons with, and two of them move the board. */
const finger: Scenario = async ({ open, check }) => {
  const work = document.querySelector<HTMLElement>(".work");
  if (!work) throw new Error("There is no canvas to make smaller.");
  // Excalidraw takes hold of every finger, and a browser knows none of the bench's.
  const { setPointerCapture } = Element.prototype;
  Element.prototype.setPointerCapture = () => {};
  for (const [layout, maxWidth] of [["a wide canvas", ""], ["a phone", "640px"]] as const) {
    work.style.maxWidth = maxWidth;
    try {
      const b = await open(stored([...piece("p", "cache", "Cache", 100, 200), ...piece("q", "queue", "Queue", 380, 330), box("s", 380, 160)]));
      b.editor.updateScene({ appState: { scrollX: 20, scrollY: 20, zoom: { value: 1 as never } } });
      await b.hand.quiet();
      const { step } = stepping(b, check);
      const [p, q, s] = [the(b, "p-body"), the(b, "q-body"), the(b, "s")];
      const touch = (type: "pointerdown" | "pointermove" | "pointerup", at: Spot, pointerId = 10, on = document.elementFromPoint(b.hand.onScreen(at).clientX, b.hand.onScreen(at).clientY)) => {
        on?.dispatchEvent(new PointerEvent(type, { ...b.hand.onScreen(at), bubbles: true, cancelable: true, composed: true, view: window, pointerId, isPrimary: pointerId === 10, pointerType: "touch", button: type === "pointermove" ? -1 : 0, buttons: type === "pointerup" ? 0 : 1 }));
        return on;
      };
      const tap = async (at: Spot) => {
        const on = touch("pointerdown", at);
        await b.hand.quiet();
        // A finger that has taken hold of something keeps it, wherever it goes.
        touch("pointerup", at, 10, on);
        await b.hand.quiet();
      };
      await tap(middle(p));
      check(`${layout}: a tap on a piece selects it, and it has its buttons: ${sidesShown()}`, "p-body" in b.editor.getAppState().selectedElementIds && sidesShown() === EVERY.join(" "));
      await step(`${layout}: tap a button, and tap a piece`, async () => {
        await tap(spotOf(b, buttonAt("right")));
        check(`${layout}: the line waits for the next tap`, isGoing());
        await tap(middle(q));
      });
      const [arrow] = arrows(b);
      check(`${layout}: they are joined`, arrow?.startBinding?.elementId === "p-body" && arrow.endBinding?.elementId === "q-body" && isAt(arrow, "start", port(p, "right")));
      await b.hand.undo();
      await tap(middle(p));
      await step(`${layout}: drag from a button with a finger`, async () => {
        const on = touch("pointerdown", spotOf(b, buttonAt("right")));
        for (const share of [0.3, 0.6, 1]) touch("pointermove", [p.x + p.width + share * (q.x + q.width / 2 - p.x - p.width), middle(p)[1] + share * (middle(q)[1] - middle(p)[1])], 10, on);
        await b.hand.quiet();
        check(`${layout}: what it would go to is outlined`, isGoing() && aimedAt() !== null && on?.isConnected === true);
        touch("pointerup", middle(q), 10, on);
      });
      check(`${layout}: they are joined again`, arrows(b).length === 1 && arrows(b)[0]?.endBinding?.elementId === "q-body");
      await b.hand.undo();

      await tap(middle(p));
      await tap(spotOf(b, buttonAt("right")));
      const zoom = () => b.editor.getAppState().zoom.value;
      const before = [zoom(), picture(b)] as const;
      const [one, two]: [Spot, Spot] = [[250, 300], [330, 300]];
      const [first, second] = [b.hand.onScreen(one), b.hand.onScreen(two)];
      const on = document.elementFromPoint(first.clientX, first.clientY)!;
      const at = (type: string, target: Element, { clientX, clientY }: { clientX: number; clientY: number }, pointerId: number) =>
        target.dispatchEvent(new PointerEvent(type, { clientX, clientY, bubbles: true, cancelable: true, composed: true, view: window, pointerId, isPrimary: pointerId === 10, pointerType: "touch", button: type === "pointermove" ? -1 : 0, buttons: type === "pointerup" ? 0 : 1 }));
      at("pointerdown", on, first, 10);
      at("pointerdown", document.elementFromPoint(second.clientX, second.clientY)!, second, 11);
      await b.hand.quiet();
      for (const by of [20, 40, 60]) {
        at("pointermove", on, { ...first, clientX: first.clientX - by }, 10);
        at("pointermove", on, { ...second, clientX: second.clientX + by }, 11);
        await b.hand.quiet();
      }
      at("pointerup", on, { ...first, clientX: first.clientX - 60 }, 10);
      at("pointerup", on, { ...second, clientX: second.clientX + 60 }, 11);
      await b.hand.quiet();
      check(`${layout}: two fingers zoom from ${before[0]} to ${round(zoom())}, and the line still waits`, zoom() > before[0] * 1.2 && isGoing() && picture(b) === before[1]);
      b.editor.updateScene({ appState: { scrollX: 20, scrollY: 20, zoom: { value: 1 as never } } });
      await b.hand.quiet();
      await step(`${layout}: and the next tap chooses`, () => tap(middle(q)));
      check(`${layout}: joined after two fingers moved the board`, arrows(b).length === 1 && arrows(b)[0]?.endBinding?.elementId === "q-body");
      await b.hand.undo();

      await tap([s.x, s.y + 20]);
      const top = s.y - spotOf(b, buttonAt("top"))[1];
      check(`${layout}: for a finger the handle that turns a box is larger, and the button lies beyond: ${round(top)}`, top >= 46);
      if (!maxWidth) continue;
      const room = document.querySelector(".canvas")!.getBoundingClientRect();
      const bar = document.querySelector(".App-bottom-bar")?.getBoundingClientRect();
      check(`${layout}: Excalidraw's own bar is there and whole`, bar !== undefined && bar.bottom <= room.bottom + 1);
    } finally {
      work.style.maxWidth = "";
    }
  }
  Element.prototype.setPointerCapture = setPointerCapture;
};

export const reaching: Readonly<Record<string, Scenario>> = {
  "reach shows": shows,
  "reach joins": joins,
  "reach close": close,
  "reach between": between,
  "reach nothing": nothing,
  "reach round": round_,
  "reach held": held,
  "reach finger": finger,
  "reach beside": beside,
  "reach near": near,
  "reach half": halfWay,
  "reach any": anyPlace,
  "reach passing": passing,
};
