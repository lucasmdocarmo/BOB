import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { EDITS, chosenInMenu } from "../../src/editMenu.ts";

test("the menu and the page have the same names and the same keys for Undo, Redo and Select All", () => {
  const menu = readFileSync(new URL("../../src-tauri/src/menu.rs", import.meta.url), "utf8");
  const items = Object.fromEntries([...menu.matchAll(/\("(\w+)", "[^"]+", "(CmdOrCtrl\+[^"]+)"\)/g)].map(([, id, keys]) => [id, keys]));
  const wanted = Object.fromEntries(Object.entries(EDITS).map(([id, { key, shiftKey }]) => [id, `CmdOrCtrl+${shiftKey ? "Shift+" : ""}${key.toUpperCase()}`]));
  assert.deepEqual(items, wanted);
  assert.deepEqual(wanted, { undo: "CmdOrCtrl+Z", redo: "CmdOrCtrl+Shift+Z", selectAll: "CmdOrCtrl+A" });
});

/** What an item does with the focus on this. `takes`: something on the page does what the key says, and tells the browser so. */
function chosen(item, { field = false, takes = false }) {
  const did = [];
  class Element {
    closest() {
      return field ? this : null;
    }
    matches() {
      return false;
    }
    dispatchEvent({ type, key, metaKey, shiftKey = false, cancelable, bubbles }) {
      did.push(`${type} ${metaKey ? "Cmd+" : ""}${shiftKey ? "Shift+" : ""}${key}`);
      assert.ok(cancelable && bubbles);
      return !takes;
    }
  }
  class KeyboardEvent {
    constructor(type, more) {
      Object.assign(this, { type, ...more });
    }
  }
  const document = { activeElement: new Element(), execCommand: (command) => did.push(command) };
  Object.assign(globalThis, { Element, KeyboardEvent, document });
  try {
    chosenInMenu(item);
  } finally {
    for (const name of ["Element", "KeyboardEvent", "document"]) delete globalThis[name];
  }
  return did.join(", ");
}

test("on a board an item of the Edit menu does what its keys do, and nothing besides", () => {
  assert.equal(chosen("undo", { takes: true }), "keydown Cmd+z");
  assert.equal(chosen("redo", { takes: true }), "keydown Cmd+Shift+z");
  assert.equal(chosen("selectAll", { takes: true }), "keydown Cmd+a");
});
test("in a text field it is for the words, unless the field takes the keys for something else", () => {
  assert.equal(chosen("undo", { field: true }), "keydown Cmd+z, undo");
  assert.equal(chosen("redo", { field: true }), "keydown Cmd+Shift+z, redo");
  assert.equal(chosen("selectAll", { field: true }), "keydown Cmd+a, selectAll");
  assert.equal(chosen("undo", { field: true, takes: true }), "keydown Cmd+z", "never the field and the board");
});
test("anywhere else nothing happens: no words of the page are marked", () => {
  for (const item of Object.keys(EDITS)) assert.ok(!chosen(item, {}).includes(","), item);
  assert.equal(chosen("toString", { field: true }), "", "nor for a name that the page does not know");
});
