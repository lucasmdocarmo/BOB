// The second rows of colours the pickers of the style panel get, after Excalidraw's own first rows. From Owl.
import assert from "node:assert/strict";
import { test } from "node:test";
import { withMorePicks } from "../../src/pieces/picks.ts";

const STROKE = ["#1e1e1e", "#e03131", "#2f9e44", "#1971c2", "#f08c00"];
const BACKGROUND = ["transparent", "#ffc9c9", "#b2f2bb", "#a5d8ff", "#ffec99"];

test("each picker keeps its first row and gets a second of five other colours", () => {
  for (const row of [STROKE, BACKGROUND]) {
    const all = withMorePicks(row);
    assert.equal(all.length, 10);
    assert.deepEqual(all.slice(0, 5), row, "the first row is as it was");
    assert.equal(new Set(all.map((c) => c.toLowerCase())).size, 10, "no colour twice");
    assert.ok(all.slice(5).every((c) => /^#[0-9a-f]{6}$/.test(c)));
  }
});

// Excalidraw asks while it draws, where an error would take the canvas along.
test("any other list is left alone, whatever is in it", () => {
  for (const other of [["#ffffff", "#f8f9fa"], ["#123456"], [], [null], [undefined, 3]]) assert.equal(withMorePicks(other), other);
});
