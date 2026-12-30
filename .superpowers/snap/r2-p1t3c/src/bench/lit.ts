// What the chat does on the canvas: a ring around what an answer names, the way to it, and the design that a question takes along.
import type { Design } from "../api/types.ts";
import { exportToSvg } from "@excalidraw/excalidraw";
import { chosen } from "../canvas/elements.ts";
import { showPanel } from "../canvas/panelShown.ts";
import { finishTyping } from "../canvas/scene.ts";
import { boxOf, type Box } from "../pieces/bob.ts";
import { shapeSkeletons } from "../pieces/shapes.ts";
import { LOOKS } from "../pieces/look.ts";
import { wait, type Spot } from "./hand.ts";
import { arrow, box, group, live, picture, piece, stored, the, type Bench, type Scenario } from "./scenarios.ts";

const { ink } = LOOKS.dark;
const STORE = "bob.palette.place";

type Edges = { left: number; top: number; right: number; bottom: number };
const words = ({ left, top, right, bottom }: Edges) => [left, top, right, bottom].map(Math.round).join(" ");
const rings = () => [...document.querySelectorAll<HTMLElement>(".layer .lit")].filter((ring) => !ring.hidden);

/** Where these boxes show in the window, all together. */
function onPage(b: Bench, boxes: readonly Omit<Box, "id">[]): Edges {
  const corners = boxes.flatMap(({ x, y, width, height }) => [b.hand.onScreen([x, y]), b.hand.onScreen([x + width, y + height])]);
  const [xs, ys] = [corners.map((at) => at.clientX), corners.map((at) => at.clientY)];
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}
const isNear = (one: Edges, other: Edges, most = 1.5) => (["left", "top", "right", "bottom"] as const).every((side) => Math.abs(one[side] - other[side]) <= most);

/** Two pieces in a group with an arrow between them, a list from the palette, and a box. */
const board = () => {
  const [p, q] = [piece("p", "service", "Service", 60, 100), piece("q", "database", "Links", 320, 100)];
  return stored([
    ...group("g", "plain", "Services", 0, 0, 0, 480, 260),
    arrow("a", p, q, "reads"),
    ...p,
    ...q,
    ...shapeSkeletons({ owner: "s", shape: "cylinder", x: 560, y: 260, ink }),
    box("box", 560, 90),
  ]);
};

const lit: Scenario = async ({ open, check }) => {
  const b = await open(board(), true, true);
  const [undone, before, changes] = [undoable(), picture(b), b.changes()];
  const shape = live(b).filter((e) => e.id.startsWith("s-"));
  /** What each ring is for, and all that it must lie around. */
  const things: Record<string, readonly string[]> = { "p-body": ["p-body"], "g-group": ["g-group"], a: ["a"], [shape[0]!.id]: shape.map((e) => e.id) };
  /** Whether each ring lies around its thing, as far outside it on every side. */
  const follow = (when: string) => {
    for (const [id, parts] of Object.entries(things)) {
      const ring = rings().find((each) => each.dataset.around === id);
      const place = ring?.getBoundingClientRect();
      const wanted = onPage(b, parts.map((part) => boxOf(the(b, part))));
      check(`${when}, ${id}: a ring at ${place ? words(place) : "no place"}, around ${words(wanted)}`, place !== undefined && isNear(place, wanted));
    }
  };

  await b.hand.quiet(200);
  let reports = 0;
  const stop = b.editor.onChange(() => void reports++);
  b.bob.light(Object.keys(things));
  await wait(120);
  check(`four rings show, and Excalidraw drew nothing for them: ${rings().length} rings, ${reports} reports`, rings().length === 4 && reports === 0);
  stop();
  follow("at first");
  const line = getComputedStyle(rings()[0]!, "::before");
  check(`a ring can be seen: ${line.borderTopWidth} ${line.borderTopStyle} ${line.borderTopColor}`, parseFloat(line.borderTopWidth) >= 2 && line.borderTopStyle === "solid");
  const top = the(b, "p-body");
  const at = b.hand.onScreen([top.x + top.width / 2, top.y + 10]);
  check("a press goes through a ring to the canvas", document.elementFromPoint(at.clientX, at.clientY) instanceof HTMLCanvasElement);
  check("a screen reader hears nothing of the rings", rings().every((ring) => ring.getAttribute("aria-hidden") === "true"));

  // Scrolling and zooming as the wheel does them.
  const wheel = async (more: WheelEventInit) => {
    document.querySelector("canvas.interactive")!.dispatchEvent(new WheelEvent("wheel", { clientX: 640, clientY: 400, bubbles: true, cancelable: true, ...more }));
    await b.hand.quiet();
  };
  await wheel({ deltaX: 70, deltaY: 45 });
  follow("after scrolling");
  await wheel({ deltaY: -60, ctrlKey: true });
  follow(`at ${Math.round(b.editor.getAppState().zoom.value * 100)}%`);
  await wheel({ deltaY: 160, ctrlKey: true });
  follow(`at ${Math.round(b.editor.getAppState().zoom.value * 100)}%`);
  showPanel(false);
  await b.hand.quiet();
  follow("with the style panel hidden");
  showPanel(true);
  await b.hand.quiet();
  follow("with the style panel back");

  // None of it is in the drawing, in what is saved, or in a picture of it.
  check("nothing on the board has changed, and there is nothing to save or to undo", picture(b) === before && b.changes() === changes && undoable() === undone);
  const [scene, svg] = [b.snapshot().scene, (await exportToSvg({ elements: b.editor.getSceneElements(), appState: b.editor.getAppState(), files: null })).outerHTML];
  check("the scene that is saved and a picture of the board know of no ring", !/\blit\b/.test(scene) && !/\blit\b/.test(svg));

  // It keeps to a piece that the learner moves.
  await b.hand.click([700, 420]);
  const from: Spot = [top.x + top.width / 2, top.y + 20];
  let seen = "";
  await b.hand.drag(from, [from[0] + 40, from[1] + 50], {}, () => {
    const ring = rings().find((each) => each.dataset.around === "p-body")?.getBoundingClientRect();
    const wanted = onPage(b, [boxOf(the(b, "p-body"))]);
    seen = ring && isNear(ring, wanted) ? "" : `${ring ? words(ring) : "none"} for ${words(wanted)}`;
  });
  check(`the ring keeps to a piece while it is dragged ${seen}`, seen === "" && the(b, "p-body").x !== top.x);
  follow("after a drag");

  b.bob.light(["box", "gone"]);
  await wait(60);
  check(`other rings take their place, and none is for what is not there: ${rings().map((ring) => ring.dataset.around).join()}`, rings().map((ring) => ring.dataset.around).join() === "box");
  // On its edge: there is nothing in it to press on.
  await b.hand.click([600, 90]);
  await b.hand.key("Delete");
  check(`a ring goes with what it is around: ${rings().length}`, rings().length === 0);
  b.bob.light(["p-body"]);
  await wait(60);
  b.bob.light([]);
  await wait(60);
  check("none for nothing", document.querySelectorAll(".lit").length === 0);
};

const undoable = () => !document.querySelector<HTMLButtonElement>('[data-testid="button-undo"]')!.disabled;
const chosenNow = (b: Bench) => [...chosen(b.editor.getAppState())].sort().join(" ");

const goingTo: Scenario = async ({ open, check }) => {
  const kept = localStorage.getItem(STORE);
  const far = () => {
    const [p, q] = [piece("p", "service", "Service", 0, 0), piece("q", "database", "Links", 3000, 1800)];
    return stored([
      ...group("g", "plain", "Data", 0, 2900, 1700, 480, 260),
      ...group("huge", "plain", "Huge", 0, -9000, 0, 4000, 3000),
      arrow("a", p, q),
      ...p,
      ...q,
      ...shapeSkeletons({ owner: "s", shape: "cylinder", x: -2000, y: 900, ink }),
      box("box", 200, 0),
    ]);
  };
  /** What of the canvas is free: beside the palette and the style panel, and between the tools and the zoom buttons. */
  const isFree = (place: Edges): string => {
    const canvas = document.querySelector(".workspace")!.getBoundingClientRect();
    if (place.left < canvas.left || place.right > canvas.right || place.top < canvas.top + 60 || place.bottom > canvas.bottom - 60) return `off the canvas: ${words(place)}`;
    for (const selector of [".palette", ".App-menu__left"]) {
      const found = document.querySelector(selector);
      if (!found || getComputedStyle(found).visibility === "hidden") continue;
      const over = found.getBoundingClientRect();
      if (place.left < over.right && place.right > over.left && place.top < over.bottom && place.bottom > over.top) return `under ${selector}: ${words(place)}`;
    }
    return "";
  };
  try {
    for (const [where, place] of [
      ["the palette at the right", { dock: "right" }],
      ["the palette at the left", { dock: "left" }],
      ["a free palette in the middle", { dock: "free", x: 0.45, y: 0.3 }],
    ] as const) {
      localStorage.setItem(STORE, JSON.stringify(place));
      const b = await open(far(), true, true);
      b.editor.updateScene({ appState: { scrollX: 500, scrollY: 300, zoom: { value: 1 as never } } });
      await b.hand.quiet();
      const [undone, before, changes] = [undoable(), picture(b), b.changes()];
      const shape = live(b).filter((e) => e.id.startsWith("s-"));
      const wanted: Record<string, { selects: readonly string[]; shows: readonly string[] }> = {
        "q-body": { selects: ["q-body", "q-caption", "q-icon"], shows: ["q-body"] },
        [shape[0]!.id]: { selects: shape.map((e) => e.id), shows: shape.map((e) => e.id) },
        "g-group": { selects: ["g-group", "g-tag", "g-title", "q-body", "q-caption", "q-icon"], shows: ["g-group"] },
        "p-body": { selects: ["p-body", "p-caption", "p-icon"], shows: ["p-body"] },
      };
      for (const [id, { selects, shows }] of Object.entries(wanted)) {
        const went = b.bob.goTo(id);
        await b.hand.quiet();
        const covered = isFree(onPage(b, shows.map((part) => boxOf(the(b, part)))));
        check(`${where}: ${id} comes into view ${covered}`, went === true && covered === "");
        check(`${where}: ${id} is selected, as a press selects it: ${chosenNow(b)}`, chosenNow(b) === [...selects].sort().join(" "));
      }
      check(`${where}: the zoom stays`, b.editor.getAppState().zoom.value === 1);
      check(`${where}: nothing on the board has changed, there is nothing to save, and no step to undo`, picture(b) === before && b.changes() === changes && undoable() === undone);

      const { scrollX, scrollY } = b.editor.getAppState();
      b.bob.goTo("p-icon");
      b.bob.goTo("p-body");
      await b.hand.quiet();
      const now = b.editor.getAppState();
      check(`${where}: what shows already stays where it is`, now.scrollX === scrollX && now.scrollY === scrollY);
    }

    localStorage.setItem(STORE, '{"dock":"right"}');
    const b = await open(far(), true, false);
    b.bob.goTo("a");
    await b.hand.quiet();
    check(`an arrow is selected, and its ends can be taken hold of: ${chosenNow(b)}`, chosenNow(b) === "a" && b.editor.getAppState().selectedLinearElement?.elementId === "a");
    b.bob.goTo("huge-group");
    await b.hand.quiet();
    const huge = onPage(b, [boxOf(the(b, "huge-group"))]);
    const canvas = document.querySelector(".workspace")!.getBoundingClientRect();
    check(`what is larger than the canvas shows from its corner: ${words(huge)}`, huge.left >= canvas.left && huge.left < canvas.left + 20 && huge.top >= canvas.top + 60 && huge.top < canvas.top + 80);

    // With another tool in hand, and in the middle of a text.
    b.bob.goTo("p-body");
    await b.hand.quiet();
    await b.hand.click([200, 300]);
    await b.hand.key("t");
    await b.hand.click([200, 300]);
    await b.hand.type("Half a word");
    const went = b.bob.goTo("q-body");
    await b.hand.quiet();
    check("a text that is being typed is kept, and the piece is selected with the selection tool", went && live(b).some((e) => e.text === "Half a word") && b.editor.getAppState().activeTool.type === "selection" && chosenNow(b) === "q-body q-caption q-icon");
    await b.hand.undo();
    check("one undo takes that text back, and not the way here", !live(b).some((e) => e.text === "Half a word"));

    const view = () => JSON.stringify([b.editor.getAppState().scrollX, b.editor.getAppState().scrollY, chosenNow(b)]);
    await b.hand.quiet();
    const was = view();
    check("for something that never was there it gives false, and nothing moves", b.bob.goTo("gone") === false && view() === was);
    b.bob.goTo("p-body");
    await b.hand.quiet();
    document.querySelector<HTMLElement>(".excalidraw-container")!.focus();
    await b.hand.key("Delete");
    const erased = view();
    check("nor for a piece that was erased", !live(b).some((e) => e.id === "p-body") && b.bob.goTo("p-body") === false && b.bob.has("p-body") === false && view() === erased);
    await b.hand.undo();
    check("which is there again after an undo", b.bob.has("p-body") && b.bob.goTo("p-body"));
  } finally {
    if (kept === null) localStorage.removeItem(STORE);
    else localStorage.setItem(STORE, kept);
  }
};

const asDesign: Scenario = async ({ open, check }) => {
  const p = piece("p", "redis", "Link cache", 700, 60);
  const b = await open(stored([...group("g", "boundary", "Data", 0, 620, 260, 420, 260), ...p]));
  b.editor.updateScene({ appState: { scrollX: 60, scrollY: 90, zoom: { value: 1 as never } } });
  await b.hand.quiet();
  const write = async (at: Spot, text: string) => {
    await b.hand.key("t");
    await b.hand.click(at);
    await b.hand.type(text);
  };
  const line = async (from: Spot, to: Spot) => {
    await b.hand.key("a");
    await b.hand.drag(from, to);
  };
  const said = ({ pieces, groups, drawn, links }: Design) => {
    const names = new Map([...pieces, ...groups, ...drawn].map(({ id, label }) => [id, label]));
    return { things: [...names.values()], links: links.map(({ from, to, label }) => `${names.get(from)} -> ${names.get(to)}${label && `: ${label}`}`) };
  };

  // A box drawn by hand, with its words 40 px off its middle: too far for Excalidraw to write them in it.
  await b.hand.key("r");
  await b.hand.drag([60, 60], [260, 200]);
  await write([120, 170], "Worker");
  await b.hand.key("Escape");
  const text = live(b).find((e) => e.text === "Worker");
  check("Excalidraw takes the words for words of their own", text !== undefined && text.containerId === null);
  await line([560, 100], [262, 100]);
  // From the piece to the group.
  const { x, y, width, height } = the(b, "p-body");
  await line([x + width / 2, y + height + 4], [x + width / 2, 258]);
  // A big box with two words in it, and an arrow between them.
  await b.hand.key("r");
  await b.hand.drag([40, 300], [540, 560]);
  await write([90, 440], "Client");
  await b.hand.key("Escape");
  await write([400, 440], "Server");
  await b.hand.key("Escape");
  const [client, server] = ["Client", "Server"].map((name) => live(b).find((e) => e.text === name));
  if (!client || !server) return check("two words in the big box", false);
  await line([client.x + client.width + 3, client.y + client.height / 2], [server.x - 3, server.y + server.height / 2]);
  await line([700, 100], [262, 140]);

  const design = b.bob.design();
  const { things, links } = said(design);
  check(`the design names all of them: ${things.join(", ")}`, ["Link cache", "Data", "Worker", "Client", "Server"].every((name) => things.includes(name)));
  for (const wanted of ["Link cache -> Data", "Client -> Server", "Link cache -> Worker"]) check(`${wanted}: ${links.join("; ")}`, links.includes(wanted));

  // A text that is still being typed is in it once it has ended.
  await write([900, 100], "Late word");
  await finishTyping();
  check("the last words are in it after finishTyping", said(b.bob.design()).things.includes("Late word"));

  b.bob.goTo("p-body");
  await b.hand.quiet();
  const now = b.bob.design();
  check(`it says what is selected, and so does the chat's chip: ${now.selected.join()} is ${b.bob.about().join()}`, now.selected.length === 1 && now.pieces[0]!.id === now.selected[0] && b.bob.about().join() === "Link cache");
  await b.hand.click([500, 20]);
  check("and nothing when nothing is", b.bob.design().selected.length === 0 && b.bob.about().length === 0);
};

export const LIT: Readonly<Record<string, Scenario>> = { lit, goto: goingTo, asdesign: asDesign };
