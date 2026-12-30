import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { contrast } from "./help/elements.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
// The declarations of the first rule with exactly this selector.
const rule = (css, selector) => css.split("}").map((r) => r.split("{")).find(([s]) => s?.trim().split("\n").at(-1).trim() === selector)?.[1] ?? "";

// Tauri puts a nonce on every <style> of the page and into the policy, and a nonce switches 'unsafe-inline' off:
// the built app would then refuse the style elements and attributes that Excalidraw makes.
test("the page has no style element of its own, and is dark before the stylesheet arrives", () => {
  const page = read("index.html");
  assert.doesNotMatch(page, /<style/i);
  assert.match(page, /<html[^>]*\sstyle="background:\s*#161618;?"/);
});

test("the focus ring of the main button is not drawn in the colour of the page", () => {
  const css = read("src/styles/base.css");
  const value = (name) => new RegExp(`${name}:\\s*([^;]+);`).exec(css)?.[1];
  assert.match(rule(css, ":focus-visible"), /outline:[^;]*currentColor/);
  assert.equal(value("--onfill"), value("--bg")); // why the ring needs a colour of its own
  assert.match(rule(css, ".btn.main:focus-visible"), /outline-color:\s*var\(--ink\)/);
});

// Excalidraw turns to its phone layout when its own box is narrower than 730px (MQ_MAX_WIDTH_PORTRAIT).
test("in a window too narrow for both, Earlier versions lies over the canvas and takes no width from it", () => {
  const css = read("src/styles/board.css");
  const side = Number(/width:\s*(\d+)px/.exec(rule(css, ".side"))?.[1]);
  const narrow = /@media \(max-width:\s*([\d.]+)px\)\s*\{\s*\.side\s*\{([^}]*)\}/.exec(css);
  assert.ok(narrow, "no rule for .side in a narrow window");
  assert.ok(Number(narrow[1]) + 1 - side >= 730, "the canvas beside the panel would be narrower than 730px");
  assert.match(narrow[2], /position:\s*absolute/);
});

// Quitting from the Dock, logging out and shutting down end BOB without asking the page.
test("a board is saved when the window loses the focus", () => {
  assert.match(read("src/board/useBoardSaving.ts"), /window\.addEventListener\("blur",/);
});

test("every colour of the dark look has its light one, and texts can be read in both", () => {
  const css = read("src/styles/base.css");
  const values = (selector) => Object.fromEntries([...rule(css, selector).matchAll(/(--[a-z]+):\s*(#[0-9a-f]{3,8})/g)].map((m) => [m[1], m[2]]));
  const [dark, light] = [values(":root"), values(":root.light")];
  assert.deepEqual(Object.keys(light).sort(), Object.keys(dark).sort());
  for (const look of [dark, light]) for (const ink of ["--ink", "--soft", "--critical"]) for (const ground of ["--bg", "--panel", "--raise"]) {
    assert.ok(contrast(look[ink], look[ground]) >= 4.5, `${ink} on ${ground}`);
  }
  for (const look of [dark, light]) assert.ok(contrast(look["--onfill"], look["--fill"]) >= 4.5, "--onfill on --fill");
});

// The page's edge shows for a moment when a scroll goes past it.
test("behind the page lies the ground of the board's look, and not the dark of the first paint", () => {
  assert.match(rule(read("src/styles/base.css"), "html"), /background:\s*var\(--bg\)\s*!important/);
});

// A drag and a question hear Escape on the window, wherever the focus is, and stop it there.
test("an Escape that ends a drag or a question does not close Earlier versions as well", () => {
  assert.match(read("src/board/BoardScreen.tsx"), /document\.addEventListener\("keydown", key, true\)/);
  for (const file of ["src/canvas/Grips.tsx", "src/canvas/AskDelete.tsx", "src/palette/useDrag.ts"]) {
    assert.match(read(file), /window\.addEventListener\("keydown", key, true\)/, file);
    assert.match(read(file), /\.stopPropagation\(\)/, file);
  }
});
