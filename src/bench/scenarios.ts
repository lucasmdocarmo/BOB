// What the bench shows and what it tries. Each scenario acts as a hand would, on a fresh board, and says what it saw.
import { atLastMoments } from "../board/useBoardSaving.ts";
import type { Bob } from "../canvas/bob.ts";
import { mutateElement, newElementWith, type Editor } from "../canvas/editor.ts";
import { make, measure } from "../canvas/elements.ts";
import { DARK, finishTyping } from "../canvas/scene.ts";
import { entry, iconOf } from "../catalogue/catalogue.ts";
import { iconFile } from "../catalogue/icons.ts";
import { OFF, facing } from "../pieces/attach.ts";
import { bobOf, boxOf, enclosing, roleOf, tip, type Body, type Box, type El, type End, type Group, type Skeleton } from "../pieces/bob.ts";
import { contentsOf, pressed } from "../pieces/nesting.ts";
import { resized, type Grip } from "../pieces/grips.ts";
import { groupSkeletons } from "../pieces/group.ts";
import { LOOKS, groupColours, lookOf } from "../pieces/look.ts";
import { NOT_FOR_BOB } from "../pieces/menu.ts";
import { PIECE, pieceSkeletons } from "../pieces/piece.ts";
import { chosenInMenu } from "../editMenu.ts";
import type { Snapshot } from "../saving/saver.ts";
import { ASKED } from "./ask.ts";
import { ASIDE } from "./aside.ts";
import { FINAL } from "./final.ts";
import { CHALLENGES } from "./challenge.ts";
import { FINISHING } from "./finish.ts";
import { METHOD } from "./method.ts";
import { NOTES } from "./notes.ts";
import { AGAIN } from "./again.ts";
import { ENDING } from "./ending.ts";
import { SOLVING } from "./solve.ts";
import { STOPPING } from "./stop.ts";
import { docking } from "./dock.ts";
import { CLEAR } from "./clear.ts";
import { DRAWN_BOARDS, twelve } from "./drawn.ts";
import { FAMILY_BOARDS } from "./families.ts";
import { framing } from "./frame.ts";
import { wait, type Hand, type Spot } from "./hand.ts";
import { LESSON } from "./lesson.ts";
import { GROWING } from "./growing.ts";
import { COMMENTS } from "./comments.ts";
import { OVER_BOARD } from "./lessonBoard.ts";
import { AT_HOME } from "./home.ts";
import { JOINED } from "./join.ts";
import { LIT } from "./lit.ts";
import { TALK } from "./talk.ts";
import { TEACHING } from "./teach.ts";
import { EXPLAINING } from "./explain.ts";
import { LOOPS } from "./loops.ts";
import { WINDOW } from "./window.ts";
import { EDGES } from "./edges.ts";
import { PACKED } from "./packs.ts";
import { PANEL } from "./panel.ts";
import { PROPOSED } from "./propose.ts";
import { reaching } from "./reach.ts";

const { ink, tagText } = LOOKS.dark;

/** A piece of the catalogue, its body last. */
export function piece(owner: string, part: string, label: string, x: number, y: number): Skeleton[] {
  const found = entry(part);
  if (!found) throw new Error(`The catalogue has no "${part}".`);
  const known = { catalogue: found.id, kind: found.kind, generic: found.generic };
  const technology = found.generic === null ? null : found.name;
  // The icon lies from `y` down, and 24 to the right of `x`.
  return pieceSkeletons({ ...known, owner, technology, label, icon: iconOf(known), ink, measure, x: x + 48, y: y + PIECE.icon / 2 });
}

/** A group at a depth: 0 for one that lies in no other. */
export const group = (owner: string, type: string, label: string, depth: number, x: number, y: number, width: number, height: number): Skeleton[] =>
  groupSkeletons({ owner, group: type, label, x, y, width, height, ...groupColours("dark", depth), tagText });

/** Where a piece's body lies. It comes last. */
function bodyBox(parts: Skeleton[]): Box {
  const { id, x, y, width = 0, height } = parts.at(-1)!;
  return { id, x, y, width, height };
}

/** A right-angle arrow between the facing sides of two bodies. `later` is dashed: nobody waits for the answer. */
export function arrow(id: string, fromPiece: Skeleton[], toPiece: Skeleton[], label?: string, later = false): Skeleton {
  const [from, to] = [bodyBox(fromPiece), bodyBox(toPiece)];
  const { across, forward } = facing(from, to);
  const side = (b: Box, far: boolean): Spot =>
    across
      ? [far ? b.x + b.width + OFF : b.x - OFF, b.y + PIECE.icon / 2]
      : [b.x + b.width / 2, far ? b.y + b.height + OFF : b.y - OFF];
  const [start, end] = [side(from, forward), side(to, !forward)];
  const [dx, dy] = [end[0] - start[0], end[1] - start[1]];
  const bend = across ? [[dx / 2, 0], [dx / 2, dy]] : [[0, dy / 2], [dx, dy / 2]];
  return {
    id,
    type: "arrow",
    x: start[0],
    y: start[1],
    width: Math.abs(dx),
    height: Math.abs(dy),
    points: [[0, 0], ...(Math.abs(across ? dy : dx) < 0.01 ? [] : bend), [dx, dy]],
    elbowed: true,
    start: { id: from.id },
    end: { id: to.id },
    endArrowhead: "arrow",
    strokeColor: ink,
    strokeWidth: 1,
    roughness: 0,
    strokeStyle: later ? "dashed" : "solid",
    ...(label && { label: { text: label, fontSize: 12, fontFamily: PIECE.family, strokeColor: ink } }),
  };
}

/** A URL shortener: a region with two groups in it, five pieces and four arrows. */
function urlShortener(): Skeleton[] {
  const gateway = piece("gateway", "api-gateway", "API gateway", 72, 92);
  const redirect = piece("redirect", "service", "Redirect service", 328, 92);
  const clicks = piece("clicks", "queue", "Click queue", 584, 92);
  const cache = piece("cache", "redis", "Link cache", 72, 388);
  const links = piece("links", "database", "Links", 584, 388);
  return [
    ...group("region", "region", "Region", 0, 0, 0, 752, 528),
    ...group("services", "plain", "Services", 1, 40, 48, 672, 172),
    ...group("data", "boundary", "Data", 1, 40, 324, 672, 172),
    arrow("open", gateway, redirect, "open link"),
    arrow("count", redirect, clicks, "count click", true),
    arrow("lookup", redirect, cache, "look up"),
    arrow("miss", redirect, links, "on a miss"),
    ...[gateway, redirect, clicks, cache, links].flat(),
  ];
}

const PARTS = [["service", "Service"], ["database", "Store"], ["cache", "Cache"], ["queue", "Queue"], ["api-gateway", "Gateway"]] as const;

/** A region with eighty pieces in rows, each joined to the one before it. */
function eighty(): Skeleton[] {
  const IN_A_ROW = 16;
  const [stepX, stepY] = [152, 200];
  const width = IN_A_ROW * stepX - 56 + 40;
  const groups = group("region", "region", "Region", 0, 0, 0, width + 48, 5 * stepY + 40);
  const arrows: Skeleton[] = [];
  const pieces: Skeleton[] = [];
  for (let row = 0; row < 5; row++) {
    const [x, y] = [24, 44 + row * stepY];
    groups.push(...group(`row${row}`, "plain", `Row ${row + 1}`, 1, x, y, width, 176));
    let before: Skeleton[] | null = null;
    for (let n = 0; n < IN_A_ROW; n++) {
      const at = row * IN_A_ROW + n;
      const [part, name] = PARTS[at % PARTS.length]!;
      const next = piece(`p${at}`, part, `${name} ${at + 1}`, x + 20 + n * stepX, y + 48);
      if (before) arrows.push(arrow(`a${at}`, before, next, undefined, at % 3 === 0));
      before = next;
      pieces.push(...next);
    }
  }
  return [...groups, ...arrows, ...pieces];
}

/** A piece in a group in a group. */
const nested = (): Skeleton[] => [
  ...group("outer", "vpc", "Outer", 0, 0, 0, 520, 340),
  ...group("inner", "subnet", "Inner", 1, 60, 70, 380, 220),
  ...piece("p", "service", "Service", 120, 130),
];

/** A box as the learner would draw it. */
export const box = (id: string, x: number, y: number): Skeleton => ({ id, type: "rectangle", x, y, width: 80, height: 60, strokeColor: ink, strokeWidth: 1, roughness: 0 });

/** Two pieces with an arrow from the first to the second. */
function pair(): Skeleton[] {
  const [p, q] = [piece("p", "cache", "Cache", 0, 0), piece("q", "queue", "Queue", 320, 0)];
  return [arrow("a", p, q), ...p, ...q];
}
/** Two pieces and nothing between them. */
const apart = (): Skeleton[] => [...piece("p", "cache", "Cache", 0, 0), ...piece("q", "queue", "Queue", 320, 0)];

export const stored = (skeletons: Skeleton[], background: string = DARK) => JSON.stringify({ elements: make(skeletons), appState: { viewBackgroundColor: background } });

/** The boards that the bench has a button for, as the library would keep them. "" is a board never drawn on. */
export const BOARDS: Readonly<Record<string, () => string>> = {
  "URL shortener": () => stored(urlShortener()),
  "80 pieces": () => stored(eighty()),
  "Two nested groups": () => stored(nested()),
  Empty: () => "",
  Drawn: () => stored(twelve(), LOOKS.light.canvas),
  "Drawn, dark": () => stored(twelve(LOOKS.dark.ink)),
};

/** A board that the bench has just opened. */
export type Bench = {
  editor: Editor;
  bob: Bob;
  hand: Hand;
  /** How many changes to save there were since the board opened. */
  changes(): number;
  /** How often BOB has put something right in the drawing since then. */
  corrections(): number;
  snapshot(): Snapshot;
  /** What is not whole on the canvas now, in words. */
  wrong(): string[];
};
type Run = {
  /** Opens a fresh board, with the palette and the style panel over it when asked. */
  open(scene: string, palette?: boolean, panel?: boolean): Promise<Bench>;
  /** The same as the app does it: a new board is white and drawn. `open` gives an empty one the dark ground and the pen of a board of icons. */
  fresh(scene: string, palette?: boolean): Promise<Bench>;
  /** Notes what was seen, and whether it is right. */
  check(what: string, right: boolean): void;
};
export type Scenario = (run: Run) => Promise<void>;

/** The middle of an arrow that is straight. */
const middleOfLine = (e: El): Spot => middle({ id: e.id, ...boxOf(e) });
/** On a right-angle arrow, a little before its end. */
function nearEnd(e: El): Spot {
  const { x, y } = tip(e, "end");
  const [[x1 = 0, y1 = 0] = [], [x2 = 0, y2 = 0] = []] = (e.points ?? []).slice(-2);
  // After an undo two points of a level line can differ by a hair.
  return [x - 20 * Math.sign(Math.round(x2 - x1)), y - 20 * Math.sign(Math.round(y2 - y1))];
}
const middle = (e: Box): Spot => [e.x + e.width / 2, e.y + e.height / 2];
const moved = ([x, y]: Spot, dx: number, dy: number): Spot => [x + dx, y + dy];
export const live = (b: Bench): readonly El[] => b.editor.getSceneElements();
const all = (b: Bench): readonly El[] => b.editor.getSceneElementsIncludingDeleted();
const bodies = (b: Bench) => live(b).filter((e) => roleOf(e) === "body");
/** The body of a piece as it is now: a copy, because Excalidraw changes its elements in place while they are dragged. */
export const bodyOf = (b: Bench, owner: string): El => {
  const found = bodies(b).find((e) => bobOf(e)?.owner === owner);
  if (!found) throw new Error(`There is no piece "${owner}".`);
  return { ...found };
};
const arrows = (b: Bench) => live(b).filter((e) => e.type === "arrow");
const ends = (e: El | undefined) => [e?.startBinding?.elementId ?? null, e?.endBinding?.elementId ?? null];

/** How far an end of an arrow is from the edge of a box. */
function gap(e: El, end: End, box: Box): number {
  const { x, y } = tip(e, end);
  return Math.hypot(Math.max(box.x - x, 0, x - box.x - box.width), Math.max(box.y - y, 0, y - box.y - box.height));
}
/** Whether both ends of an arrow lie just outside what they are attached to. */
function joined(b: Bench, e: El | undefined): boolean {
  if (!e) return false;
  return (["start", "end"] as const).every((end) => {
    const id = (end === "start" ? e.startBinding : e.endBinding)?.elementId;
    const on = live(b).find((each) => each.id === id);
    if (!on) return false;
    const off = gap(e, end, on);
    return off > 0 && off <= OFF + 1;
  });
}

/** Puts the first piece's icon elsewhere, from code: the rules must put it back. */
async function spoil(b: Bench): Promise<void> {
  b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => (e.id === "p-icon" ? newElementWith(e, { x: e.x + 5 }) : e)) });
  await b.hand.quiet();
}

/** What shows, without what changes with every step: two pictures are the same when the learner sees the same. */
export const picture = (b: Bench): string =>
  JSON.stringify(
    live(b)
      .map(({ id, type, x, y, width, height, groupIds, text, strokeColor, backgroundColor, startBinding, endBinding, customData }) => {
        const places = [x, y, width, height].map((n) => Math.round(n * 10) / 10);
        return [id, type, ...places, groupIds, text, strokeColor, backgroundColor, startBinding?.elementId, endBinding?.elementId, customData];
      })
      .sort((one, two) => String(one[0]).localeCompare(String(two[0]))),
  );

/** What is another thing in the second of two pictures, for the message of a check. */
export const between = (one: string, two: string): string => {
  const parts = (from: string) => new Map((JSON.parse(from) as unknown[][]).map((part) => [String(part[0]), JSON.stringify(part)]));
  const [was, is] = [parts(one), parts(two)];
  return [...new Set([...was.keys(), ...is.keys()])].filter((id) => was.get(id) !== is.get(id)).map((id) => `${was.get(id)} is ${is.get(id)}`).join("; ") || "all the same";
};

const button = (which: "undo" | "redo"): HTMLButtonElement => {
  const found = document.querySelector<HTMLButtonElement>(`[data-testid="button-${which}"]`);
  if (!found) throw new Error(`There is no button to ${which}.`);
  return found;
};

/** The same steps for every scenario: do something, wait, and look whether every piece and group is whole. */
export function stepping(b: Bench, check: Run["check"]) {
  const step = async (what: string, doing: () => unknown) => {
    await doing();
    await b.hand.quiet();
    const wrong = b.wrong();
    check(`${what}: ${wrong.join("; ") || "whole"}`, wrong.length === 0);
  };
  /** Undoes or redoes until something else shows. A press that selects is a step for Excalidraw too, and shows nothing. */
  const back = async (which: "undo" | "redo", what: string) => {
    const before = picture(b);
    await step(`${which} ${what}`, async () => {
      for (let n = 0; n < 5 && picture(b) === before && !button(which).disabled; n++) await b.hand[which]();
    });
    check(`${which} ${what} changes what shows`, picture(b) !== before);
  };
  /** To the first step, or to the last. */
  const everything = async (which: "undo" | "redo") => {
    let n = 0;
    while (!button(which).disabled) {
      if (++n > 60) throw new Error(`There is no end to ${which}.`);
      await b.hand[which]();
      const wrong = b.wrong();
      if (wrong.length) check(`${which} ${n}: ${wrong.join("; ")}`, false);
    }
    check(`${which} everything: ${n} steps, all whole when no other line says so`, n > 0);
  };
  return { step, back, everything };
}

/** "Erase everything" in the menu. */
const eraseEverything = async ({ hand }: Bench) => {
  document.querySelector<HTMLElement>('[data-testid="main-menu-trigger"]')?.click();
  await hand.quiet();
  const found = [...document.querySelectorAll<HTMLElement>(".dropdown-menu button")].find((e) => e.textContent === "Erase everything");
  if (!found) throw new Error('The menu has no "Erase everything".');
  found.click();
  await hand.quiet();
};

/**
 * Before one of Excalidraw's own duplicates. A copy has the place in the order of what it was made from, until BOB's or
 * Excalidraw's next change. The development build looks at the order at most once a minute, and throws when it meets that:
 * so it looks now.
 */
const beforeCopy = ({ editor }: Bench) => editor.updateScene({ elements: editor.getSceneElementsIncludingDeleted() });

/** Excalidraw's tool for this key. */
const tool = async (b: Bench, key: string) => {
  await b.hand.key(key);
};

const undo: Scenario = async ({ open, check }) => {
  {
    const b = await open("");
    const { step, everything } = stepping(b, check);
    const place = (part: string, at: Spot) => b.bob.place({ piece: part }, b.hand.onScreen(at));
    const owners = () => bodies(b).map((e) => bobOf(e)!.owner);
    const empty = picture(b);
    await step("place a service", () => place("service", [400, 260]));
    await step("place a cache", () => place("cache", [700, 260]));
    await step("place a queue", () => place("aws-sqs", [400, 460]));
    const [service, cache, queue] = owners();
    check(`three pieces: ${owners().length}`, owners().length === 3);
    if (!service || !cache || !queue) return;
    await step("move the service", () => b.hand.drag(middle(bodyOf(b, service)), [560, 330]));
    check("the service moved", middle(bodyOf(b, service))[0] === 560);
    await step("erase the cache", async () => {
      // The bar of the piece that was moved lies over it, until that is let go of.
      await b.hand.click([760, 460]);
      await b.hand.click(middle(bodyOf(b, cache)));
      await b.hand.key("Delete");
    });
    check("the cache is gone, and the others stay", owners().length === 2 && !owners().includes(cache));
    await step("rename the queue", () => b.bob.change(queue, { label: "Orders that wait for payment" }));
    check("its caption says so", live(b).some((e) => e.text === "Orders that\nwait for\npayment"));

    const last = picture(b);
    await everything("undo");
    check("everything undone: the board is empty", picture(b) === empty);
    await everything("redo");
    check("everything redone: the same drawing", picture(b) === last);
  }
  for (const way of ["Delete", "the eraser"]) {
    const b = await open(stored(pair()));
    const { step, back } = stepping(b, check);
    const [p, q] = [middle(bodyOf(b, "p")), middle(bodyOf(b, "q"))];
    await step(`${way}: erase the second piece`, async () => {
      if (way === "Delete") {
        await b.hand.click(q);
        await b.hand.key("Delete");
      } else {
        await tool(b, "e");
        await b.hand.drag(moved(q, 10, -30), moved(q, 10, 40));
        await tool(b, "v");
      }
    });
    check(`${way}: one piece is left, and its arrow with one end`, bodies(b).length === 1 && ends(arrows(b)[0]).join() === "p-body,");
    await step(`${way}: drag the first piece`, () => b.hand.drag(p, moved(p, 40, 160)));
    await back("undo", "the drag");
    await back("undo", "the erasing");
    check(`${way}: the arrow is attached at both ends`, ends(arrows(b)[0]).join() === "p-body,q-body" && joined(b, arrows(b)[0]));
    for (const owner of ["q", "p"]) {
      const at = middle(bodyOf(b, owner));
      await step(`${way}: drag "${owner}"`, () => b.hand.drag(at, moved(at, 30, 130)));
      check(`${way}: the arrow follows "${owner}"`, middle(bodyOf(b, owner))[1] === at[1] + 130 && joined(b, arrows(b)[0]));
    }
  }
};

const copies: Scenario = async ({ open, check }) => {
  const ways: Record<string, (b: Bench, p: Spot) => Promise<void>> = {
    "Cmd+D": async ({ hand, ...b }, p) => {
      await hand.click(p);
      beforeCopy({ hand, ...b });
      await hand.key("d", { metaKey: true });
    },
    "Alt-drag": ({ hand }, p) => hand.drag(p, moved(p, 40, 200), { altKey: true }),
    "copy and paste": async ({ hand }, p) => {
      await hand.click(p);
      await hand.copy();
      await hand.paste(moved(p, 60, 200));
    },
    "Cmd+D, then Alt-drag of the copy": async ({ hand, ...b }, p) => {
      await hand.click(p);
      beforeCopy({ hand, ...b });
      await hand.key("d", { metaKey: true });
      const copy = b.editor.getSceneElements().find((e) => roleOf(e) === "body" && b.editor.getAppState().selectedElementIds[e.id]);
      if (copy) await hand.drag(middle(copy), moved(middle(copy), 40, 200), { altKey: true });
    },
  };
  for (const [way, copy] of Object.entries(ways)) {
    const b = await open(stored(pair()));
    const { step, back } = stepping(b, check);
    const home = bodyOf(b, "p");
    const look = (when: string, count: number) => {
      const owners = new Set(bodies(b).map((e) => bobOf(e)!.owner));
      const stayed = bodies(b).find((e) => e.x === home.x && e.y === home.y);
      check(`${way}, ${when}: ${bodies(b).length} pieces with ${owners.size} owners`, bodies(b).length === count && owners.size === count);
      const [first] = arrows(b);
      check(`${way}, ${when}: the piece that stayed, ${stayed?.id}, keeps its arrow, which joins ${ends(first).join(" and ")}`, arrows(b).length === 1 && ends(first).join() === `${stayed?.id},q-body` && joined(b, first));
    };
    const count = way.includes(",") ? 4 : 3;
    await step(way, () => copy(b, middle(home)));
    look("copied", count);
    await back("undo", way);
    look("undone", count - 1);
    await back("redo", way);
    look("redone", count);
    await step(`${way}: drag the piece that stayed`, () => b.hand.drag(middle(home), moved(middle(home), 0, -120)));
    check(`${way}: its arrow follows`, joined(b, arrows(b)[0]));
  }

  // A group with what it holds, so that the copy lies over the original, or beside it. Each has its own things.
  const THINGS = "a,g-group,g-tag,g-title,p-body,p-caption,p-icon,q-body,q-caption,q-icon";
  const pasted = (at: Spot) => async ({ hand }: Bench) => {
    await hand.copy();
    await hand.paste(at);
  };
  const doubled = async (b: Bench) => {
    beforeCopy(b);
    await b.hand.key("d", { metaKey: true });
  };
  const inGroup: Record<string, (b: Bench) => Promise<unknown>> = {
    "Cmd+D": doubled,
    "a paste right over it": pasted([240, 130]),
    "a paste a little beside it": pasted([262, 151]),
    "a paste clear of it": pasted([250, 420]),
    "Alt and a short drag": (b) => b.hand.drag(GROUND, moved(GROUND, 25, 15), { altKey: true }),
  };
  for (const [way, copy] of Object.entries(inGroup)) {
    const b = await open(stored(services()));
    const { step } = stepping(b, check);
    const before = picture(b);
    const [was, had] = [new Map(live(b).map((e) => [e.id, placeOf(e)])), live(b).length];
    await b.hand.click(GROUND);
    await step(`a group, ${way}`, () => copy(b));
    // With Alt the original goes along, and the copy stays in its place.
    const goes = chosenIn(b).split(",");
    const stay = live(b).filter((e) => !goes.includes(e.id) && e.id !== "box");
    check(`a group, ${way}: ${live(b).length - had} more, ${goes.length} of them selected`, live(b).length === 2 * had - 1 && goes.length === 10 && stay.length === 10);
    const places = new Map(live(b).map((e) => [e.id, [e.x, e.y] as const]));
    const [one] = live(b).filter((e) => goes.includes(e.id) && roleOf(e) === "group");
    if (!one) continue;
    const ground: Spot = [one.x + 240, one.y + 235];
    await step(`a group, ${way}, and a drag`, () => b.hand.drag(ground, moved(ground, 60, 90)));
    const went = live(b).filter((e) => Math.hypot(e.x - places.get(e.id)![0] - 60, e.y - places.get(e.id)![1] - 90) < 1);
    const still = live(b).filter((e) => Math.hypot(e.x - places.get(e.id)![0], e.y - places.get(e.id)![1]) < 1);
    check(`a group, ${way}: ${went.length} go along, and ${still.length} stay`, went.map((e) => e.id).sort().join() === goes.join() && still.length === 11);
    check(`a group, ${way}: every arrow joins two of its own`, arrows(b).length === 2 && arrows(b).every((e) => joined(b, e) && ends(e).every((id) => goes.includes(id ?? "") === goes.includes(e.id))));
    for (let n = 0; n < 6 && picture(b) !== before; n++) await b.hand.undo();
    check(`a group, ${way}: undone, only what was there: ${live(b).length}`, live(b).map((e) => e.id).sort().join() === [...THINGS.split(","), "box"].sort().join() && live(b).every((e) => was.get(e.id) === placeOf(e)));
  }
};

const breaking: Scenario = async ({ open, check }) => {
  {
    const b = await open("");
    const more = document.querySelector<HTMLElement>(".App-toolbar__extra-tools-trigger");
    more?.click();
    await b.hand.quiet();
    const shows = (name: string) => {
      const found = document.querySelector(`[data-testid="${name}"]`);
      return found !== null && getComputedStyle(found).display !== "none";
    };
    check("the menu of more tools is open", shows("toolbar-laser"));
    check("it offers no frame", !shows("toolbar-frame"));
    more?.click();
    await b.hand.quiet();
    await tool(b, "f");
    check(`the key F chooses no frame: ${b.editor.getAppState().activeTool.type}`, b.editor.getAppState().activeTool.type !== "frame");
  }

  {
    const b = await open(stored(pair()));
    await b.hand.click(middle(bodyOf(b, "p")));
    check("Enter on the board is BOB's: it is for the name", !(await b.hand.key("Enter")));
    document.querySelector<HTMLElement>(".App-toolbar__extra-tools-trigger")?.focus();
    check("Enter on one of Excalidraw's buttons presses that button", await b.hand.key("Enter"));
    check("Delete there still means the selection", !(await b.hand.key("Delete")) && bodies(b).length === 1);
  }

  for (const [what, id] of [["a piece", "p-body"], ["a shape drawn by hand", "box"]] as const) {
    const b = await open(stored([...pair(), box("box", 0, 240)]));
    const before = picture(b);
    await b.hand.click(middle({ ...live(b).find((e) => e.id === id)!, width: 0 }));
    check(`${what} is selected`, id in b.editor.getAppState().selectedElementIds);
    document.querySelector<HTMLElement>("header.bar button")?.focus();
    await b.hand.key("x", { metaKey: true });
    check(`Cmd+X with the focus on a button above the board cuts nothing: ${what} is still there`, picture(b) === before);
  }

  const tries: Record<string, (b: Bench, p: Spot) => Promise<unknown>> = {
    "Cmd+Shift+G": ({ hand }) => hand.key("g", { metaKey: true, shiftKey: true }),
    "Shift+H": ({ hand }) => hand.key("H", { shiftKey: true }),
    "Shift+V": ({ hand }) => hand.key("V", { shiftKey: true }),
    "Cmd+Shift+L": ({ hand }) => hand.key("l", { metaKey: true, shiftKey: true }),
    "a double click, then a drag": async ({ hand }, p) => {
      await hand.doubleClick(p);
      // By its icon: the name field lies over the rest, and a press beside that ends it.
      await hand.drag(moved(p, 0, -30), moved(p, 60, 60));
    },
  };
  for (const [what, trying] of Object.entries(tries)) {
    const b = await open(stored(pair()));
    const { step, back } = stepping(b, check);
    const p = middle(bodyOf(b, "p"));
    await b.hand.click(p);
    await step(what, () => trying(b, p));
    const body = bodyOf(b, "p");
    check(`${what}: the piece can still be moved as a whole`, !live(b).some((e) => e.locked));
    await step(`${what}: drag it`, () => b.hand.drag(middle(body), moved(middle(body), 20, 130)));
    const now = bodyOf(b, "p");
    check(`${what}: it moved by ${now.x - body.x} and ${now.y - body.y}`, now.y === body.y + 130);
    await back("undo", "the drag");
  }

  {
    const b = await open(stored(pair()));
    const { step } = stepping(b, check);
    const body = bodyOf(b, "p");
    await b.hand.click(middle(body));
    let handle: Spot | null = null;
    // Excalidraw's handles lie a little outside the corners.
    for (let off = 0; off <= 16 && !handle; off += 2) {
      const at: Spot = [body.x + body.width + off, body.y + body.height + off];
      if (/resize/.test(await b.hand.hover(at))) handle = at;
    }
    check(`a resize handle ${handle ? "was found" : "is nowhere"}`, true);
    const corner: Spot = handle ?? [body.x + body.width + 6, body.y + body.height + 6];
    let sizes = "";
    await step("drag a resize handle", () =>
      b.hand.drag(corner, moved(corner, 90, 90), {}, () => {
        sizes = live(b).filter((e) => bobOf(e)?.owner === "p" && e.type !== "text").map((e) => `${Math.round(e.width)} by ${Math.round(e.height)}`).join(", ");
      }),
    );
    check(`while it is dragged, icon and body are ${sizes}`, sizes === `${PIECE.icon} by ${PIECE.icon}, ${Math.round(body.width)} by ${Math.round(body.height)}`);
  }

  {
    const b = await open(stored(pair()));
    const { step, back } = stepping(b, check);
    const p = middle(bodyOf(b, "p"));
    await step("Cmd+click", () => b.hand.click(p, { metaKey: true }));
    const chosen = Object.keys(b.editor.getAppState().selectedElementIds).sort().join();
    check(`Cmd+click selects the whole piece: ${chosen}`, chosen === "p-body,p-caption,p-icon");
    await step("Delete", () => b.hand.key("Delete"));
    check("the whole piece is gone", bodies(b).length === 1);
    await back("undo", "it");
    check("the whole piece is back, and its arrow", bodies(b).length === 2 && joined(b, arrows(b)[0]));
  }
};

const drawArrows: Scenario = async ({ open, check }) => {
  const b = await open(stored(apart()));
  const { step, back } = stepping(b, check);
  const by = (id: string) => live(b).find((e) => e.id === id)!;
  const draw = async (from: Spot, to: Spot) => {
    await tool(b, "a");
    await b.hand.drag(from, to);
  };
  /** How far down the side of the icon both ends of each arrow are. */
  const shares = () => arrows(b).map((e) => (["start", "end"] as const).map((end) => ((tip(e, end).y - bodyOf(b, end === "start" ? "p" : "q").y) / PIECE.icon).toFixed(2)).join());

  await step("draw from a caption to an icon", () => draw(middle(by("p-caption")), middle(by("q-icon"))));
  check(`it is attached to both bodies: ${ends(arrows(b)[0]).join(", ")}`, ends(arrows(b)[0]).join() === "p-body,q-body");
  check(`it ends at the middle of the icons, on the sides that face each other: ${shares()[0]}`, joined(b, arrows(b)[0]) && shares()[0] === "0.50,0.50");
  await step("draw a second one", () => draw(middle(by("p-caption")), middle(by("q-icon"))));
  check(`it has a lane of its own: ${shares()[1]}`, joined(b, arrows(b)[1]) && shares()[1] === "0.30,0.30");
  const q = middle(by("q-body"));
  await step("drag a piece", () => b.hand.drag(q, moved(q, 20, 140)));
  check("both arrows follow", arrows(b).length === 2 && arrows(b).every((e) => joined(b, e)));
  await back("undo", "the drag");
  await back("undo", "the second arrow");
  check("one arrow is left, and it is attached", arrows(b).length === 1 && joined(b, arrows(b)[0]));
  await back("undo", "the first arrow");
  check("no arrow is left", arrows(b).length === 0);
  await back("redo", "the first arrow");
  check("it is attached again", joined(b, arrows(b)[0]));

  const p = middle(by("p-body"));
  await step("draw to nothing", () => draw(p, moved(p, 30, 260)));
  check(`its end is free: ${ends(arrows(b)[1]).join(", ")}`, arrows(b).length === 2 && ends(arrows(b)[1]).join() === "p-body,");
  // Excalidraw's keys do nothing while an arrow is being drawn. Its toolbar and BOB's own buttons do.
  const chosen: Record<string, () => void> = {
    "choose the selection tool": () => document.querySelector<HTMLElement>('[data-testid="toolbar-selection"]')?.click(),
    "place a piece": () => b.bob.place({ piece: "worker" }, b.hand.onScreen(moved(q, 0, 260))),
  };
  for (const [what, choose] of Object.entries(chosen)) {
    const before = picture(b);
    await tool(b, "a");
    await b.hand.click(p);
    check(`a click starts an arrow: ${arrows(b).length}`, arrows(b).length === 3 && b.editor.getAppState().multiElement !== null);
    await step(`then ${what}`, choose);
    const { multiElement } = b.editor.getAppState();
    check(`the started arrow is gone: ${arrows(b).length}, ${multiElement ? "still drawing" : "nothing is being drawn"}`, arrows(b).length === 2 && !multiElement);
    if (what !== "place a piece") continue;
    await back("undo", "the placing");
    check("the board is as it was", picture(b) === before);
    await back("redo", "the placing");
    check(`the piece is back, and no third arrow: ${arrows(b).length}`, arrows(b).length === 2 && bodies(b).length === 3);
  }
};

/** What the learner writes on the canvas looks like what BOB writes there. */
const lettering: Scenario = async ({ open, check }) => {
  const look = ({ fontFamily, fontSize }: El & { fontFamily?: number }) => `family ${fontFamily}, ${fontSize} px`;
  const written = (b: Bench, text: string) => live(b).find((e) => e.text === text);
  for (const [board, scene] of [["a new board", ""], ["one that is opened again", stored(apart())]] as const) {
    const b = await open(scene);
    if (!scene) for (const x of [300, 620]) {
      b.bob.place({ piece: "cache" }, b.hand.onScreen([x, 200]));
      await b.hand.quiet();
    }
    await b.hand.quiet();
    await tool(b, "a");
    const [p, q] = [{ ...bodies(b)[0]! }, { ...bodies(b)[1]! }];
    await b.hand.drag(middle(p), middle(q));
    /** Under the first piece, beside everything. */
    const [x, y] = [p.x + 20, p.y + p.height];
    await b.hand.doubleClick(middleOfLine(arrows(b)[0]!));
    await b.hand.type("takes");
    await b.hand.key("Escape");
    check(`${board}: words on an arrow are in ${look(written(b, "takes")!)}`, look(written(b, "takes")!) === `family ${PIECE.family}, 16 px`);
    await tool(b, "t");
    await b.hand.click([x, y + 100]);
    await b.hand.type("Beside it");
    await b.hand.key("Escape");
    check(`${board}: a text of its own is in ${look(written(b, "Beside it")!)}`, look(written(b, "Beside it")!) === `family ${PIECE.family}, 16 px`);
    // As the style panel sets them.
    b.editor.updateScene({ appState: { currentItemFontFamily: 5, currentItemFontSize: 28 } });
    await tool(b, "t");
    await b.hand.click([x, y + 160]);
    await b.hand.type("Louder");
    await b.hand.key("Escape");
    b.bob.look("light");
    await b.hand.quiet();
    await tool(b, "t");
    await b.hand.click([x + 260, y + 160]);
    await b.hand.type("Louder still");
    await b.hand.key("Escape");
    check(`${board}: the learner's own choice holds: ${["Louder", "Louder still"].map((text) => look(written(b, text)!)).join("; ")}`, ["Louder", "Louder still"].every((text) => look(written(b, text)!) === "family 5, 28 px"));
  }
};

const icons: Scenario = async ({ open, check }) => {
  const b = await open("");
  const { step } = stepping(b, check);
  const placing = async (part: string, at: Spot | null) => {
    const before = b.changes();
    await step(`place "${part}"`, () => b.bob.place({ piece: part }, at && b.hand.onScreen(at)));
    check(`it is one change: ${b.changes() - before}`, b.changes() - before === 1);
    check(`no picture is saved with the board: ${b.snapshot().files.length}`, b.snapshot().files.length === 0);
    const icon = live(b).filter((e) => e.type === "image").at(-1);
    check(`the canvas has its icon: ${icon?.fileId}`, Object.hasOwn(b.editor.getFiles(), icon?.fileId ?? ""));
  };
  await placing("aws-sqs", [400, 260]);
  await placing("aws-sqs", [600, 260]);
  await placing("redis", null);
  const before = b.changes();
  await step("an icon arrives by itself", () => b.editor.addFiles([iconFile("icon-database")] as Parameters<Editor["addFiles"]>[0]));
  check(`that is no change to save: ${b.changes() - before}`, b.changes() === before && Object.hasOwn(b.editor.getFiles(), "icon-database"));

  // As the library gives the board back: without a picture.
  const again = await open(b.snapshot().scene);
  const images = live(again).filter((e) => e.type === "image");
  const held = again.editor.getFiles();
  check(`opened again: ${images.length} icons, all there`, images.length === 3 && images.every((e) => Object.hasOwn(held, e.fileId ?? "")));
  check(`opened again: nothing to save, and ${again.wrong().join("; ") || "whole"}`, again.changes() === 0 && again.wrong().length === 0);
};

/** A spot that shows, on a group and on nothing that lies in it: a press on an inner group would take that one alone. */
function ownGround(b: Bench, group: El): Spot {
  const { scrollX, scrollY, width, height, zoom } = b.editor.getAppState();
  const others = live(b).filter((e) => e.id !== group.id);
  // Clear of Excalidraw's own buttons, above and below.
  const [left, top] = [Math.max(group.x, 20 - scrollX), Math.max(group.y, 90 - scrollY)];
  const right = Math.min(group.x + group.width, width / zoom.value - scrollX - 20);
  const bottom = Math.min(group.y + group.height, height / zoom.value - scrollY - 90);
  for (let y = top + 8; y < bottom - 8; y += 4) {
    for (let x = left + 8; x < right - 8; x += 4) {
      const isFree = others.every((e) => x < e.x - 6 || x > e.x + e.width + 6 || y < e.y - 6 || y > e.y + e.height + 6);
      if (isFree) return [x, y];
    }
  }
  throw new Error("Nothing of the group's own ground shows.");
}

const groups: Scenario = async ({ open, check }) => {
  for (const [board, far] of [["URL shortener", 40], ["80 pieces", 60], ["Two nested groups", 30]] as const) {
    const b = await open(BOARDS[board]!());
    const { step, back } = stepping(b, check);
    const [outer] = live(b);
    if (!outer) throw new Error("There is no group.");
    const before = new Map(all(b).map((e) => [e.id, [e.x, e.y]]));
    const at = ownGround(b, outer);
    let slowest = 0;
    await step(`${board}: drag the outer group`, async () => {
      let last = performance.now();
      const stop = b.editor.onChange(() => {
        const now = performance.now();
        slowest = Math.max(slowest, now - last);
        last = now;
      });
      await b.hand.drag(at, moved(at, far, far));
      stop();
    });
    const left = live(b).filter((e) => Math.abs(e.x - before.get(e.id)![0]! - far) > 0.01 || Math.abs(e.y - before.get(e.id)![1]! - far) > 0.01);
    check(`${board}: all ${live(b).length} elements moved with it, but for ${left.length}. The longest wait between two reports was ${Math.round(slowest)} ms`, left.length === 0);
    check(`${board}: every arrow is still attached`, arrows(b).every((e) => joined(b, e)));
    await back("undo", `the drag of ${board}`);
  }
};

/** A curved arrow over three points, turned by ten degrees. Its ends show beside the two pieces; its own points, without the turn, start inside the first. */
function turned(): Skeleton[] {
  const angle = (10 * Math.PI) / 180;
  const [from, over, to] = [[77, 36], [208, -76], [339, 36]] as const;
  const [cx, cy] = [208, -20];
  const back = ([x, y]: Spot): Spot => {
    const [dx, dy] = [x - cx, y - cy];
    return [cx + dx * Math.cos(angle) + dy * Math.sin(angle), cy - dx * Math.sin(angle) + dy * Math.cos(angle)];
  };
  const points = [from, over, to].map(back);
  const [x, y] = points[0]!;
  const span = (axis: 0 | 1) => Math.max(...points.map((p) => p[axis])) - Math.min(...points.map((p) => p[axis]));
  const [p, q] = [piece("p", "cache", "Cache", 0, 0), piece("q", "queue", "Queue", 320, 0)];
  const curved: Skeleton = {
    ...arrow("a", p, q),
    x,
    y,
    width: span(0),
    height: span(1),
    points: points.map((each) => [each[0] - x, each[1] - y]),
    elbowed: false,
    roundness: { type: 2 },
    angle,
  };
  return [...p, ...q, curved];
}

/** What BOB puts right, it puts right at once: two rules that disagree would go on until the brake stops them. */
const settles: Scenario = async ({ open, check }) => {
  let b = await open(stored(nested()));
  const { step, back } = stepping(b, check);
  const tags = () => live(b).filter((e) => roleOf(e) === "tag").map((e) => `${Math.round(e.width)} by ${e.height}`).join(", ");
  const most = (what: string, before: number, allowed: number) =>
    check(`${what}: ${b.corrections() - before} corrections, tags ${tags()}`, b.corrections() - before <= allowed);
  most("a board with two groups opens", 0, 1);

  let before = b.corrections();
  await step("rename a group from code", () => b.bob.change("inner", { label: "Private subnet, first zone" }));
  most("renamed", before, 1);
  check("its title says so", live(b).some((e) => roleOf(e) === "title" && e.text === "Private subnet, first zone"));
  for (const which of ["undo", "redo"] as const) {
    before = b.corrections();
    await back(which, "the new name");
    most(which, before, 1);
  }

  before = b.corrections();
  const placed = make(group("new", "zone", "Zone", 0, 600, 0, 320, 200));
  await step("put a group on the board", () => b.editor.updateScene({ elements: [...b.editor.getSceneElementsIncludingDeleted(), ...placed], captureUpdate: "IMMEDIATELY" }));
  most("put there", before, 1);
  for (const which of ["undo", "redo"] as const) {
    before = b.corrections();
    await back(which, "the group");
    most(which, before, 1);
  }

  b = await open(b.snapshot().scene);
  most("the saved board opens again", 0, 0);
  check(`nothing to save, and ${b.wrong().join("; ") || "whole"}`, b.changes() === 0 && b.wrong().length === 0);

  const drawn = make(turned()).find((e) => e.id === "a") as El;
  b = await open(stored(turned()));
  const shape = (e: El | undefined) => JSON.stringify([e?.x, e?.y, e?.angle, e?.points]);
  check(`a turned arrow stays as it was drawn: ${b.corrections()} corrections, ${b.wrong().join("; ") || "whole"}`, shape(arrows(b)[0]) === shape(drawn));
  check(`it is attached at both ends: ${ends(arrows(b)[0]).join(", ")}`, ends(arrows(b)[0]).join() === "p-body,q-body");
};

/** BOB asks before a group goes with what it holds. */
const erasing: Scenario = async ({ open, check }) => {
  const b = await open(stored(nested()));
  const { step, back } = stepping(b, check);
  const whole = picture(b);
  const outer: Spot = [30, 300];
  const inner: Spot = [80, 270];
  const there = () => ["outer", "inner", "p"].filter((owner) => live(b).some((e) => bobOf(e)?.owner === owner)).join(", ");
  const asks = async (at: Spot, owner: string, holds: number) => {
    await b.hand.click(at);
    const { selected } = b.bob.view();
    check(`a press on "${owner}" selects it: ${selected.what}`, selected.what === "group" && selected.owner === owner && selected.holds === holds);
    const before = there();
    await step(`Delete on "${owner}"`, () => b.hand.key("Delete"));
    const { ask } = b.bob.view();
    check(`BOB asks about "${ask?.owner}" with ${ask?.holds} things in it, and erases nothing`, ask?.owner === owner && ask.holds === holds && there() === before);
  };

  await asks(outer, "outer", 2);
  await step("cancel", () => b.bob.answer("cancel"));
  check("nothing has changed, and BOB asks no more", picture(b) === whole && b.bob.view().ask === null);

  await asks(outer, "outer", 2);
  await step("only the group", () => b.bob.answer("group"));
  check(`what it held is left: ${there()}`, there() === "inner, p" && b.bob.view().ask === null);
  await back("undo", "it");
  check("the board is as it was", picture(b) === whole);

  await asks(outer, "outer", 2);
  await step("everything", () => b.bob.answer("everything"));
  check(`nothing is left: ${live(b).length}`, live(b).length === 0);
  await back("undo", "it");
  check("the board is as it was", picture(b) === whole);

  await asks(inner, "inner", 1);
  await step("redo while BOB asks", b.hand.redo);
  check(`the group is gone, and so is the question: ${b.bob.view().ask?.owner ?? "none"}`, live(b).length === 0 && b.bob.view().ask === null);
  await back("undo", "it");

  await step("Delete on the piece", async () => {
    await b.hand.click([168, 182]);
    await b.hand.key("Delete");
  });
  check(`it goes without a question: ${there()}`, there() === "outer, inner" && b.bob.view().ask === null);

  await step("place a worker outside", () => b.bob.place({ piece: "worker" }, b.hand.onScreen([640, 170])));
  const [placed] = bodies(b);
  if (!placed) throw new Error("Nothing was placed.");
  const worker = { ...placed };
  await step("drag it into the inner group", () => b.hand.drag(middle(worker), [330, 180]));
  await asks(inner, "inner", 1);
  await back("undo", "the drag while BOB asks");
  check(`the worker is outside again, and BOB asks no more: ${b.bob.view().ask?.owner ?? "none"}`, bodies(b)[0]?.x === worker.x && b.bob.view().ask === null);
  await step("an answer that comes too late", () => b.bob.answer("everything"));
  check(`it erases nothing: ${there()}`, there() === "outer, inner" && bodies(b).length === 1);
};

/** Two groups with a piece in each, a piece outside and a box. */
const mixed = (): Skeleton[] => [
  ...group("first", "plain", "First", 0, 0, 0, 300, 240),
  ...group("second", "plain", "Second", 0, 480, 0, 300, 240),
  ...piece("p", "cache", "Cache", 60, 80),
  ...piece("q", "queue", "Queue", 540, 80),
  ...piece("r", "worker", "Worker", 340, 270),
  box("box", 100, 290),
];
/** The pieces, groups and boxes that are selected, each by its name, and whether each is selected whole. */
function selected(b: Bench): string {
  const { selectedElementIds } = b.editor.getAppState();
  const things = new Map<string, boolean[]>();
  for (const e of live(b)) {
    const name = bobOf(e)?.owner ?? e.id;
    things.set(name, [...(things.get(name) ?? []), e.id in selectedElementIds]);
  }
  return [...things].filter(([, parts]) => parts.some(Boolean)).map(([name, parts]) => (parts.every(Boolean) ? name : `half of ${name}`)).sort().join(", ") || "nothing";
}

/** Several things selected, a group among them, go together, by whichever of them they are dragged. */
const together: Scenario = async ({ open, check }) => {
  const everything = "box, first, p, q, r, second";
  const ways: Record<string, (b: Bench) => Promise<unknown>> = {
    "Cmd+A": ({ hand }) => hand.key("a", { metaKey: true }),
    "a box drawn around all": ({ hand }) => hand.drag([-30, -30], [810, 400]),
    "a click and three with Shift": async ({ hand }) => {
      await hand.click([270, 200]);
      for (const at of [[510, 220], [388, 322], [101, 320]] as const) await hand.click(at, { shiftKey: true });
    },
  };
  const by: Record<string, Spot> = { "the piece outside": [388, 322], "the box": [101, 320], "a group": [270, 200], "the other group": [510, 220], "a piece in a group": [108, 132] };
  const places = (b: Bench) => new Map(live(b).map((e) => [e.id, [e.x, e.y] as const]));
  const byHowMuch = (b: Bench, before: ReturnType<typeof places>) =>
    [...new Set(live(b).map((e) => [Math.round(e.x - before.get(e.id)![0]), Math.round(e.y - before.get(e.id)![1])].join()))].join(" and ");

  for (const [way, choose] of Object.entries(ways)) {
    for (const [what, at] of Object.entries(by)) {
      const b = await open(stored(mixed()));
      const { step, back } = stepping(b, check);
      const name = `${way}, by ${what}`;
      await choose(b);
      check(`${way}: ${selected(b)}`, selected(b) === everything);
      const [was, before] = [picture(b), places(b)];
      await step(`${name}: drag`, () => b.hand.drag(at, moved(at, 20, 30)));
      check(`${name}: everything has moved by ${byHowMuch(b, before)}`, byHowMuch(b, before) === "20,30");
      check(`${name}: and is still selected: ${selected(b)}`, selected(b) === everything);
      await back("undo", `${name}, the drag`);
      check(`${name}: one undo takes all back`, picture(b) === was);
    }
  }

  // One group with everything in it. Chosen as a whole it goes as a whole, though the same is selected after a press on it.
  const boards = { "URL shortener": [BOARDS["URL shortener"]!(), [376, 144]], "Two nested groups": [stored(nested()), [168, 182]] } as const;
  for (const [board, [scene, piece]] of Object.entries(boards)) {
    const every: Record<string, (b: Bench) => Promise<unknown>> = {
      "Cmd+A": ({ hand }) => hand.key("a", { metaKey: true }),
      "a click on the group, then Cmd+A": async (b) => {
        await b.hand.click(ownGround(b, live(b)[0]!));
        await b.hand.key("a", { metaKey: true });
      },
      ...(board === "Two nested groups" && { "a box drawn around all": ({ hand }: Bench) => hand.drag([-30, -30], [550, 370]) }),
    };
    for (const [way, choose] of Object.entries(every)) {
      const b = await open(scene);
      const { step } = stepping(b, check);
      await choose(b);
      for (const again of ["", ", and again"]) {
        const before = places(b);
        const at = again ? moved(piece, 20, 30) : piece;
        await step(`${board}, ${way}: drag by a piece${again}`, () => b.hand.drag(at, moved(at, 20, 30)));
        check(`all ${live(b).length} elements have moved by ${byHowMuch(b, before)}`, byHowMuch(b, before) === "20,30");
      }
      await b.hand.click(ownGround(b, live(b)[0]!));
      const before = places(b);
      const at = moved(piece, 40, 60);
      await step("after a click on the group, drag the piece", () => b.hand.drag(at, moved(at, 10, 10)));
      const went = new Set(live(b).filter((e) => e.type !== "arrow" && !e.containerId && e.x !== before.get(e.id)![0]).map((e) => bobOf(e)?.owner));
      check(`only the piece moves: ${[...went].join(", ")}`, went.size === 1);
    }
  }

  let b = await open(stored(mixed()));
  let { step } = stepping(b, check);
  const [was, count] = [places(b), live(b).length];
  await b.hand.key("a", { metaKey: true });
  await step("drag a copy of all, by the piece outside", () => b.hand.drag([388, 322], [408, 352], { altKey: true }));
  const stay = [...was].filter(([, [x, y]]) => live(b).some((e) => e.x === x && e.y === y)).length;
  check(`${live(b).length} elements in place of ${count}, and ${stay} where they were`, live(b).length === 2 * count && stay === count);

  // A press without a drag still chooses one of many, as in any drawing.
  for (const [at, wanted] of [[by["the piece outside"]!, "r"], [by["a group"]!, "first, p"], [by["a piece in a group"]!, "p"]] as const) {
    b = await open(stored(mixed()));
    await b.hand.key("a", { metaKey: true });
    await b.hand.click(at);
    check(`a click among all that is selected leaves ${selected(b)}`, selected(b) === wanted);
  }

  // A group that was moved stays selected with what it holds. The next press on a piece in it means the piece.
  b = await open(stored(mixed()));
  ({ step } = stepping(b, check));
  await b.hand.click([270, 200]);
  const before = places(b);
  await step("one group selected: drag the piece in it", () => b.hand.drag(by["a piece in a group"]!, [128, 162]));
  const went = live(b).filter((e) => e.x !== before.get(e.id)![0]).map((e) => bobOf(e)?.owner ?? e.id);
  check(`only the piece moves: ${[...new Set(went)].join(", ")}`, new Set(went).size === 1 && went[0] === "p");
};

/** What presses on a group select. It never stays selected without what it holds, or Delete would not ask. */
const presses: Scenario = async ({ open, check }) => {
  const [first, second, inFirst]: [Spot, Spot, Spot] = [[270, 200], [510, 220], [108, 132]];
  const shift = { shiftKey: true };
  let b = await open(stored(mixed()));
  const is = (what: string, wanted: string) => check(`${what}: ${selected(b)}`, selected(b) === wanted);

  await b.hand.click(first);
  await b.hand.click(second, shift);
  is("a click on a group, Shift and a click on another", "first, p, q, second");
  await b.hand.click(second, shift);
  is("the same again takes the second out, with what it holds", "first, p");
  await b.hand.click(first, shift);
  is("and the first", "nothing");
  await b.hand.click(inFirst);
  await b.hand.click(first, shift);
  is("a click on a piece, Shift and a click on its group", "first, p");
  await b.hand.click(first, shift);
  is("the group goes with what it holds", "nothing");
  await b.hand.key("a", { metaKey: true });
  await b.hand.click(first, shift);
  is("all but the first group", "box, q, r, second");
  await b.hand.click(inFirst, shift);
  is("and its piece comes back alone", "box, p, q, r, second");
  await b.hand.click([510, 220], shift);
  // Shift keeps a drag to one direction.
  const { x } = bodyOf(b, "p");
  await b.hand.drag(first, moved(first, 30, 5), shift);
  check(`Shift and a drag on a group moves it with what it holds: ${selected(b)}`, Math.abs(bodyOf(b, "p").x - x - 30) < 0.001);

  b = await open(stored(mixed()));
  const { step } = stepping(b, check);
  const isEditing = () => b.editor.getAppState().editingGroupId !== null || document.querySelector("textarea.excalidraw-wysiwyg") !== null;
  await step("a double click on a group", () => b.hand.doubleClick(first));
  is("it is selected with what it holds", "first, p");
  check("Excalidraw edits nothing", !isEditing());
  const before = new Map(live(b).map((e) => [e.id, e.x]));
  await step("an arrow key in the name field, which is open now", () => b.hand.key("ArrowRight"));
  check("moves nothing", nameField() !== null && live(b).every((e) => e.x === before.get(e.id)));
  await b.hand.key("Escape");
  await step("an arrow key", () => b.hand.key("ArrowRight"));
  check("moves the piece in it too", live(b).every((e) => (e.x !== before.get(e.id)) === ["first", "p"].includes(bobOf(e)?.owner ?? "")));
  await b.hand.key("Delete");
  check(`Delete asks: ${b.bob.view().ask?.owner} with ${b.bob.view().ask?.holds} in it`, b.bob.view().ask?.owner === "first" && live(b).some((e) => e.id === "first-group"));
  b.bob.answer("cancel");
  await step("a double click on a piece", () => b.hand.doubleClick([388, 322]));
  is("the whole piece is selected", "r");
  check("Excalidraw edits nothing", !isEditing());
  await b.hand.doubleClick([140, 320]);
  check("a double click on a box still writes in it", isEditing());
  await b.hand.key("Escape");
};

/** A photo. In this size it has some megabytes, and takes a while to read. */
async function photo(width = 3000, height = 2000): Promise<File> {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [width, height];
  const pen = canvas.getContext("2d")!;
  const noise = pen.createImageData(canvas.width, canvas.height);
  let seed = 1;
  for (let i = 0; i < noise.data.length; i += 4) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    noise.data.set([seed & 255, (seed >> 8) & 255, (seed >> 16) & 255, 255], i);
  }
  pen.putImageData(noise, 0, 0);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
  return new File([blob!], "photo.jpg", { type: "image/jpeg" });
}

/** Excalidraw reads a pasted picture in its own time. It must arrive, whatever is done to the board meanwhile. */
const pictures: Scenario = async ({ open, check }) => {
  const file = await photo();
  const { warn } = console;
  const said: string[] = [];
  console.warn = (...words: unknown[]) => said.push(words.map(String).join(" "));
  type Shown = El & { fileId?: string | null };
  const drawn = (b: Bench) => live(b).filter((e): e is Shown => e.type === "image" && !bobOf(e));
  const about = (e: Shown | undefined) => (e ? `${e.fileId ? "a picture" : "an empty frame"} of ${Math.round(e.width)} by ${Math.round(e.height)}` : "no picture");
  /** Read, and in the shape of the photo. The frame that stands for it is a square. */
  const isThere = (e: Shown | undefined) => Boolean(e?.fileId) && Math.abs(e!.width / e!.height - 1.5) < 0.01;
  // Excalidraw's own keys for it do nothing on a Mac: they also mean "Send backward", and it then does neither.
  const toBack = () => {
    const found = document.querySelector<HTMLButtonElement>('.selected-shape-actions button[title^="Send to back"]');
    if (!found) throw new Error("There is no button to send something to the back.");
    found.click();
  };
  const outer = (b: Bench) => b.bob.place({ group: "vpc" }, b.hand.onScreen([360, 200]));
  const tries: Record<string, (b: Bench) => unknown> = {
    "nothing else": () => undefined,
    "Send to back": () => toBack(),
    "a group placed": outer,
    "a piece placed": (b) => b.bob.place({ piece: "worker" }, b.hand.onScreen([640, 330])),
    "a new name": (b) => b.bob.change("p", { label: "Sessions" }),
    "all of it at once": async (b) => {
      toBack();
      outer(b);
      b.bob.change("p", { label: "Sessions" });
      await b.hand.key("ArrowRight");
    },
    // Alone it would be Excalidraw that erases it, for which the paste and Delete are one step then: undo brings nothing back.
    "erased with a piece, and undone": async (b) => {
      await b.hand.click([108, 132], { shiftKey: true });
      await b.hand.key("Delete");
      check("it is erased", drawn(b).length === 0);
      await b.hand.undo();
    },
    "Erase everything, and undone": async (b) => {
      await eraseEverything(b);
      check("it is erased", drawn(b).length === 0);
      await b.hand.undo();
    },
  };
  try {
    for (const [what, act] of Object.entries(tries)) {
      const b = await open(stored([...group("g", "plain", "Services", 0, 0, 0, 300, 240), ...piece("p", "cache", "Cache", 60, 80)]));
      const { step } = stepping(b, check);
      const name = `a picture, then ${what}`;
      said.length = 0;
      await b.hand.pasteFile([480, 180], file);
      const corrections = b.corrections();
      const early = !drawn(b)[0]?.fileId;
      await act(b);
      const stillEarly = drawn(b).every((e) => !e.fileId);
      check(`${name}: Excalidraw was still reading it`, early && (stillEarly || what.includes("undone") || what === "all of it at once"));
      for (let n = 0; n < 400 && !isThere(drawn(b)[0]); n++) await b.hand.quiet(10);
      await b.hand.quiet();
      check(`${name}: ${drawn(b).length} there, ${about(drawn(b)[0])}`, drawn(b).length === 1 && isThere(drawn(b)[0]));
      check(`${name}: it is saved`, b.snapshot().files.length === 1);
      check(`${name}: ${b.wrong().join("; ") || "whole"}, after ${b.corrections() - corrections} corrections`, b.wrong().length === 0 && b.corrections() - corrections <= 6);
      check(`${name}: the brake said nothing: ${said.join(" / ") || "right"}`, said.length === 0);

      // Undo must not take the picture out of its frame again.
      await step(`${name}: a second piece`, () => b.bob.place({ piece: "queue" }, b.hand.onScreen([640, 60])));
      const last = picture(b);
      const half: string[] = [];
      let n = 0;
      for (; drawn(b).length && !button("undo").disabled && n < 20; n++) {
        await b.hand.undo();
        if (drawn(b).length && !isThere(drawn(b)[0])) half.push(`after ${n + 1}, ${about(drawn(b)[0])}`);
      }
      check(`${name}: ${n} undos take the picture away, and until then it is whole: ${half.join(", ") || "yes"}`, drawn(b).length === 0 && half.length === 0);
      while (!button("redo").disabled) await b.hand.redo();
      check(`${name}: redone, there is ${about(drawn(b)[0])}`, isThere(drawn(b)[0]));
      check(`${name}: and it is the same drawing`, picture(b) === last);
    }

    // One that was never read, on a board that opens again: the rules work as on any other.
    const scene = JSON.parse(stored([...group("g", "plain", "Services", 0, 0, 0, 300, 240), ...piece("p", "cache", "Cache", 60, 80), box("lost", 420, 100)])) as { elements: Shown[] };
    const lost = scene.elements.find((e) => e.id === "lost")!;
    Object.assign(lost, { type: "image", fileId: null, status: "pending", scale: [1, 1], crop: null });
    const b = await open(JSON.stringify(scene));
    const { step, back } = stepping(b, check);
    check(`a board with ${about(drawn(b)[0])} opens: ${b.wrong().join("; ") || "whole"}`, !drawn(b)[0]?.fileId && b.wrong().length === 0 && b.changes() === 0);
    await spoil(b);
    check(`the rules are at work: ${b.wrong().join("; ") || "whole"}`, b.wrong().length === 0);
    await step("send the frame to the back", async () => {
      await b.hand.click([420, 130]);
      toBack();
    });
    const was = picture(b);
    await step("move it with an arrow key", () => b.hand.key("ArrowRight"));
    await back("undo", "the move");
    check("it is where it was", picture(b) === was);
    await step("and erase it", () => b.hand.key("Delete"));
    check("it is gone", drawn(b).length === 0);
    await back("undo", "that");
    check("it is back", picture(b) === was);

    // Excalidraw marks a picture that it cannot show. That is no step of the learner's, and an arrow key makes none of it.
    b.bob.place({ piece: "worker" }, b.hand.onScreen([640, 330]));
    await b.hand.quiet();
    await b.hand.undo();
    await b.hand.click([700, 30]);
    b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => (e.id === "lost" ? newElementWith(e, { status: "error" } as never) : e)) });
    await b.hand.quiet();
    check(`nothing is selected: ${selected(b)}`, selected(b) === "nothing");
    await b.hand.key("ArrowRight");
    check("an arrow key with nothing selected leaves the redo there", !button("redo").disabled);
    await b.hand.redo();
    check("and it brings the worker back", bodies(b).length === 2);
  } finally {
    console.warn = warn;
  }
};

/** When whatever BOB puts right is wrong again at once, it gives up after five times, and the window does not freeze. */
/** What the learner is told in Excalidraw's own message, each time that it is shown. */
function toasts({ editor }: Bench): string[] {
  const shown: string[] = [];
  const { setToast } = editor;
  editor.setToast = (toast) => {
    if (toast) shown.push(String(toast.message));
    setToast(toast);
  };
  return shown;
}
/** Whether that says that the learner can go on, in words that do not come from the program. */
const isPlain = (told: string | undefined) => /drawing and saving still work/i.test(told ?? "") && !/rule|error|correct|brake|exception/i.test(told ?? "");

const brake: Scenario = async ({ open, check }) => {
  const b = await open(stored(apart()));
  const told = toasts(b);
  const { updateScene } = b.editor;
  let spoils = true;
  // As if another rule wanted the icon elsewhere.
  b.editor.updateScene = (now) => {
    const elements = spoils ? now.elements?.map((e) => (e.id === "p-icon" ? { ...e, x: e.x + 5, version: e.version + 1 } : e)) : now.elements;
    updateScene({ ...now, ...(elements && { elements }) });
  };
  const said: unknown[] = [];
  const { warn } = console;
  console.warn = (...words: unknown[]) => said.push(words[0]);
  try {
    const before = b.corrections();
    b.bob.change("p", { label: "Sessions" });
    await b.hand.quiet();
    check(`BOB tried ${b.corrections() - before} times, and said so ${said.length} time`, b.corrections() - before === 5 && said.length === 1);
    check(`the drawing is left as it is: ${b.wrong().length} wrong`, b.wrong().length > 0);
    check(`the learner is told so once: ${told.join(" | ") || "nothing"}`, told.length === 1 && isPlain(told[0]) && document.querySelector(".Toast__message")?.textContent === told[0]);
    for (const spot of [[700, 300], [720, 300]] as const) await b.hand.click(spot);
    check(`nor is the learner told again with every press, though BOB has tried again: ${told.length} time, BOB said so ${said.length} times`, told.length === 1 && said.length > 1);
    spoils = false;
    await b.hand.click([700, 300]);
    check(`after the next press it is put right: ${b.wrong().join("; ") || "whole"}`, b.wrong().length === 0);

    // A page that is kept busy is late, and at rest all the same.
    b.bob.change("p", { label: "Orders" });
    setTimeout(() => {
      for (const start = performance.now(); performance.now() - start < 5100; );
      b.bob.change("p", { label: "Sessions" });
    }, 20);
    const rest = await b.hand.quiet().then(() => "comes to rest", String);
    check(`with the page busy for five seconds the canvas ${rest}`, rest === "comes to rest" && (bobOf(bodyOf(b, "p")) as Body).label === "Sessions");

    // Seven faults with a rest after each, and no press or key between them: that is no row.
    said.length = 0;
    for (let n = 0; n < 7; n++) await spoil(b);
    check(`seven faults one after the other are all put right: ${b.wrong().join("; ") || "whole"}, and BOB said ${said.length} times that it stops`, b.wrong().length === 0 && said.length === 0);
    check(`nor was the learner told of a stop again: ${told.length} time in all`, told.length === 1);
  } finally {
    console.warn = warn;
  }
};

/** What a rule reads can be such that it throws. The board must stay on the screen, and what was drawn must still be saved. */
const throwing: Scenario = async ({ open, check }) => {
  const { warn } = console;
  const said: string[] = [];
  let armed = false;
  // Not enumerable, so that Excalidraw's own copies and the saved scene do not meet it.
  const customData = Object.defineProperty({}, "bob", {
    get() {
      if (armed) throw new Error("This rule throws.");
      return undefined;
    },
  });
  const odd = () => make([box("odd", 0, 240)]).map((e) => ({ ...e, customData }));
  // BOB tries again after each press and each key, and says so each time to who reads the console. The learner is told once.
  const tries: Record<string, { touches: number; act: (b: Bench) => unknown }> = {
    "a piece is placed": { touches: 1, act: (b) => b.bob.place({ piece: "worker" }, b.hand.onScreen([200, 220])) },
    "a box is drawn": {
      touches: 2,
      act: async (b) => {
        await tool(b, "r");
        await b.hand.drag([160, 200], [260, 280]);
      },
    },
  };
  console.warn = (...words: unknown[]) => said.push(words.join(" "));
  try {
    for (const [what, { touches, act }] of Object.entries(tries)) {
      const b = await open(stored(apart()));
      b.editor.updateScene({ elements: [...b.editor.getSceneElementsIncludingDeleted(), ...odd()], captureUpdate: "IMMEDIATELY" });
      await b.hand.quiet();
      const [had, changes] = [new Set(live(b).map((e) => e.id)), b.changes()];
      const told = toasts(b);
      const isThere = () => document.querySelector("canvas.interactive") !== null;
      said.length = 0;
      armed = true;
      try {
        await act(b);
        await b.hand.quiet();
      } catch (e) {
        check(`${what} while a rule throws: ${String(e)}`, false);
      }
      armed = false;
      const added = live(b).filter((e) => !had.has(e.id)).map((e) => e.id);
      const saved = new Set((JSON.parse(b.snapshot().scene) as { elements: El[] }).elements.map((e) => e.id));
      check(`${what} while a rule throws: the canvas ${isThere() ? "stays" : "is gone"}`, isThere());
      check(`${what}: ${added.length} new elements, and they are what is saved`, added.length > 0 && added.every((id) => saved.has(id)));
      // A box grows with every move of the pointer, and each of those is a change.
      const counted = b.changes() - changes;
      check(`${what}: changes to save: ${counted}`, what === "a piece is placed" ? counted === 1 : counted > 0);
      check(`${what}: ${touches} touches, and BOB said ${said.length} times: ${said[0] ?? "nothing"}`, said.length === touches);
      check(`${what}: the learner is told once: ${told.join(" | ") || "nothing"}`, told.length === 1 && told.every(isPlain));

      // The message can be closed, and does not come back while the rule still fails.
      const message = () => document.querySelector(".Toast__message")?.textContent ?? "";
      armed = true;
      const [warned, close] = [said.length, document.querySelector<HTMLElement>(".Toast .close")];
      check(`${what}: the message has a button to close it, and says ${message() || "nothing"}`, close !== null && isPlain(message()));
      if (close) await b.hand.push(close);
      check(`${what}: a press on that closes it for good, and does not wake the rules: ${message() || "no message"}, BOB tried ${said.length - warned} times`, message() === "" && told.length === 1 && said.length === warned);
      for (const spot of [[700, 330], [720, 330]] as const) await b.hand.click(spot);
      check(`${what}: nor does it come back with the next presses, with which BOB tries again: ${said.length - warned} times, ${told.length} told`, said.length > warned && told.length === 1 && message() === "");
      armed = false;
      await b.hand.click([700, 330]);
      check(`${what}: after the next press the rules work again: ${b.wrong().join("; ") || "whole"}`, b.wrong().length === 0);
      const p = middle(bodyOf(b, "p"));
      armed = true;
      await b.hand.click([720, 330]);
      await b.hand.click(p);
      armed = false;
      check(`${what}: they have worked, so the next failure is told again: ${told.length}`, told.length === 2 && isPlain(told[1]));
    }

    {
      // What fails is not the tidying, which works each time, but what shows beside the drawing: in a report only that asks `selectedOf`.
      const b = await open(stored(apart()));
      const inSelected = Object.defineProperty({}, "bob", {
        get() {
          if (armed && new Error().stack?.includes("selectedOf")) throw new Error("This rule throws.");
          return undefined;
        },
      });
      b.editor.updateScene({ elements: [...b.editor.getSceneElementsIncludingDeleted(), ...make([box("odd", 0, 240)]).map((e) => ({ ...e, customData: inSelected }))], captureUpdate: "IMMEDIATELY" });
      await b.hand.quiet();
      const told = toasts(b);
      said.length = 0;
      armed = true;
      // It meets the trap when the box is selected, and its line is what selects it.
      for (let n = 0; n < 3; n++) await b.hand.click([0, 262]);
      check(`a rule beside the drawing throws at every press: BOB said ${said.length} times, and the learner is told ${told.length} time`, said.length === 3 && told.length === 1);
      // With these the tidying looks at the whole drawing, finds nothing wrong, and only then the rest fails.
      for (const button of [".zoom-in-button", ".zoom-out-button"]) await b.hand.push(document.querySelector<HTMLElement>(button)!);
      check(`and at each change of the zoom: BOB said ${said.length} times, and the learner is told ${told.length} time`, said.length === 5 && told.length === 1);
      // That press begins with the box still selected. With the next one nothing is, and the rules work.
      await b.hand.click([700, 330]);
      const failed = said.length;
      await b.hand.click([720, 330]);
      check(`with nothing selected BOB has nothing more to say: ${said.length - failed}, and ${told.length} told`, said.length === failed && told.length === 1);
      await b.hand.click([0, 262]);
      armed = false;
      check(`so the next time is told again: ${told.length}`, told.length === 2);
    }

    // A press and a key ask the rules too. Excalidraw must hear the end of the press, and never do itself what BOB takes over.
    const b = await open(stored(nested()));
    b.editor.updateScene({ elements: [...b.editor.getSceneElementsIncludingDeleted(), ...make([box("odd", 560, 240)]).map((e) => ({ ...e, customData }))], captureUpdate: "IMMEDIATELY" });
    await b.hand.quiet();
    armed = true;
    await b.hand.click([30, 300]);
    armed = false;
    check(`a press while a rule throws: the button is ${b.editor.getAppState().cursorButton} afterwards`, b.editor.getAppState().cursorButton === "up");
    await b.hand.click([700, 330]);
    await b.hand.click([30, 300]);
    check(`the group is selected: ${selected(b)}`, selected(b) === "inner, outer, p");
    const there = live(b).length;
    const keys: [string, object][] = [["Delete", {}], ["Backspace", {}], ["x", { metaKey: true }]];
    for (const [key, held] of keys) {
      armed = true;
      await b.hand.key(key, held);
      armed = false;
      check(`${key} while a rule throws erases nothing: ${live(b).length} of ${there}`, live(b).length === there);
    }
    armed = true;
    await b.hand.cut();
    check(`a cut event while a rule throws erases nothing: ${live(b).length} of ${there}`, live(b).length === there);
    await b.hand.rightClick([30, 300]);
    armed = false;
    check(`a right click while a rule throws opens no menu, which would have Excalidraw's own Delete: ${rows().length} rows`, rows().length === 0);
    await b.hand.key("Delete");
    check(`with the next key the rules work again, and BOB asks about ${b.bob.view().ask?.owner}`, b.bob.view().ask?.owner === "outer");
    b.bob.answer("cancel");
    await b.hand.quiet();
    const lost: string[] = [];
    const hear = (e: ErrorEvent) => {
      e.preventDefault();
      lost.push(e.message);
    };
    window.addEventListener("error", hear);
    try {
      const uses: Record<string, () => Promise<unknown>> = {
        "Delete in the menu": async () => {
          await b.hand.rightClick([30, 300]);
          armed = true;
          await menuRow(b, "deleteSelectedElements");
        },
        "Delete in the bar": async () => {
          await b.hand.click([30, 300]);
          armed = true;
          await b.hand.push(overButton("Delete"));
        },
      };
      for (const [what, use] of Object.entries(uses)) {
        await use();
        armed = false;
        check(`${what} while a rule throws erases nothing, and the error is caught: ${lost.join() || "none"}`, live(b).length === there && lost.length === 0);
        lost.length = 0;
      }
    } finally {
      window.removeEventListener("error", hear);
    }
    await b.hand.click([30, 300]);
    armed = true;
    await b.hand.key("ArrowRight");
    armed = false;
    check("a key that is Excalidraw's still reaches it", live(b).find((e) => e.id === "outer-group")!.x !== 0);

    // A board whose own data makes a rule throw. The scene is text, so the trap lies where every object looks last.
    Object.defineProperty(Object.prototype, "bob", {
      configurable: true,
      get() {
        if (armed && new Error().stack?.includes("/tidy.ts")) throw new Error("This rule throws.");
        return undefined;
      },
      // Whoever writes it gets one of their own, as without the trap.
      set(value: unknown) {
        Object.defineProperty(this, "bob", { value, configurable: true, enumerable: true, writable: true });
      },
    });
    said.length = 0;
    armed = true;
    const whole = await open(stored([...pair(), { ...box("odd", 0, 240), customData: { from: "elsewhere" } as never }]));
    armed = false;
    check(`a board that makes a rule throw opens: ${live(whole).length} elements, nothing to save, and BOB said ${said.length} time: ${said[0]}`, live(whole).length === 8 && whole.changes() === 0 && said.length === 1);
    const shown = document.querySelector(".Toast__message")?.textContent ?? "";
    check(`and the learner is told on that board: ${shown || "nothing"}`, isPlain(shown));
    const saved = (JSON.parse(whole.snapshot().scene) as { elements: El[] }).elements.length;
    check(`it is what would be saved: ${saved}`, saved === 8);
  } finally {
    armed = false;
    delete (Object.prototype as { bob?: unknown }).bob;
    console.warn = warn;
  }
};

/** Excalidraw changes elements in place for the arrow keys, and makes no step of it. The move and what follows must both undo. */
const nudges: Scenario = async ({ open, check }) => {
  const elsewhere: Spot = [160, 260];
  const label = (id: string, to: string) => (b: Bench) => b.bob.change(id, { label: to });
  const tries: [what: string, scene: () => Skeleton[], press: Spot, act: (b: Bench) => unknown][] = [
    ["nothing more", pair, [48, 80], () => undefined],
    ["Delete", pair, [48, 80], (b) => b.hand.key("Delete")],
    ["a new name", pair, [48, 80], label("p", "Sessions")],
    ["a piece placed", pair, [48, 80], (b) => b.bob.place({ piece: "worker" }, b.hand.onScreen(elsewhere))],
    ["Erase everything", pair, [48, 80], eraseEverything],
    ["a group renamed", nested, [30, 300], label("outer", "Offices")],
    ["Delete everything", nested, [30, 300], async (b) => {
      await b.hand.key("Delete");
      b.bob.answer("everything");
    }],
    ["only the group", nested, [30, 300], async (b) => {
      await b.hand.key("Delete");
      b.bob.answer("group");
    }],
  ];
  /** Each is one move, and one step for undo. */
  const moves: Record<string, ((b: Bench) => Promise<unknown>)[]> = {
    "three arrow keys": ["ArrowDown", "ArrowDown", "ArrowRight"].map((key) => ({ hand }: Bench) => hand.key(key, { shiftKey: true })),
    "an arrow key still held": [({ hand }) => hand.hold("ArrowDown")],
    // As Excalidraw's own code does it, whatever the occasion.
    "a change in place": [
      async (b) => {
        const { selectedElementIds } = b.editor.getAppState();
        for (const e of b.editor.getSceneElements()) if (e.id in selectedElementIds) mutateElement(e, { y: e.y + 10 });
        await b.hand.quiet();
      },
    ],
  };
  for (const [what, scene, press, act] of tries) {
    for (const [how, each] of Object.entries(moves)) {
      if (what === "nothing more" && how !== "three arrow keys") continue;
      // An arrow does not follow a change made in place, and Excalidraw's undo would draw it anew.
      const b = await open(stored(how === "a change in place" && scene === pair ? apart() : scene()));
      const { step } = stepping(b, check);
      const name = `${how}, then ${what}`;
      const pictures = [picture(b)];
      await b.hand.click(press);
      const now = () => b.editor.getSceneElementsIncludingDeleted();
      const versions = new Map(now().map((e) => [e.id, e.version]));
      /** No element may ever get an older number: Excalidraw takes the newer of two for the right one. */
      const older = () => now().filter((e) => e.version < (versions.get(e.id) ?? 1)).map((e) => `${e.id} from ${versions.get(e.id)} to ${e.version}`);
      for (const move of each) {
        await move(b);
        pictures.push(picture(b));
      }
      if (what !== "nothing more") {
        await step(name, () => act(b));
        pictures.push(picture(b));
      }
      check(`${name}: ${pictures.length - 1} times something else shows`, pictures.every((now, n) => now !== pictures[n - 1]));
      for (let n = pictures.length - 2; n >= 0; n--) {
        await step(`${name}: undo`, b.hand.undo);
        check(`${name}: one undo, and it is as it was after ${n || "no"} steps`, picture(b) === pictures[n]);
      }
      for (let n = 1; n < pictures.length; n++) {
        await step(`${name}: redo`, b.hand.redo);
        check(`${name}: one redo, and it is as it was after ${n} steps`, picture(b) === pictures[n]);
      }
      check(`${name}: no element has an older version: ${older().join(", ") || "none"}`, older().length === 0);
    }
  }
};

/** A line or an arrow of several clicks is a drawing, whoever ends it. Excalidraw's own Escape shows how it ends. */
const clicks: Scenario = async ({ open, check }) => {
  const [p, q, r] = [piece("p", "cache", "Cache", 0, 0), piece("q", "queue", "Queue", 420, 0), piece("r", "worker", "Worker", 200, 260)];
  const spots: Spot[] = [[80, 40], [200, 140], [300, 20], [436, 40]];
  // The pointer goes on to the third piece, which nothing was attached to.
  const beyond: Spot = [250, 252];
  const press = (name: string) => () => document.querySelector<HTMLElement>(`[data-testid="toolbar-${name}"]`)?.click();
  const elsewhere: Spot = [420, 320];
  const ways: Record<string, (b: Bench) => unknown> = {
    "the selection tool": press("selection"),
    "the rectangle tool": press("rectangle"),
    "a piece placed": (b) => b.bob.place({ piece: "worker" }, b.hand.onScreen(elsewhere)),
    Delete: (b) => b.hand.key("Delete"),
    "Erase everything": eraseEverything,
  };
  const drawn = (b: Bench) => live(b).find((e) => e.type === "line" || e.type === "arrow");
  const attached = (at: El["startBinding"]) => at && { ...at, focus: at.focus?.toFixed(2), gap: at.gap?.toFixed(1) };
  const shape = (e: El | undefined) =>
    e ? JSON.stringify([e.x, e.y, e.width, e.height].map(Math.round).concat(e.points?.flat().map(Math.round) ?? [])) + JSON.stringify([attached(e.startBinding), attached(e.endBinding)]) : "nothing";
  const isDrawing = (b: Bench) => {
    const { multiElement, newElement } = b.editor.getAppState();
    return multiElement !== null || newElement !== null;
  };
  const begin = async (kind: string, upTo: number) => {
    const b = await open(stored([...p, ...q, ...r]));
    // The arrow's own key goes from right angles to a straight one, which can have more than two clicks.
    for (const key of kind === "line" ? ["l"] : kind === "arrow" ? ["a", "a"] : ["a"]) await tool(b, key);
    for (const at of spots.slice(0, upTo)) await b.hand.click(at);
    await b.hand.hover(beyond);
    return b;
  };
  /** Undoes until nothing of the line shows, and says how often. */
  const undone = async (b: Bench) => {
    let n = 0;
    while (drawn(b) && n < 9) {
      await b.hand.undo();
      n += 1;
    }
    return n;
  };

  for (const kind of ["line", "arrow"]) {
    const own = await begin(kind, 4);
    await own.hand.key("Escape");
    const wanted = shape(drawn(own));
    check(`${kind}: Escape leaves four points: ${wanted}`, drawn(own)?.points?.length === 4);
    if (kind === "arrow") check(`${kind}: it joins ${ends(drawn(own)).join(" and ")}`, ends(drawn(own)).join() === "p-body,q-body");
    const steps = await undone(own);

    for (const [way, end] of Object.entries(ways)) {
      const name = `${kind} of four clicks, ended by ${way}`;
      const b = await begin(kind, 4);
      const { step } = stepping(b, check);
      const before = b.changes();
      await step(name, () => end(b));
      check(`${name}: nothing is being drawn`, !isDrawing(b));
      if (way === "Delete" || way === "Erase everything") {
        check(`${name}: it is gone`, !drawn(b));
        await step(`${name}: undo`, b.hand.undo);
        check(`${name}: one undo brings it back: ${shape(drawn(b))}`, drawn(b)?.points?.length === 4);
        await step(`${name}: redo`, b.hand.redo);
        check(`${name}: one redo takes it away`, !drawn(b));
        continue;
      }
      check(`${name}: it is as Escape leaves it: ${shape(drawn(b))}`, shape(drawn(b)) === wanted);
      check(`${name}: it is saved`, b.changes() > before && (JSON.parse(b.snapshot().scene) as { elements: El[] }).elements.some((e) => e.id === drawn(b)?.id));
      const last = picture(b);
      if (way === "a piece placed") {
        const line = shape(drawn(b));
        await step(`${name}: undo`, b.hand.undo);
        check(`${name}: one undo takes back the piece alone`, bodies(b).length === 3 && shape(drawn(b)) === line);
      }
      const n = await undone(b);
      check(`${name}: ${n} steps take it back, and after Escape it was ${steps}`, n === steps);
      while (!button("redo").disabled) await b.hand.redo();
      check(`${name}: all redone, it is the same drawing`, picture(b) === last);
    }
  }

  for (const kind of ["line", "arrow", "right-angle arrow"]) {
    for (const [way, end] of Object.entries(ways)) {
      const name = `${kind} of one click, ended by ${way}`;
      const b = await begin(kind, 1);
      const { step } = stepping(b, check);
      await step(name, () => end(b));
      check(`${name}: nothing of it is left, and nothing is being drawn`, !drawn(b) && !isDrawing(b));
      if (way === "Erase everything") {
        await step(`${name}: undo`, b.hand.undo);
        check(`${name}: one undo brings back ${bodies(b).length} pieces, and not the ${kind}`, bodies(b).length === 3 && !drawn(b));
        continue;
      }
      // The rules must be at work again without another press on the canvas.
      await spoil(b);
      check(`${name}: the rules are at work: ${b.wrong().join("; ") || "whole"}`, b.wrong().length === 0);
    }
  }

  // Nobody made a step here: Excalidraw has only noted on the piece that an arrow began at it, and then that it is gone.
  for (const kind of ["arrow", "right-angle arrow"]) {
    const b = await open(stored([...p, ...q, ...r]));
    b.bob.place({ piece: "worker" }, b.hand.onScreen(elsewhere));
    await b.hand.quiet();
    for (const key of kind === "arrow" ? ["a", "a"] : ["a"]) await tool(b, key);
    await b.hand.click([48, 60]);
    await b.hand.hover(beyond);
    press("selection")();
    await b.hand.quiet();
    b.bob.place({ piece: "queue" }, b.hand.onScreen([600, 320]));
    await b.hand.quiet();
    const left: number[] = [];
    for (let n = 0; n < 2; n++) {
      await b.hand.undo();
      left.push(bodies(b).length);
    }
    check(`${kind} of one click between two pieces placed: after each undo there are ${left.join(" and ")} pieces`, left.join() === "4,3");
  }

  // What ends where it began cannot be seen, and nobody would know of it: the board is as if nothing had been drawn.
  const on: Spot = [30, 15];
  const empty: Spot = [250, 170];
  const isDrawn = (b: Bench) => all(b).some((e) => e.points && !e.isDeleted);
  const outAndBack = (b: Bench, at: Spot) =>
    b.hand.drag(at, at, {}, async () => {
      await b.hand.moveOn([300, 230]);
      await b.hand.moveOn(at);
    });
  const clicking = (at: Spot, times: number, key?: string) => async (b: Bench) => {
    for (let n = 0; n < times; n++) await b.hand.click(at);
    if (key) await b.hand.key(key);
  };
  /** Excalidraw opens a text at a double click, once the arrow is ended. It leaves a step even when nothing is written, as after any double click on nothing. */
  const twice = (at: Spot) => async (b: Bench) => {
    await b.hand.doubleClick(at);
    check("a double click with the arrow tool opens a text, and no arrow is there", b.editor.getAppState().editingTextElement !== null && !isDrawn(b));
    await b.hand.key("Escape");
  };
  /** The keys of the tool, what is done with it, and whether that opens a text. */
  const unseen: Record<string, [keys: string[], does: (b: Bench) => unknown, opensText?: true]> = {
    "two clicks on a piece": [["a"], clicking(on, 2)],
    "two clicks on a piece, 25 px apart": [["a"], async (b) => (await b.hand.click(on), await b.hand.click(moved(on, 25, 0)))],
    "a double click on a piece": [["a"], twice(on), true],
    "a double click on nothing": [["a"], twice(empty), true],
    "one click and Escape": [["a"], clicking(on, 1, "Escape")],
    "one click and Enter": [["a"], clicking(on, 1, "Enter")],
    "a drag inside a piece": [["a"], (b) => b.hand.drag(on, moved(on, 25, 5))],
    "a quick drag inside a piece": [["a"], (b) => b.hand.drag(on, moved(on, 10, 10), {}, undefined, 1)],
    "a drag out of a piece and back": [["a"], (b) => outAndBack(b, on)],
    "a drag out and back on nothing": [["a"], (b) => outAndBack(b, empty)],
    "a straight arrow dragged out and back": [["a", "a"], (b) => outAndBack(b, empty)],
    "a straight arrow of three clicks in one place": [["a", "a"], clicking(empty, 3)],
    "a line dragged out and back": [["l"], (b) => outAndBack(b, empty)],
    "a line of one click and Escape": [["l"], clicking(empty, 1, "Escape")],
    "a line of two clicks and Enter": [["l"], clicking(empty, 2, "Enter")],
    "a line of two clicks and another tool": [["l"], async (b) => (await clicking(empty, 2)(b), press("rectangle")())],
    "a line of three clicks in one place": [["l"], clicking(empty, 3)],
  };
  const noted = (b: Bench) => live(b).flatMap((e) => (e.boundElements ?? []).filter(({ type }) => type === "arrow"));
  const savedLines = (b: Bench) => (JSON.parse(b.snapshot().scene) as { elements: El[] }).elements.filter((e) => e.points).length;
  for (const [name, [keys, does, opensText]] of Object.entries(unseen)) {
    const b = await open(stored([...p, ...q, ...r]));
    const { step } = stepping(b, check);
    const before = picture(b);
    for (const key of keys) await tool(b, key);
    await step(name, () => does(b));
    const { selectedElementIds, selectedLinearElement, editingTextElement } = b.editor.getAppState();
    check(`${name}: nothing of it is left, and nothing is being drawn`, picture(b) === before && !isDrawn(b) && !isDrawing(b) && !editingTextElement);
    check(`${name}: it is noted on ${noted(b).length} pieces, and in ${savedLines(b)} saves`, noted(b).length === 0 && savedLines(b) === 0);
    check(`${name}: nothing is selected, and there is no bar`, Object.keys(selectedElementIds).length === 0 && selectedLinearElement === null && barWords() === "");
    if (opensText) continue;
    check(`${name}: it is no step`, button("undo").disabled);

    // Between two steps, and with something to redo.
    b.bob.place({ piece: "worker" }, b.hand.onScreen(elsewhere));
    await b.hand.quiet();
    const placed = picture(b);
    b.bob.place({ piece: "queue" }, b.hand.onScreen([600, 320]));
    await b.hand.quiet();
    await b.hand.undo();
    for (const key of keys) await tool(b, key);
    await does(b);
    await b.hand.quiet();
    check(`${name}, after an undo: the board is as it was`, picture(b) === placed);
    await b.hand.redo();
    check(`${name}, after an undo: redo still brings back what was undone: ${bodies(b).length} pieces`, bodies(b).length === 5);
    await b.hand.undo();
    await b.hand.undo();
    check(`${name}: one undo takes back the piece placed before it: ${bodies(b).length} pieces`, bodies(b).length === 3 && !isDrawn(b));
    await b.hand.redo();
    check(`${name}: one redo brings that back, and nothing else: ${bodies(b).length} pieces`, bodies(b).length === 4 && !isDrawn(b));
  }

  {
    // Two clicks in one place are no end yet for a line.
    const b = await open(stored([...p, ...q, ...r]));
    const { step } = stepping(b, check);
    await tool(b, "l");
    for (const at of [empty, empty, moved(empty, 60, 0), moved(empty, 60, 50)]) await b.hand.click(at);
    await step("a line that begins with two clicks in one place", () => b.hand.key("Escape"));
    const wanted = shape(drawn(b));
    check(`it goes on from there: ${wanted}`, drawn(b)?.points?.length === 4 && [drawn(b)?.width, drawn(b)?.height].map((n) => Math.round((n ?? 0) * 100) / 100).join() === "60,50");
    const n = await undone(b);
    while (!button("redo").disabled) await b.hand.redo();
    check(`${n} steps take it back, and all redone it is the same`, n > 0 && shape(drawn(b)) === wanted);
  }

  // What can be seen stays, also when it leads from a piece to itself.
  for (const [name, does] of Object.entries<(b: Bench) => unknown>({
    "two clicks at two sides of a piece": async (b) => (await b.hand.click([28, 40]), await b.hand.click([68, 40])),
    "a drag from one side of a piece to another": (b) => b.hand.drag([28, 40], [68, 40]),
  })) {
    const b = await open(stored([...p, ...q, ...r]));
    const { step } = stepping(b, check);
    await tool(b, "a");
    await step(name, () => does(b));
    check(`${name}: it joins ${ends(arrows(b)[0]).join(" and ")}, and shows: ${shape(drawn(b))}`, ends(arrows(b)[0]).join() === "p-body,p-body" && (arrows(b)[0]?.width ?? 0) > 50);
    await b.hand.undo();
    check(`${name}: one undo takes it back`, !isDrawn(b) && button("undo").disabled);
  }

  // The edges of two things that lie close to each other can be one place. While an arrow is dragged Excalidraw takes both ends
  // there, and it attaches the second one only as it makes its step. Its state says before that what it is about to join.
  const sides: Record<string, (across: number, away: number) => Spot> = {
    below: (across, away) => [across, away],
    above: (across, away) => [across, -away],
    "to the right": (across, away) => [away, across],
    "to the left": (across, away) => [-away, across],
  };
  const { width, height } = bodyBox(piece("p", "cache", "Cache", 0, 0));
  const pieceAt = (owner: string, [x, y]: Spot) => piece(owner, "cache", "Cache", x - 48, y - height / 2);
  /** The pointer is back near the beginning, and its last move is made just before the release: Excalidraw follows a frame later. */
  const flick = async (b: Bench, from: Spot, to: Spot) => {
    await b.hand.moveOn(moved(from, 2, 2));
    void b.hand.moveOn(to);
  };
  const whose = (e: El | null | undefined) => (e ? (bobOf(e)?.owner ?? e.id) : null);
  for (const [side, turned] of Object.entries(sides)) {
    for (const within of ["on the board", "in a group"]) {
      const wrong: string[] = [];
      const count = { wanted: 0, made: 0 };
      for (const apart of within === "in a group" ? [5, 8] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12]) {
        const size = turned(0, 1)[0] === 0 ? height : width;
        const far = apart + size;
        const b = await open(stored([...(within === "in a group" ? group("g", "network", "Network", 0, -300, -300, 600, 600) : []), ...pieceAt("p", [0, 0]), ...pieceAt("q", turned(1, far))]));
        const goal = moved(turned(1, far), ...turned(-10, -6));
        // Nearer to the side than 16 Excalidraw may begin at the other piece. The last is beside that one, too far off to be attached to it.
        for (const from of [turned(12, size / 2 - 17), turned(12, size / 2 - 20), turned(0, -20), turned(-90, far)]) {
          let wanted: (string | null)[] = [];
          for (const [speed, steps] of [["slowly", 3], ["in one go", 0], ["with a flick", 1]] as const) {
            b.editor.setActiveTool({ type: "arrow" });
            const look = async () => {
              const { startBoundElement, suggestedBindings } = b.editor.getAppState();
              const [to] = suggestedBindings;
              if (speed === "slowly") wanted = [whose(startBoundElement), whose(to && "id" in to ? to : null)];
              if (speed === "with a flick") await flick(b, from, goal);
            };
            await b.hand.drag(from, goal, {}, look, steps);
            const made = arrows(b)[0];
            const holders = ends(made).map((id) => whose(live(b).find((e) => e.id === id)));
            const say = (what: string) => wrong.push(`${apart} px, from ${from.join()}, ${speed}: ${what}`);
            if (wanted[0] !== wanted[1]) count.wanted += 1;
            if (made) count.made += 1;
            if (holders.join() !== wanted.join()) say(made ? `it joins ${holders.join(" and ")}, not ${wanted.join(" and ")}` : "it is lost");
            if (made) await b.hand.undo();
          }
        }
      }
      const name = `drags to a piece close ${side}, ${within}`;
      check(`${name}: ${count.made} arrows of ${count.wanted}. ${wrong.length} wrong: ${wrong.slice(0, 4).join("; ") || "none"}`, wrong.length === 0 && count.made === count.wanted && count.wanted > 20);
    }
  }
  // Just 10 apart, Excalidraw itself fails at the second move of some drags. A quick one has no second move.
  for (const aside of [0, 1]) {
    for (const [from, quick] of [[[12, 23], "in one go"], [[12, 23], "with a flick"], [[0, -20], "in one go"]] as [Spot, string][]) {
      const b = await open(stored([...pieceAt("p", [0, 0]), ...pieceAt("q", [aside, height + 10])]));
      const to: Spot = [aside - 10, height];
      b.editor.setActiveTool({ type: "arrow" });
      if (quick === "in one go") await b.hand.drag(from, to, {}, undefined, 0);
      else await b.hand.drag(from, to, {}, () => flick(b, from, to), 1);
      const made = arrows(b)[0];
      const said = document.querySelector(".Toast")?.textContent;
      check(`two pieces 10 px apart, ${aside} aside, from ${from.join()} ${quick}: it joins ${ends(made).join(" and ")}${joined(b, made) ? "" : ", not at their sides"}, and BOB says ${said ?? "nothing"}`, ends(made).join() === "p-body,q-body" && joined(b, made) && !said);
    }
  }

  {
    // One click may be all there is when BOB saves by itself. And boards were stored with such arrows.
    const b = await open(stored([...p, ...q, ...r]));
    await tool(b, "a");
    await b.hand.click(on);
    check(`one click, and no second yet: something is being drawn, and ${savedLines(b)} lines would be saved`, isDrawing(b) && savedLines(b) === 0);

    const scene = JSON.parse(stored([...p, ...q, ...r, arrow("loop", p, q, "")])) as { elements: El[] };
    const at = { elementId: "p-body", fixedPoint: [-0.05, 0.4], focus: 0, gap: 0 };
    const elements = scene.elements.map((e) => {
      if (e.id === "loop") return { ...e, x: -5, y: 32, width: 0, height: 0, points: [[0, 0], [0, 0]], startBinding: at, endBinding: at, boundElements: null };
      return e.id === "p-body" ? { ...e, boundElements: [{ id: "loop", type: "arrow" }] } : e;
    });
    const c = await open(JSON.stringify({ ...scene, elements }));
    check(`a stored board with one: it has ${arrows(c).length} arrows, noted on ${noted(c).length} pieces, ${c.wrong().join("; ") || "whole"}`, !isDrawn(c) && noted(c).length === 0 && c.wrong().length === 0);
    check(`that is nothing to save: ${c.changes()}, and no step`, c.changes() === 0 && button("undo").disabled);
    c.bob.change("q", { label: "Jobs" });
    await c.hand.quiet();
    check(`with the next change it is gone from what is saved: ${savedLines(c)}`, c.changes() === 1 && savedLines(c) === 0);
  }
};

/** The palette's row of this name. A section that the device remembers as closed is opened first. */
async function partRow(b: Bench, section: string, name: string): Promise<HTMLElement> {
  const find = (selector: string, text: string) => [...document.querySelectorAll<HTMLElement>(selector)].find((e) => e.textContent === text);
  const fold = find(".palette .fold", section);
  if (fold?.getAttribute("aria-expanded") === "false") {
    fold.click();
    await b.hand.quiet();
  }
  const row = find(".palette .part", name);
  if (!row) throw new Error(`The palette has no "${name}" under "${section}".`);
  row.scrollIntoView({ block: "nearest" });
  return row;
}

type OnScreen = { clientX: number; clientY: number };

/** A press on a row, a move there and a release, or Escape before the release. */
async function dragRow(b: Bench, row: HTMLElement, to: OnScreen, escape = false): Promise<void> {
  const box = row.getBoundingClientRect();
  const from = { clientX: box.x + 30, clientY: box.y + box.height / 2 };
  const pointer = (type: "pointerdown" | "pointermove" | "pointerup", on: Element, at: OnScreen) =>
    on.dispatchEvent(
      new PointerEvent(type, { ...at, bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, pointerType: "mouse", button: type === "pointermove" ? -1 : 0, buttons: type === "pointerup" ? 0 : 1 }),
    );
  const under = () => document.elementFromPoint(to.clientX, to.clientY) ?? document.body;
  pointer("pointerdown", row, from);
  pointer("pointermove", under(), to);
  if (escape) await b.hand.key("Escape");
  pointer("pointerup", under(), to);
  await b.hand.quiet();
}

const fromPalette: Scenario = async ({ open, check }) => {
  const b = await open(stored(nested()), true);
  const { step } = stepping(b, check);
  const there = () => new Set(bodies(b).map((e) => e.id));
  /** The one body that was not there before. */
  const added = (before: Set<string>) => bodies(b).find((e) => !before.has(e.id));
  const near = (a: Spot, to: Spot) => Math.hypot(a[0] - to[0], a[1] - to[1]) < 1;
  /** The middle of its icon, which is what the pointer drags. */
  const heart = ({ x, y, width }: El): Spot => [x + width / 2, y + PIECE.icon / 2];
  const chosen = () => Object.keys(b.editor.getAppState().selectedElementIds);
  /** One undo, and no more, takes back what was just placed. */
  const oneUndo = async (what: string, before: string) => {
    await step(`undo ${what}`, b.hand.undo);
    check(`one undo takes back ${what}`, picture(b) === before);
    await step(`redo ${what}`, b.hand.redo);
  };

  for (const [where, spot, group] of [["onto the canvas", [640, 170], null], ["into a group", [330, 180], "inner-group"]] as const) {
    const [before, ids, changes] = [picture(b), there(), b.changes()];
    const cache = await partRow(b, "Cache", "Cache");
    await step(`drag "Cache" ${where}`, () => dragRow(b, cache, b.hand.onScreen(spot)));
    const body = added(ids);
    check(`${where}: one piece, the middle of its icon under the pointer`, there().size === ids.size + 1 && body !== undefined && near(heart(body), spot));
    check(`${where}: it is selected, whole: ${chosen().length} elements`, chosen().length === 3 && chosen().includes(body?.id ?? ""));
    check(`${where}: one change to save: ${b.changes() - changes}`, b.changes() - changes === 1);
    if (group) check(`it lies in the group`, contentsOf(group, live(b)).has(body?.id ?? ""));
    await oneUndo(where, before);
  }

  await tool(b, "r");
  const queue = await partRow(b, "Messaging", "Queue");
  const ids = there();
  await step('click "Queue"', () => queue.click());
  const first = added(ids);
  check(`the selection tool is chosen: ${b.editor.getAppState().activeTool.type}`, b.editor.getAppState().activeTool.type === "selection");
  const once = there();
  const beforeSecond = picture(b);
  await step('click "Queue" again', () => queue.click());
  const second = added(once);
  const { scrollX, scrollY, width, height, zoom } = b.editor.getAppState();
  const shows: Spot = [width / 2 / zoom.value - scrollX, height / 2 / zoom.value - scrollY];
  check("the first lies in the middle of what shows", first !== undefined && near(heart(first), shows));
  check("the second lies 24 px further right and down", first !== undefined && second !== undefined && near(heart(second), moved(heart(first), 24 / zoom.value, 24 / zoom.value)));
  await oneUndo("the second click", beforeSecond);

  const bar = document.querySelector("header.bar")!.getBoundingClientRect();
  const palette = document.querySelector(".palette")!.getBoundingClientRect();
  const nowhere: [string, OnScreen, boolean][] = [
    ["let go over the bar", { clientX: bar.x + bar.width / 2, clientY: bar.y + bar.height / 2 }, false],
    ["let go over the palette", { clientX: palette.x + palette.width / 2, clientY: palette.y + palette.height / 2 }, false],
    ["press Escape", b.hand.onScreen([640, 300]), true],
  ];
  for (const [what, to, escape] of nowhere) {
    const [before, changes] = [picture(b), b.changes()];
    const cache = await partRow(b, "Cache", "Cache");
    await step(`drag "Cache" and ${what}`, () => dragRow(b, cache, to, escape));
    check(`${what}: nothing is placed`, picture(b) === before && b.changes() === changes);
  }

  for (const [section, name, count] of [["Groups", "VPC", 3], ["Shapes", "Titled box", 3]] as const) {
    const row = await partRow(b, section, name);
    const [before, had] = [picture(b), new Set(live(b).map((e) => e.id))];
    await step(`click "${name}"`, () => row.click());
    const made = live(b).filter((e) => !had.has(e.id));
    check(`"${name}" is ${made.length} elements, all selected`, made.length === count && made.every((e) => chosen().includes(e.id)) && chosen().length === count);
    if (section === "Groups") {
      const box = made.find((e) => roleOf(e) === "group");
      check(`the group is ${box?.width} by ${box?.height}`, box?.width === 320 && box.height === 200);
    }
    await oneUndo(`"${name}"`, before);
  }

  {
    const before = picture(b);
    await tool(b, "t");
    await b.hand.click([640, 60]);
    await b.hand.type("Two regions");
    const [ids, cache] = [there(), await partRow(b, "Cache", "Cache")];
    await step("place a piece while a text is being typed", () => dragRow(b, cache, b.hand.onScreen([640, 330])));
    const isWritten = () => live(b).some((e) => e.text === "Two regions");
    check("the piece is there, the text is kept, and nothing is being typed", there().size === ids.size + 1 && isWritten() && !b.editor.getAppState().editingTextElement);
    const last = picture(b);
    await step("undo the piece", b.hand.undo);
    check("the first undo takes back the piece alone", there().size === ids.size && isWritten());
    await step("undo the text", b.hand.undo);
    check("the second takes back the text", picture(b) === before);
    await step("redo the text", b.hand.redo);
    await step("redo the piece", b.hand.redo);
    check("both redone", picture(b) === last);
  }

  {
    const [before, ids] = [picture(b), there()];
    await tool(b, "a");
    await b.hand.click([600, 60]);
    await b.hand.hover([660, 100]);
    const cache = await partRow(b, "Cache", "Cache");
    await step("place a piece while an arrow is half made", () => dragRow(b, cache, b.hand.onScreen([560, 400])));
    check("the piece is there, and nothing of the arrow", there().size === ids.size + 1 && arrows(b).length === 0 && b.editor.getAppState().multiElement === null);
    await oneUndo("it", before);
  }

  for (const way of ["a click", "a drag"]) {
    // The keyboard was in the search, and goes on to the piece.
    const c = await open(stored(apart()), true);
    document.querySelector<HTMLInputElement>(".palette .field")!.focus();
    await c.hand.fill("queue");
    const found = document.querySelector<HTMLElement>(".palette .part")!;
    const before = picture(c);
    if (way === "a click") await c.hand.push(found);
    else await dragRow(c, found, c.hand.onScreen([560, 300]));
    await c.hand.quiet();
    check(`${way} on what the search found: the focus is on the canvas`, bodies(c).length === 3 && hasFocus());
    await c.hand.key("Enter");
    check(`${way}, then Enter: the name field is there`, nameField() !== null);
    if (nameField()) await c.hand.fill("Orders");
    await c.hand.key("Enter");
    check(`${way}, a name and Enter: ${bodies(c).map((e) => (bobOf(e) as Body).label).join()}`, bodies(c).some((e) => (bobOf(e) as Body).label === "Orders"));
    await c.hand.key("Delete");
    check(`${way}, then Delete: ${bodies(c).length} pieces are left`, bodies(c).length === 2);
    for (let n = 0; n < 4 && picture(c) !== before; n++) await c.hand.key("z", { metaKey: true });
    check(`${way}, then Cmd+Z: nothing of it is left`, picture(c) === before);
  }
  {
    // A group type and a shape are found as a part is: every word typed begins one of the name's, in any order.
    const c = await open(stored(apart()), true);
    document.querySelector<HTMLInputElement>(".palette .field")!.focus();
    for (const [typed, name] of [["value key", "Key-value store"], ["box titled", "Titled box"], ["titledbox", "Titled box"], ["store d", "Data store"], ["boundary serv", "Service boundary"]] as const) {
      await c.hand.fill(typed);
      const rows = [...document.querySelectorAll(".palette .part")].map((row) => row.textContent ?? "");
      check(`"${typed}" finds ${rows.slice(0, 4).join("; ") || "nothing"}`, rows.some((row) => row.startsWith(name)));
    }
    const line = [...document.querySelectorAll(".palette .part")].find((row) => row.textContent?.startsWith("Service boundary"))?.querySelector(".outline")?.className;
    check(`the outline of a service boundary: ${line}`, line === "outline dashed");
  }
  {
    // A name that is being typed is kept, before the piece is placed.
    const c = await open(stored(apart()), true);
    await c.hand.click(middle(bodyOf(c, "p")));
    await c.hand.key("Enter");
    await c.hand.fill("Sessions");
    await dragRow(c, await partRow(c, "Cache", "Cache"), c.hand.onScreen([560, 300]));
    await c.hand.quiet();
    check(`a name half typed, and a piece dragged in: ${saysOf(c, "p-body").label}, ${bodies(c).length} pieces`, saysOf(c, "p-body").label === "Sessions" && bodies(c).length === 3 && !nameField() && hasFocus());
    await c.hand.undo();
    check("one undo takes the piece away, and the name stays", bodies(c).length === 2 && saysOf(c, "p-body").label === "Sessions");
  }

  {
    const fresh = await open(stored(apart()), true);
    const places: Spot[] = [];
    for (let n = 0; n < 9; n++) {
      const had = new Set(bodies(fresh).map((e) => e.id));
      fresh.bob.place({ piece: "worker" }, null);
      await fresh.hand.quiet();
      places.push(middle(bodies(fresh).find((e) => !had.has(e.id))!));
    }
    check("the ninth click starts again where the first one was", near(places[8]!, places[0]!) && !near(places[7]!, places[0]!));
  }

  {
    // Below 730 px Excalidraw turns to its phone layout, with its menu in a bar at the bottom.
    const work = document.querySelector<HTMLElement>(".work")!;
    work.style.maxWidth = "640px";
    try {
      const narrow = await open(stored(apart()), true);
      const shows = () => getComputedStyle(document.querySelector(".palette")!).visibility;
      const menu = document.querySelector<HTMLElement>(".App-bottom-bar .main-menu-trigger");
      check(`the narrow layout has its menu at the bottom, and the palette is ${shows()}`, menu !== null && shows() === "visible");
      menu?.click();
      await narrow.hand.quiet();
      check(`with the menu open the palette makes way: it is ${shows()}`, shows() === "hidden");
      menu?.click();
      await narrow.hand.quiet();
      check(`with the menu closed it is ${shows()}`, shows() === "visible");
    } finally {
      work.style.maxWidth = "";
    }
  }
};

/** Two pieces in a group with an arrow between them, and a box beside the group. */
export const services = (): Skeleton[] => {
  const [p, q] = [piece("p", "service", "Service", 60, 100), piece("q", "database", "Links", 320, 100)];
  return [...group("g", "plain", "Services", 0, 0, 0, 480, 260), arrow("a", p, q), ...p, ...q, box("box", 560, 90)];
};
/** In that group, beside everything in it. */
const GROUND: Spot = [240, 235];

/** The live element with this id, as it is now. */
export const the = (b: Bench, id: string): El => {
  const found = live(b).find((e) => e.id === id);
  if (!found) throw new Error(`There is no "${id}".`);
  return { ...found };
};
const placeOf = ({ x, y, width, height }: Omit<Box, "id">) => [x, y, width, height].map((n) => Math.round(n * 10) / 10).join(" ");
const isIn = (b: Bench, id: string) => id in b.editor.getAppState().selectedElementIds;
const chosenIn = (b: Bench) => live(b).filter((e) => isIn(b, e.id)).map((e) => e.id).sort().join();
/** Whether every group lies under every piece. */
const isUnder = (b: Bench) => {
  const roles = live(b).map(roleOf);
  return roles.lastIndexOf("group") < roles.findIndex((role) => role === "body" || role === "icon" || role === "caption");
};

const question = () => document.querySelector<HTMLElement>('[role="alertdialog"]');
/** The button of the question with these words. */
const choice = (words: string): HTMLElement => {
  const found = [...(question()?.querySelectorAll("button") ?? [])].find((e) => e.textContent === words);
  if (!found) throw new Error(`No question shows with "${words}".`);
  return found;
};
/** The rows of the right-click menu, by Excalidraw's names. */
const rows = () => [...document.querySelectorAll<HTMLElement>(".context-menu [data-testid]")].map((e) => e.dataset.testid ?? "");
const menuRow = async (b: Bench, name: string) => {
  const found = document.querySelector<HTMLElement>(`.context-menu [data-testid="${name}"]`);
  if (!found) throw new Error(`The menu has no "${name}", only ${rows().join(", ") || "nothing"}.`);
  found.click();
  // A cut writes to the clipboard first, in its own time.
  await new Promise((done) => setTimeout(done, 100));
  await b.hand.quiet();
};
export const hasFocus = () => document.activeElement?.closest(".excalidraw") !== null && document.activeElement !== document.body;

const deleting: Scenario = async ({ open, check }) => {
  const QUESTION = "Delete Services and the 3 things in it?";
  // A copy that lies over its group is asked about for itself, and so is the original.
  for (const way of ["Cmd+D", "a paste"]) {
    for (const answer of ["Only the group", "Delete everything"]) {
      const b = await open(stored(services()));
      const { step } = stepping(b, check);
      const old = new Set(live(b).map((e) => e.id));
      const before = picture(b);
      await b.hand.click(GROUND);
      if (way === "Cmd+D") {
        beforeCopy(b);
        await b.hand.key("d", { metaKey: true });
      } else {
        await b.hand.copy();
        await b.hand.paste([255, 140]);
      }
      const name = `${way} of a group, Delete, "${answer}"`;
      const both = picture(b);
      await b.hand.key("Delete");
      check(`${name}: BOB asks "${question()?.querySelector("p")?.textContent}"`, question()?.querySelector("p")?.textContent === QUESTION);
      await step(name, () => choice(answer).click());
      const [olds, news] = [live(b).filter((e) => old.has(e.id)).length, live(b).filter((e) => !old.has(e.id))];
      check(`${name}: all ${olds} that were there stay, and ${news.length} of the copy`, olds === old.size && news.length === (answer === "Only the group" ? 7 : 0));
      if (answer === "Delete everything") check(`${name}: the board is as before the copy`, picture(b) === before);
      await b.hand.undo();
      check(`${name}: one undo brings the copy back`, picture(b) === both);
      if (answer !== "Delete everything") continue;
      await b.hand.redo();
      await b.hand.click(GROUND);
      await b.hand.key("Delete");
      check(`${name}: then the original: BOB asks "${question()?.querySelector("p")?.textContent}"`, question()?.querySelector("p")?.textContent === QUESTION);
      await step(`${name}, and the original`, () => choice(answer).click());
      check(`${name}: only the box is left: ${live(b).length}`, live(b).length === 1);
    }
  }
  const fromMenu = (name: string) => async (b: Bench) => {
    await b.hand.rightClick(GROUND);
    await menuRow(b, name);
  };
  const ways: Record<string, (b: Bench) => Promise<unknown>> = {
    Delete: (b) => b.hand.key("Delete"),
    Backspace: (b) => b.hand.key("Backspace"),
    "Delete in the menu": fromMenu("deleteSelectedElements"),
    "Cut in the menu": fromMenu("cut"),
    "Cmd+X": (b) => b.hand.key("x", { metaKey: true }),
    "a cut event": (b) => b.hand.cut(),
  };
  for (const [way, act] of Object.entries(ways)) {
    for (const answer of ["Cancel", "Only the group", "Delete everything"]) {
      const name = `${way}, "${answer}"`;
      const b = await open(stored(services()));
      const { step } = stepping(b, check);
      const before = picture(b);
      const places = () => [placeOf(bodyOf(b, "p")), placeOf(bodyOf(b, "q"))].join();
      const were = places();
      b.hand.onClipboard("");
      // The menu opens on a group that nobody has pressed.
      if (!way.includes("menu")) await b.hand.click(GROUND);
      await act(b);
      const asks = question()?.querySelector("p")?.textContent;
      check(`${name}: BOB asks "${asks}"`, asks === QUESTION);
      check(`${name}: nothing is erased yet`, picture(b) === before);
      if (asks !== QUESTION) continue;
      check(`${name}: the focus is on the question, and on none of its buttons`, document.activeElement === question());
      await step(name, () => choice(answer).click());
      check(`${name}: the question is gone, and the focus is on the canvas`, !question() && hasFocus());
      if (answer === "Cancel") {
        check(`${name}: nothing has changed, and the group is still selected`, picture(b) === before && ["g-group", "p-body", "q-body", "a"].every((id) => isIn(b, id)));
        continue;
      }
      const left = live(b).map((e) => e.id).sort().join(" ");
      check(`${name}: what is left is ${left}`, left === (answer === "Delete everything" ? "box" : "a box p-body p-caption p-icon q-body q-caption q-icon"));
      if (answer !== "Delete everything") check(`${name}: both pieces are where they were`, places() === were && joined(b, arrows(b)[0]));
      const after = picture(b);
      await step(`${name}: undo`, b.hand.undo);
      check(`${name}: one undo brings it all back`, picture(b) === before);
      await step(`${name}: redo`, b.hand.redo);
      check(`${name}: one redo takes it away`, picture(b) === after);
    }
  }

  for (const [how, leave] of Object.entries<(b: Bench) => Promise<unknown>>({
    Escape: (b) => b.hand.key("Escape"),
    "a press elsewhere": (b) => b.hand.click([600, 260]),
  })) {
    const b = await open(stored(services()));
    const before = picture(b);
    await b.hand.click(GROUND);
    await b.hand.key("Delete");
    check(`${how}: BOB asks`, question() !== null);
    await leave(b);
    check(`${how}: the question is gone, and nothing has changed`, !question() && picture(b) === before);
  }

  {
    const b = await open(stored(services()));
    await b.hand.click(GROUND);
    await b.hand.key("Delete");
    choice("Only the group").focus();
    // The browser presses a button on Enter, unless somebody took the key.
    const on = document.activeElement as HTMLElement;
    if (await b.hand.key("Enter")) on.click();
    await b.hand.quiet();
    check("Enter on \"Only the group\" gives that answer", !live(b).some((e) => e.id === "g-group") && bodies(b).length === 2);
    check(`and opens no name field: ${b.bob.view().naming}`, b.bob.view().naming === null);
  }

  {
    const b = await open(stored([...group("g", "plain", "Services", 0, 0, 0, 320, 200), box("box", 400, 0)]));
    await b.hand.click([160, 150]);
    await b.hand.key("Delete");
    check("an empty group goes without a question", !question() && live(b).map((e) => e.id).join() === "box");
  }
  // On the second board everything lies in one group.
  for (const [where, scene] of [["a group and a box beside it", services], ["one group around everything", nested]] as const) {
    const b = await open(stored(scene()));
    const before = picture(b);
    await b.hand.click([600, 300]);
    await b.hand.key("a", { metaKey: true });
    await b.hand.key("Delete");
    check(`select all and Delete, ${where}: no question, and all is gone`, !question() && live(b).length === 0);
    await b.hand.undo();
    check(`select all and Delete, ${where}: one undo brings it back`, picture(b) === before);
  }

  // In the middle of a drag nothing has said yet what the press has selected.
  const gathers: Record<string, { all: boolean; act: (b: Bench) => Promise<unknown> }> = {
    "a box drawn around something else": { all: false, act: (b) => b.hand.drag([540, 60], [720, 180]) },
    "a box drawn around the group": { all: true, act: (b) => b.hand.drag([-30, -30], [520, 300]) },
    "Cmd+A": { all: true, act: (b) => b.hand.key("a", { metaKey: true }) },
  };
  for (const [first, { all: isAll, act }] of Object.entries(gathers)) {
    for (const way of ["Delete", "Cmd+X"]) {
      const b = await open(stored(services()));
      const there = live(b).length;
      b.hand.onClipboard("");
      await b.hand.click([600, 260]);
      await act(b);
      const what = `${first}, then the group is dragged and ${way} pressed`;
      await b.hand.drag(GROUND, moved(GROUND, 30, 20), {}, () => ways[way]!(b));
      const left = live(b).length;
      if (isAll) check(`${what}: no question, and it is gone: ${left} left`, !question() && !live(b).some((e) => e.id === "g-group" || e.id === "p-body"));
      else check(`${what}: BOB asks, and ${left} of ${there} are there`, question()?.querySelector("p")?.textContent === QUESTION && left === there);
      if (question()) await b.hand.key("Escape");
    }
  }

  for (const [way, act] of [["Cmd+X", ways["Cmd+X"]!], ["a cut event", ways["a cut event"]!]] as const) {
    const b = await open(stored(services()));
    const { step } = stepping(b, check);
    const before = picture(b);
    b.hand.onClipboard("");
    await b.hand.click(middle(bodyOf(b, "p")));
    await step(`${way} on a piece`, () => act(b));
    check(`${way} on a piece: it goes without a question`, !question() && bodies(b).length === 1);
    const cut = JSON.parse(b.hand.onClipboard() || "{}") as { elements?: El[]; files?: object };
    check(`${way}: ${cut.elements?.length} elements were copied, and no icon's file`, cut.elements?.length === 3 && !Object.keys(cut.files ?? {}).some((id) => id.startsWith("icon-")));
    // A key held down comes again, and nothing is selected any more.
    const kept = b.hand.onClipboard();
    await act(b);
    check(`${way} again, with nothing selected: what was cut is still on the clipboard`, b.hand.onClipboard() === kept);
    await step(`${way}: paste`, () => b.hand.paste([180, 200]));
    check(`${way}: pasted, there are ${bodies(b).length} pieces, with their icons`, bodies(b).length === 2 && live(b).every((e) => !e.fileId || e.fileId in b.editor.getFiles()));
    await b.hand.undo();
    await step(`${way}: undo both`, b.hand.undo);
    check(`${way}: two undos bring back the piece`, picture(b) === before);

    const c = await open(stored(services()));
    c.hand.refuseCopies(true);
    try {
      await c.hand.click(GROUND);
      await act(c);
      const says = document.querySelector(".Toast")?.textContent;
      check(`${way} when the copy fails: "${says}"`, says?.includes("That could not be copied, so nothing was cut.") === true);
      check(`${way} when the copy fails: nothing is erased, and there is no question`, picture(c) === before && !question());
    } finally {
      c.hand.refuseCopies(false);
    }
  }

  {
    const b = await open(stored(services()));
    const { step } = stepping(b, check);
    await b.hand.rightClick(GROUND);
    check(`the menu on a group: ${rows().join(", ")}`, rows().includes("deleteSelectedElements") && !rows().some((name) => NOT_FOR_BOB.includes(name)));
    check("a right click on a group selects what it holds", ["g-group", "p-body", "q-body", "a"].every((id) => isIn(b, id)));
    await b.hand.key("Delete");
    check(`Delete with the menu open: BOB asks, and the menu is gone: ${rows().length} rows`, question() !== null && rows().length === 0);
    b.bob.answer("cancel");
    await b.hand.quiet();
    await b.hand.rightClick(GROUND);
    check("it opens again", rows().length > 0);
    await b.hand.key("Escape");
    await b.hand.click([600, 260]);
    check("the menu closes on a press elsewhere", rows().length === 0);
    await b.hand.rightClick(GROUND);
    await spoil(b);
    check(`the rules are at work after a right click: ${b.wrong().join("; ") || "whole"}`, b.wrong().length === 0);
    await b.hand.click([600, 260]);
    await b.hand.rightClick(middle(bodyOf(b, "p")));
    beforeCopy(b);
    await step("Duplicate in the menu", () => menuRow(b, "duplicateSelection"));
    check(`the copy is a piece of its own: ${bodies(b).map((e) => bobOf(e)?.owner).join(", ")}`, new Set(bodies(b).map((e) => bobOf(e)?.owner)).size === 3);
    // On its line: it is not filled.
    await b.hand.rightClick([600, 92]);
    check(`the menu on a shape is Excalidraw's own: ${rows().length} rows`, rows().includes("copyStyles"));
  }
  {
    // At the lowest right corner of the group with the group in the lowest right corner of the canvas.
    const b = await open(stored(services()));
    const { width, height, zoom } = b.editor.getAppState();
    b.editor.updateScene({ appState: { scrollX: width / zoom.value - 485, scrollY: height / zoom.value - 265 } });
    await b.hand.quiet();
    await b.hand.rightClick([475, 255]);
    const [menu, canvas] = [document.querySelector(".context-menu")?.getBoundingClientRect(), document.querySelector(".canvas")!.getBoundingClientRect()];
    check(`the menu lies in the canvas: ${menu?.right} of ${canvas.right}, ${menu?.bottom} of ${canvas.bottom}`, menu !== undefined && menu.right <= canvas.right && menu.bottom <= canvas.bottom);
  }
};

const eraser: Scenario = async ({ open, check }) => {
  const b = await open(stored(services()));
  const { step } = stepping(b, check);
  const before = picture(b);
  const p = middle(bodyOf(b, "p"));
  await tool(b, "e");
  await step("a stroke across a piece in a group", () => b.hand.drag(moved(p, -80, 0), moved(p, 80, 10)));
  check("the piece is erased, and the group and the other piece are not", bodies(b).map((e) => e.id).join() === "q-body" && live(b).some((e) => e.id === "g-group"));
  await step("a stroke on the ground of the group", () => b.hand.drag(GROUND, moved(GROUND, 60, 5)));
  check("the group is still there", live(b).some((e) => e.id === "g-group"));
  await tool(b, "v");
  // With Caps Lock on, a letter is a capital without Shift.
  for (const [what, from, key] of [["beside the group", [560, 300], "e"], ["on the group", GROUND, "e"], ["on the group", GROUND, "E"], ["on the group", GROUND, "0"]] as const) {
    const there = live(b).length;
    await b.hand.drag(from, moved(from, -20, 0), {}, async () => {
      await b.hand.key(key);
      for (const x of [460, 400, 300, 200]) await b.hand.moveOn([x, 235]);
    });
    check(`"${key}" in the middle of a drag ${what}: ${live(b).length} of ${there} are there, and the tool is ${b.bob.view().tool}`, live(b).length === there && b.bob.view().tool === "selection");
    if (placeOf(the(b, "g-group")) !== "0 0 480 260") await b.hand.undo();
  }
  await step("drag the group", () => b.hand.drag(GROUND, moved(GROUND, 30, 40)));
  check(`the group moves again, with what it holds: ${placeOf(the(b, "g-group"))}`, the(b, "g-group").y === 40 && bodyOf(b, "q").y === 140);
  await b.hand.undo();
  for (let n = 0; n < 3 && picture(b) !== before; n++) await b.hand.undo();
  check("undone, the piece is back", picture(b) === before);
};

const wrapping: Scenario = async ({ open, check }) => {
  const newGroup = (b: Bench) => live(b).find((e) => roleOf(e) === "group" && !["g-group", "outer-group", "inner-group"].includes(e.id));
  const wrap = (b: Bench) => b.hand.key("g", { metaKey: true });
  {
    const b = await open(stored(pair()));
    const { step } = stepping(b, check);
    const [before, p, q] = [picture(b), bodyOf(b, "p"), bodyOf(b, "q")];
    await wrap(b);
    check("Cmd+G with nothing selected does nothing", picture(b) === before && b.changes() === 0);
    await b.hand.click(middle(p));
    await b.hand.click(middle(q), { shiftKey: true });
    await step("Cmd+G with two pieces selected", () => wrap(b));
    const made = newGroup(b);
    check(`a group lies around them: ${made && placeOf(made)}`, made !== undefined && placeOf(made) === placeOf({ x: p.x - 24, y: -44, width: q.x + q.width - p.x + 48, height: p.height + 68 }));
    if (!made) return;
    const owner = bobOf(made)!.owner;
    check("it is plain, and selected with all that it holds", (bobOf(made) as { group?: string }).group === "plain" && [made.id, "p-body", "q-body", "a"].every((id) => isIn(b, id)));
    check("its name is asked for", b.bob.view().naming === owner);
    const after = picture(b);
    await b.hand.key("g", { metaKey: true, repeat: true });
    check("with the key held down there is still one group", picture(b) === after);
    await step("Cmd+Z right after it", b.hand.undo);
    check("one undo takes it away, and the field with it", picture(b) === before && b.bob.view().naming === null && !nameField());
    check("the focus is with the drawing", hasFocus());
    await step("redo", b.hand.redo);
    check("one redo brings it back, and does not ask for its name again", picture(b) === after && !nameField());
    await b.hand.undo();
    await wrap(b);
    await step("undo by its button", () => b.hand.push(button("undo")));
    check("that takes it away as well", picture(b) === before && b.bob.view().naming === null);
    await b.hand.redo();
    // Between the pieces, under the arrow and away from the grips.
    const ground: Spot = [p.x + p.width + 60, p.y + p.height - 10];
    await step("drag it", () => b.hand.drag(ground, moved(ground, 40, 150)));
    const by = ["p", "q"].map((id) => bodyOf(b, id).y - (id === "p" ? p : q).y).join(" and ");
    check(`both pieces go along, by ${by}, and so does the arrow`, by === "150 and 150" && joined(b, arrows(b)[0]));
  }
  for (const [what, key, held] of [["Enter", "Enter", {}], ["Cmd+G", "g", { metaKey: true }]] as const) {
    const b = await open(stored(pair()));
    await b.hand.rightClick(middle(bodyOf(b, "p")));
    check(`the right-click menu is open, then ${what}: ${rows().length} rows`, rows().length > 0);
    await b.hand.key(key, held);
    check(`${what}: the name field is there, and the menu is gone`, nameField() !== null && rows().length === 0);
  }
  // A name that is asked for in another way. The last step is a drag.
  const ways: Record<string, (b: Bench) => Promise<unknown>> = {
    Enter: (b) => b.hand.key("Enter"),
    "a double click": (b) => b.hand.doubleClick(middle(bodyOf(b, "p"))),
  };
  for (const [way, begin] of Object.entries(ways)) {
    const b = await open(stored(pair()));
    const before = picture(b);
    const p = middle(bodyOf(b, "p"));
    await b.hand.drag(p, moved(p, 0, 90));
    const after = picture(b);
    await begin(b);
    await b.hand.fill("Typed");
    await b.hand.undo();
    check(`${way}, then a letter: Cmd+Z is for the words in the field`, nameField()?.value === "Typed" && picture(b) === after);
    await b.hand.fill("Cache");
    await b.hand.undo();
    check(`${way}: also when they are the old ones again`, nameField() !== null && picture(b) === after);
    await b.hand.key("Escape");
    await begin(b);
    check(`${way} opens the field`, nameField() !== null);
    await b.hand.redo();
    check(`${way}: Cmd+Shift+Z is the field's`, nameField() !== null && picture(b) === after);
    await b.hand.undo();
    check(`${way}, and Cmd+Z at once: the field is gone, and the drag is undone`, !nameField() && picture(b) === before && hasFocus());
  }
  {
    const b = await open(stored(services()));
    const { step } = stepping(b, check);
    await b.hand.click(GROUND);
    await b.hand.click([600, 92], { shiftKey: true });
    await step("Cmd+G with a group and a box", () => wrap(b));
    const made = newGroup(b);
    check(`it lies around both: ${made && placeOf(made)}`, made !== undefined && placeOf(made) === placeOf({ x: -24, y: -44, width: 688, height: 328 }));
    check("the group in it takes the colour of an inner one", the(b, "g-group").backgroundColor === groupColours("dark", 1).fill && isUnder(b));
  }
  {
    const b = await open(stored(services()));
    const { step } = stepping(b, check);
    const outer = placeOf(the(b, "g-group"));
    await b.hand.click(middle(bodyOf(b, "p")));
    await step("Cmd+G with one of the two pieces in a group", () => wrap(b));
    const made = newGroup(b);
    check("the new group lies in the old one, which is as it was", made !== undefined && contentsOf("g-group", live(b)).has(made.id) && placeOf(the(b, "g-group")) === outer);
    check("and holds that piece alone", made !== undefined && contentsOf(made.id, live(b)).has("p-body") && !contentsOf(made.id, live(b)).has("q-body"));
  }
};

const GRIPS = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
const gripping: Scenario = async ({ open, check }) => {
  /** Where a grip lies on a box. */
  const on = ({ x, y, width, height }: Omit<Box, "id">, grip: Grip): Spot => [
    x + (grip.includes("e") ? width : grip.includes("w") ? 0 : width / 2),
    y + (grip.includes("s") ? height : grip.includes("n") ? 0 : height / 2),
  ];
  const outline = () => document.querySelector<HTMLElement>(".new-size");
  const inside = (b: Bench) => ["p-body", "q-body", "a"].map((id) => placeOf(the(b, id))).join("; ");
  const b = await open(stored(services()));
  const { step } = stepping(b, check);
  check("no grips without a selected group", document.querySelectorAll(".grip").length === 0);
  await b.hand.click(middle(bodyOf(b, "p")));
  check("nor on a piece", document.querySelectorAll(".grip").length === 0);
  await b.hand.click(GROUND);
  check(`a selected group has ${document.querySelectorAll(".grip").length} grips`, document.querySelectorAll(".grip").length === 8);

  const [first, contents] = [the(b, "g-group"), inside(b)];
  for (const grip of GRIPS) {
    const [before, changes] = [picture(b), b.changes()];
    const from = on(first, grip);
    const wanted = resized(first, grip, 30, 20);
    let shown = "";
    await step(`${grip}: drag it by 30 and 20`, () =>
      b.hand.drag(from, moved(from, 30, 20), {}, () => {
        const box = outline()?.getBoundingClientRect();
        const { zoom } = b.editor.getAppState();
        shown = `${Math.round((box?.width ?? 0) / zoom.value)} by ${Math.round((box?.height ?? 0) / zoom.value)}`;
        check(`${grip}: the board changes only at the end`, picture(b) === before);
        check(`${grip}: no bar lies over the outline: ${barWords() || "none"}`, barWords() === "");
      }),
    );
    check(`${grip}: an outline showed ${shown}`, shown === `${wanted.width} by ${wanted.height}` && !outline());
    check(`${grip}: the group is ${placeOf(the(b, "g-group"))}`, placeOf(the(b, "g-group")) === placeOf(wanted));
    check(`${grip}: what lies in it stays`, inside(b) === contents);
    check(`${grip}: the bar is back: ${barWords()}`, barWords() !== "");
    check(`${grip}: the group is still selected, with what it holds`, ["g-group", "p-body", "q-body", "a"].every((id) => isIn(b, id)));
    check(`${grip}: one change to save: ${b.changes() - changes}`, b.changes() - changes === 1);
    check(`${grip}: the focus stays with the drawing`, hasFocus());
    await step(`${grip}: undo`, b.hand.undo);
    check(`${grip}: one undo takes it back`, picture(b) === before);

    await step(`${grip}: drag it, and Escape`, () => b.hand.drag(from, moved(from, 40, 40), {}, () => b.hand.key("Escape")));
    check(`${grip}: Escape leaves it as it was`, picture(b) === before && !outline() && isIn(b, "g-group") && barWords() !== "");
  }
  {
    const from = on(first, "se");
    await step("se: far up and to the left", () => b.hand.drag(from, [-100, -100]));
    check(`no smaller than 120 by 80: ${placeOf(the(b, "g-group"))}`, placeOf(the(b, "g-group")) === "0 0 120 80");
    await b.hand.undo();
    const before = picture(b);
    await b.hand.drag(from, from);
    await b.hand.undo();
    check("a press on a grip without a drag is no step", picture(b) !== before || button("undo").disabled);
  }
  // The release of a drag can get lost. What comes next is something new, and does not end it.
  const nexts: Record<string, (c: Bench) => Promise<unknown>> = {
    "a press on the group": (c) => c.hand.click(moved(GROUND, -40, 0)),
    "the window loses the focus": async (c) => {
      window.dispatchEvent(new Event("blur"));
      await c.hand.quiet();
    },
  };
  for (const [next, act] of Object.entries(nexts)) {
    const c = await open(stored(services()));
    await c.hand.click(GROUND);
    const [before, from] = [picture(c), on(first, "se")];
    await c.hand.grab(from, moved(from, 40, 40));
    check(`a drag without its release: the outline shows, then ${next}`, outline() !== null);
    await act(c);
    check(`${next}: the outline is gone, and the group as it was: ${placeOf(the(c, "g-group"))}`, !outline() && picture(c) === before);
    await c.hand.drag(from, moved(from, 40, 40));
    check(`${next}: the grip can be dragged again: ${placeOf(the(c, "g-group"))}`, placeOf(the(c, "g-group")) === "0 0 520 300");
  }
  {
    // Scrolled and zoomed out, the grips are where the group is.
    const c = await open(stored(services()));
    await c.hand.click(GROUND);
    c.editor.updateScene({ appState: { scrollX: 300, scrollY: 200, zoom: { value: 0.5 as never } } });
    await c.hand.quiet();
    const from = on(first, "se");
    await c.hand.drag(from, moved(from, 60, 40));
    check(`at half the size: ${placeOf(the(c, "g-group"))}`, placeOf(the(c, "g-group")) === "0 0 540 300");

    const grip = [...document.querySelectorAll<HTMLElement>(".grip")].filter((e) => e.tabIndex >= 0);
    check(`${grip.length} of the grips is reached with the Tab key: "${grip[0]?.getAttribute("aria-label")}"`, grip.length === 1);
    grip[0]?.focus();
    const before = the(c, "g-group");
    await c.hand.key("ArrowRight");
    await c.hand.key("ArrowDown");
    const after = the(c, "g-group");
    check(`two arrow keys on it: ${placeOf(before)}, then ${placeOf(after)}`, after.width > before.width && after.height > before.height && after.x === before.x);
    await c.hand.undo();
    await c.hand.undo();
    check("each was a step", placeOf(the(c, "g-group")) === placeOf(before));

    grip[0]?.focus();
    await c.hand.hold("ArrowRight");
    await c.hand.key("Shift");
    check(`another key let go of meanwhile ends nothing: ${placeOf(the(c, "g-group"))}`, placeOf(the(c, "g-group")) === placeOf(before) && outline() !== null);
    await c.hand.hold("ArrowRight");
    await c.hand.letUp("ArrowRight");
    check(`letting go of the arrow key does: ${placeOf(the(c, "g-group"))}`, the(c, "g-group").width === before.width + 20 && !outline());
    await c.hand.undo();
    check("the row is one step", placeOf(the(c, "g-group")) === placeOf(before));

    grip[0]?.focus();
    await c.hand.hold("ArrowRight");
    await c.hand.key("Escape");
    await c.hand.letUp("ArrowRight");
    check("Escape gives up the new size, and the focus stays on the grip", placeOf(the(c, "g-group")) === placeOf(before) && document.activeElement === grip[0]);
    await c.hand.key("Escape");
    check("Escape again gives the focus to the drawing, and the group stays selected", hasFocus() && isIn(c, "g-group"));
    for (const key of ["Delete", "Backspace"]) {
      grip[0]?.focus();
      await c.hand.key(key);
      check(`${key} on the grip asks as on the canvas: "${question()?.querySelector("p")?.textContent}"`, question() !== null);
      c.bob.answer("cancel");
      await c.hand.quiet();
    }
  }
  {
    const c = await open(stored([...group("g", "plain", "Services", 0, 0, 0, 320, 200), box("box", 400, 0)]));
    await c.hand.click([160, 150]);
    document.querySelector<HTMLElement>('.grip[tabindex="0"]')?.focus();
    await c.hand.key("Delete");
    check("Delete on the grip of an empty group: it goes, and the focus is with the drawing", live(c).map((e) => e.id).join() === "box" && hasFocus());
  }
  for (const kind of ["right-angle", "straight"]) {
    // An arrow to the group itself follows its side.
    const from = piece("r", "worker", "Worker", 616, 60);
    const c = await open(stored([...group("g", "plain", "Services", 0, 0, 0, 480, 260), ...from]));
    for (const key of kind === "straight" ? ["a", "a"] : ["a"]) await tool(c, key);
    await c.hand.drag([632, 104], [486, 130]);
    await tool(c, "v");
    check(`${kind}: the arrow joins ${ends(arrows(c)[0]).join(" and ")}`, ends(arrows(c)[0]).join() === "r-body,g-group");
    await c.hand.click([240, 200]);
    const [before, tipWas] = [placeOf(the(c, "g-group")), tip(arrows(c)[0]!, "end")];
    const at = on(the(c, "g-group"), "e");
    const now = stepping(c, check);
    await now.step(`${kind}: make the group narrower`, () => c.hand.drag(moved(at, 0, 0), moved(at, -100, 0)));
    const off = gap(arrows(c)[0]!, "end", the(c, "g-group"));
    check(`${kind}: the arrow ends ${off.toFixed(1)} from its side`, the(c, "g-group").width === 380 && off > 0 && off < 12);
    await now.step(`${kind}: undo`, c.hand.undo);
    // Excalidraw's undo works out the end of a straight arrow anew, a little beside where the hand let go of it.
    const tipIs = tip(arrows(c)[0]!, "end");
    const beside = Math.hypot(tipIs.x - tipWas.x, tipIs.y - tipWas.y);
    check(`${kind}: one undo takes back both, the arrow's end to within ${beside.toFixed(2)}`, placeOf(the(c, "g-group")) === before && beside < 1);
  }
  for (const [what, at] of [["a group", GROUND], ["a piece", null], ["a piece and a box", null]] as const) {
    // Excalidraw's own handles, which BOB cannot take off the screen.
    const c = await open(stored(services()));
    await c.hand.click(at ?? middle(bodyOf(c, "p")));
    if (what === "a piece and a box") await c.hand.click([600, 92], { shiftKey: true });
    const chosen = live(c).filter((e) => isIn(c, e.id));
    const { x, y, width, height } = enclosing(chosen);
    // So far up that the bar has room only below: above, it lies over the round handle.
    // And beside that handle lies a box, which the arrow button there would cover: so it stays away.
    const beside = make([box("beside", x + width / 2 + 9, y - 80)]);
    c.editor.updateScene({ elements: [...c.editor.getSceneElementsIncludingDeleted(), ...beside], appState: { scrollY: 104 / c.editor.getAppState().zoom.value - y } });
    await c.hand.quiet();
    const before = [picture(c), Object.keys(c.editor.getAppState().selectedElementIds).sort().join()];
    // Two corners, and the round one above the middle. The cursor says where each of them is.
    const near: [Spot, number, number][] = [[[x - 16, y - 16], 16, 16], [[x + width, y + height], 16, 16], [[x + width / 2 - 4, y - 44], 8, 40]];
    const found: Spot[] = [];
    for (const [[left, top], across, down] of near) {
      const spots = Array.from({ length: Math.floor(across / 4) * Math.floor(down / 4) }, (_, n): Spot => [left + 4 * (n % (across / 4)), top + 4 * Math.floor(n / (across / 4))]);
      for (const spot of spots) {
        const { clientX, clientY } = c.hand.onScreen(spot);
        // BOB's grips lie over some of them.
        if (!(document.elementFromPoint(clientX, clientY) instanceof HTMLCanvasElement) || !/resize|grab/.test(await c.hand.hover(spot))) continue;
        found.push(spot);
        break;
      }
    }
    for (const spot of found) {
      await c.hand.click(spot);
      await c.hand.drag(spot, moved(spot, 30, 30));
    }
    const after = [picture(c), Object.keys(c.editor.getAppState().selectedElementIds).sort().join()];
    check(`${what}: a press and a drag on ${found.length} of Excalidraw's handles change nothing, and the selection stays`, found.length > (what === "a group" ? 0 : 1) && after.join() === before.join());
  }
};

const nesting: Scenario = async ({ open, check }) => {
  const small = () => [
    ...group("outer", "vpc", "Outer", 0, 0, 0, 420, 340),
    ...group("inner", "subnet", "Inner", 0, 480, 40, 240, 200),
    ...piece("p", "service", "Service", 540, 100),
  ];
  const b = await open(stored(small()));
  const { step, back } = stepping(b, check);
  const places = () => ["outer-group", "inner-group", "p-body"].map((id) => [the(b, id).x, the(b, id).y]);
  const by = (before: number[][]) => places().map(([x, y], n) => `${Math.round(x! - before[n]![0]!)} ${Math.round(y! - before[n]![1]!)}`).join(", ");
  const drag = async (what: string, from: Spot, dx: number, dy: number) => {
    const before = places();
    await step(what, () => b.hand.drag(from, moved(from, dx, dy)));
    check(`${what}: the groups lie under the piece`, isUnder(b));
    return by(before);
  };
  const into = await drag("drag a group into another", [700, 220], -400, 60);
  check(`the inner one and its piece moved: ${into}`, into === "0 0, -400 60, -400 60");
  check("it lies in the other", contentsOf("outer-group", live(b)).has("inner-group") && contentsOf("outer-group", live(b)).has("p-body"));
  check("it has the colour of an inner group", the(b, "inner-group").backgroundColor === groupColours("dark", 1).fill);
  const all = await drag("drag the outer one", [30, 320], 60, 30);
  check(`all moved: ${all}`, all === "60 30, 60 30, 60 30");
  const p = middle(bodyOf(b, "p"));
  const out = await drag("drag the piece out", p, 440, -40);
  check(`the piece alone moved: ${out}`, out === "0 0, 0 0, 440 -40");
  const without = await drag("drag the outer one again", [90, 350], -40, -20);
  check(`the piece stays: ${without}`, without === "-40 -20, -40 -20, 0 0");
  await back("undo", "the last drag");
  await back("undo", "the drag of the piece");
  check("it lies in the group again", contentsOf("inner-group", live(b)).has("p-body"));
};

/** The words on the buttons of the bar, or nothing when no bar shows. */
export const barWords = () => [...document.querySelectorAll<HTMLElement>(".selection-bar button")].filter((e) => e.checkVisibility()).map((e) => e.textContent).join(", ");
/** A button or a row of BOB's over the drawing, by its words. */
const overButton = (words: string): HTMLElement => {
  const found = [...document.querySelectorAll<HTMLElement>(".layer button")].find((e) => e.checkVisibility() && e.textContent === words);
  if (!found) throw new Error(`Nothing over the drawing says "${words}". The bar: ${barWords() || "none"}.`);
  return found;
};
const nameField = () => document.querySelector<HTMLInputElement>(".name-field");
const barWindow = () => document.querySelector<HTMLElement>(".selection-window");
/** What a piece or a group says of itself, by the id of its body or its rectangle. */
const saysOf = (b: Bench, id: string) => bobOf(the(b, id)) as Body | Group;
/** How far two boxes on the screen lie apart by their middles. */
const beside = (a: Element | null, to: OnScreen): number => {
  const { x = 0, y = 0, width = 0, height = 0 } = a?.getBoundingClientRect() ?? {};
  return Math.hypot(x + width / 2 - to.clientX, y + height / 2 - to.clientY);
};

const barring: Scenario = async ({ open, check }) => {
  /** One change to save and one step for undo, which takes back just that. */
  const once = async (b: Bench, what: string, doing: () => unknown, holds: () => boolean) => {
    const { step } = stepping(b, check);
    const [before, changes] = [picture(b), b.changes()];
    await step(what, doing);
    const after = picture(b);
    check(`${what}: it is done, as one change: ${b.changes() - changes}`, holds() && after !== before && b.changes() - changes === 1);
    await step(`${what}: undo`, b.hand.undo);
    check(`${what}: one undo takes it back`, picture(b) === before);
    await step(`${what}: redo`, b.hand.redo);
    check(`${what}: and one redo brings it again`, picture(b) === after);
    await b.hand.undo();
  };

  {
    const b = await open(stored(pair()));
    const p = middle(bodyOf(b, "p"));
    const caption = () => the(b, "p-caption");
    check(`nothing is selected, and there is no bar: ${barWords()}`, barWords() === "");
    await b.hand.click(p);
    check(`the bar of a piece: ${barWords()}`, barWords() === "Rename, Cache, Note, Draw it, Duplicate, Delete");
    let during = "";
    await b.hand.drag(p, moved(p, 0, 40), {}, () => void (during = barWords()));
    check(`it hides while the piece is dragged${during}, and is there again: ${barWords()}`, during === "" && barWords() !== "");
    await b.hand.undo();

    const ways: Record<string, () => Promise<unknown>> = {
      Enter: () => b.hand.key("Enter"),
      "a double click": () => b.hand.doubleClick(p),
      "a double click on the caption": () => b.hand.doubleClick(middle(caption())),
      Rename: () => b.hand.push(overButton("Rename")),
    };
    for (const [way, opens] of Object.entries(ways)) {
      await b.hand.click(p);
      await opens();
      const field = nameField();
      check(`${way} opens the name: "${field?.value}"`, field?.value === "Cache" && document.activeElement === field && field.selectionEnd === 5);
      const off = beside(field, b.hand.onScreen(middle(caption())));
      check(`${way}: the field lies over the caption, ${off.toFixed(1)} beside it, and there is no bar`, off < 2 && barWords() === "");
      if (!field) continue;
      await once(
        b,
        `${way}: a new name`,
        async () => {
          await b.hand.fill("  Hot   links ");
          await b.hand.key("Enter");
          // Held down, the key comes again when the field has gone.
          await b.hand.key("Enter", { repeat: true });
        },
        () => saysOf(b, "p-body").label === "Hot links" && caption().text === "Hot links",
      );
      check(`${way}: the field is gone, and the drawing has the focus`, !nameField() && hasFocus());
    }
    const before = [picture(b), b.changes()].join();
    for (const [what, typed, key] of [["Escape", "Something else", "Escape"], ["no name", "   ", "Enter"], ["the same name", "Cache", "Enter"]] as const) {
      await b.hand.click(p);
      await b.hand.key("Enter");
      await b.hand.fill(typed);
      await b.hand.key(key);
      check(`${what} changes nothing`, !nameField() && [picture(b), b.changes()].join() === before);
    }
    await b.hand.key("Enter", { repeat: true });
    check("nor does a held Enter open the field", !nameField());

    // The Tab key goes on from the field, and is not pulled back to the button that opened it.
    const [rename, next] = [overButton("Rename"), document.querySelector<HTMLElement>(".main-menu-trigger")];
    rename.focus();
    if (await b.hand.key("Enter")) rename.click();
    await b.hand.quiet();
    await b.hand.fill("Kept by Tab");
    next?.focus();
    await b.hand.quiet();
    check(`Tab out of the field keeps the name, and the focus is where it went: ${document.activeElement?.className}`, saysOf(b, "p-body").label === "Kept by Tab" && document.activeElement === next);
    await b.hand.undo();

    // A press on something else ends the field first.
    await b.hand.click(p);
    await b.hand.key("Enter");
    await b.hand.fill("Kept by a press");
    await b.hand.click(middle(bodyOf(b, "q")));
    check(`a press on another piece keeps the name, and selects that piece: ${selected(b)}`, saysOf(b, "p-body").label === "Kept by a press" && selected(b) === "q" && !nameField());
    await b.hand.undo();
    await b.hand.undo();
  }
  {
    // What is named can go away under the field.
    const b = await open(stored(apart()));
    b.bob.name("q");
    await b.hand.quiet();
    check("the field is open", nameField() !== null);
    await b.hand.fill("Too late");
    const whole = all(b);
    b.editor.updateScene({ elements: all(b).map((e) => (e.id.startsWith("q-") ? newElementWith(e as never, { isDeleted: true } as never) : e)) as never, captureUpdate: "IMMEDIATELY" });
    await b.hand.quiet();
    check(`it goes with its piece: ${b.bob.view().naming}`, !nameField() && b.bob.view().naming === null);
    b.editor.updateScene({ elements: whole.map((e) => newElementWith(e as never, {}, true)) as never, captureUpdate: "IMMEDIATELY" });
    await b.hand.quiet();
    check("and does not come back with it", bodies(b).length === 2 && !nameField());
    const [now, { warn }] = [picture(b), console];
    const said: unknown[] = [];
    console.warn = (...words: unknown[]) => said.push(words);
    try {
      b.bob.change("nobody", { label: "Nobody" });
      b.bob.name("nobody");
      await b.hand.quiet();
      check("a name for a piece that is not there does nothing", picture(b) === now && said.length === 0 && !nameField());
    } finally {
      console.warn = warn;
    }
  }
  {
    // Another technology.
    const b = await open(stored(pair()));
    const line = JSON.stringify(arrows(b)[0]?.points);
    await b.hand.click(middle(bodyOf(b, "p")));
    await b.hand.push(overButton("Cache"));
    const found = [...(barWindow()?.querySelectorAll("li button") ?? [])].map((e) => e.textContent);
    check(`the window has ${found.length} parts, the generic one first: ${found.slice(0, 3).join(", ")}`, found[0] === "Cache" && found.includes("Redis"));
    await once(
      b,
      "Cache becomes Redis",
      () => b.hand.push(overButton("Redis")),
      () => {
        const body = saysOf(b, "p-body") as Body;
        const isShown = the(b, "p-caption").text === "Redis" && the(b, "p-icon").fileId === iconOf(body) && iconOf(body) in b.editor.getFiles();
        return body.catalogue === "redis" && body.label === "Redis" && isShown && joined(b, arrows(b)[0]) && JSON.stringify(arrows(b)[0]?.points) === line;
      },
    );
    check("the window is closed, and the drawing has the focus", !barWindow() && hasFocus());

    b.bob.change("p", { label: "Link cache" });
    await b.hand.quiet();
    await b.hand.push(overButton("Cache"));
    await b.hand.fill("valkey");
    // The search takes the first that it finds.
    await b.hand.key("Enter");
    const { label, technology } = saysOf(b, "p-body") as Body;
    check(`a name of the learner's own stays: "${label}", ${technology}`, label === "Link cache" && technology === "Valkey");
  }
  {
    // A note, on a piece and on a group.
    const b = await open(stored(services()));
    const dots = () => document.querySelectorAll(".note-dot").length;
    for (const [what, at, id] of [["a piece", middle(bodyOf(b, "p")), "p-body"], ["a group", GROUND, "g-group"]] as const) {
      await b.hand.click(at);
      await once(
        b,
        `a note on ${what}`,
        async () => {
          await b.hand.push(overButton("Note"));
          await b.hand.fill(" Twelve servers,\nin Dublin ");
          // In a field of BOB's these are for the words in it.
          const chosen = selected(b);
          for (const key of ["a", "z", "Backspace"]) await b.hand.key(key, { metaKey: true });
          check(`${what}: Cmd+A, Cmd+Z and Cmd+Backspace in the note leave the drawing alone`, selected(b) === chosen && document.querySelector(".Modal, .confirm-dialog") === null && barWindow() !== null);
          await b.hand.key("Escape");
        },
        () => saysOf(b, id).note === "Twelve servers,\nin Dublin" && dots() === 1,
      );
      check(`${what}: without its note there is no dot: ${dots()}`, dots() === 0);
    }
    check(`the bar of a group: ${barWords()}`, barWords() === "Rename, Group, Note, Duplicate, Delete");
    await once(
      b,
      "a group becomes a service boundary",
      async () => {
        await b.hand.push(overButton("Group"));
        await b.hand.push(overButton("Service boundary"));
      },
      () => (saysOf(b, "g-group") as Group).group === "boundary" && saysOf(b, "g-group").label === "Services" && the(b, "g-group").strokeStyle === "dashed",
    );
    for (const [what, opens] of [["on its ground", () => b.hand.doubleClick(GROUND)], ["on its tag", () => b.hand.doubleClick(middle(the(b, "g-tag")))]] as const) {
      await opens();
      const off = beside(nameField(), b.hand.onScreen(middle(the(b, "g-tag"))));
      check(`a double click ${what} opens the group's name: "${nameField()?.value}"`, nameField()?.value === "Services" && Math.abs(off) < 40);
      await b.hand.key("Escape");
      check(`${what}: the group is still selected, with what it holds`, ["g-group", "p-body", "q-body", "a"].every((each) => isIn(b, each)));
    }

    const before = live(b).length;
    await b.hand.click(GROUND);
    await once(
      b,
      "Duplicate a group with what it holds",
      () => b.hand.push(overButton("Duplicate")),
      () => live(b).filter((e) => roleOf(e) === "group").length === 2 && bodies(b).length === 4 && arrows(b).length === 2 && live(b).length === 2 * before - 1 && new Set(bodies(b).map((e) => bobOf(e)?.owner)).size === 4,
    );
    await b.hand.click(GROUND);
    await b.hand.push(overButton("Delete"));
    check("Delete asks about a group that holds something", question() !== null && live(b).length === before);
    b.bob.answer("cancel");
    await b.hand.quiet();

    await b.hand.click(middle(bodyOf(b, "p")));
    await b.hand.click(middle(bodyOf(b, "q")), { shiftKey: true });
    check(`the bar of two pieces: ${barWords()}`, barWords() === "Group, Duplicate, Delete");
    await b.hand.push(overButton("Group"));
    check(`"Group" asks for a name: "${nameField()?.value}"`, nameField()?.value === "Group" && document.activeElement === nameField());
    await b.hand.fill("Pair");
    await b.hand.key("Enter");
    check(`the new group is called ${saysOf(b, live(b).find((e) => roleOf(e) === "group" && e.id !== "g-group")?.id ?? "g-group").label}`, live(b).some((e) => e.text === "Pair"));
    await b.hand.click([600, 92]);
    check(`a box drawn by hand has no bar: ${barWords()}`, barWords() === "" && isIn(b, "box"));
  }
};

/** The four labels of "URL shortener", and what else there is to write in. */
const writing: Scenario = async ({ open, check }) => {
  const editing = (b: Bench): El | null => b.editor.getAppState().editingTextElement;
  for (const id of ["open", "count", "lookup", "miss"]) {
    for (const where of ["its label", "the edge of its label", "its line"]) {
      const b = await open(BOARDS["URL shortener"]!());
      const label = live(b).find((e) => e.containerId === id)!;
      const [line, before] = [the(b, id), picture(b)];
      const spots: Record<string, Spot> = { "its label": middle(label), "the edge of its label": [label.x + 3, label.y + 4], "its line": nearEnd(line) };
      await b.hand.doubleClick(spots[where]!);
      check(`"${label.text}", ${where}: a double click opens "${editing(b)?.text}"`, editing(b)?.id === label.id);
      await b.hand.key("Escape");
      check(`"${label.text}", ${where}: Escape leaves everything as it was`, picture(b) === before && !editing(b));
    }
  }
  {
    // Waits and Later, and a label on an arrow that has none.
    const b = await open(stored(pair()));
    const line = () => arrows(b)[0]!;
    await b.hand.click(middleOfLine(line()));
    check(`the bar of an arrow: ${barWords()}`, barWords() === "Waits, Later");
    const holds = () => [...document.querySelectorAll('.selection-bar [aria-pressed="true"]')].map((e) => e.textContent).join();
    check(`it says that the arrow ${holds()}`, holds() === "Waits");
    const { step } = stepping(b, check);
    const [before, changes] = [line().strokeStyle, b.changes()];
    await step("Later", () => b.hand.push(overButton("Later")));
    check(`the arrow is ${line().strokeStyle}, as one change, and still selected: ${holds()}`, line().strokeStyle === "dashed" && b.changes() - changes === 1 && holds() === "Later" && joined(b, line()));
    await step("Later again", () => b.hand.push(overButton("Later")));
    check("pressed again, it is no change", b.changes() - changes === 1);
    await step("undo", b.hand.undo);
    check(`one undo: ${line().strokeStyle}`, line().strokeStyle === before);
    await step("redo", b.hand.redo);
    await step("a double click on the dashed arrow, and words", async () => {
      await b.hand.doubleClick(middleOfLine(line()));
      await b.hand.type("on a write");
      check("no bar shows while they are typed", barWords() === "");
      await b.hand.key("Escape");
    });
    const label = live(b).find((e) => e.containerId === line().id);
    check(`the dashed arrow says "${label?.text}"`, label?.text === "on a write" && line().strokeStyle === "dashed");
  }
  {
    // A segment that the learner has moved is let go of by a double click on its middle, which is Excalidraw's own.
    const [p, q] = [piece("p", "service", "Service", 0, 0), piece("q", "database", "Links", 320, 240)];
    for (const words of [undefined, "reads"]) {
      const what = words ? "an arrow with words" : "an arrow without words";
      const b = await open(stored([arrow("a", p, q, words), ...p, ...q]));
      const fixed = () => (the(b, "a") as { fixedSegments?: unknown[] | null }).fixedSegments?.length ?? 0;
      /** The middle of its middle segment. */
      const mid = (): Spot => {
        const { x, y, points = [] } = the(b, "a");
        const [[x1 = 0, y1 = 0] = [], [x2 = 0, y2 = 0] = []] = points.slice(1, 3);
        return [x + (x1 + x2) / 2, y + (y1 + y2) / 2];
      };
      await b.hand.click(mid());
      await b.hand.drag(mid(), moved(mid(), 40, 0));
      check(`${what}: a segment was moved: ${fixed()}`, fixed() === 1);
      await b.hand.doubleClick(mid());
      if (words) check("a double click on them opens them, and the segment stays", editing(b)?.text === words && fixed() === 1);
      else check(`a double click on the segment lets go of it: ${fixed()}`, fixed() === 0 && !editing(b));
      await b.hand.key("Escape");
    }
  }
  {
    // An unfilled box in a group: inside it a press is one on the group, and so is a double click. Its line is the box.
    const b = await open(stored([...services(), box("in", 200, 170)]));
    const inside = the(b, "in");
    await b.hand.doubleClick(middle(inside));
    check(`a double click inside a box in a group is for the group: "${nameField()?.value}"`, nameField()?.value === "Services");
    await b.hand.key("Escape");
    await b.hand.doubleClick([inside.x, inside.y + 30]);
    check("one on the box's line writes in the box", editing(b)?.containerId === "in" && !nameField());
    await b.hand.key("Escape");
  }
  for (const what of ["a drag", "Delete"]) {
    // A piece that a newer BOB has made. This one cannot read it, and must not take it apart.
    const newer = piece("n", "service", "Newer", 0, 0).map((e) => ({ ...e, customData: { bob: { ...e.customData?.bob, v: 2 } } }) as never);
    const b = await open(stored([...newer, box("box", 300, 0)]));
    const parts = () => live(b).filter((e) => e.id !== "box").map((e) => [e.id, e.x, e.y]);
    const [before, at] = [parts(), middle(the(b, "n-body"))];
    await b.hand.doubleClick(at);
    check(`a double click on a newer BOB's piece opens nothing, and all of it is selected: ${chosenIn(b)}`, !nameField() && !editing(b) && chosenIn(b) === before.map(([id]) => id).sort().join());
    if (what === "a drag") await b.hand.drag(at, moved(at, 60, 40));
    else await b.hand.key("Delete");
    const by = new Set(parts().map(([, x, y], n) => `${Number(x) - Number(before[n]![1])} ${Number(y) - Number(before[n]![2])}`));
    check(`${what} takes all of it: ${parts().length} parts, moved by ${[...by].join(" and ") || "nothing"}`, what === "a drag" ? parts().length === 3 && [...by].join() === "60 40" : parts().length === 0);
  }
  {
    // The rings at loose ends.
    const b = await open(stored(apart()));
    const rings = () => document.querySelectorAll(".loose-end").length;
    await tool(b, "a");
    let during = -1;
    await b.hand.drag([80, 40], [200, 200], {}, () => void (during = rings()));
    await tool(b, "v");
    const end = tip(arrows(b)[0]!, "end");
    check(`no ring while the arrow is drawn, and one after: ${during}, then ${rings()}`, during === 0 && rings() === 1);
    check("it lies at the free end", beside(document.querySelector(".loose-end"), b.hand.onScreen([end.x, end.y])) < 1);
    await b.hand.click(nearEnd(arrows(b)[0]!));
    await b.hand.drag([end.x, end.y], [240, 170], {}, () => void (during = rings()));
    check(`none while its end is dragged, and one after: ${during}, then ${rings()}`, during === 0 && rings() === 1);
    const now = tip(arrows(b)[0]!, "end");
    await b.hand.drag([now.x, now.y], [336, 44]);
    check(`attached at both ends it has none: ${rings()}`, ends(arrows(b)[0]).join() === "p-body,q-body" && rings() === 0);
  }
};

/** What of Excalidraw's own controls for what is selected can be seen and pressed. */
const ownControls = () => {
  const found = [...document.querySelectorAll<HTMLElement>(".selected-shape-actions, .App-mobile-menu, .App-toolbar-content button")];
  return found.filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => e.getAttribute("aria-label") ?? e.className);
};

/** Excalidraw's layout for a phone. A narrow canvas has it, and a low one that is not wide. */
const narrow: Scenario = async ({ open, check }) => {
  const work = document.querySelector<HTMLElement>(".work");
  if (!work) throw new Error("There is no canvas to make smaller.");
  const isThere = (label: string) => ownControls().includes(label);
  const hasPanel = () => ownControls().some((name) => /App-mobile-menu|selected-shape-actions/.test(name));
  for (const [way, maxWidth, maxHeight] of [["a narrow canvas", "700px", ""], ["a low canvas", "940px", "460px"]] as const) {
    Object.assign(work.style, { maxWidth, maxHeight });
    try {
      const b = await open(stored(services()));
      b.editor.updateScene({ appState: { scrollX: 20, scrollY: 110, zoom: { value: 0.9 as never } } });
      await b.hand.quiet();
      await b.hand.click([600, 92]);
      check(`${way}: a box has Excalidraw's buttons: ${ownControls().join(", ")}`, ["Edit", "Duplicate", "Delete"].every(isThere) && !hasPanel());
      document.querySelector<HTMLElement>('.App-toolbar-content [aria-label="Edit"]')?.click();
      await b.hand.quiet();
      check(`${way}: and its panel`, hasPanel());
      await b.hand.push(document.querySelector<HTMLElement>('.App-toolbar-content [aria-label="Edit"]')!);
      await b.hand.click([600, 290]);
      await b.hand.click(middleOfLine(arrows(b)[0]!));
      check(`${way}, an arrow: Excalidraw's own button opens its style: ${barWords()}`, isThere("Edit") && !hasPanel() && barWords() === "Waits, Later");
      await b.hand.push(document.querySelector<HTMLElement>('.App-toolbar-content [aria-label="Edit"]')!);
      check(`${way}, an arrow: it shows`, hasPanel());
      // The panel covers the board, so more is selected by a key.
      document.querySelector<HTMLElement>(".excalidraw-container")?.focus();
      await b.hand.key("a", { metaKey: true });
      const things: Record<string, () => unknown> = { "all together": () => {}, "a group": () => b.hand.click(GROUND), "a piece": () => b.hand.click(middle(bodyOf(b, "p"))) };
      for (const [what, select] of Object.entries(things)) {
        // While everything is selected together, a press on one of them or between them keeps it so.
        if (what !== "all together") await b.hand.click([600, 290]);
        await select();
        check(`${way}, ${what}: none of them is left: ${ownControls().join(", ")}`, !["Edit", "Duplicate", "Delete"].some(isThere) && !hasPanel() && isThere("Undo"));
        const [bar, canvas] = [document.querySelector(".selection-bar")?.getBoundingClientRect(), document.querySelector(".canvas")!.getBoundingClientRect()];
        const met = bar && document.elementFromPoint(bar.left + bar.width / 2, bar.top + bar.height / 2)?.closest(".selection-bar");
        check(`${way}, ${what}: the bar is whole on the canvas, and nothing covers it: ${barWords()}`, Boolean(met) && barWords() !== "" && bar !== undefined && bar.left >= canvas.left && bar.right <= canvas.right && bar.top >= canvas.top && bar.bottom <= canvas.bottom);
      }
      const there = live(b).length;
      await b.hand.click([600, 290]);
      await b.hand.click(GROUND);
      const trash = document.querySelector<HTMLElement>('.App-toolbar-content [aria-label="Delete"]');
      const { x = 0, y = 0, width = 0, height = 0 } = trash?.getBoundingClientRect() ?? {};
      check(`${way}: where the trash button was, a press does not meet it`, trash !== null && width > 0 && !trash.contains(document.elementFromPoint(x + width / 2, y + height / 2)));
      await b.hand.push(overButton("Delete"));
      check(`${way}: the bar's Delete asks before a group goes: "${question()?.querySelector("p")?.textContent}", ${live(b).length} of ${there} are there`, question() !== null && live(b).length === there);
      b.bob.answer("cancel");
      await b.hand.quiet();
    } finally {
      Object.assign(work.style, { maxWidth: "", maxHeight: "" });
    }
  }
};

/** What is being typed when the learner leaves the board is saved with it. */
const leaving: Scenario = async ({ open, check }) => {
  const savedIn = (b: Bench, id: string) => (JSON.parse(b.snapshot().scene) as { elements: El[] }).elements.find((e) => e.id === id);
  const typings: Record<string, { begin: (b: Bench) => unknown; kept: (b: Bench) => unknown }> = {
    "a piece's name": { begin: (b) => b.bob.name("p"), kept: (b) => [savedIn(b, "p-caption")?.text, (bobOf(savedIn(b, "p-body")!) as Body).label] },
    "a new group's name": {
      begin: async (b) => {
        await b.hand.click(middle(bodyOf(b, "p")));
        await b.hand.key("g", { metaKey: true });
      },
      kept: (b) => {
        const group = live(b).find((e) => roleOf(e) === "group" && e.id !== "g-group");
        return group && [(bobOf(savedIn(b, group.id)!) as Group).label, savedIn(b, live(b).find((e) => e.text === "Typed")?.id ?? "")?.text];
      },
    },
    "a note": {
      begin: async (b) => {
        await b.hand.click(middle(bodyOf(b, "p")));
        await b.hand.push(overButton("Note"));
      },
      kept: (b) => (bobOf(savedIn(b, "p-body")!) as Body).note,
    },
    "an arrow's words": { begin: (b) => b.hand.doubleClick(middleOfLine(arrows(b)[0]!)), kept: (b) => live(b).filter((e) => e.containerId === "a").map((e) => savedIn(b, e.id)?.text) },
  };
  for (const [what, { begin, kept }] of Object.entries(typings)) {
    const b = await open(stored(services()));
    await begin(b);
    await b.hand.quiet();
    const changes = b.changes();
    await (what === "an arrow's words" ? b.hand.type("Typed") : b.hand.fill("Typed"));
    // Just this, and then the board is saved.
    await finishTyping();
    check(`${what} is in what is saved: ${JSON.stringify(kept(b))}`, [kept(b)].flat().length > 0 && [kept(b)].flat().every((text) => text === "Typed"));
    check(`${what}: there is something to save`, b.changes() > changes);
    await b.hand.quiet();
    check(`${what}: ${b.wrong().join("; ") || "whole"}`, b.wrong().length === 0);
  }

  // The window loses the focus, as when the learner quits from the Dock, or only looks something up. Or the page goes away.
  const moments: Record<string, () => unknown> = {
    "the window loses the focus": () => leaveWindow(true),
    "the window loses the focus without a word to the field": () => leaveWindow(false),
    "the page goes away": () => window.dispatchEvent(new PageTransitionEvent("pagehide")),
  };
  for (const [name, { begin, kept }] of Object.entries(typings)) for (const [moment, leave] of Object.entries(moments)) {
    const what = `${name}, and ${moment}`;
    if (name === "an arrow's words" && moment !== "the window loses the focus") continue;
    const b = await open(stored(services()));
    let saved: unknown;
    // As in the app: the board listens for these moments from when it opens, and a field opens later.
    const stop = atLastMoments(() => (saved = kept(b)));
    await begin(b);
    await b.hand.quiet();
    await (name === "an arrow's words" ? b.hand.type("Typed") : b.hand.fill("Typed"));
    const field = document.activeElement;
    saved = undefined;
    await leave();
    // All that BOB may still get.
    await new Promise((done) => setTimeout(done, 20));
    stop();
    check(`${what}: saved is ${JSON.stringify(saved)}`, [saved].flat().length > 0 && [saved].flat().every((text) => text === "Typed"));
    await b.hand.quiet();
    // Excalidraw itself ends a text on the canvas then.
    if (name === "an arrow's words") continue;
    check(`${what}: the learner comes back to the same field`, field !== null && document.activeElement === field);
    if (document.activeElement !== field) continue;
    await b.hand.fill("Typed on");
    // Escape drops a name, all of it, and leaves a note.
    if (name === "a note") {
      await finishTyping();
      check(`${what}: and types on: ${JSON.stringify(kept(b))}`, kept(b) === "Typed on");
      continue;
    }
    await b.hand.key("Escape");
    const typed = live(b).filter((e) => /Typed/.test(JSON.stringify([e.text, e.customData])));
    check(`${what}: Escape still drops what was typed: ${typed.map((e) => e.id).join() || "nothing of it is left"}`, typed.length === 0 && !nameField());
    check(`${what}: ${b.wrong().join("; ") || "whole"}`, b.wrong().length === 0);
  }
};

/** What a page hears when its window loses the focus. The field in it keeps its place, and is told first; or it is not told. */
const leaveWindow = async (isTold: boolean) => {
  const { activeElement } = document;
  if (isTold) {
    activeElement?.dispatchEvent(new FocusEvent("blur"));
    activeElement?.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  }
  // Between two events of a browser's own, what the first has set going in promises comes to its end.
  for (let n = 0; n < 50; n++) await null;
  window.dispatchEvent(new FocusEvent("blur"));
};

/**
 * A key in one of BOB's own parts is for that part alone. When an arrow key is let go of, Excalidraw attaches the selected
 * arrows anew, and a straight one is a changed one after that.
 */
const keying: Scenario = async ({ open, check }) => {
  const board = () => {
    const [p, q] = [piece("p", "service", "Service", 60, 100), piece("q", "database", "Links", 320, 100)];
    // One that is not at right angles aims at the middle of the whole body. From anywhere else Excalidraw leads it a little differently after an undo.
    const straight = { ...arrow("a", p, q), y: middle(bodyBox(p))[1], elbowed: false };
    return stored([...group("g", "plain", "Services", 0, 0, 0, 480, 260), straight, ...p, ...q, box("box", 560, 90)]);
  };
  const ARROWS = ["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp"];
  const focus = (selector: string) => () => {
    const found = document.querySelector<HTMLElement>(selector);
    if (!found) throw new Error(`There is no "${selector}".`);
    found.focus();
  };
  const places: Record<string, { begin: (b: Bench) => unknown; isThere?: () => boolean }> = {
    "the name field": { begin: (b) => b.hand.key("Enter"), isThere: () => nameField() !== null },
    "the note": { begin: (b) => b.hand.push(overButton("Note")), isThere: () => barWindow() !== null },
    "the types": { begin: (b) => b.hand.push(overButton("Group")), isThere: () => barWindow() !== null },
    "a button of the bar": { begin: () => overButton("Duplicate").focus() },
    "the palette's search": { begin: focus(".palette .field") },
    "a row of the palette": { begin: focus(".palette .part") },
    "a button above the board": { begin: focus("header.bar button") },
    "the question": { begin: (b) => b.hand.key("Delete"), isThere: () => question() !== null },
  };
  for (const [what, { begin, isThere = () => true }] of Object.entries(places)) {
    const b = await open(board(), true);
    await b.hand.click(GROUND);
    b.bob.change("g", { label: "Other" });
    await b.hand.quiet();
    await b.hand.undo();
    await begin(b);
    await b.hand.quiet();
    const [before, changes, line] = [picture(b), b.changes(), (the(b, "a") as { version?: number }).version];
    check(`${what} has the focus, and there is something to redo`, isThere() && !hasFocus() && !button("redo").disabled);
    for (const key of ARROWS) await b.hand.key(key);
    check(`${what}: four arrow keys are nothing to save: ${b.changes() - changes}`, b.changes() === changes && picture(b) === before && (the(b, "a") as { version?: number }).version === line);
    check(`${what}: they are no steps, and it is still there`, !button("redo").disabled && isThere());
  }
  {
    const b = await open(board());
    await b.hand.click(GROUND);
    const before = picture(b);
    document.querySelector<HTMLElement>('.grip[tabindex="0"]')?.focus();
    await b.hand.hold("ArrowRight");
    await b.hand.hold("ArrowRight");
    await b.hand.letUp("ArrowRight");
    check(`the grip: a row of two is ${placeOf(the(b, "g-group"))}`, the(b, "g-group").width === 500);
    await b.hand.undo();
    check(`one undo takes it back: ${placeOf(the(b, "g-group"))}`, picture(b) === before);
  }
  {
    // The key and its release can have the focus in two places.
    const b = await open(board());
    await b.hand.click(GROUND);
    const before = picture(b);
    await b.hand.hold("ArrowRight");
    await b.hand.key("Enter");
    check("an arrow key held on the drawing, and Enter: the group has moved, and its name is asked for", the(b, "g-group").x !== 0 && nameField() !== null);
    await b.hand.letUp("ArrowRight");
    await b.hand.key("Escape");
    await b.hand.undo();
    check(`let go of in the field, the move is a step: one undo takes it back: ${placeOf(the(b, "g-group"))}`, picture(b) === before);
    await b.hand.redo();
    await b.hand.undo();
    await b.hand.key("Enter");
    await b.hand.hold("ArrowRight");
    await b.hand.key("Escape");
    const changes = b.changes();
    await b.hand.letUp("ArrowRight");
    check("held in the field and let go of on the drawing, it is none", b.changes() === changes && !button("redo").disabled && picture(b) === before);
    // Its release was never heard, as when the window is left: the next one is judged anew.
    await b.hand.hold("ArrowRight");
    await b.hand.key("Enter");
    const now = b.changes();
    await b.hand.key("ArrowRight");
    check("a release that never came does not count for the next key in the field", b.changes() === now);
  }
  {
    // Excalidraw does not look at Ctrl, and would take the first for its search, which BOB leaves out.
    const b = await open(board());
    const press = async () => [await b.hand.key("f", { metaKey: true, ctrlKey: true }), await b.hand.key("f", { metaKey: true })].map((isFree) => (isFree ? "free" : "taken")).join();
    const found = [await press()];
    await b.hand.click(GROUND);
    found.push(await press());
    check(`Ctrl+Cmd+F is for the Window menu, and Cmd+F for nobody, with nothing and with a group selected: ${found.join(" and ")}`, found.every((each) => each === "free,taken") && !b.editor.getAppState().openSidebar);
  }
  {
    // Two keys at once are one row, whichever is let go of first.
    const b = await open(board());
    await b.hand.click(GROUND);
    const before = picture(b);
    for (const [first, last] of [["ArrowRight", "ArrowDown"], ["ArrowDown", "ArrowRight"]] as const) {
      await b.hand.hold("ArrowRight");
      await b.hand.hold("ArrowDown");
      await b.hand.letUp(first);
      await b.hand.letUp(last);
      check(`two arrow keys at once: ${placeOf(the(b, "g-group"))}`, the(b, "g-group").x > 0 && the(b, "g-group").y > 0);
      await b.hand.undo();
      check(`${first} let go of first: one undo takes both back: ${placeOf(the(b, "g-group"))}`, picture(b) === before && !button("redo").disabled);
    }
    // The release of the first was never heard, as when the window is left in between, or with Cmd held.
    for (const lost of ["the window is left", "Cmd is held"]) {
      const start = picture(b);
      await b.hand.hold("ArrowRight");
      if (lost === "the window is left") window.dispatchEvent(new FocusEvent("blur"));
      else {
        await b.hand.hold("Meta");
        await b.hand.letUp("Meta");
      }
      await b.hand.hold("ArrowDown");
      await b.hand.letUp("ArrowDown");
      await b.hand.undo();
      check(`${lost} before the release: the next key is a step all the same: ${placeOf(the(b, "g-group"))}`, picture(b) === start);
    }
  }
  {
    // Caps Lock makes a capital of a letter without Shift. All of this board lies in one group, which a press on it would ask about.
    const whole = await open(stored(services().filter(({ id }) => id !== "box")));
    await whole.hand.key("A", { metaKey: true });
    await whole.hand.key("Delete");
    check(`Cmd+A with Caps Lock, then Delete: all goes without a question: ${live(whole).length}`, live(whole).length === 0 && question() === null);
    const b = await open(board());
    await b.hand.click(middle(bodyOf(b, "p")));
    await b.hand.key("G", { metaKey: true });
    check("Cmd+G with Caps Lock draws a group", live(b).filter((e) => roleOf(e) === "group").length === 2);
    await b.hand.key("Z", { metaKey: true });
    check("Cmd+Z with Caps Lock takes it away", live(b).filter((e) => roleOf(e) === "group").length === 1 && !nameField());
    await b.hand.click([600, 300]);
    await b.hand.click(middle(bodyOf(b, "p")));
    const there = bodies(b).length;
    await b.hand.key("D", { metaKey: true });
    check(`Cmd+D with Caps Lock makes one more piece: ${bodies(b).length}`, bodies(b).length === there + 1);
    await b.hand.key("X", { metaKey: true });
    await new Promise((done) => setTimeout(done, 150));
    await b.hand.quiet();
    check(`Cmd+X with Caps Lock cuts it: ${bodies(b).length}`, bodies(b).length === there);
  }
};

/** Where the arrow lies: its place, and then its points. */
const course = (b: Bench) => [the(b, "a").x, the(b, "a").y, the(b, "a").points].flat(3).map(Number);
/** Two ways of the arrow, but for what rounding does to them. */
const isSame = (one: readonly number[], two: readonly number[]) => one.length === two.length && one.every((n, at) => Math.abs(n - (two[at] ?? 0)) < 0.5);
const FOUR = { from: [0, 0], to: [320, 60], other: [320, 330], fourth: [0, 330] } as const;
/** An arrow from one piece to another, and two pieces more. */
const endsBoard = (line: object) => {
  const [from, to, other, fourth] = Object.entries(FOUR).map(([id, [x, y]]) => piece(id, "service", id, x, y)) as [Skeleton[], Skeleton[], Skeleton[], Skeleton[]];
  return stored([{ ...arrow("a", from, to), ...line }, ...from, ...to, ...other, ...fourth]);
};
/** What is done to that board before an end is dragged. */
const prepare: Record<string, (b: Bench) => unknown> = {
  "": () => undefined,
  ", its old piece erased": async (b) => {
    await b.hand.click(middle(bodyOf(b, "to")));
    await b.hand.key("Delete");
  },
  ", a corner moved by hand": async (b) => {
    const { x, y, points } = the(b, "a");
    const [[x1 = 0, y1 = 0] = [], [x2 = 0, y2 = 0] = []] = (points ?? []).slice(1, 3);
    const at: Spot = [x + (x1 + x2) / 2, y + (y1 + y2) / 2];
    await b.hand.click(at);
    await b.hand.drag(at, moved(at, 40, 0));
  },
};

/** Selects the arrow and drags an end of it. */
const lift = async (b: Bench, end: End, to: Spot, steps: number) => {
  await b.hand.click([200, 460]);
  await b.hand.click(nearEnd(the(b, "a")));
  const { x, y } = tip(the(b, "a"), end);
  await b.hand.drag([x, y], to, {}, undefined, steps);
};
const attachedAt = (b: Bench, end: End) => ends(the(b, "a"))[end === "start" ? 0 : 1] ?? null;

/** An end of an arrow is taken hold of and let go of elsewhere: it is attached to what lies there, and to nothing else. */
const ending: Scenario = async ({ open, check }) => {
  const rings = () => document.querySelectorAll(".loose-end").length;
  const speeds: Record<string, number> = { slowly: 20, fast: 3, "in one go": 0 };
  const lines: Record<string, object> = { "a right-angle arrow": {}, "a straight one": { elbowed: false }, "a round one": { elbowed: false, roundness: { type: 2 } } };
  /** Where an end is let go of. On a piece: in its middle, or near a side. */
  const spots: Record<string, { at: (b: Bench) => Spot; on: string | null }> = {
    "on another piece": { at: (b) => middle(bodyOf(b, "other")), on: "other-body" },
    "at another's side": { at: (b) => moved(middle(bodyOf(b, "other")), -bodyOf(b, "other").width / 2 - 3, 6), on: "other-body" },
    "on a third piece": { at: (b) => moved(middle(bodyOf(b, "fourth")), 10, -20), on: "fourth-body" },
    "on nothing": { at: () => [210, 260], on: null },
  };

  let tries = 0;
  for (const [line, look] of Object.entries(lines)) {
    for (const [before, prepared] of Object.entries(prepare)) {
      // Only a right-angle arrow has corners that are moved like this.
      const isElbow = line === "a right-angle arrow";
      if (before && !isElbow) continue;
      for (const end of ["end", "start"] as const) {
        const wrong: string[] = [];
        for (const [where, { at, on }] of Object.entries(spots)) {
          for (const [speed, steps] of Object.entries(speeds)) {
            if (speed === "slowly" && (!isElbow || before)) continue;
            const b = await open(endsBoard(look));
            await prepared(b);
            const [was, course1, held] = [picture(b), course(b), attachedAt(b, end === "end" ? "start" : "end")];
            await lift(b, end, at(b), steps);
            tries += 1;
            const say = (what: string) => wrong.push(`${where}, ${speed}: ${what}`);
            const now = attachedAt(b, end);
            if (now !== on) say(`held by ${now ?? "nothing"}`);
            if (attachedAt(b, end === "end" ? "start" : "end") !== held) say("the other end is another's too");
            // One that is attached to nothing at all is a drawing like any other, and has no rings.
            const free = [on, held].filter((id) => id === null).length;
            if (rings() !== free % 2) say(`${rings()} rings`);
            const off = on === null ? Math.hypot(tip(the(b, "a"), end).x - at(b)[0], tip(the(b, "a"), end).y - at(b)[1]) : gap(the(b, "a"), end, bodyOf(b, on.replace("-body", "")));
            if (off > (on === null ? 1 : OFF + 1)) say(`it is ${Math.round(off)} px off`);
            if (b.wrong().length) say(b.wrong().join(" and "));
            const course2 = course(b);
            await b.hand.undo();
            if (picture(b) !== was || !isSame(course(b), course1)) say(`one undo does not take it back: ${between(was, picture(b))}`);
            await b.hand.redo();
            if (attachedAt(b, end) !== on || !isSame(course(b), course2)) say(`redone it goes ${course(b).join()}, not ${course2.join()}`);
            if (on === null) continue;
            // It goes with its new piece, and no more with the old one.
            const owner = on.replace("-body", "");
            const piece = middle(bodyOf(b, owner));
            await b.hand.drag(piece, moved(piece, 40, 30));
            // One that is not at right angles can end beside a corner, OFF from the lines of both sides.
            if (attachedAt(b, end) !== on || gap(the(b, "a"), end, bodyOf(b, owner)) > OFF * Math.SQRT2 + 0.1) say("it does not follow its new piece");
          }
        }
        check(`${line}${before}, its ${end === "end" ? "last" : "first"} point: ${wrong.join("; ") || "right in all"}`, wrong.length === 0);
      }
    }
  }
  check(`${tries} drags`, tries === 88);

  for (const steps of [20, 3, 0]) {
    const b = await open(endsBoard({}));
    const was = picture(b);
    await lift(b, "end", moved(middle(bodyOf(b, "to")), 0, 20), steps);
    check(`back on the piece it was on, in ${steps} steps: ${attachedAt(b, "end")}`, attachedAt(b, "end") === "to-body" && joined(b, the(b, "a")));
    await lift(b, "end", middle(bodyOf(b, "other")), steps);
    await lift(b, "end", middle(bodyOf(b, "to")), steps);
    check(`to another piece and back: ${attachedAt(b, "end")}`, attachedAt(b, "end") === "to-body" && joined(b, the(b, "a")));
    // The old piece has let go of it as well.
    const holds = (id: string) => (the(b, id) as { boundElements?: { id: string }[] | null }).boundElements?.some((e) => e.id === "a") ?? false;
    check("only the piece that it is on knows of it", holds("to-body") && holds("from-body") && !holds("other-body"));
    for (let n = 0; n < 9 && picture(b) !== was; n++) await b.hand.undo();
    check("all of it undone", picture(b) === was);
    check(`and a press beside it changes nothing: ${attachedAt(b, "end")}`, (await b.hand.click([200, 460]), attachedAt(b, "end") === "to-body" && holds("to-body") && !holds("other-body")));
  }
  for (const steps of [20, 3, 0]) {
    // Let go of where the arrow begins, nothing of it can be seen any more. Excalidraw attaches the end only as it makes its step.
    const b = await open(endsBoard({}));
    const was = picture(b);
    const { x, y } = tip(the(b, "a"), "start");
    await lift(b, "end", [x, y], steps);
    const saved = () => (JSON.parse(b.snapshot().scene) as { elements: El[] }).elements.filter((e) => e.id === "a").length;
    check(`an end dragged onto the arrow's beginning, in ${steps} steps: it is in ${saved()} saves, ${b.wrong().join("; ") || "whole"}`, saved() === 0 && b.wrong().length === 0);
    await b.hand.undo();
    check(`one undo brings it back as it was: ${between(was, picture(b)) || "the same"}, in ${saved()} save`, picture(b) === was && saved() === 1);
  }
  {
    // Excalidraw keeps in mind what an end was dragged to last, also when that was undone.
    const b = await open(endsBoard({}));
    const was = picture(b);
    await lift(b, "end", middle(bodyOf(b, "other")), 3);
    await b.hand.undo();
    const { x, y } = tip(the(b, "a"), "start");
    await b.hand.drag([x, y], middle(bodyOf(b, "fourth")));
    check(`dragged and undone, then the other end: ${ends(the(b, "a")).join()}`, ends(the(b, "a")).join() === "fourth-body,to-body" && joined(b, the(b, "a")));
    await b.hand.undo();
    await b.hand.click([200, 460]);
    check(`undone, and a press beside it: ${ends(the(b, "a")).join()}`, ends(the(b, "a")).join() === "from-body,to-body" && picture(b) === was && !button("redo").disabled);
    // The release is never heard, as when the window goes away under the pointer: the next press ends the drag.
    await b.hand.click(nearEnd(the(b, "a")));
    const end = tip(the(b, "a"), "end");
    const other = middle(bodyOf(b, "other"));
    await b.hand.grab([end.x, end.y], other);
    await b.hand.click(other);
    check(`a release that never came: ${ends(the(b, "a")).join()}`, ends(the(b, "a")).join() === "from-body,other-body" && joined(b, the(b, "a")));
  }
  // Where the other end is, Excalidraw attaches no second one.
  for (const [line, look] of Object.entries(lines)) {
    const c = await open(endsBoard(look));
    const from = picture(c);
    await lift(c, "start", [tip(the(c, "a"), "end").x, tip(the(c, "a"), "end").y], 3);
    const [first, last] = ends(the(c, "a"));
    const off = first ? gap(the(c, "a"), "start", bodyOf(c, first.replace("-body", ""))) : 0;
    check(`${line}, its first point on the piece of its last: ${first || "nothing"}, ${last}, ${Math.round(off)} px off`, first !== "from-body" && last === "to-body" && off <= OFF + 1);
    await c.hand.undo();
    check("one undo takes it back", picture(c) === from);
  }

};

/** An end of a right-angle arrow lands where it belongs: OFF from the side it was let go beside, and in a piece on the side that faces the other end. */
const landingEnds: Scenario = async ({ open, check }) => {
  type Place = { to: Spot; lands: Spot };
  /** `isAcross`: the piece faces the other end with its left side, and else with its top. */
  const beside = ({ x, y, width, height }: Box, isAcross: boolean): Record<string, Place> => ({
    "short of the left side": { to: [x - 14, y + 30], lands: [x - OFF, y + 30] },
    "short of the right side": { to: [x + width + 14, y + 50], lands: [x + width + OFF, y + PIECE.icon] },
    "short of the top": { to: [x + 12, y - 14], lands: [x + 12, y - OFF] },
    "short of the bottom": { to: [x + 38, y + height + 14], lands: [x + 38, y + height + OFF] },
    "beside the middle of the icon": { to: [x + width + 12, y + PIECE.icon / 2 + 2], lands: [x + width + OFF, y + PIECE.icon / 2] },
    "beside the middle of the whole side": { to: [x + width + 12, y + height / 2 + 2], lands: [x + width + OFF, y + height / 2 + 2] },
    "off a corner": { to: [x + width + 12, y - 8], lands: [x + width + OFF, y] },
    "in it, near the bottom": { to: [x + width / 2 - 5, y + height - 20], lands: isAcross ? [x - OFF, y + PIECE.icon / 2] : [x + width / 2, y - OFF] },
  });
  /** What Excalidraw keeps of the corners that were moved by hand. */
  const corners = (b: Bench) => {
    const { fixedSegments, startIsSpecial, endIsSpecial } = the(b, "a") as { fixedSegments?: { index: number }[] | null; startIsSpecial?: boolean | null; endIsSpecial?: boolean | null };
    return JSON.stringify([fixedSegments?.map(({ index }) => index) ?? [], startIsSpecial ?? null, endIsSpecial ?? null]);
  };
  const isAt = ({ x, y }: { x: number; y: number }, [toX, toY]: Spot) => Math.hypot(x - toX, y - toY) < 0.6;
  /** Drags an end there, and says what is wrong with where it lands, with the other end, and with an undo and a redo. */
  const landing = async (b: Bench, end: End, { to, lands }: Place, on: string | null, steps: number): Promise<string> => {
    const other = end === "end" ? "start" : "end";
    const [was, way, bends] = [picture(b), course(b), corners(b)];
    const [otherHeld, otherAt] = [attachedAt(b, other), tip(the(b, "a"), other)];
    await lift(b, end, to, steps);
    const [now, after] = [tip(the(b, "a"), end), course(b)];
    const said: string[] = [];
    if (attachedAt(b, end) !== on) said.push(`held by ${attachedAt(b, end) ?? "nothing"}`);
    if (!isAt(now, lands)) said.push(`it lands at ${Math.round(now.x)}, ${Math.round(now.y)} and not at ${lands.map(Math.round).join(", ")}`);
    if (attachedAt(b, other) !== otherHeld || !isAt(tip(the(b, "a"), other), [otherAt.x, otherAt.y])) said.push("the other end has moved");
    if (isBent(the(b, "a"))) said.push(`a stretch is aslant: ${after.join()}`);
    if (b.wrong().length) said.push(b.wrong().join(" and "));
    await b.hand.undo();
    if (picture(b) !== was || !isSame(course(b), way) || corners(b) !== bends) said.push(`one undo does not take it back: ${between(was, picture(b))} ${course(b).join()}`);
    await b.hand.redo();
    if (attachedAt(b, end) !== on || !isSame(course(b), after)) said.push(`redone it goes ${course(b).join()}, not ${after.join()}`);
    return said.join(", ");
  };
  /** Excalidraw leaves out a stretch of up to a pixel, and the next one is as much aslant. */
  const isBent = (e: El) => (e.points ?? []).some(([x = 0, y = 0], n, points) => n > 0 && Math.abs(x - (points[n - 1]![0] ?? 0)) > 1.1 && Math.abs(y - (points[n - 1]![1] ?? 0)) > 1.1);
  for (const [before, speeds] of [["", [3, 0]], [", a corner moved by hand", [8]]] as const) {
    for (const end of ["end", "start"] as const) {
      const wrong: string[] = [];
      for (const steps of speeds) {
        for (const [where, place] of Object.entries(beside(bodyBox(piece("other", "service", "other", ...FOUR.other)), end === "end"))) {
          const b = await open(endsBoard({}));
          await prepare[before]!(b);
          const said = await landing(b, end, place, "other-body", steps);
          if (said) wrong.push(`${where} in ${steps} steps: ${said}`);
        }
      }
      check(`where its ${end === "end" ? "last" : "first"} point lands${before}: ${wrong.join("; ") || "right in all"}`, wrong.length === 0);
    }
  }

  // A copy lies almost over the piece that the other end is on. That end does not go over to it.
  for (const [where, on, place] of [["on nothing", null, { to: [210, 260], lands: [210, 260] }], ["on another piece", "other-body", { to: [360, 316], lands: [360, 330 - OFF] }]] as const) {
    const b = await open(endsBoard({}));
    await b.hand.click(middle(bodyOf(b, "from")));
    beforeCopy(b);
    await b.hand.key("d", { metaKey: true });
    const said = await landing(b, "end", { to: [...place.to], lands: [...place.lands] }, on, 3);
    check(`its last point let go of ${where}, with a copy over the piece of its first: ${said || "right"}`, said === "");
  }

  // The same on a group, but there an end is never sent to another side: the inside of a group is a place of its own.
  const GROUP_AT = { x: 260, y: 220, width: 300, height: 200 };
  const [left, right, top, bottom] = [GROUP_AT.x, GROUP_AT.x + GROUP_AT.width, GROUP_AT.y, GROUP_AT.y + GROUP_AT.height];
  /** So much of a side its round corner takes, and there no end lands. */
  const ROUND = 32;
  const atGroup: Record<string, Place> = {
    "short of the left side": { to: [left - 20, 400], lands: [left - OFF, bottom - ROUND] },
    "past the left side": { to: [left + 8, 400], lands: [left - OFF, bottom - ROUND] },
    "short of the right side": { to: [right + 24, 280], lands: [right + OFF, 280] },
    // Excalidraw takes it out of the group on a line from the middle.
    "past the bottom": { to: [330, bottom - 5], lands: [323, bottom + OFF] },
    "off a corner": { to: [right + 15, top - 8], lands: [right + OFF, top + ROUND] },
    "in it": { to: [420, 380], lands: [410, bottom + OFF] },
  };
  const withGroup = (within: boolean) => {
    const [from, to] = [piece("from", "service", "From", 0, 0), piece("to", "service", "To", 160, 0)];
    const [p, q] = [piece("p", "service", "P", 290, 260), piece("q", "service", "Q", 430, 260)];
    return stored([...group("g", "plain", "Group", 0, GROUP_AT.x, GROUP_AT.y, GROUP_AT.width, GROUP_AT.height), within ? arrow("a", p, q) : arrow("a", from, to), ...from, ...to, ...(within ? [...p, ...q] : [])]);
  };
  for (const within of [false, true]) {
    for (const end of ["end", "start"] as const) {
      const wrong: string[] = [];
      for (const [n, [where, place]] of Object.entries(atGroup).entries()) {
        if (within && where === "in it") continue; // a piece lies there
        const said = await landing(await open(withGroup(within)), end, place, "g-group", [3, 0, 8][n % 3]!);
        if (said) wrong.push(`${where}: ${said}`);
      }
      check(`where its ${end === "end" ? "last" : "first"} point lands on a group, from ${within ? "inside" : "outside"}: ${wrong.join("; ") || "right in all"}`, wrong.length === 0);
    }
  }

  // And for an arrow that is drawn, with one drag.
  const { height } = bodyBox(piece("to", "service", "To", 0, 0));
  const drawn: Record<string, Place & { from: Spot; on: string }> = {
    "to beside the middle of a side": { from: [48, 52], to: [208, height + 12], lands: [208, height + OFF], on: "to-body" },
    "to short of a group": { from: [48, 52], to: [left - 20, 400], lands: [left - OFF, bottom - ROUND], on: "g-group" },
    "to past a group's side, from outside": { from: [48, 52], to: [left + 8, 400], lands: [left - OFF, bottom - ROUND], on: "g-group" },
    "to past a group's side, from inside": { from: [478, 312], to: [right - 6, 390], lands: [right + OFF, 388], on: "g-group" },
  };
  for (const [where, { from, to, lands, on }] of Object.entries(drawn)) {
    const b = await open(withGroup(true));
    const was = picture(b);
    await tool(b, "a");
    await b.hand.drag(from, to);
    const made = live(b).find((e) => e.type === "arrow" && e.id !== "a");
    const { x, y } = made ? tip(made, "end") : { x: 0, y: 0 };
    check(`a new arrow ${where}: held by ${made && ends(made)[1]} at ${Math.round(x)}, ${Math.round(y)}`, made !== undefined && ends(made)[1] === on && isAt({ x, y }, lands) && b.wrong().length === 0);
    await b.hand.undo();
    check("one undo takes it away", picture(b) === was);
  }
};

/** A group is selected with exactly what it holds, also when an undo or a redo has selected it. */
const reselecting: Scenario = async ({ open, check }) => {
  const HELD = "a,g-group,g-tag,g-title,p-body,p-caption,p-icon,q-body,q-caption,q-icon";
  const places = (b: Bench) => new Map(live(b).map((e) => [e.id, `${Math.round(e.x)} ${Math.round(e.y)}`]));
  const movedIn = (b: Bench, before: Map<string, string>) => live(b).filter((e) => before.get(e.id) !== `${Math.round(e.x)} ${Math.round(e.y)}`).map((e) => e.id).sort().join();
  const [inP, onBox]: [Spot, Spot] = [[108, 130], [562, 120]];
  /** What a press on the group would take now, which is another thing once something was drawn into it or out of it. */
  const heldNow = (b: Bench) => [...(pressed(the(b, "g-group"), live(b)) ?? [])].sort().join();
  /** Steps back and on again, and what was selected on the way when it was a group with more or less than it holds then. */
  const thereAndBack = async (b: Bench) => {
    const wrong: string[] = [];
    // By the keys, and then by Excalidraw's own buttons.
    for (const [turn, which] of (["undo", "redo", "undo", "redo"] as const).entries()) {
      for (let n = 1; !button(which).disabled && n < 30; n++) {
        if (turn < 2) await b.hand[which]();
        else await b.hand.push(button(which));
        if (isIn(b, "g-group") && chosenIn(b) !== heldNow(b)) wrong.push(`${which} ${n}: ${chosenIn(b)}, and it holds ${heldNow(b)}`);
      }
    }
    return wrong;
  };

  for (const what of ["an arrow key", "Duplicate", "Delete"]) {
    const b = await open(stored(services()));
    await b.hand.click(inP);
    await b.hand.drag(GROUND, moved(GROUND, 30, 20));
    await b.hand.undo();
    await b.hand.undo();
    check(`a click on a piece, a drag of its group, two undos: ${chosenIn(b)}`, !isIn(b, "g-group") || chosenIn(b) === HELD);
    if (!isIn(b, "g-group")) continue;
    const [before, count] = [places(b), live(b).length];
    if (what === "an arrow key") {
      await b.hand.key("ArrowRight", { shiftKey: true });
      check(`${what} moves the group with what it holds: ${movedIn(b, before)}`, movedIn(b, before) === HELD);
    } else if (what === "Duplicate") {
      beforeCopy(b);
      await b.hand.push(overButton("Duplicate"));
      check(`${what} copies all of it: ${live(b).length - count} more`, live(b).length - count === HELD.split(",").length);
    } else {
      await b.hand.key("Delete");
      check(`${what} asks: ${question()?.querySelector("p")?.textContent}`, question()?.querySelector("p")?.textContent === "Delete Services and the 3 things in it?");
    }
  }
  const sessions: Record<string, (hand: Hand) => Promise<unknown>> = {
    "a box, then the group, dragged": async (hand) => {
      await hand.click(onBox);
      await hand.drag(GROUND, moved(GROUND, 30, 20));
    },
    "the group, a piece, the group again, each moved": async (hand) => {
      await hand.click(GROUND);
      await hand.key("ArrowRight");
      await hand.drag(inP, moved(inP, 20, 10));
      await hand.drag(GROUND, moved(GROUND, 10, 10));
      await hand.click(onBox);
      await hand.key("ArrowDown");
      await hand.click(moved(GROUND, 10, 10));
    },
    "a box drawn into the group, which then moves": async (hand) => {
      // Selected first, or Excalidraw goes back to a selection without it.
      await hand.click(onBox);
      await hand.drag(onBox, [240, 60]);
      await hand.click(GROUND);
      await hand.key("ArrowRight");
    },
    "a box drawn into the group and a piece out of it": async (hand) => {
      await hand.click(onBox);
      await hand.drag(onBox, [240, 60]);
      await hand.click(GROUND);
      await hand.key("ArrowRight");
      await hand.drag(moved(inP, 1, 0), [600, 330]);
      await hand.click(GROUND);
    },
  };
  for (const [what, doing] of Object.entries(sessions)) {
    const b = await open(stored(services()));
    await doing(b.hand);
    const wrong = await thereAndBack(b);
    check(`${what}, back and on again: ${wrong.join("; ") || "exactly what it holds"}`, wrong.length === 0);
  }
  {
    // The box is outside once more. Were it still selected with the group, Delete would take both and not ask.
    const b = await open(stored(services()));
    await sessions["a box drawn into the group, which then moves"]!(b.hand);
    await b.hand.undo();
    await b.hand.undo();
    check(`a box drawn into the group, the group moved, two undos: ${chosenIn(b)}`, isIn(b, "g-group") && chosenIn(b) === HELD && the(b, "box").x > 480);
    await b.hand.key("Delete");
    check(`and Delete asks: ${question()?.querySelector("p")?.textContent}`, question()?.querySelector("p")?.textContent === "Delete Services and the 3 things in it?" && live(b).some((e) => e.id === "box"));
  }

  {
    // What the learner takes out with Shift, or adds with it, was meant.
    const shift = { shiftKey: true };
    const b = await open(stored(services()));
    await b.hand.click(GROUND);
    await b.hand.click(moved(inP, 260, 0), shift);
    const out = chosenIn(b);
    check(`Shift and a click take the second piece out: ${out}`, isIn(b, "g-group") && isIn(b, "p-body") && !isIn(b, "q-body"));
    await b.hand.key("ArrowRight");
    await b.hand.key("ArrowDown");
    await b.hand.undo();
    check(`an undo, and it is still out: ${chosenIn(b)}`, chosenIn(b) === out);
    await b.hand.redo();
    check(`a redo, and it is still out: ${chosenIn(b)}`, chosenIn(b) === out);
    const c = await open(stored(services()));
    await c.hand.click(GROUND);
    await c.hand.click(onBox, shift);
    const both = chosenIn(c);
    check(`Shift and a click add the box: ${both}`, both === `a,box,${HELD.slice(2)}`);
    await c.hand.key("ArrowRight");
    await c.hand.key("ArrowDown");
    await c.hand.undo();
    check(`an undo, and it still goes along: ${chosenIn(c)}`, chosenIn(c) === both);
    await c.hand.redo();
    check(`a redo, and it still goes along: ${chosenIn(c)}`, chosenIn(c) === both);
    // The same things selected once more, but now the group holds the box. Back before that, the box was meant all the same.
    await c.hand.click([600, 330]);
    await c.hand.drag(moved(onBox, 1, 1), [240, 60]);
    await c.hand.click(GROUND);
    await c.hand.key("ArrowRight");
    check(`the box drawn into the group, and all of it selected: ${chosenIn(c)}`, chosenIn(c) === both);
    const seen: string[] = [];
    while (!button("undo").disabled && seen.length < 20) {
      await c.hand.undo();
      if (isIn(c, "g-group") && the(c, "box").x > 480) seen.push(chosenIn(c));
    }
    check(`back to where the box lay beside it: ${seen.join("; ")}`, seen.includes(both));
  }

  // Excalidraw gives the copy an owner of its own, which was the name of the question and of the grips at once.
  for (const [key, held] of [["z", { metaKey: true }], ["d", { metaKey: true }], ["g", { metaKey: true }], ["a", { metaKey: true }], ["Escape", {}]] as const) {
    const b = await open(stored(group("g", "plain", "Services", 0, 0, 0, 260, 160).concat(piece("p", "service", "Service", 60, 50))));
    await b.hand.click([230, 140]);
    beforeCopy(b);
    await b.hand.key("d", { metaKey: true });
    const copy = live(b).find((e) => roleOf(e) === "group" && e.id !== "g-group");
    if (!copy) throw new Error("There is no copy.");
    const ground: Spot = [copy.x + 230, copy.y + 140];
    await b.hand.drag(ground, moved(ground, 340, 60));
    const there = moved(ground, 340, 60);
    await b.hand.click([200, 330]);
    await b.hand.click(there);
    await b.hand.key("Delete");
    check(`a copy of a group, then Delete: ${question() ? "BOB asks" : "no question"}`, question() !== null);
    beforeCopy(b);
    await b.hand.key(key, held);
    if (question()) choice("Cancel").click();
    if (nameField()) await b.hand.key("Escape");
    await b.hand.click([200, 400]);
    const left = document.querySelectorAll(".grip").length;
    check(`${key} with the question open, and a press beside it all: ${left} grips are left`, left === 0 && b.bob.view().selected.what === "nothing");
  }
};

const RED = "#e03131";
/** A line as the learner would draw it, in this colour. */
const drawnLine = (id: string, y: number, strokeColor: string): Skeleton => ({ id, type: "line", x: 560, y, width: 120, height: 0, points: [[0, 0], [120, 0]], strokeColor, strokeWidth: 1, roughness: 0 });

const groundOf = (b: Bench) => b.editor.getAppState().viewBackgroundColor;
const penOf = (b: Bench) => b.editor.getAppState().currentItemStrokeColor;
/** What has a colour of another look than the ground's. Erased things count for their ink: an undo can bring them back in it. */
function strangers(b: Bench): string[] {
  const look = lookOf(groundOf(b));
  const other = LOOKS[look === "dark" ? "light" : "dark"];
  const theirs = [other.outer.fill, other.outer.line, other.inner.fill, other.inner.line];
  const found = all(b).filter((e) => e.strokeColor === other.ink || (!e.isDeleted && [e.strokeColor, e.backgroundColor].some((colour) => theirs.includes(colour ?? ""))));
  const around = document.querySelector(".work")!.classList.contains("on-light") ? "light" : "dark";
  return [
    ...found.map((e) => e.id),
    ...(penOf(b) === other.ink ? ["the pen"] : []),
    ...(b.bob.view().look === look ? [] : [`what BOB shows is ${b.bob.view().look}`]),
    ...(around === look ? [] : [`what lies over it is ${around}`]),
  ];
}

const looking: Scenario = async ({ open, check }) => {
  const [dark, light] = [LOOKS.dark, LOOKS.light];
  /** Two groups with a piece, an arrow between two pieces, and three lines: in the pen of the dark board, red, and erased. */
  const things = () => {
    const [q, r] = [piece("q", "queue", "Queue", 560, 160), piece("r", "worker", "Worker", 800, 160)];
    return [...nested(), arrow("a", q, r, "takes"), ...q, ...r, drawnLine("drawn", 20, ink), drawnLine("red", 50, RED), drawnLine("gone", 80, ink)];
  };
  const seen = (b: Bench, what: string, look: "dark" | "light") => {
    const wrong = strangers(b);
    check(`${what}: ${look} on ${groundOf(b)}: ${wrong.join(", ") || "every colour belongs to it"}`, lookOf(groundOf(b)) === look && wrong.length === 0);
    const { outer, inner, ink: written } = LOOKS[look];
    const colours = [the(b, "outer-group").backgroundColor, the(b, "inner-group").backgroundColor, the(b, "p-caption").strokeColor, the(b, "a").strokeColor, the(b, "drawn").strokeColor];
    check(`${what}: the groups, a caption, an arrow and a line: ${colours.join(" ")}`, colours.join() === [outer.fill, inner.fill, written, written, written].join());
    check(`${what}: the red line is ${the(b, "red").strokeColor}`, the(b, "red").strokeColor === RED);
  };
  const BLUE = "#a5d8ff";
  const filled = (skeletons: Skeleton[], colours: object): Skeleton[] => skeletons.map((e) => (e.customData?.bob.role === "group" ? { ...e, ...colours } : e));
  const [p, q, r] = [piece("p", "service", "Service", 40, 60), piece("q", "database", "Links", 300, 60), piece("r", "cache", "Cache", 560, 60)];
  /** A group and two boxes that the learner has filled, and a group with a black line. */
  const fills = (look: "dark" | "light") => [
    ...filled(group("blue", "plain", "Blue", 0, 0, 0, 440, 220), { backgroundColor: BLUE, fillStyle: "solid" }),
    ...filled(group("lined", "plain", "Lined", 0, 500, 0, 220, 220), { strokeColor: light.ink }),
    arrow("a", p, q, "takes"),
    ...[p, q, r].flat(),
    { ...box("pale", 40, 280), strokeColor: LOOKS[look].ink, backgroundColor: BLUE, fillStyle: "solid", label: { text: "Pale", fontSize: 16, fontFamily: PIECE.family, strokeColor: light.ink } } as Skeleton,
    { ...box("dim", 200, 280), strokeColor: LOOKS[look].ink, backgroundColor: "#1864ab", fillStyle: "solid", label: { text: "Dim", fontSize: 16, fontFamily: PIECE.family, strokeColor: dark.ink } } as Skeleton,
  ];
  const bright = (colour: string) => {
    const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16) / 255).map((share) => (share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const contrast = (one: string, two: string) => {
    const [less = 0, more = 0] = [bright(one), bright(two)].sort((x, y) => x - y);
    return (more + 0.05) / (less + 0.05);
  };
  const words = (b: Bench, id: string) => live(b).find((e) => e.type === "text" && e.containerId === id)?.strokeColor ?? "";
  /** Whether all the words on it can be read. */
  const read = (b: Bench, what: string) => {
    const ground = groundOf(b);
    const pairs: Record<string, [string, string]> = {
      "words in a pale box": [words(b, "pale"), BLUE],
      "words in a dim box": [words(b, "dim"), the(b, "dim").backgroundColor!],
      "a caption in a filled group": [the(b, "p-caption").strokeColor!, BLUE],
      "an arrow in it": [the(b, "a").strokeColor!, BLUE],
      "its words": [words(b, "a"), BLUE],
      "a caption in a group with a black line": [the(b, "r-caption").strokeColor!, ground],
      "that group's name": [the(b, "lined-title").strokeColor!, the(b, "lined-tag").backgroundColor!],
    };
    const pale = Object.entries(pairs).map(([name, [one, two]]) => [name, contrast(one, two)] as const).filter(([, ratio]) => !(ratio >= 4.5));
    check(`${what}: on ${ground} ${pale.map(([name, ratio]) => `${name} has only ${ratio.toFixed(2)}`).join(", ") || "all words can be read"}`, pale.length === 0);
  };
  /** As Excalidraw's own choice of a background changes it. BOB's menu does not have that choice. */
  const pick = async (b: Bench, colour: string) => {
    b.editor.updateScene({ appState: { viewBackgroundColor: colour }, captureUpdate: "IMMEDIATELY" });
    await b.hand.quiet();
  };

  {
    const b = await open(stored(things()));
    const { step } = stepping(b, check);
    await b.hand.pasteFile([420, 420], await photo(300, 200));
    const photos = () => live(b).filter((e) => e.type === "image" && !bobOf(e));
    // Excalidraw reads it in its own time, and an empty frame that becomes a photo would look like a change of the board.
    for (let n = 0; n < 400 && photos()[0]?.width !== 300; n++) await b.hand.quiet(10);
    await b.hand.quiet();
    check(`a pasted picture lies there: ${photos().map((e) => `${e.width} by ${e.height}`).join()}`, photos().length === 1 && photos()[0]?.width === 300);
    await b.hand.click([620, 80]);
    await b.hand.key("Delete");
    check("a line is erased", !live(b).some((e) => e.id === "gone"));
    seen(b, "at first", "dark");

    const [first, changes, corrected] = [picture(b), b.changes(), b.corrections()];
    await step("Light board", () => b.bob.look("light"));
    seen(b, "Light board", "light");
    check(`all of it is in that one step, and BOB put nothing right after it: ${b.corrections() - corrected}`, b.corrections() === corrected);
    check(`it is white, as one change: ${b.changes() - changes}`, groundOf(b) === light.canvas && b.changes() - changes === 1);
    check(`the pen is ${penOf(b)}`, penOf(b) === light.ink);
    const second = picture(b);
    await step("undo", b.hand.undo);
    seen(b, "undo", "dark");
    check(`one undo brings all back, and the pen is ${penOf(b)}: ${between(first, picture(b))}`, picture(b) === first && groundOf(b) === DARK && penOf(b) === dark.ink);
    await step("redo", b.hand.redo);
    seen(b, "redo", "light");
    check(`one redo makes it light again, and the pen is ${penOf(b)}: ${between(second, picture(b))}`, picture(b) === second && groundOf(b) === light.canvas && penOf(b) === light.ink);

    // What is drawn and placed now has this look, and keeps to the ground through undo and redo.
    await step("a box drawn on the light board", async () => {
      await tool(b, "r");
      await b.hand.drag([560, 300], [640, 360]);
      await tool(b, "v");
    });
    const drawn = live(b).at(-1)!.id;
    check(`it is ${the(b, drawn).strokeColor}`, the(b, drawn).strokeColor === light.ink);
    await step("a piece placed", () => b.bob.place({ piece: "cache" }, b.hand.onScreen([760, 340])));
    seen(b, "a piece placed", "light");
    await step("Dark board", () => b.bob.look("dark"));
    seen(b, "Dark board", "dark");
    check(`it is BOB's dark, and the box is ${the(b, drawn).strokeColor}`, groundOf(b) === DARK && the(b, drawn).strokeColor === dark.ink);
    const last = picture(b);
    let n = 0;
    for (; !button("undo").disabled && n < 40; n++) {
      await b.hand.undo();
      const wrong = [...strangers(b), ...b.wrong()];
      if (wrong.length) check(`undo ${n + 1}: ${wrong.join("; ")}`, false);
    }
    check(`${n} steps back: the erased line is there, in ${the(b, "gone").strokeColor}`, the(b, "gone").strokeColor === dark.ink);
    for (n = 0; !button("redo").disabled && n < 40; n++) {
      await b.hand.redo();
      const wrong = [...strangers(b), ...b.wrong()];
      if (wrong.length) check(`redo ${n + 1}: ${wrong.join("; ")}`, false);
    }
    check(`and ${n} forward: the same drawing`, picture(b) === last);
  }
  {
    // A board that was left light opens light, and its pen is dark from the first line on.
    const b = await open(stored(things()));
    b.bob.look("light");
    await b.hand.quiet();
    const c = await open(b.snapshot().scene);
    seen(c, "opened again", "light");
    check(`the pen is ${penOf(c)}, and there is nothing to save: ${c.changes()}`, penOf(c) === light.ink && c.changes() === 0);
  }
  {
    // A pen that was picked by hand stays.
    const b = await open(stored(things()));
    b.editor.updateScene({ appState: { currentItemStrokeColor: RED } });
    await b.hand.quiet();
    b.bob.look("light");
    await b.hand.quiet();
    await b.hand.undo();
    check(`a red pen stays: ${penOf(b)}`, penOf(b) === RED);
  }
  {
    // A background of the learner's own.
    const b = await open(stored(things()));
    const { step } = stepping(b, check);
    const first = picture(b);
    await step("a light yellow", () => pick(b, "#fffce8"));
    seen(b, "a light yellow", "light");
    check(`the colour stays: ${groundOf(b)}`, groundOf(b) === "#fffce8");
    await step("undo", b.hand.undo);
    seen(b, "the yellow undone", "dark");
    check("one undo brings all back", picture(b) === first && groundOf(b) === DARK);
    await step("redo", b.hand.redo);
    seen(b, "the yellow again", "light");
    const before = picture(b);
    await step("another light one", () => pick(b, "#f5faff"));
    check("from one light ground to another nothing in the drawing changes", picture(b) === before && groundOf(b) === "#f5faff");
    await step("a dark blue", () => pick(b, "#0b1f3a"));
    seen(b, "a dark blue", "dark");
    check(`the colour stays: ${groundOf(b)}`, groundOf(b) === "#0b1f3a");
    await step("Light board", () => b.bob.look("light"));
    check(`Light board sets BOB's own: ${groundOf(b)}`, groundOf(b) === light.canvas);
    await pick(b, "#fffce8");
    await step("Dark board", () => b.bob.look("dark"));
    check(`Dark board sets BOB's own: ${groundOf(b)}`, groundOf(b) === DARK);
    seen(b, "Dark board", "dark");
  }

  // On a fill picked by hand the words go by that fill, and not by the board.
  {
    for (const from of ["light", "dark"] as const) {
      const to = from === "light" ? "dark" : "light";
      const b = await open(stored(fills(from), LOOKS[from].canvas));
      const { step } = stepping(b, check);
      // As the learner finds them who has just filled them: `from` decides what can be read then.
      read(b, `a ${from} board with fills`);
      const [first, corrected] = [picture(b), b.corrections()];
      await step(`${to} board`, () => b.bob.look(to));
      read(b, `from ${from} to ${to}`);
      check(`from ${from} to ${to}: one step, and nothing put right after it: ${b.corrections() - corrected}`, b.corrections() === corrected);
      const second = picture(b);
      await step("undo", b.hand.undo);
      read(b, "undone");
      check(`one undo brings all back: ${between(first, picture(b))}`, picture(b) === first && groundOf(b) === LOOKS[from].canvas);
      await step("redo", b.hand.redo);
      check(`one redo does it again: ${between(second, picture(b))}`, picture(b) === second);
      await step(`${from} board again`, () => b.bob.look(from));
      read(b, `back to ${from}`);
    }
  }

  // What comes from a board of the other look takes the ink that can be read where it lands.
  for (const from of ["dark", "light"] as const) {
    const to = from === "dark" ? "light" : "dark";
    const [theirs, ours] = [LOOKS[from], LOOKS[to]];
    const text = (id: string, x: number, y: number, words: string): Skeleton => ({ id, type: "text", x, y, width: 0, height: 0, text: words, fontSize: 16, fontFamily: PIECE.family, strokeColor: theirs.ink });
    const drawnThere: Skeleton[] = [
      { ...box("mine", 0, 0), strokeColor: theirs.ink },
      { id: "free", type: "arrow", x: 120, y: 30, width: 120, height: 0, points: [[0, 0], [120, 0]], strokeColor: theirs.ink, strokeWidth: 1, roughness: 0, label: { text: "goes", fontSize: 16, fontFamily: PIECE.family, strokeColor: theirs.ink } } as Skeleton,
      text("words", 0, 100, "Remember"),
      { ...drawnLine("chosen", 140, RED), x: 0 },
      { ...box("pale", 260, 0), strokeColor: theirs.ink, backgroundColor: BLUE, fillStyle: "solid", label: { text: "Pale", fontSize: 16, fontFamily: PIECE.family, strokeColor: light.ink } } as Skeleton,
    ];
    const a = await open(stored(drawnThere, theirs.canvas));
    await a.hand.click([600, 300]);
    await a.hand.key("a", { metaKey: true });
    await a.hand.copy();
    const copied = a.hand.onClipboard();
    await a.hand.click([600, 300]);
    await a.hand.click([30, 109]);
    await a.hand.copy();
    const onlyWords = a.hand.onClipboard();

    const ways: Record<string, (b: Bench) => Promise<unknown>> = {
      "a paste": async (b) => {
        b.hand.onClipboard(copied);
        await b.hand.paste([300, 330]);
      },
      "the menu's Paste": async (b) => {
        b.hand.onClipboard(copied);
        await b.hand.rightClick([300, 330]);
        await menuRow(b, "paste");
      },
      // What was kept in Excalidraw's library, by a click there. The Mac's window takes every drag to itself.
      "a click in the library": async (b) => {
        const kept = [{ id: "kept", status: "unpublished", created: 1, elements: (JSON.parse(copied) as { elements: unknown }).elements }];
        await b.editor.updateLibrary({ libraryItems: kept as never, openLibraryMenu: true });
        const item = () => document.querySelector<HTMLElement>(".library-unit__active .library-unit__dragger");
        for (let n = 0; !item() && n < 200; n++) await b.hand.quiet(10);
        item()?.click();
        await b.hand.quiet();
        // It belongs to Excalidraw, and not to this board.
        await b.editor.updateLibrary({ libraryItems: [] });
        await b.hand.quiet();
      },
    };
    for (const [way, bring] of Object.entries(ways)) {
      const what = `${way} from a ${from} board to a ${to} one`;
      // On that board something has the other look's ink already: that was picked there by hand.
      const b = await open(stored([...piece("p", "cache", "Cache", 0, 0), drawnLine("picked", 40, theirs.ink)], ours.canvas));
      const { step } = stepping(b, check);
      const [first, had, corrected] = [picture(b), new Set(live(b).map((e) => e.id)), b.corrections()];
      await step(what, () => bring(b));
      const came = live(b).filter((e) => !had.has(e.id));
      const [pale, paleWords] = [came.find((e) => e.backgroundColor === BLUE), came.find((e) => e.text === "Pale")];
      const plainOnes = came.filter((e) => e !== paleWords && e.strokeColor !== RED);
      const lost = plainOnes.filter((e) => !(contrast(e.strokeColor ?? "", ours.canvas) >= 4.5)).map((e) => `${e.type} ${e.strokeColor}`);
      check(`${what}: ${came.length} elements, too pale on ${ours.canvas}: ${lost.join(", ") || "none"}`, came.length === 7 && lost.length === 0);
      check(`${what}: the words in the filled box are ${paleWords?.strokeColor}, and their box is ${pale?.strokeColor}`, contrast(paleWords?.strokeColor ?? "", BLUE) >= 4.5);
      check(`${what}: a red line stays red`, came.filter((e) => e.strokeColor === RED).length === 1);
      check(`${what}: what was picked by hand there stays ${the(b, "picked").strokeColor}`, the(b, "picked").strokeColor === theirs.ink);
      check(`${what}: BOB put nothing right after it: ${b.corrections() - corrected}`, b.corrections() === corrected);
      const second = picture(b);
      await b.hand.undo();
      check(`${what}: one undo takes all of it back: ${between(first, picture(b))}`, picture(b) === first && button("undo").disabled);
      await b.hand.redo();
      check(`${what}: one redo brings it as it was: ${between(second, picture(b))}`, picture(b) === second);
    }

    // Words that land on a shape filled by hand go by that shape.
    const c = await open(stored([{ ...box("blue", 0, 0), width: 240, height: 120, backgroundColor: BLUE, fillStyle: "solid" }, { ...box("deep", 300, 0), width: 240, height: 120, backgroundColor: "#1864ab", fillStyle: "solid" }], ours.canvas));
    for (const [on, spot] of [["blue", [120, 60]], ["deep", [420, 60]]] as const) {
      const had = new Set(live(c).map((e) => e.id));
      c.hand.onClipboard(onlyWords);
      await c.hand.paste([...spot]);
      const came = live(c).filter((e) => !had.has(e.id));
      const fill = the(c, on).backgroundColor!;
      check(`words from a ${from} board on ${fill}: ${came.map((e) => e.strokeColor).join()}`, came.length === 1 && contrast(came[0]!.strokeColor!, fill) >= 4.5);
    }

    // A copy made on the board itself is like its original, also in an ink that was picked by hand.
    const d = await open(stored([{ ...box("picked", 0, 0), strokeColor: theirs.ink, backgroundColor: BLUE, fillStyle: "hachure" }, box("other", 300, 0)], ours.canvas));
    await d.hand.click([40, 30]);
    beforeCopy(d);
    await d.hand.key("d", { metaKey: true });
    await d.hand.click([600, 300]);
    await d.hand.drag([4, 4], [4, 204], { altKey: true });
    const inks = live(d).filter((e) => e.backgroundColor === BLUE).map((e) => e.strokeColor);
    check(`a box in ${theirs.ink} on a ${to} board, copied by Cmd+D and by an Alt-drag: ${inks.join(", ")}`, inks.length === 3 && inks.every((colour) => colour === theirs.ink));
  }

  // While BOB's rules rest, and while one of them throws, the board can still be read.
  const { warn } = console;
  const said: string[] = [];
  let armed = false;
  /** On the empty ground beside the message that BOB shows then: a press on the message is none on the drawing. */
  const BY_MESSAGE: Spot = [560, 330];
  console.warn = (...words: unknown[]) => said.push(words.join(" "));
  const readable = (b: Bench, what: string) => {
    const look = lookOf(groundOf(b));
    const other = LOOKS[look === "dark" ? "light" : "dark"].ink;
    const lost = [...all(b).filter((e) => e.strokeColor === other).map((e) => e.id), ...(penOf(b) === other ? ["the pen"] : [])];
    check(`${what}: ${look}, and in the other look's ink: ${lost.join(", ") || "nothing"}`, lost.length === 0 && b.bob.view().look === look);
  };
  try {
    // Every object looks there last, and only the rules meet it.
    Object.defineProperty(Object.prototype, "bob", {
      configurable: true,
      get() {
        if (armed && new Error().stack?.includes("/tidy.ts")) throw new Error("This rule throws.");
        return undefined;
      },
      set(value: unknown) {
        Object.defineProperty(this, "bob", { value, configurable: true, enumerable: true, writable: true });
      },
    });
    const b = await open(stored([...things(), { ...box("odd", 700, 320), customData: { from: "elsewhere" } as never }]));
    armed = true;
    b.bob.look("light");
    await b.hand.quiet();
    readable(b, "Light board while a rule throws");
    check(`it is light, and BOB said ${said.length} time`, groundOf(b) === light.canvas && said.length === 1);
    await b.hand.undo();
    readable(b, "undone while a rule throws");
    await pick(b, "#fffce8");
    readable(b, "a colour of the learner's while the rules rest");
    await pick(b, "#0b1f3a");
    readable(b, "and another");
    armed = false;
    await b.hand.click(BY_MESSAGE);
    seen(b, "after the next press", "dark");
    check(`the rules work again: ${b.wrong().join("; ") || "whole"}`, b.wrong().length === 0);
    const c = await open(stored([...fills("light"), { ...box("odd", 700, 320), customData: { from: "elsewhere" } as never }], light.canvas));
    armed = true;
    c.bob.look("dark");
    await c.hand.quiet();
    read(c, "words on fills while a rule throws");
  } finally {
    armed = false;
    delete (Object.prototype as { bob?: unknown }).bob;
    console.warn = warn;
  }
  console.warn = () => {};
  try {
    const b = await open(stored(things()));
    const { updateScene } = b.editor;
    let spoils = true;
    // As if another rule wanted the icon elsewhere: the brake acts.
    b.editor.updateScene = (now) => {
      const elements = spoils ? now.elements?.map((e) => (e.id === "p-icon" ? { ...e, x: e.x + 5, version: e.version + 1 } : e)) : now.elements;
      updateScene({ ...now, ...(elements && { elements }) });
    };
    b.bob.change("p", { label: "Sessions" });
    await b.hand.quiet();
    check(`the brake has acted: ${b.wrong().length} wrong`, b.wrong().length > 0);
    await pick(b, light.canvas);
    readable(b, "a white ground after the brake");
    b.bob.look("dark");
    await b.hand.quiet();
    readable(b, "Dark board after the brake");
    spoils = false;
    await b.hand.click(BY_MESSAGE);
    seen(b, "after the next press", "dark");
    check(`all is put right: ${b.wrong().join("; ") || "whole"}`, b.wrong().length === 0);
  } finally {
    console.warn = warn;
  }
};

/**
 * How long, in ms, Excalidraw shows its grey "no picture" box after this, while nobody touches anything. A second is as long
 * as it looks. The box is grey up to its corner, where an icon lets the board show through.
 */
async function greyAfter(b: Bench, does: () => unknown): Promise<number> {
  const canvas = document.querySelector<HTMLCanvasElement>(".excalidraw__canvas-wrapper canvas");
  const context = canvas?.getContext("2d");
  if (!canvas || !context) throw new Error("The drawing is not on a canvas.");
  const isGrey = (e: El) => {
    const { scrollX, scrollY, zoom } = b.editor.getAppState();
    const at = (place: number, scroll: number) => Math.round(((place + 3 + scroll) * zoom.value * canvas.width) / canvas.clientWidth);
    return [...context.getImageData(at(e.x, scrollX), at(e.y, scrollY), 1, 1).data].slice(0, 3).every((part) => part === 0xe7);
  };
  const start = performance.now();
  await does();
  let last = 0;
  while (performance.now() - start < 1000) {
    if (live(b).some((e) => e.type === "image" && isGrey(e))) last = performance.now() - start;
    await wait(8);
  }
  return Math.round(last);
}

/** An icon that is new on the board shows at once, and not when Excalidraw next looks, which can be half a second or for ever. */
const showing: Scenario = async ({ open, check }) => {
  const SOON = 150;
  /** How often Excalidraw is given files. */
  const givingTo = (b: Bench) => {
    const { addFiles } = b.editor;
    const given = { times: 0 };
    b.editor.addFiles = (files) => {
      given.times += 1;
      addFiles(files);
    };
    return given;
  };
  {
    const b = await open(stored([...piece("p", "sql", "Links", 0, 0), ...piece("q", "queue", "Queue", 320, 0)]));
    const given = givingTo(b);
    // Excalidraw looks for new pictures by itself at most twice a second: the press before each of these is one such time.
    for (const technology of ["postgresql", "mysql", "sqlite"]) {
      await b.hand.click([700, 330]);
      await b.hand.click(middle(bodyOf(b, "p")));
      const [before, changes, times] = [picture(b), b.changes(), given.times];
      const grey = await greyAfter(b, () => b.bob.change("p", { catalogue: technology }));
      check(`${technology}: the grey box shows for ${grey} ms`, grey < SOON);
      check(`${technology}: one change to save, and its icon asked for ${given.times - times} time`, b.changes() - changes === 1 && given.times - times === 1);
      await b.hand.undo();
      check(`${technology}: one undo takes it back`, picture(b) === before);
    }
    const times = given.times;
    for (const part of ["kafka", "worker"]) {
      const grey = await greyAfter(b, () => b.bob.place({ piece: part }, null));
      check(`the first "${part}": the grey box shows for ${grey} ms`, grey < SOON);
    }
    check(`the second of a kind asks for nothing: ${given.times - times}`, (b.bob.place({ piece: "worker" }, null), await b.hand.quiet(), given.times - times === 2));

    // The editor holds this one, and has never read it: no element showed it.
    b.editor.addFiles([iconFile("icon-firewall")] as Parameters<Editor["addFiles"]>[0]);
    await b.hand.quiet();
    const wall = make([{ id: "wall", type: "image", x: 500, y: 300, width: 48, height: 48, fileId: "icon-firewall" } as never]);
    const [changes, asked] = [b.changes(), given.times];
    const grey = await greyAfter(b, () => b.editor.updateScene({ elements: [...all(b), ...wall] as never, captureUpdate: "IMMEDIATELY" }));
    check(`an icon that the editor holds and has not read: grey for ${grey} ms, asked for ${given.times - asked} time, ${b.changes() - changes} change`, grey < SOON && given.times - asked === 1 && b.changes() - changes === 1);

    const before = given.times;
    await b.hand.drag(middle(bodyOf(b, "q")), [360, 260]);
    await b.hand.click([700, 330]);
    check(`a drag asks for no picture: ${given.times - before}`, given.times === before);
  }
  {
    const whole = JSON.parse(stored(apart())) as { elements: El[] };
    const b = await open(JSON.stringify({ ...whole, elements: whole.elements.filter((e) => e.type !== "image") }));
    const grey = await greyAfter(b, () => {});
    check(`a stored board without its icons: ${live(b).filter((e) => e.type === "image").length} of 2 are there, and the grey box still shows for ${grey} ms`, live(b).filter((e) => e.type === "image").length === 2 && grey === 0);
    check(`that is nothing to save: ${b.changes()}, and no step: ${button("undo").disabled ? "none" : "one"}`, b.changes() === 0 && button("undo").disabled);
  }
  {
    // A rule moves the icon in the report in which it is new. Excalidraw clears the grey box only of the element for which it began to read.
    const b = await open(stored(apart()));
    const askew = make(piece("w", "worker", "Worker", 200, 260)).map((e) => (e.type === "image" ? { ...e, x: e.x + 9 } : e));
    const grey = await greyAfter(b, () => b.editor.updateScene({ elements: [...all(b), ...askew] as never, captureUpdate: "IMMEDIATELY" }));
    check(`a piece that comes with its icon in the wrong place: the grey box shows for ${grey} ms, ${b.wrong().join("; ") || "whole"}`, grey < SOON && b.wrong().length === 0);

    const whole = JSON.parse(stored(apart())) as { elements: El[] };
    const c = await open(JSON.stringify({ ...whole, elements: whole.elements.map((e) => (e.type === "image" ? { ...e, x: e.x + 9 } : e)) }));
    const still = await greyAfter(c, () => {});
    check(`a stored board with its icons in the wrong place: the grey box still shows for ${still} ms, ${c.wrong().join("; ") || "whole"}`, still === 0 && c.wrong().length === 0);
  }
  {
    // A board as it is stored has its icons from the start, and is not drawn once more for them.
    const b = await open(stored(apart()));
    const grey = await greyAfter(b, () => {});
    check(`a board that is whole: the grey box still shows for ${grey} ms`, grey === 0);
  }
};

/** The name field shows all of a name that is not very long. */
const widening: Scenario = async ({ open, check }) => {
  const b = await open(stored([...services()]));
  const field = () => {
    const found = nameField();
    if (!found) throw new Error("There is no name field.");
    return found;
  };
  const cut = () => field().scrollWidth - field().clientWidth;
  const box = () => field().getBoundingClientRect();
  const middleOf = () => box().x + box().width / 2;
  await b.hand.click(middle(bodyOf(b, "p")));
  await b.hand.key("Enter");
  const [width, wanted] = [box().width, b.hand.onScreen(middle(bodyOf(b, "p"))).clientX];
  check(`a short name: ${width} px wide`, Math.abs(width - 96) < 1);
  let before = width;
  for (const name of ["Checkout service", "Checkout service for one"]) {
    await b.hand.fill(name);
    check(`"${name}": ${box().width} px, ${cut()} px of it hidden, ${Math.abs(middleOf() - wanted).toFixed(1)} px beside its piece`, box().width > before && box().width <= 241 && cut() <= 0 && Math.abs(middleOf() - wanted) <= 1);
    before = box().width;
  }
  await b.hand.fill("A name that is so long that nobody reads all of it");
  check(`a very long one: ${box().width} px, and the rest is hidden`, Math.abs(box().width - 240) <= 1 && cut() > 0);
  await b.hand.fill("Pay");
  check(`short again: ${box().width} px`, Math.abs(box().width - width) < 1);
  await b.hand.key("Enter");

  await b.hand.click(GROUND);
  await b.hand.key("Enter");
  const { left } = box();
  await b.hand.fill("Everything that is about money");
  check(`a group's: ${box().width} px, from the same edge: ${(box().left - left).toFixed(1)}, ${cut()} px hidden`, box().width > 96 && cut() <= 0 && Math.abs(box().left - left) < 1);
  await b.hand.key("Escape");
};

/** Undo, Redo and Select All of the Mac's Edit menu. The bench has no such menu, and does what the page does when it is told of one. */
const editing: Scenario = async ({ open, check }) => {
  const choosing = (b: Bench) => async (item: string) => {
    chosenInMenu(item);
    await b.hand.quiet();
  };
  const marked = () => String(getSelection());
  const places: Record<string, () => unknown> = {
    "the drawing": () => document.querySelector<HTMLElement>(".excalidraw-container")!.focus(),
    "a button of the bar above": () => document.querySelector<HTMLElement>("header.bar button")!.focus(),
    nothing: () => (document.activeElement as HTMLElement | null)?.blur(),
  };
  for (const [where, put] of Object.entries(places)) {
    const b = await open(stored(apart()), true);
    const { step } = stepping(b, check);
    const choose = choosing(b);
    const empty = picture(b);
    await step("place a worker", () => b.bob.place({ piece: "worker" }, b.hand.onScreen([200, 260])));
    const one = picture(b);
    await step("place a queue", () => b.bob.place({ piece: "queue" }, b.hand.onScreen([500, 260])));
    const two = picture(b);
    await put();
    const on = document.activeElement;
    for (const [item, now, what] of [["undo", one, "the queue goes"], ["undo", empty, "the worker goes"], ["redo", one, "the worker is back"], ["redo", two, "the queue is back"]] as const) {
      await step(`${item}, the focus on ${where}`, () => choose(item));
      check(`${where}: ${item} is one step: ${what}`, picture(b) === now);
    }
    await step(`Select All, the focus on ${where}`, () => choose("selectAll"));
    check(`${where}: Select All takes every piece, and no words: "${marked()}"`, live(b).length === 12 && live(b).every((e) => isIn(b, e.id)) && marked() === "");
    check(`${where}: the focus stays there`, document.activeElement === on);
  }

  const b = await open(stored(apart()), true);
  const choose = choosing(b);
  const fields: Record<string, { begin: () => unknown; end?: () => unknown }> = {
    "a name field": {
      begin: async () => {
        await b.hand.click(middle(bodyOf(b, "p")));
        await b.hand.key("Enter");
      },
    },
    "the search": { begin: () => document.querySelector<HTMLElement>(".palette .field")!.focus() },
    "a note": {
      begin: async () => {
        await b.hand.click(middle(bodyOf(b, "p")));
        await b.hand.push(overButton("Note"));
      },
    },
    "a text on the board": {
      begin: async () => {
        await tool(b, "t");
        await b.hand.click([560, 260]);
      },
    },
  };
  for (const [where, { begin }] of Object.entries(fields)) {
    await b.hand.key("Escape");
    await begin();
    await b.hand.quiet();
    const field = document.activeElement as HTMLInputElement | HTMLTextAreaElement;
    const [was, old] = [picture(b), field.value];
    // As typing does it: only then has the field something to undo.
    document.execCommand("insertText", false, "Typed");
    await b.hand.quiet();
    const [typed, there] = [field.value, picture(b)];
    check(`${where}: something is typed: "${typed}"`, typed !== old && typed.includes("Typed"));
    await choose("undo");
    check(`${where}: Undo takes back what was typed, and nothing on the board: "${field.value}"`, field.value === old && picture(b) === was && document.activeElement === field);
    await choose("redo");
    check(`${where}: Redo brings it back: "${field.value}"`, field.value === typed && picture(b) === there);
    await choose("selectAll");
    check(`${where}: Select All marks what is in the field: ${field.selectionStart} to ${field.selectionEnd}`, field.selectionStart === 0 && field.selectionEnd === typed.length && document.activeElement === field);
    await b.hand.key("Escape");
    if (where === "the search") await b.hand.click([700, 330]);
  }

  // As with the keys: whoever has made a group by mistake has its name field open, and nothing typed in it.
  await b.hand.key("Escape");
  await b.hand.click([700, 330]);
  await b.hand.key("a", { metaKey: true });
  const ungrouped = picture(b);
  await b.hand.key("g", { metaKey: true });
  check("a new group asks for its name", nameField() !== null && picture(b) !== ungrouped);
  await choose("undo");
  check("Undo before anything is typed takes the group away, in one step", nameField() === null && picture(b) === ungrouped);
};

export const SCENARIOS: Readonly<Record<string, Scenario>> = {
  undo,
  copies,
  break: breaking,
  arrows: drawArrows,
  icons,
  groups,
  settles,
  erase: erasing,
  together,
  presses,
  pictures,
  brake,
  throwing,
  nudges,
  clicks,
  palette: fromPalette,
  docking,
  delete: deleting,
  eraser,
  wrap: wrapping,
  grips: gripping,
  nest: nesting,
  bar: barring,
  write: writing,
  narrow,
  leaving,
  keys: keying,
  letters: lettering,
  ends: ending,
  lands: landingEnds,
  again: reselecting,
  look: looking,
  shown: showing,
  ...DRAWN_BOARDS,
  ...CLEAR,
  ...FAMILY_BOARDS,
  ...PANEL,
  ...ASKED,
  wide: widening,
  edit: editing,
  ...framing,
  ...reaching,
  ...JOINED,
  ...PACKED,
  ...LIT,
  ...TALK,
  ...PROPOSED,
  ...CHALLENGES,
  ...ASIDE,
  ...FINAL,
  ...FINISHING,
  ...METHOD,
  ...WINDOW,
  ...EDGES,
  ...NOTES,
  ...SOLVING,
  ...ENDING,
  ...AGAIN,
  ...STOPPING,
  ...AT_HOME,
  ...LESSON,
  ...OVER_BOARD,
  ...TEACHING,
  ...EXPLAINING,
  ...LOOPS,
  ...GROWING,
  ...COMMENTS,
};
