import { test } from "node:test";
import assert from "node:assert/strict";

/** The view as a page that has just started has it, with this kept on the device. */
let pages = 0;
async function started(kept) {
  const store = new Map(kept === undefined ? [] : [["bob.view", kept]]);
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) } });
  const { view } = await import(`../../src/challenge/view.ts?page=${++pages}`);
  return { view, store };
}

test("an attempt shows both at first, and what cannot be understood is as if nothing was kept", async () => {
  assert.equal((await started()).view.get(), "both");
  assert.equal((await started("sideways")).view.get(), "both");
});

test("a choice is told, kept on the device, and there after a new start", async () => {
  const { view, store } = await started();
  let told = 0;
  const stop = view.watch(() => (told += 1));
  view.set("document");
  assert.deepEqual([view.get(), told, store.get("bob.view")], ["document", 1, "document"]);
  assert.equal((await started(store.get("bob.view"))).view.get(), "document");
  stop();
  view.set("canvas");
  assert.equal(told, 1);
});

test("where nothing can be kept a choice holds all the same", async () => {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get: () => { throw new Error("Not here."); } });
  const { view } = await import(`../../src/challenge/view.ts?page=${++pages}`);
  view.set("canvas");
  assert.equal(view.get(), "canvas");
});
