import { test } from "node:test";
import assert from "node:assert/strict";
import { badgeAt, boxOnScreen } from "../../src/pieces/overlay.ts";

const el = { x: 100, y: 50, width: 96, height: 104 };

test("a badge sits on the top right corner at any zoom", () => {
  assert.deepEqual(badgeAt(el, { scrollX: 0, scrollY: 0, zoom: 1 }), { left: 196, top: 50 });
  assert.deepEqual(badgeAt(el, { scrollX: -20, scrollY: 10, zoom: 2 }), { left: 352, top: 120 });
});

test("a box on the screen covers its element at any zoom", () => {
  assert.deepEqual(boxOnScreen(el, { scrollX: 0, scrollY: 0, zoom: 1 }), { left: 100, top: 50, width: 96, height: 104 });
  assert.deepEqual(boxOnScreen(el, { scrollX: -20, scrollY: 10, zoom: 2 }), { left: 160, top: 120, width: 192, height: 208 });
});
