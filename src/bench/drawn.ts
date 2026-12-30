// Boards that look drawn by hand: made so, switched from icons and back, one piece alone, and copies from a board of icons.
import { STYLES } from "../pieces/style.ts";
import { make, measure } from "../canvas/elements.ts";
import { entry, iconOf, technologyOf } from "../catalogue/catalogue.ts";
import { bobOf, roleOf, type Skeleton } from "../pieces/bob.ts";
import { LOOKS } from "../pieces/look.ts";
import { figureOf, pieceSkeletons } from "../pieces/piece.ts";
import { LETTERS_LATE, type Spot } from "./hand.ts";
import { arrow, bodyOf, group, live, piece, stored, type Bench, type Scenario } from "./scenarios.ts";

const { ink, canvas } = LOOKS.light;

/** A drawn piece, with the middle of its outline at (x, y). */
export function sketched(owner: string, part: string, label: string, x: number, y: number, on = ink): Skeleton[] {
  const of = entry(part);
  if (!of) throw new Error(`There is no part "${part}".`);
  const known = { catalogue: of.id, kind: of.kind, generic: of.generic };
  return pieceSkeletons({ ...known, owner, technology: technologyOf(of), label, icon: iconOf(known), ink: on, measure, x, y, shown: "drawn" });
}

const TWELVE: [string, string, string, number, number][] = [
  ["buyer", "user", "Buyer", 0, 100],
  ["gate", "api-gateway", "Gateway", 200, 100],
  ["search", "service", "Search", 440, 0],
  ["book", "service", "Booking service", 440, 200],
  ["seats", "postgresql", "Seats and orders", 720, 200],
  ["hold", "redis", "Held seats", 720, 60],
  ["index", "elasticsearch", "Events by name and place", 720, -80],
  ["line", "kafka", "Paid orders", 440, 360],
  ["mail", "worker", "Ticket mailer", 720, 360],
  ["pay", "service", "Payment company", 200, 360],
  ["files", "aws-s3", "Pictures", 980, -80],
  ["count", "prometheus", "Numbers", 980, 200],
];
/** A board with a piece of every shape. */
export const twelve = (on = ink): Skeleton[] => {
  const pieces = new Map(TWELVE.map(([owner, part, label, x, y]) => [owner, sketched(owner, part, label, x, y, on)]));
  return [...pieces.values()].flat();
};

const partsOf = (b: Bench, owner: string): string => live(b).filter((e) => bobOf(e)?.owner === owner).map(roleOf).sort().join(" ");
const middleOf = (b: Bench, owner: string): Spot => {
  const { x, y, width, height } = figureOf(bodyOf(b, owner));
  return [Math.round(x + width / 2), Math.round(y + height / 2)];
};
/** All that shows, but for the numbers with which Excalidraw counts changes. */
const seen = (b: Bench): string => JSON.stringify(live(b).map(({ version, versionNonce, updated, index, seed, ...e }: Record<string, unknown> & { id: string }) => e).sort((x, y) => (x.id < y.id ? -1 : 1)));
const isWhole = (b: Bench, check: (what: string, right: boolean) => void, when: string) => check(`${when}: whole ${b.wrong().join("; ")}`, b.wrong().length === 0);

/** A new board is white and drawn, and all that is put on it is drawn too. */
const drawn: Scenario = async ({ fresh, check }) => {
  const empty = await fresh("");
  const { currentItemRoughness: line, currentItemStrokeWidth: thick, currentItemFontFamily: letters, viewBackgroundColor: ground } = empty.editor.getAppState();
  check(`a new board is ${ground} and its pen ${line}, ${thick} and ${letters}`, ground === canvas && line === 2 && thick === 2 && letters === 8 && empty.bob.view().style === "drawn");
  const b = await fresh(stored(twelve(), canvas));
  await b.hand.quiet(300);
  check(`nothing had to be put right: ${b.corrections()}`, b.corrections() === 0 && b.changes() === 0);
  check(`a store: ${partsOf(b, "seats")}`, partsOf(b, "seats") === "body caption outline small");
  isWhole(b, check, "opened");
  const at = middleOf(b, "seats");
  await b.hand.drag(at, [at[0], at[1] + 40]);
  check(`it was dragged to ${middleOf(b, "seats")}`, middleOf(b, "seats").join() === [at[0], at[1] + 40].join());
  isWhole(b, check, "dragged");
};

const icons = () => {
  const [p, q] = [piece("p", "service", "Orders", 60, 100), piece("q", "postgresql", "All the orders", 360, 100)];
  return stored([...group("g", "plain", "Shop", 0, 0, 0, 560, 260), arrow("a", p, q, "writes"), ...p, ...q], canvas);
};

/** From icons to drawn and back, each one step. */
const switched: Scenario = async ({ open, check }) => {
  const b = await open(icons());
  const [first, at] = [seen(b), [middleOf(b, "p"), middleOf(b, "q")].join()];
  b.bob.show("drawn");
  await b.hand.quiet(200);
  check(`drawn: ${partsOf(b, "q")}`, b.bob.view().style === "drawn" && partsOf(b, "q") === "body caption outline small");
  check("every middle stayed", [middleOf(b, "p"), middleOf(b, "q")].join() === at);
  isWhole(b, check, "drawn");
  await b.hand.undo();
  check("one undo brings the icons back", seen(b) === first && b.bob.view().style === "icon");
  const pen = () => (({ currentItemRoughness, currentItemStrokeWidth, currentItemFontFamily }) => `${currentItemRoughness} ${currentItemStrokeWidth} ${currentItemFontFamily}`)(b.editor.getAppState());
  check(`and the pen draws as icons do again: ${pen()}`, pen() === `${STYLES.icon.roughness} ${STYLES.icon.strokeWidth} ${STYLES.icon.fontFamily}`);
  await b.hand.redo();
  check("one redo draws it again", b.bob.view().style === "drawn");
  check(`and so does the pen: ${pen()}`, pen() === `${STYLES.drawn.roughness} ${STYLES.drawn.strokeWidth} ${STYLES.drawn.fontFamily}`);
  isWhole(b, check, "redone");
  b.bob.show("icon");
  await b.hand.quiet(200);
  check(`icons: ${partsOf(b, "q")}`, partsOf(b, "q") === "body caption icon");
  check("every middle stayed again", [middleOf(b, "p"), middleOf(b, "q")].join() === at);
  isWhole(b, check, "icons again");
};

/** One piece looks other than its board, by the button in its bar. */
const alone: Scenario = async ({ fresh, check }) => {
  const b = await fresh(stored(twelve(), canvas));
  const press = async (text: string) => {
    await b.hand.click(middleOf(b, "gate"));
    const button = [...document.querySelectorAll<HTMLButtonElement>(".selection-bar button")].find((each) => each.textContent === text);
    if (!button) throw new Error(`There is no button "${text}".`);
    button.click();
    await b.hand.quiet(200);
  };
  await press("Show icon");
  check(`the gateway shows ${partsOf(b, "gate")}, the board is ${b.bob.view().style}`, partsOf(b, "gate") === "body caption icon" && b.bob.view().style === "drawn");
  isWhole(b, check, "one icon");
  await press("Draw it");
  check(`and again ${partsOf(b, "gate")}`, partsOf(b, "gate").includes("outline") && !(bobOf(bodyOf(b, "gate")) as { alone?: true }).alone);
  await b.hand.undo();
  check(`undone: ${partsOf(b, "gate")}`, partsOf(b, "gate") === "body caption icon");
  isWhole(b, check, "undone");
};

/** What a service does and what a store keeps, typed in the bar's window. Each is one step. */
const listed: Scenario = async ({ fresh, check }) => {
  const b = await fresh(stored(twelve(), canvas));
  const words = () => [...document.querySelectorAll(".selection-bar button")].map((each) => each.textContent);
  const button = (text: string) => [...document.querySelectorAll<HTMLElement>(".selection-bar button")].find((each) => each.textContent === text);
  for (const [owner, name, typed, shows] of [
    ["book", "Duties", " take a seat \n\nask for the money", "take a seat\nask for the money"],
    ["seats", "Keeps", "seat\norder\nhold until", "seat\norder\nhold until"],
  ] as const) {
    const [at, before, changes] = [middleOf(b, owner), seen(b), b.changes()];
    await b.hand.click(at);
    const opens = button(name);
    check(`${owner} has a button for its list: ${words().join(", ")}`, opens !== undefined);
    if (!opens) return;
    await b.hand.push(opens);
    const field = document.querySelector<HTMLTextAreaElement>(".selection-window.details textarea");
    check(`${owner}: a field opens and has the focus`, field !== null && document.activeElement === field);
    if (!field) return;
    field.value = typed;
    await b.hand.key("Escape");
    await b.hand.quiet(300);
    const list = live(b).find((e) => e.id === `${owner}-kept`);
    check(`${owner} shows ${JSON.stringify(list?.text)}`, list?.text === shows);
    check(`${owner}: the middle stayed at ${at}, it is ${middleOf(b, owner)}`, middleOf(b, owner).join() === at.join());
    check(`${owner}: one change to save: ${b.changes() - changes}`, b.changes() - changes === 1);
    isWhole(b, check, `${owner} with a list`);
    await b.hand.undo();
    check(`${owner}: one undo takes the list away`, seen(b) === before);
    await b.hand.redo();
    isWhole(b, check, `${owner} redone`);
  }
  await b.hand.click(middleOf(b, "buyer"));
  check(`a person has no list: ${words().join(", ")}`, words().length > 0 && !button("Duties") && !button("Keeps"));
};

/** What is copied from a board of icons takes the look of the board that it comes to. */
const pasted: Scenario = async ({ open, fresh, check }) => {
  const from = await open(stored(piece("old", "cache", "Cache", 0, 0), canvas));
  await from.hand.click([48, 24]);
  await from.hand.copy();
  const b = await fresh(stored(twelve(), canvas));
  const before = new Set(live(b).map((e) => e.id));
  await b.hand.paste([200, 230]);
  await b.hand.quiet(200);
  const came = live(b).filter((e) => !before.has(e.id));
  check(`it came as ${came.map(roleOf).sort().join(" ")}`, came.some((e) => roleOf(e) === "outline") && !came.some((e) => roleOf(e) === "icon"));
  isWhole(b, check, "pasted");
  await b.hand.undo();
  check("one undo takes it away", live(b).length === before.size);
};

/** The letters come after the board: it is measured again, and no undo knows of it. Only with `?letters=late` in the address. */
const late: Scenario = async ({ fresh, check }) => {
  if (!LETTERS_LATE) return check("this one needs ?letters=late in the address", false);
  const b = await fresh(stored(twelve(), canvas));
  const wide = () => measure("Events by name", 16, 8).width;
  const early = wide();
  for (let n = 0; n < 80 && wide() === early; n++) await b.hand.quiet(100);
  await b.hand.quiet(500);
  check(`the letters came: ${Math.round(early)} is ${Math.round(wide())} wide now`, wide() !== early);
  const off = live(b).filter((e) => e.type === "text" && Math.abs(e.width - make([{ id: "x", type: "text", x: 0, y: 0, width: 0, height: 0, text: e.text!, fontSize: e.fontSize!, fontFamily: 8 }])[0]!.width) > 0.5);
  check(`all words are measured with them: ${off.map((e) => e.id)}`, off.length === 0);
  isWhole(b, check, "measured again");
  const now = seen(b);
  await b.hand.undo();
  check("there is nothing to undo", seen(b) === now);
};

export const DRAWN_BOARDS = { drawn, switched, alone, listed, pasted, late };
