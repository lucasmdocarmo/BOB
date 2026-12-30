import assert from "node:assert/strict";
import { test } from "node:test";
import { addedWords, packLine, packToGet } from "../../src/home/packWords.ts";

// The times are local, so the test makes them from local dates.
const at = Math.floor(new Date(2026, 11, 24, 9, 0).getTime() / 1000);
const now = new Date(2026, 11, 24, 18, 30);
const added = (icons, skipped) => ({ pack: { name: "AWS", icons }, skipped });

test("the line of a pack says how many icons it has and since when, or that it is not there", () => {
  assert.equal(packLine({ icons: 0, added_at: null }, now), "Not added");
  assert.equal(packLine({ icons: 722, added_at: at }, now), "722 icons, added on 24 December");
});

test("after adding, the icons are counted and what was left out is named, five at most", () => {
  assert.equal(addedWords(added(722, [])), "AWS: 722 icons added.");
  assert.equal(addedWords(added(721, ["A"])), "AWS: 721 icons added. 1 was left out, because BOB cannot use it: A.");
  assert.equal(
    addedWords(added(715, [..."ABCDEFG"])),
    "AWS: 715 icons added. 7 were left out, because BOB cannot use them: A, B, C, D, E and 2 more.",
  );
  assert.equal(addedWords(added(9, [..."ABCDE"])), "AWS: 9 icons added. 5 were left out, because BOB cannot use them: A, B, C, D, E.");
});

test("one icon is not said as many", () => {
  assert.equal(packLine({ icons: 1, added_at: at }, now), "1 icon, added on 24 December");
  assert.equal(addedWords(added(1, [])), "AWS: 1 icon added.");
});

test("a pack that is not added says what to take on its page", () => {
  assert.equal(packToGet("aws"), 'On its page, take "Icon package".');
  assert.equal(packToGet("azure"), 'On its page, take "Download SVG icons".');
  assert.equal(packToGet("gcp-core"), 'On its page, take "Core products".');
  assert.equal(packToGet("gcp-legacy"), 'On its page, take "Legacy".');
  assert.equal(packToGet("cncf"), 'On its page, choose "Code", then "Download ZIP". It is large.');
  assert.equal(packToGet("tabler"), "");
  assert.equal(packToGet("constructor"), "");
});
