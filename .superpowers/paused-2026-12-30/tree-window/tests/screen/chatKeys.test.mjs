// Which keys of the chat are for the drawing, and which are held since before.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isAll, isHeldPress, isUndo, ownKeys } from "../../src/chat/keys.ts";

const key = (name, more = {}) => ({ key: name, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, repeat: false, ...more });

test("only undo and redo go on to the drawing", () => {
  assert.ok(isUndo(key("z", { metaKey: true })));
  assert.ok(isUndo(key("Z", { metaKey: true, shiftKey: true })), "redo, whose letter is large");
  assert.ok(isUndo(key("z", { ctrlKey: true })));
  for (const other of [key("z"), key("d", { metaKey: true }), key("a", { metaKey: true }), key("Delete", { metaKey: true }), key("z", { metaKey: true, altKey: true })]) {
    assert.equal(isUndo(other), false, other.key);
  }
});

test("Cmd+A selects, and nothing beside it does", () => {
  assert.ok(isAll(key("a", { metaKey: true })));
  assert.ok(isAll(key("a", { ctrlKey: true })));
  for (const other of [key("a"), key("A", { metaKey: true, shiftKey: true }), key("a", { metaKey: true, altKey: true }), key("b", { metaKey: true })]) assert.equal(isAll(other), false);
});

test("a held Enter or Space presses nothing", () => {
  assert.ok(isHeldPress(key("Enter", { repeat: true })));
  assert.ok(isHeldPress(key(" ", { repeat: true })));
  for (const other of [key("Enter"), key(" "), key("Tab", { repeat: true }), key("ArrowDown", { repeat: true })]) assert.equal(isHeldPress(other), false, other.key);
});

test("a press that is held since before writes nothing into a field, and what goes down there does", () => {
  const keys = ownKeys();
  /** Whether the field takes it. */
  const takes = (name, repeat = false) => {
    let isTaken = true;
    keys.onKeyDown({ ...key(name, { repeat }), code: name, preventDefault: () => (isTaken = false) });
    return isTaken;
  };
  assert.equal(takes("Enter", true), false);
  assert.equal(takes(" ", true), false);
  assert.ok(takes("Tab", true), "a held Tab goes on");
  assert.ok(takes("Enter") && takes("Enter", true), "its own");
  keys.onKeyUp({ code: "Enter" });
  assert.equal(takes("Enter", true), false);
  assert.ok(takes("Enter"));
  keys.onBlur();
  assert.equal(takes("Enter", true), false, "held while the focus was elsewhere");
});
