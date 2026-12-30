import { test } from "node:test";
import assert from "node:assert/strict";
import { CHAT, DOCUMENT, SEEN, canvasIn, fitted, layoutOf, mostOf } from "../../src/challenge/layout.ts";

const USUAL = { document: DOCUMENT.usual, chat: CHAT.usual };
const MOST = { document: DOCUMENT.most, chat: CHAT.most };
const BOTH = { view: "both", chat: true };

// What stands where with the usual widths, for each width of the window: the document and the chat.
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
      assert.deepEqual(layoutOf(Number(width), { view, chat: true }, USUAL), { document, chat }, `${width} with the chat`);
      // Without the chat the document stands where it stood.
      assert.deepEqual(layoutOf(Number(width), { view, chat: false }, USUAL), { document, chat: "gone" }, `${width} without it`);
    }
  });
}

/** The panels, the layout and the canvas of a window with these widths chosen. */
function windowOf(width, wants, chosen) {
  const widths = fitted(width, wants, chosen);
  const layout = layoutOf(width, wants, widths);
  const canvas = canvasIn(width, layout, widths);
  return { widths, layout, canvas, seen: canvas.width - canvas.covered - canvas.coveredLeft };
}

test("with the usual widths the panels are never cut, and the canvas is as it always was", () => {
  const as = { 960: [960, 340, 340], 1100: [760, 340, 0], 1320: [980, 340, 0], 1512: [832, 0, 0], 1600: [920, 0, 0], 2560: [1880, 0, 0] };
  for (const [at, [width, covered, coveredLeft]] of Object.entries(as)) {
    const { widths, canvas } = windowOf(Number(at), BOTH, USUAL);
    assert.deepEqual([widths, canvas], [USUAL, { width, covered, coveredLeft }], at);
  }
  assert.deepEqual(canvasIn(960, { document: "gone", chat: "gone" }, USUAL), { width: 960, covered: 0, coveredLeft: 0 });
});

test("with the widest panels each window still shows the canvas: the chat gives way first, then the document, and neither below its usual width", () => {
  const as = {
    960: [{ document: 340, chat: 340 }, "over", "over", 280],
    1100: [{ document: 400, chat: 340 }, "over", "over", 360],
    1320: [{ document: 620, chat: 340 }, "over", "over", 360],
    1600: [{ document: 720, chat: 520 }, "beside", "over", 360],
    2560: [{ document: 720, chat: 720 }, "beside", "beside", 1120],
  };
  for (const [width, [widths, document, chat, seen]] of Object.entries(as)) {
    const is = windowOf(Number(width), BOTH, MOST);
    assert.deepEqual([is.widths, is.layout, is.seen], [widths, { document, chat }, seen], width);
  }
});

test("whatever is chosen, in every window: the canvas is wide enough for Excalidraw's tools, and as much of it shows as there is room for", () => {
  for (let width = 960; width <= 2560; width += 20) {
    for (const view of ["both", "canvas", "document"]) for (const chat of [true, false]) {
      for (const document of [260, 340, 500, 720]) for (const talk of [280, 340, 500, 720]) {
        const { widths, canvas, seen } = windowOf(width, { view, chat }, { document, chat: talk });
        const what = `${width} ${view} ${chat} ${document} ${talk}`;
        assert.ok(canvas.width >= 730, `${what}: the canvas is ${canvas.width}`);
        // Two panels of the usual width leave less in the smallest windows, as they always did.
        const least = view === "both" && chat ? Math.min(SEEN, width - 680) : SEEN;
        assert.ok(seen >= least, `${what}: ${seen} is seen`);
        // Nothing is cut without need.
        if (seen > SEEN) assert.deepEqual([widths.document === document || view !== "both", widths.chat === talk || !chat], [true, true], what);
      }
    }
  }
});

test("a panel that was made wide in a large window is cut in a small one, and has its width again in the large one", () => {
  const chosen = { document: 700, chat: 600 };
  const wide = windowOf(2560, BOTH, chosen);
  assert.deepEqual(wide.widths, chosen);
  const small = windowOf(960, BOTH, chosen);
  assert.deepEqual([small.widths, small.seen], [USUAL, 280]);
  assert.equal(windowOf(960, { view: "both", chat: false }, chosen).seen, SEEN);
  assert.deepEqual(chosen, { document: 700, chat: 600 }, "the choice itself stays");
  assert.deepEqual(windowOf(2560, BOTH, chosen), wide);
});

test("a panel can be pulled as far as the canvas gives way, and the document until the chat has its usual width", () => {
  assert.deepEqual(mostOf(1600, BOTH, USUAL), { document: 720, chat: 720 });
  assert.deepEqual(mostOf(1320, BOTH, { document: 340, chat: 400 }), { document: 620, chat: 620 }, "the chat gives way first, as when the window gets smaller");
  assert.deepEqual(mostOf(1320, BOTH, { document: 420, chat: 300 }), { document: 660, chat: 540 });
  assert.deepEqual(mostOf(960, BOTH, USUAL), USUAL, "never less than the usual width");
  assert.deepEqual(mostOf(960, { view: "both", chat: false }, USUAL).document, 600);
  assert.deepEqual(mostOf(960, { view: "document", chat: true }, USUAL).chat, 600);
  // What can be pulled to is what then shows.
  for (const width of [960, 1100, 1320, 1600, 2560]) for (const which of ["document", "chat"]) {
    const pulled = { ...USUAL, [which]: mostOf(width, BOTH, USUAL)[which] };
    assert.deepEqual(fitted(width, BOTH, pulled), pulled, `${width} ${which}`);
  }
});
