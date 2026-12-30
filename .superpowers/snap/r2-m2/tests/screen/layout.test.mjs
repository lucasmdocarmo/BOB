import { test } from "node:test";
import assert from "node:assert/strict";
import { canvasIn, layoutOf } from "../../src/challenge/layout.ts";

// What stands where, for each width: the document and the chat.
const table = {
  both: {
    1410: ["beside", "beside"], 1409: ["beside", "over"], 1070: ["beside", "over"], 1069: ["over", "over"], 960: ["over", "over"],
  },
  document: {
    1410: ["full", "beside"], 1409: ["full", "beside"], 1070: ["full", "beside"], 1069: ["full", "over"], 960: ["full", "over"],
  },
  canvas: {
    1410: ["gone", "beside"], 1409: ["gone", "beside"], 1070: ["gone", "beside"], 1069: ["gone", "over"], 960: ["gone", "over"],
  },
};

for (const [view, widths] of Object.entries(table)) {
  test(`what stands where in "${view}", with and without the chat`, () => {
    for (const [width, [document, chat]] of Object.entries(widths)) {
      assert.deepEqual(layoutOf(Number(width), { view, chat: true }), { document, chat }, `${width} with the chat`);
      // Without the chat the document stands where it stood.
      assert.deepEqual(layoutOf(Number(width), { view, chat: false }), { document, chat: "gone" }, `${width} without it`);
    }
  });
}

test("the canvas is as wide as what stands beside it leaves, and what stands over it covers a part of that", () => {
  const both = (width) => canvasIn(width, layoutOf(width, { view: "both", chat: true }));
  assert.deepEqual(both(1512), { width: 832, covered: 0, coveredLeft: 0 });
  assert.deepEqual(both(1320), { width: 980, covered: 340, coveredLeft: 0 });
  assert.deepEqual(both(960), { width: 960, covered: 340, coveredLeft: 340 });
  assert.deepEqual(canvasIn(960, { document: "gone", chat: "gone" }), { width: 960, covered: 0, coveredLeft: 0 });
});
