// The links in an answer have two readers: `answered` in crates/bob-core/src/chat.rs says what is kept, and `blocksOf` draws
// that. tests/links.json holds both to the same cases: chat.rs reads it too, from `answer` to `text` and `parts`.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { blocksOf } from "../../src/chat/text.ts";

const cases = JSON.parse(readFileSync(new URL("../links.json", import.meta.url), "utf8"));

/** The words of an answer as the learner reads them. `parts` gets the ids of the links. */
const words = (of, parts) =>
  of
    .map((each) => {
      if (typeof each === "string") return each;
      if ("part" in each) parts.add(each.part);
      return each.code ?? each.words ?? words(each.bold ?? each.italic, parts);
    })
    .join("");
const read = (block, parts) => {
  if (block.is === "code") return block.text;
  if (block.is === "table") return [block.head, ...block.rows].map((row) => row.map((cell) => words(cell, parts)).join(" | ")).join("\n");
  if (block.is === "list") return block.items.map(({ of, under }) => [words(of, parts), ...under.map((one) => read(one, parts))].join("\n")).join("\n");
  return words(block.of, parts);
};

test("what is kept of an answer is drawn with just the links that lead somewhere", () => {
  assert.ok(cases.length > 0);
  for (const { what, text, parts, reads } of cases) {
    const drawn = new Set();
    assert.equal(blocksOf(text).map((block) => read(block, drawn)).join("\n"), reads, what);
    assert.deepEqual([...drawn].sort(), parts, what);
  }
});
