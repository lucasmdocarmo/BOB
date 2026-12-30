import { test } from "node:test";
import assert from "node:assert/strict";
import { settled } from "../../src/saving/settle.ts";

test("a yes in time is a yes; a no, an error and silence are a no", async () => {
  const never = () => () => {};
  const atOnce = (_ms, then) => { queueMicrotask(then); return () => {}; };
  assert.equal(await settled(async () => true, 5000, never), true);
  assert.equal(await settled(async () => false, 5000, never), false);
  assert.equal(await settled(async () => { throw "gone"; }, 5000, never), false);
  assert.equal(await settled(() => new Promise(() => {}), 5000, atOnce), false);
});
