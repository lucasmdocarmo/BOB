// "Teach Me": the window that goes through a stage, the light on the drawing, and what of both is left when it goes. Tried in the whole
// app, as in challenge.ts.
import type { Teaching } from "../api/types.ts";
import { isWritten } from "../challenge/stages.ts";
import { during, inApp, inTurn, until, type App } from "./challenge.ts";
import { WIDE, answered, canAsk, coming, isOff, last, said, sent } from "./finish.ts";
import { PUT } from "../lesson/answer.ts";
import { pull } from "./edges.ts";
import { wait } from "./hand.ts";
import type { Bench, Scenario } from "./scenarios.ts";

type Check = Parameters<Scenario>[0]["check"];
type Change = Parameters<typeof inApp>[2];

const CHANGED = "Your drawing has changed since these steps were made. Make new steps";
const FEW = "Claude's steps were not complete. Try again.";
const NOT_THERE = "The parts of this step are not on your board now.";

const shown = (app: App) => app.find(".teach");
const words = (app: App) => app.find(".teach .body")?.textContent ?? "";
const heading = (app: App) => app.find(".teach h3")?.textContent ?? "";
const at = (app: App) => app.find(".teach .at")?.textContent ?? "";
const light = (app: App) => app.find(".along");
const rect = (on: HTMLElement | null) => on!.getBoundingClientRect();
const scene = (b: Bench) => JSON.stringify(b.editor.getSceneElementsIncludingDeleted());
const ready = (app: App) => until("step", () => app.find(".teach h3"));
const teach = async (app: App) => {
  await app.press(app.button("Teach Me"));
  await ready(app);
};
/** The app with the News feed at a stage that is solved. */
async function atStage(stage: number, ask = "", more?: Change, size = WIDE) {
  const app = await inApp(size, `attempt=${stage}${ask}`, more);
  const go = async () => {
    // An empty stage has nothing to teach.
    if (isWritten(stage)) await app.commands.save_answer({ board_id: app.id, stage, text: "A post, its author, and who follows whom.", base_version: 0 });
    await app.commands.mark_solved({ board_id: app.id, stage });
    await app.start();
    const b = await app.open("News feed");
    await until("button", () => app.all(".stage-buttons .btn").find((each) => each.textContent === "Teach Me"));
    return b;
  };
  return { app, go };
}
const run = (stage: number, ask: string, doing: (check: Check, app: App, b: Bench) => Promise<void>, more?: Change, size = WIDE): Scenario => async ({ check }) => {
  const { app, go } = await atStage(stage, ask, more, size);
  await during(check, app, async () => doing(check, app, await go()));
};

/** A press on this part of the window, moved so far and let go there. What the pointer does after that is nothing to it. */
const dragged = async (app: App, on: string, x: number, y: number) => {
  const { PointerEvent } = app.page();
  const from = rect(app.find(on));
  const [sx, sy] = [from.left + 12, from.top + 8];
  const send = (to: EventTarget, type: string, dx: number, dy: number) => to.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, isPrimary: true, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX: sx + dx, clientY: sy + dy }));
  send(app.find(on)!, "pointerdown", 0, 0);
  send(app.page(), "pointermove", x / 2, y / 2);
  send(app.page(), "pointermove", x, y);
  send(app.page(), "pointerup", x, y);
  send(app.page(), "pointermove", 0, 0);
  await wait(60);
};

/** From the window to the lesson, whose own drawing goes on the board, and back to the window. */
const putLesson = async (app: App) => {
  await app.press(app.button("Open the lesson", ".teach"));
  await until("lesson", () => app.find(".over-board h2"));
  await app.press(app.button(PUT, ".over-board"));
  await wait(1200);
  await teach(app);
};

/** For pictures: it goes to a step, and leaves the app on the screen. `?stage=`, `?step=`, `?size=960x650`, `?lesson=`, `?widths=340x340`, `?view=Document`, and more. */
const picture: Scenario = async ({ check }) => {
  const of = new URLSearchParams(location.search);
  const [width = 1320, height = 840] = (of.get("size") ?? "").split("x").filter(Boolean).map(Number);
  const lesson = of.get("lesson");
  const { app, go } = await atStage(Number(of.get("stage") ?? 6), lesson ? `&lesson=${lesson}&real` : "", undefined, { width, height });
  const [document, chat] = (of.get("widths") ?? "").split("x").filter(Boolean).map(Number);
  if (document) localStorage.setItem("bob.widths", JSON.stringify({ document, chat }));
  if (of.has("chat") && of.get("chat") !== "0") localStorage.setItem("bob.chat", "shown");
  await go();
  localStorage.removeItem("bob.widths");
  if (of.has("view")) await app.view(of.get("view") as "Both");
  if (of.get("chat") === "0") await app.press(app.button("Chat", ".bar"));
  await canAsk(app).catch(() => {});
  if (of.has("light")) await app.press(app.button("Light board", ".bar"));
  await teach(app);
  if (of.has("put")) await putLesson(app);
  for (let n = 1; n < Number(of.get("step") ?? 1); n++) await app.press(app.button("Next", ".teach"));
  if (of.has("if")) await app.press(app.button("What if not?", ".teach"));
  await wait(Number(of.get("after") ?? 3500));
  const moving = app.page().document.getAnimations();
  check(`it stands, with ${moving.map((each) => `${(each as CSSAnimation).animationName} ${each.playState} ${Math.round(Number(each.currentTime))}`).join(", ") || "nothing that moves"}`, shown(app) !== null);
  // A window that lies behind others gets no frames, and its animations stand at their beginning.
  if (of.get("ends") !== "0") for (const each of moving) each.finish();
};

/** Nothing on the board is dimmed, and nothing of the window is left. */
const isGone = (app: App, b: Bench) => shown(app) === null && light(app) === null && b.bob.view().spot === null;
const key = async (app: App, name: string) => {
  const isFree = app.key(name);
  await wait(60);
  return !isFree;
};

/** Asked for once, kept, and then there without a request. Nothing of it is in the drawing. */
const opening = run(6, "", async (check, app, b) => {
  await canAsk(app);
  // The learner's last step: the box is moved and selected.
  const boxAt = () => b.editor.getSceneElements().find(({ id }) => id === "box")!.x;
  const stood = boxAt();
  const captureUpdate = "IMMEDIATELY" as never;
  b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => (e.id === "box" ? { ...e, x: e.x + 30, version: e.version + 1, versionNonce: e.versionNonce + 1 } : e)) as never, appState: { selectedElementIds: { box: true } } as never, captureUpdate });
  await b.hand.quiet(900);
  const [was, saves, before] = [scene(b), app.asked.filter((name) => name === "save_board").length, sent(app)];
  const { MouseEvent } = app.page();
  const click = (detail: number) => app.button("Teach Me").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail }));
  click(1);
  click(1);
  await until("window", () => shown(app));
  await app.press(app.button("Teach Me"));
  check(`while Claude writes the window says so, and has a Stop: "${words(app)}"`, words(app).startsWith("BOB is preparing the steps...") && app.button("Stop", ".teach") !== null);
  await ready(app);
  check(`three presses are one request, with its aim and the print of the work: ${sent(app) - before}, ${JSON.stringify(last(app).about)}`, sent(app) - before === 1 && last(app).about?.aim === "teach" && last(app).about?.stage === 6 && Boolean(last(app).about?.print));
  check(`the first step has its title, its number and its texts: "${heading(app)}", ${at(app)}`, heading(app) === "Service asks Links" && at(app) === "Step 1 of 4" && /Why: The reader/.test(words(app)) && /Theory: A syn/.test(words(app)) && !/With a queue/.test(words(app)));
  await app.press(app.button("What if not?", ".teach"));
  check("what would be otherwise comes with a press", /If not: With a queue/.test(words(app)));
  check(`the chat has no step, only what it is about: ${said(app).length}`, said(app).length === 2 && !said(app).some((each) => /Service asks|Step 1/.test(each.textContent ?? "")));

  // The light, and the dot on its way.
  check(`the arrow is lit, and the rest dimmed: ${b.bob.view().spot}`, app.all(".along .line[data-way]").length === 1 && app.find(".along .veil") !== null && b.bob.view().spot?.length === 3);
  const dot = () => Number(app.find(".along .dot")?.getAttribute("cx"));
  const seen: number[] = [];
  for (let n = 0; n < 14; n++) seen.push((await wait(150), dot()));
  check(`the dot goes along the arrow again and again: ${seen.map(Math.round)}`, new Set(seen.map(Math.round)).size > 5 && seen.some((x, n) => n > 0 && x < seen[n - 1]!));
  // The veil goes with the drawing when that is moved and zoomed.
  const way = b.bob.wayOf(b.bob.view().spot![0]!)!;
  const line = () => rect(app.find(".along .line[data-way]"));
  const isOnWay = () => Math.abs(line().left - b.bob.wayOf(b.bob.view().spot![0]!)![0]![0]) < 14;
  check(`the blue line lies on the arrow: ${Math.round(line().left)} and ${Math.round(way[0]![0])}`, isOnWay());
  b.editor.updateScene({ appState: { scrollX: b.editor.getAppState().scrollX + 40, zoom: { value: 0.8 as never } } as never });
  await wait(120);
  check(`and still does when the canvas is moved and zoomed: ${Math.round(line().left)}`, isOnWay() && Math.abs(line().left - way[0]![0]) > 5);

  // On, back, and what stands where nothing is shown.
  await app.press(app.button("Next", ".teach"));
  check(`Next: "${heading(app)}", one piece without a way`, at(app) === "Step 2 of 4" && b.bob.view().spot?.length === 1 && app.find(".along .dot") === null);
  await key(app, "ArrowRight");
  check(`the right arrow goes on, and a step that shows nothing leaves the board bright: ${at(app)}`, at(app) === "Step 3 of 4" && light(app) === null && !words(app).includes(NOT_THERE));
  await app.press(app.button("Next", ".teach"));
  await app.press(app.button("Next", ".teach"));
  check(`the last step stays: ${at(app)}`, at(app) === "Step 4 of 4" && isOff(app.button("Next", ".teach")));
  await key(app, "ArrowLeft");
  check(`the left arrow goes back: ${at(app)}`, at(app) === "Step 3 of 4");

  check("Escape closes it, and is not macOS's too", await key(app, "Escape"));
  check(`all is bright again, and the focus is on the button: ${app.focused()?.textContent}`, isGone(app, b) && app.focused()?.textContent === "Teach Me");
  await teach(app);
  check(`the second time the steps are there at once, and nobody is asked: ${sent(app) - before}`, sent(app) - before === 1 && at(app) === "Step 1 of 4");
  await app.press(app.button("Close", ".teach"));
  check("Close does the same as Escape", isGone(app, b) && app.focused()?.textContent === "Teach Me");
  await b.hand.quiet(700);
  check(`the drawing is what it was, with nothing to save`, scene(b) === was && app.asked.filter((name) => name === "save_board").length === saves);
  app.find(".excalidraw-container")!.focus();
  b.hand.key("z", { metaKey: true });
  await wait(100);
  check(`and there is no step for undo: Cmd+Z takes back the learner's own, ${boxAt()} to ${stood}`, boxAt() === stood);
});

/** The learner goes on with the board while a step shows. */
const erased = run(6, "", async (check, app, b) => {
  await canAsk(app);
  await teach(app);
  const erase = (ids: readonly string[]) => b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => (ids.includes(e.id) ? { ...e, isDeleted: true, version: e.version + 1, versionNonce: e.versionNonce + 1 } : e)) as never });
  const [way = "", from = "", to = ""] = b.bob.view().spot ?? [];
  erase([way]);
  await wait(150);
  check("without its arrow the pieces of the step are still lit, and no dot goes nowhere", app.find(".along .veil") !== null && app.find(".along .dot") === null);
  erase([way, from, to]);
  await wait(400);
  check(`without any of them the step tells its words, and the board is bright: "${words(app).slice(0, 60)}"`, heading(app) === "Service asks Links" && words(app).includes(NOT_THERE) && light(app) === null);
  check(`the window says that the drawing is another one: "${app.find(".teach .notice-of")?.textContent}"`, app.find(".teach .notice-of")?.textContent === CHANGED);
  await app.press(app.button("Next", ".teach"));
  await app.press(app.button("Back", ".teach"));
  check("and it goes on", at(app) === "Step 1 of 4");
  await key(app, "Escape");
  check("Escape ends it as ever", isGone(app, b));
});

/** Steps that were made for another drawing, new ones, and what becomes of the old ones when those do not come. */
let how: "" | "few" = "";
const anew = run(
  6,
  "",
  async (check, app, b) => {
    how = "";
    await canAsk(app);
    await teach(app);
    check("for the same drawing nothing is said", app.find(".teach .notice-of") === null);
    await app.press(app.button("Close", ".teach"));
    const isWay = (e: { type: string; containerId?: string | null }) => e.type === "arrow" || Boolean(e.containerId && b.editor.getSceneElements().find(({ id }) => id === e.containerId)?.type === "arrow");
    b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => (isWay(e as never) ? { ...e, isDeleted: true, version: e.version + 1, versionNonce: e.versionNonce + 1 } : e)) as never });
    await b.hand.quiet(200);
    const count = sent(app);
    await teach(app);
    await until("line", () => app.find(".teach .notice-of"));
    check(`on a drawing without its arrow the kept steps play, and the window says that it has changed`, app.find(".teach .notice-of")?.textContent === CHANGED && at(app) === "Step 1 of 4" && sent(app) === count);

    how = "few";
    const renew = () => app.press(app.button("Make new steps", ".teach"));
    await renew();
    check(`new ones are asked for: "${words(app).slice(0, 30)}"`, words(app).startsWith("BOB is preparing"));
    await ready(app);
    check(`they were not whole: the old ones stay, with the reason: "${app.find(".teach .notice-of")?.textContent}"`, app.find(".teach .notice-of")?.textContent === FEW && heading(app) === "Service asks Links");

    how = "";
    await renew();
    await until("answer", () => (coming(app)?.querySelector(".said")?.textContent ?? "").length > 10);
    await app.press(app.button("Stop", ".teach"));
    await ready(app);
    check("stopped the old ones stay, and the window has nothing to explain", heading(app) === "Service asks Links" && app.find(".teach .notice-of")?.textContent === CHANGED);

    // Pressed before Claude has ended it would wait for that, and nothing is asked for a window that is closed.
    await until("end", () => !coming(app));
    await renew();
    await key(app, "Escape");
    check("closed while Claude writes it is closed", isGone(app, b));
    await until("end", () => !coming(app));
    await wait(100);
    check("and does not come back by itself", shown(app) === null);
    const asked = sent(app);
    await teach(app);
    await wait(400);
    check(`what came meanwhile is there: ${sent(app) - asked} requests`, app.find(".teach .notice-of") === null && sent(app) === asked);
  },
  (own) => ({
    send_chat: async (ask) => {
      if (how !== "few" || ask.about?.aim !== "teach") return own.send_chat(ask);
      await wait(400);
      throw FEW;
    },
  }),
);

/** A second click, as of a double click, on what has come to stand under the pointer. */
const clickOn = (app: App, words: string, detail: number) => {
  const { MouseEvent } = app.page();
  app.button(words, ".teach").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail }));
};
const again = run(
  6,
  "",
  async (check, app) => {
    how = "few";
    await canAsk(app);
    await app.press(app.button("Teach Me"));
    await until("reason", () => words(app).includes(FEW));
    const found = shown(app)!.style.left;
    await dragged(app, ".teach > header", -120, 0);
    const at = shown(app)!.style.left;
    how = "";
    const count = sent(app);
    clickOn(app, "Try again", 1);
    await until("Stop", () => app.all(".teach button").find((each) => each.textContent === "Stop"));
    clickOn(app, "Stop", 2);
    await wait(300);
    check("the second half of a double click on Try again does not stop what the first has asked for", shown(app) !== null && words(app).startsWith("BOB is preparing"));
    check(`the window is the same one, in its place: ${found}, ${at}, ${shown(app)?.style.left}`, at !== found && shown(app)?.style.left === at);
    await ready(app);
    check(`and the steps come, for one request: ${sent(app) - count}`, sent(app) - count === 1);
  },
  (own) => ({
    send_chat: async (ask) => {
      if (how === "few") throw FEW;
      return own.send_chat(ask);
    },
  }),
);

/** The view of the canvas and the panel of styles: they make room for a step, and are back after it. */
const view = inTurn(
  run(
    6,
    "",
    async (check, app, b) => {
      await canAsk(app);
      const now = () => {
        const { scrollX, scrollY, zoom } = b.editor.getAppState();
        return [scrollX, scrollY, zoom.value].map((each) => Math.round(each * 100) / 100).join();
      };
      const hasPanel = () => app.find(".layer.no-panel") === null;
      b.editor.updateScene({ appState: { zoom: { value: 1.5 as never }, scrollX: 200, scrollY: 200 } as never });
      await wait(150);
      const was = now();
      check("before it the panel of styles shows", hasPanel());
      await teach(app);
      await wait(150);
      check(`for a step the view moves, and the panel steps aside: ${was} to ${now()}`, now() !== was && !hasPanel());
      const back = app.button("Back", ".teach");
      const seems = (on: HTMLElement) => Number(app.page().getComputedStyle(on).opacity);
      check(`Back is off on the first step, and looks it: ${seems(back)}`, isOff(back) && seems(back) < 0.6 && seems(app.button("Next", ".teach")) === 1);
      for (let n = 0; n < 3; n++) await app.press(app.button("Next", ".teach"));
      check(`so is Next on the last: ${at(app)}`, isOff(app.button("Next", ".teach")) && seems(app.button("Next", ".teach")) < 0.6 && !isOff(app.button("Back", ".teach")) && !hasPanel());
      await key(app, "Escape");
      await wait(150);
      check(`closed the canvas is where it was, with its panel: ${now()}`, now() === was && hasPanel());

      await teach(app);
      await wait(150);
      b.editor.updateScene({ appState: { scrollX: b.editor.getAppState().scrollX + 33 } as never });
      await wait(150);
      const mine = now();
      await key(app, "Escape");
      await wait(150);
      check(`who has moved it by hand meanwhile keeps that: ${now()}`, now() === mine);
      await teach(app);
      await app.press(app.button("Show the style panel"));
      check("the panel can be called while a step shows", hasPanel());
      await app.press(app.button("Hide the style panel"));
      await key(app, "Escape");
      check("and one that the learner has hidden stays hidden", !hasPanel());
      await app.press(app.button("Show the style panel"));
      await teach(app);
      await app.stage("Data Flow");
      await wait(150);
      check("another stage brings it back too", hasPanel());
    },
    undefined,
    { width: 1320, height: 840 },
  ),
  run(1, "", async (check, app) => {
    await canAsk(app);
    await teach(app);
    check("a stage that is written leaves the panel where it is", app.find(".layer.no-panel") === null);
  }),
);

/** How dark the veil is at a place of the window, from 0 to 1: the layer is drawn once more by itself, for the canvas under it cannot be read. */
async function veilAt(app: App, places: readonly { x: number; y: number }[]): Promise<number[]> {
  const svg = light(app)!;
  const { left, top, width, height } = rect(svg);
  const copy = svg.cloneNode(true) as Element;
  for (const each of copy.querySelectorAll(":scope > g, :scope > circle, :scope > path")) each.remove();
  const veil = copy.querySelector<SVGElement>(".veil")!;
  veil.style.fill = "black";
  veil.style.opacity = app.page().getComputedStyle(app.find(".along .veil")!).opacity;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await image.decode();
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const on = canvas.getContext("2d")!;
  on.drawImage(image, 0, 0);
  return places.map(({ x, y }) => on.getImageData(Math.round(x - left), Math.round(y - top), 1, 1).data[3]! / 255);
}
const bright = run(6, "", async (check, app, b) => {
  await canAsk(app);
  await teach(app);
  await wait(150);
  const middle = (id: string) => {
    const { left, top, right, bottom } = b.bob.areaOf([id])!;
    return { x: (left + right) / 2, y: (top + bottom) / 2 };
  };
  const [service = 1, links = 1, other = 0] = await veilAt(app, ["p-body", "q-body", "box"].map(middle));
  check(`the two parts of the step are bright, and the box beside them is dimmed: ${[service, links, other]}`, service === 0 && links === 0 && other > 0.6);
  await app.press(app.button("Next", ".teach"));
  await wait(150);
  const [first = 0, second = 1] = await veilAt(app, ["p-body", "q-body"].map(middle));
  check(`at the next step only its own part is: ${[first, second]}`, first > 0.6 && second === 0);
});

const LONG = `https://example.com/${"a-very-long-address-without-a-space".replaceAll("-", "")}${"x".repeat(60)}`;
const longSteps = (stage: number): Teaching => ({
  stage,
  print: null,
  made_at: 1,
  steps: ["One", "Two", "Three"].map((title) => ({ title: `${title} ${LONG}`.slice(0, 80), what: `${LONG} ${"and then some more words ".repeat(12)}`, why: LONG, theory: LONG, if_not: `Otherwise ${LONG}`, show: ["p-body"], scene: null })),
});
/** What there is to read can be read, whatever the learner presses. */
const reading = run(
  6,
  "",
  async (check, app) => {
    await canAsk(app);
    await teach(app);
    const body = app.find(".teach .body")!;
    check(`a word that is longer than the line breaks: ${body.scrollWidth} in ${body.clientWidth}`, body.scrollWidth <= body.clientWidth);
    const before = body.scrollTop;
    for (let n = 0; n < 3; n++) await key(app, "ArrowDown");
    check(`the arrow down scrolls the text: ${before} to ${body.scrollTop}`, body.scrollTop > before);

    await app.press(app.button("Play", ".teach"));
    await app.press(app.button("What if not?", ".teach"));
    check("an open \"What if not?\" is not taken away: the playing stops", words(app).includes("If not:") && app.all(".teach button").some((each) => each.textContent === "Play"));
    await app.press(app.button("Play", ".teach"));
    check("who presses Play then has read it", !words(app).includes("If not:") && app.all(".teach button").some((each) => each.textContent === "Pause"));
  },
  () => ({ teaching: ({ stage }) => longSteps(stage) }),
);

/** The keys go where the learner has pressed last. */
const keysOf = run(
  6,
  "",
  async (check, app, b) => {
    await canAsk(app);
    await teach(app);
    // The learner had something on the board in hand.
    b.editor.updateScene({ appState: { selectedElementIds: { box: true } } as never });
    app.find(".excalidraw-container")!.focus();
    const was = scene(b);
    await app.press(app.button("Next", ".teach"));
    await key(app, "ArrowRight");
    check(`after a press on Next the arrow keys turn the page, and move nothing: ${at(app)}`, at(app) === "Step 3 of 3" && scene(b) === was);

    // One Escape for one thing.
    app.find(".excalidraw-container")!.focus();
    b.hand.key("a");
    await wait(80);
    await key(app, "Escape");
    check("with the arrow in hand Escape puts that away first", shown(app) !== null && b.editor.getAppState().activeTool.type === "selection");
    await app.press(app.find(".work .main-menu-trigger, .work .dropdown-menu-button")!);
    await until("menu", () => app.find(".work .dropdown-menu"));
    await key(app, "Escape");
    check("and the menu of the canvas before the window too", shown(app) !== null && app.find(".work .dropdown-menu") === null);
    await key(app, "Escape");
    check("and then closes the window", shown(app) === null);
  },
  () => ({ teaching: ({ stage }) => longSteps(stage) }),
);

/** Without any step yet: Claude cannot be asked, does not get through, or is stopped. */
const without = inTurn(
  run(6, "&claude=none", async (check, app, b) => {
    await wait(300);
    await app.press(app.button("Teach Me"));
    await until("reason", () => words(app));
    check(`where Claude is not there the window says so, and nothing goes out: "${words(app)}"`, words(app).length > 20 && !words(app).startsWith("BOB is preparing") && app.button("Try again", ".teach") !== null && sent(app) === 0);
    await key(app, "Escape");
    check("Escape closes that too", isGone(app, b));
  }),
  run(
    6,
    "",
    async (check, app, b) => {
      how = "few";
      await canAsk(app);
      await app.press(app.button("Teach Me"));
      await until("reason", () => words(app).includes(FEW));
      check(`too few steps are a reason, with a way on: "${words(app)}"`, words(app) === FEW);
      how = "";
      await app.press(app.button("Try again", ".teach"));
      await until("answer", () => (coming(app)?.querySelector(".said")?.textContent ?? "").length > 10);
      await app.press(app.button("Stop", ".teach"));
      await until("end", () => !coming(app));
      await wait(60);
      check(`stopped there is nothing to show, and the window goes: ${app.focused()?.textContent}`, isGone(app, b) && app.focused()?.textContent === "Teach Me");
      await app.press(app.button("Teach Me"));
      await until("answer", () => (coming(app)?.querySelector(".said")?.textContent ?? "").length > 10);
      await app.press(app.button("Stop", ".chat"));
      await until("reason", () => words(app).includes("stopped"));
      check(`stopped in the chat the window is not left empty: "${words(app)}"`, app.button("Try again", ".teach") !== null);
    },
    (own) => ({
      send_chat: async (ask) => {
        if (how === "few") throw FEW;
        return own.send_chat(ask);
      },
    }),
  ),
);

/** Where the window lies, and how it is moved. */
const place = inTurn(
  ...[WIDE, { width: 1320, height: 840 }, { width: 960, height: 650 }].map((size) =>
    run(6, "", async (check, app, b) => {
      const name = `${size.width}x${size.height}`;
      // The drawing lies where the window would open.
      const parts = b.bob.areaOf(["p-body", "q-body"])!;
      await teach(app);
      await wait(100);
      const window = () => rect(shown(app));
      const isClear = () => {
        const lit = b.bob.areaOf(b.bob.view().spot!)!;
        const { left, right, top, bottom } = window();
        return lit.right <= left || lit.left >= right || lit.bottom <= top || lit.top >= bottom;
      };
      check(`${name}: it opens where the lit parts are not: ${[window().left, window().top].map(Math.round)}, they were at ${[parts.left, parts.top].map(Math.round)}`, isClear());
      const isInside = () => window().left >= 0 && window().top >= 0 && window().right <= size.width && window().bottom <= size.height;
      const drag = (on: string, x: number, y: number) => dragged(app, on, x, y);
      const was = window();
      const by = was.left > 60 ? -60 : 60;
      await drag(".teach > header", by, -40);
      check(`${name}: its head moves it: ${Math.round(window().left - was.left)}, ${Math.round(window().top - was.top)}`, Math.round(window().left - was.left) === by && Math.round(window().top - was.top) === -40);
      const moved = window();
      await app.press(app.button("Next", ".teach"));
      await app.press(app.button("Back", ".teach"));
      check(`${name}: and it stays there`, window().left === moved.left && window().top === moved.top);
      await drag(".teach > header", -3000, -3000);
      check(`${name}: but never out of the window: ${window().left}, ${window().top}`, window().left === 0 && window().top === 0);
      await drag(".teach .corner", 60, 50);
      check(`${name}: its corner makes it larger`, Math.round(window().width - moved.width) === 60 && Math.round(window().height - moved.height) === 50);
      await drag(".teach .corner", 3000, 3000);
      check(`${name}: and no larger than the window`, isInside());
      await drag(".teach .corner", -3000, -3000);
      check(`${name}: nor too small to read: ${window().width} x ${window().height}`, window().width === 320 && window().height === 320);
      const [all, line] = [rect(app.find(".teach .body")), rect(app.find(".teach .what"))];
      check(`${name}: the title and the first lines of its text show then: ${Math.round(all.bottom - line.top)}`, all.bottom - line.top >= 40);
      await drag(".teach > header", 3000, 3000);
      await app.resize(size.width - 60 < 960 ? 960 : size.width - 60, size.height - 20 < 650 ? 650 : size.height - 20);
      check(`${name}: it stays in a window that gets smaller`, window().right <= app.page().innerWidth && window().bottom <= app.page().innerHeight);
    }, undefined, size),
  ),
);

/** The panels can have any width. The window lies where the learner needs nothing else, and the lit parts are in what is left of the canvas. */
const beside = inTurn(
  ...([
    [960, 650, 340, 340], [960, 650, 720, 340], [960, 650, 340, 720], [960, 650, 260, 280],
    [1040, 700, 340, 340], [1040, 700, 720, 340], [1040, 700, 340, 720],
    [1320, 840, 340, 340], [1320, 840, 720, 340], [1320, 840, 340, 720], [1320, 840, 720, 720],
  ] as const).flatMap(([width, height, wide, chat]) =>
    [6, 1].map((stage): Scenario => async ({ check }) => {
      const { app, go } = await atStage(stage, "", undefined, { width, height });
      const name = `${width}x${height}, document ${wide}, chat ${chat}, stage ${stage}`;
      await during(check, app, async () => {
        localStorage.setItem("bob.widths", JSON.stringify({ document: wide, chat }));
        // In a narrow window it is for the learner to open it.
        localStorage.setItem("bob.chat", "shown");
        const b = await go();
        localStorage.removeItem("bob.widths");
        await canAsk(app);
        const over = (one: DOMRect, other: DOMRect) => Math.min(one.right, other.right) - Math.max(one.left, other.left) > 1 && Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top) > 1;
        const buttons = () => rect(app.find(":is(.document .do, .foot)"));
        const isAside = () => {
          const chatNow = app.find(".chat");
          return !over(rect(shown(app)), buttons()) && !(chatNow && over(rect(shown(app)), rect(chatNow)));
        };
        const where = () => [rect(shown(app)).left, rect(shown(app)).top, rect(shown(app)).width, rect(shown(app)).height].map(Math.round).join();
        /** What is lit lies in the canvas between the panels, and not under the window. */
        const isLitSeen = () => {
          const lit = b.bob.areaOf(b.bob.view().spot ?? []);
          if (!lit) return false;
          const at = rect(app.find(".workspace"));
          const [text, talk, window] = [app.find(".document"), app.find(".chat"), rect(shown(app))];
          const isFree = lit.right <= window.left || lit.left >= window.right || lit.bottom <= window.top || lit.top >= window.bottom;
          return isFree && lit.top >= at.top && lit.bottom <= at.bottom && lit.left >= Math.max(at.left, text ? rect(text).right : 0) && lit.right <= Math.min(at.right, talk ? rect(talk).left : width);
        };
        for (const view of ["Both", "Canvas", "Document"] as const) {
          await app.view(view);
          await teach(app);
          await wait(150);
          check(`${name}, "${view}": over neither the chat nor the buttons: ${where()}`, isAside());
          if (stage === 6 && view !== "Document") check(`${name}, "${view}": what is lit is seen: ${JSON.stringify(b.bob.areaOf(b.bob.view().spot ?? []))}`, isLitSeen());
          await app.press(app.button("Close", ".teach"));
        }
        // The learner puts it somewhere, and then opens the chat over that place.
        await app.view("Canvas");
        await app.press(app.button("Chat", ".bar"));
        await teach(app);
        await dragged(app, ".teach > header", 3000, 0);
        await app.press(app.button("Chat", ".bar"));
        await wait(150);
        check(`${name}: it makes way for a chat that opens over it: ${where()}`, isAside());
        const was = rect(app.find(".chat")).left;
        await pull(app, "chat", -150);
        await wait(150);
        check(`${name}: and for one that is made ${Math.round(was - rect(app.find(".chat")).left)} px wider: ${where()}`, isAside());
      });
    }),
  ),
);

/** All that ends it. */
const ends = inTurn(
  run(6, "", async (check, app, b) => {
    await canAsk(app);
    await teach(app);
    app.find(".excalidraw-container")!.focus();
    await key(app, "Escape");
    check("Escape ends it from the drawing too", isGone(app, b));
    await teach(app);
    app.field()!.focus();
    await key(app, "Escape");
    check("but not while the learner writes", shown(app) !== null);
    await app.stage("Data Flow");
    await wait(60);
    check("another stage ends it", isGone(app, b));
    await app.stage("System Design");
    await wait(60);
    check("and the way back does not open it", shown(app) === null);
    await teach(app);
    const was = scene(b);
    await app.press(app.button("Boards", ".bar"));
    await until("list", () => app.isHome());
    check("so does leaving the board", shown(app) === null);
    const again = await app.open("News feed");
    await wait(100);
    check("the board is bright and whole when it is opened again", isGone(app, again) && JSON.parse(scene(again)).length === JSON.parse(was).length);
  }),
  run(6, "", async (check, app, b) => {
    await canAsk(app);
    const viewNow = () => {
      const { scrollX, scrollY, zoom } = b.editor.getAppState();
      return [scrollX, scrollY, zoom.value].map(Math.round).join();
    };
    const was = viewNow();
    await teach(app);
    // The window's own code breaks at the next step.
    const { warn, error } = console;
    b.bob.has = () => {
      throw new Error("Broken for the test.");
    };
    app.page().console.error = () => {};
    await app.press(app.button("Next", ".teach"));
    await wait(100);
    check("when the window breaks the board is bright again, and still there", shown(app) === null && light(app) === null && b.bob.view().spot === null && app.find(".excalidraw canvas") !== null);
    check(`the view, the panel and the focus are back too: ${was} to ${viewNow()}, ${app.focused()?.textContent}`, viewNow() === was && app.find(".layer.no-panel") === null && app.focused()?.textContent === "Teach Me");
    app.errors.length = 0;
    Object.assign(console, { warn, error });
  }),
);

/** It goes by itself, until somebody turns a page. */
const playing = run(1, "", async (check, app) => {
  await canAsk(app);
  await teach(app);
  check("it waits for a press before it plays", app.button("Play", ".teach") !== null);
  const { setTimeout: real } = app.page();
  // A step shows for more than six seconds. Here a second is a hundredth.
  app.page().setTimeout = ((then: () => void, ms = 0) => real(then, ms > 5000 ? ms / 100 : ms)) as never;
  await app.press(app.button("Play", ".teach"));
  await until("next step", () => at(app) !== "Step 1 of 5");
  await until("last step", () => at(app) === "Step 5 of 5");
  await wait(300);
  check("it stops at the last one, and could begin anew", at(app) === "Step 5 of 5" && app.button("Play", ".teach") !== null);
  app.page().setTimeout = real as never;
  await app.press(app.button("Play", ".teach"));
  check(`from there it begins at the first: ${at(app)}`, at(app) === "Step 1 of 5" && app.button("Pause", ".teach") !== null);
  await key(app, "ArrowRight");
  check("a page that is turned stops it", at(app) === "Step 2 of 5" && app.button("Play", ".teach") !== null);
});

/** The pictures of the written stages, and the three questions. */
const pictures = run(1, "", async (check, app) => {
  await canAsk(app);
  await teach(app);
  const kinds: string[] = [];
  for (let n = 1; n <= 5; n++) {
    kinds.push(app.find(".teach .scene")?.dataset.scene ?? "");
    const wide = app.find(".teach .body")!;
    check(`step ${n} fits across`, wide.scrollWidth <= wide.clientWidth);
    if (n === 4) check(`the flow keeps what went before: "${app.find(".scene .before")?.textContent}"`, app.find(".scene .before")?.textContent === "Server to Log: post 42");
    if (n < 5) await app.press(app.button("Next", ".teach"));
  }
  check(`each kind has its picture: ${kinds}`, kinds.join() === "things,call,flow,flow,lines");
  const box = app.find('.chat textarea[aria-label="Your question"]') as HTMLTextAreaElement;
  for (const asks of ["Explain more", "Make it simpler", "Give an example"]) {
    const count = sent(app);
    await app.press(app.button(asks, ".teach"));
    await until("question", () => sent(app) === count + 1);
    check(`"${asks}" asks in the chat about this step: "${last(app).text.slice(0, 50)}"`, last(app).text.startsWith(`${asks}: "How many posts come in"`) && last(app).text.includes("We count from users") && last(app).about?.aim === "ask" && box.value === "");
    if (asks === "Explain more") {
      await app.press(app.button("Make it simpler", ".teach"));
      check(`while Claude answers another is not lost without a word: "${app.find(".said-of")?.textContent}"`, /still answering/.test(app.find(".said-of")?.textContent ?? "") && sent(app) === count + 1);
    }
    await until("words", () => (coming(app)?.querySelector(".said .answer, .said p:not(.soft)")?.textContent ?? "").length > 3);
    await app.press(app.button("Stop", ".chat"));
    await until("end", () => !coming(app));
  }
  check("the window stays with its step", heading(app) === "How many posts come in");
});

const TICKETS = "&lesson=news-feed&real";
const lesson = inTurn(
  run(6, TICKETS, async (check, app) => {
    await teach(app);
    check(`a lesson has the steps itself, and nobody is asked: "${heading(app)}"`, heading(app) === "See an event" && sent(app) === 0 && !app.asked.includes("teaching"));
    await app.press(app.button("Open the lesson", ".teach"));
    await until("lesson", () => app.find(".over-board h2"));
    check("the whole lesson is a press away, at this stage, and ends the window", shown(app) === null && light(app) === null && app.find('.lesson .chapters [aria-current="step"]')?.textContent === "6");
  }),
  run(
    6,
    TICKETS,
    async (check, app, b) => {
      await teach(app);
      check(`without its drawing on the board the step tells its words, and dims nothing: "${words(app).slice(-52)}"`, words(app).endsWith(NOT_THERE) && light(app) === null);
      await putLesson(app);
      await wait(200);
      const lit = b.bob.areaOf(b.bob.view().spot ?? []);
      const work = rect(app.find(".workspace"));
      check(`with it the parts are lit by their keys: ${b.bob.view().spot?.length}`, app.all(".along .line[data-way]").length === 2 && app.find(".along .dot") !== null);
      const at = (area: { left: number; top: number; right: number; bottom: number } | null) => area && [area.left, area.top, area.right, area.bottom].map(Math.round);
      check(`all of them are in view, and none is under the window: ${at(lit)} in ${at(work)}, the window ${at(rect(shown(app)))}`, lit !== null && lit.left >= work.left && lit.right <= work.right && lit.top >= work.top && lit.bottom <= rect(shown(app)).top);
    },
    undefined,
    { width: 1320, height: 840 },
  ),
  run(4, TICKETS, async (check, app) => {
    await teach(app);
    check(`the calls of the lesson are calls here: ${at(app)}`, app.find(".teach .scene")?.dataset.scene === "call");
  }),
);

/** "Teach Me" on the card of a solution that is on the board. */
const card = run(6, "", async (check, app, b) => {
  await canAsk(app);
  await app.press(app.button("Show another way", ".way"));
  await answered(app);
  const on = () => app.all(".proposed button").find((each) => each.textContent === "Teach Me");
  check("a solution that waits is not taught", !on());
  await app.press(app.button("Apply", ".proposed"));
  await b.hand.quiet(400);
  check("one that is on the board is", Boolean(on()));
  await app.stage("Data Flow");
  await app.press(on()!);
  await ready(app);
  check(`from another stage it opens its own: "${app.find(".teach h2")?.textContent}"`, app.find(".teach h2")?.textContent === "Teach Me: 6 - System Design");
  await key(app, "Escape");
  check(`the focus goes back to the card: ${app.focused()?.closest(".proposed") !== null}`, app.focused() === on());
});

/** With "reduce motion" nothing moves, and nothing is missing. */
const still = inTurn(
  run(6, "&still=1", async (check, app) => {
    await canAsk(app);
    await teach(app);
    const dot = () => app.find(".along .dot")?.getAttribute("cx");
    const was = dot();
    await wait(700);
    check(`the dot stands on the arrow: ${was}`, Boolean(was) && dot() === was && app.find(".along .line[data-way]") !== null);
    check("the step waits for a press", at(app) === "Step 1 of 4" && app.button("Play", ".teach") !== null);
  }),
  run(1, "&still=1", async (check, app) => {
    await canAsk(app);
    await teach(app);
    /** The rules of the page that move something of this, and whether each is only for those who have not turned that off. */
    const moving: boolean[] = [];
    const look = (rules: CSSRuleList, isAsked: boolean): void => {
      for (const rule of rules) {
        const { conditionText = "", cssRules, selectorText = "", cssText } = rule as CSSMediaRule & CSSStyleRule;
        if (/scene|teach|along/.test(selectorText) && /animation|transition/.test(cssText)) moving.push(isAsked);
        if (cssRules?.length) look(cssRules, isAsked || conditionText.includes("no-preference"));
      }
    };
    for (const sheet of app.page().document.styleSheets) look(sheet.cssRules, false);
    check(`every picture moves only for who wants that: ${moving.length} rules`, moving.length >= 5 && moving.every(Boolean));
    check("all words of a picture are there from the start", ["Post", "author_id", "written by", "User", "Follow"].every((each) => words(app).includes(each)));
  }),
);

export const TEACHING: Readonly<Record<string, Scenario>> = {
  "teach opening": opening,
  "teach erased": erased,
  "teach anew": anew,
  "teach without steps": without,
  "teach again": again,
  "teach view": view,
  "teach bright": bright,
  "teach reading": reading,
  "teach keys": keysOf,
  "teach place": place,
  "teach beside": beside,
  "teach ends": ends,
  "teach playing": playing,
  "teach pictures": pictures,
  "teach lesson": lesson,
  "teach card": card,
  "teach still": still,
  "teach picture": picture,
};
