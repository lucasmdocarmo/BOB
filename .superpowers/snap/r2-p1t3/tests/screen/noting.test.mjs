import { test } from "node:test";
import assert from "node:assert/strict";
import { noting } from "../../src/challenge/noting.ts";
import { lastNoted } from "../../src/challenge/notes.ts";

test("a result counts as noted once the library has the drawing with its note, and not before", () => {
  lastNoted.set("one", "a");
  noting.madeResult("one", "b");
  assert.equal(noting.last("one"), "b", "on this canvas it is not made twice");
  assert.equal(lastNoted.get("one"), "a");
  noting.atSave("one")();
  assert.equal(lastNoted.get("one"), "b");
});
test("a fresh canvas without the note gets it again", () => {
  lastNoted.set("two", "a");
  noting.apply("two", 3);
  noting.madeResult("two", "b");
  noting.madeStage("two", 3);
  assert.deepEqual([noting.last("two"), noting.waiting("two")], ["b", []]);
  noting.anew("two");
  assert.deepEqual([noting.last("two"), noting.waiting("two")], ["a", [3]]);
});
test("a save has only the notes that were there when it began", () => {
  lastNoted.set("three", "a");
  noting.apply("three", 1);
  noting.madeStage("three", 1);
  const saved = noting.atSave("three");
  noting.madeResult("three", "b");
  // More lines came for the same stage meanwhile: its note is to be made again.
  noting.apply("three", 1);
  saved();
  assert.deepEqual([lastNoted.get("three"), noting.waiting("three")], ["a", [1]]);
  noting.madeStage("three", 1);
  noting.atSave("three")();
  assert.equal(lastNoted.get("three"), "b");
  noting.anew("three");
  assert.deepEqual([noting.last("three"), noting.waiting("three")], ["b", []]);
});
test("another board has its own, and one without notes has none", () => {
  noting.apply("four", 2);
  noting.atSave("five")();
  assert.deepEqual([noting.waiting("four"), noting.waiting("five"), noting.last("five")], [[2], [], null]);
});
