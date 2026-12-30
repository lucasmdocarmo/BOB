import { test } from "node:test";
import assert from "node:assert/strict";
import { LOOKS, groupColours, inkFor, isGroupColour, lookOf } from "../../src/pieces/look.ts";
import { contrast } from "./help/elements.mjs";

test("a background says which look a board has", () => {
  assert.deepEqual(["#121212", "#1e1e2e", "#12121280", "#000", "#555555"].map(lookOf), ["dark", "dark", "dark", "dark", "dark"]);
  assert.deepEqual(["#ffffff", "#FFF", "#f4f3ef", "#808080", "transparent", "red", "", undefined, null, 5].map(lookOf), Array(10).fill("light"));
});
test("groups take turns in two colours", () => {
  assert.deepEqual([0, 1, 2, 3].map((depth) => groupColours("dark", depth).line), ["#8a7440", "#5b67b8", "#8a7440", "#5b67b8"]);
  assert.deepEqual(groupColours("light", 1), { fill: "#5060d212", line: "#5f6bc4" });
});
test("only the other look's ink changes", () => {
  assert.equal(inkFor("light", "#e6e6e6"), "#1e1e1e");
  assert.equal(inkFor("light", "#E6E6E6"), "#1e1e1e");
  assert.equal(inkFor("dark", "#1e1e1e"), "#e6e6e6");
  assert.equal(inkFor("dark", "#e6e6e6"), "#e6e6e6");
  assert.equal(inkFor("light", "#ff0000"), "#ff0000");
  assert.ok(isGroupColour("#DEB85C14") && isGroupColour("#5f6bc4") && !isGroupColour("#ff0000") && !isGroupColour("transparent"));
});
test("every text can be read", () => {
  // White on a tag, and the ink on its canvas: at least 4.5 to 1.
  for (const look of ["dark", "light"]) {
    assert.ok(contrast(LOOKS[look].ink, LOOKS[look].canvas) >= 4.5);
    for (const group of [LOOKS[look].outer, LOOKS[look].inner]) assert.ok(contrast(LOOKS[look].tagText, group.line) >= 4.5, `${look} ${group.line}`);
  }
});
