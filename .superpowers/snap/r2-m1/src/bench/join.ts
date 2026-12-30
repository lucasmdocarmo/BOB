// What the palette, the style panel, the frame of a piece and the arrow buttons are to each other.
import type { El, Skeleton } from "../pieces/bob.ts";
import { at as paletteAt, hold } from "./dock.ts";
import { isAt, outline, palette, port, reach, runsThrough, wayOf } from "./reach.ts";
import { arrow, box, group, live, picture, piece, stepping, stored, the, type Bench, type Scenario } from "./scenarios.ts";

/** How far apart two courses of an arrow are at most. */
const apart = (one: El, two: El): number => {
  const points = (e: El) => (e.points ?? []).map(([x = 0, y = 0]) => [e.x + x, e.y + y] as const);
  const [a, b] = [points(one), points(two)];
  return a.length === b.length ? Math.max(...a.map(([x, y], n) => Math.hypot(x - b[n]![0], y - b[n]![1]))) : Infinity;
};
/** The same numbers every time, each from 0 to 1. */
const dice = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

const select = async (b: Bench, ...ids: string[]) => {
  b.editor.updateScene({ appState: { selectedElementIds: Object.fromEntries(ids.map((id) => [id, true as const])), selectedGroupIds: {} } });
  await b.hand.quiet(20);
};

/** Where the two ends of a straight arrow go when BOB brings the things at them near each other: Excalidraw itself is asked. */
const aiming: Scenario = async ({ open, check }) => {
  const roll = dice(20261223);
  const one = <T,>(of: readonly T[]): T => of[Math.floor(roll() * of.length)]!;
  const KINDS = ["rectangle", "ellipse", "diamond"] as const;
  const pairs = Array.from({ length: 45 }, (_, n) => {
    const [x, y] = [(n % 9) * 900, Math.floor(n / 9) * 500];
    const size = () => ({ width: 60 + Math.round(roll() * 80), height: 40 + Math.round(roll() * 60) });
    const [first, second] = [size(), size()];
    // The three with themselves and each other in turn, from lying on each other to 40 apart.
    const [from, to] = [KINDS[n % 3]!, KINDS[Math.floor(n / 3) % 3]!];
    const gap = one([-20, -4, 2, 6, 12, 40]);
    const focus = [one([0, 0, 0.3, -0.5]), one([0, 0, 0.3, -0.5])] as const;
    return { n, from, to, gap, focus, a: { ...box(`a${n}`, x, y), type: from, ...first }, b: { ...box(`b${n}`, x + 500, y + first.height + gap), type: to, ...second } };
  });
  const scene = JSON.parse(stored(pairs.flatMap(({ a, b }) => [a, b] as Skeleton[]))) as { elements: El[] };
  const plain = JSON.parse(stored([{ ...arrow("line", piece("p", "cache", "Cache", 0, 0), piece("q", "queue", "Queue", 320, 0)), elbowed: false, start: undefined, end: undefined } as Skeleton])) as { elements: El[] };
  const line = plain.elements.find((e) => e.id === "line")!;
  for (const { n, a, b, focus } of pairs) {
    const [from, to] = [[a.x + a.width + 5, a.y + a.height / 2], [b.x - 5, b.y + b.height / 2]] as [[number, number], [number, number]];
    const held = (elementId: string, at: number) => ({ elementId, focus: at, gap: 5 });
    scene.elements.push({ ...line, id: `line${n}`, x: from[0], y: from[1], width: Math.abs(to[0] - from[0]), height: Math.abs(to[1] - from[1]), points: [[0, 0], [to[0] - from[0], to[1] - from[1]]], startBinding: held(`a${n}`, focus[0]), endBinding: held(`b${n}`, focus[1]) } as El);
    for (const e of scene.elements) if (e.id === `a${n}` || e.id === `b${n}`) (e as { boundElements: unknown }).boundElements = [{ id: `line${n}`, type: "arrow" }];
  }
  const b = await open(JSON.stringify(scene));
  const off: { what: string; by: number }[] = [];
  for (const { n, from, to, gap, focus } of pairs) {
    await select(b, `a${n}`, `b${n}`);
    b.bob.align("left");
    await b.hand.quiet(20);
    const mine = structuredClone(the(b, `line${n}`));
    let by = the(b, `b${n}`).x === the(b, `a${n}`).x ? 0 : Infinity;
    for (const id of [`b${n}`, `a${n}`]) {
      await select(b, id);
      await b.hand.key("ArrowRight");
      await b.hand.key("ArrowLeft");
      by = Math.max(by, apart(mine, the(b, `line${n}`)));
    }
    off.push({ what: `${from} over ${to}, ${gap} apart, aimed ${focus.join(" and ")}: ${by.toFixed(1)} off`, by });
  }
  const far = off.filter(({ by }) => by > 1.5);
  // One end can lie so near the outline of the other thing that a step to the side takes it in or out of it. Excalidraw has two
  // places for the arrow there, and goes to the other one with the step.
  check(`Excalidraw leaves ${off.length - far.length} of ${off.length} there, but not these: ${far.map(({ what }) => what).join("; ")}`, far.length <= 1 && live(b).length === 3 * pairs.length);
};

/** An arrow that a button made at a shape of several parts, when BOB itself moves what it is attached to. */
const levelling: Scenario = async ({ open, check }) => {
  const kind = palette("cylinder");
  const FACING = { right: "left", bottom: "left", top: "left", left: "left" } as const;
  for (const side of ["right", "bottom", "top", "left"] as const) {
    const b = await open(stored([...kind.make(420, 220), box("s", 760, 460), box("v", 200, 90)]));
    const { step } = stepping(b, check);
    const parts = live(b).filter((e) => e.id.startsWith("t-")).map((e) => e.id);
    await step(`${side}: draw it`, () => reach(b, outline(b, kind), side, [800, 490], "by a click"));
    const line = () => live(b).find((e) => e.type === "arrow")!;
    // The cylinder with the box at its arrow's end, and then with another, which the arrow does not know.
    for (const [ids, hows] of [[[...parts, "s"], ["top", "middle", "bottom"]], [[...parts, "v"], ["top", "left", "centre"]]] as const) {
      for (const how of hows) {
        const what = `${side}, ${how} with "${ids.at(-1)}"`;
        await select(b, ...ids);
        const [before, corrections] = [picture(b), b.corrections()];
        await step(what, () => b.bob.align(how));
        const [t, s, now] = [outline(b, kind), the(b, "s"), line()];
        const ends = isAt(now, "start", port(t, side)) && isAt(now, "end", port(s, FACING[side]));
        check(`${what}: at both sides and through neither: ${wayOf(now)}`, picture(b) !== before && ends && !runsThrough(now, t) && !runsThrough(now, s));
        check(`${what}: and nothing to put right after it: ${b.corrections() - corrections}`, b.corrections() === corrections);
        const after = picture(b);
        await step(`${what}: undo`, b.hand.undo);
        check(`${what}: one undo takes it back`, picture(b) === before);
        await step(`${what}: redo`, b.hand.redo);
        check(`${what}: one redo brings it again`, picture(b) === after);
        await b.hand.undo();
      }
    }
  }
  {
    // A group that is made larger, with an arrow to the cylinder.
    const b = await open(stored([...group("g", "plain", "Data", 0, 100, 100, 200, 160), ...kind.make(520, 160)]));
    const { step } = stepping(b, check);
    await step("from a group to the cylinder", () => reach(b, the(b, "g-group"), "right", [555, 220], "by a click"));
    for (const [width, height] of [[260, 300], [160, 130]] as const) {
      const [before, corrections] = [picture(b), b.corrections()];
      await step(`the group is ${width} by ${height}`, () => b.bob.resize("g", { x: 100, y: 100, width, height }));
      const [g, t, now] = [the(b, "g-group"), outline(b, kind), live(b).find((e) => e.type === "arrow")!];
      check(`${width} by ${height}: at both sides and through neither: ${wayOf(now)}, ${b.corrections() - corrections} corrections`, g.width === width && isAt(now, "start", port(g, "right")) && isAt(now, "end", port(t, "left")) && !runsThrough(now, t) && b.corrections() === corrections);
      await b.hand.undo();
      check(`${width} by ${height}: undone`, picture(b) === before);
    }
  }
  {
    // Just 10 beside each other Excalidraw finds no way when both ends are in one line.
    const small = (id: string, x: number, y: number): Skeleton => ({ ...box(id, x, y), width: 80, height: 60 });
    const b = await open(stored([small("a", 300, 200), small("c", 390, 330), small("d", 640, 235)]));
    const { step } = stepping(b, check);
    await step("from the bottom of one to the side of another", () => reach(b, the(b, "a"), "bottom", [391, 360], "by a click"));
    await select(b, "c", "d");
    const before = picture(b);
    await step("the other one goes up to where Excalidraw finds no way", () => b.bob.align("top"));
    const [a, c, now] = [the(b, "a"), the(b, "c"), live(b).find((e) => e.type === "arrow")!];
    check(`it lies there, and the arrow is between them: ${c.y}, ${wayOf(now)}`, c.y === 235 && isAt(now, "start", port(a, "bottom")) && isAt(now, "end", port(c, "left")));
    await b.hand.undo();
    check("and undone", picture(b) === before);
  }
};

type Run = Parameters<Scenario>[0];
const PLACE = "bob.palette.place";
type Rect = { left: number; top: number; right: number; bottom: number };
const seen = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].filter((e) => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 0);
const meet = (a: Rect, b: Rect) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
/** Places all over a box, on the screen: near its corners and in its middle. */
const spots = ({ left, top, right, bottom }: Rect) => [0.5, 0.03, 0.97].flatMap((x) => [0.5, 0.08, 0.92].map((y) => [left + (right - left) * x, top + (bottom - top) * y] as const));
/** What of this is not to be seen or pressed: off the canvas, or under something else. */
const lacking = (e: HTMLElement | undefined): string => {
  if (!e) return "is not there";
  const [box, canvas] = [e.getBoundingClientRect(), document.querySelector(".canvas")!.getBoundingClientRect()];
  if (box.left < canvas.left || box.right > canvas.right || box.top < canvas.top || box.bottom > canvas.bottom) return `is not whole on the canvas, ${Math.round(box.left - canvas.left)} to ${Math.round(box.right - canvas.left)}`;
  // Round corners are no part of it.
  const other = spots(box).map(([x, y]) => document.elementFromPoint(x, y)).find((met) => met && !e.contains(met) && !met.contains(e));
  if (other) return `lies under ${other.className || other.tagName}`;
  const beside = seen(".palette, .App-menu__left").find((each) => meet(each.getBoundingClientRect(), box));
  return beside ? `lies over ${beside.className}` : "";
};
/** The arrow buttons that lie where there is no drawing to be seen. */
const buried = () =>
  seen(".reach button").filter((button) => {
    const { left, top, right, bottom } = button.getBoundingClientRect();
    const [x, y] = [(left + right) / 2, (top + bottom) / 2];
    return [[x, y], [left + 1, y], [right - 1, y], [x, top + 1], [x, bottom - 1]].some(([px, py]) => !(document.elementsFromPoint(px!, py!).find((e) => !e.closest(".reach")) instanceof HTMLCanvasElement));
  });

/** The bar of an arrow, under what Excalidraw opens in the same place: its style panel as on a phone, the board's properties, and its eye dropper. */
const underWindows = async (open: Run["open"], check: Run["check"]) => {
  const FILL = "#ffc9c9";
  const line = { type: "arrow", id: "a", x: 300, y: 300, width: 120, height: 0, points: [[0, 0], [120, 0]], strokeColor: "#1e1e1e", roughness: 0 } as Skeleton;
  const b = await open(stored([{ ...box("s", 0, 0), width: 720, height: 600, backgroundColor: FILL, fillStyle: "solid" } as Skeleton, line]), false, true);
  const canvas = document.querySelector(".canvas")!.getBoundingClientRect();
  const isPhone = document.querySelector(".excalidraw--mobile") !== null;
  const bar = () => seen(".selection-bar")[0]!.getBoundingClientRect();
  const middle = ({ left, top, right, bottom }: Rect) => [(left + right) / 2, (top + bottom) / 2] as const;
  /** The board is moved until the bar has its middle there, or as near as it goes. */
  const barTo = async (x: number, y: number) => {
    const [[atX, atY], { scrollX, scrollY }] = [middle(bar()), b.editor.getAppState()];
    b.editor.updateScene({ appState: { scrollX: scrollX + x - atX, scrollY: scrollY + y - atY } });
    await b.hand.quiet(20);
  };
  await select(b, "a");
  await barTo(...middle(canvas));

  // In its layout for a phone Excalidraw has no eye dropper.
  if (!isPhone) {
    const [x, y] = middle(bar());
    const { scrollX, scrollY } = b.editor.getAppState();
    await b.hand.key("i");
    await b.hand.click([x - canvas.left - scrollX, y - canvas.top - scrollY]);
    check(`wide: the eye dropper takes the colour where the bar is: ${the(b, "a").backgroundColor}`, the(b, "a").backgroundColor === FILL);
  }

  const [name, selector] = isPhone ? ["the style panel", ".App-mobile-menu"] : ["the board's properties", ".exc-stats"];
  if (isPhone) b.editor.updateScene({ appState: { openMenu: "shape" } });
  else b.editor.updateScene({ appState: { stats: { open: true, panels: 3 } } });
  await b.hand.quiet(20);
  const at = seen(selector)[0]!.getBoundingClientRect();
  await barTo((at.left + at.right) / 2, at.top + 60);
  const under = document.elementsFromPoint(...middle(bar())).map((e) => (e.closest(selector) ? "it" : e.closest(".selection-bar") ? "bar" : "")).filter(Boolean);
  check(`${isPhone ? "as on a phone" : "wide"}: ${name} lies over the bar: ${[...new Set(under)].join(" over ")}`, [...new Set(under)].join() === "it,bar");
  if (!isPhone) return;

  // That panel stays open, but hidden, when a piece is selected: then nothing of Excalidraw's is over the bar.
  localStorage.setItem(PLACE, '{"dock":"free","x":0.4,"y":0.3}');
  const c = await open(stored(piece("p", "queue", "Queue", 300, 300)), true, true);
  c.editor.updateScene({ appState: { openMenu: "shape" } });
  await select(c, ...live(c).map((e) => e.id));
  const [free, p] = [seen(".palette")[0]!.getBoundingClientRect(), the(c, "p-body")];
  c.editor.updateScene({ appState: { scrollX: (free.left + free.right) / 2 - canvas.left - p.x - p.width / 2, scrollY: free.top - canvas.top + 140 - p.y } });
  await c.hand.quiet(20);
  const [over, isIt] = [bar(), (e: Element | null) => e?.closest(".selection-bar")];
  check(`as on a phone: the bar of a piece lies over the palette, also after that: panel ${document.querySelector(".App-mobile-menu") ? "open" : "closed"}`, document.querySelector(".App-mobile-menu") !== null && meet(free, over) && spots(over).every(([px, py]) => isIt(document.elementFromPoint(px, py))));
};

/** The style panel, the palette, and what BOB shows for the drawing, as the app opens: with both at the sides. */
const crowding: Scenario = async ({ open, check }) => {
  const work = document.querySelector<HTMLElement>(".work")!;
  const before = localStorage.getItem(PLACE);
  try {
    for (const [width, height, hasPalette] of [[1280, "", true], [1100, "", true], [900, "", true], [740, "", true], [700, "", true], [940, "460px", true], [700, "", false]] as const) {
      localStorage.setItem(PLACE, '{"dock":"right"}');
      Object.assign(work.style, { maxWidth: `${width}px`, maxHeight: height });
      const b = await open(stored([...group("g", "cloud", "A group with a longer name", 0, 0, 0, 420, 260), ...piece("p", "gcp-managed-kafka", "Orders and payments", 60, 80), ...piece("q", "queue", "Queue", 280, 80)]), hasPalette, true);
      const canvas = document.querySelector(".canvas")!.getBoundingClientRect();
      const isPhone = document.querySelector(".excalidraw--mobile") !== null;
      const what = `${Math.round(canvas.width)} by ${Math.round(canvas.height)}${isPhone ? ", as on a phone" : ""}${hasPalette ? "" : ", with the palette closed"}`;
      check(`${what}: the panel is ${seen(".App-menu__left").length ? "" : "not "}there, and the palette is ${hasPalette ? "" : "not "}`, seen(".palette").length === Number(hasPalette) && seen(".App-menu__left").length === (isPhone ? 0 : 1));
      const wrong: string[] = [];
      // The piece in the middle, at each side, under what stands there, and in the corners.
      const across = [30, 130, canvas.width / 2, canvas.width - 130, canvas.width - 30];
      const down = [80, canvas.height / 2, canvas.height - 90];
      let buttons = 0;
      for (const [n, x] of across.entries()) {
        for (const y of down) {
          const at = `the piece at ${Math.round(x)}, ${Math.round(y)}`;
          const p = the(b, "p-body");
          b.editor.updateScene({ appState: { scrollX: x - p.x - p.width / 2, scrollY: y - p.y - 24 } });
          await select(b, ...live(b).filter((e) => e.id.startsWith("p-")).map((e) => e.id));
          const note = (part: string, lack: string) => void (lack && wrong.push(`${at}: ${part} ${lack}`));
          note("the bar", lacking(seen(".selection-bar")[0]));
          buttons += seen(".reach button").length;
          note("an arrow button", buried().length ? `is under something: ${buried().map((e) => e.dataset.side).join(" ")}` : "");
          b.bob.name("p");
          await b.hand.quiet(20);
          note("the name field", lacking(seen(".name-field")[0]));
          await b.hand.key("Escape");
          if (n % 2) continue;
          // The group with all that it holds, as a press on it does.
          await select(b, ...live(b).map((e) => e.id));
          note("the group's bar", lacking(seen(".selection-bar")[0]));
          b.bob.erase();
          await b.hand.quiet(20);
          note("the question", lacking(seen(".ask-delete")[0]));
          for (const button of seen(".ask-delete button")) note(`"${button.textContent}"`, lacking(button));
          b.bob.answer("cancel");
          await b.hand.quiet(20);
        }
      }
      if (!isPhone) {
        // The style panel lies at 16 to 216 from the left.
        const title = () => document.querySelector(".palette .title")!.getBoundingClientRect();
        const isOnTop = () => spots(title()).every(([x, y]) => document.elementFromPoint(x, y)?.closest(".palette"));
        const over: string[] = [];
        for (const [left, top] of [[60, 200], [120, 90], [canvas.width / 2 - 88, 120], [70, 300], [canvas.width / 2 - 88, 120]] as const) {
          const held = hold(b);
          await held.to(left, top);
          const isAlong = paletteAt().left === Math.round(left) && isOnTop();
          await held.letGo();
          if (!isAlong || paletteAt().left !== Math.round(left) || !isOnTop()) over.push(`at ${Math.round(left)}, ${top} it is ${isOnTop() ? "" : "not "}on top`);
        }
        check(`${what}: the palette can be dragged over the panel, let go of there and dragged away: ${over.join("; ") || "always on top"}`, over.length === 0);
        // In the way of the piece it covers the buttons.
        const p = the(b, "p-body");
        b.editor.updateScene({ appState: { scrollX: canvas.width / 2 + 110 - p.x - p.width / 2, scrollY: 200 - p.y } });
        await select(b, "p-body", "p-icon", "p-caption");
        const [free, hidden] = [seen(".reach button").map((e) => e.dataset.side).join(" "), buried().length];
        const held = hold(b);
        await held.to(canvas.width / 2 - 300, 120);
        await held.letGo();
        const all = seen(".reach button").length;
        // Over the palette as well, but not over a menu of Excalidraw's.
        const isWhole = (selector: string) => {
          const e = seen(selector)[0];
          return e !== undefined && spots(e.getBoundingClientRect()).every(([x, y]) => e.contains(document.elementFromPoint(x, y)));
        };
        const hides = (selector: string) => meet(seen(".palette")[0]!.getBoundingClientRect(), seen(selector)[0]!.getBoundingClientRect());
        const under: string[] = [];
        /** Shown once to see where that is, and again with the palette there: a press on the palette ends some of it. */
        const covered = async (what: string, selector: string, show: () => unknown, hide: () => unknown) => {
          show();
          await b.hand.quiet(20);
          const { left, top } = seen(selector)[0]!.getBoundingClientRect();
          await hide();
          const held = hold(b);
          await held.to(Math.max(0, left - canvas.left - 20), Math.max(0, top - canvas.top - 60));
          await held.letGo();
          show();
          await b.hand.quiet(20);
          if (!hides(selector) || !isWhole(selector)) under.push(`${what}${hides(selector) ? "" : " (not at the same place)"}`);
          await hide();
        };
        await covered("the bar", ".selection-bar", () => {}, () => {});
        await covered("the name field", ".name-field", () => b.bob.name("p"), () => b.hand.key("Escape"));
        await select(b, ...live(b).map((e) => e.id));
        await covered("the question", ".ask-delete", () => b.bob.erase(), async () => {
          b.bob.answer("cancel");
          await b.hand.quiet(20);
        });
        check(`${what}: under a free palette lies ${under.join(", ") || "nothing of these"}`, under.length === 0);
        // Near the top edge the bar is below the piece, where the menu opens.
        const moved = async (left: number, top: number) => {
          const held = hold(b);
          await held.to(left, top);
          await held.letGo();
        };
        await moved(canvas.width / 2 - 300, 120);
        const { scrollX, scrollY } = b.editor.getAppState();
        b.editor.updateScene({ appState: { scrollY: 80 - p.y } });
        await select(b, "p-body", "p-icon", "p-caption");
        const bar = seen(".selection-bar")[0]!.getBoundingClientRect();
        await b.hand.rightClick([p.x + p.width / 2, p.y + 20]);
        const menu = seen(".context-menu")[0]?.getBoundingClientRect();
        check(`${what}: a menu of Excalidraw's lies over the bar`, menu !== undefined && isWhole(".context-menu") && meet(menu, bar));
        await b.hand.key("Escape");
        await moved(canvas.width / 2 - 88, 120);
        b.editor.updateScene({ appState: { scrollX, scrollY } });
        await select(b, "p-body", "p-icon", "p-caption");
        check(`${what}: beside a free palette the piece has its buttons where that is not: ${free}, and when it is moved away ${all}`, free !== "" && !/left/.test(free) && hidden === 0 && all === 4);
      }
      check(`${what}: ${wrong.length ? wrong.join("; ") : `all to be seen and pressed, with ${buttons} arrow buttons`}`, wrong.length === 0 && buttons > 20);
    }
    for (const width of [1100, 700]) {
      Object.assign(work.style, { maxWidth: `${width}px`, maxHeight: "" });
      await underWindows(open, check);
    }
  } finally {
    Object.assign(work.style, { maxWidth: "", maxHeight: "" });
    if (before === null) localStorage.removeItem(PLACE);
    else localStorage.setItem(PLACE, before);
  }
};

/** Whether every stretch of an arrow goes straight across or down. */
const isSquare = (e: El) => (e.points ?? []).slice(1).every(([x = 0, y = 0], n) => Math.min(Math.abs(x - e.points![n]![0]!), Math.abs(y - e.points![n]![1]!)) < 0.01);
/** How far an arrow is from where Excalidraw puts it when one of its things moves away and back. */
async function restless(b: Bench, id: string, ids: readonly string[]): Promise<number> {
  const was = the(b, id);
  await select(b, ...ids);
  for (const key of ["ArrowDown", "ArrowUp"]) await b.hand.key(key);
  const off = apart(was, the(b, id));
  for (let n = 0; n < 2; n++) await b.hand.undo();
  return off;
}

/** The type of an arrow, changed in the style panel. */
const retyping: Scenario = async ({ open, check }) => {
  const kind = palette("cylinder");
  const pick = async (b: Bench, type: "sharp" | "round" | "elbow") => {
    const radio = document.querySelector<HTMLInputElement>(`[data-testid="${type}-arrow"]`);
    if (!radio) throw new Error(`The panel has no "${type}".`);
    radio.click();
    await b.hand.quiet();
  };
  const small = (id: string, x: number, y: number, type = "rectangle"): Skeleton => ({ ...box(id, x, y), type, width: 80, height: 60 }) as Skeleton;
  const PAIRS: Readonly<Record<string, { make: () => Skeleton[]; from: (b: Bench) => El | ReturnType<typeof outline>; to: (b: Bench) => El | ReturnType<typeof outline>; moves: string[]; sides?: readonly ("right" | "bottom" | "top")[] }>> = {
    "two pieces": { make: () => [...piece("p", "cache", "Cache", 300, 160), ...piece("q", "queue", "Queue", 640, 330)], from: (b) => the(b, "p-body"), to: (b) => the(b, "q-body"), moves: ["q-body", "q-icon", "q-caption"] },
    // Not from the top of these: straight from there it runs through its own thing, and an undo has it leave by the near side.
    "a group and a circle": { make: () => [...group("g", "plain", "Data", 0, 280, 120, 180, 160), small("c", 660, 360, "ellipse")], from: (b) => the(b, "g-group"), to: (b) => the(b, "c"), moves: ["c"], sides: ["right", "bottom"] },
    "a box and a circle": { make: () => [{ ...box("g", 280, 120), width: 180, height: 160 } as Skeleton, small("c", 660, 360, "ellipse")], from: (b) => the(b, "g"), to: (b) => the(b, "c"), moves: ["c"], sides: ["right", "bottom"] },
    "a cylinder and a box": { make: () => [...kind.make(300, 160), small("s", 660, 400)], from: (b) => outline(b, kind), to: (b) => the(b, "s"), moves: ["s"], sides: ["right", "bottom"] },
  };
  for (const [name, { make, from, to, moves, sides = ["right", "bottom", "top"] as const }] of Object.entries(PAIRS)) {
    for (const pen of ["sharp", "round", "elbow"] as const) {
      for (const side of sides) {
        const b = await open(stored(make()), false, true);
        b.editor.updateScene({ appState: { currentItemArrowType: pen } });
        await b.hand.quiet();
        const { step } = stepping(b, check);
        const at = to(b);
        await step(`${name}, ${pen}, ${side}`, () => reach(b, from(b), side, [at.x + at.width / 2, at.y + at.height / 2], "by a click"));
        const line = () => live(b).find((e) => e.type === "arrow")!;
        const { id } = line();
        for (const type of (["elbow", "sharp", "round"] as const).filter((each) => each !== pen)) {
          const what = `${name}, ${side}, from ${pen} to ${type}`;
          const [before, corrections, changes] = [picture(b), b.corrections(), b.changes()];
          await step(what, () => pick(b, type));
          const now = the(b, id);
          const [t, u] = [from(b), to(b)];
          const wanted = type === "elbow" ? isAt(now, "start", port(t, side)) && isAt(now, "end", port(u, "left")) && isSquare(now) && !runsThrough(now, t) && !runsThrough(now, u) : now.points?.length === 2 && !now.elbowed;
          check(`${what}: at its sides and on its way: ${wayOf(now)}`, wanted && Boolean(now.startBinding && now.endBinding));
          check(`${what}: one change, and nothing to put right after it: ${b.changes() - changes}, ${b.corrections() - corrections}`, b.changes() - changes === 1 && b.corrections() === corrections);
          check(`${what}: it is still selected, and so is its type`, Object.keys(b.editor.getAppState().selectedElementIds).join() === id && document.querySelector<HTMLInputElement>(`[data-testid="${type}-arrow"]`)?.checked === true && b.editor.getAppState().currentItemArrowType === type);
          const after = picture(b);
          await step(`${what}: undo`, b.hand.undo);
          check(`${what}: one undo takes it back`, picture(b) === before);
          await step(`${what}: redo`, b.hand.redo);
          check(`${what}: one redo brings it again`, picture(b) === after);
          const off = await restless(b, id, moves);
          // One without right angles from the far side runs through its own thing, and Excalidraw then has it leave by the near one.
          check(`${what}: it is where it comes to when a thing moves: ${off.toFixed(2)} off`, off < 0.5 || (side === "top" && type !== "elbow"));
          await select(b, id);
          await pick(b, pen);
          check(`${what}, and back: ${wayOf(the(b, id))}`, pen !== "elbow" || (isAt(the(b, id), "start", port(t, side)) && isAt(the(b, id), "end", port(u, "left"))));
          for (let n = 0; n < 9 && picture(b) !== before; n++) await b.hand.undo();
          check(`${what}, and undone`, picture(b) === before);
          await select(b, id);
        }
      }
    }
  }
  {
    // Several at once: each in a lane of its own, one with words, one with a loose end, and a box that has no type.
    const [p, q] = [piece("p", "cache", "Cache", 300, 200), piece("q", "queue", "Queue", 640, 200)];
    const b = await open(stored([...p, ...q, small("s", 460, 420)]), false, true);
    b.editor.updateScene({ appState: { currentItemArrowType: "sharp" } });
    await b.hand.quiet();
    const { step } = stepping(b, check);
    const [from, to] = [the(b, "p-body"), the(b, "q-body")];
    await step("one", () => reach(b, from, "right", [to.x + 24, to.y + 24], "by a click"));
    await step("one back", () => reach(b, to, "left", [from.x + 24, from.y + 24], "by a click"));
    await b.hand.key("Escape");
    await b.hand.key("a");
    await step("one with a loose end", () => b.hand.drag([500, 414], [600, 340]));
    const lines = () => live(b).filter((e) => e.type === "arrow");
    const ids = lines().map((e) => e.id);
    await select(b, ...ids, "s");
    const [before, were] = [picture(b), lines().map((e) => structuredClone(e))];
    await step("all of them to right angles", () => pick(b, "elbow"));
    const heights = lines().slice(0, 2).map((e) => Math.round(e.y - from.y));
    check(`each on a way of its own: ${lines().map(wayOf).join(" ")}, ${heights.join(" and ")} below the top`, lines().length === 3 && lines().every((e) => e.elbowed && isSquare(e)) && heights[0] !== heights[1]);
    const loose = lines()[2]!;
    check(`a loose end stays where it was: ${Math.round(loose.x + loose.points!.at(-1)![0]!)}, ${Math.round(loose.y + loose.points!.at(-1)![1]!)}`, !loose.endBinding && isAt(loose, "end", [600, 340], 1));
    await b.hand.undo();
    check(`one undo takes all of them back: ${lines().map((e, n) => apart(were[n]!, e).toFixed(2)).join(", ")} off`, picture(b) === before);
    // Nothing holds this one, and it has more than two points.
    await b.hand.click([700, 560]);
    b.editor.updateScene({ appState: { currentItemArrowType: "sharp" } });
    await b.hand.key("a");
    await step("a line of clicks", async () => {
      for (const at of [[280, 560], [320, 520], [370, 600], [420, 540]] as const) await b.hand.click(at);
      await b.hand.key("Escape");
    });
    const free = lines().at(-1)!;
    await select(b, free.id);
    await step("and that one to right angles", () => pick(b, "elbow"));
    const now = the(b, free.id);
    check(`it goes from end to end: ${wayOf(now)}`, lines().length === 4 && now.elbowed === true && isSquare(now) && isAt(now, "start", [280, 560], 1) && isAt(now, "end", [420, 540], 1));
    await step("and back to round", () => pick(b, "round"));
    check(`straight from end to end: ${wayOf(the(b, free.id))}`, the(b, free.id).points!.length === 2 && isAt(the(b, free.id), "end", [420, 540], 1));
  }
};

export const JOINED: Readonly<Record<string, Scenario>> = { aims: aiming, levels: levelling, crowd: crowding, retype: retyping };
