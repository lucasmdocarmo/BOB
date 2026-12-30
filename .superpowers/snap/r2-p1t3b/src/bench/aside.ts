// What BOB does with a drawing that had to make way: one that was set aside, and one that cannot be shown. Tried in the whole app,
// as in challenge.ts, on a library that keeps drawings as the real one does.
import { newElementWith } from "@excalidraw/excalidraw";
import type { Reason, VersionSummary } from "../api/types.ts";
import { during, inApp, inTurn, until, type App } from "./challenge.ts";
import { wait } from "./hand.ts";
import { box, live, stored, type Bench, type Scenario } from "./scenarios.ts";

const PLAIN = "Payments";
export const PLAIN_ID = "b2";
const ATTEMPT = "News feed";
const SAID = "Your other drawing was set aside.";
const BACK = "Bring it back";
const LAST = "Bring back the last drawing";
const BEFORE = "Bring back the one before";

type Kept = VersionSummary & { board: string; scene: string };
type Own = App["commands"];

const BASE = () => stored([box("base", 60, 60)]);
const THEIRS = () => stored([box("base", 60, 60), box("theirs", 260, 60)]);
/** A scene that cannot be read. */
const BROKEN = '{"elements":5}';

/** How many elements the library counts. In one that nobody can read there was something. */
const count = (scene: string) => {
  const { elements } = JSON.parse(scene || '{"elements":[]}') as { elements: { isDeleted?: boolean }[] | number };
  return typeof elements === "number" ? elements : elements.filter((e) => !e.isDeleted).length;
};

/** The library of the bench, with the rules of the real one for drawings that give way (crates/bob-core, saving.rs and versions.rs). */
export function keeping() {
  const kept: Kept[] = [];
  /** `full`: why nothing can be written. `unread`: why the kept drawings cannot be listed. */
  const at = { full: "", unread: "", made: 0 };
  const keep = (board: string, reason: Reason, scene: string) => {
    const now = Math.floor(Date.now() / 1000);
    if (count(scene) > 0) kept.unshift({ id: `v${++at.made}`, board, reason, scene, elements: count(scene), drawn_at: now, kept_at: now });
  };
  const change = (own: Own): Partial<Own> => ({
    save_board: async (ask) => {
      if (at.full) throw at.full;
      const now = await own.board({ id: ask.id });
      if (ask.base_version === now.version) return own.save_board(ask);
      if (ask.on_conflict === "ask") return { outcome: "changed_elsewhere", version: now.version };
      if (ask.on_conflict === "set_aside") {
        if (kept.find((each) => each.board === ask.id && each.reason === "set_aside")?.scene !== ask.scene) keep(ask.id, "set_aside", ask.scene);
        return { outcome: "set_aside", version: now.version };
      }
      keep(ask.id, "replaced", now.scene);
      return own.save_board(ask);
    },
    board_versions: ({ board_id }) => {
      if (at.unread) throw at.unread;
      return kept.filter((each) => each.board === board_id).map(({ board: _, scene: __, ...summary }) => summary);
    },
    restore_board_version: async ({ board_id, version_id }) => {
      if (at.full) throw at.full;
      const wanted = kept.find((each) => each.board === board_id && each.id === version_id);
      if (!wanted) throw "This version is not there any more.";
      keep(board_id, "before_restore", (await own.board({ id: board_id })).scene);
      await own.save_board({ id: board_id, scene: wanted.scene, base_version: 0, new_files: [], on_conflict: "keep_mine" });
      return own.board({ id: board_id });
    },
  });
  return { at, kept, keep, change };
}

/** Another screen writes this to the board, and nobody here is asked. */
export const write = (app: App, id: string, scene: string) => app.commands.save_board({ id, scene, base_version: 0, new_files: [], on_conflict: "keep_mine" });
const has = (app: App, words: string) => app.all("button").some((each) => each.textContent === words);
const says = (app: App) => app.find(".aside")?.querySelector("span")?.textContent ?? "";
const message = (app: App) => app.find(".message p")?.textContent ?? "";
export const isAsked = (app: App) => app.line().includes("changed on another screen");
/** What is on the canvas: each element with its place from the left. */
const drawn = (b: Bench) => live(b).map(({ id, x }) => `${id} ${Math.round(x)}`).join(", ");
/** The learner moves the first box. */
export const move = async (b: Bench, x: number) => {
  b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => (e.id === "base" ? newElementWith(e, { x }) : e)) });
  await b.hand.quiet();
};
/** The canvas that shows after the one with this drawing. */
export const next = async (app: App, was: Bench): Promise<Bench> => {
  for (let n = 0; n < 300; n++) {
    const b = await app.canvas().catch(() => null);
    if (b && b.editor !== was.editor) return b;
    await wait(20);
  }
  throw new Error("The canvas is still the old one.");
};
const NOWHERE = /earlier version/i;
const isUnsaid = (app: App) => !NOWHERE.test(app.page().document.body.textContent ?? "") && !app.all("[title], [aria-label]").some((each) => NOWHERE.test(`${each.title} ${each.getAttribute("aria-label")}`));

/** Both answers to a conflict, on a board of its own and on an attempt. */
const answered: Scenario = async ({ check }) => {
  for (const title of [PLAIN, ATTEMPT]) {
    const library = keeping();
    const app = await inApp({ width: 1320, height: 840 }, "attempt=2", library.change);
    await during(check, app, async () => {
      const id = title === PLAIN ? PLAIN_ID : app.id;
      await write(app, id, BASE());
      let b = await app.open(title);
      check(`${title}: nowhere stands "Earlier versions"`, isUnsaid(app) && says(app) === "");

      const conflict = async (x: number) => {
        await write(app, id, THEIRS());
        await move(b, x);
        await until("conflict", () => isAsked(app));
      };
      await conflict(100);
      check(`${title}: nor while BOB asks, and nothing is said to be set aside yet: "${app.line()}"`, isUnsaid(app) && says(app) === "");
      await app.press(app.button("Load theirs"));
      b = await next(app, b);
      await until("line", () => says(app));
      check(`${title}, "Load theirs": the board has theirs, and a line says so: ${drawn(b)}, "${says(app)}"`, drawn(b) === "base 60, theirs 260" && says(app) === SAID && !isAsked(app));
      check(`${title}: its buttons can be reached`, app.all(".aside button").length === 2 && app.all(".aside button").every(app.isReached));

      // What is drawn before the press is kept as well.
      await move(b, 140);
      const back = app.button(BACK);
      const before = app.asked.filter((each) => each === "restore_board_version").length;
      const { x, y } = back.getBoundingClientRect();
      await app.press(back);
      // The second half of a double click, on whatever is there by then.
      const { document: its, MouseEvent } = app.page();
      its.elementFromPoint(x + 20, y + 10)!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 2, view: app.page() }));
      b = await next(app, b);
      const times = app.asked.filter((each) => each === "restore_board_version").length - before;
      check(`${title}, "${BACK}": mine is there again: ${drawn(b)}; a double click asks for it ${times} time`, drawn(b) === "base 100" && times === 1);
      await until("line about the drawing that went", () => says(app));
      await app.press(app.button(BACK));
      b = await next(app, b);
      check(`${title}: and so is the one that made way for it, with what was drawn last: ${drawn(b)}`, drawn(b) === "base 140, theirs 260");
      await until("line", () => says(app));
      check(`${title}: the library has what the screen has`, count((await app.commands.board({ id })).scene) === 2);

      await app.press(app.button("Close", ".aside"));
      check(`${title}: closed, it is gone, and the board stays: "${says(app)}"`, says(app) === "" && drawn(b) === "base 140, theirs 260");

      await write(app, id, BASE());
      await move(b, 180);
      await until("conflict", () => isAsked(app));
      await app.press(app.button("Keep mine"));
      await until("line", () => says(app));
      check(`${title}, "Keep mine": mine stays, and the line is about the other: ${drawn(b)}, "${says(app)}"`, drawn(b) === "base 180, theirs 260" && says(app) === SAID && !isAsked(app));
      await app.press(app.button(BACK));
      b = await next(app, b);
      check(`${title}: the other one comes: ${drawn(b)}`, drawn(b) === "base 60");

      // It is about this visit of the board.
      await until("line", () => says(app));
      await app.press(app.button("Boards"));
      await until("list", app.isHome);
      await app.open(title);
      await wait(200);
      check(`${title}: opened again, nothing is said: "${says(app)}"`, says(app) === "");
    });
  }
};

/** What can go wrong between the line and the press. */
const hindered: Scenario = async ({ check }) => {
  const library = keeping();
  const app = await inApp({ width: 1320, height: 840 }, "attempt=2", library.change);
  await during(check, app, async () => {
    await write(app, PLAIN_ID, BASE());
    let b = await app.open(PLAIN);
    await write(app, PLAIN_ID, THEIRS());
    await move(b, 100);
    await until("conflict", () => isAsked(app));

    // "Keep mine" that fails says nothing of a drawing that is set aside.
    library.at.full = "The disk is full.";
    await app.press(app.button("Keep mine"));
    await until("reason", () => app.line().includes("The disk is full."));
    check(`"Keep mine" that fails asks on: "${app.line()}"`, isAsked(app) && says(app) === "");
    library.at.full = "";
    await app.press(app.button("Load theirs"));
    b = await next(app, b);
    await until("line", () => says(app));

    library.at.full = "The disk is full.";
    await app.press(app.button(BACK));
    await until("reason", () => app.line().includes("The disk is full."));
    check(`on a full disk the board stays, and so does the line: ${drawn(b)}, "${says(app)}"`, drawn(b) === "base 60, theirs 260" && says(app) === SAID && !app.button(BACK).hasAttribute("disabled"));
    // Drawn on, the drawing cannot be put in safety: BOB asks before it does anything.
    await move(b, 140);
    await app.press(app.button(BACK));
    await until("question", app.question);
    check(`with a drawing that is not saved BOB asks first: ${drawn(b)}`, drawn(b) === "base 140, theirs 260");
    library.at.full = "";
    await app.press(app.button("Try again", ".unsaved"));
    b = await next(app, b);
    check(`with room on the disk it comes: ${drawn(b)}, "${app.line()}"`, drawn(b) === "base 100" && !app.line().includes("full"));
    check(`and the drawing that made way is kept: ${library.kept[0]?.reason}, ${library.kept[0]?.elements}`, library.kept[0]?.reason === "before_restore" && library.kept[0].scene.includes('"x":140'));

    // The other screen writes once more, and the learner has drawn: that is asked first, and all three can be had.
    await until("line", () => says(app));
    await write(app, PLAIN_ID, stored([box("third", 460, 60)]));
    b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => newElementWith(e, { x: 220 })) });
    await app.press(app.button(BACK));
    await until("conflict", () => isAsked(app));
    check(`changed elsewhere meanwhile, BOB asks before it goes on: ${drawn(b)}`, drawn(b) === "base 220" && says(app) === "");
    await app.press(app.button("Load theirs"));
    b = await next(app, b);
    await until("line", () => says(app));
    check(`theirs is there: ${drawn(b)}`, drawn(b) === "third 460");
    await app.press(app.button("Close", ".aside"));
    check(`under mine the one from before is still offered: "${says(app)}"`, says(app) === SAID);
    await app.press(app.button(BACK));
    b = await next(app, b);
    check(`and comes: ${drawn(b)}`, drawn(b) === "base 140, theirs 260");

    // Nothing is left on mine: there is nothing to bring back. The library counts in seconds, and this one begins with the canvas.
    await app.press(app.button("Close", ".aside"));
    await wait(1100);
    await app.press(app.button("Boards"));
    await until("list", app.isHome);
    b = await app.open(PLAIN);
    await write(app, PLAIN_ID, THEIRS());
    b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => newElementWith(e, { isDeleted: true })) });
    await until("conflict", () => isAsked(app));
    await app.press(app.button("Load theirs"));
    b = await next(app, b);
    await wait(300);
    check(`an empty drawing is not set aside, and no line says so: "${says(app)}"`, says(app) === "" && drawn(b) === "base 60, theirs 260");
  });
};

/** The board is left while BOB asks: mine is set aside without a word, and that is said when the board is opened again. */
const unanswered: Scenario = async ({ check }) => {
  const library = keeping();
  const app = await inApp({ width: 1320, height: 840 }, "attempt=2", library.change);
  await during(check, app, async () => {
    const leave = async () => {
      await app.press(app.button("Boards"));
      await until("list", app.isHome);
    };
    for (const isRestarted of [false, true]) {
      const how = isRestarted ? "after a new start" : "opened again";
      await write(app, PLAIN_ID, BASE());
      let b = await app.open(PLAIN);
      await write(app, PLAIN_ID, THEIRS());
      await move(b, 100);
      await until("conflict", () => isAsked(app));
      await leave();
      if (isRestarted) await app.start();
      b = await app.open(PLAIN);
      await until("line", () => says(app));
      check(`${how}, the board has theirs, and mine is offered: ${drawn(b)}, "${says(app)}"`, drawn(b) === "base 60, theirs 260" && says(app) === SAID);
      await app.press(app.button(BACK));
      b = await next(app, b);
      check(`and comes: ${drawn(b)}`, drawn(b) === "base 100");
      await leave();
      await app.open(PLAIN);
      await wait(200);
      check(`it is said once: "${says(app)}"`, says(app) === "");
      await leave();
    }

    // Set aside when the window lost the focus, and then answered: nothing is left to say.
    await write(app, PLAIN_ID, BASE());
    const b = await app.open(PLAIN);
    await write(app, PLAIN_ID, THEIRS());
    await move(b, 100);
    await until("conflict", () => isAsked(app));
    app.page().dispatchEvent(new (app.page().Event)("blur"));
    await until("mine set aside", () => library.kept[0]?.reason === "set_aside");
    await app.press(app.button("Keep mine"));
    await until("line", () => says(app));
    await leave();
    await app.open(PLAIN);
    await wait(200);
    check(`after "Keep mine" nothing is said when the board is opened again: "${says(app)}"`, says(app) === "");
  });
};

/** A board that cannot be shown. */
const unshown: Scenario = async ({ check }) => {
  const library = keeping();
  const app = await inApp({ width: 1320, height: 840 }, "attempt=2", library.change);
  const open = async () => {
    await app.press(await until("board", () => app.all(".row .open").find((each) => each.textContent === PLAIN)));
    await until("message", () => message(app));
    await wait(400);
  };
  const home = async () => {
    await app.press(app.button("Boards"));
    await until("list", app.isHome);
  };
  await during(check, app, async () => {
    await write(app, PLAIN_ID, BROKEN);
    await open();
    check(`where none is kept there is no button: "${message(app)}", ${app.all(".message button").length}`, message(app) === "This board could not be shown. Nothing was lost." && app.all(".message button").map((each) => each.textContent).join() === "Boards" && isUnsaid(app));
    await home();

    library.keep(PLAIN_ID, "auto", BASE());
    library.keep(PLAIN_ID, "shrunk", THEIRS());
    await open();
    check(`it offers the last one: ${app.all(".message button").map((each) => each.textContent).join()}`, has(app, LAST) && isUnsaid(app));
    library.at.full = "The disk is full.";
    await app.press(app.button(LAST));
    await until("reason", () => app.line().includes("The disk is full."));
    check(`on a full disk BOB says so, and offers it again: "${app.line()}"`, has(app, LAST) && message(app).startsWith("This board could not be shown."));
    library.at.full = "";
    await app.press(app.button(LAST));
    let b = await app.canvas();
    check(`the newest one comes: ${drawn(b)}, "${app.line()}"`, drawn(b) === "base 60, theirs 260" && message(app) === "" && !app.line().includes("full"));
    // The one that could not be shown is kept too.
    await until("line", () => says(app));
    await app.press(app.button(BACK));
    await until("message", () => message(app));
    await until("button", () => has(app, LAST));
    check(`brought back, it still cannot be shown, and what showed is offered: "${message(app)}"`, message(app) === "This board could not be shown. Nothing was lost." && says(app) === "");
    await app.press(app.button(LAST));
    b = await app.canvas();
    check(`and it comes again: ${drawn(b)}`, drawn(b) === "base 60, theirs 260");
    await home();

    // The newest ones are broken too.
    library.kept.length = 0;
    await write(app, PLAIN_ID, BROKEN);
    library.keep(PLAIN_ID, "auto", BASE());
    library.keep(PLAIN_ID, "auto", BROKEN);
    library.keep(PLAIN_ID, "auto", BROKEN);
    await open();
    await app.press(app.button(LAST));
    for (const nth of ["first", "second"]) {
      await until("message about it", () => message(app).startsWith("That drawing"));
      await until("button", () => has(app, BEFORE));
      check(`the ${nth} cannot be shown either, and the one before is offered: "${message(app)}"`, message(app) === "That drawing could not be shown either. Nothing was lost.");
      await app.press(app.button(BEFORE));
      await wait(400);
    }
    b = await app.canvas();
    check(`the next one that can be read comes: ${drawn(b)}`, drawn(b) === "base 60");
    await home();

    // And none can be.
    library.kept.length = 0;
    await write(app, PLAIN_ID, BROKEN);
    library.keep(PLAIN_ID, "auto", BROKEN);
    await open();
    await app.press(app.button(LAST));
    await until("message about it", () => message(app).startsWith("That drawing"));
    await wait(400);
    check(`then BOB says so: "${app.find(".message")?.textContent}"`, message(app) === "That drawing could not be shown either. Nothing was lost. BOB has no other drawing of this board." && app.all(".message button").length === 1);
    await home();

    library.at.unread = "BOB's library cannot be read.";
    await open();
    check(`a library that cannot be read is named: "${app.line()}"`, app.line().includes(library.at.unread) && !has(app, LAST));
    library.at.unread = "";
    await home();

    // Changed on another screen, that is the question.
    library.keep(app.id, "auto", BASE());
    await write(app, app.id, BASE());
    b = await app.open(ATTEMPT);
    await write(app, app.id, THEIRS());
    await move(b, 100);
    await until("conflict", () => isAsked(app));
    b.editor.refresh = () => {
      throw new Error("Broken by the bench.");
    };
    // The workspace asks for this when the canvas moves.
    await app.view("Canvas");
    await until("message", () => message(app));
    await wait(400);
    check(`while BOB asks about the other screen it offers nothing else: ${app.all(".message button").map((each) => each.textContent).join()}`, isAsked(app) && !has(app, LAST));
    await app.press(app.button("Load theirs"));
    b = await next(app, b);
    await until("line", () => says(app));
    check(`theirs shows: ${drawn(b)}`, drawn(b) === "base 60, theirs 260");
    // React tells the console of each, and the browser the window. Here that is no news.
    app.errors.length = 0;
  });
};

/** In the smallest window the line takes nothing from the canvas of an attempt, in every view. */
const low: Scenario = async ({ check }) => {
  const library = keeping();
  const app = await inApp({ width: 960, height: 650 }, "attempt=2", library.change);
  await during(check, app, async () => {
    for (const title of [ATTEMPT, PLAIN]) {
      const id = title === PLAIN ? PLAIN_ID : app.id;
      await write(app, id, BASE());
      let b = await app.open(title);
      await write(app, id, THEIRS());
      await move(b, 100);
      await until("conflict", () => isAsked(app));
      await app.press(app.button("Load theirs"));
      b = await next(app, b);
      await until("line", () => says(app));
      await b.hand.quiet();
      for (const view of title === PLAIN ? [""] : ["Both", "Document", "Canvas"]) {
        if (view) await app.view(view);
        await wait(200);
        const high = app.find(".canvas")!.getBoundingClientRect().height;
        const isCut = [...app.find(".aside")!.querySelectorAll<HTMLElement>("*")].some((each) => each.scrollWidth > each.clientWidth + 1 && each.clientWidth > 0);
        check(`${title}, ${view || "alone"}, at 960 by 650: the canvas is ${high} px high, and the line is whole`, high >= 500 && app.find(".excalidraw--mobile") === null && says(app) === SAID && !isCut && app.all(".aside button, .foot button").every(app.isReached) && app.page().document.documentElement.scrollWidth <= 960);
      }
      await app.press(app.button("Boards"));
      await until("list", app.isHome);
    }
  });
};

export const ASIDE: Readonly<Record<string, Scenario>> = { aside: inTurn(answered, hindered, unanswered, unshown, low) };
