import { test } from "node:test";
import assert from "node:assert/strict";
import { asideSince, forgetAside, noteAside } from "../../src/board/unanswered.ts";

/** Runs with a store like the browser's, or with one that refuses. */
function withStore(first, run) {
  const kept = new Map(first === undefined ? [] : [["bob.aside", first]]);
  globalThis.localStorage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value) };
  try {
    run(kept);
  } finally {
    delete globalThis.localStorage;
  }
}

test("a drawing that was set aside is told of once, each board for itself", () => {
  withStore(undefined, () => {
    assert.equal(asideSince("b1"), null);
    noteAside("b1", 100);
    noteAside("b1", 160);
    noteAside("b2", 200);
    // It is still there for whoever looked in vain, until it was told.
    assert.deepEqual([asideSince("b1"), asideSince("b1")], [100, 100]);
    forgetAside("b1");
    forgetAside("b1");
    assert.deepEqual([asideSince("b1"), asideSince("b2")], [null, 200]);
  });
});

test("a store that cannot be read or written does no harm", () => {
  for (const odd of ["{", "null", "3", '{"b1":"x"}']) {
    withStore(odd, () => {
      assert.equal(asideSince("b1"), null, odd);
      noteAside("b2", 5);
      assert.equal(asideSince("b2"), 5, odd);
    });
  }
  assert.equal(asideSince("b1"), null);
  noteAside("b1", 1);
  forgetAside("b1");
});
