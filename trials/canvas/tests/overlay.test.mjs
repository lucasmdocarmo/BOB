import { test } from "node:test";
import assert from "node:assert/strict";
import { badgeAt } from "../src/overlay.ts";

test("a badge sits on the top right corner at any zoom", () => {
  const el = { x: 100, y: 50, width: 96, height: 104 };
  assert.deepEqual(badgeAt(el, { scrollX: 0, scrollY: 0, zoom: 1 }), { left: 196, top: 50 });
  assert.deepEqual(badgeAt(el, { scrollX: -20, scrollY: 10, zoom: 2 }), { left: 352, top: 120 });
});
