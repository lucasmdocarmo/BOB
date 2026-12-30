// Whole solutions on a board: that nothing on it lies on anything else, and that all comes where it was marked. In Node the ways are
// only worked out; here Excalidraw leads the arrows itself, in its own letters.
import { groupSkeletons } from "../pieces/group.ts";
import { bobOf, boxOf, drawnPoints, enclosing, roleOf, type Box, type El } from "../pieces/bob.ts";
import { LOOKS } from "../pieces/look.ts";
import type { Mark } from "../pieces/proposed.ts";
import { countOf, judged } from "./judged.ts";
import { live, stored, type Bench, type Scenario } from "./scenarios.ts";
import { SOLUTIONS, type Solution } from "./solutions.ts";

type Check = (what: string, right: boolean) => void;
type Parts = Readonly<Record<string, string>>;
const bodies = (b: Bench): readonly El[] => live(b).filter((e) => roleOf(e) === "body");
const isAt = (one: Omit<Box, "id">, other: Omit<Box, "id">): boolean => (["x", "y", "width", "height"] as const).every((key) => Math.abs(one[key] - other[key]) < 1);
const seen = (b: Bench): string => JSON.stringify(live(b).map(({ id, x, y, width, height, points }) => [id, ...[x, y, width, height].map(Math.round), points?.map((at) => at.map((n) => Math.round(n ?? 0)))]));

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
async function put(b: Bench, { edits }: Solution, parts: Parts, check: Check): Promise<Parts> {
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
    const isSame = way.length === mark.way.length && way.every(([x, y], n) => Math.hypot(x - mark.way[n]![0], y - mark.way[n]![1]) < 1.5);
    return isSame ? [] : [`${mark.id} marked ${mark.way.map((at) => at.map(Math.round).join()).join(" ")} came ${way.map((at) => at.map(Math.round).join()).join(" ")}`];
  });
  check(`each arrow runs where it was marked: ${off.join("; ") || "all"}`, off.length === 0);
  check(`the marks were there in ${Math.round(took)} ms`, took < 150);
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
  check("at rest nothing more is put right", b.corrections() === fixes && seen(b) === full);
  const old = new Set((JSON.parse(was) as [string][]).map(([id]) => id));
  const kept = JSON.stringify((JSON.parse(full) as [string][]).filter(([id]) => old.has(id)));
  check("what stood there has not moved", kept === was);
  await b.hand.undo();
  await b.hand.quiet(200);
  check("one undo takes all of it away", seen(b) === was);
  await b.hand.redo();
  await b.hand.quiet(300);
  check("and one redo brings it back as it was", seen(b) === full);
  // For a picture: all of it in the room beside the panel.
  const { x, y, width, height } = enclosing(live(b).filter((e) => e.type !== "text" || !e.containerId).map((e) => (e.type === "arrow" && e.points ? enclosing(drawnPoints({ ...e, points: e.points }).map(([px, py]) => ({ x: px, y: py, width: 0, height: 0 }))) : boxOf(e))));
  const zoom = Math.min(1, 1000 / (width + 40), 560 / (height + 40));
  b.editor.updateScene({ appState: { selectedElementIds: {}, selectedGroupIds: {}, zoom: { value: zoom }, scrollX: 740 / zoom - (x + width / 2), scrollY: 390 / zoom - (y + height / 2) } as never });
  await b.hand.quiet(300);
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
};
