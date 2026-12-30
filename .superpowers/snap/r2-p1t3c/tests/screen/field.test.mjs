// What the fields and the lists over the canvas have in common.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { goneTo, noteToKeep } from "../../src/canvas/field.ts";

const SRC = new URL("../../src/", import.meta.url).pathname;
const screens = (dir = SRC) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? screens(join(dir, e.name)) : e.name.endsWith(".tsx") ? [join(dir, e.name)] : []));

// Excalidraw listens on the whole page, and leaves a field alone only when it is a textarea or an input of one of these
// types. In any other, "search" for one, Cmd+A selects the whole board and Cmd+Backspace asks whether to clear it.
test("every text field is of a type that Excalidraw leaves its keys to", () => {
  const WRITABLE = ["text", "number", "password"];
  const inputs = screens().flatMap((file) =>
    readFileSync(file, "utf8")
      .split(/<input\b/)
      .slice(1)
      .map((rest) => ({ file: file.slice(SRC.length), type: /\btype=("[^"]*"|\{[^}]*\})/.exec(rest.slice(0, rest.indexOf("/>")))?.[1] ?? '"text"' })),
  );
  assert.ok(inputs.length >= 4, "the names, the palette's search and the bar's");
  // A box to tick takes no text, and the chat keeps its keys: the scenario `solve` presses Space on one.
  assert.deepEqual(inputs.filter(({ type }) => type !== '"checkbox"' && !WRITABLE.includes(type.slice(1, -1))), []);
});

test("a note that was only opened is not written again", () => {
  for (const note of ["", "Hot links", "  spaces at its ends \n", "x".repeat(700)]) assert.equal(noteToKeep(note, note, note), null);
  // A field shows other ends of lines than the ones that were stored.
  assert.equal(noteToKeep("one\ntwo", "one\ntwo", "one\r\ntwo"), null);
});
test("a note that was changed is trimmed, cut at 500 characters, and written when that makes a difference", () => {
  assert.equal(noteToKeep("  Hot links\nfor a day \n", "", ""), "Hot links\nfor a day");
  assert.equal(noteToKeep("", "Hot links", "Hot links"), "", "an emptied note is gone");
  assert.equal(noteToKeep("Hot links  ", "Hot links", "Hot links"), null);
  assert.equal(noteToKeep("\u{1F600}".repeat(501), "", ""), "\u{1F600}".repeat(500));
});

test("the up and down arrows go round through a list and the field below it", () => {
  // Three rows, and the field as the fourth.
  assert.deepEqual([3, 0, 1, 2].map((at) => goneTo("ArrowDown", at, 4)), [0, 1, 2, 3]);
  assert.deepEqual([3, 2, 1, 0].map((at) => goneTo("ArrowUp", at, 4)), [2, 1, 0, 3]);
  assert.deepEqual([goneTo("ArrowDown", -1, 4), goneTo("ArrowUp", -1, 4)], [0, 3], "from beside them all");
  assert.deepEqual([goneTo("ArrowDown", 0, 1), goneTo("ArrowUp", 0, 1)], [0, 0], "nothing was found");
  assert.deepEqual(["Enter", "a", "ArrowLeft", "Tab"].map((key) => goneTo(key, 1, 4)), [null, null, null, null]);
});
