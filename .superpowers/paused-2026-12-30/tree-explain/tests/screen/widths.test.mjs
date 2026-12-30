import { test } from "node:test";
import assert from "node:assert/strict";

/** The widths as a page that has just started has them, with this kept on the device. */
let pages = 0;
async function started(kept) {
  const store = new Map(kept === undefined ? [] : [["bob.widths", kept]]);
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) } });
  const { widths } = await import(`../../src/challenge/widths.ts?page=${++pages}`);
  return { widths, store };
}
const USUAL = { document: 340, chat: 340 };

test("the panels have their usual widths at first, and what cannot be understood is as if nothing was kept", async () => {
  for (const kept of [undefined, "wide", "null", "[]", '{"document":"500"}', '{"document":null,"chat":-5}']) {
    const { widths } = await started(kept);
    assert.deepEqual([widths.kept().document, widths.kept().chat >= 280], [340, true], String(kept));
  }
  assert.deepEqual((await started('{"document":9000,"chat":1}')).widths.kept(), { document: 720, chat: 280 }, "never beyond what can be chosen");
  assert.deepEqual((await started('{"document":500}')).widths.kept(), { document: 500, chat: 340 });
});

test("a panel that is pulled is told of at once, and kept only at the end", async () => {
  const { widths, store } = await started();
  let told = 0;
  const stop = widths.watch(() => (told += 1));
  widths.pull({ ...USUAL, chat: 500 });
  assert.deepEqual([widths.now().chat, widths.kept().chat, told, store.has("bob.widths")], [500, 340, 1, false]);
  widths.keep({ chat: 510 });
  assert.deepEqual([widths.now(), widths.kept(), told], [{ document: 340, chat: 510 }, { document: 340, chat: 510 }, 2]);
  assert.deepEqual((await started(store.get("bob.widths"))).widths.kept(), { document: 340, chat: 510 });
  stop();
  widths.keep({ chat: 340 });
  assert.equal(told, 2);
});

test("where nothing can be kept a width holds all the same", async () => {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get: () => { throw new Error("Not here."); } });
  const { widths } = await import(`../../src/challenge/widths.ts?page=${++pages}`);
  widths.keep({ document: 400 });
  assert.deepEqual(widths.now(), { document: 400, chat: 340 });
});
