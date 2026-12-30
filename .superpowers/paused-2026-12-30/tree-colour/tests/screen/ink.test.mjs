// Every word can be read on what lies under it, in both looks: on the board, in a shape and in a group that was filled by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { wrongs } from "../../src/pieces/check.ts";
import { inkOver } from "../../src/pieces/ink.ts";
import { LOOKS } from "../../src/pieces/look.ts";
import { tidy } from "../../src/pieces/tidy.ts";
import { AROUND, arrow, board, by, contrast, fixed, group, piece, shape, whole } from "./help/elements.mjs";

/** Excalidraw's own quick fills: red, green, blue, yellow. */
const QUICK = ["#ffc9c9", "#b2f2bb", "#a5d8ff", "#ffec99"];
const [DARK, LIGHT] = [LOOKS.dark.ink, LOOKS.light.ink];
const LOOK_NAMES = ["dark", "light"];
const other = (look) => (look === "dark" ? "light" : "dark");
const seen = (look, more = {}) => ({ ...AROUND, look, ...more });

/** What a fill with a share of its own looks like on a ground. */
const shows = (fill, ground) => {
  const at = (colour, n) => parseInt(colour.slice(n, n + 2) || "ff", 16);
  const share = at(fill, 7) / 255;
  return `#${[1, 3, 5].map((n) => Math.round(at(fill, n) * share + at(ground, n) * (1 - share)).toString(16).padStart(2, "0")).join("")}`;
};
/** Says that these can be read on this ground: at least 4.5, WCAG's number for small words. */
function read(all, ids, ground, why) {
  for (const id of ids) {
    const has = contrast(by(all, id).strokeColor, ground);
    assert.ok(has >= 4.5, `${why}: ${id} in ${by(all, id).strokeColor} on ${ground} is ${has.toFixed(2)}`);
  }
}
/** Tidied once, whole, and a second time without anything to do. */
function settled(all, around) {
  const now = fixed(all, around);
  const { turned, ...later } = around;
  whole(now, later);
  assert.deepEqual(tidy(now, later), { fixes: [], order: null });
  return now;
}
/** The look changes to this one. */
const turnedTo = (all, look) => settled(all, seen(look, { turned: true }));

const solid = (backgroundColor, more = {}) => ({ backgroundColor, fillStyle: "solid", ...more });
/** Words in a box drawn by hand, in the ink of the look they were typed in. */
const box = (ink, more) => board(shape("box", 0, 0, 200, 100, { strokeColor: ink, boundElements: [{ id: "words", type: "text" }], ...more }),
  shape("words", 60, 42, 80, 16, { type: "text", containerId: "box", strokeColor: ink }));
/** Two pieces in a group, with an arrow that has a label, and a remark written beside them. */
const zone = (more = {}) => board(
  group("g", 0, 0, 500, 300, more), piece("p", 50, 80), piece("q", 300, 80),
  arrow("a", "p-body", "q-body", { x: 151, y: 132, width: 144, points: [[0, 0], [144, 0]] }), shape("label", 205, 124, 36, 16, { type: "text", containerId: "a", strokeColor: DARK }),
  shape("remark", 200, 240, 80, 16, { type: "text", strokeColor: DARK }),
);
const WORDS = ["p-caption", "q-caption", "a", "label"];

test("words in a shape filled with a quick fill can be read after every change of the look", () => {
  for (const fill of QUICK) {
    for (const look of LOOK_NAMES) {
      // Typed while the fill was under them, and typed on the board before the box was filled.
      for (const ink of [LOOKS[look].ink, LOOKS[other(look)].ink]) {
        const there = turnedTo(box(ink, solid(fill)), other(look));
        read(there, ["words"], fill, `${look} to ${other(look)}`);
        read(turnedTo(there, look), ["words"], fill, `and back to ${look}`);
      }
    }
  }
  const night = turnedTo(box(DARK, solid("#1e1e2e")), "light");
  assert.equal(by(night, "words").strokeColor, DARK, "a dark fill on a light board");
});

test("in a shape without an opaque fill words go by the board", () => {
  const clear = [{}, solid("transparent"), solid("#a5d8ff00"), solid("#a5d8ff10"), solid(LOOKS.light.outer.fill), solid("#a5d8ff", { opacity: 10 }), ...["hachure", "cross-hatch", "zigzag"].map((fillStyle) => solid("#a5d8ff", { fillStyle }))];
  for (const more of clear) {
    assert.equal(by(turnedTo(box(LIGHT, more), "dark"), "words").strokeColor, DARK, JSON.stringify(more));
    assert.equal(by(turnedTo(box(DARK, more), "light"), "words").strokeColor, LIGHT, JSON.stringify(more));
  }
  // A fill that lets a little through is still what the words are read on.
  assert.equal(by(turnedTo(box(LIGHT, solid("#a5d8ffe6")), "dark"), "words").strokeColor, LIGHT);
  assert.equal(by(turnedTo(box(LIGHT, solid("#a5d8ff", { opacity: 90 })), "dark"), "words").strokeColor, LIGHT);
});

test("the names, arrows and labels in a filled group can be read, whether the look changes or not", () => {
  for (const fill of QUICK) {
    for (const look of LOOK_NAMES) {
      const now = settled(zone({ backgroundColor: fill }), seen(look));           // filled by hand a moment ago
      read(now, WORDS, fill, `filled on ${look}`);
      const there = turnedTo(now, other(look));
      read(there, [...WORDS, "remark"], fill, `${look} to ${other(look)}`);
      read(turnedTo(there, look), [...WORDS, "remark"], fill, `and back to ${look}`);
      const cleared = settled(there.map((e) => (e.id === "g-group" ? { ...e, backgroundColor: "transparent" } : e)), seen(other(look)));
      read(cleared, WORDS, LOOKS[other(look)].canvas, "the fill taken away");
    }
  }
});

test("on BOB's own tints everything has the board's ink and can be read, one group in another", () => {
  for (const look of LOOK_NAMES) {
    const { canvas, ink, outer, inner } = LOOKS[look];
    const now = turnedTo([...zone(), ...board(group("in", 20, 60, 460, 160))], look);
    const under = shows(inner.fill, shows(outer.fill, canvas));
    read(now, WORDS, under, look);
    read(now, ["remark"], shows(outer.fill, canvas), look);
    for (const id of [...WORDS, "remark"]) assert.equal(by(now, id).strokeColor, ink);
  }
});

test("a line of a group that was picked black stays, and so does its tag under the white name", () => {
  for (const [picked, look, name] of [[LIGHT, "dark", "#ffffff"], [DARK, "light", LIGHT], [LIGHT, "light", "#ffffff"]]) {
    const now = turnedTo(board(group("g", 0, 0, 400, 300, { strokeColor: picked }), piece("p", 50, 80)), look);
    assert.deepEqual([by(now, "g-group").strokeColor, by(now, "g-tag").backgroundColor, by(now, "g-title").strokeColor], [picked, picked, name]);
  }
  read(turnedTo(board(group("g", 0, 0, 400, 300, { strokeColor: LIGHT })), "dark"), ["g-title"], LIGHT, "the name on a black tag");
});

test("the smallest filled thing around the words decides", () => {
  const outer = group("out", -50, -50, 800, 500, { backgroundColor: "#1e1e2e" });
  const all = [...outer, ...zone({ backgroundColor: "#ffec99" }), ...board(piece("r", 600, 300), shape("zone", 580, 280, 140, 150, solid("#b2f2bb")))];
  for (const look of LOOK_NAMES) {
    const now = settled(all, seen(look));
    read(now, WORDS, "#ffec99", look);
    read(now, ["r-caption"], "#b2f2bb", `${look}: on a box drawn by hand`);
    const bare = settled(all.filter((e) => e.id !== "zone"), seen(look));
    read(bare, ["r-caption"], "#1e1e2e", `${look}: on the outer group`);
  }
  // A smaller group without a fill of its own lets the larger one's through.
  const nested = settled([...zone({ backgroundColor: "#a5d8ff" }), ...board(group("in", 20, 60, 200, 160))], seen("dark"));
  read(nested, WORDS, "#a5d8ff", "through a tint");
});

test("a box and a group of one size at one place: the box lies on top, also before the group was put under it", () => {
  const boxed = board(shape("box", 0, 0, 400, 300, solid("#a5d8ff40", { boundElements: [{ id: "words", type: "text" }] })), shape("words", 160, 142, 80, 16, { type: "text", containerId: "box", strokeColor: DARK }));
  const zone = shape("zone", 0, 0, 400, 300, solid("#ffec99"));
  const dark = group("g", 0, 0, 400, 300, { backgroundColor: "#1e1e2e" });
  for (const all of [[...dark, zone, ...boxed], [zone, ...boxed, ...dark], [zone, ...dark, ...boxed]]) {
    assert.equal(by(settled(all, seen("dark")), "words").strokeColor, LIGHT);
  }
});

test("a round shape ends where it is drawn, also when it is turned", () => {
  const at = (type, x, y, more = {}) => by(settled(board(shape("round", 0, 0, 400, 400, solid("#a5d8ff", { type, ...more })), piece("p", x - 48, y - 64)), seen("dark")), "p-caption").strokeColor;
  assert.deepEqual([at("ellipse", 200, 200), at("ellipse", 30, 30), at("rectangle", 30, 30)], [LIGHT, DARK, LIGHT]);
  assert.deepEqual([at("diamond", 200, 200), at("diamond", 90, 90), at("diamond", 90, 90, { angle: Math.PI / 4 })], [LIGHT, DARK, LIGHT]);
});

test("a piece that is moved into or out of a filled group changes its ink, and an undo brings it back", () => {
  const all = settled(board(group("g", 0, 0, 400, 300, { backgroundColor: "#a5d8ff" }), piece("p", 600, 80), piece("q", 900, 80), arrow("a", "p-body", "q-body", { x: 701, y: 132, points: [[0, 0], [194, 0]] })), seen("dark"));
  assert.equal(by(all, "p-caption").strokeColor, DARK);
  const move = (now, dx) => now.map((e) => (e.id.startsWith("p-") ? { ...e, x: e.x + dx } : e));
  const inside = settled(move(all, -500), seen("dark"));
  read(inside, ["p-caption"], "#a5d8ff", "moved in");
  assert.deepEqual(settled(move(inside, 500), seen("dark")).map((e) => e.strokeColor), all.map((e) => e.strokeColor), "moved out, as an undo does it");
  // An arrow that leaves the group lies on two grounds. It has the board's ink.
  const across = settled(inside.map((e) => (e.id === "a" ? { ...e, x: 201, points: [[0, 0], [694, 0]] } : e)), seen("dark"));
  assert.equal(by(across, "a").strokeColor, DARK);
});

test("a caption goes by its own place, whatever it says and also when it is made anew", () => {
  // The middle of the piece lies in the group, and its name under it.
  const low = (label) => {
    const all = board(group("g", 0, 0, 400, 300, { backgroundColor: "#a5d8ff" }), piece("p", 50, 245));
    by(all, "p-body").customData.bob.label = label;
    return all;
  };
  assert.equal(by(settled(low("Cache"), seen("dark")), "p-caption").strokeColor, DARK);
  for (const label of ["Cache", "Link cache for sessions of all"]) {
    const all = board(group("g", 0, 0, 400, 300, { backgroundColor: "#a5d8ff" }), piece("p", 50, 80));
    by(all, "p-body").customData.bob.label = label;
    read(settled(all, seen("dark")), ["p-caption"], "#a5d8ff", label);
    read(settled(all.filter((e) => e.id !== "p-caption"), seen("dark")), ["p-caption"], "#a5d8ff", "made anew");
    settled(low(label), seen("light"));
  }
});

test("an ink picked by hand is never turned", () => {
  for (const look of LOOK_NAMES) {
    const picked = zone({ backgroundColor: "#a5d8ff" }).map((e) => ([...WORDS, "remark"].includes(e.id) ? { ...e, strokeColor: "#e03131" } : e));
    for (const id of [...WORDS, "remark"]) assert.equal(by(turnedTo(picked, look), id).strokeColor, "#e03131");
    assert.equal(by(turnedTo(box("#e03131", solid("#a5d8ff")), look), "words").strokeColor, "#e03131");
  }
});

test("words in a shape can always be read, also when no look has changed", () => {
  for (const look of LOOK_NAMES) {
    const { ink, canvas } = LOOKS[look];
    for (const fill of QUICK) {
      const typed = settled(box(ink, solid(fill)), seen(look));
      read(typed, ["words"], fill, `typed on a fill, ${look}`);
      const cleared = settled(typed.map((e) => (e.id === "box" ? { ...e, backgroundColor: "transparent" } : e)), seen(look));
      read(cleared, ["words"], canvas, `the fill taken away, ${look}`);
      const back = settled(cleared.map((e) => (e.id === "box" ? { ...e, backgroundColor: fill } : e)), seen(look));
      read(back, ["words"], fill, `and given back, ${look}`);
      assert.equal(by(settled(box("#e03131", solid(fill)), seen(look)), "words").strokeColor, "#e03131");
    }
    // The other look's ink picked by hand on the bare board turns too: nobody could read it.
    assert.equal(by(settled(box(LOOKS[other(look)].ink), seen(look)), "words").strokeColor, ink);
  }
});

test("free words, lines and arrows turn only with the look, on a fill too, and so do words whose shape is gone", () => {
  const free = (more = {}) => board(
    shape("zone", 0, 0, 400, 300, solid("#ffec99")), shape("on", 20, 20, 80, 16, { type: "text" }), shape("off", 500, 20, 80, 16, { type: "text", strokeColor: LIGHT }),
    shape("line", 20, 60, 100, 0, { type: "line", points: [[0, 0], [100, 0]] }), arrow("a", null, null, { x: 20, y: 100, points: [[0, 0], [200, 0]] }),
    shape("label", 80, 92, 36, 16, { type: "text", containerId: "a", strokeColor: DARK }), shape("lost", 20, 150, 80, 16, { type: "text", containerId: "gone", strokeColor: DARK, ...more }),
  );
  const inks = (all) => ["on", "off", "line", "a", "label", "lost"].map((id) => by(all, id).strokeColor);
  assert.deepEqual(inks(fixed(free(), seen("dark"))), inks(free()));
  assert.deepEqual(inks(turnedTo(free(), "dark")), [LIGHT, DARK, LIGHT, LIGHT, LIGHT, LIGHT]);
  // Erased with its shape, or without it, a word keeps what an undo brings back.
  const erased = [...free(), shape("old", 20, 200, 100, 40, solid("#ffec99", { isDeleted: true })), shape("word", 30, 210, 60, 16, { type: "text", containerId: "old" })];
  assert.equal(by(fixed(erased, seen("dark")), "word").strokeColor, DARK);
  assert.equal(by(fixed(erased.map((e) => (e.id === "word" ? { ...e, isDeleted: true } : e)), seen("dark")), "word").strokeColor, DARK);
});

test("a fill that is no plain hex cannot be judged, and is no ground: what lies under it counts", () => {
  for (const fill of ["black", "navy", "#000f", "rgb(0,0,0)", "yellow"]) {
    for (const look of LOOK_NAMES) {
      const now = settled(zone({ backgroundColor: fill }), seen(look));
      for (const id of WORDS) assert.equal(by(now, id).strokeColor, LOOKS[look].ink, `${id} on ${fill}, ${look}`);
      assert.equal(by(turnedTo(box(LOOKS[other(look)].ink, solid(fill)), look), "words").strokeColor, LOOKS[look].ink, `in a box, ${fill}, ${look}`);
    }
    const on = settled([...board(group("out", -50, -50, 800, 500, { backgroundColor: "#ffec99" })), ...zone({ backgroundColor: fill })], seen("dark"));
    read(on, WORDS, "#ffec99", `${fill} on yellow`);
  }
});

test("words that were erased with their shape turn by its fill", () => {
  const all = box(LIGHT, solid("#a5d8ff")).map((e) => ({ ...e, isDeleted: true }));
  assert.equal(by(fixed(all, seen("dark", { turned: true })), "words").strokeColor, LIGHT);
});

test("wrongs names a word that cannot be read on what lies under it", () => {
  const now = settled(zone({ backgroundColor: "#a5d8ff" }), seen("dark"));
  const pale = now.map((e) => (e.id === "p-caption" ? { ...e, strokeColor: DARK } : e));
  assert.deepEqual(wrongs(pale, seen("dark")), [`not tidy: {"id":"p-caption","set":{"strokeColor":"${LIGHT}"}}`]);
});

test("inkOver gives any element its ink, and leaves what is BOB's own or a newer BOB's", () => {
  const newer = shape("new", 100, 100, 20, 20, { strokeColor: DARK, customData: { bob: { v: 2, role: "body", owner: "z" } } });
  const all = [...zone({ backgroundColor: "#a5d8ff", strokeColor: DARK }), newer];
  const ink = inkOver(all, "light");
  assert.deepEqual(["p-caption", "a", "remark"].map((id) => ink(by(all, id))), [LIGHT, LIGHT, LIGHT]);
  assert.deepEqual(["g-group", "g-title", "p-body", "new"].map((id) => ink(by(all, id))), [DARK, "#ffffff", "transparent", DARK]);
});

test("what is damaged and has no place or size is no ground, and its caption goes by its own place", () => {
  const all = board(group("g", 0, 0, 400, 300, { backgroundColor: "#a5d8ff" }), piece("p", 50, 80), shape("bad", 0, 0, NaN, 40, solid("#1e1e2e")), shape("flat", 98, 140, 0, 10, solid("#1e1e2e")));
  by(all, "p-body").x = NaN;
  assert.equal(by(fixed(all, seen("dark")), "p-caption").strokeColor, LIGHT);
});

test("the name on a tag is white or dark, whichever stands out more from the line that was picked", () => {
  const titled = (line, look, all = board(group("g", 0, 0, 400, 300, { strokeColor: line }))) => settled(all, seen(look));
  // Excalidraw's own quick lines, and the pale ink.
  const picks = { "#f08c00": LIGHT, "#2f9e44": LIGHT, "#e6e6e6": LIGHT, "#1e1e1e": "#ffffff", "#000000": "#ffffff", "#e03131": "#ffffff", "#1971c2": "#ffffff" };
  for (const look of LOOK_NAMES) {
    for (const [line, name] of Object.entries(picks)) {
      const now = titled(line, look);
      assert.equal(by(now, "g-title").strokeColor, name, `${line} on ${look}`);
      read(now, ["g-title"], line, look);
      // A tag that is made anew has the same, and so has one after a change of the look.
      assert.equal(by(titled(line, look, now.filter((e) => e.id !== "g-tag")), "g-title-2").strokeColor, name);
      assert.equal(by(turnedTo(now, other(look)), "g-title").strokeColor, name);
      // Back to BOB's own line, as an undo gives it: white again.
      const back = now.map((e) => (e.id === "g-group" ? { ...e, strokeColor: LOOKS[look].outer.line } : e));
      assert.equal(by(settled(back, seen(look)), "g-title").strokeColor, "#ffffff");
    }
    // BOB's own two in both looks, and what is no hex colour.
    for (const line of [...LOOK_NAMES.flatMap((name) => [LOOKS[name].outer.line, LOOKS[name].inner.line]), "yellow", ""]) {
      assert.equal(by(titled(line, look), "g-title").strokeColor, "#ffffff", `${line} on ${look}`);
    }
  }
  const white = titled("#f08c00", "dark").map((e) => (e.id === "g-title" ? { ...e, strokeColor: "#ffffff" } : e));
  assert.deepEqual(wrongs(white, seen("dark")), [`not tidy: {"id":"g-title","set":{"strokeColor":"${LIGHT}"}}`]);
});

test("on a line that lets the ground through the name goes by what shows there", () => {
  const name = (look, line, more = {}) => by(settled(board(group("g", 0, 0, 400, 300, { strokeColor: line, ...more })), seen(look)), "g-title").strokeColor;
  for (const line of ["transparent", "#ffec9900", "#1e1e1e00", "#1e1e1e10"]) {
    assert.deepEqual([name("dark", line), name("light", line)], ["#ffffff", LIGHT], line);
  }
  assert.equal(name("light", "#ffec9980"), LIGHT);
  assert.equal(name("light", "#1e1e1ee6"), "#ffffff", "nearly black");
  // The group's own fill lies under its tag.
  assert.deepEqual(LOOK_NAMES.map((look) => name(look, "transparent", { backgroundColor: "#ffec99" })), [LIGHT, LIGHT]);
  assert.deepEqual(LOOK_NAMES.map((look) => name(look, "transparent", { backgroundColor: "#1e1e2e" })), ["#ffffff", "#ffffff"]);
  assert.deepEqual(LOOK_NAMES.map((look) => name(look, "transparent", { backgroundColor: "#ffec99", fillStyle: "hachure" })), ["#ffffff", LIGHT]);
  // A tag that is made anew has the same name.
  const lost = board(group("g", 0, 0, 400, 300, { strokeColor: "transparent" })).filter((e) => e.id !== "g-tag");
  assert.equal(by(settled(lost, seen("light")), "g-title-2").strokeColor, LIGHT);
});
