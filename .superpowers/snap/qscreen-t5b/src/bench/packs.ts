// Boards and the vendors' packs of icons: what a board shows when a pack has come or gone since it was stored. The drawings
// are made here, plain squares, and no pack is needed. Every scenario leaves the store as it is without a pack, empty.
import { StrictMode, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import { packs } from "../api/packs.ts";
import type { PackIcon } from "../api/types.ts";
import { BoardScreen } from "../board/BoardScreen.tsx";
import Canvas from "../canvas/Canvas.tsx";
import { iconUrl } from "../catalogue/icons.ts";
import { setPackIcons } from "../catalogue/packs.ts";
import { bobOf, roleOf, type Body, type El, type Skeleton } from "../pieces/bob.ts";
import { wait, type Spot } from "./hand.ts";
import { arrow, barWords, bodyOf, group, live, picture, piece, stepping, stored, type Bench, type Scenario } from "./scenarios.ts";

type Check = Parameters<Scenario>[0]["check"];

const [RED, GREEN, BLUE, YELLOW] = ["#c81e1e", "#1e9632", "#1e50c8", "#dcb414"];
/** An icon as the library gives it: Excalidraw draws it as it is, and writes nothing into it. */
const icon = (id: string, name: string, colour: string): PackIcon => ({ id, name, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 48 48"><path fill="${colour}" d="M0 0h48v48H0z"/></svg>` });
const S3 = icon("icon-aws-amazon-simple-storage-service", "Amazon Simple Storage Service", GREEN);
const LAMBDA = icon("icon-aws-aws-lambda", "AWS Lambda", YELLOW);
/** The catalogue has no part for this one. */
const BRAKET = icon("icon-aws-amazon-braket", "Amazon Braket", BLUE);
const PACK = [S3, LAMBDA, BRAKET];
/** What the pieces of `services` show with the pack, and without it. */
const [WITH, WITHOUT] = [[S3.id, LAMBDA.id, "icon-cache"], ["icon-cache", "icon-function", "icon-object-storage"]];

/** S3 and Lambda in a region and a cache below it, with three arrows: two at right angles, which bend, and a straight one. */
function services(): Skeleton[] {
  const s3 = piece("s3", "aws-s3", "Uploads", 60, 60);
  const lambda = piece("lambda", "aws-lambda", "AWS Lambda", 360, 100);
  const cache = piece("cache", "cache", "Cache", 460, 360);
  const across = arrow("read", cache, s3);
  const points = across.points as Spot[];
  return [
    ...group("g", "region", "Region", 0, 0, 0, 560, 240),
    arrow("put", s3, lambda, "on upload"),
    arrow("keep", lambda, cache, undefined, true),
    { ...across, elbowed: false, points: [points[0], points.at(-1)] },
    ...[s3, lambda, cache].flat(),
  ];
}

const elementsOf = (scene: string) => (JSON.parse(scene) as { elements: El[] }).elements;
const iconsOf = (all: readonly El[]) => all.filter((e) => roleOf(e) === "icon");
const filesOf = (all: readonly El[]) => iconsOf(all).map((e) => e.fileId ?? "none").sort();
const said = (ids: readonly string[]) => ids.map((id) => id.replace("icon-", "")).join(", ") || "nothing";
const same = (one: readonly string[], two: readonly string[]) => one.join() === two.join();
const middle = ({ x, y, width, height }: Pick<El, "x" | "y" | "width" | "height">): Spot => [x + width / 2, y + height / 2];
const undoButton = () => document.querySelector<HTMLButtonElement>('[data-testid="button-undo"]');

/** What a save would write that is not as it was stored, but for the files of the icons. */
function changedIn(b: Bench, scene: string): string {
  const [was, is] = [elementsOf(scene), elementsOf(b.snapshot().scene)];
  if (is.length !== was.length) return `${was.length} elements are ${is.length}`;
  const field = (e: El, name: string) => JSON.stringify((e as Record<string, unknown>)[name]);
  return is
    .flatMap((e, n) => {
      const old = was[n]!;
      const others = Object.keys({ ...old, ...e }).filter((name) => field(e, name) !== field(old, name) && !(name === "fileId" && roleOf(e) === "icon"));
      return others.length ? [`${old.id} has another ${others.join(", ")}`] : [];
    })
    .join("; ");
}

/**
 * Notes every picture that Excalidraw draws from now on, however shortly it shows, and its grey box for one that is missing.
 * `names` gives the icons' ids, by the drawings that they have at that moment.
 */
function watchDrawing() {
  const canvas = CanvasRenderingContext2D.prototype;
  const { drawImage, fillRect } = canvas;
  const drawn = new Set<string>();
  canvas.drawImage = function (this: CanvasRenderingContext2D, ...what: unknown[]) {
    if (what[0] instanceof HTMLImageElement) drawn.add(what[0].src);
    return (drawImage as (...all: unknown[]) => void).apply(this, what);
  };
  canvas.fillRect = function (...box) {
    if (this.fillStyle === "#e7e7e7") drawn.add("a grey box");
    return fillRect.apply(this, box);
  };
  // The unknown icon last: an id that nobody has is drawn as that.
  const ids = [...PACK.map(({ id }) => id), ...WITHOUT, "icon-unknown"];
  return {
    names: () => {
      const known = new Map(ids.map((id) => [iconUrl(id), id]));
      return [...drawn].map((src) => known.get(src) ?? src.slice(0, 50)).sort();
    },
    stop: () => Object.assign(canvas, { drawImage, fillRect }),
  };
}

/** Does something, and gives the names of what was drawn until it was long done: Excalidraw looks again for pictures after half a second. */
async function drawnBy<T>(does: () => Promise<T>): Promise<[T, string[]]> {
  const watch = watchDrawing();
  try {
    const gave = await does();
    await wait(700);
    return [gave, watch.names()];
  } finally {
    watch.stop();
  }
}

/** The colour that shows in the middle of an icon, as `#rrggbb`. */
function colourOf(b: Bench, e: El): string {
  const canvas = document.querySelector<HTMLCanvasElement>(".excalidraw__canvas-wrapper canvas");
  const context = canvas?.getContext("2d");
  if (!canvas || !context) throw new Error("The drawing is not on a canvas.");
  const { scrollX, scrollY, zoom } = b.editor.getAppState();
  const [x, y] = middle(e);
  const at = (place: number, scroll: number) => Math.round(((place + scroll) * zoom.value * canvas.width) / canvas.clientWidth);
  const [red = 0, green = 0, blue = 0] = context.getImageData(at(x, scrollX), at(y, scrollY), 1, 1).data;
  return `#${[red, green, blue].map((part) => part.toString(16).padStart(2, "0")).join("")}`;
}
/** Over an icon lies its body, which is not quite clear. */
const isColour = (seen: string, wanted: string) => [1, 3, 5].every((n) => Math.abs(parseInt(seen.slice(n, n + 2), 16) - parseInt(wanted.slice(n, n + 2), 16)) <= 2);

/** The board of `services` as BOB stores it while these icons are there. */
async function storedWith(icons: readonly PackIcon[], open: Parameters<Scenario>[0]["open"]): Promise<string> {
  setPackIcons(icons);
  return (await open(stored(services()))).snapshot().scene;
}

/** Says that a board has just been opened with the icons that are right now, and is otherwise as it was stored. */
async function asStored(b: Bench, scene: string, drawn: readonly string[], wanted: readonly string[], check: Check): Promise<void> {
  check(`the pieces show ${said(filesOf(live(b)))}`, same(filesOf(live(b)), wanted));
  check(`nothing else was drawn, not for a moment: ${said(drawn)}`, same(drawn, wanted));
  check(`every box, name and arrow is as it was stored: ${changedIn(b, scene) || "all"}`, changedIn(b, scene) === "");
  check(`it is ${b.wrong().join("; ") || "whole"}, and no rule had to put anything right: ${b.corrections()}`, b.wrong().length === 0 && b.corrections() === 0);
  check(`opening it was no change: ${b.changes()}`, b.changes() === 0);
  const before = picture(b);
  check("there is nothing to undo", undoButton()?.disabled === true);
  await b.hand.undo();
  check(`Cmd+Z does nothing: ${b.changes()} changes, ${said(filesOf(live(b)))}`, picture(b) === before && b.changes() === 0 && same(filesOf(live(b)), wanted));
}

/** The palette's picture of a part, or null when it has no such row. A section that is closed is opened for this. */
async function pictureInPalette(b: Bench, section: string, name: string): Promise<string | null> {
  const fold = [...document.querySelectorAll<HTMLElement>(".palette .fold")].find((e) => e.textContent === section);
  const isClosed = fold?.getAttribute("aria-expanded") === "false";
  if (isClosed) await b.hand.push(fold!);
  const row = [...document.querySelectorAll<HTMLElement>(".palette .part")].find((e) => e.textContent === name);
  const src = row?.querySelector("img")?.src ?? null;
  if (isClosed) await b.hand.push(fold!);
  return src;
}

/** A board that was drawn before its owner added the pack. */
const before: Scenario = async ({ open, check }) => {
  const scene = await storedWith([], open);
  check(`it was stored with ${said(filesOf(elementsOf(scene)))}`, same(filesOf(elementsOf(scene)), WITHOUT));
  const lines = elementsOf(scene).filter((e) => e.type === "arrow" && e.startBinding && e.endBinding);
  check(`three arrows that are held at both ends, with ${lines.map((e) => e.points?.length).join(", ")} points`, lines.map((e) => e.points?.length).join() === "4,4,2");
  setPackIcons(PACK);
  const [b, drawn] = await drawnBy(() => open(scene, true));
  await asStored(b, scene, drawn, WITH, check);
  check("the palette shows them too", (await pictureInPalette(b, "AWS", "Amazon S3")) === iconUrl(S3.id));

  // The first thing the learner does is one step, and the icons are no part of it.
  const was = picture(b);
  b.bob.change("s3", { label: "Pictures" });
  await b.hand.quiet();
  check(`a new name is the first change: ${b.changes()}`, b.changes() === 1 && picture(b) !== was);
  await b.hand.undo();
  check(`one undo takes back the name alone: ${said(filesOf(live(b)))}`, picture(b) === was && same(filesOf(live(b)), WITH) && undoButton()?.disabled === true);
  check(`what a save writes has the icons that show, and no picture: ${b.snapshot().files.length}`, same(filesOf(elementsOf(b.snapshot().scene)), WITH) && b.snapshot().files.length === 0);
};

/** The same board, stored with the pack's icons, after the pack was removed. */
const gone: Scenario = async ({ open, check }) => {
  const scene = await storedWith(PACK, open);
  check(`it was stored with ${said(filesOf(elementsOf(scene)))}`, same(filesOf(elementsOf(scene)), WITH));
  setPackIcons([]);
  const [b, drawn] = await drawnBy(() => open(scene, true));
  await asStored(b, scene, drawn, WITHOUT, check);
  check("the palette has the generic one again", (await pictureInPalette(b, "AWS", "Amazon S3")) === iconUrl("icon-object-storage"));
};

/** An icon that no part of the catalogue names is a piece like every other. */
const fromSearch: Scenario = async ({ open, check }) => {
  setPackIcons(PACK);
  const b = await open("", true);
  const { step } = stepping(b, check);
  const bodies = () => live(b).filter((e) => roleOf(e) === "body");
  const says = (e: El | undefined) => (e ? (bobOf(e) as Body) : undefined);
  const button = (within: string, words: string) => {
    const found = [...document.querySelectorAll<HTMLElement>(`${within} button`)].find((e) => e.textContent === words);
    if (!found) throw new Error(`There is no "${words}" in ${within}.`);
    return found;
  };

  document.querySelector<HTMLElement>(".palette .field")?.focus();
  await b.hand.fill("braket");
  const rows = [...document.querySelectorAll<HTMLElement>(".palette .part")];
  check(`"braket" finds ${rows.map((row) => row.textContent).join("; ")}`, rows.length === 1 && rows[0]?.textContent === "Amazon Braket" && rows[0].querySelector("img")?.src === iconUrl(BRAKET.id));
  await step("placed", () => b.hand.push(button(".palette", "Amazon Braket")));
  const [made] = bodies();
  check(`it is called "${says(made)?.label}" and shows ${said(filesOf(live(b)))}`, bodies().length === 1 && says(made)?.label === "Amazon Braket" && same(filesOf(live(b)), [BRAKET.id]));
  await wait(200);
  check(`its own drawing is on the board: ${colourOf(b, iconsOf(live(b))[0]!)}`, isColour(colourOf(b, iconsOf(live(b))[0]!), BLUE));
  check(`that is one change, and no picture to save: ${b.changes()}, ${b.snapshot().files.length}`, b.changes() === 1 && b.snapshot().files.length === 0);

  await b.hand.click(middle(made!));
  await b.hand.key("Enter");
  await b.hand.fill("Experiments");
  await step("renamed", () => b.hand.key("Enter"));
  check(`it is called "${says(bodies()[0])?.label}", and its icon stays`, says(bodies()[0])?.label === "Experiments" && same(filesOf(live(b)), [BRAKET.id]));

  // Excalidraw's development build looks at the order once a minute, and throws when it meets a copy that is not in its place yet.
  b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted() });
  await step("duplicated", () => b.hand.key("d", { metaKey: true }));
  const owners = new Set(bodies().map((e) => says(e)?.owner));
  check(`there are ${owners.size} of them: ${said(filesOf(live(b)))}`, owners.size === 2 && same(filesOf(live(b)), [BRAKET.id, BRAKET.id]) && bodies().every((e) => says(e)?.label === "Experiments"));

  const [was, changes, copy] = [picture(b), b.changes(), says(bodies().at(-1))!.owner];
  await b.hand.key("Escape");
  await b.hand.click(middle(bodyOf(b, copy)));
  check(`its bar: ${barWords()}`, barWords() === "Rename, Amazon Braket, Note, Draw it, Duplicate, Delete");
  await b.hand.push(button(".selection-bar", "Amazon Braket"));
  await b.hand.fill("amazon s3");
  await step("switched to S3", () => b.hand.push(button(".selection-window", "Amazon S3")));
  const now = says(bodyOf(b, copy));
  check(`it is ${now?.technology}, called "${now?.label}", and shows S3's icon: ${said(filesOf(live(b)))}`, now?.catalogue === "aws-s3" && now.label === "Experiments" && same(filesOf(live(b)), [BRAKET.id, S3.id]) && b.changes() - changes === 1);
  await step("undo", b.hand.undo);
  check(`one undo makes it Braket again: ${said(filesOf(live(b)))}`, picture(b) === was && same(filesOf(live(b)), [BRAKET.id, BRAKET.id]));

  const { scene } = b.snapshot();
  setPackIcons([]);
  const c = await open(scene);
  check(`without the pack both still say what they are: ${[...new Set(live(c).filter((e) => roleOf(e) === "body").map((e) => says(e)?.technology))].join()}, ${said(filesOf(live(c)))}`, same(filesOf(live(c)), ["icon-unknown", "icon-unknown"]) && c.wrong().length === 0 && c.changes() === 0);
};

/** A maker can draw a service anew: the id stays, and the library keeps no picture that could be the old one. */
const redrawn: Scenario = async ({ open, check }) => {
  const scene = await storedWith([S3], open);
  for (const colour of [GREEN, RED]) {
    setPackIcons([{ ...S3, svg: icon(S3.id, S3.name, colour).svg }]);
    const [b, drawn] = await drawnBy(() => open(scene, true));
    const own = iconsOf(live(b)).find((e) => bobOf(e)?.owner === "s3")!;
    check(`drawn in ${colour}, the middle of ${own.fileId} is ${colourOf(b, own)}`, own.fileId === S3.id && isColour(colourOf(b, own), colour));
    check(`only the pictures of now were drawn: ${said(drawn)}`, same(drawn, [S3.id, "icon-cache", "icon-function"]));
    check("the palette has the same one", (await pictureInPalette(b, "AWS", "Amazon S3")) === iconUrl(S3.id));
    check(`it is no change: ${b.changes()}`, b.changes() === 0);
  }

  // The library writes every letter that is not ASCII as a number. Excalidraw writes an SVG anew before it draws it, and the
  // letter comes back as itself: what the drawing calls by that name must still be found.
  const name = "&#x540D;";
  const stops = [0, 1].map((at) => `<stop offset="${at}" stop-color="${BLUE}"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 48 48"><linearGradient id="${name}">${stops}</linearGradient><path fill="url(#${name})" d="M0 0h48v48H0z"/></svg>`;
  setPackIcons([{ ...S3, svg }]);
  const b = await open(scene);
  await wait(200);
  const seen = colourOf(b, iconsOf(live(b)).find((e) => bobOf(e)?.owner === "s3")!);
  check(`filled with a gradient that is called ${name}, its middle is ${seen}`, isColour(seen, BLUE));
};

/** Something of BOB's on a page of its own, over the bench. The board under it is empty, so that it draws nothing. */
function overBench(what: ReactNode) {
  const host = document.createElement("div");
  host.style.cssText = "position: fixed; inset: 0; z-index: 20; display: flex; flex-direction: column; background: var(--bg)";
  document.body.append(host);
  const root = createRoot(host);
  root.render(createElement(StrictMode, null, what));
  return {
    host,
    /** Takes what shows off the page, as going to another screen does. */
    leave: () => root.render(null),
    close: () => {
      root.unmount();
      host.remove();
    },
  };
}
/** Waits until something is there, two seconds at most. */
async function until(isThere: () => unknown): Promise<void> {
  for (let n = 0; n < 100 && !isThere(); n++) await wait(20);
}

/** An earlier version is only looked at, and no rule works on it. */
const earlier: Scenario = async ({ open, check }) => {
  const [withPack, withoutIt] = [await storedWith(PACK, open), await storedWith([], open)];
  await open("");
  for (const [then, scene, icons, wanted] of [["with the pack", withPack, [], WITHOUT], ["without it", withoutIt, PACK, WITH]] as const) {
    setPackIcons(icons);
    let isEditing = false;
    const [host, drawn] = await drawnBy(async () => {
      const over = overBench(createElement(Canvas, { scene, files: [], viewOnly: true, onChange: () => (isEditing = true), onWorking: () => (isEditing = true) }));
      await until(() => over.host.querySelector("canvas"));
      return over;
    });
    host.close();
    check(`stored ${then}, it shows ${said(drawn)}`, same(drawn, wanted));
    check("nothing worked on it", !isEditing);
  }
};

/** A board that is asked for while the icons are still read waits for them, and opens in any case. */
const waits: Scenario = async ({ open, check }) => {
  const scene = await storedWith([], open);
  await open("");
  setPackIcons([]);

  /** What was asked of the library and has no answer yet. */
  let waiting: { name: string; gives: (value: unknown) => void; fails: (why: string) => void }[] = [];
  /** Takes out those that asked for this. */
  const askers = (name: string) => {
    const its = waiting.filter((each) => each.name === name);
    waiting = waiting.filter((each) => each.name !== name);
    return its;
  };
  let isAnswering = true;
  const asked: string[] = [];
  mockIPC((name) => {
    asked.push(name);
    // A board of its own.
    if (name === "attempt") return null;
    if (name === "board" && isAnswering) return { id: "b", title: "Board", version: 1, scene, files: [] };
    return new Promise((gives, fails) => waiting.push({ name, gives, fails }));
  });

  type Screen = { host: HTMLElement; shows: () => boolean; names: () => string[]; press: (words: string) => void; notice: () => string | undefined; noticed: ReadonlySet<string> };
  /** Opens the board's screen, while the icons are read unless `isReading` is false. What it does then is `trying`. */
  const during = async (trying: (screen: Screen) => Promise<void>, isReading = true) => {
    const watch = watchDrawing();
    if (isReading) void packs.load().catch(() => {});
    const over = overBench(createElement(BoardScreen, { id: "b", onHome: () => over.leave() }));
    const notice = () => over.host.querySelector(".notice")?.textContent ?? undefined;
    // Every notice that was on the page, however shortly.
    const noticed = new Set<string>();
    const watcher = new MutationObserver(() => noticed.add(notice() ?? ""));
    watcher.observe(over.host, { childList: true, subtree: true });
    try {
      await wait(400);
      const press = (words: string) => {
        const found = [...over.host.querySelectorAll<HTMLElement>("button")].find((e) => e.textContent === words);
        if (!found) throw new Error(`The screen has no "${words}".`);
        found.click();
      };
      await trying({ host: over.host, shows: () => over.host.querySelector(".canvas") !== null || over.host.querySelector(".name") !== null, names: watch.names, press, notice, noticed });
    } finally {
      watcher.disconnect();
      for (const { fails } of waiting) fails("The scenario is over.");
      waiting = [];
      await wait(100);
      watch.stop();
      over.close();
      setPackIcons([]);
    }
  };
  const icons = { come: () => askers("pack_icons").forEach(({ gives }) => gives(PACK)), fail: () => askers("pack_icons").forEach(({ fails }) => fails("The library cannot be read.")) };

  try {
    await during(async ({ host, shows, names, notice }) => {
      check(`before the icons are there no board shows: ${said(names())}`, !shows() && names().length === 0);
      check(`it says "${notice()}" meanwhile`, notice() === "Opening");
      const back = [...host.querySelectorAll("button")].find((e) => e.textContent === "Boards")!;
      const at = back.getBoundingClientRect();
      check("and Boards can be pressed", document.elementFromPoint(at.x + at.width / 2, at.y + at.height / 2) === back);
      icons.come();
      await until(() => host.querySelector("canvas"));
      await wait(700);
      check(`then it shows them from the start: ${said(names())}`, shows() && same(names(), WITH));
      check(`and says no more that it opens: ${notice() ?? "nothing"}`, notice() === undefined);
      check(`it is saved, and nothing was asked to be: ${host.querySelector(".state")?.textContent}`, host.querySelector(".state")?.textContent === "Saved" && !asked.includes("save_board"));
    });
    await during(async ({ shows, noticed }) => {
      check(`a board that is there at once shows no notice before it: ${[...noticed].join("") || "none"}`, shows() && [...noticed].join("") === "");
    }, false);
    await during(async ({ host, shows, names }) => {
      icons.fail();
      await until(() => host.querySelector("canvas"));
      await wait(700);
      check(`when they cannot be read it opens without them: ${said(names())}`, shows() && same(names(), WITHOUT));
    });
    await during(async ({ host, shows, names, press }) => {
      press("Boards");
      await wait(100);
      const isLeft = host.childElementCount === 0;
      icons.come();
      await wait(500);
      check(`left while it waits, it does not show afterwards: ${said(names())}`, isLeft && !shows() && host.childElementCount === 0 && names().length === 0);
    });

    for (const isLeaving of [false, true]) {
      isAnswering = false;
      await during(async ({ host, shows, names, press, notice }) => {
        askers("board").forEach(({ fails }) => fails("The board cannot be read."));
        await wait(100);
        check(`a board that cannot be read says so at once: ${host.querySelector(".message p")?.textContent}`, host.querySelector(".message p")?.textContent === "The board cannot be read." && notice() === undefined);
        isAnswering = true;
        press("Try again");
        await wait(300);
        check(`tried again, it waits for the icons as well: ${said(names())}`, !shows() && names().length === 0);
        if (isLeaving) press("Boards");
        await wait(100);
        icons.come();
        if (!isLeaving) await until(() => host.querySelector("canvas"));
        await wait(700);
        if (isLeaving) check(`left then, it does not show afterwards: ${said(names())}`, host.childElementCount === 0 && names().length === 0);
        else check(`then it shows them from the start: ${said(names())}`, shows() && same(names(), WITH));
      });
    }
  } finally {
    clearMocks();
  }
};

/** Whatever happens in a scenario, the others know nothing of its pack. */
const emptied = (scenario: Scenario): Scenario => async (run) => {
  try {
    await scenario(run);
  } finally {
    setPackIcons([]);
  }
};

export const PACKED: Readonly<Record<string, Scenario>> = {
  "a board from before the pack": emptied(before),
  "the pack is gone again": emptied(gone),
  "an icon from search": emptied(fromSearch),
  "the same id with a new picture": emptied(redrawn),
  "an earlier version": emptied(earlier),
  "a board waits for the icons": emptied(waits),
};
