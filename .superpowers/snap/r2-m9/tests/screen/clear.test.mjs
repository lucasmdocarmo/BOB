// Whole solutions of Claude: whether a learner can read what BOB draws from them. The judge shares no code with what draws.
import assert from "node:assert/strict";
import { test } from "node:test";
import { SOLUTIONS } from "../../src/bench/solutions.ts";
import { countOf } from "../../src/bench/judged.ts";
import { boxOf, roleOf } from "../../src/pieces/bob.ts";
import { clearedOf } from "../../src/pieces/clear.ts";
import { waysOf } from "../../src/pieces/proposed.ts";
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
