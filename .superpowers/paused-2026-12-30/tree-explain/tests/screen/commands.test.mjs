import { test } from "node:test";
import assert from "node:assert/strict";
import { caller } from "../../src/api/commands.ts";

// tests/screen/commands.test.mjs
test("a command goes out under its own name with one argument, or with none", async () => {
  const sent = [];
  const call = caller(async (name, args) => void sent.push([name, args]));
  await call("board", { id: "b1" });
  await call("boards");
  assert.deepEqual(sent, [["board", { ask: { id: "b1" } }], ["boards", undefined]]);
});
