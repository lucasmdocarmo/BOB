// The window itself: how the page and the board look beside each other, from the first paint on. Tried in the whole app.
import { during, inApp, until, type App } from "./challenge.ts";
import { WIDE, canAsk } from "./finish.ts";
import { wait } from "./hand.ts";
import { teach } from "./lessonBoard.ts";
import { colour, contrast, ground, reviewed } from "./method.ts";
import type { Bench, Scenario } from "./scenarios.ts";

const LOOKS = ["dark", "light"] as const;
type Look = (typeof LOOKS)[number];

const isSeen = (on: Element) => {
  const { width, height } = on.getBoundingClientRect();
  return width > 1 && height > 1 && on.checkVisibility({ visibilityProperty: true, opacityProperty: true });
};
const isOff = (on: Element) => on.closest(":disabled, [aria-disabled='true']") !== null;
/** Excalidraw's own colours that BOB leaves: the letters on its fields of colour, and its red for "Delete" in the menu of the right button. */
const OWN = ".color-picker__button__hotkey-label, .context-menu .dangerous";
/** All that has words of its own and can be seen, but for the drawing itself and what is off. */
const words = (app: App) =>
  app.all("body *").filter((each) => !each.closest(`svg, script, style, ${OWN}`) && [...each.childNodes].some((node) => node.nodeType === 3 && node.nodeValue?.trim()) && isSeen(each) && !isOff(each));
const lookOf = (app: App, on: Element | null): Look => (contrast(ground(app, on), [255, 255, 255, 1]) > 4.5 ? "dark" : "light");

function readable(app: App, check: Parameters<Scenario>[0]["check"], where: string, least = 1): void {
  const all = words(app);
  const faint = all.map((each) => [each, contrast(colour(app.page().getComputedStyle(each).color), ground(app, each))] as const).filter(([, is]) => is < 4.5);
  check(`${where}: of ${all.length} words too faint: ${faint.slice(0, 6).map(([each, is]) => `"${each.textContent?.slice(0, 30)}" .${each.className} ${is.toFixed(1)}`).join(", ") || "none"}`, all.length >= least && faint.length === 0);
}
const turnedTo = async (app: App, b: Bench, look: Look) => {
  if (b.bob.view().look !== look) await app.press(app.button(look === "light" ? "Light board" : "Dark board"));
  await b.hand.quiet(100);
};

/** Each look of the page with each of a board: which part goes by which, and whether every word can be read. */
const pairs: Scenario = async ({ check }) => {
  for (const page of LOOKS) {
    const app = await inApp(WIDE, `attempt=6&lesson=news-feed&theme=${page}`, reviewed);
    await during(check, app, async () => {
      check(`Home is ${page}`, lookOf(app, app.find(".home")) === page);
      readable(app, check, `${page}, Home`, 20);
      const b = await app.open("News feed");
      await canAsk(app);
      for (const board of LOOKS) {
        const at = `a ${page} page with a ${board} board`;
        await turnedTo(app, b, board);
        if (!app.find(".palette")) await app.press(app.button("Pieces"));
        await b.hand.click([344, 124]);
        await b.hand.quiet(200);
        const [ofPage, ofBoard] = [[".bar", ".stage-bar", ".document", ".chat", ".foot"], [".work", ".canvas", ".palette", ".App-toolbar", ".selection-bar", ".panel-button"]];
        for (const [parts, look] of [[ofPage, page], [ofBoard, board]] as const) {
          const wrong = parts.filter((each) => !app.find(each) || lookOf(app, app.find(each)) !== look);
          check(`${at}: ${parts.join(", ")} are ${look}, but for ${wrong.join(", ") || "none"}`, wrong.length === 0);
        }
        readable(app, check, at, 60);
        const tools = app.all(".App-toolbar .ToolIcon__icon svg").filter((each) => isSeen(each));
        const pale = tools.filter((each) => contrast(colour(app.page().getComputedStyle(each).color), ground(app, each)) < 3);
        check(`${at}: of ${tools.length} tools too faint: ${pale.length}`, tools.length > 8 && pale.length === 0);
        await app.press(app.find(".selection-bar .opens")!);
        await until("window of the bar", () => app.find(".selection-window"));
        readable(app, check, `${at}, with a window of the selection's bar`, 60);
        app.key("Escape");
        await b.hand.click([700, 700]);
        await b.hand.rightClick([344, 124]);
        await until("menu of the right button", () => app.find(".context-menu"));
        readable(app, check, `${at}, with the menu of the right button`, 60);
        app.key("Escape");
        await until("end of that menu", () => !app.find(".context-menu"));
        await b.hand.click([700, 700]);
        await b.hand.key("r");
        app.find(".App-menu__left .active-color")!.click();
        await until("window of colours", () => app.find(".color-picker-content"));
        check(`${at}: the window of colours is ${board}`, lookOf(app, app.find(".color-picker-content")) === board);
        readable(app, check, `${at}, with the window of colours`, 60);
        app.key("Escape");
        await until("end of the colours", () => !app.find(".color-picker-content"));
        await b.hand.key("v");
        await app.press(app.find('[data-testid="main-menu-trigger"]')!);
        await until("menu", () => app.find(".dropdown-menu"));
        readable(app, check, `${at}, with the menu`, 60);
        await app.press(app.find('[data-testid="main-menu-trigger"]')!);
        await app.page().benchApp!.menu();
        await until("Settings", () => app.find(".settings"));
        await app.press(app.button("General", ".settings"));
        check(`${at}: Settings are ${page}`, lookOf(app, app.find(".settings")) === page);
        readable(app, check, `${at}, with Settings`, 20);
        await app.press(app.button("Done"));
      }
      await teach(app);
      check(`the lesson is ${page}`, lookOf(app, app.find(".lesson")) === page);
      for (let n = 1; ; n++) {
        readable(app, check, `${page}, the lesson, step ${n}`, 10);
        const next = app.button("Next", ".lesson") as HTMLButtonElement;
        if (next.disabled) break;
        await app.press(next);
      }
      await app.press(app.button("Back to my drawing", ".lesson"));
      await app.stage("Any Questions?");
      await app.press(app.button("Finish Question"));
      await until("panel at the end", () => app.find(".finished"));
      check(`the panel at the end is ${page}`, lookOf(app, app.find(".finished")) === page);
      readable(app, check, `${page}, with the panel at the end`, 20);
    });
  }
};

/** What is chosen in Settings holds at once, for the page and for the next new board, and for no board that is there. */
const chosen: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=6");
  await during(check, app, async () => {
    const isLight = () => app.page().document.documentElement.classList.contains("light");
    const choose = async (row: string, name: string) => {
      await app.page().benchApp!.menu();
      await until("Settings", () => app.find(".settings"));
      await app.press(app.button("General", ".settings"));
      await app.press(app.button(name, `.settings [aria-label="${row}"]`));
      await wait(60);
      check(`"${name}" is on in "${row}"`, app.button(name, `.settings [aria-label="${row}"]`).getAttribute("aria-pressed") === "true");
      await app.press(app.button("Done"));
    };
    check("the page is dark at first", !isLight());
    await choose("App", "Light");
    check("the page is light at once, and that is kept for the next start", isLight() && localStorage.getItem("bob.theme") === "light");
    await choose("New boards", "Dark");
    const old = await app.open("Payments");
    check(`a board that is there stays: ${old.bob.view().look}`, old.bob.view().look === "light");
    await app.press(app.button("Boards"));
    await until("Home", app.isHome);
    await app.press(app.all(".challenges .row button").find((each) => /^Start/.test(each.textContent ?? ""))!);
    const b = await app.canvas();
    check(`a new one is dark, in a light page, and its pen is light: ${b.bob.view().look}, ${b.editor.getAppState().currentItemStrokeColor}`, b.bob.view().look === "dark" && isLight() && b.editor.getAppState().currentItemStrokeColor === "#e6e6e6");
    check(`and nothing of it had to be saved: ${app.state()}`, !app.asked.slice(app.asked.lastIndexOf("start_challenge")).includes("save_board"));
    await choose("App", "Dark");
    check("the page is dark again", !isLight());
  });
};

/** Every ground that shows from the start of the page to the open board, frame by frame, in the page and where the board is. */
const paint: Scenario = async ({ check }) => {
  for (const page of LOOKS) {
    for (const board of LOOKS) {
      const at = `a ${page} page and a ${board} board`;
      const app = await inApp(WIDE, `attempt=6&theme=${page}`, (own) => ({
        // As a library that takes its time: what shows meanwhile is seen.
        settings: async () => (await wait(250), own.settings(null)),
        board: async (ask) => {
          await wait(150);
          const found = await own.board(ask);
          return { ...found, scene: found.scene.replace(/"viewBackgroundColor":"[^"]*"/, `"viewBackgroundColor":"${board === "dark" ? "#121212" : "#ffffff"}"`) };
        },
      }));
      await during(check, app, async () => {
        await until("look of the page", () => localStorage.getItem("bob.theme") === page);
        const seen = { page: new Set<string>(), board: new Set<string>() };
        let isOn = true;
        const look = (async () => {
          while (isOn) {
            const root = app.page().document?.documentElement ?? null;
            // Nothing is painted before there is a body.
            if (app.find("#root")) seen.page.add(lookOf(app, root));
            const middle = app.find(".work") && app.page().document.elementFromPoint(600, 480);
            if (middle) seen.board.add(app.find(".canvas canvas") ? `canvas ${lookOf(app, middle)}` : lookOf(app, middle));
            await wait(4);
          }
        })();
        await app.start();
        await wait(300);
        check(`${at}: from the first paint on the page was ${[...seen.page].join(", ")}`, [...seen.page].join() === page);
        await app.open("News feed");
        isOn = false;
        await look;
        // The page's own ground, while nobody knows how the board looks, and then the board's.
        const order = [...seen.board].map((each) => each.replace("canvas ", "")).filter((each, i, all) => each !== all[i - 1]).join();
        check(`${at}: where the board is it was ${[...seen.board].join(", ")}`, order === (page === board ? board : `${page},${board}`) && seen.board.has(`canvas ${board}`));
      });
    }
  }
};

export const WINDOW: Readonly<Record<string, Scenario>> = { pairs, chosen, paint };
