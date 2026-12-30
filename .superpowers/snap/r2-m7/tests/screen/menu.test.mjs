// The right-click menu of a selection with one of BOB's parts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { menuFor } from "../../src/pieces/menu.ts";

test("the menu of a piece offers nothing that would break it, and BOB's own cut and erase", () => {
  const action = (name) => ({ name });
  const own = { erase: { name: "bob-erase" }, cut: { name: "bob-cut" } };
  const items = [action("cut"), action("copy"), "separator", action("flipHorizontal"), action("flipVertical"), "separator", action("group"), action("ungroup"), null, false, "separator",
    action("toggleElementLock"), "separator", action("duplicateSelection"), action("deleteSelectedElements")];
  assert.deepEqual(menuFor(items, own).map((i) => i.name ?? i), ["bob-cut", "copy", "separator", "duplicateSelection", "bob-erase"]);
  assert.deepEqual(menuFor(["separator", action("group"), "separator"], own), []);
});

// The test above is the plan's. This one pins what it leaves open.
test("the lines in the menu stay between two items, and nothing else changes places", () => {
  const items = ["separator", { name: "copy" }, "separator", undefined, "separator", { name: "selectAll" }, "separator", { name: "hyperlink" }];
  assert.deepEqual(menuFor(items, { erase: { name: "bob-erase" }, cut: { name: "bob-cut" } }), [{ name: "copy" }, "separator", { name: "selectAll" }]);
});
