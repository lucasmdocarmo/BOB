// Whole solutions on a board: that nothing on it lies on anything else, and that all comes where it was marked. In Node the ways are
// only worked out; here Excalidraw leads the arrows itself, in its own letters.
import { groupSkeletons } from "../pieces/group.ts";
import { bobOf, boxOf, drawnPoints, enclosing, roleOf, type Box, type El, type Point } from "../pieces/bob.ts";
import { LOOKS } from "../pieces/look.ts";
import type { Mark } from "../pieces/proposed.ts";
import { chanceOf } from "./chance.ts";
import { countOf, judged } from "./judged.ts";
import { live, stored, type Bench, type Scenario } from "./scenarios.ts";
import { SOLUTIONS, type Solution } from "./solutions.ts";

type Check = (what: string, right: boolean) => void;
type Parts = Readonly<Record<string, string>>;
const bodies = (b: Bench): readonly El[] => live(b).filter((e) => roleOf(e) === "body");
const isAt = (one: Omit<Box, "id">, other: Omit<Box, "id">): boolean => (["x", "y", "width", "height"] as const).every((key) => Math.abs(one[key] - other[key]) < 1);
type Seen = readonly (readonly [string, readonly number[]])[];
const seen = (b: Bench): Seen => live(b).map(({ id, x, y, width, height, points }) => [id, [x, y, width, height, ...(points ?? []).flatMap((at) => at.map((n) => n ?? 0))]]);
/** The same for the eye. An undo makes Excalidraw lead a held arrow anew, and that moves its end by some thousandths of a px. */
const isSame = (one: Seen, other: Seen): boolean =>
  one.length === other.length && one.every(([id, at], n) => id === other[n]![0] && at.length === other[n]![1].length && at.every((x, k) => Math.abs(x - other[n]![1][k]!) < 0.05));

/** What the judge says of the board as it is. The words of an arrow show in the middle of its way. */
function judge(b: Bench) {
  const all = live(b);
  const pieces = all.filter((e) => roleOf(e) === "body" || roleOf(e) === "tag").map((e) => ({ id: bobOf(e)?.role === "body" ? e.id : `tag ${e.id}`, box: boxOf(e) }));
  const arrows = all.flatMap((e) => {
    if (e.type !== "arrow" || !e.points) return [];
    const way = drawnPoints({ ...e, points: e.points });
    const text = all.find((each) => each.type === "text" && each.containerId === e.id);
    const half = (way.length - 1) / 2;
    const [[ax, ay], [bx, by]] = [way[Math.floor(half)]!, way[Math.ceil(half)]!];
    const words = text ? { x: (ax + bx - text.width) / 2, y: (ay + by - text.height) / 2, width: text.width, height: text.height } : null;
    return [{ id: e.id, from: e.startBinding?.elementId ?? "", to: e.endBinding?.elementId ?? "", way, words }];
  });
  return judged({ pieces, arrows });
}

/** Marks a solution and applies it. Gives the body of each new piece by its key, and notes whether all came where the marks were. */
async function put(b: Bench, { edits }: Solution, parts: Parts, check: Check, within = 150): Promise<Parts> {
  const began = performance.now();
  b.bob.preview({ proposal: { edits: edits.map((edit) => ({ ...edit, why: "" })), dropped: 0 }, parts });
  const took = performance.now() - began;
  await b.hand.quiet();
  const marks: readonly Mark[] = b.bob.view().proposed?.marks ?? [];
  const before = new Set(live(b).map((e) => e.id));
  check("it is applied", b.bob.apply());
  await b.hand.quiet(200);
  const fresh = bodies(b).filter((e) => !before.has(e.id));
  const made: Record<string, string> = {};
  for (const mark of marks) if (mark.do === "add") made[mark.id] = fresh.find((e) => isAt(boxOf(e), mark.box))?.id ?? "";
  const lost = Object.entries(made).filter(([, id]) => !id).map(([key]) => key);
  check(`each piece came where it was marked: not ${lost.join() || "one is off"}`, lost.length === 0 && fresh.length === Object.keys(made).length);
  const off = marks.flatMap((mark) => {
    if (mark.do !== "connect") return [];
    const [from, to] = mark.id.split(" ").map((id) => made[id] ?? id);
    const arrow = live(b).find((e) => !before.has(e.id) && e.type === "arrow" && e.startBinding?.elementId === from && e.endBinding?.elementId === to);
    const way = arrow?.points ? drawnPoints({ ...arrow, points: arrow.points }) : [];
    const isThere = way.length === mark.way.length && way.every(([x, y], n) => Math.hypot(x - mark.way[n]![0], y - mark.way[n]![1]) < 1.5);
    return isThere ? [] : [`${mark.id} marked ${mark.way.map((at) => at.map(Math.round).join()).join(" ")} came ${way.map((at) => at.map(Math.round).join()).join(" ")}`];
  });
  check(`each arrow runs where it was marked: ${off.join("; ") || "all"}`, off.length === 0);
  check(`the marks were there in ${Math.round(took)} ms`, took < within);
  return made;
}

const whole = (name: string, shown: "drawn" | "icon" = "drawn"): Scenario => async ({ open, fresh, check }) => {
  const { groups = [], after, ...solution } = SOLUTIONS[name]!;
  const regions = groups.flatMap(({ id, ...box }) => groupSkeletons({ owner: id, group: "plain", ...box, ...LOOKS.light.outer, tagText: LOOKS.light.tagText, shown }));
  const scene = stored(regions, LOOKS.light.canvas);
  const b = await (shown === "drawn" ? fresh(scene) : open(scene));
  let parts: Parts = Object.fromEntries(groups.map(({ id, label }) => [id, live(b).find((e) => { const bob = bobOf(e); return bob?.role === "group" && bob.label === label; })!.id]));
  if (after) parts = Object.fromEntries(Object.entries(await put(b, SOLUTIONS[after]!, {}, check)).map(([key, id]) => [key.replace("n", "p"), id]));
  const was = seen(b);
  await put(b, solution, parts, check);
  const { through, words, along, crossings } = judge(b);
  check(`nothing lies on anything: ${countOf({ through, words, along, crossings })}. ${[...through, ...words, ...along].join("; ")}`, through.length + words.length + along.length === 0 && crossings.length <= 1);
  check(`the rules find nothing wrong: ${b.wrong().join("; ") || "whole"}`, b.wrong().length === 0);
  const [full, fixes] = [seen(b), b.corrections()];
  await b.hand.quiet(400);
  check("at rest nothing more is put right", b.corrections() === fixes && isSame(seen(b), full));
  const old = new Set(was.map(([id]) => id));
  check("what stood there has not moved", isSame(full.filter(([id]) => old.has(id)), was));
  await b.hand.undo();
  await b.hand.quiet(200);
  check("one undo takes all of it away", isSame(seen(b), was));
  await b.hand.redo();
  await b.hand.quiet(300);
  check("and one redo brings it back as it was", isSame(seen(b), full));
  // For a picture: all of it in the room beside the panel.
  const { x, y, width, height } = enclosing(live(b).filter((e) => e.type !== "text" || !e.containerId).map((e) => (e.type === "arrow" && e.points ? enclosing(drawnPoints({ ...e, points: e.points }).map(([px, py]) => ({ x: px, y: py, width: 0, height: 0 }))) : boxOf(e))));
  const zoom = Math.min(1, 1000 / (width + 40), 560 / (height + 40));
  b.editor.updateScene({ appState: { selectedElementIds: {}, selectedGroupIds: {}, zoom: { value: zoom }, scrollX: 740 / zoom - (x + width / 2), scrollY: 390 / zoom - (y + height / 2) } as never });
  await b.hand.quiet(300);
};

const add = (sum: Record<string, number>, what: string, by = 1) => (sum[what] = (sum[what] ?? 0) + by);
/** Solutions by chance, also with a pen that draws no right angles: crowded ones, where BOB takes ways that Excalidraw would not. */
const byChance = (seeds: readonly number[], most: number, pen: "elbow" | "sharp"): Scenario => async ({ fresh, check }) => {
  const sum: Record<string, number> = {};
  for (const seed of seeds) {
    const b = await fresh(stored([], LOOKS.light.canvas));
    b.editor.updateScene({ appState: { currentItemArrowType: pen } as never });
    await b.hand.quiet();
    // The first of so many comes while all else still starts.
    await put(b, chanceOf(seed), {}, (what, right) => { if (!right) check(`${seed}: ${what}`, false); }, 300);
    const [full, fixes] = [seen(b), b.corrections()];
    await b.hand.quiet(150);
    if (b.corrections() !== fixes || !isSame(seen(b), full)) check(`${seed}: at rest nothing more is put right`, false);
    if (b.wrong().length > 0) check(`${seed}: the rules find something wrong: ${b.wrong().join("; ")}`, false);
    for (const [what, found] of Object.entries(judge(b))) add(sum, what, found.length);
  }
  const { through = 0, words = 0, along = 0, crossings = 0 } = sum;
  check(`${seeds.length} boards: ${through} through, ${words} words, ${along} along, ${crossings} crossings`, through <= most);
};

/** The learner drags a shape of their own across the marks, while a solution is marked. */
const dragged: Scenario = async ({ fresh, check }) => {
  const own = { type: "rectangle", id: "mine", x: 400, y: -520, width: 60, height: 40, backgroundColor: "#ffec99" };
  const b = await fresh(stored([own] as never, LOOKS.light.canvas));
  // The first piece is there already, and the others hang on it. Else all of them would go along with the shape.
  const [first, ...edits] = SOLUTIONS.sync!.edits;
  const parts = await put(b, { edits: [first!] }, {}, check);
  const what = { proposal: { edits: edits.map((edit) => ({ ...edit, why: "" })), dropped: 0 }, parts };
  b.bob.preview(what);
  await b.hand.quiet();
  const marks = () => JSON.stringify(b.bob.view().proposed?.marks);
  // Where an arrow has to make way for it, as far from all pieces as can be: a piece makes way for it at once, as in the plan.
  const planned = b.bob.view().proposed?.marks ?? [];
  const boxes = [...bodies(b).map(boxOf), ...planned.flatMap((mark) => (mark.do === "add" ? [mark.box] : []))];
  const off = ([x, y]: Point): number => Math.min(...boxes.map((box) => Math.hypot(Math.max(box.x - x, 0, x - box.x - box.width), Math.max(box.y - y, 0, y - box.y - box.height))));
  const spots = planned.flatMap((mark) => (mark.do !== "connect" ? [] : mark.way.slice(1).flatMap((z, n) => [0.2, 0.4, 0.6, 0.8].map((share): Point => [0, 1].map((k) => mark.way[n]![k]! + (z[k]! - mark.way[n]![k]!) * share) as unknown as Point))));
  const to = spots.sort((one, other) => off(other) - off(one))[0]!;
  const before = marks();
  const [mine] = live(b).filter((e) => e.type === "rectangle" && !bobOf(e));
  // Excalidraw moves the very same object.
  const { id, x, y } = mine!;
  const from = [x + 30, y + 20] as const;
  await b.hand.click(from);
  let changed = 0;
  await b.hand.drag(from, to, {}, async () => {
    for (let n = 1; n <= 12; n += 1) {
      await b.hand.moveOn([to[0] + n, to[1] + n / 2]);
      if (marks() !== before) changed += 1;
    }
  }, 12);
  check("it is dragged", live(b).find((e) => e.id === id)!.y !== y);
  check(`no mark changes under way: ${changed} times`, changed === 0);
  await b.hand.quiet();
  check("once it lies there an arrow goes round it", marks() !== before);
  check("and the marks are those of a proposal that is only made now", marks() === JSON.stringify(b.bob.wouldBe(what).marks));

  // The piece on which they hang takes them along.
  const own1 = live(b).find((e) => e.id === Object.values(parts)[0])!;
  const [px, py] = [own1.x + own1.width / 2, own1.y + own1.height / 2];
  const placed = () => (b.bob.view().proposed?.marks ?? []).flatMap((mark) => (mark.do === "add" ? [mark.box] : []));
  const at = placed();
  const isAlong = (dx: number, dy: number) => placed().every((box, n) => Math.abs(box.x - at[n]!.x - dx) < 1.5 && Math.abs(box.y - at[n]!.y - dy) < 1.5);
  let along = false;
  await b.hand.click([px, py]);
  const [ox, oy] = [own1.x, own1.y];
  await b.hand.drag([px, py], [px - 20, py + 12], {}, async () => {
    await b.hand.moveOn([px - 30, py + 18]);
    const now = live(b).find((e) => e.id === own1.id)!;
    along = isAlong(now.x - ox, now.y - oy) && now.x !== ox;
  }, 6);
  check("the marks go along with the piece on which they hang", along);
  await b.hand.quiet();
  check("and at its end they are those of a proposal that is only made now", marks() === JSON.stringify(b.bob.wouldBe(what).marks));
};

export const CLEAR: Readonly<Record<string, Scenario>> = {
  clearfiles: whole("files"),
  clearfilesicons: whole("files", "icon"),
  clearsync: whole("sync"),
  clearsyncicons: whole("sync", "icon"),
  clearfeed: whole("feed"),
  clearfeedicons: whole("feed", "icon"),
  cleartickets: whole("tickets"),
  clearticketsicons: whole("tickets", "icon"),
  clearchat: whole("chat"),
  clearchaticons: whole("chat", "icon"),
  clearlater: whole("later"),
  clearlatericons: whole("later", "icon"),
  // Among them are those on which arrows once came elsewhere than their marks, or through their own piece.
  clearchance: byChance([1, 6, 11, 14, 18, 25, 90, 106, 113, 138, 141], 16, "elbow"),
  clearchancesharp: byChance([4, 9, 23, 61, 62, 73, 78, 96, 106, 114], 7, "sharp"),
  cleardrag: dragged,
};
