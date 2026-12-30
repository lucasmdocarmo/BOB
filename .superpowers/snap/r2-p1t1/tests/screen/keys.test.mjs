// What BOB does with a key in place of Excalidraw.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isOnlyDrawings, keyFor } from "../../src/pieces/keys.ts";

test("keys that would break a piece do something else or nothing", () => {
  const k = (key, more = {}) => ({ key, code: /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key, meta: false, shift: false, alt: false, ...more });
  const piece = { bob: true, one: "piece", typing: false }, many = { bob: true, one: null, typing: false }, hand = { bob: false, one: null, typing: false };
  assert.equal(keyFor(k("g", { meta: true }), many), "wrap");
  assert.equal(keyFor(k("G", { meta: true, shift: true }), many), "stop");
  assert.deepEqual([keyFor(k("Enter"), piece), keyFor(k("Enter"), many), keyFor(k("Enter"), hand)], ["rename", "stop", null]);
  assert.deepEqual([keyFor(k("Delete"), piece), keyFor(k("Backspace"), many), keyFor(k("Delete"), hand)], ["erase", "erase", null]);
  assert.deepEqual([keyFor(k("x", { meta: true }), piece), keyFor(k("x", { meta: true }), hand)], ["cut", null]);
  for (const key of [k("H", { shift: true }), k("V", { shift: true }), k("l", { meta: true, shift: true }), k("k", { meta: true }), k("ArrowRight", { meta: true }), k("s"), k("g"), k("i"), k("S", { shift: true }), k("G", { shift: true }), k("F", { shift: true }), k("<", { meta: true, shift: true }), k(".", { meta: true, shift: true }),
    { ...k("\u221a"), code: "KeyV", meta: true, alt: true }, { ...k("\u00e7"), code: "KeyC", meta: true, alt: true }]) {
    assert.equal(keyFor(key, piece), "stop", key.code);
    assert.equal(keyFor(key, hand), null, key.code);
  }
  // On a Mac Alt puts another sign in the place of the letter. With Shift it copies the drawing as a picture.
  assert.equal(keyFor({ ...k("\u00c7", { alt: true, shift: true }), code: "KeyC" }, hand), "stop", "Alt+Shift+C");
  for (const key of [k("?", { shift: true }), k("f"), k("k"), k("f", { meta: true }), k("s", { meta: true, shift: true }), k("e", { meta: true, shift: true }), { ...k("\u00f7"), code: "Slash", alt: true }]) assert.equal(keyFor(key, hand), "stop", key.key);
  for (const key of [k("z", { meta: true }), k("d", { meta: true }), k("c", { meta: true }), k("a", { meta: true }), k("ArrowRight"), k("Escape"), k("r")]) assert.equal(keyFor(key, piece), null, key.key);
  assert.equal(keyFor(k("Delete"), { ...piece, typing: true }), null);
  assert.equal(keyFor(k("f"), { ...hand, typing: true }), null);
});

test("a key that opens a picker in the style panel does nothing while that is hidden", () => {
  const k = (key, more = {}) => ({ key, code: `Key${key.toUpperCase()}`, meta: false, shift: false, alt: false, ...more });
  // For the fonts Excalidraw does not look at Alt, and not every keyboard makes another sign of the F with it.
  const opening = [k("s"), k("g"), k("F", { shift: true }), k("f", { shift: true }), k("F", { shift: true, alt: true })];
  for (const key of opening) {
    assert.equal(keyFor(key, { bob: false, one: null, typing: false, hidden: true }), "stop", key.key);
    assert.equal(keyFor(key, { bob: false, one: null, typing: false, hidden: false }), null, `${key.key}, while it shows`);
    assert.equal(keyFor(key, { bob: false, one: null, typing: true, hidden: true }), null, `${key.key}, while typing`);
  }
  // These pick a colour from the board, and need no panel. The others are tools, or mean something else with Cmd.
  for (const key of [k("S", { shift: true }), k("G", { shift: true }), k("i"), k("r"), k("a"), k("t"), k("g", { meta: true }), k("G", { meta: true, shift: true })])
    assert.equal(keyFor(key, { bob: false, one: null, typing: false, hidden: true }), null, key.key);
});

// The test above is the plan's. These pin what Excalidraw 0.18.1 does beyond the plan's list.
test("a flip and the colour picker are stopped with Cmd as well", () => {
  // Its flip asks only for Shift and the key H, and its colour picker only for an "i". Both would change every selected part.
  const flip = { key: "h", code: "KeyH", meta: true, shift: true, alt: false };
  const picker = { key: "i", code: "KeyI", meta: true, shift: false, alt: false };
  for (const key of [flip, picker]) {
    assert.equal(keyFor(key, { bob: true, one: "piece", typing: false }), "stop");
    assert.equal(keyFor(key, { bob: false, one: null, typing: false }), null);
  }
});
test("the help stays shut with Cmd as well", () => {
  const help = { key: "?", code: "Slash", meta: true, shift: true, alt: false };
  assert.equal(keyFor(help, { bob: false, one: null, typing: false }), "stop");
});
test("Delete erases with Shift or Alt held too, as in Excalidraw", () => {
  for (const held of [{ shift: true }, { alt: true }]) {
    const key = { key: "Delete", code: "Delete", meta: false, shift: false, alt: false, ...held };
    assert.equal(keyFor(key, { bob: true, one: null, typing: false }), "erase");
  }
});
// On a Mac, Excalidraw's own test for Cmd is `metaKey` alone, so with Ctrl held it does what it does without. `keyFor` gets
// such a key with `meta` false.
const withCtrl = (letter, more = {}) => ({ key: letter, code: `Key${letter.toUpperCase()}`, meta: false, shift: false, alt: false, ...more });
test("Ctrl does not carry a key past BOB", () => {
  const own = { bob: true, one: "piece", typing: false };
  assert.equal(keyFor(withCtrl("V", { shift: true }), own), "stop", "Ctrl+Shift+V flips");
  assert.equal(keyFor(withCtrl("s"), own), "stop", "Ctrl+S opens the colours of lines");
  assert.equal(keyFor(withCtrl("F", { shift: true }), own), "stop", "Ctrl+Shift+F opens the fonts");
  assert.equal(keyFor({ ...withCtrl("h", { alt: true }), key: "\u02d9" }, own).align, "across", "Ctrl+Alt+H spreads things out");
  for (const on of [own, { bob: false, one: null, typing: false }]) assert.equal(keyFor(withCtrl("k"), on), "stop", "Ctrl+K takes the laser");
});
test("Ctrl+X is not Cut and Ctrl+G is not Wrap", () => {
  const own = { bob: true, one: "piece", typing: false };
  assert.equal(keyFor(withCtrl("x"), own), null);
  assert.equal(keyFor(withCtrl("g"), own), "stop", "it opens the colours of fills, as G does");
});

// Excalidraw moves each element by itself, and a piece or a group is more than one. So BOB lines everything up, also what is drawn by hand.
test("Excalidraw's keys for lining things up lead to BOB's own", () => {
  const k = (key, code, held) => ({ key, code, meta: false, shift: false, alt: false, ...held });
  const line = { meta: true, shift: true };
  for (const on of [{ bob: true, one: null, typing: false }, { bob: true, one: "piece", typing: false }, { bob: false, one: null, typing: false }]) {
    const does = (key, code, held) => keyFor(k(key, code, held), on)?.align;
    assert.deepEqual(["Left", "Right", "Up", "Down"].map((way) => does(`Arrow${way}`, `Arrow${way}`, line)), ["left", "right", "top", "bottom"]);
    assert.deepEqual([does("\u02d9", "KeyH", { alt: true }), does("\u221a", "KeyV", { alt: true })], ["across", "down"]);
    // With Shift as well these are two of Excalidraw's at once, and it does neither.
    assert.notEqual(does("\u00d3", "KeyH", { alt: true, shift: true }), "across");
    assert.equal(does("ArrowUp", "ArrowUp", { ...line, alt: true }), "top", "Excalidraw does not look at Alt here");
  }
  assert.equal(keyFor(k("ArrowUp", "ArrowUp", line), { bob: false, one: null, typing: true }), null, "in a text they select a line of it");
});

test("the drawing's own keys with Cmd are told from those of the menu and from those of nobody", () => {
  const held = (key, code, more = {}) => isOnlyDrawings({ key, code, meta: true, ctrl: false, shift: false, alt: false, ...more });
  const letter = (name, more) => held(name, `Key${name.toUpperCase()}`, more);
  const letters = (more) => [..."abcdefghijklmnopqrstuvwxyz"].filter((name) => letter(more?.shift ? name.toUpperCase() : name, more)).join("");
  assert.equal(letters(), "defgikps");
  assert.equal(letters({ shift: true }), "deghkls");
  assert.equal(letters({ alt: true }), "cv", "Cmd+Alt+H hides the other apps");
  assert.equal(letters({ ctrl: true }), "", "Ctrl+Cmd+F is the menu's Full Screen");
  assert.equal(letters({ meta: false }), "");
  for (const code of ["Digit0", "Equal", "Minus", "BracketLeft", "BracketRight", "Quote", "ArrowLeft", "ArrowDown", "Enter", "Backspace", "Delete"]) assert.ok(held("", code), code);
  assert.ok(held("<", "Comma", { shift: true }) && held("?", "Slash", { shift: true }));
  for (const [key, code] of [[",", "Comma"], ["Escape", "Escape"], ["Tab", "Tab"], ["1", "Digit1"]]) assert.ok(!held(key, code), code);
});
