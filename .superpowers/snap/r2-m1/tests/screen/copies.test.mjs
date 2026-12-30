// A group copied over itself. Excalidraw copies in three ways, and each puts the copies elsewhere in the order. Until one of
// the two is moved away, both lie around the things of both.
import { test } from "node:test";
import assert from "node:assert/strict";
import { roleOf } from "../../src/pieces/bob.ts";
import { among, contentsOf, depthOf, groupOf, heldBy, partsOf, pressed } from "../../src/pieces/nesting.ts";
import { count, selectedOf } from "../../src/pieces/select.ts";
import { tidy } from "../../src/pieces/tidy.ts";
import { AROUND, arrow, board, by, fixed, group, piece, shape, whole } from "./help/elements.mjs";

/** The same things again, `by` further, under other ids, with the owners of the originals: what Excalidraw makes. */
function again(things, mark, [dx, dy]) {
  const ids = new Set(things.map((e) => e.id));
  const id = (old) => (ids.has(old) ? `${old}${mark}` : old);
  const end = (binding) => binding && (ids.has(binding.elementId) ? { ...binding, elementId: id(binding.elementId) } : null);
  return structuredClone(things).map((e) => ({
    ...e, id: id(e.id), x: e.x + dx, y: e.y + dy, groupIds: e.groupIds.map((g) => `${g}${mark}`),
    ...("containerId" in e && { containerId: e.containerId && id(e.containerId) }),
    boundElements: e.boundElements.filter((b) => ids.has(b.id)).map((b) => ({ ...b, id: id(b.id) })),
    ...(e.type === "arrow" && { startBinding: end(e.startBinding), endBinding: end(e.endBinding) }),
  }));
}
const shifted = (things, [dx, dy]) => things.map((e) => ({ ...e, x: e.x + dx, y: e.y + dy }));

/** Each returns the board after it. `taken` says what was selected. */
const WAYS = {
  /** Cmd+D and "Duplicate": the copy of each piece right after that piece. */
  "Cmd+D": (all, taken, mark, by) => {
    const unit = (e) => e.groupIds.at(-1) ?? e.id;
    const copies = new Map(again(all.filter(taken), mark, by).map((e) => [e.id, e]));
    return all.flatMap((e, n) => {
      const isLast = taken(e) && !all.slice(n + 1).some((later) => unit(later) === unit(e));
      return isLast ? [e, ...all.filter((other) => unit(other) === unit(e)).map((other) => copies.get(`${other.id}${mark}`))] : [e];
    });
  },
  /** Paste: all the copies last, in the order of the originals. */
  paste: (all, taken, mark, by) => [...all, ...again(all.filter(taken), mark, by)],
  /** Alt-drag: a copy stays in the place of the original, also in the order, and the original goes on. */
  "Alt-drag": (all, taken, mark, by) => {
    const stay = new Map(again(all.filter(taken), mark, [0, 0]).map((e) => [e.id, e]));
    return [...all.map((e) => (taken(e) ? stay.get(`${e.id}${mark}`) : e)), ...shifted(all.filter(taken), by)];
  },
};

/** What a group holds, with its own parts. */
const held = (all, groupId) => new Set([...partsOf(by(all, groupId), all), ...contentsOf(groupId, all)]);
const names = (set) => [...set].sort();
/** Copies the group `g` with all in it, tidies, and says that each of the two holds what `g` held and nothing else. */
function copied(all, way, by, mark = "~", id = "g-group") {
  const inside = held(all, id);
  const now = fixed(WAYS[way](all, (e) => inside.has(e.id), mark, by));
  whole(now, AROUND);
  assert.deepEqual(names(held(now, id)), names(inside), `${way} by ${by}: the original`);
  assert.deepEqual(names(held(now, `${id}${mark}`)), names([...inside].map((e) => `${e}${mark}`)), `${way} by ${by}: the copy`);
  return now;
}

const FAR = [[10, 10], [10, 0], [-35, 20], [0, 0], [150, 60], [-180, -90]];
const simple = () => board(group("g", 0, 0, 500, 320), piece("p", 60, 100), piece("q", 300, 100), arrow("a", "p-body", "q-body", { x: 161, y: 152, points: [[0, 0], [134, 0]] }));
/** A group in a group, a piece beside it, and what was drawn by hand: a box with words, a loose remark, two shapes grouped, a free arrow. */
const full = () => {
  const words = shape("words", 420, 60, 30, 16, { type: "text", containerId: "box" });
  const all = board(
    group("g", 0, 0, 600, 420), group("in", 30, 120, 220, 200), piece("p", 90, 170), piece("q", 300, 150), arrow("a", "p-body", "q-body", { x: 191, y: 222, points: [[0, 0], [104, 0]] }),
    shape("box", 400, 50, 70, 40, { boundElements: [{ id: "words", type: "text" }] }), words, shape("remark", 420, 300, 60, 16, { type: "text" }),
    shape("s1", 480, 200, 20, 20, { groupIds: ["mine"] }), shape("s2", 520, 220, 20, 20, { groupIds: ["mine"] }),
    arrow("free", null, null, { x: 300, y: 360, points: [[0, 0], [80, 0]] }), arrow("half", "q-body", null, { x: 401, y: 202, points: [[0, 0], [60, 0]] }),
  );
  return all;
};

for (const way of Object.keys(WAYS)) {
  test(`${way}: a group and its copy each hold their own, however they overlap`, () => {
    for (const by of FAR) copied(simple(), way, by);
  });
  test(`${way}: so do groups with groups, shapes, words and free arrows in them`, () => {
    for (const by of FAR) copied(full(), way, by);
  });
  test(`${way}: a copy of a copy, and a second copy of the first`, () => {
    for (const make of [simple, full]) {
      for (const from of ["g-group", "g-group~"]) {
        const twice = copied(copied(make(), way, [10, 10]), way, [10, 10], "+", from);
        for (const id of ["g-group", "g-group~", `${from}+`]) assert.equal(held(twice, id).size, held(make(), "g-group").size, `${way} of ${from}: ${id}`);
      }
    }
  });
}

test("a press and the bar see the copy with all that is in it", () => {
  const all = copied(simple(), "Cmd+D", [10, 10]);
  const taken = pressed(by(all, "g-group~"), all);
  assert.deepEqual(names(taken), names(held(all, "g-group~")));
  assert.equal(count(taken, all), 4);                                     // the group, two pieces and the arrow: enough for a question
  const { what, holds } = selectedOf(taken, all);
  assert.deepEqual([what, holds], ["group", 3]);
});

test("the copy moved a little by its ground still has its own", () => {
  let all = copied(full(), "Cmd+D", [10, 10]);
  for (const step of [[7, 0], [33.5, -12.25], [90, 40]]) {
    const taken = pressed(by(all, "g-group~"), all);
    all = fixed(all.map((e) => (taken.has(e.id) ? { ...e, x: e.x + step[0], y: e.y + step[1] } : e)));
    assert.deepEqual(names(held(all, "g-group~")), names(taken));
    assert.deepEqual(names(held(all, "g-group")), names(held(full(), "g-group")));
  }
});

test("an undo and a redo of the copy, and a board that was saved and opened, say the same", () => {
  const all = copied(full(), "Cmd+D", [10, 10]);
  const isCopy = (e) => e.id.endsWith("~");
  const undone = fixed(all.map((e) => (isCopy(e) ? { ...e, isDeleted: true } : e)));
  assert.deepEqual(names(held(undone, "g-group")), names(held(full(), "g-group")));
  const redone = fixed(undone.map((e) => (isCopy(e) ? { ...e, isDeleted: false } : e)));
  const opened = JSON.parse(JSON.stringify(redone.filter((e) => !e.isDeleted)));
  for (const now of [redone, opened]) {
    assert.deepEqual(tidy(now, AROUND), { fixes: [], order: null });
    for (const id of ["g-group", "g-group~"]) assert.deepEqual(names(held(now, id)), names(held(all, id)));
  }
});

test("nothing changes hands while something else is dragged over both", () => {
  const all = [...copied(full(), "Cmd+D", [10, 10]), ...board(group("other", 0, 0, 600, 420), piece("z", 0, 0))];
  const things = all.filter((e) => !/^(other|z)-/.test(e.id) && (roleOf(e) === "body" || roleOf(e) === "group" || roleOf(e) === undefined));
  const holders = (now) => things.map((e) => [e.id, groupOf(by(now, e.id), now)]);
  const before = holders(all.filter((e) => !/^(other|z)-/.test(e.id)));
  for (let x = -120; x <= 700; x += 10) {
    const now = all.map((e) => (e.id.startsWith("z-") ? { ...e, x: e.x + x, y: e.y + x / 2 } : e.id.startsWith("other-") ? { ...e, x: 2000 } : e));
    assert.deepEqual(holders(now), before, `z at ${x}`);
  }
  // A third group of that size, empty, takes nothing from the two.
  for (let x = -590; x <= 590; x += 59) {
    const now = all.map((e) => (e.id.startsWith("other-") ? { ...e, x: e.x + x, y: e.y + 13 } : e.id.startsWith("z-") ? { ...e, x: 5000 } : e));
    assert.deepEqual(holders(now), before, `the third at ${x}`);
  }
});

test("a renamed piece and a changed type are still the copy's own", () => {
  const all = copied(simple(), "paste", [10, 10]);
  Object.assign(by(all, "p-body~").customData.bob, { label: "Other", catalogue: "redis", kind: "database" });
  by(all, "g-group~").customData.bob.group = "vpc";
  const now = fixed(all);
  assert.equal(groupOf(by(now, "p-body~"), now), "g-group~");
  assert.equal(groupOf(by(now, "p-body"), now), "g-group");
});

test("without the other of a pair nothing tells: the first of two groups of one size holds what lies in both", () => {
  const all = copied(simple(), "Cmd+D", [10, 10]);
  const away = (owner) => fixed(all.map((e) => (partsOf(by(all, `p-body${owner}`), all).has(e.id) ? { ...e, x: e.x + 2000 } : e)));
  assert.equal(groupOf(by(away("~"), "p-body"), away("~")), "g-group");    // the copy lies on top, so it is the one that is taken away
  assert.equal(groupOf(by(away(""), "p-body~"), away("")), "g-group");     // and this one changes hands
  assert.equal(groupOf(by(away(""), "q-body~"), away("")), "g-group~", "the others stay");
});

test("a third copy anywhere on the board tells it all the same", () => {
  const two = copied(simple(), "paste", [2000, 0], "+");
  const all = copied(two, "Cmd+D", [10, 10]);
  const gone = fixed(all.map((e) => (partsOf(by(all, "p-body"), all).has(e.id) ? { ...e, isDeleted: true } : e)));
  assert.equal(groupOf(by(gone, "p-body~"), gone), "g-group~");
});

test("a piece and its own copy at the distance of the groups: each group has one of the two that lie on each other", () => {
  for (const way of Object.keys(WAYS)) {
    const row = board(group("g", 0, 0, 500, 320), piece("p", 60, 100), piece("r", 70, 110));
    const inside = held(row, "g-group");
    const now = fixed(WAYS[way](row, (e) => inside.has(e.id), "~", [10, 10]));
    const bodies = (id) => [...contentsOf(id, now)].filter((e) => roleOf(by(now, e)) === "body").map((e) => by(now, e).x).sort();
    assert.deepEqual([bodies("g-group"), bodies("g-group~")], way === "Alt-drag" ? [[104, 94], [84, 94]] : [[84, 94], [104, 94]], way);
  }
});

test("away from copies the place alone decides, as before", () => {
  // A copy far off, and in the original a smaller group is put over a piece: it takes the piece.
  const all = copied(full(), "paste", [3000, 0]);
  const now = all.map((e) => (e.id.startsWith("in-") && !e.id.endsWith("~") ? { ...e, x: e.x + 250, y: e.y - 20 } : e));
  assert.equal(groupOf(by(now, "q-body"), now), "in-group");
  assert.equal(depthOf(by(now, "in-group"), now), 1);
  // An inner frame erased in the copy says nothing about the original's.
  const near = copied(full(), "Cmd+D", [10, 10]);
  const less = fixed(near.map((e) => (partsOf(by(near, "in-group~"), near).has(e.id) ? { ...e, isDeleted: true } : e)));
  assert.equal(groupOf(by(less, "p-body"), less), "in-group");
});

test("an inner group copied, and then the group around it, beside a third one: all of it comes to rest at once", () => {
  for (const way of Object.keys(WAYS)) {
    for (const [mx, my, ix, iy] of [[150, 70, 70, 40], [150, 50, 70, 230], [140, 110, 60, 210], [126, 106, 361, 45]]) {
      let all = fixed(board(group("a", 0, 0, 700, 460), group("m", mx, my, 400, 280), group("i", ix, iy, 150, 120), piece("p", 166, 67)));
      for (const [id, mark] of [["i-group", "~"], ["a-group", "+"]]) {
        const taken = held(all, id);
        all = fixed(WAYS[way](all, (e) => taken.has(e.id), mark, [10, 10]));
        assert.deepEqual(tidy(all, AROUND), { fixes: [], order: null }, `${way} of ${id}, m at ${mx},${my} and i at ${ix},${iy}`);
      }
    }
  }
});

test("a larger group lies under a smaller one, and two of one size stay as they are", () => {
  const groups = (all) => all.filter((e) => roleOf(e) === "group").map((e) => e.id);
  const all = board(group("small", 900, 0, 200, 100), group("one", 0, 0, 300, 200), group("large", 0, 500, 600, 400), group("two", 50, 50, 300, 200));
  assert.deepEqual(groups(fixed(all)), ["large-group", "one-group", "two-group", "small-group"]);
});

/** So many copies of a group with four pieces, each 10 further, as Cmd+D gives them while it is held down. */
const stacked = (copies, isNested) => fixed(board(...Array.from({ length: copies }, (_, n) => [
  group(`g${n}`, n * 10, n * 10, 700, 500), ...(isNested ? group(`i${n}`, n * 10 + 10, n * 10 + 60, 520, 320) : []),
  ...[0, 1, 2, 3].flatMap((at) => piece(`p${n}-${at}`, n * 10 + 20 + at * 110, n * 10 + 160)),
]).flat()));

test("heldBy says for each of many groups what a press on it takes", () => {
  for (const all of [stacked(6, true), copied(full(), "Cmd+D", [10, 10])]) {
    const ids = all.filter((e) => roleOf(e) === "group").map((e) => e.id);
    const many = heldBy(new Set(all.map((e) => e.id)), all);
    assert.deepEqual([...many.keys()], ids);
    for (const id of ids) assert.deepEqual(names(many.get(id)), names(pressed(by(all, id), all)), id);
  }
  const all = simple();
  assert.deepEqual([...heldBy(new Set(["p-body", "g-tag", "gone"]), all).keys()], [], "only for a group itself");
  assert.equal(heldBy(new Set(["g-group"]), all.map((e) => ({ ...e, isDeleted: true }))).size, 0);
});

test("a press on thirty copies that lie on each other does not freeze, and each holds its own", () => {
  for (const isNested of [false, true]) {
    const all = stacked(30, isNested);
    const everything = new Set(all.map((e) => e.id));
    const before = performance.now();
    const taken = among(by(all, "g29-group"), all, everything, true);
    const took = performance.now() - before;
    // It took 6 seconds and more. The limit is far over what it takes now, for a computer that is busy.
    assert.ok(took < 400, `took ${took.toFixed(0)} ms`);
    assert.deepEqual(names(taken), names(everything));
    for (const n of [0, 7, 29]) {
      const bodies = [...contentsOf(`g${n}-group`, all)].filter((id) => id.endsWith("-body"));
      assert.deepEqual(names(bodies), [0, 1, 2, 3].map((at) => `p${n}-${at}-body`));
    }
  }
});
