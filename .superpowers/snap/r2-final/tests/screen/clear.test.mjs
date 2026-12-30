// Whole solutions of Claude: whether a learner can read what BOB draws from them. The judge shares no code with what draws.
import assert from "node:assert/strict";
import { test } from "node:test";
import { SOLUTIONS } from "../../src/bench/solutions.ts";
import { countOf } from "../../src/bench/judged.ts";
import { boxOf, roleOf } from "../../src/pieces/bob.ts";
import { clearedOf, keptOf } from "../../src/pieces/clear.ts";
import { chanceOf } from "../../src/bench/chance.ts";
import { waysOf } from "../../src/pieces/proposed.ts";
import { groupSkeletons } from "../../src/pieces/group.ts";
import { LOOKS as COLOURS } from "../../src/pieces/look.ts";
import { made } from "./help/elements.mjs";
import { measure, solved } from "./help/solved.mjs";

const LOOKS = ["drawn", "icon"];
const every = LOOKS.flatMap((shown) => Object.entries(SOLUTIONS).map(([name, solution]) => ({ name: `${name}, ${shown}`, solution, shown })));
const middle = ({ x, y, width, height }) => [x + width / 2, y + height / 2];

for (const { name, solution, shown } of every) {
  test(`nothing of a whole solution lies on anything else: ${name}`, () => {
    const { judged } = solved(solution, shown);
    assert.deepEqual({ ...judged, crossings: [] }, { through: [], words: [], along: [], crossings: [] });
    assert.ok(judged.crossings.length <= 1, countOf(judged));
  });
}

test("nor with letters that are a little narrower or wider: every board has its own", () => {
  const wrong = every.flatMap(({ name, solution, shown }) => [0.47, 0.5, 0.52, 0.54, 0.56, 0.58, 0.6].flatMap((wide) => {
    const { through, words, along, crossings } = solved(solution, shown, { wide }).judged;
    const before = solved(solution, shown, { wide, clear: false }).judged.crossings;
    return through.length + words.length + along.length || crossings.length > before.length ? [`${name}, ${wide}: ${[...through, ...words, ...along, ...crossings].join("; ")}`] : [];
  }));
  assert.deepEqual(wrong, []);
});

test("no solution is drawn worse than by one arrow after the other", () => {
  for (const { name, solution, shown } of every) {
    const [now, before] = [true, false].map((clear) => solved(solution, shown, { clear }).judged);
    for (const what of ["through", "words", "along", "crossings"]) assert.ok(now[what].length <= before[what].length, `${name}: ${what}`);
  }
});

test("new pieces keep their order, from left to right and from top to bottom, with room between them and in their groups", () => {
  for (const { name, solution, shown } of every) {
    const [now, before] = [true, false].map((clear) => solved(solution, shown, { clear }));
    const groups = now.all.filter((e) => roleOf(e) === "group").map(boxOf);
    for (const one of now.steps) {
      if (one.do !== "add") continue;
      const was = before.steps.find((step) => step.key === one.key);
      assert.ok((one.x - was.x) % 20 === 0 && (one.y - was.y) % 20 === 0, `${name}: ${one.key} moved by squares`);
      const boxIn = ({ pieces }, id) => pieces.find((piece) => piece.id === id).box;
      for (const { id, box } of now.pieces) {
        if (id === one.key) continue;
        const own = boxIn(now, one.key);
        assert.ok(own.x + own.width <= box.x || box.x + box.width <= own.x || own.y + own.height <= box.y || box.y + box.height <= own.y, `${name}: ${one.key} on ${id}`);
        for (const axis of [0, 1]) {
          const [then, later] = [before, now].map((drawing) => middle(boxIn(drawing, id))[axis] - middle(boxIn(drawing, one.key))[axis]);
          if (!id.endsWith("tag") && Math.abs(then) >= 20) assert.equal(Math.sign(later), Math.sign(then), `${name}: ${one.key} and ${id}`);
        }
      }
      for (const group of groups) {
        const isIn = ([x, y]) => x > group.x && x < group.x + group.width && y > group.y && y < group.y + group.height;
        assert.equal(isIn([one.x, one.y]), isIn([was.x, was.y]), `${name}: ${one.key} and its group`);
      }
    }
  }
});

test("no arrow runs along the border of a group, where it would be taken for a part of it", () => {
  for (const shown of LOOKS) {
    const { all, marks } = solved(SOLUTIONS.tickets, shown);
    const rims = all.filter((e) => roleOf(e) === "group").map(boxOf);
    assert.equal(rims.length, 2);
    for (const { id, way } of marks.filter((mark) => mark.do === "connect")) for (let n = 1; n < way.length; n += 1) for (const { x, y, width, height } of rims) {
      const [[ax, ay], [bx, by]] = [way[n - 1], way[n]];
      const shared = (a, b, from, size) => Math.min(Math.max(a, b), from + size) - Math.max(Math.min(a, b), from);
      const isOn = (Math.abs(ay - by) < 1 && Math.min(Math.abs(ay - y), Math.abs(ay - y - height)) < 8 && shared(ax, bx, x, width) > 20)
        || (Math.abs(ax - bx) < 1 && Math.min(Math.abs(ax - x), Math.abs(ax - x - width)) < 8 && shared(ay, by, y, height) > 20);
      assert.ok(!isOn, `${shown}: ${id}`);
    }
  }
});

test("what stands on the board already stays, and is only read", () => {
  const { all, plain } = solved(SOLUTIONS.later);
  const before = structuredClone(all);
  const steps = clearedOf(plain, all, measure, true, "drawn");
  assert.deepEqual(all, before);
  assert.deepEqual(steps.map((step) => step.do), plain.map((step) => step.do), "no step more: nothing old is changed");
});

test("the arrows come where the marks were, with changes taken out too, and each time the same", () => {
  for (const out of [null, 4, 8, 14]) {
    const solution = { edits: SOLUTIONS.sync.edits.filter((edit, n) => n !== out && ![edit.from, edit.to].includes(SOLUTIONS.sync.edits[out]?.id)) };
    const [one, two] = [solved(solution), solved(solution)];
    assert.deepEqual(one.marks, two.marks);
    const ways = waysOf(one.steps, one.all, measure, true, "drawn");
    for (const mark of one.marks) if (mark.do === "connect") assert.deepEqual(ways.get(mark.id).way, mark.way);
    assert.deepEqual({ ...one.judged, crossings: [] }, { through: [], words: [], along: [], crossings: [] }, `without ${out}`);
  }
});

test("where nothing is in the way everything stays as it was", () => {
  const { steps, plain } = solved({ edits: SOLUTIONS.files.edits.filter((edit) => ["n1", "n2", "n3"].includes(edit.id) || (edit.do === "connect" && ["n1n2", "n2n3"].includes(edit.from + edit.to))) });
  assert.equal(steps, plain);
  const [none] = [clearedOf(plain.filter((step) => step.do === "add"), [], measure)];
  assert.deepEqual(none, plain.filter((step) => step.do === "add"), "and where there is no arrow");
});

test("with a pen without right angles it is no worse, and an arrow that nothing hinders stays straight", () => {
  for (const [name, solution] of Object.entries(SOLUTIONS)) {
    const { judged } = solved(solution, "drawn", { isSquare: false });
    assert.deepEqual({ ...judged, crossings: [] }, { through: [], words: [], along: [], crossings: [] }, name);
    assert.ok(judged.crossings.length <= 1, `${name}: ${countOf(judged)}`);
  }
  const { steps } = solved(SOLUTIONS.sync, "drawn", { isSquare: false });
  assert.ok(steps.filter((step) => step.over?.isSquare === false).length > 5);
});

test("twelve pieces take less than 50 ms, and a crowd where no clear way exists comes to an end", () => {
  const fastest = (solution) => Math.min(...Array.from({ length: 5 }, () => solved(solution).took));
  for (const [name, solution] of Object.entries(SOLUTIONS)) {
    const took = fastest(solution);
    assert.ok(took < 50, `${name}: ${took.toFixed(1)} ms`);
  }
  const ids = Array.from({ length: 10 }, (_, n) => `n${n + 1}`);
  const adds = ids.map((id, n) => ({ do: "add", id, part: "Service", kind: "service", name: `Service ${n}`, group: null, near: n ? ids[n - 1] : null }));
  const joins = ids.flatMap((from, n) => ids.slice(n + 1).map((to) => ({ do: "connect", from, to, label: "calls it", later: false }))).slice(0, 30);
  const crowd = solved({ edits: [...adds, ...joins] });
  assert.equal(crowd.marks.length, 40);
  assert.ok(crowd.took < 1000, `${crowd.took.toFixed(0)} ms`);
  const before = solved({ edits: [...adds, ...joins] }, "drawn", { clear: false });
  const lying = ({ judged: { through, words, along } }) => through.length + words.length + along.length;
  assert.ok(lying(crowd) < lying(before) / 2, `${countOf(before.judged)}, now ${countOf(crowd.judged)}`);
});

// --- What the learner has there already ---

const isOn = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const addsOf = (steps) => new Map(steps.flatMap((step) => (step.do === "add" ? [[step.key, step]] : [])));
const boxesOf = (pieces) => new Map(pieces.map(({ id, box }) => [id, box]));
/** Each piece that moves on these boards, with where it goes: something there tempts a rule. */
const tempted = every.flatMap(({ name, solution, shown }) => {
  const [now, before] = [true, false].map((clear) => solved(solution, shown, { clear }));
  const [boxes, planned] = [now, before].map(({ pieces }) => boxesOf(pieces));
  return [...addsOf(now.steps)].flatMap(([key, { x, y }]) => {
    const was = addsOf(before.steps).get(key);
    if (x === was.x && y === was.y) return [];
    const [cx, cy] = middle(boxes.get(key));
    // Where nothing of the plan lies, or the plan would be another one.
    const spots = [0, -40, 40].flatMap((dx) => [0, -30, 30].map((dy) => ({ x: cx + dx - 6, y: cy + dy - 6, width: 12, height: 12 })));
    return spots.filter((spot) => isOn(spot, boxes.get(key)) && ![...planned.values()].some((box) => isOn({ x: box.x - 24, y: box.y - 24, width: box.width + 48, height: box.height + 48 }, spot))).slice(0, 4).map((spot) => ({ name: `${name}, ${key}`, solution, shown, spot }));
  });
});
/** Whether a piece lies on that thing which would not without this. */
function comesOnto({ solution, shown, spot }, own) {
  const [now, before] = [true, false].map((clear) => boxesOf(solved(solution, shown, { clear, own }).pieces));
  return [...now].filter(([id, box]) => /^n/.test(id) && isOn(box, spot) && !isOn(before.get(id), spot)).map(([id]) => id);
}
const plain = { id: "mine", isDeleted: false, groupIds: [], angle: 0, boundElements: null };
const line = ({ width, height }) => [[0, 0], [width / 2, height], [width, 0]];
const [region, tag] = ["group", "tag"].map((role) => groupSkeletons({ owner: "own", group: "plain", label: "Own", x: 0, y: 0, width: 200, height: 200, ...COLOURS.light.outer, tagText: COLOURS.light.tagText, shown: "drawn" }).flatMap(made).find((e) => roleOf(e) === role));
const THINGS = {
  "a group": (spot) => ({ ...region, ...spot }),
  "the tag of a group": (spot) => ({ ...tag, ...spot }),
  "a pen line": (spot) => ({ ...plain, ...spot, type: "freedraw", points: line(spot) }),
  "a line": (spot) => ({ ...plain, ...spot, type: "line", points: line(spot) }),
  "an arrow that hangs on nothing": (spot) => ({ ...plain, ...spot, type: "arrow", points: line(spot) }),
  "a text": (spot) => ({ ...plain, ...spot, type: "text", text: "x", containerId: null }),
  "a frame": (spot) => ({ ...plain, ...spot, type: "frame", name: null }),
  "a picture": (spot) => ({ ...plain, ...spot, type: "image" }),
  "a shape": (spot) => ({ ...plain, ...spot, type: "ellipse" }),
  "a locked shape": (spot) => ({ ...plain, ...spot, type: "rectangle", locked: true }),
};

test("there are places to which a piece would go", () => assert.ok(tempted.length >= 8, `${tempted.length}`));
for (const [what, thing] of Object.entries(THINGS)) {
  test(`no piece moves onto ${what} of the learner's`, () => {
    assert.deepEqual(tempted.flatMap((it) => comesOnto(it, [thing(it.spot)]).map((id) => `${it.name}: ${id} at ${Math.round(it.spot.x)},${Math.round(it.spot.y)}`)), []);
  });
}

test("a frame holds what it held: no piece moves over its border", () => {
  for (const { name, solution, shown } of every) {
    const { pieces } = solved(solution, shown, { clear: false });
    for (const { id, box } of pieces) {
      if (!/^n/.test(id)) continue;
      const own = [{ ...plain, x: box.x - 30, y: box.y - 30, width: box.width + 60, height: box.height + 60, type: "frame", name: null }];
      const [now, before] = [true, false].map((clear) => boxesOf(solved(solution, shown, { clear, own }).pieces));
      const isIn = (b) => b.x >= own[0].x && b.y >= own[0].y && b.x + b.width <= own[0].x + own[0].width && b.y + b.height <= own[0].y + own[0].height;
      for (const [key, was] of before) if (/^n/.test(key) && (isIn(was) || !isOn(was, own[0]))) assert.ok(isIn(was) ? isIn(now.get(key)) : !isOn(now.get(key), own[0]), `${name}: frame round ${id}, ${key}`);
    }
  }
});

// --- Boards that nobody has tuned anything for ---

const SEEDS = Array.from({ length: 30 }, (_, n) => n + 1);
const chance = [false, true].map((inGroups) => SEEDS.map((seed) => {
  const solution = chanceOf(seed, { inGroups });
  return { name: `${seed}${inGroups ? " in groups" : ""}`, ...solved(solution), before: solved(solution, "drawn", { clear: false }) };
}));

test("of thirty boards by chance none gets worse than it is", () => {
  const sums = chance.map((boards) => ["through", "words", "along", "crossings"].map((what) => boards.reduce((sum, { judged }) => sum + judged[what].length, 0)));
  const most = [[11, 9, 1, 49], [7, 2, 0, 54]];
  assert.ok(sums.every((sum, n) => sum.every((count, k) => count <= most[n][k])), `through, words, along, crossings: ${JSON.stringify(sums)}, at most ${JSON.stringify(most)}`);
});
for (const [what, wrongIn] of Object.entries({
  "all keep their order": ({ pieces, before }) => {
    const [now, was] = [pieces, before.pieces].map(boxesOf);
    const ids = [...now.keys()].filter((id) => /^n/.test(id));
    return ids.flatMap((a) => ids.flatMap((b) => [0, 1].flatMap((axis) => {
      const [then, later] = [was, now].map((boxes) => middle(boxes.get(b))[axis] - middle(boxes.get(a))[axis]);
      return a < b && Math.abs(then) >= 20 && Math.sign(later) !== Math.sign(then) ? [`${a} and ${b}`] : [];
    })));
  },
  "none goes into a group, out of it, or further over its border": ({ all, pieces, before }) => {
    const was = boxesOf(before.pieces);
    const over = (a, b) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
    const isIn = ([x, y], b) => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height;
    return all.filter((e) => roleOf(e) === "group").map(boxOf).flatMap((group) => pieces.flatMap(({ id, box }) => {
      if (!/^n/.test(id)) return [];
      const [then, now] = [isIn(middle(was.get(id)), group), isIn(middle(box), group)];
      return then !== now || (then ? over(box, group) < over(was.get(id), group) - 1 : over(box, group) > over(was.get(id), group) + 1) ? [id] : [];
    }));
  },
  "none comes onto the tag of a group": ({ pieces, before }) => {
    const was = boxesOf(before.pieces);
    const tags = pieces.filter(({ id }) => !/^n/.test(id));
    return pieces.flatMap(({ id, box }) => (/^n/.test(id) && tags.some((tag) => isOn(tag.box, box) && !isOn(tag.box, was.get(id))) ? [id] : []));
  },
  "none moves further than six squares, sideways or up and down": ({ steps, plain }) => [...addsOf(steps)].flatMap(([key, { x, y }]) => {
    const was = addsOf(plain).get(key);
    return Math.max(Math.abs(x - was.x), Math.abs(y - was.y)) > 120 ? [key] : [];
  }),
})) test(`by chance too, ${what}`, () => assert.deepEqual(chance.flat().flatMap((board) => wrongIn(board).map((id) => `${board.name}: ${id}`)), []));

// --- What Excalidraw would lead another way ---

test("where Excalidraw would lead an arrow another way than it is marked, its way is chosen, and so held", () => {
  // Two that lie aslant, with less room between them than Excalidraw needs for a step, and no way round them.
  const [one, two] = ["n1", "n2"].map((id, n) => ({ do: "add", id, part: "Service", kind: "service", name: id, group: null, near: n ? "n1" : null }));
  const [first, second] = solved({ edits: [one, two] }).steps;
  const box = (id, x, y, width, height) => ({ ...plain, id, type: "rectangle", x: first.x + x, y: first.y + y, width, height });
  const own = [box("above", -60, -2000, 310, 1930), box("below", -60, 180, 310, 2000), box("left", -2200, -100, 2100, 400), box("right", 290, -100, 2000, 400)];
  const steps = [first, { ...second, x: first.x + 190, y: first.y + 110 }, { do: "connect", from: "n1", to: "n2", label: "", later: false, by: 2 }];
  assert.equal(waysOf(steps, own, measure, true, "drawn").get("n1 n2").way.length, 4, "by itself it goes by a step");
  const [, , joined] = clearedOf(steps, own, measure, true, "drawn");
  assert.ok(joined.over?.shares, "its ends are given");
});

// --- While something is dragged ---

test("while the learner drags something the pieces and arrows stay, and go with what they hang on", () => {
  const { steps, plain, all } = solved(SOLUTIONS.sync);
  const last = { planned: plain, steps, all };
  assert.deepEqual(keptOf(last, plain, all), steps, "nothing has changed");
  // The whole plan goes along, as when all of it hangs on one piece that is dragged.
  const by = (all) => all.map((step) => (step.do === "add" ? { ...step, x: step.x + 37, y: step.y - 11 } : step));
  const gone = keptOf(last, by(plain), all);
  for (const [n, step] of gone.entries()) {
    if (step.do === "add") assert.deepEqual([step.x, step.y], [steps[n].x + 37, steps[n].y - 11]);
    else assert.deepEqual(step.over.way, steps[n].over.way.map(([x, y]) => [x + 37, y - 11]));
  }
  // Only one goes: its arrows reach after it, still with right angles, and all others stay.
  const one = keptOf(last, plain.map((step) => (step.key === "n7" ? { ...step, x: step.x + 25, y: step.y + 15 } : step)), all);
  for (const [n, step] of one.entries()) {
    if (step.do !== "connect") continue;
    const was = steps[n].over.way;
    if (step.from !== "n7" && step.to !== "n7") assert.deepEqual(step, steps[n]);
    else if (step.over) {
      const [end, before] = step.to === "n7" ? [step.over.way.at(-1), was.at(-1)] : [step.over.way[0], was[0]];
      assert.deepEqual(end, [before[0] + 25, before[1] + 15]);
      assert.ok(step.over.way.every(([x, y], k) => k === 0 || x === step.over.way[k - 1][0] || y === step.over.way[k - 1][1]));
    }
  }
  assert.ok(one.some((step) => step.do === "connect" && step.over && (step.from === "n7" || step.to === "n7")));
  // Another plan than the one that was put in order.
  const other = plain.slice(1);
  assert.deepEqual(keptOf(last, other, all).map((step) => step.do), other.map((step) => step.do));
});

test("a piece lies wholly in the group for which it is meant, where that has room", () => {
  const { all, pieces } = solved(SOLUTIONS.tickets);
  const groups = Object.fromEntries(all.filter((e) => roleOf(e) === "group").map((e) => [e.id.split("-")[0], boxOf(e)]));
  const boxes = boxesOf(pieces);
  for (const edit of SOLUTIONS.tickets.edits) {
    if (edit.do !== "add" || !edit.group) continue;
    const [box, group] = [boxes.get(edit.id), groups[edit.group]];
    assert.ok(box.x >= group.x && box.y >= group.y && box.x + box.width <= group.x + group.width && box.y + box.height <= group.y + group.height, edit.name);
  }
});
