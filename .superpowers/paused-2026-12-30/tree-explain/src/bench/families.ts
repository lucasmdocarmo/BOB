// The colours of the families: on the light and the dark board, through a swap, a copy and an undo, on a board from before there were
// any, and what lies on the fills. And the key that says what they mean.
import { CaptureUpdateAction, newElementWith } from "../canvas/editor.ts";
import { showKey } from "../canvas/panelShown.ts";
import { bobOf, roleOf, type El, type Skeleton } from "../pieces/bob.ts";
import { FAMILIES, familyColours, type Family } from "../pieces/family.ts";
import { groupSkeletons } from "../pieces/group.ts";
import { LOOKS, groupColours, type Look } from "../pieces/look.ts";
import { figureOf, outlineShape } from "../pieces/piece.ts";
import { LINES } from "../pieces/style.ts";
import { sketched, twelve } from "./drawn.ts";
import type { Spot } from "./hand.ts";
import { arrow, bodyOf, live, stored, type Bench, type Scenario } from "./scenarios.ts";

const { canvas } = LOOKS.light;
const outlineOf = (b: Bench, owner: string) => live(b).find((e) => roleOf(e) === "outline" && bobOf(e)?.owner === owner);
const paintOf = (b: Bench, owner: string): string => (({ strokeColor, backgroundColor }) => `${strokeColor} ${backgroundColor}`)(outlineOf(b, owner) ?? ({} as El));
const as = (look: Look, family: Family): string => (({ line, fill }) => `${line} ${fill}`)(familyColours(look, family));
const seen = (b: Bench): string => JSON.stringify(live(b).map(({ version, versionNonce, updated, index, seed, ...e }: Record<string, unknown> & { id: string }) => e).sort((x, y) => (x.id < y.id ? -1 : 1)));
const at = (b: Bench, owner: string): Spot => {
  const { x, y, width, height } = figureOf(bodyOf(b, owner));
  return [x + width / 2, y + height / 2];
};
const set = async (b: Bench, id: string, to: object) => {
  b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => (e.id === id ? newElementWith(e, to) : e)), captureUpdate: CaptureUpdateAction.IMMEDIATELY });
  await b.hand.quiet(200);
};
/** The board with a piece of every shape, and with two arrows and a group. */
export const design = (): Skeleton[] => {
  const pieces = twelve();
  const of = (owner: string) => pieces.filter((e) => (e.customData?.bob as { owner?: string } | undefined)?.owner === owner);
  const box = groupSkeletons({ owner: "g", group: "plain", label: "Booking", x: 400, y: -160, width: 460, height: 620, ...groupColours("light", 0), tagText: LOOKS.light.tagText, shown: "drawn" });
  const arrows = [arrow("ask", of("gate"), of("book"), "books a seat"), arrow("keep", of("book"), of("seats"))];
  return [...box, ...pieces, ...arrows.map((e) => ({ ...e, ...LINES.drawn, strokeColor: LOOKS.light.ink, ...(e.label ? { label: { ...(e.label as object), strokeColor: LOOKS.light.ink } } : {}) }))];
};
/** The same as BOB saves it, with the tag measured and the arrows led. */
const saved = async (fresh: Parameters<Scenario>[0]["fresh"]): Promise<string> => {
  const b = await fresh(stored(design(), canvas));
  await b.hand.quiet(400);
  return b.snapshot().scene;
};
/** A board as BOB drew it before there were families: all in ink, thin, hollow, and with lines that do not close. */
const fromBefore = (scene: string): string => {
  const board = JSON.parse(scene) as { elements: El[] };
  const bodies = new Map(board.elements.flatMap((e) => (roleOf(e) === "body" ? [[bobOf(e)!.owner, e] as const] : [])));
  board.elements = board.elements.map((e) => {
    if (roleOf(e) === "body" || roleOf(e) === "tag" || e.type === "text") return e;
    if (roleOf(e) !== "outline") return { ...e, strokeWidth: 1, roughness: 1 };
    const { points } = outlineShape(bobOf(bodies.get(bobOf(e)!.owner)!) as Parameters<typeof outlineShape>[0], e);
    const [x = 0, y = 0] = points?.[0] ?? [];
    return { ...e, ...(points && { points: points.map(([px = 0, py = 0]) => [px - x, py - y]) }), roundness: null, strokeColor: LOOKS.light.ink, backgroundColor: "transparent", strokeWidth: 1, roughness: 1 } as El;
  });
  return JSON.stringify(board);
};

/** Another look of the board, another technology, a copy and an undo: the colour is always that of the kind, and what the learner picked stays. */
const families: Scenario = async ({ fresh, check }) => {
  const b = await fresh(await saved(fresh));
  await b.hand.quiet(300);
  check(`nothing had to be put right: ${b.corrections()}`, b.corrections() === 0 && b.changes() === 0);
  const is = (owner: string, look: Look, family: Family, when: string) => check(`${when}: ${owner} is ${paintOf(b, owner)}`, paintOf(b, owner) === as(look, family));
  is("buyer", "light", "client", "opened");
  is("hold", "light", "cache", "opened");
  const { strokeWidth, roughness, fillStyle } = outlineOf(b, "book")!;
  check(`a line is ${strokeWidth} and ${roughness}, the fill ${fillStyle}`, strokeWidth === 2 && roughness === 2 && fillStyle === "solid");
  await set(b, outlineOf(b, "files")!.id, { strokeColor: "#ff00aa", backgroundColor: "#ffee00" });
  const picked = seen(b);
  b.bob.look("dark");
  await b.hand.quiet(300);
  is("buyer", "dark", "client", "dark");
  is("hold", "dark", "cache", "dark");
  check(`dark: what was picked stays: ${paintOf(b, "files")}`, paintOf(b, "files") === "#ff00aa #ffee00");
  await b.hand.undo();
  check("one undo makes it light again", seen(b) === picked);
  await b.hand.redo();
  is("line", "dark", "queue", "redone");
  b.bob.look("light");
  await b.hand.quiet(300);
  check("and by hand it is as it was", seen(b) === picked);
  b.bob.change("hold", { catalogue: "kafka" });
  await b.hand.quiet(300);
  is("hold", "light", "queue", "swapped");
  await b.hand.undo();
  is("hold", "light", "cache", "swap undone");
  await b.hand.redo();
  is("hold", "light", "queue", "swap redone");
  b.bob.change("files", { catalogue: "kafka" });
  await b.hand.quiet(300);
  check(`swapped: what was picked stays: ${paintOf(b, "files")}`, paintOf(b, "files") === "#ff00aa #ffee00");
  const before = new Set(live(b).map((e) => e.id));
  await b.hand.click(at(b, "mail"));
  await b.hand.copy();
  b.bob.look("dark");
  await b.hand.quiet(300);
  await b.hand.paste([980, 380]);
  await b.hand.quiet(300);
  check(`it came: ${live(b).filter((e) => !before.has(e.id)).map(roleOf)}`, live(b).length > before.size);
  const copy = live(b).find((e) => !before.has(e.id) && roleOf(e) === "outline");
  check(`the copy is ${copy?.strokeColor} ${copy?.backgroundColor}`, `${copy?.strokeColor} ${copy?.backgroundColor}` === as("dark", "service"));
  check(`whole: ${b.wrong().join("; ")}`, b.wrong().length === 0);
};

const press = async (b: Bench, text: string): Promise<boolean> => {
  document.querySelector<HTMLElement>('[data-testid="main-menu-trigger"]')?.click();
  await b.hand.quiet();
  const found = [...document.querySelectorAll<HTMLElement>(".dropdown-menu button")].find((e) => e.textContent === text);
  if (found) found.click();
  else document.querySelector<HTMLElement>('[data-testid="main-menu-trigger"]')?.click();
  await b.hand.quiet(300);
  return found !== undefined;
};

/** A board from before comes out of loading as it went in. `Colour by kind` colours it in one step, and is gone then. */
const before: Scenario = async ({ fresh, check }) => {
  // Its pieces are given the size that they had then by a first load, and only then it is a board from before.
  const sized = await fresh(fromBefore(await saved(fresh)));
  await sized.hand.quiet(400);
  const board = sized.snapshot().scene;
  const b = await fresh(board);
  await b.hand.quiet(400);
  const now = (id: string) => live(b).find((e) => e.id === id);
  const changed = (JSON.parse(board) as { elements: El[] }).elements.filter((e) => {
    const is = now(e.id) as Record<string, unknown> | undefined;
    return !is || (["x", "y", "width", "height", "points", "strokeColor", "backgroundColor", "strokeWidth", "roughness", "roundness", "fillStyle", "text"] as const).some((key) => JSON.stringify(is[key]) !== JSON.stringify((e as Record<string, unknown>)[key]));
  });
  check(`loading changes nothing: ${changed.map((e) => e.id)}`, changed.length === 0 && b.changes() === 0 && b.corrections() === 0);
  check("and there is no key", !document.querySelector(".colour-key"));
  await set(b, outlineOf(b, "files")!.id, { strokeColor: "#ff00aa" });
  const [plain, changes] = [seen(b), b.changes()];
  check("the menu has Colour by kind", await press(b, "Colour by kind"));
  check(`the pieces are ${paintOf(b, "buyer")}, ${paintOf(b, "seats")}`, paintOf(b, "buyer") === as("light", "client") && paintOf(b, "seats") === as("light", "store"));
  check(`what was picked stays: ${paintOf(b, "files")}`, paintOf(b, "files") === "#ff00aa transparent");
  check(`an arrow is ${now("ask")?.strokeWidth} and ${now("ask")?.roughness}`, now("ask")?.strokeWidth === 2 && now("ask")?.roughness === 2);
  check(`one change to save: ${b.changes() - changes}`, b.changes() - changes === 1);
  check(`whole: ${b.wrong().join("; ")}`, b.wrong().length === 0);
  check("the menu has it no more", !(await press(b, "Colour by kind")));
  await b.hand.undo();
  check("one undo brings the board from before back", seen(b) === plain);
  check("and the menu has it again", await press(b, "Colour by kind"));
};

/** Names go by the fill that shows in their piece, also on the dark board, and on a board from before only by one that is picked now. */
const filled: Scenario = async ({ fresh, check }) => {
  const nameOf = (b: Bench, owner: string) => live(b).find((e) => roleOf(e) === "caption" && bobOf(e)?.owner === owner)?.strokeColor;
  const [light, dark] = [LOOKS.light.ink, LOOKS.dark.ink];
  const pale = { backgroundColor: "#ffec99" };
  const scene = fromBefore(await saved(fresh));
  const old = await fresh(scene);
  await old.hand.quiet(300);
  old.bob.look("dark");
  await old.hand.quiet(300);
  // As a board from before can be: BOB has never led a name by these fills.
  const kept = JSON.parse(old.snapshot().scene) as { elements: El[] };
  kept.elements = kept.elements.map((e) => (["search", "seats", "line"].some((owner) => roleOf(e) === "outline" && bobOf(e)?.owner === owner) ? { ...e, ...pale } : e));
  const b = await fresh(JSON.stringify(kept));
  await b.hand.quiet(300);
  check(`opened, nothing is put right: ${b.corrections()}`, b.corrections() === 0 && b.changes() === 0);
  const names = () => ["search", "seats", "line", "book"].map((owner) => nameOf(b, owner)).join(" ");
  await b.hand.drag(at(b, "pay"), [at(b, "pay")[0], at(b, "pay")[1] + 30]);
  await b.hand.quiet(200);
  check(`an edit elsewhere leaves the names: ${names()}`, names() === [dark, dark, dark, dark].join(" "));
  await set(b, outlineOf(b, "book")!.id, pale);
  check(`a fill picked now takes its name along: ${names()}`, names() === [dark, dark, dark, light].join(" "));
  await b.hand.drag(at(b, "pay"), [at(b, "pay")[0], at(b, "pay")[1] - 30]);
  await b.hand.quiet(200);
  check(`and the next edit leaves it: ${names()}`, names() === [dark, dark, dark, light].join(" "));
  check(`whole: ${b.wrong().join("; ")}`, b.wrong().length === 0);
  // The same where the fill is the first thing done on the opened board.
  const first = await fresh(JSON.stringify(kept));
  await first.hand.quiet(300);
  await set(first, outlineOf(first, "book")!.id, pale);
  check(`a fill picked first of all: ${nameOf(first, "book")}`, nameOf(first, "book") === light);
  // A new board: a box that is filled by hand and swapped for a cylinder and a tube keeps its fill, and a name that can be read.
  const now = await fresh(await saved(fresh));
  await now.hand.quiet(300);
  now.bob.look("dark");
  await now.hand.quiet(300);
  await set(now, outlineOf(now, "book")!.id, pale);
  await set(now, outlineOf(now, "search")!.id, pale);
  now.bob.change("book", { catalogue: "redis" });
  now.bob.change("search", { catalogue: "kafka" });
  await now.hand.quiet(300);
  for (const owner of ["book", "search"]) {
    const { points = [], backgroundColor } = outlineOf(now, owner)!;
    check(`${owner} is filled with ${backgroundColor}, its name is ${nameOf(now, owner)}`, backgroundColor === pale.backgroundColor && JSON.stringify(points[0]) === JSON.stringify(points.at(-1)) && nameOf(now, owner) === light);
  }
  check(`whole: ${now.wrong().join("; ")}`, now.wrong().length === 0);
};

/** Dots in the list of pieces only where pieces have the colours. */
const dots: Scenario = async ({ fresh, check }) => {
  const b = await fresh(stored(design(), canvas), true);
  await b.hand.quiet(300);
  const count = () => document.querySelectorAll(".palette .family-dot").length;
  check(`drawn: ${count()} dots`, count() > 0);
  b.bob.show("icon");
  await b.hand.quiet(300);
  check(`icons: ${count()} dots`, count() === 0);
};

/** The key names the families that are on the board, leaves Excalidraw's buttons free, and can be closed and brought back. */
const key: Scenario = async ({ fresh, check }) => {
  showKey(true);
  const b = await fresh(stored(["user", "redis", "kafka"].flatMap((part, n) => sketched(`p${n}`, part, part, n * 200, 100)), canvas));
  await b.hand.quiet(300);
  const words = () => [...document.querySelectorAll(".colour-key li")].map((e) => e.textContent).join(", ");
  check(`it names ${words()}`, words() === "Clients, Cache, Queues and logs");
  await b.hand.click(at(b, "p1"));
  await b.hand.key("Delete");
  await b.hand.quiet(200);
  check(`without the cache ${words()}`, words() === "Clients, Queues and logs");
  // All of them, on the narrowest canvas that a window of 960 has.
  const every = await fresh(stored(["user", "dns", "service", "sql", "cache", "queue", "metrics", "secrets", "external-service"].flatMap((part, n) => sketched(`p${n}`, part, part, (n % 5) * 170, 60 + Math.floor(n / 5) * 160)), canvas));
  await every.hand.quiet(300);
  check(`all: ${words()}`, words() === FAMILIES.map(({ name }) => name).join(", "));
  const box = document.querySelector(".colour-key")!.getBoundingClientRect();
  const under = [...document.querySelectorAll(".App-menu_bottom button, .App-bottom-bar button")].filter((e) => { const r = e.getBoundingClientRect(); return getComputedStyle(e).visibility !== "hidden" && r.width > 0 && r.left < box.right && box.left < r.right && r.top < box.bottom && box.top < r.bottom; }).map((e) => e.getAttribute("aria-label") ?? e.className);
  check(`it covers none of Excalidraw's buttons: ${under}`, under.length === 0);
  const work = document.querySelector(".workspace")!.getBoundingClientRect();
  check(`it is on the canvas: ${Math.round(box.left)} to ${Math.round(box.right)} of ${Math.round(work.right)}`, box.left >= work.left && box.right <= work.right && box.bottom <= work.bottom);
  const ground = getComputedStyle(document.querySelector(".colour-key > div")!).backgroundColor;
  check(`the drawing does not show through it: ${ground}`, /^rgb\(/.test(ground));
  document.querySelector<HTMLElement>(".colour-key button")?.click();
  await every.hand.quiet(200);
  check("it can be closed", !document.querySelector(".colour-key"));
  check("the menu brings it back", await press(every, "Show what the colours mean"));
  check("and there it is", document.querySelector(".colour-key") !== null);
};

/** What lies on a fill can be pressed: the piece, the words of an arrow that runs over a piece, and an arrow that is older than the piece. */
const pressed: Scenario = async ({ fresh, check }) => {
  const [p, q, over] = [sketched("p", "service", "Orders", 0, 100), sketched("q", "postgresql", "Rows", 600, 100), sketched("over", "redis", "Held seats", 300, 100)];
  const b = await fresh(stored([...p, ...q, arrow("a", p, q, "saves them"), ...over], canvas));
  await b.hand.quiet(400);
  const order = live(b).map((e) => e.id);
  const last = Math.max(...live(b).flatMap((e, n) => (bobOf(e)?.owner === "over" ? [n] : [])));
  const words = live(b).find((e) => e.type === "text" && e.containerId === "a")!;
  check("the arrow and its words lie over the piece that it crosses", order.indexOf("a") > last && order.indexOf(words.id) > last);
  const selected = () => Object.keys(b.editor.getAppState().selectedElementIds).filter((id) => b.editor.getAppState().selectedElementIds[id]);
  await b.hand.click([words.x + words.width / 2, words.y + words.height / 2]);
  check(`a press on the words selects ${selected()}`, selected().includes("a"));
  for (const owner of ["p", "q", "over"]) {
    const { x, y, width, height } = figureOf(bodyOf(b, owner));
    await b.hand.click([x + width * 0.25, y + height * 0.8]);
    check(`a press on the fill of ${owner} selects ${selected().length}`, selected().includes(bodyOf(b, owner).id));
  }
  check(`whole: ${b.wrong().join("; ")}`, b.wrong().length === 0);
};

export const FAMILY_BOARDS: Readonly<Record<string, Scenario>> = { families, "colour by kind": before, "colour key": key, "fills pressed": pressed, "fills by hand": filled, "family dots": dots };
