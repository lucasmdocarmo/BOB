// The comments beside the pieces: where they stand, what they go along with, and how they hide. And the word "more" of a note.
import { exportToSvg } from "@excalidraw/excalidraw";
import { aroundOf } from "../canvas/elements.ts";
import { CaptureUpdateAction, newElementWith } from "../canvas/editor.ts";
import type { Edit } from "../api/types.ts";
import { MORE } from "../challenge/notes.ts";
import { bobOf, boxOf, drawnPoints, isReworded, noteOf, roleOf, type Box, type El } from "../pieces/bob.ts";
import { wrongs } from "../pieces/check.ts";
import { commentOf, leashOf } from "../pieces/comment.ts";
import { LOOKS } from "../pieces/look.ts";
import { LINES } from "../pieces/style.ts";
import { during, inApp, until } from "./challenge.ts";
import { twelve } from "./drawn.ts";
import { WIDE, answered, canAsk } from "./finish.ts";
import { wait, type Spot } from "./hand.ts";
import { live, picture, stored, type Bench, type Scenario } from "./scenarios.ts";

const add = (id: string, part: string, kind: string, name: string, near: string | null): Edit => ({ do: "add", id, part, kind, name, group: null, near }) as Edit;
const join = (from: string, to: string, label = "", later = false): Edit => ({ do: "connect", from, to, label, later });
const say = (of: string, text: string): Edit => ({ do: "comment", of, text });
/** A whole answer: nine pieces, ten arrows and four comments. */
const SOLUTION: readonly Edit[] = [
  add("n1", "Web client", "client", "Web app", null),
  add("n2", "API Gateway", "gateway", "API gateway", "n1"),
  add("n3", "Service", "service", "Metadata service", "n2"),
  add("n4", "PostgreSQL", "sql", "Metadata", "n3"),
  add("n5", "Redis", "cache", "Hot metadata", "n3"),
  add("n6", "Amazon S3", "blob", "File store", "n2"),
  add("n7", "Apache Kafka", "queue", "Upload events", "n6"),
  add("n8", "Worker", "worker", "Thumbnail worker", "n7"),
  add("n9", "CDN", "cdn", "CDN", "n1"),
  join("n1", "n2", "asks for a link"),
  join("n2", "n3", "metadata"),
  join("n3", "n4", "writes"),
  join("n3", "n5", "reads"),
  join("n1", "n6", "sends the file"),
  join("n6", "n7", "file is there", true),
  join("n7", "n8", "", true),
  join("n8", "n6", "thumbnail"),
  join("n1", "n9", "gets files"),
  join("n9", "n6", "on a miss"),
  say("n3", "keeps no data itself"),
  say("n7", "nobody waits for this"),
  say("n6", "files skip your own services"),
  say("n9", "close to the reader, so fast"),
];

const comments = (b: Bench) => live(b).filter((e) => commentOf(e));
const lines = (b: Bench) => live(b).filter((e) => leashOf(e));
const comment = (b: Bench, text: string) => comments(b).find((e) => said(e) === text);
const said = (e: El): string => (e.originalText ?? e.text ?? "").replace(/\s+/g, " ");
const bodyAt = (b: Bench, e: El | undefined) => live(b).find((each) => each.id === (e && commentOf(e)?.of));
const words = (b: Bench) => comments(b).map(said).sort().join(" / ");
const touch = (a: Omit<Box, "id">, b: Omit<Box, "id">) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const middle = (e: El): Spot => (({ x, y, width, height }) => [x + width / 2, y + height / 2] as const)(boxOf(e));
/** From the middle of its piece to the middle of the comment. */
const off = (b: Bench, e: El): string => {
  const body = bodyAt(b, e);
  return body ? [0, 1].map((n) => Math.round(middle(e)[n]! - middle(body)[n]!)).join() : "no piece";
};
/** Whether a straight stretch meets a box, tried at every px of it. */
const crosses = ([ax, ay]: Spot, [bx, by]: Spot, box: Omit<Box, "id">): boolean => {
  const steps = Math.ceil(Math.hypot(bx - ax, by - ay));
  return Array.from({ length: steps + 1 }, (_, n) => n / Math.max(1, steps)).some((t) => touch({ x: ax + (bx - ax) * t - 0.1, y: ay + (by - ay) * t - 0.1, width: 0.2, height: 0.2 }, box));
};
/** Where it shows. The words of an arrow follow it only on the screen: in the middle of its way. */
const boxOn = (b: Bench, e: El): Omit<Box, "id"> => {
  const arrow = e.containerId ? live(b).find((each) => each.id === e.containerId && each.type === "arrow") : undefined;
  if (!arrow) return boxOf(e);
  const way = drawnPoints({ ...arrow, points: arrow.points! });
  const [one, other] = [way[Math.floor((way.length - 1) / 2)]!, way[Math.ceil((way.length - 1) / 2)]!];
  return { x: (one[0] + other[0] - e.width) / 2, y: (one[1] + other[1] - e.height) / 2, width: e.width, height: e.height };
};
/** The board as a picture. An undo of Excalidraw also mends the place that the words of an arrow keep, which nobody sees. */
const seen = (b: Bench): string => {
  const words = new Set(live(b).filter((e) => e.containerId && live(b).some((each) => each.id === e.containerId && each.type === "arrow")).map((e) => e.id));
  return JSON.stringify((JSON.parse(picture(b)) as unknown[][]).map((each) => (words.has(String(each[0])) ? [...each.slice(0, 2), ...each.slice(4)] : each)));
};
/** What each comment lies on: pieces, words, notes, arrows and other comments. A group is what it may stand in. */
const lyingOn = (b: Bench): string[] =>
  comments(b).flatMap((e) => {
    const its = boxOf(e);
    return live(b).filter((other) => other.id !== e.id && !leashOf(other) && roleOf(other) !== "group").flatMap((other) => {
      const way = other.type === "arrow" ? drawnPoints({ ...other, points: other.points! }) : null;
      const isOn = way ? way.slice(1).some((at, n) => crosses(way[n] as Spot, at as Spot, its)) : touch(its, boxOn(b, other));
      return isOn ? [`"${said(e)}" on ${roleOf(other) ?? other.type} ${other.text ?? other.id}`] : [];
    });
  });

/** Where two pictures of a board part, for a check that fails. */
const unlike = (one: string, two: string): string => {
  const at = [...one].findIndex((letter, n) => letter !== two[n]);
  return at < 0 ? "" : `: ${one.slice(Math.max(0, at - 120), at + 60)} | ${two.slice(Math.max(0, at - 120), at + 60)}`;
};

/** The board with that answer applied. */
const solved = async (b: Bench, edits: readonly Edit[] = SOLUTION, parts: Record<string, string> = {}, solves?: number): Promise<boolean> => {
  b.bob.preview({ proposal: { edits: edits.map((edit) => ({ ...edit, why: "" })), dropped: 0 }, parts, solves } as Parameters<Bench["bob"]["preview"]>[0]);
  await b.hand.quiet();
  const isDone = b.bob.apply();
  await b.hand.quiet(200);
  return isDone;
};
const empty = (look: "light" | "dark" = "light") => stored([], LOOKS[look].canvas);
/** The learner lets go of what came. */
const letGo = async (b: Bench) => {
  b.editor.updateScene({ appState: { selectedElementIds: {}, selectedGroupIds: {} } });
  await b.hand.quiet();
};
const show = async (b: Bench) => {
  b.editor.scrollToContent(live(b) as never, { fitToViewport: true, viewportZoomFactor: 0.8, animate: false });
  await b.hand.quiet(300);
};

/** It comes with the answer, in one step with it, on free ground, and counts for nothing. */
const come: Scenario = async ({ fresh, check }) => {
  const b = await fresh(empty());
  const was = seen(b);
  check("the answer is applied", await solved(b));
  check(`its comments stand there: ${words(b)}`, comments(b).length >= 3 && lines(b).length === comments(b).length);
  check(`none lies on anything: ${lyingOn(b).join("; ") || "free"}`, lyingOn(b).length === 0);
  check(`the rules find nothing wrong: ${b.wrong().join("; ") || "whole"}`, b.wrong().length === 0);
  const design = b.bob.design();
  check(`Claude is told of nine pieces and no words of the learner's: ${design.pieces.length}, ${design.drawn.length}`, design.pieces.length === 9 && design.drawn.length === 0);
  check(`and what BOB wrote beside them: ${design.pieces.flatMap((p) => p.comment ?? []).join(" / ")}`, design.pieces.filter((p) => p.comment).length === comments(b).length);
  check(`they are not selected with it: ${b.bob.view().comments}`, comments(b).every((e) => !b.editor.getAppState().selectedElementIds[e.id]) && b.bob.view().comments === "shown");
  const [full, fixes] = [seen(b), b.corrections()];
  await wait(500);
  check("at rest nothing more is put right", b.corrections() === fixes && seen(b) === full);
  await b.hand.undo();
  await b.hand.quiet(200);
  check(`one undo takes all of it: ${live(b).length}`, seen(b) === was && b.bob.view().comments === "none");
  await b.hand.redo();
  await b.hand.quiet(200);
  check("one redo brings all of it", seen(b) === full && lyingOn(b).length === 0);
  // Saved and opened again it is the same.
  const again = await fresh(b.snapshot().scene);
  await again.hand.quiet(300);
  check(`opened again nothing has to be put right: ${again.corrections()}`, again.corrections() === 0 && again.changes() === 0 && comments(again).length === lines(again).length);
};

/** The learner moves a piece, by hand and by key, deletes it, and brings it back. */
const goAlong: Scenario = async ({ fresh, check }) => {
  const b = await fresh(empty());
  await solved(b);
  await letGo(b);
  await show(b);
  const text = "keeps no data itself";
  const its = () => comment(b, text);
  check("it is there", its() !== undefined);
  const [before, stands] = [seen(b), off(b, its()!)];
  const from = middle(bodyAt(b, its())!);
  let held = "";
  await b.hand.drag(from, [from[0] + 60, from[1] - 300], {}, () => void (held = off(b, its()!)));
  check(`while the hand moves the piece it comes along: ${stands}, held ${held}`, held === stands);
  check(`let go of, it stands beside it on free ground: ${its() ? off(b, its()!) : "left out"}; ${lyingOn(b).join("; ") || "free"}`, lyingOn(b).length === 0 && lines(b).length === comments(b).length);
  check(`whole: ${b.wrong().join("; ")}`, b.wrong().length === 0);
  const after = seen(b);
  await b.hand.undo();
  await b.hand.quiet(200);
  check("one undo puts both back", seen(b) === before);
  await b.hand.redo();
  await b.hand.quiet(200);
  check(`one redo moves both${unlike(after, seen(b))}`, seen(b) === after);
  await b.hand.undo();
  await b.hand.quiet(200);

  await b.hand.click(from);
  for (let n = 0; n < 3; n += 1) await b.hand.key("ArrowDown");
  check(`moved by key it comes along: ${its() ? off(b, its()!) : "left out"}`, its() !== undefined && lyingOn(b).length === 0 && b.wrong().length === 0);
  const keyed = [comments(b).length, lines(b).length];
  await b.hand.key("Delete");
  await b.hand.quiet(200);
  check(`deleted, the piece takes its comment and the line along: ${comments(b).length}, ${lines(b).length}`, its() === undefined && comments(b).length === lines(b).length && b.wrong().length === 0);
  await b.hand.undo();
  await b.hand.quiet(200);
  check(`one undo brings all back: ${comments(b).length}, ${lines(b).length}`, its() !== undefined && [comments(b).length, lines(b).length].join() === keyed.join() && b.wrong().length === 0);
};

/** Pressed itself: it can be moved, taken away and written anew, and the learner's words are the learner's. */
const byHand: Scenario = async ({ fresh, check }) => {
  const b = await fresh(empty());
  await solved(b);
  await letGo(b);
  await show(b);
  const text = "keeps no data itself";
  const its = comment(b, text)!;
  const body = bodyAt(b, its)!;
  const [x, y] = middle(its);
  await b.hand.drag([x, y], [x + 30, y - 260]);
  const at = middle(comment(b, text)!);
  check(`where the learner puts it, it stays: ${at.map(Math.round)} from ${[x, y].map(Math.round)}`, Math.abs(at[0] - x - 30) < 2 && Math.abs(at[1] - y + 260) < 2);
  await b.hand.undo();
  await b.hand.quiet(200);
  await b.hand.click(middle(comment(b, text)!));
  await b.hand.key("Delete");
  await b.hand.quiet(200);
  check(`taken away it is gone, with its line: ${comments(b).length}, ${lines(b).length}`, comment(b, text) === undefined && comments(b).length === lines(b).length && live(b).some((e) => e.id === body.id));
  await b.hand.undo();
  await b.hand.quiet(200);
  check("and undo brings it", comment(b, text) !== undefined && comments(b).length === lines(b).length);
  await b.hand.doubleClick(middle(comment(b, text)!));
  await b.hand.type("my own words");
  await b.hand.key("Escape");
  await b.hand.quiet(300);
  const design = b.bob.design();
  check(`what the learner writes into it is theirs: ${JSON.stringify(design.drawn.map(({ label }) => label))}`, live(b).some((e) => e.text?.includes("my own words")) && design.pieces.every((p) => p.comment !== text));
  check(`whole: ${b.wrong().join("; ")}`, b.wrong().length === 0);
};

/** Writes these words into a comment, as a hand does. */
const reword = async (b: Bench, text: string, own: string) => {
  await b.hand.doubleClick(middle(comment(b, text)!));
  await b.hand.type(own);
  await b.hand.key("Escape");
  await b.hand.quiet(300);
};
const isSeen = (e: El | undefined): boolean => e !== undefined && ((e as { opacity?: number }).opacity ?? 100) > 0 && e.locked !== true;

/** Words that the learner has written into a comment are never hidden, not soft, and stay when the piece goes. */
const reworded: Scenario = async ({ fresh, check }) => {
  const b = await fresh(empty());
  await solved(b);
  await letGo(b);
  await show(b);
  const own = "my own words";
  const mine = () => live(b).find((e) => e.type === "text" && said(e) === own);
  const body = bodyAt(b, comment(b, "keeps no data itself"))!.id;
  await reword(b, "keeps no data itself", own);
  b.bob.comments(false);
  await b.hand.quiet(200);
  check(`hidden are BOB's alone: ${b.bob.view().comments}`, isSeen(mine()) && b.bob.view().comments === "hidden" && comments(b).filter((e) => said(e) !== own).every((e) => !isSeen(e)));
  await letGo(b);
  await b.hand.click(middle(live(b).find((e) => e.id === body)!));
  await b.hand.key("Delete");
  await b.hand.quiet(300);
  check("their piece is deleted, and they can be seen and pressed", isSeen(mine()) && commentOf(mine()!) === undefined && b.wrong().length === 0);
  b.bob.comments(true);
  b.bob.look("dark");
  await b.hand.quiet(300);
  check(`on the dark board they have its ink: ${mine()?.strokeColor}`, isSeen(mine()) && mine()?.strokeColor === LOOKS.dark.ink);
};

/** A piece that becomes something else loses its comment, whoever swaps it. */
const swapped: Scenario = async ({ fresh, check }) => {
  const b = await fresh(empty());
  await solved(b);
  await letGo(b);
  const text = "keeps no data itself";
  const body = bodyAt(b, comment(b, text))!;
  const before = seen(b);
  b.bob.change(bobOf(body)!.owner, { catalogue: "kafka" });
  await b.hand.quiet(300);
  check(`swapped by the learner, the piece has no comment: ${words(b)}`, comment(b, text) === undefined && lines(b).length === comments(b).length && b.wrong().length === 0);
  const after = seen(b);
  await b.hand.undo();
  await b.hand.quiet(300);
  check(`one undo brings both back${unlike(before, seen(b))}`, seen(b) === before);
  await b.hand.redo();
  await b.hand.quiet(300);
  check(`one redo swaps again${unlike(after, seen(b))}`, seen(b) === after);
  await b.hand.undo();
  await b.hand.quiet(300);
  const { pieces } = b.bob.design();
  const parts = Object.fromEntries(pieces.map((p) => [p.id, p.element]));
  const of = pieces.find((p) => p.element === body.id)!.id;
  check("a proposal swaps it", await solved(b, [{ do: "swap", of, part: "Apache Kafka", kind: "queue" } as Edit], parts));
  check(`and the comment goes with that too: ${words(b)}`, comment(b, text) === undefined);
  await b.hand.undo();
  await b.hand.quiet(300);
  check("one undo brings it back", comment(b, text) !== undefined && b.wrong().length === 0);
  check("a swap with a comment of its own", await solved(b, [{ do: "swap", of, part: "Apache Kafka", kind: "queue" } as Edit, say(of, "keeps what came in order")], parts));
  check(`has that one: ${words(b)}`, comment(b, text) === undefined && comment(b, "keeps what came in order") !== undefined && b.wrong().length === 0);
};

/** Another way for the same stage: BOB's comments of the first go in the same step. Those of another stage and the learner's stay. */
const anotherWay: Scenario = async ({ fresh, check }) => {
  const b = await fresh(empty());
  await solved(b, SOLUTION, {}, 6);
  await letGo(b);
  await show(b);
  const partsNow = () => Object.fromEntries(b.bob.design().pieces.map((p) => [p.id, p.element]));
  const idOf = (label: string) => b.bob.design().pieces.find((p) => p.label.replace(/\s+/g, " ") === label)!.id;
  const own = "my own words";
  await reword(b, "nobody waits for this", own);
  await letGo(b);
  await solved(b, [add("m1", "Memcached", "cache", "Page cache", idOf("Metadata")), say("m1", "may forget everything")], partsNow(), 7);
  await letGo(b);
  const first = seen(b);
  check(`stage 7 adds one and takes none: ${words(b)}`, comment(b, "may forget everything") !== undefined && comment(b, "keeps no data itself") !== undefined);
  await solved(b, [add("k1", "Service", "service", "Search", idOf("API gateway")), say("k1", "answers from its own index")], partsNow(), 6);
  check(`another way for stage 6 has its own alone: ${words(b)}`, comment(b, "answers from its own index") !== undefined && comment(b, "may forget everything") !== undefined && live(b).some((e) => said(e) === own) && !/keeps no data|skip your|close to/.test(words(b)));
  check(`whole: ${b.wrong().join("; ")}; ${lyingOn(b).join("; ") || "free"}`, b.wrong().length === 0 && lyingOn(b).length === 0 && lines(b).length === comments(b).length);
  await b.hand.undo();
  await b.hand.quiet(300);
  check(`one undo brings the first ones back${unlike(first, seen(b))}`, seen(b) === first);
};

/** An arrow that the learner draws to a comment finds it there, also after a move of its piece. */
const pointedAt: Scenario = async ({ fresh, check }) => {
  const b = await fresh(empty());
  await solved(b);
  await letGo(b);
  await show(b);
  const text = "nobody waits for this";
  const [x, y] = middle(comment(b, text)!);
  const stood = [x, y].map(Math.round).join();
  b.editor.setActiveTool({ type: "arrow" });
  await b.hand.quiet();
  await b.hand.drag([x + 260, y + 110], [x + 20, y + 2]);
  await b.hand.quiet(300);
  const arrow = () => live(b).filter((e) => e.type === "arrow").at(-1)!;
  check(`it is joined to the comment: ${arrow().endBinding?.elementId === comment(b, text)?.id}`, arrow().endBinding?.elementId === comment(b, text)?.id);
  check(`which stays where it was: ${stood}, ${middle(comment(b, text)!).map(Math.round)}`, middle(comment(b, text)!).map(Math.round).join() === stood && b.wrong().length === 0);
  await letGo(b);
  b.editor.setActiveTool({ type: "selection" });
  const from = middle(bodyAt(b, comment(b, text))!);
  await b.hand.drag(from, [from[0] - 90, from[1] + 90]);
  await b.hand.quiet(300);
  const end = drawnPoints({ ...arrow(), points: arrow().points! }).at(-1)!;
  const its = boxOf(comment(b, text)!);
  const far = Math.hypot(Math.max(its.x - end[0], 0, end[0] - its.x - its.width), Math.max(its.y - end[1], 0, end[1] - its.y - its.height));
  check(`the arrow still ends at it after a move of the piece: ${Math.round(far)} px off; ${b.wrong().join("; ") || "whole"}`, far < 20 && b.wrong().length === 0);
};

/** One button hides them all. What the learner does meanwhile goes on, and nothing of the drawing changes. */
const hide: Scenario = async ({ fresh, check }) => {
  const b = await fresh(empty());
  await solved(b);
  await letGo(b);
  await show(b);
  const [count, before] = [comments(b).length, words(b)];
  b.bob.comments(false);
  await b.hand.quiet(200);
  check(`hidden, none can be seen: ${b.bob.view().comments}`, b.bob.view().comments === "hidden" && [...comments(b), ...lines(b)].every((e) => (e as { opacity?: number }).opacity === 0));
  check(`whole: ${b.wrong().join("; ")}`, b.wrong().length === 0);
  const its = comment(b, "keeps no data itself")!;
  await b.hand.click(middle(its));
  check("a press where one was finds nothing", Object.values(b.editor.getAppState().selectedElementIds).filter(Boolean).length === 0);
  const from = middle(bodyAt(b, its)!);
  await b.hand.drag(from, [from[0], from[1] - 200]);
  b.bob.comments(true);
  await b.hand.quiet(200);
  check(`shown again they stand where their pieces are: ${words(b)}`, b.bob.view().comments === "shown" && lyingOn(b).length === 0 && lines(b).length === comments(b).length && comments(b).length <= count);
  await b.hand.undo();
  await b.hand.quiet(200);
  check(`undo is the move, not the button: ${words(b)}`, middle(live(b).find((e) => e.id === commentOf(its)?.of)!).map(Math.round).join() === from.map(Math.round).join() && b.bob.view().comments === "shown" && words(b) === before && b.wrong().length === 0);
};

/** What the button says is what is so: all of BOB's comments and their lines are seen and can be pressed, or none is. */
const told = (b: Bench): string => {
  const its = comments(b).filter((e) => !isReworded(e));
  const shows = (e: El) => ((e as { opacity?: number }).opacity ?? 100) > 0;
  const seen = its.filter((e) => shows(e) && !e.locked && lines(b).every((l) => leashOf(l)?.of !== e.id || shows(l))).length;
  const unseen = its.filter((e) => !shows(e) && e.locked && lines(b).every((l) => leashOf(l)?.of !== e.id || !shows(l))).length;
  const is = its.length === 0 ? "none" : seen === its.length ? "shown" : unseen === its.length ? "hidden" : `${seen} seen and ${unseen} not, of ${its.length}`;
  return b.bob.view().comments === is ? is : `the button says ${b.bob.view().comments}: ${is}`;
};

/** Hiding is no step. So whatever is undone and done again around it, the button says what is so, and one press on it is enough. */
const hideAndUndo: Scenario = async ({ fresh, check }) => {
  const acts: readonly [string, (b: Bench) => Promise<void> | void][] = [
    ["a move", async (b) => {
      const [x, y] = middle(bodyAt(b, comment(b, "keeps no data itself"))!);
      await b.hand.drag([x, y], [x, y - 160]);
    }],
    ["Icons", (b) => b.bob.show("icon")],
    ["Dark board", (b) => b.bob.look("dark")],
    ["Colour by kind", (b) => check("there is something to colour", b.bob.colourByKind())],
    ["another way", async (b) => {
      const parts = Object.fromEntries(b.bob.design().pieces.map((p) => [p.id, p.element]));
      const near = b.bob.design().pieces.find((p) => p.label.replace(/\s+/g, " ") === "API gateway")!.id;
      await solved(b, [add("k1", "Service", "service", "Search", near), say("k1", "answers from its own index")], parts, 6);
      await letGo(b);
    }],
    ["Clear", (b) => b.bob.eraseEverything()],
  ];
  for (const [what, act] of acts) {
    for (const isFirst of [true, false]) {
      const b = await fresh(empty());
      await solved(b, SOLUTION, {}, 6);
      await letGo(b);
      await show(b);
      const press = async (shown: boolean) => {
        b.bob.comments(shown);
        await b.hand.quiet(200);
      };
      const back = async (way: "undo" | "redo") => {
        await b.hand[way]();
        await b.hand.quiet(300);
      };
      const found: string[] = [];
      const look = (when: string, ...right: string[]) => {
        const is = told(b);
        if (!right.includes(is) || b.wrong().length > 0) found.push(`${when}: ${is} ${b.wrong().join("; ")}`);
      };
      // Pieces from before there were colours.
      const plain = { strokeColor: LOOKS.light.ink, backgroundColor: "transparent", ...LINES.before };
      if (what === "Colour by kind") b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => (roleOf(e) === "outline" ? newElementWith(e, plain as never) : e)), captureUpdate: CaptureUpdateAction.NEVER });
      await b.hand.quiet(200);
      if (!isFirst) await press(false);
      await act(b);
      await b.hand.quiet(300);
      look("done", "shown", "hidden", "none");
      if (isFirst) await press(false);
      else await press(true);
      look("pressed", isFirst ? "hidden" : "shown", "none");
      for (const way of ["undo", "redo", "undo"] as const) {
        await back(way);
        look(way, "shown", "hidden", "none");
      }
      // Whatever it says now, the button brings them all, takes them all, and brings them again.
      for (const shown of [true, false, true]) {
        await press(shown);
        look(shown ? "Show" : "Hide", shown ? "shown" : "hidden");
      }
      const fixes = b.corrections();
      await wait(300);
      if (b.corrections() !== fixes) found.push("it does not come to rest");
      check(`${what}, ${isFirst ? "then hidden" : "while they are hidden, then shown"}, undone and done again: ${found.join(" | ") || "it says what is so"}`, found.length === 0);
    }
  }
};

/** What takes the things of the drawing takes no comment for one: they go where their pieces go. */
const noThings: Scenario = async ({ fresh, check }) => {
  const b = await fresh(empty());
  await solved(b);
  await letGo(b);
  await show(b);
  const press = async (...ids: string[]) => {
    b.editor.updateScene({ appState: { selectedElementIds: Object.fromEntries(ids.map((id) => [id, true])), selectedGroupIds: {} } as never });
    await b.hand.quiet();
  };
  const everything = () => press(...live(b).filter((e) => !e.locked).map((e) => e.id));
  const calm = (what: string) => check(`${what}: ${lyingOn(b).join("; ") || "free"}; ${b.wrong().join("; ") || "whole"}`, lyingOn(b).length === 0 && b.wrong().length === 0 && comments(b).every((e) => !commentOf(e)!.hand));
  const bodies = () => live(b).filter((e) => roleOf(e) === "body").map(({ id, x, y }) => `${id} ${Math.round(x)} ${Math.round(y)}`).join();
  const was = seen(b);
  for (const how of ["across", "down", "top", "left"] as const) {
    await press(...live(b).filter((e) => !e.locked && !commentOf(e)).map((e) => e.id));
    b.bob.align(how);
    await b.hand.quiet(300);
    const bare = bodies();
    await b.hand.undo();
    await b.hand.quiet(300);
    await everything();
    check(`nine things to line up: ${b.bob.view().align}`, b.bob.view().align === 9);
    b.bob.align(how);
    await b.hand.quiet(300);
    check(`${how}: the pieces lie as they do without the comments`, bodies() === bare);
    if (how === "across" || how === "down") calm(how);
    else check(`${how}: no comment is put there by hand: ${b.wrong().join("; ") || "whole"}`, comments(b).every((e) => !commentOf(e)!.hand) && b.wrong().length === 0);
    await b.hand.undo();
    await b.hand.quiet(300);
    check(`one undo puts all back${unlike(was, seen(b))}`, seen(b) === was);
  }

  // A group goes around the pieces, not around what is said of them.
  const its = comment(b, "nobody waits for this")!;
  const alone = bodyAt(b, its)!;
  const partsOf = (body: El) => live(b).filter((e) => bobOf(e)?.owner === bobOf(body)?.owner && !commentOf(e) && !leashOf(e)).map((e) => e.id);
  const frame = async (...ids: string[]) => {
    await press(...ids);
    b.bob.wrap("plain");
    await b.hand.quiet(300);
    await b.hand.key("Escape");
    const group = live(b).find((e) => roleOf(e) === "group");
    const box = group && [group.x, group.y, group.width, group.height].map(Math.round).join();
    await letGo(b);
    return box;
  };
  const bare = await frame(...partsOf(alone));
  await b.hand.undo();
  await b.hand.quiet(300);
  const both = await frame(...partsOf(alone), its.id);
  check(`a group around a piece and its comment is as large as around the piece: ${bare}, ${both}`, bare !== undefined && bare === both);
  calm("in a group");
  await b.hand.undo();
  await b.hand.quiet(300);
  const none = await frame(its.id);
  check(`and there is none around a comment alone: ${none}`, none === undefined);

  // Excalidraw's own group around all, and a move of it.
  await everything();
  await b.hand.key("g", { metaKey: true });
  await b.hand.quiet(300);
  check(`Cmd+G on everything: ${b.wrong().join("; ") || "whole"}, ${told(b)}`, b.wrong().length === 0 && told(b) === "shown" && lines(b).length === comments(b).length);
  await b.hand.undo();
  await b.hand.quiet(300);
  await everything();
  await b.hand.key("Delete");
  await b.hand.quiet(300);
  check(`Delete on everything leaves nothing: ${live(b).length}, ${b.bob.view().comments}`, live(b).length === 0 && b.bob.view().comments === "none");
  await b.hand.undo();
  await b.hand.quiet(300);
  check(`and one undo brings all${unlike(was, seen(b))}`, seen(b) === was);
};

/** Claude has remarks on what is there already, and no change: they come. When they are all there too, there is nothing to apply. */
const only: Scenario = async ({ fresh, check }) => {
  const b = await fresh(empty());
  await solved(b, SOLUTION.filter((edit) => edit.do !== "comment"));
  await letGo(b);
  await show(b);
  const was = seen(b);
  const parts = () => Object.fromEntries(b.bob.design().pieces.map((p) => [p.id, p.element]));
  const of = b.bob.design().pieces.find((p) => p.label.replace(/\s+/g, " ") === "Metadata service")!.id;
  const edits = [say(of, "keeps no data itself")];
  check("remarks alone are applied", await solved(b, edits, parts()));
  check(`and are on the board: ${words(b)}`, words(b) === "keeps no data itself" && told(b) === "shown" && lyingOn(b).length === 0 && b.wrong().length === 0 && b.bob.view().proposed === null);
  const full = seen(b);
  check("the same ones again are nothing to apply", !(await solved(b, edits, parts())) && seen(b) === full);
  b.bob.preview(null);
  await b.hand.undo();
  await b.hand.quiet(300);
  check(`one undo takes them${unlike(was, seen(b))}`, seen(b) === was);
};

/** While a step is taught: its light is on the comment of the piece too, and nothing is applied that is not to be seen. */
const taught: Scenario = async ({ fresh, check }) => {
  const b = await fresh(empty());
  await solved(b);
  await letGo(b);
  await show(b);
  const holes = () => document.querySelectorAll(".along mask:first-of-type rect[fill=black]").length;
  const marks = () => [...document.querySelectorAll<HTMLElement>(".layer > .step-mark")].filter((mark) => !mark.hidden).length;
  const its = comment(b, "keeps no data itself")!;
  const covers = (e: El) => [...document.querySelectorAll(".along mask:first-of-type rect[fill=black]")].some((hole) => {
    const [x, y, width, height] = ["x", "y", "width", "height"].map((name) => Number(hole.getAttribute(name)));
    const box = boxOf(e);
    return x! <= box.x && y! <= box.y && x! + width! >= box.x + box.width && y! + height! >= box.y + box.height;
  });
  b.bob.spotlight([bodyAt(b, its)!.id]);
  await b.hand.quiet(300);
  check(`the piece, its comment and the line are bright, and no other comment: ${holes()}`, holes() === 3 && covers(its) && lines(b).some((l) => leashOf(l)?.of === its.id && covers(l)) && comments(b).every((e) => e.id === its.id || !covers(e)));
  b.bob.comments(false);
  await b.hand.quiet(300);
  check(`hidden, there is nothing to light: ${holes()}`, holes() === 1);
  b.bob.comments(true);
  await b.hand.quiet(300);
  check(`and shown again it is lit: ${holes()}`, holes() === 3);

  const parts = Object.fromEntries(b.bob.design().pieces.map((p) => [p.id, p.element]));
  const [near] = b.bob.design().pieces;
  b.bob.preview({ proposal: { edits: [{ ...add("m1", "Memcached", "cache", "Page cache", near!.id), why: "" }], dropped: 0 }, parts } as Parameters<Bench["bob"]["preview"]>[0]);
  await b.hand.quiet(300);
  const was = seen(b);
  check(`under the light the marks are away: ${marks()}`, marks() === 0 && b.bob.view().proposed !== null);
  check("Apply then changes nothing", !b.bob.apply() && seen(b) === was);
  await b.hand.quiet(300);
  check(`but brings the marks, and says so: ${marks()}, "${b.editor.getAppState().toast?.message}"`, marks() > 0 && b.bob.view().spot === null && /Apply again/.test(b.editor.getAppState().toast?.message ?? ""));
  b.bob.spotlight([bodyAt(b, its)!.id]);
  await b.hand.quiet(300);
  b.bob.goToMarks([0]);
  await b.hand.quiet(300);
  check(`a line of the card brings them too: ${marks()}`, marks() > 0 && b.bob.view().spot === null);
  check("and Apply with the marks in sight applies", b.bob.apply() && b.bob.view().proposed === null);
  await b.hand.quiet(300);
  check(`as ever: ${b.wrong().join("; ") || "whole"}`, seen(b) !== was && b.wrong().length === 0);
};

/** A copy of a piece has a comment of its own. The looks of the board, and what clears it, know them too. */
const others: Scenario = async ({ fresh, check }) => {
  const b = await fresh(empty());
  await solved(b);
  await letGo(b);
  await show(b);
  const text = "keeps no data itself";
  const its = comment(b, text)!;
  await b.hand.click(middle(bodyAt(b, its)!));
  await b.hand.copy();
  await b.hand.paste([middle(its)[0], middle(its)[1] - 420]);
  await b.hand.quiet(300);
  check(`the copy of a piece alone brings no second comment: ${words(b)}`, comments(b).filter((e) => said(e) === text).length === 1 && b.wrong().length === 0);
  await b.hand.undo();
  await b.hand.quiet(200);

  const selected = Object.fromEntries(live(b).filter((e) => !leashOf(e)).map((e) => [e.id, true]));
  b.editor.updateScene({ appState: { selectedElementIds: selected } as never });
  await b.hand.quiet();
  await b.hand.copy();
  const [n, far] = [comments(b).length, Math.max(...live(b).map((e) => e.x + e.width))];
  b.editor.scrollToContent([...live(b), { ...its, id: "far", x: far + 2400 }] as never, { fitToViewport: true, viewportZoomFactor: 0.9, animate: false });
  await b.hand.quiet(300);
  await b.hand.paste([far + 1200, middle(its)[1]]);
  await b.hand.quiet(400);
  check(`a copy of everything has its own comments, each at its own piece: ${comments(b).length}, ${lines(b).length}`, comments(b).length === 2 * n && lines(b).length === 2 * n && new Set(comments(b).map((e) => commentOf(e)!.of)).size === 2 * n && lyingOn(b).length === 0);
  check(`whole: ${b.wrong().join("; ")}`, b.wrong().length === 0);
  await b.hand.undo();
  await b.hand.quiet(200);
  await letGo(b);

  const stand = words(b);
  for (const [what, act] of [["dark", () => b.bob.look("dark")], ["icons", () => b.bob.show("icon")], ["drawn", () => b.bob.show("drawn")], ["light", () => b.bob.look("light")]] as const) {
    act();
    await b.hand.quiet(300);
    check(`${what}: they stand on free ground: ${lyingOn(b).join("; ") || "free"}; ${b.wrong().join("; ") || "whole"}`, words(b) === stand && lyingOn(b).length === 0 && b.wrong().length === 0);
  }
  b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => (roleOf(e) === "body" ? newElementWith(e, { isDeleted: true }) : e)), captureUpdate: CaptureUpdateAction.IMMEDIATELY });
  await b.hand.quiet(300);
  check(`with all pieces gone none is left: ${comments(b).length}, ${lines(b).length}`, comments(b).length === 0 && lines(b).length === 0 && b.bob.view().comments === "none");
};

/** A group that is moved, tidying up, a duplicate, the eraser, a picture of the board, the colours, and "Clear". */
const together: Scenario = async ({ fresh, check }) => {
  const b = await fresh(empty());
  const calm = (what: string) => check(`${what}: ${words(b)}; ${lyingOn(b).join("; ") || "free"}; ${b.wrong().join("; ") || "whole"}`, lyingOn(b).length === 0 && lines(b).length === comments(b).length && b.wrong().length === 0);
  await solved(b);
  await letGo(b);
  await show(b);
  const text = "nobody waits for this";
  const its = () => comment(b, text);
  const select = async (...ids: string[]) => {
    b.editor.updateScene({ appState: { selectedElementIds: Object.fromEntries(ids.map((id) => [id, true])), selectedGroupIds: {} } as never });
    await b.hand.quiet();
  };
  const queue = bodyAt(b, its())!.id;
  const worker = b.bob.design().pieces.find((p) => p.label.replace(/\s+/g, " ") === "Thumbnail worker")!.element;
  // Two pieces are put into a group, by the button of the bar. Then the group is moved.
  await select(...live(b).filter((e) => [queue, worker].includes(e.id) || live(b).some((body) => [queue, worker].includes(body.id) && bobOf(body)?.owner === bobOf(e)?.owner && !commentOf(e) && !leashOf(e))).map((e) => e.id));
  b.bob.wrap("plain");
  await b.hand.quiet(300);
  await b.hand.key("Escape");
  calm("in a group");
  // A copy: Excalidraw changes what is dragged in place.
  const group = { ...live(b).find((e) => roleOf(e) === "group")! };
  check(`the group has the two pieces: ${b.bob.design().pieces.filter((p) => p.group).length}`, b.bob.design().pieces.filter((p) => p.group).length === 2);
  await letGo(b);
  const was = seen(b);
  const corner: Spot = [group.x + 60, group.y + 2];
  const stands = its() && off(b, its()!);
  let held: string | undefined;
  await b.hand.drag(corner, [corner[0] + 40, corner[1] + 160], {}, () => void (held = its() && off(b, its()!)));
  check(`the group moves with the comment in it: ${stands}, held ${held}`, held === stands && Math.round(live(b).find((e) => e.id === group.id)!.y - group.y) === 160);
  calm("moved");
  await b.hand.undo();
  await b.hand.quiet(200);
  check(`one undo puts it all back${unlike(was, seen(b))}`, seen(b) === was);

  await select(...b.bob.design().pieces.slice(0, 4).map((p) => p.element));
  b.bob.align("left");
  await b.hand.quiet(300);
  calm("in line");
  await b.hand.undo();
  await b.hand.quiet(200);
  check(`one undo puts them back${unlike(was, seen(b))}`, seen(b) === was);

  await select(queue);
  b.bob.duplicate();
  await b.hand.quiet(300);
  calm("a second one");
  await b.hand.undo();
  await b.hand.quiet(200);
  await letGo(b);

  const svg = async () => (await exportToSvg({ elements: b.editor.getSceneElements(), appState: b.editor.getAppState(), files: null })).outerHTML;
  check("a picture of the board shows them", (await svg()).includes("keeps no data itself"));
  const at = middle(its()!);
  b.editor.setActiveTool({ type: "eraser" });
  await b.hand.quiet();
  await b.hand.drag([at[0] - 5, at[1]], [at[0] + 5, at[1]]);
  b.editor.setActiveTool({ type: "selection" });
  await b.hand.quiet(200);
  check(`the eraser takes one with its line, and it stays away: ${words(b)}`, its() === undefined);
  calm("erased");
  b.bob.colourByKind();
  await b.hand.quiet(200);
  calm("coloured");
  const n = live(b).length;
  b.bob.eraseEverything();
  await b.hand.quiet(300);
  check(`"Clear" leaves nothing: ${live(b).length}, ${b.bob.view().comments}`, live(b).length === 0 && b.bob.view().comments === "none" && b.bob.isEmpty());
  await b.hand.undo();
  await b.hand.quiet(300);
  check(`and one undo brings all: ${live(b).length} of ${n}`, live(b).length === n);
  calm("back");
};

/** A board that is full: a comment is left out rather than laid on something, and nobody is told. */
const crowded: Scenario = async ({ fresh, check }) => {
  const b = await fresh(stored(twelve(), LOOKS.light.canvas));
  const { pieces } = b.bob.design();
  const bodies = pieces.map((p) => live(b).find((e) => e.id === p.element)!);
  // Text of the learner's on all free ground around the first piece, and none around the last.
  const first = boxOf(bodies[0]!);
  const wall = Array.from({ length: 1500 }, (_, n) => ({ id: `wall${n}`, type: "rectangle", x: first.x - 520 + (n % 30) * 40, y: first.y - 420 + Math.floor(n / 30) * 18, width: 34, height: 12 }));
  const free = wall.filter((w) => !live(b).some((e) => touch({ ...boxOf(e), y: boxOf(e).y - 1, height: boxOf(e).height + 2 }, w)));
  const { convertToExcalidrawElements } = await import("@excalidraw/excalidraw");
  b.editor.updateScene({ elements: [...b.editor.getSceneElementsIncludingDeleted(), ...convertToExcalidrawElements(free as never, { regenerateIds: false })] as never, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
  await b.hand.quiet(200);
  const parts = Object.fromEntries(pieces.map((p) => [p.id, p.element]));
  const last = pieces.at(-1)!;
  const edits = [{ do: "rename", of: last.id, name: "Mail" } as Edit, ...pieces.slice(0, 3).map((p, n) => say(p.id, `a hint without any room ${n}`)), say(last.id, "has room")];
  check("it is applied", await solved(b, edits, parts));
  check(`what has no room is left out, and what has some is there: ${words(b)}`, comments(b).length < 4 && comment(b, "has room") !== undefined && lines(b).length === comments(b).length);
  check(`and none lies on anything: ${lyingOn(b).join("; ") || "free"}`, lyingOn(b).length === 0 && b.wrong().length === 0);
};

/** `isLeft`: the app stays, for a picture. "more" at the end of a note opens the document at its stage, also from the board alone. */
const more = (isLeft: boolean): Scenario => async ({ check }) => {
  const app = await inApp(WIDE, "attempt=2");
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await canAsk(app);
    const long = Array.from({ length: 14 }, (_, n) => `- The point with number ${n + 1} is a whole one.`).join("\n");
    b.bob.note(1, `${["Stage 1: Requirements", ...long.split("\n").slice(0, 7), MORE].join("\n")}`);
    await until("note", () => live(b).find((e) => noteOf(e) === 1));
    await b.hand.quiet(300);
    const button = () => app.find(".note-more") as HTMLButtonElement | null;
    await until("more", button);
    const text = live(b).find((e) => e.type === "text" && e.text?.endsWith(`\n${MORE}`))!;
    check(`the note ends with a whole point and "more", and a button lies there: ${button()?.getAttribute("aria-label")}`, button()?.getAttribute("aria-label")?.startsWith("More of stage 1") === true && text !== undefined);
    const canvasOnly = app.all('[aria-label="What shows"] button').find((each) => /canvas|board/i.test(each.textContent ?? ""));
    if (canvasOnly) await app.press(canvasOnly);
    check(`with the board alone there is no document: ${app.find(".document") === null || app.find(".document")!.hidden}`, app.field() === null || app.field()!.getClientRects().length === 0);
    await app.press(button()!);
    await wait(400);
    check(`"more" opens the document at that stage: ${app.current()}`, app.field() !== null && app.field()!.getClientRects().length > 0 && app.current() === "Requirements");
    if (!isLeft) return;
    const { x, y } = live(b).find((e) => noteOf(e) === 1)!;
    b.editor.updateScene({ appState: { scrollX: 260 - x, scrollY: 200 - y } });
    await b.hand.quiet(300);
    app.away = () => {};
  });
};

/** `isLeft`: the app stays, for a picture. The whole app with the smallest window: the card has no line for a comment, and the button for them stands in the bar while there are any. */
const inTheApp = (isLeft: boolean): Scenario => async ({ check }) => {
  const app = await inApp({ width: 960, height: 650 }, "attempt=6", (own) => ({
    send_chat: async (question) => {
      const reply = await own.send_chat(question);
      const edits = SOLUTION.map((edit) => ({ ...edit, why: edit.do === "comment" ? "" : "It is needed." }));
      return { ...reply, messages: reply.messages.map((message) => (message.proposal ? { ...message, parts: {}, proposal: { edits, dropped: 0 } } : message)) };
    },
  }));
  await during(check, app, async () => {
    const b = await app.open("News feed");
    if (!app.find(".chat")) await app.press(app.button("Chat", ".bar"));
    await canAsk(app);
    const button = () => app.all(".bar .btn").find((each) => /comments$/.test(each.textContent ?? ""));
    check("without a comment there is no button for them", button() === undefined);
    await app.press(app.button("Solve This Stage"));
    await app.press(app.button("Show me the Answer", ".guess"));
    await answered(app);
    const card = app.all(".proposed").at(-1)!;
    const rows = card.querySelectorAll('input[type="checkbox"]').length;
    check(`19 changes, 19 ticks, and no word of the comments: ${rows}; ${card.innerText.slice(0, 60).replace(/\s+/g, " ")}`, rows === 19 && /19 changes/.test(card.innerText) && !/nobody waits for this|keeps no data|comment/i.test(card.innerText));
    await app.press(app.button("Apply", ".proposed"));
    await b.hand.quiet(300);
    check(`they are on the board: ${words(b)}`, comments(b).length >= 3 && lyingOn(b).length === 0);
    check(`the bar has a button for them: ${button()?.textContent}`, button()?.textContent === "Hide comments");
    const bar = app.find(".bar")!;
    const all = [...bar.children].filter((each) => each.getClientRects().length > 0).map((each) => each.getBoundingClientRect());
    check(`the bar has room for it: ${Math.round(all.at(-1)!.right)} of ${bar.clientWidth}`, bar.scrollWidth <= bar.clientWidth && all.every((each, n) => n === 0 || each.left >= all[n - 1]!.right) && button()!.getBoundingClientRect().height < 34);
    await app.press(button()!);
    check(`pressed it hides them: ${button()?.textContent}`, button()?.textContent === "Show comments" && b.bob.view().comments === "hidden");
    await app.press(button()!);
    check("and shows them", button()?.textContent === "Hide comments" && b.bob.view().comments === "shown" && wrongs(b.editor.getSceneElementsIncludingDeleted(), aroundOf(b.editor.getAppState())).length === 0);
    await app.press(app.button("Chat", ".bar"));
    await b.hand.quiet(300);
    if (isLeft) app.away = () => {};
  });
};

/** For the pictures. */
const pictureOf = (look: "light" | "dark"): Scenario => async ({ fresh, check }) => {
  const b = await fresh(empty());
  await solved(b);
  await letGo(b);
  if (look === "dark") b.bob.look("dark");
  await b.hand.quiet(300);
  await show(b);
  check(`all is there: ${words(b)}`, comments(b).length >= 3 && lyingOn(b).length === 0);
};

/** For a picture: the light of a step on a piece with a comment. */
const lightOf: Scenario = async ({ fresh, check }) => {
  const b = await fresh(empty());
  await solved(b);
  await letGo(b);
  await show(b);
  b.bob.spotlight([bodyAt(b, comment(b, "keeps no data itself"))!.id]);
  await b.hand.quiet(400);
  check("it stands", b.bob.view().spot !== null);
};

export const COMMENTS: Readonly<Record<string, Scenario>> = {
  commentteachlook: lightOf,
  comments: come,
  commentmove: goAlong,
  commenthand: byHand,
  commenthide: hide,
  commentundo: hideAndUndo,
  commentthings: noThings,
  commentonly: only,
  commentteach: taught,
  commentothers: others,
  commentcrowd: crowded,
  commentall: together,
  commentwords: reworded,
  commentswap: swapped,
  commentway: anotherWay,
  commentarrow: pointedAt,
  notemore: more(false),
  notemorelook: more(true),
  commentapp: inTheApp(false),
  commentapplook: inTheApp(true),
  commentlight: pictureOf("light"),
  commentdark: pictureOf("dark"),
};
