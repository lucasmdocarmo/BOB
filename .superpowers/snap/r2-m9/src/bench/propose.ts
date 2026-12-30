// What Claude proposes, marked on the board, and applied by one press.
import type { Edit, Proposal } from "../api/types.ts";
import { exportToSvg } from "@excalidraw/excalidraw";
import { chosen } from "../canvas/elements.ts";
import { written as writtenOn } from "../canvas/proposing.ts";
import { iconOf } from "../catalogue/catalogue.ts";
import { bobOf, boxOf, drawnPoints, enclosing, roleOf, tip, type Box, type El } from "../pieces/bob.ts";
import { LOOKS } from "../pieces/look.ts";
import { groupOf } from "../pieces/nesting.ts";
import { PIECE } from "../pieces/piece.ts";
import type { Step } from "../pieces/propose.ts";
import { shapeSkeletons } from "../pieces/shapes.ts";
import { wait, type Spot } from "./hand.ts";
import { arrow, box, group, live, piece, stored, the, type Bench, type Scenario } from "./scenarios.ts";

const { ink } = LOOKS.dark;

/** Two pieces in a group, an empty group, a queue, a titled box from the palette, and a box with a word in it. */
const board = () => {
  const [p, q, old] = [piece("p", "service", "Link service", 40, 90), piece("q", "redis", "Redis", 320, 90), piece("old", "queue", "Old queue", 40, 400)];
  return stored([
    ...group("g", "plain", "Services", 0, 0, 0, 460, 240),
    ...group("d", "boundary", "Data", 0, 560, 0, 320, 240),
    arrow("pq", p, q, "clicks"),
    arrow("jobs", p, old, "jobs"),
    ...p,
    ...q,
    ...old,
    ...shapeSkeletons({ owner: "s", shape: "container", x: 330, y: 330, ink }),
    { ...box("box", 660, 380), label: { text: "Reports", fontSize: 14, fontFamily: PIECE.family, strokeColor: ink } },
  ]);
};
/**
 * That board as Excalidraw leaves one that is in use: the service was moved and put back, and the queue was erased and brought
 * back. It has found the ways of the arrows and the places of their words itself then. They are a hair off those above, and an
 * undo of anything gives just these.
 */
async function used(open: Parameters<Scenario>[0]["open"], ...shows: [palette?: boolean, panel?: boolean]): Promise<Bench> {
  const b = await open(board(), ...shows);
  await b.hand.click([88, 110]);
  await b.hand.key("ArrowRight");
  await b.hand.key("ArrowLeft");
  await b.hand.click([88, 420]);
  await b.hand.key("Delete");
  await b.hand.undo();
  return open(b.snapshot().scene, ...shows);
}
/** The first part of the titled box, which stands for it. */
const shapeOn = (b: Bench): string => live(b).find((e) => e.id.startsWith("s-"))!.id;

type Shown = { proposal: Proposal; parts: Readonly<Record<string, string>> };
/** A proposal as an answer brings it. `edits` is given the id by which Claude knows an element. */
function proposed(b: Bench, edits: (of: (element: string) => string) => Edit[]): Shown {
  const { pieces, groups, drawn, links } = b.bob.design();
  const ids = [...pieces, ...groups, ...drawn, ...links].map(({ id, element }) => [id, element] as const);
  const of = (element: string): string => {
    const found = ids.find((each) => each[1] === element);
    if (!found) throw new Error(`Claude is not told of "${element}".`);
    return found[0];
  };
  return { proposal: { edits: edits(of).map((edit) => ({ ...edit, why: "" })), dropped: 0 }, parts: Object.fromEntries(ids) };
}
const kafka = (more: Partial<Extract<Edit, { do: "add" }>> = {}): Edit => ({ do: "add", id: "n1", part: "Kafka", kind: "event-log", name: "Click log", group: null, near: null, ...more });

/** All five forms. */
const everything = (b: Bench): Shown =>
  proposed(b, (of) => [
    kafka({ group: of("d-group") }),
    { do: "connect", from: of("p-body"), to: "n1", label: "click", later: true },
    { do: "connect", from: "n1", to: of("box"), label: "", later: false },
    { do: "swap", of: of("q-body"), part: "Valkey", kind: "cache" },
    { do: "rename", of: of("q-body"), name: "Click counts" },
    { do: "rename", of: of("g-group"), name: "Core" },
    { do: "rename", of: of("pq"), name: "counts" },
    { do: "remove", of: of("old-body") },
    { do: "remove", of: of(shapeOn(b)) },
  ]);

/** The marks of one form that show, or the one of a thing. */
const marks = (what: Step["do"], of?: string): HTMLElement[] =>
  [...document.querySelectorAll<HTMLElement>(`.layer > .step-mark.${what}`)].filter((mark) => !mark.hidden && (of === undefined || mark.dataset.of === of));
const signs = (mark: HTMLElement | undefined): string => [...(mark?.querySelectorAll<SVGElement>(".sign") ?? [])].map((sign) => sign.dataset.sign).join();
const count = () => (["add", "connect", "remove", "change"] as const).map((what) => `${marks(what).length} ${what}`).join(", ");
const heard = () => document.querySelector('.layer > [role="status"]')?.textContent ?? "";

type Edges = { left: number; top: number; right: number; bottom: number };
const words = ({ left, top, right, bottom }: Edges) => [left, top, right, bottom].map(Math.round).join(" ");
/** Where a box on the board shows in the window. */
function onPage(b: Bench, { x, y, width, height }: Omit<Box, "id">): Edges {
  const [from, to] = [b.hand.onScreen([x, y]), b.hand.onScreen([x + width, y + height])];
  return { left: from.clientX, top: from.clientY, right: to.clientX, bottom: to.clientY };
}
const isNear = (one: Edges | undefined, other: Edges, most = 1.5): boolean => one !== undefined && (["left", "top", "right", "bottom"] as const).every((side) => Math.abs(one[side] - other[side]) <= most);
/** Where a place on the board shows in the window. */
function pageSpot(b: Bench, at: Spot): Spot {
  const { clientX, clientY } = b.hand.onScreen(at);
  return [clientX, clientY];
}
/** The corners of the line that marks a new connection, where they show in the window. None for one that has no mark. */
function linesOf(of: string): Spot[] {
  const line = marks("connect", of)[0]?.querySelector("polyline");
  const matrix = line?.getScreenCTM();
  return line && matrix ? [...line.points].map(({ x, y }): Spot => [matrix.a * x + matrix.e, matrix.d * y + matrix.f]) : [];
}
const wayIn = (way: readonly Spot[]): string => way.map((at) => at.map(Math.round).join()).join(" ");
const isSameWay = (one: readonly Spot[], other: readonly Spot[], most = 1.5): boolean => one.length === other.length && one.every(([x, y], n) => Math.hypot(x - other[n]![0], y - other[n]![1]) <= most);
/** Where an arrow runs on the board, and the middle of its middle stretch, where its words stand. */
const wayOn = (b: Bench, id: string): Spot[] => drawnPoints({ ...the(b, id), points: the(b, id).points! }).map(([x, y]): Spot => [x, y]);
function middleOf(way: readonly Spot[]): Spot {
  const [[ax, ay], [bx, by]] = [way[Math.floor((way.length - 1) / 2)]!, way[Math.ceil((way.length - 1) / 2)]!];
  return [(ax + bx) / 2, (ay + by) / 2];
}

const button = (which: "undo" | "redo") => document.querySelector<HTMLButtonElement>(`[data-testid="button-${which}"]`)!;
/** Whether there is something to undo, and something to redo. */
const history = () => `${button("undo").disabled ? "nothing" : "something"} to undo, ${button("redo").disabled ? "nothing" : "something"} to redo`;

/**
 * The scene as it is saved, but for what Excalidraw itself counts up or draws anew whenever an element is touched, also when
 * an undo gives it back all that it was: the version, its random number, and the time. And what an element says is bound to it
 * is in one order: an undo of Excalidraw puts what comes back in front. The order of the elements is that of the board.
 */
function sceneOf(b: Bench): string {
  type Stored = Record<string, unknown> & { boundElements: { id: string; type: string }[] | null };
  const { elements, appState } = JSON.parse(b.snapshot().scene) as { elements: Stored[]; appState: unknown };
  const inOrder = (bound: Stored["boundElements"]) => bound?.map(({ id, type }) => `${type} ${id}`).sort() ?? null;
  return JSON.stringify([elements.map(({ version: _, versionNonce: __, updated: ___, boundElements, ...kept }) => ({ ...kept, boundElements: inOrder(boundElements) })), appState]);
}
/** In what two such scenes differ: the first few elements, each with what it was and is. */
function other(one: string, two: string): string {
  const parts = (scene: string) => new Map((JSON.parse(scene) as [Record<string, unknown>[]])[0].map((e) => [e.id as string, e]));
  const [was, is] = [parts(one), parts(two)];
  const found = [...new Set([...was.keys(), ...is.keys()])].flatMap((id) => {
    const [before, after] = [was.get(id), is.get(id)];
    if (!before || !after) return [`${id} is ${after ? "new" : "gone"}`];
    return Object.keys({ ...before, ...after }).flatMap((key) => {
      const [had, has] = [JSON.stringify(before[key]), JSON.stringify(after[key])];
      return had === has ? [] : [`${id}.${key} ${had} is ${has}`];
    });
  });
  if (found.length > 0) return found.slice(0, 12).join("; ");
  return one === two ? "all the same" : "the order or the board itself";
}

const wheel = async (b: Bench, more: WheelEventInit) => {
  document.querySelector("canvas.interactive")!.dispatchEvent(new WheelEvent("wheel", { clientX: 640, clientY: 400, bubbles: true, cancelable: true, ...more }));
  await b.hand.quiet();
};
const stepOf = <T extends Step["do"]>(b: Bench, what: T): Extract<Step, { do: T }>[] => (b.bob.view().proposed?.steps ?? []).filter((step): step is Extract<Step, { do: T }> => step.do === what);
/** What the new piece will cover: its icon has its middle where the step says. */
const iconAt = ({ x, y }: { x: number; y: number }) => ({ x: x - PIECE.icon / 2, y: y - PIECE.icon / 2, width: PIECE.icon, height: PIECE.icon });

const marked: Scenario = async ({ open, check }) => {
  const b = await open(board());
  // Something to undo and something to redo, of which a preview must touch neither.
  await b.hand.key("r");
  await b.hand.drag([60, 620], [160, 680]);
  await b.hand.key("r");
  await b.hand.drag([200, 620], [300, 680]);
  await b.hand.undo();
  await b.hand.key("Escape");
  const shown = everything(b);
  const [scene, changes, had, versions] = [b.snapshot().scene, b.changes(), history(), JSON.stringify(b.editor.getSceneElementsIncludingDeleted())];
  check(`before: ${had}`, had === "something to undo, something to redo");

  let reports = 0;
  const stop = b.editor.onChange(() => void reports++);
  b.bob.preview(shown);
  await wait(150);
  stop();
  const view = b.bob.view().proposed;
  check(`all five forms are steps: ${view?.steps.map((step) => step.do).join(" ")}, ${view?.gone} gone`, view?.steps.map((step) => step.do).join(" ") === "add connect connect change change change change remove remove remove" && view.gone === 0);
  check(`Excalidraw drew nothing for them: ${reports} reports`, reports === 0);
  // The connection of the queue goes with it, and the two changes of one piece are one tag.
  check(`each has its marks: ${count()}`, count() === "1 add, 2 connect, 3 remove, 3 change");
  check(`a screen reader hears one line: ${heard()}`, heard() === "What Claude proposes is marked on the board." && [...document.querySelectorAll(".layer > .step-mark")].every((mark) => mark.getAttribute("aria-hidden") === "true"));

  // What each says without its colour.
  const [come] = marks("add", "n1");
  const ring = come && getComputedStyle(come, "::before");
  check(`a new piece has a dashed ring and a plus: ${ring?.borderTopStyle} ${ring?.borderTopWidth}, ${signs(come)}`, ring?.borderTopStyle === "dashed" && parseFloat(ring.borderTopWidth) >= 1.5 && signs(come) === "plus");
  const image = come?.querySelector("img");
  check(`it has its icon and its name: ${come?.textContent}, ${image?.naturalWidth} px`, come?.textContent === "Click log" && (image?.naturalWidth ?? 0) > 0);
  const lines = marks("connect");
  const dashes = lines.map((line) => getComputedStyle(line.querySelector("polyline")!).strokeDasharray);
  check(`a new connection is a dashed line with a plus: ${dashes.join(" and ")}, ${lines.map(signs).join()}`, dashes.every((each) => each !== "none") && lines.every((line) => signs(line) === "plus"));
  check(`and says what is written on it: ${lines.map((line) => line.textContent).join()}`, lines[0]?.textContent === "click" && lines[1]?.textContent === "");
  const [sign, text] = [lines[0]?.querySelector(".sign")?.getBoundingClientRect(), lines[0]?.querySelector(".says > span")?.getBoundingClientRect()];
  check(`the plus stands before the words, and not on them: ${Math.round((text?.left ?? 0) - (sign?.right ?? 0))} px`, sign !== undefined && text !== undefined && text.left >= sign.right + 4);
  check(`what goes has a minus: ${marks("remove").map(signs).join()}`, marks("remove").every((mark) => signs(mark) === "minus"));
  const said = marks("change").map((mark) => `${signs(mark)} ${[...mark.querySelectorAll(".says > span > span")].map((each) => each.textContent).join(" / ")}`);
  check(`what changes says how: ${said.join("; ")}`, said.join("; ") === "change Redis -> Valkey / Valkey -> Click counts; change Services -> Core; change clicks -> counts");

  /** Whether every mark is where its thing is. */
  const follow = (when: string) => {
    const [add] = stepOf(b, "add");
    const icon = marks("add", "n1")[0]?.querySelector("img")?.getBoundingClientRect();
    const wanted = add && onPage(b, iconAt(add));
    check(`${when}: the icon of the new piece at ${icon && words(icon)}, for ${wanted && words(wanted)}`, wanted !== undefined && isNear(icon, wanted));
    for (const [id, parts] of [["old-body", ["old-body"]], [shapeOn(b), live(b).filter((e) => e.id.startsWith("s-")).map((e) => e.id)]] as const) {
      const [place, around] = [marks("remove", id)[0]?.getBoundingClientRect(), onPage(b, enclosing(parts.map((part) => boxOf(the(b, part)))))];
      check(`${when}: ${id} is under a tint at ${place && words(place)}, for ${words(around)}`, isNear(place, around));
    }
    // The cache stands between the service and the new piece, so the line goes round below. The arrow to the queue goes with that.
    const [line, from, zoom] = [linesOf("p-body n1"), the(b, "p-body"), b.editor.getAppState().zoom.value];
    const to = marks("add", "n1")[0]?.getBoundingClientRect();
    const [start, end]: Spot[] = [pageSpot(b, [from.x + from.width / 2, from.y + from.height + 5]), to ? [(to.left + to.right) / 2, to.bottom + 5 * zoom] : [0, 0]];
    const isRound = line.length === 4 && line[1]![1] === line[2]![1] && line[1]![1] > Math.max(start![1], end![1]);
    check(`${when}: the line leads ${wayIn(line)}, from ${wayIn([start!])} to ${wayIn([end!])}`, isRound && isSameWay([line[0]!, line[3]!], [start!, end!]));
  };
  follow("at first");
  const service = the(b, "old-body");
  const at = b.hand.onScreen([service.x + service.width / 2, service.y + 20]);
  check("a press goes through a mark to the canvas", document.elementFromPoint(at.clientX, at.clientY) instanceof HTMLCanvasElement);

  await wheel(b, { deltaX: 40, deltaY: 35 });
  follow("after scrolling");
  await wheel(b, { deltaY: -60, ctrlKey: true });
  follow(`at ${Math.round(b.editor.getAppState().zoom.value * 100)}%`);
  await wheel(b, { deltaY: 160, ctrlKey: true });
  follow(`at ${Math.round(b.editor.getAppState().zoom.value * 100)}%`);

  // None of it is in the drawing, in what is saved, or in a picture of it.
  const [now, held] = [b.snapshot().scene, JSON.stringify(b.editor.getSceneElementsIncludingDeleted())];
  check("the elements are the same, to the last number", held === versions);
  // How far the board is scrolled is no part of what is saved.
  check("the scene that is saved is the same, byte for byte, and nothing was saved", now === scene && b.changes() === changes);
  check(`the undo list is as it was: ${history()}`, history() === had);
  const svg = (await exportToSvg({ elements: b.editor.getSceneElements(), appState: b.editor.getAppState(), files: null })).outerHTML;
  check("a picture of the board knows nothing of it", !svg.includes("Click log") && !svg.includes("Valkey"));
  await b.hand.redo();
  check("what was undone before can still be redone", live(b).filter((e) => e.type === "rectangle" && e.y > 600).length === 2);
  await b.hand.undo();

  // The marks go by the drawing as it is, also in the middle of a drag.
  const piece = the(b, "p-body");
  const grip: Spot = [piece.x + piece.width / 2, piece.y + 20];
  await b.hand.drag(grip, [grip[0] - 20, grip[1] + 60], {}, () => follow("in the middle of a drag"));
  follow("after a drag");
  await b.hand.undo();
  await b.hand.click([500, 300]);

  b.bob.preview(null);
  await wait(60);
  check(`without a proposal there is no mark, and nothing to hear: ${count()} "${heard()}"`, document.querySelectorAll(".layer > .step-mark").length === 0 && heard() === "" && b.bob.view().proposed === null);
  const still = b.snapshot().scene;
  check("and nothing to apply", b.bob.apply() === false && b.snapshot().scene === still);
  // On a board that was just opened, and they stay, to be looked at.
  const fresh = await open(board());
  fresh.bob.preview(everything(fresh));
  await wait(60);
  check(`on a board just opened: ${count()}`, count() === "1 add, 2 connect, 3 remove, 3 change");
};

/** The ends of an arrow, by what holds them. */
const joins = (e: El | undefined) => `${e?.startBinding?.elementId} ${e?.endBinding?.elementId}`;
const isBesideOf = (e: El, end: "start" | "end", on: Box): boolean => {
  const { x, y } = tip(e, end);
  const off = Math.hypot(Math.max(on.x - x, 0, x - on.x - on.width), Math.max(on.y - y, 0, y - on.y - on.height));
  return off > 3 && off < 7;
};
const wordsOn = (b: Bench, id: string): El[] => live(b).filter((e) => e.type === "text" && e.containerId === id);

const applies: Scenario = async ({ open, check }) => {
  const b = await used(open, true, true);
  const [before, shape, shown] = [sceneOf(b), live(b).filter((e) => e.id.startsWith("s-")).map((e) => e.id), everything(b)];
  const had = new Set(live(b).map((e) => e.id));
  check(`a fresh board: ${history()}`, history() === "nothing to undo, nothing to redo");
  b.bob.preview(shown);
  await wait(60);
  const [wanted] = stepOf(b, "add");
  const corrections = b.corrections();
  const did = b.bob.apply();
  await b.hand.quiet();
  check(`it is applied, and the marks are gone: ${did}, ${count()}`, did && b.bob.view().proposed === null && document.querySelectorAll(".layer > .step-mark").length === 0);
  check(`what the rules still find: ${b.wrong().join("; ")}`, b.wrong().length === 0);
  check(`and BOB had nothing to put right after the step: ${b.corrections() - corrections} corrections`, b.corrections() === corrections);

  const come = live(b).filter((e) => !had.has(e.id));
  const body = come.find((e) => bobOf(e)?.role === "body");
  const said = body && bobOf(body);
  if (!body || said?.role !== "body") return check("a new piece", false);
  check(`the new piece is ${said.label}, ${said.technology}`, said.label === "Click log" && said.technology === "Apache Kafka" && said.catalogue === wanted?.entry);
  check("it stands where its mark was, in its group", wanted !== undefined && Math.abs(body.x + body.width / 2 - wanted.x) < 0.01 && body.y + PIECE.icon / 2 === wanted.y && groupOf(body, live(b)) === "d-group");
  const icon = come.find((e) => bobOf(e)?.role === "icon");
  check(`its icon has its picture: ${icon?.fileId}`, icon?.fileId === iconOf(said) && Boolean(b.editor.getFiles()[icon.fileId]));

  const [click, report] = come.filter((e) => e.type === "arrow");
  if (!click || !report) return check(`two new arrows, not ${come.filter((e) => e.type === "arrow").length}`, false);
  check(`they join the pieces: ${joins(click)}, ${joins(report)}`, joins(click) === `p-body ${body.id}` && joins(report) === `${body.id} box`);
  check("each end is beside what holds it", isBesideOf(click, "start", the(b, "p-body")) && isBesideOf(click, "end", body) && isBesideOf(report, "start", body) && isBesideOf(report, "end", the(b, "box")));
  check("what holds them knows of them", [["p-body", click.id], [body.id, click.id], [body.id, report.id], ["box", report.id]].every(([on, id]) => the(b, on!).boundElements?.some((bound) => bound.id === id)));
  check(`one is for later: ${click.strokeStyle}, ${report.strokeStyle}`, click.strokeStyle === "dashed" && report.strokeStyle === "solid" && [click, report].every((e) => e.elbowed && e.startArrowhead === null && e.endArrowhead === "arrow"));
  const [label, none] = [wordsOn(b, click.id), wordsOn(b, report.id)];
  const [middle, place] = [middleOf(wayOn(b, click.id)), label[0] && boxOf(label[0])];
  check(`it has its words, in its middle: ${label.map((e) => e.text).join()}`, label.length === 1 && label[0]?.text === "click" && none.length === 0 && place !== undefined && isSameWay([[place.x + place.width / 2, place.y + place.height / 2]], [middle], 2));
  check("as Excalidraw writes them there: the arrow knows of them, and they of it", click.boundElements?.some((bound) => bound.type === "text" && bound.id === label[0]?.id) === true);

  check("the queue is gone with its arrow and the words on that", !live(b).some((e) => e.id.startsWith("old-") || e.id === "jobs" || e.containerId === "jobs"));
  check("the titled box is gone with all its parts and its title", !live(b).some((e) => shape.includes(e.id) || shape.includes(e.containerId ?? "")));
  const now = bobOf(the(b, "q-body"));
  check(`the cache is another one, with another name: ${JSON.stringify(now)}`, now?.role === "body" && now.catalogue === "valkey" && now.label === "Click counts" && the(b, "q-caption").text === "Click counts");
  check(`the group has its new name: ${the(b, "g-title").text}`, the(b, "g-title").text === "Core");
  check(`the old arrow has its new words: ${wordsOn(b, "pq").map((e) => `${e.text} ${e.originalText}`).join()}`, wordsOn(b, "pq").map((e) => `${e.text} ${e.originalText}`).join() === "counts counts");

  const selected = [...chosen(b.editor.getAppState())].sort().join(" ");
  const its = come.filter((e) => e.type !== "text" || bobOf(e)).map((e) => e.id).sort().join(" ");
  check(`what is new is selected: ${selected}`, selected === its);
  const [area, canvas] = [onPage(b, enclosing(come.map(boxOf))), document.querySelector(".workspace")!.getBoundingClientRect()];
  const palette = document.querySelector(".palette")?.getBoundingClientRect();
  check(`and shows, beside the palette: ${words(area)}`, area.left >= canvas.left && area.top >= canvas.top && area.bottom <= canvas.bottom && area.right <= (palette?.left ?? canvas.right));

  const after = sceneOf(b);
  await b.hand.undo();
  check(`one undo brings back the scene as it was: ${other(before, sceneOf(b))}`, sceneOf(b) === before);
  check(`that was the only step: ${history()}`, history() === "nothing to undo, something to redo");
  check(`what they find then: ${b.wrong().join("; ")}`, b.wrong().length === 0);
  await b.hand.redo();
  check(`redo applies it again: ${other(after, sceneOf(b))}`, sceneOf(b) === after && b.wrong().length === 0);
  await b.hand.undo();
  check(`and it can be undone again: ${other(before, sceneOf(b))}`, sceneOf(b) === before);

  // With another pen: an arrow without right angles, that has its head at the wrong end. Both have something in their way,
  // the cache and the end of the first, and get right angles: without them they could not go round it.
  b.editor.updateScene({ appState: { currentItemArrowType: "round", currentItemStartArrowhead: "dot", currentItemEndArrowhead: null } });
  await b.hand.quiet();
  b.bob.preview(everything(b));
  const again = b.bob.apply();
  await b.hand.quiet();
  const round = live(b).filter((e) => e.type === "arrow" && !had.has(e.id));
  check(`with the pen of the learner it leads the same way: ${round.map((e) => `${joins(e)} ${e.startArrowhead} ${e.endArrowhead} ${wayIn(wayOn(b, e.id))}`).join()}`, again && round.length === 2 && round.every((e) => e.elbowed && e.startArrowhead === null && e.endArrowhead === "arrow" && e.startBinding && e.endBinding));
  check(`what the rules find: ${b.wrong().join("; ")}`, b.wrong().length === 0);
  await b.hand.undo();
  check(`which one undo takes back too: ${other(before, sceneOf(b))}`, sceneOf(b) === before);
};

const gone: Scenario = async ({ open, check }) => {
  const b = await used(open);
  const shown = proposed(b, (of) => [
    kafka({ near: of("p-body") }),
    { do: "connect", from: of("p-body"), to: "n1", label: "click", later: false },
    { do: "connect", from: "n1", to: of("q-body"), label: "count", later: true },
    { do: "swap", of: of("q-body"), part: "Valkey", kind: "cache" },
    { do: "rename", of: of("g-group"), name: "Core" },
  ]);
  b.bob.preview(shown);
  await wait(60);
  check(`at first all of it fits: ${count()}`, count() === "1 add, 2 connect, 0 remove, 2 change" && b.bob.view().proposed?.gone === 0);

  const { x, y, width } = the(b, "q-body");
  await b.hand.click([x + width / 2, y + 20]);
  await b.hand.key("Delete");
  check("the learner erases a piece that it needs", !live(b).some((e) => e.id === "q-body"));
  check(`its marks are gone, and the two changes count: ${count()}, ${b.bob.view().proposed?.gone} gone`, count() === "1 add, 1 connect, 0 remove, 1 change" && b.bob.view().proposed?.gone === 2 && marks("change", "q-body").length === 0);
  // The card in the chat tells how many there are. Another number here would only be a second one.
  check(`the line that is heard is the same: ${heard()}`, heard() === "What Claude proposes is marked on the board.");
  await b.hand.undo();
  check(`an undo brings them back: ${count()}`, count() === "1 add, 2 connect, 0 remove, 2 change" && b.bob.view().proposed?.gone === 0);
  await b.hand.redo();

  const before = sceneOf(b);
  const did = b.bob.apply();
  await b.hand.quiet();
  const body = live(b).find((e) => bobOf(e)?.role === "body" && (bobOf(e) as { label: string }).label === "Click log");
  const made = live(b).filter((e) => e.type === "arrow" && e.endBinding?.elementId === body?.id);
  check(`the rest is applied: ${body?.id}, ${made.map(joins).join()}, ${the(b, "g-title").text}`, did && body !== undefined && made.length === 1 && the(b, "g-title").text === "Core" && !live(b).some((e) => e.startBinding?.elementId === body.id));
  check(`what the rules find: ${b.wrong().join("; ")}`, b.wrong().length === 0);
  await b.hand.undo();
  check(`one undo takes it back: ${other(before, sceneOf(b))}`, sceneOf(b) === before);

  // Excalidraw finds no way for an arrow. It says so by an error, on the canvas on which BOB has put the arrow for that.
  b.bob.preview(shown);
  await wait(60);
  const [{ updateScene, setToast }, { warn }, told, undone] = [b.editor, console, [] as string[], history()];
  const size = b.editor.getSceneElementsIncludingDeleted().length;
  b.editor.updateScene = (now) => {
    if ((now.elements?.length ?? 0) > size) throw new Error("no way");
    updateScene(now);
  };
  b.editor.setToast = (toast) => {
    if (toast) told.push(String(toast.message));
    setToast(toast);
  };
  console.warn = () => undefined;
  try {
    check("a proposal with an arrow for which there is no way is not applied", b.bob.apply() === false);
    await b.hand.quiet();
  } finally {
    Object.assign(b.editor, { updateScene, setToast });
    console.warn = warn;
  }
  const why = "The changes could not be applied. Nothing on the board has changed. Move things a little apart and press Apply again.";
  check(`the learner is told that nothing has changed, and what to do: ${told.join(" | ") || "nothing"}`, told.length === 1 && told[0] === why && document.querySelector(".Toast__message")?.textContent === told[0]);
  check(`and nothing has: ${other(before, sceneOf(b))}, ${history()}`, sceneOf(b) === before && history() === undone && b.wrong().length === 0);
  check(`its marks are still there, for another try: ${count()}`, count() === "1 add, 1 connect, 0 remove, 1 change");
  const isDone = b.bob.apply();
  await b.hand.quiet();
  check(`which can be made at once: ${count()}`, isDone && sceneOf(b) !== before && b.bob.view().proposed === null);
  await b.hand.undo();

  // Nothing of it is left at all.
  b.bob.preview({ ...shown, proposal: { edits: shown.proposal.edits.slice(3, 4), dropped: 0 } });
  await wait(60);
  const had = history();
  check(`a proposal of which nothing fits shows nothing, and says how much: ${count()}, ${b.bob.view().proposed?.gone} gone`, count() === "0 add, 0 connect, 0 remove, 0 change" && b.bob.view().proposed?.gone === 1 && heard() === "");
  check("it cannot be applied, and makes no step", b.bob.apply() === false && sceneOf(b) === before && history() === had);
};

const busy: Scenario = async ({ open, check }) => {
  const b = await used(open);
  const change = (): Shown => proposed(b, (of) => [kafka({ group: of("d-group") }), { do: "connect", from: of("p-body"), to: "n1", label: "click", later: false }]);
  const isApplied = () => live(b).some((e) => bobOf(e)?.role === "body" && (bobOf(e) as { label: string }).label === "Click log");

  // In the middle of a text.
  const before = sceneOf(b);
  b.bob.preview(change());
  await b.hand.key("t");
  await b.hand.click([500, 520]);
  await b.hand.type("Half a word");
  const typing = b.editor.getAppState().editingTextElement !== null;
  const did = b.bob.apply();
  await b.hand.quiet();
  const text = () => live(b).some((e) => e.text === "Half a word");
  check("a text that is being typed is ended, and the proposal is applied", typing && did && b.editor.getAppState().editingTextElement === null && text() && isApplied());
  check(`what the rules find: ${b.wrong().join("; ")}`, b.wrong().length === 0);
  await b.hand.undo();
  check("one undo takes the proposal back, and not the text", text() && !isApplied());
  await b.hand.undo();
  check(`the next one takes the text: ${other(before, sceneOf(b))}`, !text() && sceneOf(b) === before);

  // In the middle of a line of clicks.
  b.bob.preview(change());
  await b.hand.key("l");
  await b.hand.click([420, 620]);
  await b.hand.click([520, 660]);
  await b.hand.hover([600, 620]);
  const drawing = b.editor.getAppState().multiElement !== null;
  const again = b.bob.apply();
  await b.hand.quiet();
  const line = () => live(b).find((e) => e.type === "line" && !bobOf(e));
  check(`a line of clicks is ended where it was: ${line()?.points?.length} points`, drawing && again && b.editor.getAppState().multiElement === null && line()?.points?.length === 2 && isApplied());
  check("and the selection tool is in hand", b.editor.getAppState().activeTool.type === "selection");
  await b.hand.undo();
  check("one undo takes the proposal back, and not the line", line() !== undefined && !isApplied());
  // Two, as after Escape: Excalidraw makes a step of its own of having selected it.
  await b.hand.undo();
  await b.hand.undo();
  check(`the next ones take the line: ${other(before, sceneOf(b))}`, line() === undefined && sceneOf(b) === before);

  // With the eraser in hand, for which BOB locks the groups.
  await b.hand.key("e");
  b.bob.preview(proposed(b, (of) => [{ do: "connect", from: of("box"), to: of("d-group"), label: "", later: false }]));
  await wait(60);
  const { gone: missing } = b.bob.view().proposed ?? {};
  check(`with the eraser in hand a connection to a group shows as with any other tool: ${count()}, ${missing} gone`, the(b, "d-group").locked === true && count() === "0 add, 1 connect, 0 remove, 0 change" && missing === 0);
  const joined = b.bob.apply();
  await b.hand.quiet();
  check("and is applied", joined && live(b).some((e) => joins(e) === "box d-group") && b.wrong().length === 0);
};

/** Words on an arrow are the ones that a hand writes there: on one with none, instead of others, and none at all. */
const writing: Scenario = async ({ open, check }) => {
  const long = "asks for the long address of a short link";
  const scene = () => {
    const [p, q, r] = [piece("p", "service", "Link service", 0, 0), piece("q", "redis", "Redis", 260, 0), piece("r", "queue", "Queue", 260, 320)];
    return stored([...p, ...q, ...r, arrow("beside", p, q), arrow("bent", q, r), arrow("said", p, r, "jobs")]);
  };
  /** An arrow and its words, but for what is another one each time. The words get an id by chance. */
  const written = (b: Bench, id: string): string => {
    const all = (JSON.parse(b.snapshot().scene) as { elements: (Record<string, unknown> & { id: string; containerId?: string | null; boundElements: { type: string }[] | null })[] }).elements;
    const at = all.findIndex((e) => e.id === id);
    const kept = all.filter((e) => e.id === id || e.containerId === id);
    const isBehind = kept.length < 2 || all[at + 1]?.containerId === id;
    return JSON.stringify([isBehind, ...kept.map(({ id: _, version: __, versionNonce: ___, updated: ____, seed: _____, index: ______, boundElements, ...rest }) => ({ ...rest, bound: boundElements?.map(({ type }) => type) ?? [] }))]);
  };
  const byHand = async (b: Bench, id: string, text: string) => {
    const [from, to] = [tip(the(b, id), "start"), tip(the(b, id), "end")];
    const points = the(b, id).points!;
    // Its own middle, by its length: where Excalidraw has the words.
    const lengths = points.slice(1).map(([x, y], n) => Math.hypot(x! - points[n]![0]!, y! - points[n]![1]!));
    let left = lengths.reduce((sum, each) => sum + each, 0) / 2;
    let at: Spot = [(from.x + to.x) / 2, (from.y + to.y) / 2];
    for (const [n, length] of lengths.entries()) {
      if (left <= length) {
        const [[ax, ay], [bx, by]] = [points[n]! as [number, number], points[n + 1]! as [number, number]];
        at = [the(b, id).x + ax + ((bx - ax) * left) / length, the(b, id).y + ay + ((by - ay) * left) / length];
        break;
      }
      left -= length;
    }
    await b.hand.doubleClick(at);
    if (b.editor.getAppState().editingTextElement === null) throw new Error(`No text is being written on "${id}".`);
    await b.hand.type(text);
    await b.hand.key("Escape");
    await b.hand.click([-120, 500]);
  };
  const byBob = async (b: Bench, id: string, text: string) => {
    b.bob.preview(proposed(b, (of) => [{ do: "rename", of: of(id), name: text }]));
    const did = b.bob.apply();
    await b.hand.quiet();
    if (!did) throw new Error(`Nothing was written on "${id}".`);
  };
  for (const [id, text] of [["beside", "reads"], ["beside", long], ["bent", long], ["said", "counts"], ["said", long]] as const) {
    const b = await open(scene());
    await byHand(b, id, text);
    const wanted = written(b, id);
    const c = await open(scene());
    const before = sceneOf(c);
    await byBob(c, id, text);
    check(`"${text}" on ${id} is as a hand writes it: ${written(c, id) === wanted ? "the same" : `${written(c, id)} and not ${wanted}`}`, written(c, id) === wanted && c.wrong().length === 0);
    await c.hand.undo();
    check(`which one undo takes back: ${other(before, sceneOf(c))}`, wordsOn(c, id).map((e) => e.text).join() === (id === "said" ? "jobs" : "") && history() === "nothing to undo, something to redo");
  }
  // No proposal asks for this: a connection without a name keeps the one that it has.
  const b = await open(scene());
  await byHand(b, "said", "");
  const wanted = written(b, "said");
  const c = await open(scene());
  c.editor.updateScene({ elements: writtenOn("said", "", c.editor.getSceneElementsIncludingDeleted(), c.editor.getAppState()) });
  await c.hand.quiet();
  check(`no words are as a hand leaves it: ${written(c, "said") === wanted ? "the same" : `${written(c, "said")} and not ${wanted}`}`, written(c, "said") === wanted && wordsOn(c, "said").length === 0 && c.wrong().length === 0);
};

type Parts = Parameters<typeof stored>[0];
const LONG = "checks and increments the counter for each key and minute";
const connect = (from: string, to: string, label: string, later = false): Edit => ({ do: "connect", from, to, label, later });
/** Pieces in a row, each with an arrow to the next. */
function row(count: number, apart: number): Parts {
  const pieces = ["service", "redis", "queue", "database"].slice(0, count).map((part, n) => piece(`p${n}`, part, ["Link service", "Redis", "Click queue", "Links"][n]!, 40 + n * apart, 90));
  return [...pieces.slice(1).map((next, n) => arrow(`a${n}`, pieces[n]!, next, "reads")), ...pieces.flat()];
}
function column(count: number, said = "reads"): Parts {
  const pieces = ["service", "redis", "queue"].slice(0, count).map((part, n) => piece(`p${n}`, part, ["Link service", "Redis", "Click queue"][n]!, 40, 40 + n * 160));
  return [...pieces.slice(1).map((next, n) => arrow(`a${n}`, pieces[n]!, next, said)), ...pieces.flat()];
}
function aslant(): Parts {
  const [from, to] = [piece("p0", "service", "Link service", 300, 100), piece("p1", "database", "Links", 460, 300)];
  return [arrow("a0", from, to, "get"), ...from, ...to];
}
/** The boards on which a new arrow has something in its way, each with what Claude proposes there. */
const crowded = (): Readonly<Record<string, readonly [Parts, (of: (element: string) => string, b: Bench) => Edit[]]>> => ({
  "a new piece at the end of a row, and an arrow to it from two others": [
    [...group("g", "plain", "Core", 0, 0, 0, 760, 240), ...row(3, 200)],
    (of) => [kafka({ near: of("p2-body"), group: of("g-group") }), connect(of("p0-body"), "n1", "clicks", true), connect(of("p1-body"), "n1", "counts")],
  ],
  "a column, from the first to the third": [column(3), (of) => [connect(of("p0-body"), of("p2-body"), "clicks")]],
  "back along a row": [row(3, 200), (of) => [connect(of("p2-body"), of("p0-body"), "invalidates")]],
  "both ways between two": [row(2, 260), (of) => [connect(of("p1-body"), of("p0-body"), "invalidates")]],
  "both ways between two in a column": [column(2), (of) => [connect(of("p1-body"), of("p0-body"), "hit")]],
  "both ways between two in a column, without words on the way back": [column(2, "on a miss"), (of) => [connect(of("p1-body"), of("p0-body"), "")]],
  "both ways between two in a column, with long words": [column(2, "on a miss"), (of) => [connect(of("p1-body"), of("p0-body"), "invalidates cached link")]],
  "both ways between two in a column, with many words on both": [column(2, "asks for the long address of a short link"), (of) => [connect(of("p1-body"), of("p0-body"), LONG)]],
  "two ways back between two in a column": [column(2, "on a miss"), (of) => [connect(of("p1-body"), of("p0-body"), "invalidates cached link"), kafka({ near: of("p1-body") }), connect("n1", of("p0-body"), "tells of each change")]],
  "back beside a short word, between two that lie aslant": [aslant(), (of) => [connect(of("p1-body"), of("p0-body"), "")]],
  "two that nearly touch": [[...piece("p0", "service", "Link service", 40, 90), ...piece("p1", "redis", "Redis", 115, 90)], (of) => [connect(of("p0-body"), of("p1-body"), "")]],
  "names that change, and the way below them": [
    row(3, 200),
    (of) => [{ do: "rename", of: of("p0-body"), name: "Sessions and rate limits" }, connect(of("p0-body"), of("p2-body"), "clicks"), { do: "rename", of: of("p1-body"), name: "Links" }],
  ],
  "a longer name, and a way back beside it": [column(2, "on a miss"), (of) => [connect(of("p1-body"), of("p0-body"), "invalidates cached link"), { do: "rename", of: of("p1-body"), name: "Shared link cache" }]],
  "many words on the way to a new piece": [piece("p0", "service", "Link service", 40, 90), (of) => [kafka({ near: of("p0-body") }), connect(of("p0-body"), "n1", LONG)]],
  "many words, and room for the new piece only below": [
    [...piece("p0", "service", "Link service", 40, 90), box("right", 180, 80), box("right2", 300, 80), box("right3", 420, 80), box("right4", 540, 80)],
    (of) => [kafka({ near: of("p0-body") }), connect(of("p0-body"), "n1", LONG)],
  ],
  "a cache near one end of an arrow": [row(2, 300), (of) => [kafka({ near: of("p0-body") }), connect(of("p0-body"), "n1", "look up")]],
  "two pieces close to each other, and words that are longer than the way": [[...piece("p0", "service", "Link service", 40, 90), ...piece("p1", "redis", "Redis", 180, 90)], (of) => [connect(of("p0-body"), of("p1-body"), "publish click event")]],
  "a drawn box in the angle between two": [[...piece("p0", "service", "Link service", 40, 40), ...piece("p1", "redis", "Redis", 440, 300), box("box", 250, 140)], (of) => [connect(of("p0-body"), of("p1-body"), "reads")]],
  "a cylinder beyond a piece": [
    [...row(2, 200), ...shapeSkeletons({ owner: "s", shape: "cylinder", x: 480, y: 60, ink })],
    (of, b) => [connect(of("p0-body"), of(shapeOn(b)), "stores")],
  ],
});

type Place = Omit<Box, "id">;
const isMeeting = (one: Place, two: Place): boolean => one.x < two.x + two.width && two.x < one.x + one.width && one.y < two.y + two.height && two.y < one.y + one.height;
/** The stretches of an arrow with right angles, as boxes that are so much wider than its line on each side. */
const stretchesOn = (b: Bench, id: string, more: number): Place[] =>
  wayOn(b, id).flatMap((at, n, way) => (n ? [enclosing([way[n - 1]!, at].map(([x, y]) => ({ x: x - more, y: y - more, width: 2 * more, height: 2 * more })))] : []));

/** On what an arrow lies: things that it does not lead to, words, what is under its own words, and other arrows. */
function inWayOf(b: Bench, id: string): string {
  const e = the(b, id);
  const ends = [e.startBinding?.elementId, e.endBinding?.elementId];
  // A part of the cylinder that holds no end belongs to it all the same.
  const isEnd = ({ id: its }: El) => ends.some((end) => end === its || (end?.startsWith("s-") && its.startsWith("s-")));
  // A body is all that shows of its piece, and a group is open.
  const solid = live(b).filter((each) => each.type !== "arrow" && each.containerId !== id && !["group", "icon", "caption"].includes(roleOf(each) ?? ""));
  const line = stretchesOn(b, id, 0.5);
  const over = solid.filter((each) => !isEnd(each) && line.some((stretch) => isMeeting(stretch, boxOf(each))));
  const others = live(b).filter((each) => each.type === "arrow" && each.id !== id);
  const under = wordsOn(b, id).flatMap((said) => [
    ...solid.filter((each) => isMeeting(boxOf(said), boxOf(each))),
    ...others.filter((each) => stretchesOn(b, each.id, 0.5).some((stretch) => isMeeting(boxOf(said), stretch))),
  ]);
  const along = others.filter((each) =>
    stretchesOn(b, each.id, 1).some((its) =>
      line.some((stretch) => {
        const [wide, high] = [Math.min(its.x + its.width, stretch.x + stretch.width) - Math.max(its.x, stretch.x), Math.min(its.y + its.height, stretch.y + stretch.height) - Math.max(its.y, stretch.y)];
        return Math.min(wide, high) > 0 && Math.max(wide, high) > 8;
      }),
    ),
  );
  const named = (what: string, found: readonly El[]) => (found.length ? [`${what} ${found.map((each) => each.id).join()}`] : []);
  return [...named("runs over", over), ...named("has its words on", under), ...named("lies on", along)].join("; ");
}

/**
 * The scene but for the places of the words on arrows. Excalidraw 0.18.1 draws those by the way of their arrow. While a piece is
 * dragged it leaves the place that is saved as it was, and an undo or a redo brings that up to date.
 */
function butForWords(scene: string): string {
  const [elements, board] = JSON.parse(scene) as [Record<string, unknown>[], unknown];
  const arrows = new Set(elements.filter((e) => e.type === "arrow").map((e) => e.id));
  return JSON.stringify([elements.map((e) => (e.type === "text" && arrows.has(e.containerId) ? { ...e, x: 0, y: 0 } : e)), board]);
}
/** Whether two scenes are the same but for numbers that are a hair off each other. */
function isNearly(one: string, two: string): boolean {
  const same = (a: unknown, b: unknown): boolean => {
    if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 0.02;
    if (typeof a !== "object" || typeof b !== "object" || !a || !b) return a === b;
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].every((key) => same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
  };
  return same(JSON.parse(one), JSON.parse(two));
}
/** A place in the window as one on the board. */
function boardSpot(b: Bench, [left, top]: Spot): Spot {
  const { scrollX, scrollY, zoom, offsetLeft, offsetTop } = b.editor.getAppState();
  return [(left - offsetLeft) / zoom.value - scrollX, (top - offsetTop) / zoom.value - scrollY];
}
const middleIn = ({ left, top, right, bottom }: Edges): Spot => [(left + right) / 2, (top + bottom) / 2];

/** How many stretches of an arrow stay where they were put, by a hand or by BOB. */
const keptOn = (b: Bench, id: string): number => (the(b, id).fixedSegments ?? []).length;
/** What is wrong with an arrow that was between these two: it is not held by them any more, runs through one, or its words are not on it. "" for nothing. */
function astray(b: Bench, id: string, held: string): string {
  const e = the(b, id);
  if (joins(e) !== held) return `held by ${joins(e)}`;
  const [from, to] = [the(b, e.startBinding!.elementId), the(b, e.endBinding!.elementId)];
  const through = [from, to].filter((on) => stretchesOn(b, id, 0.5).some((stretch) => isMeeting(stretch, boxOf(on)))).map((on) => `runs through ${on.id}`);
  const loose = [isBesideOf(e, "start", from) ? [] : "begins elsewhere", isBesideOf(e, "end", to) ? [] : "ends elsewhere"].flat();
  // While its stretch stays, the place of its words that is saved is the old one, as in `butForWords`.
  const [said, middle] = [wordsOn(b, id)[0], middleOf(wayOn(b, id))];
  const isOff = said && keptOn(b, id) === 0 && !isSameWay([middleIn(edgesOf(boxOf(said)))], [middle], 2);
  return [...through, ...loose, ...(isOff ? ["its words are elsewhere"] : [])].join(", ");
}
const edgesOf = ({ x, y, width, height }: Place): Edges => ({ left: x, top: y, right: x + width, bottom: y + height });

/** The learner moves what an arrow that goes wide is attached to: across its stretch, away from that, along it, and both together. */
async function movedAside(b: Bench, id: string, check: Parameters<Scenario>[0]["check"]): Promise<void> {
  const [way, held] = [wayOn(b, id), joins(the(b, id))];
  const ends = [the(b, id).startBinding!.elementId, the(b, id).endBinding!.elementId] as const;
  // The stretch lies at one x and goes up and down, or at one y.
  const isUpright = Math.abs(way[1]![0] - way[2]![0]) < 1;
  const [k, along] = isUpright ? ([0, 1] as const) : ([1, 0] as const);
  const out = 140 * Math.sign(way[1]![k] - way[0]![k]);
  /** Along the stretch, away from the other one: they must not come to lie on each other. */
  const off = 100 * Math.sign(way[1]![along] - way[2]![along]);
  const now = () => butForWords(sceneOf(b));
  const settled = now();
  const moves = [
    ["towards its stretch", [0], out, 0], ["towards its stretch", [1], out, 0], ["away from it", [0], -out, 0], ["away from it", [1], -out, 0],
    ["along it", [0], 0, off], ["along it", [1], 0, -off], ["towards its stretch", [0, 1], out, 0],
  ] as const;
  for (const [what, which, across, down] of moves) {
    const on = which.map((n) => ends[n]!);
    const grips = on.map((each): Spot => [the(b, each).x + the(b, each).width / 2, the(b, each).y + 20]);
    await b.hand.click([-60, -60]);
    if (grips.length > 1) for (const [n, grip] of grips.entries()) await b.hand.click(grip, { shiftKey: n > 0 });
    const [x, y] = grips.at(-1)!;
    const places = on.map((each) => the(b, each)[isUpright ? "x" : "y"]);
    await b.hand.drag([x, y], isUpright ? [x + across, y + down] : [x + down, y + across]);
    const isMoved = on.every((each, n) => Math.abs(the(b, each)[isUpright ? "x" : "y"] - places[n]! - across) < 0.01);
    const wrong = [astray(b, id, held), ...b.wrong()].filter(Boolean).join("; ");
    check(`  ${on.join(" and ")} ${what}: ${wayIn(wayOn(b, id))}, ${wrong || "whole"}`, isMoved && wrong === "");
    await b.hand.undo();
    check(`  one undo brings it back: ${other(settled, now())}`, now() === settled && keptOn(b, id) === 1 && isSameWay(way, wayOn(b, id), 0.1) && b.wrong().length === 0);
  }
}

/** A new arrow goes round what stands between the two, on the way that its mark had, and stays whole when they are moved. */
const around: Scenario = async ({ open, check }) => {
  /** Each piece moved and put back, as in `used`: Excalidraw has found the ways of all the arrows itself then. */
  const worn = async (parts: Parts): Promise<Bench> => {
    const first = await open(stored(parts));
    for (const { x, y, width } of live(first).filter((e) => roleOf(e) === "body").map(boxOf)) {
      await first.hand.click([x + width / 2, y + 20]);
      await first.hand.key("ArrowRight");
      await first.hand.key("ArrowLeft");
    }
    return open(first.snapshot().scene);
  };
  for (const [name, [parts, edits]] of Object.entries(crowded())) {
    const b = await worn(parts);
    const [before, had, shown] = [sceneOf(b), new Set(live(b).map((e) => e.id)), proposed(b, (of) => edits(of, b))];
    b.bob.preview(shown);
    await wait(60);
    const lines = marks("connect").map((mark) => ({ way: linesOf(mark.dataset.of!).map((at) => boardSpot(b, at)), says: boardSpot(b, middleIn(mark.querySelector(".says")!.getBoundingClientRect())) }));
    const corrections = b.corrections();
    const did = b.bob.apply();
    await b.hand.quiet();
    const come = live(b).filter((e) => e.type === "arrow" && !had.has(e.id)).map(({ id }) => the(b, id));
    const labels = shown.proposal.edits.flatMap((edit) => (edit.do === "connect" ? [edit.label] : []));
    check(`${name}: ${come.map(({ id }) => wayIn(wayOn(b, id))).join(" and ")}`, did && come.length === labels.length);
    for (const [n, e] of come.entries()) {
      const [found, mark, said] = [inWayOf(b, e.id), lines[n], wordsOn(b, e.id)[0]];
      check(`  in the way of ${joins(e)}: ${found || "nothing"}`, found === "");
      check(`  it has the way of its mark: ${wayIn(mark?.way ?? [])}`, mark !== undefined && isSameWay(mark.way, wayOn(b, e.id)));
      const place = said && boxOf(said);
      const isThere = place ? mark !== undefined && isSameWay([mark.says], [[place.x + place.width / 2, place.y + place.height / 2]], 2) : labels[n] === "";
      check(`  and its words are where the mark had them: ${said?.text?.replaceAll("\n", " / ") ?? "none"}`, isThere);
    }
    check(`  the rules find nothing, and put nothing right: ${b.wrong().join("; ")}`, b.wrong().length === 0 && b.corrections() === corrections);
    // Where a piece gets another size, Excalidraw finds the ways at it anew with each undo, also when that is all that was done.
    const isSame = shown.proposal.edits.some((edit) => edit.do === "rename") ? isNearly : (one: string, two: string) => one === two;
    const after = sceneOf(b);
    await b.hand.undo();
    check(`  one undo takes it back: ${other(before, sceneOf(b))}`, isSame(before, sceneOf(b)) && b.wrong().length === 0);
    await b.hand.redo();
    check(`  a redo brings it again: ${other(after, sceneOf(b))}`, isSame(after, sceneOf(b)) && b.wrong().length === 0);

    // The learner moves the piece at which it begins or ends.
    await b.hand.click([-60, -60]);
    const now = () => butForWords(sceneOf(b));
    const [settled, body] = [now(), the(b, "p0-body")];
    const grip: Spot = [body.x + body.width / 2, body.y + 20];
    await b.hand.drag(grip, [grip[0] - 30, grip[1] + 40]);
    const isHeld = () => come.every((e) => joins(live(b).find(({ id }) => id === e.id)) === joins(e));
    check(`  p0 is moved, and it is still held: ${come.map(({ id }) => wayIn(wayOn(b, id))).join(" and ")}`, Math.abs(the(b, "p0-body").y - body.y - 40) < 0.01 && isHeld() && b.wrong().length === 0);
    const moved = now();
    await b.hand.undo();
    check(`  an undo puts it back: ${other(settled, now())}`, now() === settled && isHeld() && b.wrong().length === 0);
    await b.hand.redo();
    check(`  and a redo moves it again: ${other(moved, now())}`, now() === moved && isHeld() && b.wrong().length === 0);
    await b.hand.undo();
    for (const { id } of come) if (keptOn(b, id) > 0) await movedAside(b, id, check);
  }

  // Moved in another way than by a drag, and a stretch that a hand has put through a piece.
  const wide = async (): Promise<[Bench, string]> => {
    const b = await worn([...column(2, "on a miss"), ...piece("far", "queue", "Click queue", 440, 420)]);
    const had = new Set(live(b).map((e) => e.id));
    b.bob.preview(proposed(b, (of) => [connect(of("p1-body"), of("p0-body"), "invalidates cached link")]));
    b.bob.apply();
    await b.hand.quiet();
    await b.hand.click([-60, -60]);
    const { id } = live(b).find((e) => e.type === "arrow" && !had.has(e.id))!;
    if (keptOn(b, id) !== 1) throw new Error(`The way back does not go wide: ${wayIn(wayOn(b, id))}`);
    return [b, id];
  };
  const gripOf = (b: Bench, id: string): Spot => [the(b, id).x + the(b, id).width / 2, the(b, id).y + 20];
  const moves: Readonly<Record<string, (b: Bench) => Promise<void>>> = {
    "by the arrow keys": async (b) => {
      await b.hand.click(gripOf(b, "p0-body"));
      await b.hand.hold("ArrowRight", { shiftKey: true }, 28);
      await b.hand.letUp("ArrowRight");
    },
    "to line it up": async (b) => {
      await b.hand.click(gripOf(b, "p0-body"));
      await b.hand.click(gripOf(b, "far-body"), { shiftKey: true });
      b.bob.align("right");
      await b.hand.quiet();
    },
  };
  for (const [how, move] of Object.entries(moves)) {
    const [b, id] = await wide();
    const [settled, was, held] = [butForWords(sceneOf(b)), the(b, "p0-body").x, joins(the(b, id))];
    await move(b);
    const wrong = [astray(b, id, held), ...b.wrong()].filter(Boolean).join("; ");
    check(`p0 is moved ${how}, by ${Math.round(the(b, "p0-body").x - was)}: ${wayIn(wayOn(b, id))}, ${wrong || "whole"}`, the(b, "p0-body").x - was > 130 && wrong === "");
    const moved = butForWords(sceneOf(b));
    await b.hand.undo();
    check(`  one undo brings it back: ${other(settled, butForWords(sceneOf(b)))}`, butForWords(sceneOf(b)) === settled && keptOn(b, id) === 1 && b.wrong().length === 0);
    await b.hand.redo();
    check(`  and a redo moves it again: ${other(moved, butForWords(sceneOf(b)))}`, butForWords(sceneOf(b)) === moved && b.wrong().length === 0);
  }
  const [mine, id] = await wide();
  const isThrough = (b: Bench) => ["p0-body", "p1-body"].some((on) => stretchesOn(b, id, 0.5).some((stretch) => isMeeting(stretch, boxOf(the(b, on)))));
  const [x, y] = middleOf(wayOn(mine, id));
  await mine.hand.click([x, y]);
  await mine.hand.drag([x, y], [the(mine, "p0-body").x + 40, y]);
  const put = wayOn(mine, id);
  check(`a hand puts the stretch through its pieces: ${wayIn(put)}`, keptOn(mine, id) > 0 && isThrough(mine));
  await mine.hand.click([-60, -60]);
  const from = gripOf(mine, "p0-body");
  await mine.hand.drag(from, [from[0] + 12, from[1]]);
  check(`  and with p0 moved a little it stays there: ${wayIn(wayOn(mine, id))}`, keptOn(mine, id) > 0 && isThrough(mine));

  // With a pen without right angles an arrow cannot go round, so where something is in its way it gets them.
  for (const [name, isInWay] of [["back along a row", true], ["to a new piece", false]] as const) {
    const b = await open(stored(row(isInWay ? 3 : 1, 200)));
    const edits = (of: (element: string) => string) => (isInWay ? [connect(of("p2-body"), of("p0-body"), "invalidates")] : [kafka({ near: of("p0-body") }), connect(of("p0-body"), "n1", "clicks")]);
    b.bob.preview(proposed(b, edits));
    b.editor.updateScene({ appState: { currentItemArrowType: "round" } });
    await b.hand.quiet();
    await wait(60);
    const had = new Set(live(b).map((e) => e.id));
    const [line] = marks("connect").map((mark) => linesOf(mark.dataset.of!).map((at) => boardSpot(b, at)));
    const did = b.bob.apply();
    await b.hand.quiet();
    const made = live(b).find((e) => e.type === "arrow" && !had.has(e.id))!;
    check(`with a round pen, ${name}: ${wayIn(wayOn(b, made.id))}, its mark ${wayIn(line ?? [])}, ${made.elbowed ? "with" : "without"} right angles`, did && made.elbowed === isInWay && isSameWay(line ?? [], wayOn(b, made.id)) && inWayOf(b, made.id) === "" && b.wrong().length === 0);
  }

  // More than the window shows: the board is zoomed out for it, and that is no step.
  const b = await open(stored(row(1, 200)), true, true);
  const eight = Array.from({ length: 8 }, (_, n) => n + 1);
  const chain = (of: (element: string) => string): Edit[] => eight.flatMap((n) => [kafka({ id: `n${n}`, near: n > 1 ? `n${n - 1}` : of("p0-body") }), connect(n > 1 ? `n${n - 1}` : of("p0-body"), `n${n}`, "adds")]);
  const [before, had] = [sceneOf(b), new Set(live(b).map((e) => e.id))];
  b.bob.preview(proposed(b, chain));
  await wait(60);
  const did = b.bob.apply();
  await b.hand.quiet();
  const [canvas, palette, panel] = [".workspace", ".palette", ".App-menu__left"].map((what) => document.querySelector(what)?.getBoundingClientRect());
  const area = onPage(b, enclosing(live(b).filter((e) => !had.has(e.id)).map(boxOf)));
  const zoom = () => b.editor.getAppState().zoom.value;
  check(`eight new pieces show, at ${Math.round(zoom() * 100)}%: ${words(area)}, beside the panel until ${panel?.right} and the palette from ${palette?.left}`, did && zoom() < 1 && zoom() >= 0.6 && area.left >= (panel?.right ?? 0) && area.right <= (palette?.left ?? canvas!.right) && area.top >= canvas!.top && area.bottom <= canvas!.bottom);
  await b.hand.undo();
  check(`one undo takes them back, and it is no step to zoom: ${other(before, sceneOf(b))}, ${history()}`, sceneOf(b) === before && history() === "nothing to undo, something to redo");
  const far = zoom();
  b.bob.preview(proposed(b, (of) => [kafka({ near: of("p0-body") })]));
  b.bob.apply();
  await b.hand.quiet();
  check(`and never in: ${Math.round(zoom() * 100)}%`, zoom() === far);
};

export const PROPOSED: Readonly<Record<string, Scenario>> = { proposed: marked, applies, applygone: gone, applybusy: busy, applywords: writing, applyaround: around };
