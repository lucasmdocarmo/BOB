import { test } from "node:test";
import assert from "node:assert/strict";
import { reasonText } from "../../src/board/reason.ts";

test("each reason says why the version was kept", () => {
  assert.deepEqual(["auto", "shrunk", "replaced", "set_aside", "before_restore"].map(reasonText), [
    "Kept while you were drawing",
    "Before much was erased",
    "Replaced when \"Keep mine\" was chosen",
    "Not used, because the board had changed on another screen",
    "Before going back to an earlier version",
  ]);
});
