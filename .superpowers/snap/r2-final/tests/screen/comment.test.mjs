// The short comments that BOB writes beside the pieces of a solution: where they find room, what they go with, and who does not count them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { looseIn } from "../../src/challenge/loose.ts";
import { drawnPoints, isNewer, withoutNotes } from "../../src/pieces/bob.ts";
import { COMMENT, commentOf, commentSkeleton, commentsOn, inTheWay, leashOf, linesOf, placeOfComment, retired, shownComments, unmarked, withTheirComments } from "../../src/pieces/comment.ts";
import { shiftsFor, thingsIn } from "../../src/pieces/align.ts";
import { designOf } from "../../src/pieces/design.ts";
import { LOOKS } from "../../src/pieces/look.ts";
import { planned } from "../../src/pieces/propose.ts";
import { thingsOn } from "../../src/pieces/reach.ts";
import { count, isOwn } from "../../src/pieces/select.ts";
import { heldBy } from "../../src/pieces/nesting.ts";
import { tidy } from "../../src/pieces/tidy.ts";
import { runsThrough } from "../../src/pieces/ways.ts";
import { AROUND, arrow, board, by, contrast, fixed, group, made, measured, piece, shape, whole } from "./help/elements.mjs";

/** The same numbers in every run. */
function random(seed) {
  let at = seed;
  return (most) => {
    at = (at * 1103515245 + 12345) % 2147483648;
    return (at / 2147483648) * most;
  };
}
const touches = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const TEXT = "keeps no data itself";
/** A comment as an answer brings it: it has no place yet. */
const comment = (id, owner, text = TEXT) => made({ ...commentSkeleton({ id, of: `${owner}-body`, text, look: "dark", shown: "drawn" }) });
const line = (all, id) => all.find((e) => leashOf(e)?.of === id && !e.isDeleted);
const live = (all) => all.filter((e) => !e.isDeleted);
const change = (all, id, to) => all.map((e) => (e.id === id ? { ...e, ...to } : e));
const shifted = (all, ids, dx, dy) => all.map((e) => (ids.includes(e.id) ? { ...e, x: e.x + dx, y: e.y + dy } : e));
const partsOf = (all, owner) => all.filter((e) => e.customData?.bob?.owner === owner && isOwn(e)).map((e) => e.id);
/** Nothing of it is left to put right. */
const rests = (all, around = AROUND) => assert.deepEqual(tidy(all, around), { fixes: [], order: null });
/** Whether a comment, or its line, lies on anything else of the board. */
function liesOn(all, id) {
  const text = by(all, id);
  const leash = line(all, id);
  const others = live(all).filter((e) => e.id !== id && e !== leash);
  const boxes = others.filter((e) => !e.points && e.type !== "group" && e.customData?.bob?.role !== "group");
  const ways = [...others.filter((e) => e.points)];
  const piece = commentOf(text).of;
  const own = by(all, piece);
  return (
    boxes.some((e) => touches(text, e)) ||
    ways.some((e) => runsThrough(drawnPoints(e), text)) ||
    boxes.some((e) => !touches(e, { ...own, x: own.x + 1, y: own.y + 1, width: own.width - 2, height: own.height - 2 }) && runsThrough(drawnPoints(leash), e)) ||
    touches(text, own)
  );
}

test("placeOfComment never touches a box or a line, on 200 random boards", () => {
  const next = random(7);
  let found = 0;
  for (let n = 0; n < 200; n += 1) {
    const piece = { id: "p", x: 400, y: 300, width: 80 + next(60), height: 50 + next(60) };
    const others = [];
    while (others.length < 3 + n / 12) {
      const box = { id: `b${others.length}`, x: next(900), y: next(700), width: 20 + next(150), height: 20 + next(120) };
      if (!touches(box, piece)) others.push(box);
    }
    const lines = Array.from({ length: Math.floor(next(8)) }, () => [[next(900), next(700)], [next(900), next(700)], [next(900), next(700)]]);
    const size = { width: 60 + next(110), height: 18 + next(40) };
    const at = placeOfComment(piece, size, others, lines);
    if (!at) continue;
    found += 1;
    const box = { x: at[0], y: at[1], ...size };
    assert.ok(![piece, ...others].some((other) => touches(box, other)), `${n}: on a box`);
    assert.ok(!lines.some((way) => runsThrough(way, box)), `${n}: on a line`);
  }
  assert.ok(found > 60 && found < 200, `${found} had room, and the others did not`);
});

test("with room all round a comment stands right above its piece, and with none it has no place", () => {
  const own = { id: "p", x: 100, y: 100, width: 100, height: 60 };
  const size = { width: 80, height: 18 };
  assert.deepEqual(placeOfComment(own, size, [], []), [110, 100 - COMMENT.gap - 18]);
  const above = { id: "a", x: 90, y: 20, width: 120, height: 60 };
  assert.deepEqual(placeOfComment(own, size, [above], []), [110, 160 + COMMENT.gap]);
  const ring = [[[0, 80], [300, 80], [300, 180], [0, 180], [0, 80]], [[80, 0], [80, 300]], [[220, 0], [220, 300]]];
  assert.equal(placeOfComment(own, size, [], ring), null);
});

test("a new comment gets its place and its line, in a soft ink, and nothing is left to do", () => {
  const all = fixed(board(piece("p", 0, 0), comment("c", "p")));
  const [text, leash, body] = [by(all, "c"), line(all, "c"), by(all, "p-body")];
  assert.equal(text.y + text.height + COMMENT.gap, body.y);
  assert.ok(Math.abs(text.x + text.width / 2 - body.x - body.width / 2) <= 0.5);
  assert.ok(leash.height > 8 && leash.width === 0 && leash.y > text.y + text.height && leash.y + leash.height < body.y);
  assert.ok(leash.locked && leash.strokeWidth === 1, "it cannot be pulled off");
  assert.ok(contrast(text.strokeColor, "#121212") >= 4.5 && text.strokeColor !== "#e6e6e6");
  assert.equal(isNewer(text) || isNewer(leash), false);
  rests(all);
  whole(all, AROUND);

  const light = fixed(all, { ...AROUND, look: "light" });
  assert.ok(contrast(by(light, "c").strokeColor, "#ffffff") >= 4.5 && by(light, "c").strokeColor === line(light, "c").strokeColor);
  const red = fixed(change(all, "c", { strokeColor: "#ff0000" }), { ...AROUND, look: "light" });
  assert.equal(by(red, "c").strokeColor, "#ff0000", "a colour of the learner's stays");
});

test("a long comment is broken into short lines", () => {
  const all = fixed(board(piece("p", 0, 0), comment("c", "p", "files skip your services on their way in")));
  const { text } = by(all, "c");
  assert.ok(text.includes("\n") && text.split("\n").every((each) => each.length <= COMMENT.letters), text);
  assert.equal(text.replaceAll("\n", " "), "files skip your services on their way in");
  rests(all);
});

/** Nine pieces in rows with ten arrows, two groups, a note and words, and a comment for some of them. */
function crowded(next, apart) {
  const at = Array.from({ length: 9 }, (_, n) => [(n % 3) * apart + next(30), Math.floor(n / 3) * apart + next(30)]);
  const pieces = at.map(([x, y], n) => piece(`p${n}`, x, y));
  const joined = Array.from({ length: 10 }, (_, n) => {
    const [from, to] = [n % 9, (n + 1 + Math.floor(next(4))) % 9];
    const [a, b] = [from, to].map((k) => by(pieces[k], `p${k}-body`));
    const [x, y, dx, dy] = [a.x + a.width, a.y + 24, b.x - a.x - a.width, b.y - a.y];
    return arrow(`a${n}`, null, null, { x, y, width: Math.abs(dx), height: Math.abs(dy), points: [[0, 0], [dx / 2, 0], [dx / 2, dy], [dx, dy]] });
  });
  const more = [group("g", -60, -90, apart * 2, apart * 2 + 60), shape("n", apart, apart * 3, 200, 90)];
  return fixed(board(...more, ...pieces, ...joined));
}

test("on a crowded board a comment never lies on a piece, an arrow, a word or a note, and without room it is left out", () => {
  const next = random(11);
  let [shown, left] = [0, 0];
  for (let n = 0; n < 60; n += 1) {
    const before = crowded(next, 100 + n * 3);
    const all = fixed([...before, ...[0, 4, 5, 8].flatMap((k) => comment(`c${k}`, `p${k}`, ["keeps no data itself", "nobody waits for this one here"][k % 2]))]);
    for (const text of all.filter((e) => commentOf(e))) {
      if (text.isDeleted) {
        left += 1;
        assert.equal(line(all, text.id), undefined);
        continue;
      }
      shown += 1;
      assert.ok(!liesOn(all, text.id), `${n}: ${text.id}`);
    }
    rests(all);
    const others = all.filter((e) => !commentOf(e) && !leashOf(e));
    assert.deepEqual(others, before, "nothing else makes way for them");
  }
  assert.ok(shown > 60 && left > 10, `${shown} shown, ${left} left out`);
});

test("a comment moves with its piece, and one that the learner has moved keeps its new place beside it", () => {
  const start = fixed(board(piece("p", 0, 0), comment("c", "p")));
  const at = (all) => [by(all, "c").x - by(all, "p-body").x, by(all, "c").y - by(all, "p-body").y];
  const moved = fixed(shifted(start, partsOf(start, "p"), 300, 40));
  assert.deepEqual(at(moved), at(start));
  assert.equal(by(moved, "c").x, by(start, "c").x + 300);
  assert.equal(line(moved, "c").x, line(start, "c").x + 300);
  rests(moved);
  // Both at once, as when all is selected.
  assert.deepEqual(at(fixed(shifted(start, [...partsOf(start, "p"), "c"], 50, 0))), at(start));

  const pulled = fixed(shifted(start, ["c"], 150, 60));
  assert.deepEqual([by(pulled, "c").x, by(pulled, "c").y], [by(start, "c").x + 150, by(start, "c").y + 60]);
  rests(pulled);
  const after = fixed(shifted(pulled, partsOf(pulled, "p"), 0, 200));
  assert.deepEqual(at(after), at(pulled));
  // Where the learner has put it, it stays, whatever comes under it.
  const under = fixed([...after, shape("s", by(after, "c").x, by(after, "c").y, 80, 40)]);
  assert.deepEqual([by(under, "c").x, by(under, "c").y], [by(after, "c").x, by(after, "c").y]);
});

test("a comment goes with its piece and comes back with it, and one that the learner erased stays away", () => {
  const start = fixed(board(piece("p", 0, 0), piece("q", 300, 0), comment("c", "p")));
  const parts = partsOf(start, "p");
  const gone = fixed(start.map((e) => (parts.includes(e.id) ? { ...e, isDeleted: true } : e)));
  assert.ok(by(gone, "c").isDeleted && line(gone, "c") === undefined);
  rests(gone);
  const back = fixed(change(gone, "p-body", { isDeleted: false }));
  assert.ok(!by(back, "c").isDeleted && line(back, "c"));
  assert.deepEqual([by(back, "c").x, by(back, "c").y], [by(start, "c").x, by(start, "c").y]);
  rests(back);

  const erased = fixed(change(start, "c", { isDeleted: true }));
  assert.equal(line(erased, "c"), undefined);
  rests(erased);
  rests(fixed(shifted(erased, parts, 20, 0)));
  assert.ok(by(fixed(shifted(erased, parts, 20, 0)), "c").isDeleted);
});

test("a comment makes way for what the learner draws there, and comes back when there is room again", () => {
  const start = fixed(board(piece("p", 0, 0), comment("c", "p")));
  const text = by(start, "c");
  const over = fixed([...start, shape("s", text.x, text.y, text.width, text.height)]);
  assert.ok(!by(over, "c").isDeleted && !touches(by(over, "c"), by(over, "s")));
  rests(over);

  const body = by(start, "p-body");
  const walls = [[-200, -110, 500, 105], [-200, body.y + body.height + 5, 500, 100], [-200, -110, 200 + body.x - 5, 400], [body.x + body.width + 5, -110, 200, 400]];
  const shut = fixed([...start, ...walls.map(([x, y, width, height], n) => shape(`w${n}`, x, y, width, height))]);
  assert.ok(by(shut, "c").isDeleted, "it has no place");
  rests(shut);
  const open = fixed(shut.map((e) => (e.id.startsWith("w") ? { ...e, isDeleted: true } : e)));
  assert.ok(!by(open, "c").isDeleted && line(open, "c"));
  rests(open);
});

test("words that the learner has written into a comment are theirs", () => {
  const start = fixed(board(piece("p", 0, 0), comment("c", "p")));
  const words = "keeps no data, I think";
  const typed = fixed(change(start, "c", { text: words, originalText: words, ...measured(words) }));
  assert.equal(by(typed, "c").text, words);
  assert.ok(line(typed, "c"));
  assert.deepEqual(designOf(live(typed), new Set()).drawn.map((each) => each.label), [words]);
  assert.equal(designOf(live(typed), new Set()).pieces[0].comment, undefined);
  const alone = fixed(typed.map((e) => (partsOf(typed, "p").includes(e.id) ? { ...e, isDeleted: true } : e)));
  assert.ok(!by(alone, "c").isDeleted && line(alone, "c") === undefined, "BOB does not erase them");
  rests(alone);
});

test("no rule counts a comment as something of the learner's", () => {
  const bare = fixed(board(piece("p", 0, 0), piece("q", 300, 0), arrow("a", "p-body", "q-body")));
  const all = fixed([...bare, ...comment("c", "p")]);
  const mine = live(all);
  const design = designOf(mine, new Set());
  assert.equal(design.pieces[0].comment, TEXT);
  assert.deepEqual({ ...design, pieces: design.pieces.map(({ comment: _, ...rest }) => rest) }, designOf(live(bare), new Set()));
  assert.deepEqual(withoutNotes(mine).map((e) => e.id), live(bare).map((e) => e.id));
  assert.deepEqual(looseIn(design), looseIn(designOf(live(bare), new Set())));
  assert.equal(thingsOn(all).length, thingsOn(bare).length);
  const everything = new Set(mine.map((e) => e.id));
  assert.equal(count(everything, mine), count(everything, live(bare)));
});

test("comments that are hidden stay hidden and keep their places, and show again as they were", () => {
  const start = fixed(change(fixed(board(piece("p", 0, 0), piece("q", 300, 0), comment("c", "p"))), "c", { opacity: 60 }));
  assert.equal(commentsOn(start), "shown");
  const hidden = fixed(start.map((e) => ({ ...e, ...shownComments(start, false).get(e.id) })));
  assert.equal(commentsOn(hidden), "hidden");
  assert.deepEqual([by(hidden, "c").opacity, by(hidden, "c").locked, line(hidden, "c").opacity], [0, true, 0]);
  rests(hidden);
  const again = fixed(hidden.map((e) => ({ ...e, ...shownComments(hidden, true).get(e.id) })));
  assert.deepEqual(again, start);
  assert.equal(commentsOn(fixed(board(piece("p", 0, 0)))), "none");
});

test("a proposal goes round no comment, and brings those of its pieces that are there", () => {
  const all = fixed(board(piece("p", 0, 0), comment("c", "p", "an old one")));
  const add = { do: "add", id: "n1", part: "Redis", kind: "cache", name: "Cache", group: null, near: "p1", why: "" };
  const say = (of, text) => ({ do: "comment", of, text, why: "" });
  const parts = { p1: "p-body", p2: "q-body" };
  const of = (edits, on = all) => planned({ edits, dropped: 0 }, parts, on, measured);
  const { steps, gone, comments } = of([add, say("n1", "a copy"), say("p1", "a new one"), say("p2", "is not there")]);
  assert.deepEqual([steps.length, gone], [1, 0]);
  assert.deepEqual(comments, [{ of: "n1", text: "a copy" }, { of: "p-body", text: "a new one" }]);
  assert.deepEqual(steps, of([add], all.filter((e) => !commentOf(e) && !leashOf(e))).steps);
  // Of a piece that the same proposal takes away.
  assert.deepEqual(of([{ do: "remove", of: "p1", why: "" }, say("p1", "goes")]).comments, undefined);
});

test("the ways of a line are those that show, also of a round one", () => {
  const round = shape("l", 0, 0, 100, 100, { type: "line", roundness: { type: 2 }, points: [[0, 0], [50, 100], [100, 0]] });
  const way = linesOf(round);
  assert.ok(way.length > 10);
  // It bulges out beyond the straight way between its points.
  assert.ok(way.some(([x, y]) => x > 50 && y > 200 - 2 * x + 2));
});

test("the words of an arrow are where Excalidraw draws them, whatever place they keep: they follow it only on the screen", () => {
  const all = fixed([...board(piece("p", 0, 0)), ...comment("c", "p")]);
  const free = by(all, "c");
  const at = [free.x + free.width / 2, free.y + free.height / 2];
  // Its words show just where the comment stands, and are kept far away.
  const way = { ...arrow("a", null, null), x: at[0] - 200, y: at[1] - 60, points: [[0, 0], [200, 0], [200, 120], [400, 120]], startBinding: null, endBinding: null };
  const words = { ...free, id: "w", x: 5000, y: 5000, width: 40, height: 20, containerId: "a", customData: {} };
  const { boxes } = inTheWay([way, words])(by(all, "p-body"));
  assert.deepEqual(boxes, [{ x: at[0] - 20, y: at[1] - 10, width: 40, height: 20 }]);
  // An arrow without a bend has them in the middle of its line.
  const level = { ...way, elbowed: false, points: [[0, 0], [100, 50]] };
  assert.deepEqual(inTheWay([level, words])(by(all, "p-body")).boxes, [{ x: at[0] - 170, y: at[1] - 45, width: 40, height: 20 }]);
});

test("in a group without room a comment stands outside, and only its thin line crosses the edge", () => {
  const { width, height } = by(piece("p", 0, 0), "p-body");
  const all = fixed([...board(group("g", -36, -36, width + 72, height + 72), piece("p", 0, 0)), ...comment("c", "p")]);
  const [text, around] = [by(all, "c"), by(all, "g-group")];
  assert.equal(text.isDeleted, false);
  assert.ok(!touches(text, around), JSON.stringify([text, around].map(({ x, y, width: w, height: h }) => [x, y, w, h])));
  assert.ok(line(all, "c"));
  rests(all);
});

const reworded = (all, id, words = "my own words") => change(all, id, { text: words, originalText: words, ...measured(words) });
const withHidden = (all, shown) => all.map((e) => ({ ...e, ...shownComments(all, shown).get(e.id) }));
const { ink } = LOOKS.dark;

test("what the learner has written into a comment is not hidden with the others, and no button is there for it alone", () => {
  const start = fixed(board(piece("p", 0, 0), piece("q", 400, 0), comment("c", "p"), comment("d", "q")));
  const theirs = fixed(reworded(start, "c"));
  const hidden = fixed(withHidden(theirs, false));
  assert.deepEqual([by(hidden, "c").opacity, by(hidden, "c").locked, by(hidden, "d").opacity], [by(start, "c").opacity, false, 0]);
  assert.equal(commentsOn(hidden), "hidden");
  assert.equal(commentsOn(fixed(change(theirs, "d", { isDeleted: true }))), "none");
});

test("words that become the learner's while they are hidden show again, with or without their piece", () => {
  const start = fixed(change(fixed(board(piece("p", 0, 0), comment("c", "p"))), "c", { opacity: 60 }));
  const hidden = fixed(withHidden(start, false));
  // A redo can bring them so.
  const back = fixed(reworded(hidden, "c"));
  assert.deepEqual([by(back, "c").opacity, by(back, "c").locked, line(back, "c").opacity], [60, false, 60]);
  rests(back);
  const alone = fixed(reworded(hidden, "c").map((e) => (partsOf(hidden, "p").includes(e.id) ? { ...e, isDeleted: true } : e)));
  assert.deepEqual([by(alone, "c").opacity, by(alone, "c").locked, by(alone, "c").customData.bob], [60, false, undefined]);
  // The same for a copy that comes alone.
  const { opacity, locked, customData } = unmarked(by(hidden, "c"), "dark");
  assert.deepEqual([opacity, locked, customData.bob], [60, false, undefined]);
});

test("a comment that is only the learner's text from now on gets the ink of the board, and keeps a colour that they gave it", () => {
  const start = fixed(board(piece("p", 0, 0), comment("c", "p")));
  const without = (all) => fixed(all.map((e) => (partsOf(all, "p").includes(e.id) ? { ...e, isDeleted: true } : e)));
  assert.equal(by(without(reworded(start, "c")), "c").strokeColor, ink);
  assert.equal(by(without(reworded(change(start, "c", { strokeColor: "#ff00aa" }), "c")), "c").strokeColor, "#ff00aa");
  assert.equal(unmarked(by(start, "c"), "light").strokeColor, LOOKS.light.ink);
});

const became = (all, owner, catalogue) => all.map((e) => (e.id === `${owner}-body` ? { ...e, customData: { ...e.customData, bob: { ...e.customData.bob, catalogue } } } : e));

test("a comment goes when its piece becomes something else, and comes back when it is that again", () => {
  const start = fixed(board(piece("p", 0, 0), comment("c", "p")));
  const was = by(start, "p-body").customData.bob.catalogue;
  const swapped = fixed(became(start, "p", "kafka"));
  assert.ok(by(swapped, "c").isDeleted && line(swapped, "c") === undefined);
  rests(swapped);
  const back = fixed(became(swapped, "p", was));
  assert.ok(!by(back, "c").isDeleted && line(back, "c"));
  assert.deepEqual([by(back, "c").x, by(back, "c").y], [by(start, "c").x, by(start, "c").y]);
  // Also one that the learner has moved, but none with their own words.
  assert.ok(by(fixed(became(fixed(shifted(start, ["c"], 0, -40)), "p", "kafka")), "c").isDeleted);
  assert.ok(!by(fixed(became(fixed(reworded(start, "c")), "p", "kafka")), "c").isDeleted);
});

test("a new solution takes away BOB's comments of its own stage and of its pieces, and no others", () => {
  const says = (id, owner, stage) => made({ ...commentSkeleton({ id, of: `${owner}-body`, text: TEXT, stage, look: "dark", shown: "drawn" }) });
  let all = fixed(board(...["p", "q", "r", "s"].map((owner, n) => piece(owner, n * 400, 0)), says("a", "p", 6), says("b", "q", 6), says("c", "r", 7), says("d", "s")));
  all = fixed(reworded(all, "b"));
  const goes = (what) => [...retired(all, what).keys()].sort().join();
  assert.deepEqual([goes({ stage: 6 }), goes({ stage: 8 }), goes({}), goes({ of: "r-body" }), goes({ of: "q-body" })], ["a", "", "", "c", ""]);
  // It stays away: one that was gone for want of room does not come back beside the new one.
  const gone = became(fixed(became(all, "p", "kafka")), "p", by(all, "p-body").customData.bob.catalogue);
  assert.ok(by(gone, "a").customData.bob.gone);
  const after = fixed(gone.map((e) => ({ ...e, ...retired(gone, { stage: 6 }).get(e.id) })));
  assert.ok(by(after, "a").isDeleted);
});

test("a comment on what a piece is swapped to comes only with that swap", () => {
  const say = { do: "comment", of: "p1", text: "keeps the order", why: "" };
  const swap = { do: "swap", of: "p1", part: "Apache Kafka", kind: "queue", why: "" };
  const of = (all) => planned({ edits: [swap, say], dropped: 0 }, { p1: "p-body" }, all, measured).comments;
  const all = fixed(board(piece("p", 0, 0)));
  assert.equal(of(all)?.length, 1);
  assert.equal(of(all.map((e) => ({ ...e, locked: true }))), undefined);
});

test("a comment does not run away from an arrow that is drawn to it", () => {
  const start = fixed(board(piece("p", 0, 0), comment("c", "p")));
  const { x, y, width, height } = by(start, "c");
  const to = { ...arrow("a", null, "c"), startBinding: null, x: x - 200, y: y + height / 2, points: [[0, 0], [200 + width / 2, 0]], elbowed: false };
  const words = { ...by(start, "c"), id: "w", width: 30, height: 18, containerId: "a", customData: {} };
  const all = fixed([...change(start, "c", { boundElements: [{ id: "a", type: "arrow" }] }), to, words]);
  assert.deepEqual([by(all, "c").x, by(all, "c").y, by(all, "c").isDeleted], [x, y, false]);
  // Any other one still has its way.
  const other = fixed([...start, { ...to, endBinding: null }]);
  assert.notDeepEqual([by(other, "c").x, by(other, "c").y], [x, y]);
});

test("a sign that cannot be seen makes no comment the learner's", () => {
  const all = fixed(board(piece("p", 0, 0), comment("c", "p", "\ufeffkeeps no  data ")));
  assert.equal(designOf(live(all), new Set()).drawn.length, 0);
  assert.ok(line(all, "c"));
  rests(all);
});

// An undo gives back what a step has changed, whole, and nothing else. Hiding is no step, so what it wrote is half there then.

const two = () => fixed(change(fixed(board(piece("p", 0, 0), piece("q", 400, 0), comment("c", "p"), comment("d", "q"))), "c", { opacity: 60 }));
/** As the rules leave it, and whether the button says what is so: all are seen, or none and each can be shown again. */
const agrees = (all, is) => {
  rests(all);
  const its = live(all).filter((e) => commentOf(e));
  assert.equal(commentsOn(all), is);
  const [shows, isLocked] = [(e) => (e.opacity ?? 100) > 0, (e) => e.locked === true];
  for (const e of its) assert.deepEqual([shows(e), isLocked(e), line(all, e.id).opacity], [is === "shown", is === "hidden", e.opacity ?? 100], e.id);
  const again = fixed(withHidden(all, true));
  assert.ok(live(again).filter((e) => commentOf(e)).every((e) => shows(e) && !isLocked(e) && line(again, e.id).opacity > 0));
  const gone = fixed(withHidden(again, false));
  assert.equal(commentsOn(gone), "hidden");
  return its.map((e) => e.opacity ?? 100);
};
/** With what a step that is undone gives back of these. */
const given = (all, before, ids, ...keys) => all.map((e) => (ids.includes(e.id) ? { ...e, ...Object.fromEntries(keys.map((key) => [key, by(before, e.id)[key]])) } : e));

test("hidden comments whose mark an undo has taken back are hidden still, and the button brings them", () => {
  const start = two();
  const hidden = fixed(withHidden(start, false));
  agrees(hidden, "hidden");
  for (const ids of [["c"], ["d"], ["c", "d"]]) agrees(fixed(given(hidden, start, ids, "customData")), "hidden");
  // Of a step that changed how much of it shows, or its lock.
  const seen = fixed(withHidden(fixed(given(hidden, start, ["c"], "opacity")), true));
  assert.equal(by(seen, "c").opacity, 60);
  agrees(fixed(given(hidden, start, ["c"], "opacity")), "hidden");
  agrees(fixed(given(hidden, start, ["d"], "locked")), "hidden");
});

test("comments that show, with a mark from when they were hidden, show", () => {
  const start = two();
  const hidden = fixed(withHidden(start, false));
  assert.deepEqual(agrees(fixed(given(start, hidden, ["c"], "customData")), "shown"), [60, 100]);
  agrees(fixed(given(start, hidden, ["c", "d"], "customData")), "shown");
});

test("when an undo brings one that shows among hidden ones, all show", () => {
  const start = two();
  const hidden = fixed(withHidden(start, false));
  assert.deepEqual(agrees(fixed(given(hidden, start, ["c"], "customData", "opacity", "locked")), "shown"), [60, 100]);
});

test("the learner's own lock, and their own words, are left alone", () => {
  const locked = fixed(change(two(), "c", { locked: true }));
  assert.deepEqual([by(locked, "c").opacity, by(locked, "c").locked, commentsOn(locked)], [60, true, "shown"]);
  rests(locked);
  const start = two();
  const lost = fixed(given(fixed(withHidden(start, false)), start, ["c", "d"], "customData"));
  const theirs = fixed(reworded(given(withHidden(start, false), start, ["c", "d"], "customData"), "c"));
  assert.deepEqual([by(theirs, "c").opacity, by(theirs, "c").locked], [100, false]);
  assert.equal(commentsOn(theirs), "hidden");
  assert.equal(commentsOn(lost), "hidden");
});

test("a comment is no thing to line up, and comes along with its piece", () => {
  const all = fixed(board(piece("p", 0, 0), piece("q", 400, 90), piece("r", 700, 30), comment("c", "p"), comment("d", "q")));
  const everything = new Set(live(all).map((e) => e.id));
  assert.equal(thingsIn(everything, all).length, 3);
  assert.equal(thingsIn(new Set(["c", "d"]), all).length, 0);
  const bare = all.filter((e) => !commentOf(e) && !leashOf(e));
  for (const how of ["top", "bottom", "middle", "across", "left"]) assert.deepEqual(shiftsFor(thingsIn(everything, all), how), shiftsFor(thingsIn(everything, bare), how), how);
  // What the learner has written into one is theirs, and a thing like any text of theirs.
  assert.equal(thingsIn(everything, fixed(reworded(all, "c"))).length, 4);
});

test("a light on a piece is on its comment and the line of that too", () => {
  const all = fixed(board(piece("p", 0, 0), piece("q", 400, 0), comment("c", "p"), comment("d", "q")));
  assert.deepEqual(withTheirComments(["p-body"], all), ["p-body", "c", line(all, "c").id]);
  assert.deepEqual(withTheirComments(["p-body"], fixed(withHidden(all, false))), ["p-body"]);
  assert.deepEqual(withTheirComments([], all), []);
});

test("a group takes along the comments of the pieces in it, and no other that happens to stand in it", () => {
  const all = [...fixed(board(group("g", -300, -300, 700, 700), piece("p", 0, 0), piece("q", 900, 0), comment("c", "p"), comment("d", "q")))];
  const held = (all) => [...heldBy(new Set(all.filter((e) => e.customData?.bob?.role === "group").map((e) => e.id)), all).values()][0];
  assert.ok(held(all).has("c") && !held(all).has("d"));
  const [q] = [by(all, "d")];
  const beside = shifted(all, ["d"], -200 - q.x, -200 - q.y);
  assert.ok(held(beside).has("c") && !held(beside).has("d"));
  assert.ok(held(reworded(beside, "d")).has("d"));
});
