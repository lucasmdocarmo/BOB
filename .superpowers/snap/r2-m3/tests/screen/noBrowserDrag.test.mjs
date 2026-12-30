import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const SRC = new URL("../../src/", import.meta.url).pathname;
const sources = (dir = SRC) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(join(dir, e.name)) : [join(dir, e.name)]));

// In the Mac window Tauri takes every drop for itself (its handler for files answers "handled"), so a page there hears
// a drag start and then nothing: no dragover, no drop. It works in a browser, which is how it once passed its check.
test("nothing is dragged with the browser's own drag and drop, which the Mac window swallows", () => {
  const found = sources()
    .filter((f) => /\bonDragStart\b|\bonDragOver\b|\bonDrop\b|\bdataTransfer\b|\bdraggable\b(?!=\{false\})/.test(readFileSync(f, "utf8")))
    .map((f) => f.slice(SRC.length));
  assert.deepEqual(found, []);
});
