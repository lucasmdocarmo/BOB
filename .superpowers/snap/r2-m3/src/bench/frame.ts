// The frame of a piece fits what shows of it: tried as a hand would, and on boards that were stored with the larger frame.
import { make } from "../canvas/elements.ts";
import { DARK } from "../canvas/scene.ts";
import { OFF } from "../pieces/attach.ts";
import { LANES } from "../pieces/lanes.ts";
import { bobOf, boxOf, enclosing, roleOf, tip, type Box, type El, type Skeleton } from "../pieces/bob.ts";
import { crossesItsPieces } from "../pieces/follow.ts";
import { contentsOf } from "../pieces/nesting.ts";
import { LOOKS } from "../pieces/look.ts";
import { PIECE } from "../pieces/piece.ts";
import type { Spot } from "./hand.ts";
import { bodyOf, box, group, live, picture, piece, stepping, stored, type Bench, type Scenario } from "./scenarios.ts";

type Place = Omit<Box, "id">;
type Check = Parameters<Scenario>[0]["check"];

const the = (b: Bench, id: string): El => {
  const found = live(b).find((e) => e.id === id);
  if (!found) throw new Error(`There is no "${id}".`);
  return structuredClone(found);
};
const partOf = (b: Bench, owner: string, role: string): El => the(b, live(b).find((e) => roleOf(e) === role && bobOf(e)?.owner === owner)?.id ?? `${role} of ${owner}`);
const middle = ({ x, y, width, height }: Place): Spot => [x + width / 2, y + height / 2];
const moved = ([x, y]: Spot, dx: number, dy: number): Spot => [x + dx, y + dy];
const apart = (one: Spot, two: Spot): number => Math.hypot(one[0] - two[0], one[1] - two[1]);
const bodies = (b: Bench) => live(b).filter((e) => roleOf(e) === "body");
const chosen = (b: Bench) => live(b).filter((e) => e.id in b.editor.getAppState().selectedElementIds);
const said = ({ x, y, width, height }: Place) => [x, y, width, height].map((n) => Math.round(n * 10) / 10).join(" ");
const undoButton = () => document.querySelector<HTMLButtonElement>('[data-testid="button-undo"]');

/** What is wrong with the size of a piece's frame, or "" when it is as large as its icon and its name. */
function misfit(b: Bench, owner: string): string {
  const [body, icon, caption] = ["body", "icon", "caption"].map((role) => partOf(b, owner, role)) as [El, El, El];
  const shows = enclosing([boxOf(icon), boxOf(caption)]);
  const [below, beside] = [body.y + body.height - (shows.y + shows.height), body.width - shows.width];
  const wrong: string[] = [];
  if (Math.abs(below) > 0.01 || Math.abs(body.y - icon.y) > 0.01) wrong.push(`${below.toFixed(1)} below the name`);
  if (beside < -0.01 || beside >= 2 || body.width % 2 !== 0) wrong.push(`${body.width} wide around ${shows.width.toFixed(1)}`);
  if (Math.abs(middle(body)[0] - middle(icon)[0]) > 0.01) wrong.push("the icon is not in its middle");
  return wrong.join(", ");
}

const NAMES: Readonly<Record<string, [label: string, lines: number]>> = {
  "one line": ["Cache", 1],
  "two lines": ["Redirect service", 2],
  "three lines": ["Orders that wait for payment", 3],
  "a name wider than 96": ["WWWWWWWWWWWW", 1],
};

/** Places a piece and gives it names, on a board in one of the looks. */
async function fitting(b: Bench, where: string, check: Check): Promise<void> {
  const { step } = stepping(b, check);
  let owner = "";
  for (const spot of [[300, 200], [471.5, 333.25]] as const) {
    await step(`${where}: a piece placed`, () => b.bob.place({ piece: "cache" }, b.hand.onScreen([...spot])));
    owner = bobOf(bodies(b).at(-1)!)!.owner;
    const icon = partOf(b, owner, "icon");
    check(`${where}: the middle of its icon is ${apart(middle(icon), [...spot]).toFixed(2)} from the pointer`, apart(middle(icon), [...spot]) < 0.01);
    check(`${where}: its frame, ${said(bodyOf(b, owner))}, fits: ${misfit(b, owner) || "yes"}`, misfit(b, owner) === "");
    check(`${where}: what is selected is no larger: ${said(enclosing(chosen(b).map(boxOf)))}`, said(enclosing(chosen(b).map(boxOf))) === said(bodyOf(b, owner)));
  }

  const icon = said(partOf(b, owner, "icon"));
  for (const [what, [label, lines]] of Object.entries(NAMES)) {
    b.bob.change(owner, { label: "Before" });
    await b.hand.quiet();
    const [before, changes] = [picture(b), b.changes()];
    await step(`${where}, ${what}`, () => b.bob.change(owner, { label }));
    const caption = partOf(b, owner, "caption");
    check(`${where}, ${what}: "${caption.text?.replaceAll("\n", " / ")}", and the frame is ${said(bodyOf(b, owner))}`, misfit(b, owner) === "" && caption.text?.split("\n").length === lines);
    check(`${where}, ${what}: the icon has not moved`, said(partOf(b, owner, "icon")) === icon);
    const after = picture(b);
    await step(`${where}, ${what}: undo`, b.hand.undo);
    check(`${where}, ${what}: one undo takes it back`, picture(b) === before && misfit(b, owner) === "");
    await step(`${where}, ${what}: redo`, b.hand.redo);
    check(`${where}, ${what}: one redo brings it back, and it was ${b.changes() - changes} changes`, picture(b) === after && misfit(b, owner) === "");
  }
  const before = picture(b);
  await step(`${where}: another technology`, () => b.bob.change(owner, { catalogue: "redis" }));
  check(`${where}: the frame fits it too, and the icon has not moved: ${misfit(b, owner) || said(bodyOf(b, owner))}`, misfit(b, owner) === "" && said(partOf(b, owner, "icon")) === icon);
  await b.hand.undo();
  check(`${where}: one undo takes it back`, picture(b) === before);
}

/** The frame fits: when a piece is placed, renamed and changed, in both looks and in the layout for a phone. */
const frame: Scenario = async ({ open, check }) => {
  await fitting(await open(""), "a new board", check);
  await fitting(await open(stored([box("box", 900, 500)], LOOKS.light.canvas)), "in the light look", check);
  const work = document.querySelector<HTMLElement>(".work");
  if (!work) throw new Error("There is no canvas to make smaller.");
  work.style.maxWidth = "700px";
  try {
    await fitting(await open(""), "on a phone", check);
  } finally {
    work.style.maxWidth = "";
  }

  {
    // The field for a name keeps a width that can be typed in, over a frame that is narrower.
    const b = await open(stored(piece("p", "cache", "Cache", 200, 200)));
    await b.hand.doubleClick(middle(partOf(b, "p", "icon")));
    const field = document.querySelector<HTMLElement>(".name-field")?.getBoundingClientRect();
    const zoom = b.editor.getAppState().zoom.value;
    const at = b.hand.onScreen(middle(partOf(b, "p", "caption")));
    const off = field ? Math.abs(field.x + field.width / 2 - at.clientX) : NaN;
    check(`the name's field is ${((field?.width ?? 0) / zoom).toFixed(1)} wide, over a frame of ${bodyOf(b, "p").width}, ${off.toFixed(1)} off its middle`, (field?.width ?? 0) / zoom > 95 && off < 1);
    await b.hand.key("Escape");
  }
  {
    // A name can grow, and the piece stays with its group and the group as it is.
    const b = await open(stored([...group("g", "plain", "Group", 0, 0, 0, 300, 140), ...piece("p", "cache", "Cache", 60, 60)]));
    const { step } = stepping(b, check);
    const was = said(the(b, "g-group"));
    await step("a name of three lines near the edge of a group", () => b.bob.change("p", { label: NAMES["three lines"]![0] }));
    check(`the frame goes past the group, ${said(bodyOf(b, "p"))}, and the piece is in it still`, contentsOf("g-group", live(b)).has("p-body") && said(the(b, "g-group")) === was);
  }
  {
    // A group drawn around pieces goes by what shows of them.
    const b = await open(stored([...piece("p", "cache", "Cache", 0, 0), ...piece("q", "service", "Redirect service", 300, 0)]));
    const { step } = stepping(b, check);
    await b.hand.key("a", { metaKey: true });
    const all = enclosing([bodyOf(b, "p"), bodyOf(b, "q")].map(boxOf));
    await step("a group around two pieces", () => b.hand.key("g", { metaKey: true }));
    const made = live(b).find((e) => roleOf(e) === "group");
    const room = made ? [all.x - made.x, all.y - made.y, made.x + made.width - all.x - all.width, made.y + made.height - all.y - all.height].map(Math.round).join() : "";
    check(`it leaves ${room} around them`, room === "24,44,24,24");
  }
  {
    // Excalidraw asks a canvas how wide words are. One wrong answer must not stay.
    const { measureText } = CanvasRenderingContext2D.prototype;
    for (const width of [0, NaN]) {
      const b = await open(stored(crossing("Cache")));
      CanvasRenderingContext2D.prototype.measureText = () => ({ width }) as TextMetrics;
      try {
        b.bob.change("c", { label: NAMES["two lines"]![0] });
        await b.hand.quiet();
      } finally {
        CanvasRenderingContext2D.prototype.measureText = measureText;
      }
      const at = said(bodyOf(b, "c"));
      check(`a width of ${width} is measured: the frame is ${at}, and that is said to be wrong: ${b.wrong()[0]}`, !at.includes("NaN") && b.wrong().length > 0);
      b.bob.change("left", { label: "Other" });
      await b.hand.quiet();
      check(`with the next change it is ${said(bodyOf(b, "c"))}: ${misfit(b, "c") || b.wrong().join("; ") || "right"}`, misfit(b, "c") === "" && b.wrong().length === 0);
    }
  }
  {
    // As when Excalidraw's own handles pulled at it. BOB lets nobody have them, so this is what a rule must put right.
    const b = await open(stored(crossing("Cache")));
    const at = bodyOf(b, "c");
    b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => (e.id === "c-body" ? { ...e, width: 200, height: 300, x: at.x - 30, version: e.version + 1, versionNonce: e.versionNonce + 1 } : e)) as never });
    await b.hand.quiet();
    check(`a frame that was stretched fits again: ${misfit(b, "c") || said(bodyOf(b, "c"))}`, misfit(b, "c") === "" && b.wrong().length === 0);
    check("it is as large as it was", bodyOf(b, "c").width === at.width && bodyOf(b, "c").height === at.height);
  }
};

// --- Boards that were stored with the larger frame --------------------------------------------------------------------

/** What a frame was, whatever its name: this large, with the icon 24 from its left side. */
const OLD = { width: 96, height: 104 };
const oldBody = (x: number, y: number): Place => ({ x, y, ...OLD });
/** Where the pieces of the old board lie: the one in the middle, and one on each of its sides. The last lies askew. */
const AT: Readonly<Record<string, Spot>> = { c: [400, 300], left: [100, 300], right: [700, 300], top: [400, 40], under: [400, 560], far: [700, 560] };

/** An arrow through these points, held by two frames of the old size. */
function through(id: string, from: string, to: string, spots: readonly Spot[], more: object = {}): Skeleton {
  const [[x, y], last] = [spots[0]!, spots.at(-1)!];
  const local = spots.map(([px, py]): Spot => [px - x, py - y]);
  const span = (axis: 0 | 1) => Math.max(...local.map((p) => p[axis])) - Math.min(...local.map((p) => p[axis]));
  const hold = (owner: string, [px, py]: Spot) => {
    const { x: left, y: top } = oldBody(...AT[owner]!);
    return { elementId: `${owner}-body`, focus: 0, gap: 0, fixedPoint: [(px - left) / OLD.width, (py - top) / OLD.height] };
  };
  return { id, type: "arrow", x, y, width: span(0), height: span(1), points: local, elbowed: true, startBinding: hold(from, spots[0]!), endBinding: hold(to, last), endArrowhead: "arrow", strokeColor: LOOKS.dark.ink, strokeWidth: 1, roughness: 0, ...more };
}
/** A right-angle arrow on each side of the piece in the middle, one bent by hand and an ordinary one. */
const LINES = (): Skeleton[] => [
  through("to-left", "c", "left", [[395, 352], [201, 352]]),
  through("to-right", "c", "right", [[501, 352], [695, 352]]),
  through("from-top", "top", "c", [[448, 149], [448, 295]]),
  through("to-under", "c", "under", [[448, 409], [448, 555]]),
  through("bent", "c", "far", [[501, 380], [560, 380], [560, 612], [695, 612]], { fixedSegments: [{ index: 2, start: [59, 0], end: [59, 232] }], startIsSpecial: false, endIsSpecial: false }),
  { ...through("plain", "under", "right", [[501, 600], [695, 380]], { elbowed: false }), startBinding: { elementId: "under-body", focus: 0, gap: 5 }, endBinding: { elementId: "right-body", focus: 0, gap: 5 } },
];
const crossing = (label: string): Skeleton[] => Object.entries(AT).flatMap(([owner, [x, y]]) => piece(owner, "cache", owner === "c" ? label : "Cache", x, y));

/** That board as BOB stored it before: every frame 96 by 104, and each arrow noted on the two that hold it. */
function oldBoard(label: string, background: string): string {
  const pieces = make(crossing(label)) as unknown as El[];
  const lines = make(LINES().map((line) => ({ ...line, startBinding: null, endBinding: null }))) as unknown as El[];
  const held = LINES() as unknown as El[];
  const elements = [...pieces, ...lines].map((e) => {
    const line = held.find(({ id }) => id === e.id);
    if (line) return { ...e, ...line };
    if (roleOf(e) !== "body") return e;
    const on = held.filter((each) => [each.startBinding, each.endBinding].some((end) => end?.elementId === e.id));
    return { ...e, ...oldBody(...AT[bobOf(e)!.owner]!), boundElements: on.map(({ id }) => ({ id, type: "arrow" })) };
  });
  return JSON.stringify({ elements, appState: { viewBackgroundColor: background } });
}

const lines = (b: Bench) => live(b).filter((e) => e.type === "arrow");
const course = (e: El) => (e.points ?? []).map(([x = 0, y = 0]): Spot => [e.x + x, e.y + y]);
const courses = (b: Bench) => new Map(lines(b).map((e) => [e.id, course(structuredClone(e))]));
/** How far the two ways of an arrow are from each other at their corners, or NaN when one has more of them. */
const between = (one: Spot[], two: Spot[]) => (one.length === two.length ? Math.max(...one.map((spot, n) => apart(spot, two[n]!))) : NaN);
/** The arrows that went another way than before, in words. */
const strays = (was: Map<string, Spot[]>, now: Map<string, Spot[]>, most: number) =>
  [...was].flatMap(([id, one]) => (between(one, now.get(id) ?? []) <= most ? [] : [`${id} went ${one.map((spot) => spot.map(Math.round).join(",")).join(" ")}, and now ${now.get(id)?.map((spot) => spot.map(Math.round).join(",")).join(" ")}`]));

/** What is wrong with the arrows: one that came loose, ends too far from the frame it is held by or in it, or is askew. */
function loose(b: Bench): string {
  const wrong: string[] = [];
  for (const wanted of LINES() as unknown as El[]) {
    const e = the(b, wanted.id);
    for (const end of ["start", "end"] as const) {
      const id = e[`${end}Binding`]?.elementId;
      if (id !== wanted[`${end}Binding`]?.elementId) wrong.push(`${e.id} is held by ${id ?? "nothing"} at its ${end}`);
      if (!id) continue;
      const [at, on] = [tip(e, end), the(b, id)];
      const off = Math.hypot(Math.max(on.x - at.x, 0, at.x - on.x - on.width), Math.max(on.y - at.y, 0, at.y - on.y - on.height));
      if (off < OFF - 0.6 || off > (e.elbowed ? OFF + 0.6 : OFF * Math.SQRT2 + 0.6)) wrong.push(`${e.id} ends ${off.toFixed(1)} from ${id}`);
    }
    if (e.elbowed && course(e).some(([x, y], n, all) => n > 0 && Math.min(Math.abs(x - all[n - 1]![0]), Math.abs(y - all[n - 1]![1])) > 0.1)) wrong.push(`${e.id} has a stretch aslant`);
  }
  return wrong.join("; ");
}
const isBent = (b: Bench) => (the(b, "bent") as { fixedSegments?: unknown[] | null }).fixedSegments?.length === 1 && Math.abs(course(the(b, "bent"))[1]![0] - 560) < 0.6;

/** A board of the old size opens as it was, but for the frames, and its arrows stay attached whatever a piece is called. */
const refit: Scenario = async ({ open, check }) => {
  for (const [look, ground] of [["dark", DARK], ["light", LOOKS.light.canvas]] as const) {
    for (const [what, [label]] of Object.entries(NAMES)) {
      const name = `${look}, ${what}`;
      const scene = oldBoard(label, ground);
      const b = await open(scene);
      const icons = (JSON.parse(scene) as { elements: El[] }).elements.filter((e) => roleOf(e) === "icon");
      check(`${name}: opened, it is ${b.wrong().join("; ") || "whole"}`, b.wrong().length === 0);
      check(`${name}: every frame fits: ${Object.keys(AT).map((owner) => misfit(b, owner)).filter(Boolean).join("; ") || "yes"}`, Object.keys(AT).every((owner) => misfit(b, owner) === ""));
      check(`${name}: no icon has moved`, icons.every((e) => said(the(b, e.id)) === said(e)));
      check(`${name}: the arrows are held as before: ${loose(b) || "all"}`, loose(b) === "");
      check(`${name}: the one that was bent by hand still is`, isBent(b));
      check(`${name}: that is ${b.changes()} changes and no step`, b.changes() === 0 && undoButton()?.disabled === true);
      // What a save would write has nothing left to put right.
      const again = await open(b.snapshot().scene);
      check(`${name}: what is saved of it opens with ${again.corrections()} corrections, ${again.wrong().join("; ") || "whole"}`, again.corrections() === 0 && again.wrong().length === 0);
    }
  }

  const b = await open(oldBoard("Cache", DARK));
  const { step } = stepping(b, check);
  const [first, ways] = [picture(b), courses(b)];
  for (const [what, [label]] of Object.entries(NAMES).slice(1)) {
    await step(`renamed to ${what}`, () => b.bob.change("c", { label }));
    check(`${what}: the arrows are held: ${loose(b) || "all"}`, loose(b) === "" && isBent(b));
    const [then, now] = [picture(b), courses(b)];
    await step(`${what}: undo`, b.hand.undo);
    check(`${what}: one undo takes it back`, picture(b) === first);
    // Excalidraw works out the way of the arrows anew when it undoes and redoes. It must be the way that BOB gave them.
    const undone = strays(ways, courses(b), 0.6);
    check(`${what}: and the arrows go as they went: ${undone.join("; ") || "all"}`, undone.length === 0 && loose(b) === "");
    await step(`${what}: redo`, b.hand.redo);
    const redone = strays(now, courses(b), 0.6);
    check(`${what}: redone, they go as BOB led them: ${[...redone, loose(b)].filter(Boolean).join("; ") || "all"}`, picture(b) === then && redone.length === 0 && loose(b) === "");
    await step(`${what}: named Cache again`, () => b.bob.change("c", { label: "Cache" }));
    const back = strays(ways, courses(b), 0.6);
    check(`${what}: there and back, all is where it was: ${back.join("; ") || "all"}`, back.length === 0 && said(bodyOf(b, "c")) === said({ x: 424, y: 300, width: 48, height: bodyOf(b, "left").height }));
    await b.hand.undo();
    await b.hand.undo();
  }

  // Excalidraw's own way for them, when the piece is dragged and put back.
  await b.hand.click([950, 100]);
  const from = middle(partOf(b, "c", "icon"));
  await step("the piece dragged", () => b.hand.drag(from, [from[0] + 30, from[1] + 20]));
  check(`its arrows go with it: ${loose(b) || "all"}`, loose(b) === "");
  await b.hand.undo();
  const undone = strays(ways, courses(b), 0.6);
  check(`one undo takes it back: ${undone.join("; ") || "all"}`, undone.length === 0 && picture(b) === first);
};

// --- Arrows at the left and the right of a piece ----------------------------------------------------------------------

const tool = async (b: Bench) => {
  b.editor.setActiveTool({ type: "arrow" });
  await b.hand.quiet();
};
const round = (spots: readonly Spot[]) => spots.map((spot) => spot.map((n) => Math.round(n * 10) / 10).join(",")).join(" ");
/** What is wrong with an arrow between two pieces whose icons stand in a row at `top`: it runs straight from side to side, at this share of the icon. */
function crooked(b: Bench, e: El, share: number, top: number): string {
  const [from, to] = [e.startBinding, e.endBinding].map((end) => (end ? the(b, end.elementId) : undefined));
  if (!from || !to) return `${e.id} came loose`;
  const [y, goesRight] = [top + PIECE.icon * share, to.x > from.x];
  const wanted: Spot[] = [[goesRight ? from.x + from.width + OFF : from.x - OFF, y], [goesRight ? to.x - OFF : to.x + to.width + OFF, y]];
  const is = course(e);
  return between(is, wanted) < 0.2 ? "" : `${round(is)}, not ${round(wanted)}`;
}

/** An arrow at the left or the right of a piece has its place along the icon, whatever the piece is called. */
const sides: Scenario = async ({ open, check }) => {
  const TOP = 200;
  const row = (one: string, other: string) => stored([...piece("p", "cache", one, 0, TOP), ...piece("q", "cache", other, 420, TOP)]);
  const isRight = (b: Bench) => lines(b).map((e, n) => crooked(b, e, LANES[n % LANES.length]!, TOP)).filter(Boolean).join("; ");

  for (const [what, [one]] of Object.entries(NAMES)) {
    for (const [with_, [other]] of Object.entries(NAMES)) {
      const b = await open(row(one, other));
      // From the icon and from the name, and every second one the other way round.
      const places = (owner: string): Spot[] => [middle(partOf(b, owner, "icon")), middle(partOf(b, owner, "caption")), moved(middle(partOf(b, owner, "icon")), 9, 14)];
      for (let n = 0; n < LANES.length; n += 1) {
        await tool(b);
        const [from, to] = n % 2 ? ["q", "p"] : ["p", "q"];
        await b.hand.drag(places(from)[n % 3]!, places(to)[(n + 1) % 3]!, {}, undefined, n % 2 ? 0 : 3);
      }
      const wrong = [lines(b).length === LANES.length ? "" : `${lines(b).length} arrows`, isRight(b), ...b.wrong()].filter(Boolean).join("; ");
      check(`a piece with ${what} and one with ${with_}, five arrows: ${wrong || "all straight, each in its lane"}`, wrong === "");
    }
  }

  {
    const b = await open(row("Cache", "Cache"));
    const { step } = stepping(b, check);
    for (let n = 0; n < LANES.length; n += 1) {
      await tool(b);
      await b.hand.drag(middle(partOf(b, "p", "icon")), middle(partOf(b, "q", "icon")));
    }
    for (const owner of ["p", "q"]) {
      for (const [what, [label]] of [...Object.entries(NAMES).slice(1), Object.entries(NAMES)[0]!]) {
        const before = courses(b);
        await step(`${owner} gets ${what}`, () => b.bob.change(owner, { label }));
        const after = courses(b);
        const now = isRight(b);
        await step(`${owner}, ${what}: undo`, b.hand.undo);
        const undone = [isRight(b), ...strays(before, courses(b), 0.2)].filter(Boolean).join("; ");
        await step(`${owner}, ${what}: redo`, b.hand.redo);
        const redone = [isRight(b), ...strays(after, courses(b), 0.2)].filter(Boolean).join("; ");
        check(`${owner} with ${what}: its five arrows are ${now || "straight"}, undone ${undone || "straight"}, redone ${redone || "straight"}`, !now && !undone && !redone);
      }
    }
    // Excalidraw decides itself by which side such an arrow leaves. High up beside a wide piece that is still this side, and not the top.
    b.bob.change("p", { label: NAMES["a name wider than 96"]![0] });
    b.bob.change("q", { label: NAMES["three lines"]![0] });
    await b.hand.quiet();
    await b.hand.click([200, 500]);
    for (const [dx, dy] of [[0, 160], [0, -160], [60, 40], [-120, 90]] as const) {
      const from = middle(partOf(b, "q", "icon"));
      await step(`q dragged by ${dx}, ${dy}`, () => b.hand.drag(from, moved(from, dx, dy)));
      const [p, q] = [bodyOf(b, "p"), bodyOf(b, "q")];
      const wrong = lines(b).flatMap((e, n) => {
        const [is, y] = [course(e), PIECE.icon * LANES[n]!];
        const [first, second, last] = [is[0]!, is[1]!, is.at(-1)!];
        const right = apart(first, [p.x + p.width + OFF, p.y + y]) < 0.2 && apart(last, [q.x - OFF, q.y + y]) < 0.2 && second[0] > first[0] + 1 && Math.abs(second[1] - first[1]) < 0.2 && is.length <= 4;
        return right ? [] : [`${LANES[n]}: ${round(is)}`];
      });
      check(`dragged by ${dx}, ${dy}, all leave by the right side and come in by the left: ${wrong.join("; ") || "yes"}`, wrong.length === 0);
      await b.hand.undo();
      const undone = isRight(b);
      check(`and undone they are ${undone || "straight"}`, undone === "");
    }
  }

  // Let go of beside a side: there it stays, on the height of the icon. From so near Excalidraw moves it up to 2 towards a corner.
  for (const what of ["one line", "three lines", "a name wider than 96"]) {
    const wrong: string[] = [];
    for (const off of [2, 14]) {
      for (const [y, wanted] of [[4, 4], [21, 24], [28, 24], [33, 33], [44, 44], [52, 48], [66, 48]] as const) {
        for (const steps of [3, 0]) {
          const b = await open(row("Cache", NAMES[what]![0]));
          const q = bodyOf(b, "q");
          await tool(b);
          await b.hand.drag([24 + 48, TOP + 30], [q.x - off, TOP + y], {}, undefined, steps);
          const e = lines(b)[0];
          const at = e && tip(e, "end");
          if (!at || e.endBinding?.elementId !== "q-body" || Math.abs(at.x - q.x + OFF) > 0.6 || Math.abs(at.y - TOP - wanted) > 2 || b.wrong().length) wrong.push(`${y} below the top, ${off} off, in ${steps} steps: ${at ? round([[at.x - q.x, at.y - TOP]]) : "none"} ${b.wrong().join()}`);
        }
      }
    }
    check(`let go of beside a piece with ${what}: ${wrong.join("; ") || "where it was, but beside the icon"}`, wrong.length === 0);
  }

  // All that are let go of beside the names come to the lower end of the icon. Only the first one stays there.
  for (const isBack of [false, true]) {
    const b = await open(row(NAMES["three lines"]![0], NAMES["three lines"]![0]));
    const { step } = stepping(b, check);
    const what = isBack ? "every other one drawn back" : "all drawn one way";
    const [p, q] = [bodyOf(b, "p"), bodyOf(b, "q")];
    const shares = [1, 0.5, 0.3, 0.7, 0.15];
    const areApart = () => lines(b).map((e, n) => crooked(b, e, shares[n]!, TOP)).filter(Boolean).join("; ");
    for (const [n, y] of [60, 75, 90, 60, 75].entries()) {
      const ways: [Spot, Spot] = [[p.x + p.width + 9, TOP + y], [q.x - 9, TOP + y]];
      const [from, to] = isBack && n % 2 ? [ways[1], ways[0]] : ways;
      await tool(b);
      await step(`arrow ${n + 1} from beside one name to beside the other`, () => b.hand.drag(from, to));
    }
    check(`five arrows from beside one name to beside the other, ${what}: ${areApart() || "each in a place of its own"}`, lines(b).length === 5 && areApart() === "" && b.wrong().length === 0);
    const before = courses(b);
    await step("undo", b.hand.undo);
    await step("redo", b.hand.redo);
    const again = strays(before, courses(b), 0.2);
    check(`${what}: the last one undone and drawn again, ${again.join("; ") || "they are where they were"}`, again.length === 0 && areApart() === "");
  }
  {
    // The same for an end that is dragged there later.
    const b = await open(row(NAMES["three lines"]![0], NAMES["three lines"]![0]));
    const [p, q] = [bodyOf(b, "p"), bodyOf(b, "q")];
    await tool(b);
    await b.hand.drag([p.x + p.width + 9, TOP + 60], [q.x - 9, TOP + 60]);
    await tool(b);
    await b.hand.drag(middle(partOf(b, "p", "icon")), [q.x - 9, TOP + 10]);
    const end = tip(lines(b)[1]!, "end");
    await b.hand.click([(p.x + p.width + q.x) / 2 - 60, TOP + 24]);
    await b.hand.drag([end.x, end.y], [q.x - 9, TOP + 70]);
    const at = lines(b).map((e) => tip(e, "end").y - TOP);
    check(`an end that was ${(end.y - TOP).toFixed(1)} below the top and is dragged to beside the name: ${at.map((y) => y.toFixed(1)).join(" and ")}`, Math.abs(end.y - TOP - 10) < 2 && Math.abs(at[0]! - 48) < 0.2 && Math.abs(at[1]! - 24) < 0.2 && b.wrong().length === 0);
  }
};

/** A stretch that was moved by hand stays one, also when a wider name comes up to it, and after an undo and a redo. */
const bends: Scenario = async ({ open, check }) => {
  const kept = (b: Bench, n = 0) => ((lines(b)[n] as { fixedSegments?: unknown[] | null } | undefined)?.fixedSegments ?? []).length;
  {
    // Drawn alike, so that both have the same version, which is all that Excalidraw knew an arrow's grab points by.
    const b = await open(stored([["p", 0, 60], ["q", 300, 160], ["r", 420, 60], ["s", 720, 160]].flatMap(([owner, x, y]) => piece(owner as string, "cache", "Cache", x as number, y as number))));
    for (const [from, to] of [["p", "q"], ["r", "s"]] as const) {
      await tool(b);
      await b.hand.drag(middle(partOf(b, from, "icon")), middle(partOf(b, to, "icon")));
    }
    const versions = lines(b).map((e) => (e as { version?: number }).version);
    const upright = (n: number): Spot => {
      const [, second, third] = course(lines(b)[n]!) as [Spot, Spot, Spot];
      return [second[0], (second[1] + third[1]) / 2];
    };
    await b.hand.click(upright(0));
    const at = upright(1);
    await b.hand.click(at);
    await b.hand.drag(at, moved(at, -40, 0));
    check(`two arrows drawn alike, of versions ${versions.join(" and ")}: after a click on the first the second has ${kept(b, 1)} stretch bent by hand, the first ${kept(b)}`, versions[0] === versions[1] && kept(b, 1) === 1 && kept(b) === 0 && b.wrong().length === 0);
  }
  const isSquare = (b: Bench) => course(lines(b)[0]!).every(([x, y], n, all) => n === 0 || Math.min(Math.abs(x - all[n - 1]![0]), Math.abs(y - all[n - 1]![1])) < 0.1);
  for (const isBack of [false, true]) {
    for (const off of [13, 34]) {
      const b = await open(stored([...piece("p", "cache", "Cache", 0, 100), ...piece("q", "cache", "Cache", 420, 320)]));
      const { step } = stepping(b, check);
      const name = `${isBack ? "into" : "out of"} the piece, ${off} off`;
      await tool(b);
      await b.hand.drag(middle(partOf(b, isBack ? "q" : "p", "icon")), middle(partOf(b, isBack ? "p" : "q", "icon")));
      const [, second, third] = course(lines(b)[0]!) as [Spot, Spot, Spot];
      const at: Spot = [second[0], (second[1] + third[1]) / 2];
      const edge = bodyOf(b, "p").x + bodyOf(b, "p").width + OFF;
      await b.hand.click(at);
      await b.hand.drag(at, [edge + off, at[1]]);
      const bent = courses(b);
      check(`${name}: bent by hand, ${kept(b)} stretch: ${round([...bent.values()][0]!)}`, kept(b) === 1);
      for (const what of ["a name wider than 96", "three lines"]) {
        const before = courses(b);
        await step(`${name}: ${what}`, () => b.bob.change("p", { label: NAMES[what]![0] }));
        const after = courses(b);
        const now = [...after.values()][0]!;
        const p = bodyOf(b, "p");
        const room = now[1]![0] - p.x - p.width - OFF;
        check(`${name}, ${what}: ${kept(b)} stretch by hand, ${room.toFixed(1)} beside the end: ${round(now)}`, kept(b) === 1 && isSquare(b) && room > Math.min(off, 20) - 1 && b.wrong().length === 0);
        await step(`${name}, ${what}: undo`, b.hand.undo);
        const undone = strays(before, courses(b), 0.6);
        check(`${name}, ${what}: undone, ${undone.join("; ") || "it goes as it went"}`, undone.length === 0 && kept(b) === 1);
        await step(`${name}, ${what}: redo`, b.hand.redo);
        const redone = strays(after, courses(b), 0.6);
        check(`${name}, ${what}: redone, ${redone.join("; ") || "it goes as BOB led it"}`, redone.length === 0 && kept(b) === 1);
        await step(`${name}, ${what}: named Cache again`, () => b.bob.change("p", { label: "Cache" }));
        check(`${name}, ${what}: with the old name again, ${kept(b)} stretch by hand: ${round(course(lines(b)[0]!))}`, kept(b) === 1 && isSquare(b) && b.wrong().length === 0);
        await b.hand.undo();
        await b.hand.undo();
      }
      // One that is stored a hair askew, as a hand can leave it, goes along whole.
      const scene = JSON.parse(b.snapshot().scene) as { elements: (El & { fixedSegments?: { start: number[]; end: number[] }[] })[] };
      const line = scene.elements.find((e) => e.type === "arrow")!;
      for (const point of [line.points![2]!, line.fixedSegments![0]!.end] as number[][]) point[0]! += 0.05;
      const askew = await open(JSON.stringify(scene));
      const was = round(course(lines(askew)[0]!));
      askew.bob.change("p", { label: NAMES["a name wider than 96"]![0] });
      await askew.hand.quiet();
      check(`${name}, stored a hair askew, ${was}, and a wide name: ${kept(askew)} stretch by hand: ${round(course(lines(askew)[0]!))}`, kept(askew) === 1 && isSquare(askew) && askew.wrong().length === 0);
    }
  }
};

/** A board of the old size with as many arrows from one piece to another as there are lanes. */
function oldLanes(): string {
  const [p, q] = [oldBody(0, 200), oldBody(420, 200)];
  const pieces = make([...piece("p", "cache", "Cache", 0, 200), ...piece("q", "cache", "Redirect service", 420, 200)]) as unknown as El[];
  const held = LANES.map((share, n) => {
    const y = p.y + share * OLD.height;
    const on = (id: string, x: number) => ({ elementId: id, focus: 0, gap: 0, fixedPoint: [x, share] });
    const line = { type: "arrow", x: p.x + OLD.width + OFF, y, width: 314, height: 0, points: [[0, 0], [q.x - p.x - OLD.width - 2 * OFF, 0]], elbowed: true, endArrowhead: "arrow", strokeColor: LOOKS.dark.ink, strokeWidth: 1, roughness: 0 };
    const [made] = make([{ id: `a${n}`, ...line } as Skeleton]) as unknown as El[];
    return { ...made!, ...line, startBinding: on("p-body", 1 + OFF / OLD.width), endBinding: on("q-body", -OFF / OLD.width) };
  });
  const elements = pieces.map((e) => (roleOf(e) === "body" ? { ...e, ...(e.id === "p-body" ? p : q), boundElements: held.map(({ id }) => ({ id, type: "arrow" })) } : e));
  return JSON.stringify({ elements: [...elements, ...held], appState: { viewBackgroundColor: DARK } });
}

/** The arrows of an old board go to the same lanes of the icons, and that is no change. */
const oldSides: Scenario = async ({ open, check }) => {
  const b = await open(oldLanes());
  const wrong = lines(b).map((e, n) => crooked(b, e, LANES[n]!, 200)).filter(Boolean);
  check(`five arrows of an old board: ${wrong.join("; ") || "all straight, in their lanes"}, ${b.wrong().join("; ") || "whole"}`, lines(b).length === LANES.length && wrong.length === 0 && b.wrong().length === 0);
  check(`that is ${b.changes()} changes and ${b.corrections()} corrections`, b.changes() === 0 && b.corrections() === 1 && undoButton()?.disabled === true);
  const again = await open(b.snapshot().scene);
  check(`what is saved of it opens with ${again.corrections()} corrections`, again.corrections() === 0 && again.wrong().length === 0);
};

/**
 * An old board of two pieces, q below p or to the right of it, `off` aside and with this much between their frames, and the loop
 * that Excalidraw led there.
 */
function closeBoard(off: number, gap: number, isBeside = false): string {
  const [p, q] = [oldBody(0, 200), isBeside ? oldBody(OLD.width + gap, 200 + off) : oldBody(off, 200 + OLD.height + gap)];
  const pieces = make([...piece("p", "cache", "Cache", p.x, p.y), ...piece("q", "cache", "Cache", q.x, q.y)]) as unknown as El[];
  const from: Spot = isBeside ? [p.x + OLD.width + OFF, p.y + OLD.height / 2] : [p.x + OLD.width / 2, p.y + OLD.height + OFF];
  const to: Spot = isBeside ? [q.x - OFF, q.y + OLD.height / 2] : [q.x + OLD.width / 2, q.y - OFF];
  const half = off / 2 + (off < 4 ? 2 : 0);
  const way = isBeside
    ? [from, [from[0] + 42, from[1]], [from[0] + 42, from[1] + half], [to[0] - 42, from[1] + half], [to[0] - 42, to[1]], to]
    : [from, [from[0], from[1] + 42], [from[0] + half, from[1] + 42], [from[0] + half, to[1] - 42], [to[0], to[1] - 42], to];
  const size = enclosing(way.map(([x = 0, y = 0]) => ({ x, y, width: 0, height: 0 })));
  const line = { type: "arrow", x: from[0], y: from[1], width: size.width, height: size.height, points: way.map(([x = 0, y = 0]) => [x - from[0], y - from[1]]), elbowed: true, endArrowhead: "arrow", strokeColor: LOOKS.dark.ink, strokeWidth: 1, roughness: 0 };
  const [made] = make([{ id: "a", ...line } as Skeleton]) as unknown as El[];
  const on = (id: string, share: number) => ({ elementId: id, focus: 0, gap: 0, fixedPoint: isBeside ? [share, 0.5001] : [0.5001, share] });
  const held = { ...made!, ...line, startBinding: on("p-body", 1 + OFF / (isBeside ? OLD.width : OLD.height)), endBinding: on("q-body", -OFF / (isBeside ? OLD.width : OLD.height)) };
  const elements = pieces.map((e) => (roleOf(e) === "body" ? { ...e, ...(e.id === "p-body" ? p : q), boundElements: [{ id: "a", type: "arrow" }] } : e));
  return JSON.stringify({ elements: [...elements, held], appState: { viewBackgroundColor: DARK } });
}

/** How far each end of an arrow lies from the place that its binding gives, and what of its way is aslant by a pixel or more. "" when all is right. */
function adrift(b: Bench): string {
  return lines(b).flatMap((e) => {
    const ends = (["start", "end"] as const).flatMap((end) => {
      const { elementId, fixedPoint } = e[`${end}Binding`] ?? {};
      if (!elementId || !fixedPoint) return [`its ${end} is loose`];
      const on = the(b, elementId);
      const at = tip(e, end);
      const off = apart([at.x, at.y], [on.x + fixedPoint[0]! * on.width, on.y + fixedPoint[1]! * on.height]);
      return off < 0.1 ? [] : [`its ${end} is ${off.toFixed(1)} off`];
    });
    const way = course(e);
    const isAslant = way.some(([x, y], n) => n > 0 && Math.min(Math.abs(x - way[n - 1]![0]), Math.abs(y - way[n - 1]![1])) >= 1);
    return [...ends, ...(isAslant ? ["it is aslant"] : [])].map((what) => `${what}: ${round(way)}`);
  }).join("; ");
}

/** Two pieces that stand close: the loop that the old frames made necessary goes, and one that a longer name makes necessary is Excalidraw's. */
const close: Scenario = async ({ open, check }) => {
  const is = (b: Bench) => course(lines(b)[0]!);
  const crosses = (b: Bench) => crossesItsPieces(lines(b)[0]!, live(b));
  for (const off of [0, 1, 30, 80]) {
    const b = await open(closeBoard(off, 2));
    const { step } = stepping(b, check);
    const isPlain = () => is(b).length === (off < 1 ? 2 : off === 1 ? is(b).length : 4) && is(b).every(([, y], n, all) => n === 0 || y >= all[n - 1]![1]) && !crosses(b);
    check(`an old board with 2 between two frames, ${off} aside: ${round(is(b))}`, isPlain() && b.wrong().length === 0);
    check(`${off} aside: that is ${b.changes()} changes and ${b.corrections()} corrections`, b.changes() === 0 && b.corrections() === 1 && undoButton()?.disabled === true);
    const again = await open(b.snapshot().scene);
    check(`${off} aside: what is saved of it opens with ${again.corrections()} corrections`, again.corrections() === 0);
    const c = await open(b.snapshot().scene);
    await step(`${off} aside: three lines`, () => c.bob.change("p", { label: NAMES["three lines"]![0] }));
    const led = courses(c);
    const said = round(is(c));
    // The ends have passed each other. 80 aside there is room for a plain step beside both pieces, and else Excalidraw goes round.
    check(`${off} aside: with three lines it has ${is(c).length} points`, is(c).length === (off === 80 ? 4 : 6));
    await c.hand.undo();
    check(`${off} aside: with three lines it went ${said}, and undone it goes ${round(is(c))}`, off > 1 || !crosses(c));
    await c.hand.redo();
    // Two ends less than 1 out of line are one line for BOB, and for Excalidraw they stay where they are.
    const strayed = strays(led, courses(c), 1.01);
    check(`${off} aside: done again, ${strayed.join("; ") || "as before, which is as Excalidraw leads it"}`, strayed.length === 0 && c.wrong().length === 0);
    c.bob.change("p", { label: "Cache" });
    await c.hand.quiet();
    check(`${off} aside: with the short name again ${round(is(c))}`, !crosses(c) && is(c).every(([, y], n, all) => n === 0 || y >= all[n - 1]![1]) && c.wrong().length === 0);
  }

  // One name after the other, while the arrow goes as Excalidraw leads it.
  const [wide, long, two] = ["WWWWWWWWWWWW", NAMES["three lines"]![0], NAMES["two lines"]![0]] as const;
  for (const [isBeside, gap, off, names] of [
    [true, 6, 0, [["q", wide], ["p", "Infrastructure"], ["p", "Cache"]]],
    [true, 6, 30, [["q", wide], ["p", "Infrastructure"], ["p", "Cache"]]],
    [true, 0, 0, [["p", wide], ["p", "Infrastructure"], ["p", two]]],
    [false, -14, 0, [["p", long], ["p", two], ["p", "Cache"]]],
    [false, -24, 40, [["p", long], ["p", two]]],
  ] as const) {
    const b = await open(closeBoard(off, gap, isBeside));
    const where = `${isBeside ? "beside" : "below"}, ${gap} between, ${off} aside`;
    for (const [owner, label] of names) {
      b.bob.change(owner, { label });
      await b.hand.quiet();
      check(`${where}, ${owner} named ${label}: ${adrift(b) || `both ends at their places, ${round(is(b))}`}`, adrift(b) === "" && b.wrong().length === 0);
    }
    for (const [what, does] of [["undone", b.hand.undo], ["done again", b.hand.redo]] as const) {
      for (const [n] of names.entries()) {
        await does();
        check(`${where}, ${n + 1} ${what}: ${adrift(b) || `both ends at their places, ${round(is(b))}`}`, adrift(b) === "" && b.wrong().length === 0);
      }
    }
  }
};

export const framing: Readonly<Record<string, Scenario>> = { frame, refit, sides, bends, close, oldlanes: oldSides };
