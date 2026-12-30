// The style panel at the side, and lining things up.
import { ALIGNS, leastFor, type How } from "../pieces/align.ts";
import { OFF } from "../pieces/attach.ts";
import { boxOf, enclosing, tip, type Box, type El, type Skeleton } from "../pieces/bob.ts";
import { LOOKS } from "../pieces/look.ts";
import { SHAPES, shapeSkeletons } from "../pieces/shapes.ts";
import type { Spot } from "./hand.ts";
import { arrow, barWords, between, bodyOf, box, group, live, piece, picture, services, stepping, stored, the, type Bench, type Scenario } from "./scenarios.ts";

const middle = (e: Omit<Box, "id">): Spot => [e.x + e.width / 2, e.y + e.height / 2];
const island = () => document.querySelector<HTMLElement>(".selected-shape-actions .App-menu__left");
const canBeSeen = (e: Element | null) => e !== null && e.checkVisibility({ visibilityProperty: true });
const panelButton = () => document.querySelector<HTMLElement>(".panel-button")!;
/** The titles of the parts of the panel that can be seen, from top to bottom. */
const partsShown = () =>
  [...(island()?.querySelectorAll(".panelColumn legend, .panelColumn h3, .panelColumn .control-label") ?? [])]
    .filter(canBeSeen)
    .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
    .map((e) => e.firstChild?.textContent ?? "");
/** The buttons of BOB's own section with this title. */
const buttonsOf = (title: "Align" | "Shapes") => [...document.querySelectorAll<HTMLElement>(`.selected-shape-actions .bob-${title === "Align" ? "align" : "shapes"} button`)].filter(canBeSeen);
const named = (name: string): HTMLElement => {
  const found = [...document.querySelectorAll<HTMLElement>(".selected-shape-actions button")].find((e) => e.getAttribute("aria-label") === name && canBeSeen(e));
  if (!found) throw new Error(`Nothing in the panel is called "${name}". It shows ${partsShown().join(", ")}.`);
  return found;
};
/** Brings the board clear of the panel. */
const aside = async (b: Bench, scrollX = 260, scrollY = 120) => {
  b.editor.updateScene({ appState: { scrollX, scrollY } });
  await b.hand.quiet();
};
const isIn = (b: Bench, id: string) => id in b.editor.getAppState().selectedElementIds;

const panelling: Scenario = async ({ open, fresh, check }) => {
  const errors: string[] = [];
  const { error } = console;
  console.error = (...words: unknown[]) => errors.push(words.map(String).join(" ").slice(0, 200));
  try {
    const b = await open(stored([...services(), ...piece("r", "cache", "Cache", 560, 240), { ...box("pale", 560, 0), opacity: 30 }]), false, true);
    check(`a stored board opens beside it without a change: ${b.changes()}`, b.changes() === 0);
    await aside(b);
    check(`with nothing selected it says what the next shape will look like: ${partsShown().join(", ")}`, ["Stroke", "Background", "Stroke width", "Stroke style", "Sloppiness", "Edges", "Opacity", "Layers", "Shapes"].join() === partsShown().join());
    const picks = [...island()!.querySelectorAll(".color-picker__top-picks")].map((row) => {
      const tops = [...row.children].map((e) => Math.round(e.getBoundingClientRect().top));
      return [...new Set(tops)].map((top) => tops.filter((each) => each === top).length).join(" and ");
    });
    check(`stroke and background have two rows of colours: ${picks.join("; ")}`, picks.length === 2 && picks.every((row) => row === "5 and 5"));
    check(`it has the twelve shapes: ${buttonsOf("Shapes").map((e) => e.title).join(", ")}`, buttonsOf("Shapes").map((e) => e.title).join() === SHAPES.map(({ name }) => `Add a shape: ${name}`).join());

    // Its button.
    const under = () => document.elementFromPoint(island()!.getBoundingClientRect().left + 40, 400);
    const said = () => `${panelButton().title}, ${panelButton().getAttribute("aria-label")}, ${panelButton().getAttribute("aria-pressed")}`;
    const [menu, own] = [document.querySelector(".main-menu-trigger")!.getBoundingClientRect(), panelButton().getBoundingClientRect()];
    check(`its button stands beside the menu's: ${Math.round(own.left - menu.right)} from it, ${Math.round(own.top - menu.top)} lower, ${own.width} by ${own.height} and ${menu.width} by ${menu.height}`, own.left > menu.right && own.left - menu.right < 16 && own.top === menu.top && own.height === menu.height);
    // With large letters, by which Excalidraw's own buttons grow.
    document.documentElement.style.fontSize = "24px";
    await b.hand.quiet();
    const [bigMenu, bigOwn] = [document.querySelector(".main-menu-trigger")!.getBoundingClientRect(), panelButton().getBoundingClientRect()];
    document.documentElement.style.fontSize = "";
    await b.hand.quiet();
    check(`with large letters too: ${Math.round(bigOwn.left - bigMenu.right)} from it, ${Math.round(bigOwn.top - bigMenu.top)} lower, ${bigOwn.height} and ${bigMenu.height} high`, bigOwn.left > bigMenu.right && bigOwn.top === bigMenu.top && bigOwn.height === bigMenu.height);
    check(`it says ${said()}`, said() === "Hide the style panel, Hide the style panel, true");
    const place = island()!.getBoundingClientRect();
    await b.hand.push(panelButton());
    check(`pressed, it hides the panel, and says ${said()}`, !canBeSeen(island()) && said() === "Show the style panel, Show the style panel, false" && localStorage.getItem("bob.panel") === "hidden");
    check(`the board is free there: ${under()?.className ?? "nothing"}`, document.elementFromPoint(place.left + 40, 400) instanceof HTMLCanvasElement);
    check(`"Zoom to fit all" does not keep clear of it any more: it ends at ${Math.round(island()!.getBoundingClientRect().right)}`, island()!.getBoundingClientRect().right < 0);
    await b.hand.push(panelButton());
    check("pressed again, it shows it", canBeSeen(island()) && localStorage.getItem("bob.panel") === "shown");
    check("the keyboard is for the drawing still", document.activeElement?.closest(".excalidraw") !== null && document.activeElement !== panelButton());

    // Arrows.
    await b.hand.key("a");
    check(`the arrow tool has it, with the types of arrow: ${partsShown().join(", ")}`, partsShown().includes("Arrow type"));
    await b.hand.key("v");
    await b.hand.click(middle(boxOf(the(b, "a"))));
    const bar = () => document.querySelector(".selection-bar")!.getBoundingClientRect();
    check(`an arrow has it too, and its bar is ${barWords()}`, isIn(b, "a") && partsShown().includes("Arrowheads") && barWords() === "Waits, Later");
    b.editor.updateScene({ appState: { scrollX: -40 } });
    await b.hand.quiet();
    check(`the bar lies beside the panel, not under it: ${Math.round(bar().left)} and ${Math.round(place.right)}`, bar().left >= place.right);
    await aside(b);

    // What is BOB's.
    const only = (what: string, wanted: string) => check(`${what} has only what is for it: ${partsShown().join(", ")}`, partsShown().join() === wanted);
    await b.hand.click(middle(bodyOf(b, "p")));
    only("a piece", "Shapes");
    await b.hand.click(middle(bodyOf(b, "q")), { shiftKey: true });
    only("two pieces", "Align,Shapes");
    check(`two things cannot be spread: ${buttonsOf("Align").map((e) => e.title).join(", ")}`, buttonsOf("Align").map((e) => e.title).join() === ALIGNS.filter(({ how }) => leastFor(how) < 3).map(({ name }) => name).join());
    await b.hand.click(middle(bodyOf(b, "r")), { shiftKey: true });
    only("three pieces", "Align,Shapes");
    check(`three have all eight: ${buttonsOf("Align").length}`, buttonsOf("Align").map((e) => e.title).join() === ALIGNS.map(({ name }) => name).join());
    await b.hand.click([700, 400]);
    await b.hand.click([240, 235]);
    only("a group with what it holds", "Shapes");

    // What is drawn by hand.
    await b.hand.click([700, 400]);
    await b.hand.click([600, 92]);
    check(`a box has it all but "Align": ${partsShown().join(", ")}`, ["Stroke", "Opacity", "Layers", "Actions", "Shapes"].every((part) => partsShown().includes(part)) && !partsShown().includes("Align"));
    await b.hand.click([600, 2], { shiftKey: true });
    check(`two boxes have one "Align", above "Actions": ${partsShown().join(", ")}`, partsShown().slice(-4).join() === "Layers,Align,Actions,Shapes" && partsShown().filter((part) => part === "Align").length === 1);

    // Excalidraw measures its slider only when the number is another one.
    const number = () => {
      const bubble = island()!.querySelector<HTMLElement>(".value-bubble")!;
      return `${bubble.textContent} at ${Math.round(parseFloat(bubble.style.left))}`;
    };
    const select = async (spot: Spot) => {
      await b.hand.click([700, 400]);
      await b.hand.click(spot);
      return number();
    };
    const [full, pale] = [await select([600, 92]), await select([600, 2])];
    check(`the number stands under the slider: ${full}, ${pale}`, full.startsWith("100 at ") && pale.startsWith("30 at ") && parseFloat(full.split(" at ")[1]!) > parseFloat(pale.split(" at ")[1]!) + 50);
    await b.hand.click(middle(bodyOf(b, "p")));
    // As wide as the bar with which a long panel scrolls: it comes and goes with what is selected.
    const isLike = (one: string, other: string) => {
      const [[text, at], [otherText, otherAt]] = [one.split(" at "), other.split(" at ")];
      return text === otherText && Math.abs(Number(at) - Number(otherAt)) <= 5;
    };
    const after: string[] = [];
    // Straight from the piece, so that the number changes while the piece's panel shows.
    for (const spot of [[600, 2], [600, 92]] as const) {
      await b.hand.click(middle(bodyOf(b, "p")));
      await b.hand.click(spot);
      after.push(number());
    }
    check(`after a piece it stands there again: ${after.join(", ")}`, isLike(after[0]!, pale) && isLike(after[1]!, full));
    await b.hand.push(panelButton());
    await b.hand.click([600, 2]);
    await b.hand.push(panelButton());
    check(`and after it has changed while the panel was hidden: ${number()}`, isLike(number(), pale));
  } finally {
    console.error = error;
  }
  check(`React has nothing to say: ${errors.join("; ") || "nothing"}`, errors.length === 0);

  await placing({ open, fresh, check });
  await picking({ open, fresh, check });
  await withArrows({ open, fresh, check });
  await breaking({ open, fresh, check });
  await failing({ open, fresh, check });
  await onPhone({ open, fresh, check });
};

/** Excalidraw's layout for a phone opens its panel by a button of its own, whether or not the one at the side is hidden. */
const onPhone: Scenario = async ({ open, check }) => {
  const work = document.querySelector<HTMLElement>(".work")!;
  work.style.maxWidth = "700px";
  try {
    for (const isShown of [true, false]) {
      const how = `the phone layout, with the panel at the side ${isShown ? "shown" : "hidden"}`;
      const b = await open(stored(services()), false, isShown);
      const phone = () => document.querySelector<HTMLElement>(".App-mobile-menu");
      const titles = () => [...(phone()?.querySelectorAll("legend, h3, .control-label") ?? [])].filter(canBeSeen).map((e) => e.firstChild?.textContent ?? "");
      check(`${how}: nothing at the side, and no button for it`, !canBeSeen(phone()) && !canBeSeen(island()) && !canBeSeen(panelButton()));
      await b.hand.key("r");
      await b.hand.push(document.querySelector<HTMLElement>('.App-toolbar-content [aria-label="Edit"]')!);
      check(`${how}: Excalidraw's own has "Shapes" and no "Align": ${titles().join(", ")}`, titles().includes("Stroke") && titles().includes("Shapes") && !titles().includes("Align"));
      const [there, changes] = [live(b).length, b.changes()];
      await b.hand.push([...phone()!.querySelectorAll<HTMLElement>("button")].find((e) => e.title === "Add a shape: Diamond")!);
      check(`${how}: a press adds a shape, as one change`, live(b).length > there && b.changes() - changes === 1);
      await b.hand.key("s");
      const place = popup()?.getBoundingClientRect();
      check(`${how}: S opens the colours, on the screen: ${place ? `${Math.round(place.left)} to ${Math.round(place.right)}` : "none"}`, place !== undefined && place.left >= 0 && place.right <= innerWidth);
    }
    // Excalidraw's own "Align" moves each part of a shape by itself, and fails at the arrow in the middle of it.
    for (const [how, maxWidth, maxHeight] of [["a narrow canvas", "700px", ""], ["a low canvas", "940px", "460px"]] as const) {
      Object.assign(work.style, { maxWidth, maxHeight });
      const shape = (owner: string, name: string, x: number) => shapeSkeletons({ owner, shape: name, x, y: 60, ink: "#ecebe6" });
      const b = await open(stored([...shape("t", "cylinder", 180), ...shape("u", "datastore", 360), box("s", 200, 320)]));
      b.bob.link("t-1", "bottom", "s", [...middle(the(b, "s"))]);
      await b.hand.quiet();
      await b.hand.key("a", { metaKey: true });
      await b.hand.push(document.querySelector<HTMLElement>('.App-toolbar-content [aria-label="Edit"]')!);
      const offered = [...document.querySelectorAll<HTMLElement>(".App-mobile-menu fieldset")].find((e) => canBeSeen(e) && e.querySelector("legend")?.textContent === "Align");
      const names = [...(offered?.querySelectorAll("button") ?? [])].map((e) => e.getAttribute("aria-label"));
      check(`${how} like a phone's: three things are lined up by BOB's own buttons: ${names.join(", ")}`, names.join() === ALIGNS.map(({ name }) => name).join());
      const before = picture(b);
      const [was, changes] = [new Map(live(b).map((e) => [e.id, e.x])), b.changes()];
      const went = (owner: string) => [...new Set(live(b).filter((e) => e.id.startsWith(owner)).map((e) => Math.round(e.x - was.get(e.id)!)))].join(" and ");
      await b.hand.push(offered!.querySelector<HTMLElement>("button")!);
      check(`${how}: by their left edges, each shape whole: ${went("t-")}; ${went("u-")}; ${went("s")}`, [went("t-"), went("u-"), went("s")].join() === "0,-180,-20" && b.changes() > changes);
      await b.hand.undo();
      check(`${how}: one undo takes it back`, picture(b) === before);
    }
  } finally {
    Object.assign(work.style, { maxWidth: "", maxHeight: "" });
  }
};

/** The shapes out of the panel. */
const placing: Scenario = async ({ open, check }) => {
  const b = await open(stored([]), false, true);
  const { step, back } = stepping(b, check);
  const { width, height } = b.editor.getAppState();
  const looks = (e: El) => [e.strokeColor, e.backgroundColor, e.fillStyle, (e as { strokeWidth?: number }).strokeWidth, e.strokeStyle, (e as { roughness?: number }).roughness, e.opacity].join(" ");
  for (const [at, { id, name }] of SHAPES.entries()) {
    const [had, changes] = [new Set(live(b).map((e) => e.id)), b.changes()];
    // Somewhere else each time, or it lies a step beside the last one.
    b.editor.updateScene({ appState: { scrollX: -1000 * at, scrollY: 0 } });
    await b.hand.quiet();
    await step(name, () => b.hand.push(named(`Add a shape: ${name}`)));
    const parts = live(b).filter((e) => !had.has(e.id));
    const { x, y } = enclosing(parts.map(boxOf));
    const size = enclosing(parts.map(boxOf));
    const off = [x + size.width / 2 - (1000 * at + width / 2), y + size.height / 2 - height / 2].map(Math.round);
    check(`${name}: it lies in the middle of what shows, ${off} from it, as one change`, parts.length > 0 && off.every((n) => Math.abs(n) <= 2) && b.changes() - changes === 1);
    check(`${name}: it is selected, and the keyboard is for the drawing`, parts.every((e) => isIn(b, e.id) || e.containerId) && document.activeElement?.closest(".excalidraw-container") === document.activeElement);
    const wanted = `${LOOKS.dark.ink} transparent solid 1 solid 0 100`;
    const odd = parts.filter((e) => e.type !== "text" && looks(e) !== wanted && id !== "parallel");
    check(`${name}: with nothing picked it looks as before: ${odd.map(looks).join("; ") || wanted}`, odd.length === 0);
    if (at === 0) await back("undo", name).then(() => check("one undo takes the whole shape away", live(b).length === had.size));
  }

  const c = await open(stored([]), false, true);
  const press = (selector: string) => c.hand.push(island()!.querySelector<HTMLElement>(selector)!);
  await press('.color-picker__top-picks [data-testid="color-top-pick-#7950f2"]');
  await press('.color-picker__top-picks [data-testid="color-top-pick-#ffa94d"]');
  for (const name of ["Cross-hatch", "Extra bold", "Dashed", "Cartoonist"]) {
    const found = [...island()!.querySelectorAll<HTMLElement>("label, button")].find((e) => e.title.startsWith(name));
    if (!found) throw new Error(`The panel has no "${name}".`);
    await c.hand.push(found);
  }
  await c.hand.push(named("Add a shape: Titled box"));
  const parts = live(c);
  check(`a shape gets what was picked: ${parts.map(looks).join("; ")}`, parts.length === 3 && parts.filter((e) => e.type === "rectangle").every((e) => looks(e) === "#7950f2 #ffa94d cross-hatch 4 dashed 2 100") && parts.every((e) => e.strokeColor === "#7950f2"));
  check(`what is picked in the second row is marked: ${island()!.querySelectorAll(".color-picker__top-picks .active").length}`, island()!.querySelectorAll(".color-picker__top-picks .active").length === 2);
};

const popup = () => document.querySelector<HTMLElement>("[data-radix-popper-content-wrapper]");
/** Excalidraw's pickers, which keys open too. */
const picking: Scenario = async ({ open, check }) => {
  const text = { id: "words", type: "text", x: 560, y: 300, width: 90, height: 25, text: "Beside it", fontSize: 20, strokeColor: LOOKS.dark.ink } as Skeleton;
  for (const isShown of [true, false]) {
    const how = isShown ? "with the panel shown" : "with the panel hidden";
    const b = await open(stored([...services(), text]), false, isShown);
    if (isShown) await aside(b);
    const things: [string, () => Promise<void>, string, { shiftKey?: boolean }][] = [
      ["a box", () => b.hand.click([600, 92]), "s", {}],
      ["a box", () => b.hand.click([600, 92]), "g", {}],
      ["a text", () => b.hand.click([590, 310]), "F", { shiftKey: true }],
      ["the tool for a box", () => b.hand.key("r").then(() => {}), "s", {}],
    ];
    for (const [what, select, key, held] of things) {
      await b.hand.key("v");
      await b.hand.click([700, 400]);
      await select();
      const [before, changes] = [picture(b), b.changes()];
      await b.hand.key(key, held);
      const state = () => `${b.editor.getAppState().openPopup ?? "none"}, ${popup() ? "drawn" : "not drawn"}`;
      if (isShown) {
        const place = popup()?.getBoundingClientRect();
        check(`${how}, ${what}: ${held.shiftKey ? "Shift+" : ""}${key} opens a picker on the screen: ${state()}`, place !== undefined && place.left > 0 && place.right < innerWidth);
        await b.hand.key("Escape");
        check(`${how}, ${what}: and Escape closes it: ${state()}`, popup() === null);
        continue;
      }
      check(`${how}, ${what}: ${held.shiftKey ? "Shift+" : ""}${key} opens no picker: ${state()}`, popup() === null && !b.editor.getAppState().openPopup);
      await b.hand.key("r");
      check(`${how}, ${what}: the next key is for the drawing: ${b.editor.getAppState().activeTool.type}`, b.editor.getAppState().activeTool.type === "rectangle" && picture(b) === before && b.changes() === changes);
    }
  }

  // A picker that is open while something of BOB's comes to be selected.
  for (const [what, spot, key, held] of [["the colours", [600, 92], "s", {}], ["the fonts", [590, 310], "F", { shiftKey: true }]] as const) {
    const b = await open(stored([...services(), text]), false, true);
    await aside(b);
    await b.hand.click(spot);
    await b.hand.key(key, held);
    const wasOpen = popup() !== null;
    const before = picture(b);
    // To the drawing, as from the picker's colours. The fonts have a field, which would take the key for its own.
    if (what === "the fonts") b.editor.updateScene({ appState: { selectedElementIds: Object.fromEntries(live(b).map((e) => [e.id, true as const])) } });
    else await b.hand.key("a", { metaKey: true });
    await b.hand.quiet();
    check(`${what}: open before, and closed when a piece is selected: ${b.editor.getAppState().openPopup ?? "none"}`, wasOpen && isIn(b, "p-body") && popup() === null && !b.editor.getAppState().openPopup);
    await b.hand.key("r");
    check(`${what}: so the next key changes nothing on the board: ${between(before, picture(b))}`, picture(b) === before && b.editor.getAppState().activeTool.type === "rectangle");
  }
};

/** What the panel is for beside a single shape: arrows with a shape, and the tools. */
const withArrows: Scenario = async ({ open, check }) => {
  const b = await open(stored(services()), false, true);
  await aside(b);
  for (const [key, what, part] of [["l", "a line", "Stroke"], ["t", "a text", "Font size"], ["p", "the pen", "Stroke"]] as const) {
    await b.hand.key(key);
    check(`the tool for ${what} has the panel: ${partsShown().join(", ")}`, partsShown().includes(part) && partsShown().includes("Shapes") && !partsShown().includes("Align"));
  }
  await b.hand.key("v");
  const line = () => the(b, "a");
  const onLine = () => middle(boxOf(line()));
  await b.hand.click([600, 92]);
  await b.hand.click(onLine(), { shiftKey: true });
  check(`a box with an arrow has it, and no "Align" for the one thing: ${partsShown().join(", ")}`, isIn(b, "a") && isIn(b, "box") && ["Stroke", "Opacity", "Layers", "Shapes"].every((part) => partsShown().includes(part)) && !partsShown().includes("Align"));
  check(`and no bar: ${barWords() || "none"}`, barWords() === "");

  await b.hand.click([700, 400]);
  await b.hand.click(onLine());
  const [before, changes, parts] = [picture(b), b.changes(), partsShown().join()];
  const later = [...document.querySelectorAll<HTMLElement>(".selection-bar button")].find((e) => e.textContent === "Later")!;
  await b.hand.push(later);
  const lineStyle = () => island()!.querySelector<HTMLInputElement>('input[name="strokeStyle"]:checked')?.closest("label")?.title ?? "nothing";
  check(`"Later" makes it ${line().strokeStyle}, as one change, and the panel stays and shows it: ${lineStyle()}`, line().strokeStyle === "dashed" && b.changes() - changes === 1 && parts.includes("Arrowheads") && partsShown().join() === parts && lineStyle() === "Dashed");
  check("the arrow stays selected, and its bar is there", isIn(b, "a") && barWords() === "Waits, Later");
  await b.hand.undo();
  check(`one undo takes it back: ${between(before, picture(b))}`, picture(b) === before);
};

/** The rule that counts what can be lined up fails: what is selected must be known all the same. */
const failing: Scenario = async ({ open, check }) => {
  const { warn } = console;
  let armed = false;
  // Not enumerable, so that Excalidraw's own copies and the saved scene do not meet it.
  const customData = Object.defineProperty({}, "bob", {
    get() {
      if (armed && new Error().stack?.includes("thingsIn")) throw new Error("This rule fails.");
      return undefined;
    },
  });
  const b = await open(stored(services()), false, true);
  await aside(b);
  b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => (e.id === "box" ? ({ ...e, customData } as typeof e) : e)) });
  await b.hand.quiet();
  await b.hand.click([600, 92]);
  const had = partsShown();
  console.warn = () => {};
  try {
    armed = true;
    await b.hand.click(middle(bodyOf(b, "p")));
    check(`a piece after a box, while the rule for "Align" fails: ${partsShown().join(", ")}`, had.includes("Stroke") && isIn(b, "p-body") && partsShown().join() === "Shapes");
    check(`and its own bar: ${barWords()}`, barWords().includes("Delete"));
  } finally {
    armed = false;
    console.warn = warn;
  }
};

/** Excalidraw draws BOB's sections inside its own page: one that fails must not take the canvas along. */
const breaking: Scenario = async ({ open, check }) => {
  const b = await open(stored(services()), false, true);
  await aside(b);
  const { view } = b.bob;
  const { error } = console;
  let armed = false;
  const odd = new Map<object, ReturnType<typeof view>>();
  /**
   * Only BOB's sections ask how many things there are to align. This number fails when it is compared, so while they are drawn:
   * a property that fails when it is read stops React itself, which looks at all of them for its own notes.
   */
  const failing = Object.defineProperty({}, "valueOf", { value: () => { throw new Error("This section fails."); } }) as unknown as number;
  b.bob.view = () => {
    const now = view();
    if (!armed) return now;
    if (!odd.has(now)) odd.set(now, { ...now, align: failing });
    return odd.get(now)!;
  };
  console.error = () => {};
  try {
    armed = true;
    await b.hand.click(middle(bodyOf(b, "p")));
    await b.hand.click([600, 92]);
    check(`a section that fails takes only BOB's sections along: ${partsShown().join(", ")}`, document.querySelector("canvas.interactive") !== null && partsShown().includes("Layers") && !partsShown().includes("Shapes"));
    armed = false;
    await b.hand.click(middle(bodyOf(b, "p")));
    check(`and they are back with the next selection: ${partsShown().join(", ")}`, partsShown().join() === "Shapes");
  } finally {
    armed = false;
    console.error = error;
  }
};

/** How far apart two courses of an arrow are at most. */
const apart = (one: El, two: El): number => {
  const points = (e: El) => (e.points ?? []).map(([x = 0, y = 0]) => [e.x + x, e.y + y] as const);
  const [a, b] = [points(one), points(two)];
  return a.length === b.length ? Math.max(...a.map(([x, y], n) => Math.hypot(x - b[n]![0], y - b[n]![1]))) : Infinity;
};
const copyOf = (e: El): El => structuredClone(e);

const aligning: Scenario = async ({ open, check }) => {
  const three = (): Skeleton[] => {
    const [p, q, r] = [piece("p", "service", "Service", 0, 40), piece("q", "cache", "Cache", 260, 0), piece("r", "database", "Store", 640, 200)];
    return [arrow("a", p, q, "asks"), arrow("b", q, r), ...p, ...q, ...r];
  };
  const pick = async (b: Bench, ...owners: string[]) => {
    await b.hand.click([500, 420]);
    for (const owner of owners) await b.hand.click(middle(bodyOf(b, owner)), { shiftKey: true });
  };
  /** The edges and middles of the bodies, for what each way lines up. */
  const at = (b: Bench, how: How, ...owners: string[]) =>
    owners.map((owner) => {
      const { x, y, width, height } = bodyOf(b, owner);
      return { left: x, centre: x + width / 2, right: x + width, across: x, top: y, middle: y + height / 2, bottom: y + height, down: y }[how];
    });
  const gaps = (b: Bench, how: How, ...owners: string[]) => {
    const boxes = owners.map((owner) => bodyOf(b, owner)).map((e) => (how === "across" ? [e.x, e.x + e.width] : [e.y, e.y + e.height]) as [number, number]).sort((one, two) => one[0] - two[0]);
    return boxes.slice(1).map(([from], n) => from - boxes[n]![1]);
  };
  const isSame = (all: readonly number[]) => all.every((n) => Math.abs(n - all[0]!) < 0.01);
  /** Whether both ends lie beside what they are attached to, as far off as Excalidraw keeps them. */
  const isJoined = (b: Bench, id: string): boolean => {
    const e = the(b, id);
    return (["start", "end"] as const).every((end) => {
      const holder = the(b, (end === "start" ? e.startBinding : e.endBinding)!.elementId);
      const { x, y } = tip(e, end);
      const off = Math.max(holder.x - x, x - holder.x - holder.width, holder.y - y, y - holder.y - holder.height);
      return Math.abs(off - OFF) < 1;
    });
  };

  // Each way, by its button.
  for (const { how, name } of ALIGNS) {
    const b = await open(stored(three()), false, true);
    await aside(b, 260, 140);
    const { step } = stepping(b, check);
    await pick(b, "p", "q", "r");
    const [before, changes] = [picture(b), b.changes()];
    const selected = Object.keys(b.editor.getAppState().selectedElementIds).sort().join();
    await step(name, () => b.hand.push(named(name)));
    const after = picture(b);
    const found = leastFor(how) === 3 ? gaps(b, how, "p", "q", "r") : at(b, how, "p", "q", "r");
    check(`${name}: ${found.map((n) => Math.round(n * 10) / 10).join(", ")}, as one change`, isSame(found) && after !== before && b.changes() - changes === 1);
    check(`${name}: the three stay selected`, Object.keys(b.editor.getAppState().selectedElementIds).sort().join() === selected);
    check(`${name}: the arrows are where the pieces are`, isJoined(b, "a") && isJoined(b, "b"));
    await step(`${name} again`, () => b.hand.push(named(name)));
    check(`${name}: pressed again, nothing changes: ${between(after, picture(b))}`, picture(b) === after && b.changes() - changes === 1);
    await step(`${name}: undo`, b.hand.undo);
    check(`${name}: one undo takes it back: ${between(before, picture(b))}`, picture(b) === before);
    await step(`${name}: redo`, b.hand.redo);
    check(`${name}: and one redo brings it again: ${between(after, picture(b))}`, picture(b) === after);
  }

  // The keys, also where the panel is hidden, and what follows the arrows.
  for (const [key, held, how] of [["ArrowLeft", { metaKey: true, shiftKey: true }, "left"], ["ArrowRight", { metaKey: true, shiftKey: true }, "right"], ["ArrowUp", { metaKey: true, shiftKey: true }, "top"], ["ArrowDown", { metaKey: true, shiftKey: true }, "bottom"], ["h", { altKey: true }, "across"], ["v", { altKey: true }, "down"]] as const) {
    const b = await open(stored([...group("g", "vpc", "Network", 0, 0, 0, 300, 240), ...piece("p", "service", "Service", 40, 60), ...piece("q", "cache", "Cache", 480, 100), ...piece("r", "cache", "Cache", 700, 330)]));
    const { step } = stepping(b, check);
    await b.hand.click([500, 420]);
    await b.hand.key("a", { metaKey: true });
    const inside = () => [bodyOf(b, "p").x - the(b, "g-group").x, bodyOf(b, "p").y - the(b, "g-group").y].join();
    const [before, was, changes] = [picture(b), inside(), b.changes()];
    await step(`${key} on a group and two pieces`, () => b.hand.key(key, held));
    const boxes = ["g-group", "q-body", "r-body"].map((id) => the(b, id));
    const edges = { left: (e: El) => e.x, right: (e: El) => e.x + e.width, top: (e: El) => e.y, bottom: (e: El) => e.y + e.height };
    const [one, two, last] = [boxes[0]!, boxes[1]!, boxes[2]!];
    const found = how === "across" ? [two.x - one.x - one.width, last.x - two.x - two.width] : how === "down" ? [middle(two)[1] - middle(one)[1], middle(last)[1] - middle(two)[1]] : boxes.map(edges[how]);
    const isRight = how === "down" ? found[0]! > 0 : isSame(found);
    check(`${key}: ${how}, ${found.map(Math.round).join(", ")}, as one change`, isRight && picture(b) !== before && b.changes() - changes === 1);
    check(`${key}: the group goes with its piece: ${inside()}`, inside() === was);
    await b.hand.undo();
    check(`${key}: one undo takes it back`, picture(b) === before);
  }

  {
    // Two pieces in a group, a shape of several parts, words and arrows of the two other kinds.
    const [p, q, r] = [piece("p", "service", "Service", 40, 60), piece("q", "cache", "Cache", 340, 260), piece("r", "database", "Store", 620, 60)];
    const straight = { ...arrow("a", p, q, "asks"), elbowed: false, startArrowhead: null, points: [[0, 0], [242, 200]], width: 242, height: 200 } as Skeleton;
    const b = await open(stored([...group("g", "vpc", "Network", 0, 0, 0, 480, 420), straight, arrow("b", q, r), ...p, ...q, ...r]), false, true);
    await aside(b, 260, 140);
    const { step } = stepping(b, check);
    await pick(b, "p", "q");
    const ground = copyOf(the(b, "g-group"));
    await step("two pieces of one group", () => b.hand.push(named("Line up the middles, one above the other")));
    check(`they stand in one column: ${at(b, "centre", "p", "q").join(", ")}, and the group stays`, isSame(at(b, "centre", "p", "q")) && the(b, "g-group").x === ground.x);
    check("the arrows follow", isJoined(b, "a") && isJoined(b, "b"));
    const words = live(b).find((e) => e.containerId === "a")!;
    const [on, line] = [middle(boxOf(words)), middle(boxOf(the(b, "a")))];
    check(`the words are on their arrow: ${Math.round(Math.hypot(on[0] - line[0], on[1] - line[1]))} off`, Math.hypot(on[0] - line[0], on[1] - line[1]) < 2);
    // Excalidraw brings the ends of an arrow anew when what it is attached to moves by a key. There and back again it must be the same.
    const mine = copyOf(the(b, "a"));
    await pick(b, "q");
    await b.hand.key("ArrowRight");
    await b.hand.key("ArrowLeft");
    check(`Excalidraw would lay the straight arrow there too: ${apart(mine, the(b, "a")).toFixed(2)} off`, apart(mine, the(b, "a")) < 1);
  }
  {
    // Shapes drawn by hand, one of several parts, with Excalidraw's own arrows aimed beside the middle.
    const b = await open(stored([]), false, true);
    await b.hand.push(named("Add a shape: Cylinder"));
    const can = live(b).map((e) => e.id);
    const { width, height } = b.editor.getAppState();
    const [cx, cy] = [width / 2, height / 2];
    await b.hand.key("r");
    await b.hand.drag([cx + 160, cy - 200], [cx + 260, cy - 120]);
    const square = live(b).find((e) => !can.includes(e.id))!.id;
    await b.hand.key("o");
    await b.hand.drag([cx + 300, cy + 60], [cx + 420, cy + 160]);
    const round = live(b).find((e) => e.type === "ellipse" && !can.includes(e.id))!.id;
    b.editor.updateScene({ appState: { currentItemArrowType: "sharp" } });
    await b.hand.key("a");
    await b.hand.drag([cx + 230, cy - 116], [cx + 340, cy + 62]);
    const line = live(b).find((e) => e.type === "arrow")!.id;
    check(`an ordinary arrow joins the two: ${the(b, line).startBinding?.elementId === square} ${the(b, line).endBinding?.elementId === round}`, the(b, line).startBinding?.elementId === square && the(b, line).endBinding?.elementId === round);
    await b.hand.key("Escape");
    await b.hand.click([cx - 300, cy + 200]);
    await b.hand.key("a", { metaKey: true });
    const shape = () => enclosing(can.map((id) => boxOf(the(b, id))));
    const before = shape();
    const { step } = stepping(b, check);
    await step("a cylinder, a box and an ellipse", () => b.hand.push(named("Line up the right edges")));
    const rights = [shape(), the(b, square), the(b, round)].map(({ x, width: w }) => x + w);
    check(`their right edges: ${rights.map(Math.round).join(", ")}, and the cylinder is whole`, rights.every((n) => Math.abs(n - rights[0]!) < 0.01) && Math.abs(shape().width - before.width) < 0.01 && Math.abs(shape().height - before.height) < 0.01);
    const mine = copyOf(the(b, line));
    await b.hand.click([cx - 300, cy + 200]);
    await b.hand.click(middle(the(b, round)).map((n, axis) => n + (axis ? 0 : -the(b, round).width / 2)) as unknown as Spot);
    check("the ellipse is selected", isIn(b, round));
    await b.hand.key("ArrowRight");
    await b.hand.key("ArrowLeft");
    // The box has round corners, which BOB's rule for the outline leaves out: with sharp ones it is as near as above.
    check(`Excalidraw would lay the arrow there too: ${apart(mine, the(b, line)).toFixed(2)} off`, apart(mine, the(b, line)) < 2);
  }
  {
    // Things that lie on each other afterwards, or nearly: there an end has no room beside the outline.
    for (const [what, y] of [["on each other", 30], ["a few pixels from each other", 64]] as const) {
      const b = await open(stored([box("one", 0, 0), box("two", 300, y)]), false, true);
      await aside(b);
      b.editor.updateScene({ appState: { currentItemArrowType: "sharp" } });
      await b.hand.key("a");
      await b.hand.drag([70, 20], [310, y + 40]);
      await b.hand.key("Escape");
      const line = live(b).find((e) => e.type === "arrow")!.id;
      const isBound = the(b, line).startBinding?.elementId === "one" && the(b, line).endBinding?.elementId === "two";
      await b.hand.click([700, 400]);
      await b.hand.key("a", { metaKey: true });
      await b.hand.push(named("Line up the left edges"));
      const mine = copyOf(the(b, line));
      const seen: string[] = [];
      let most = 0;
      for (const id of ["two", "one"]) {
        await b.hand.click([700, 400]);
        // Along the edge, where the other one does not lie over it.
        await b.hand.click([the(b, id).x + 40, id === "one" ? 0 : y + 60]);
        await b.hand.key("ArrowRight");
        await b.hand.key("ArrowLeft");
        const off = apart(mine, the(b, line));
        most = Math.max(most, off);
        seen.push(`${id} ${isIn(b, id) ? "" : "not selected "}${off.toFixed(2)}`);
      }
      check(`two boxes ${what}: Excalidraw leaves the arrow there too, after a step of each: ${seen.join(", ")} off`, isBound && the(b, "two").x === 0 && most < 1 && !seen.some((each) => each.includes("not selected")));
    }
  }
  {
    // A group made by hand, with an arrow in it that hangs on its box and has a loose end.
    const loose = { id: "a", type: "arrow", x: 85, y: 30, width: 95, height: 90, points: [[0, 0], [95, 90]], elbowed: false, start: { id: "one" }, endArrowhead: "arrow", strokeColor: LOOKS.dark.ink, strokeWidth: 1, roughness: 0 } as Skeleton;
    const b = await open(stored([box("one", 0, 0), loose, box("two", 300, 200)]), false, true);
    await aside(b);
    const { step } = stepping(b, check);
    await b.hand.click([40, 0]);
    await b.hand.click([132, 75], { shiftKey: true });
    await b.hand.key("g", { metaKey: true });
    const inGroup = [the(b, "one"), the(b, "a")].map((e) => e.groupIds.at(-1));
    const isWhole = inGroup[0] !== undefined && inGroup[0] === inGroup[1] && the(b, "a").startBinding?.elementId === "one";
    await b.hand.key("a", { metaKey: true });
    const [before, changes] = [picture(b), b.changes()];
    const was = [copyOf(the(b, "one")), copyOf(the(b, "a"))] as const;
    await step("a group made by hand, with an arrow that has a loose end", () => b.hand.push(named("Line up the bottom edges")));
    const [down, along] = [the(b, "one").y - was[0].y, apart(was[1], the(b, "a"))];
    const low = Math.max(...["one", "a"].map((id) => boxOf(the(b, id))).map((e) => e.y + e.height));
    check(`the arrow goes along as it is: ${down} down and ${along}, to ${low}`, isWhole && down > 100 && Math.abs(along - down) < 0.01 && Math.abs(low - 260) < 0.01 && the(b, "two").y === 200);
    check(`as one change, and one undo takes it back`, b.changes() - changes === 1 && (await b.hand.undo(), picture(b) === before));
  }
  {
    const b = await open(stored(services()), false, true);
    await aside(b);
    const { step } = stepping(b, check);
    await b.hand.click([240, 235]);
    await b.hand.click([600, 92], { shiftKey: true });
    await step("a group beside a box", () => b.hand.push(named("Line up the bottom edges")));
    const [ground, other] = [the(b, "g-group"), the(b, "box")];
    check(`the box goes down to the group's edge: ${other.y + other.height} and ${ground.y + ground.height}`, Math.abs(other.y + other.height - ground.y - ground.height) < 0.01 && ground.y === 0);
    const [before, changes] = [picture(b), b.changes()];
    await b.hand.click([700, 400]);
    await b.hand.click([240, 235]);
    await step("a key on a group alone", () => b.hand.key("ArrowDown", { metaKey: true, shiftKey: true }));
    check("does nothing", picture(b) === before && b.changes() === changes);
  }
};

export const PANEL: Readonly<Record<string, Scenario>> = { panel: panelling, align: aligning };
