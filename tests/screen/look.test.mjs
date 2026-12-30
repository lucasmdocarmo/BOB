import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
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

// Quitting from the Dock, logging out and shutting down end BOB without asking the page.
test("a board is saved when the window loses the focus", () => {
  assert.match(read("src/board/useBoardSaving.ts"), /window\.addEventListener\("blur",/);
});

test("every colour of the dark look has its light one, and texts can be read in both", () => {
  const css = read("src/styles/base.css");
  const values = (selector) => Object.fromEntries([...rule(css, selector).matchAll(/(--[a-z]+):\s*(#[0-9a-f]{3,8})/g)].map((m) => [m[1], m[2]]));
  const [dark, light] = [values(":root"), values(":root.light")];
  assert.deepEqual(Object.keys(light).sort(), Object.keys(dark).sort());
  for (const look of [dark, light]) for (const ink of ["--ink", "--soft", "--critical", "--weak", "--good", "--strong"]) for (const ground of ["--bg", "--panel", "--raise"]) {
    assert.ok(contrast(look[ink], look[ground]) >= 4.5, `${ink} on ${ground}`);
  }
  for (const look of [dark, light]) assert.ok(contrast(look["--onfill"], look["--fill"]) >= 4.5, "--onfill on --fill");
  // The letters on what helps, what goes on and what stops are white in both looks.
  assert.match(rule(css, ".btn.press"), /color:\s*#fff;/);
  for (const look of [dark, light]) for (const ground of ["--help", "--go", "--stop"]) assert.ok(contrast("#ffffff", look[ground]) >= 4.5, `white on ${ground}`);
});

// A white board stands in a dark page, and a dark one in a light page.
test("the board has the same colours as a page of its look, whatever the page around it has", () => {
  const css = read("src/styles/base.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const selectors = css.split("}").map((each) => each.split("{")[0].split(",\n").map((one) => one.trim()));
  for (const [look, page] of [["on-dark", ":root"], ["on-light", ":root.light"]]) {
    const all = selectors.find((each) => each.at(-1) === page);
    assert.ok(all?.includes(`.${look}`), `${page} and .${look} are one block`);
    // Excalidraw's dialogs and what is dragged out of the palette lie at the page's end.
    assert.ok(all.some((each) => each.includes(`.work.${look}`) && each.includes(".excalidraw-modal-container") && each.includes(".drag-label")), look);
  }
  assert.doesNotMatch(read("src/styles/board.css"), /:root(:not\(\.light\)|\.light) \./, "Excalidraw's controls go by the board");
  assert.doesNotMatch(read("src/board/useLook.ts") + read("src/lesson/Lesson.tsx"), /documentElement/, "only the setting changes the page");
});

// The page's edge shows for a moment when a scroll goes past it.
test("behind the page lies the ground of its look, and not that of the first paint", () => {
  assert.match(rule(read("src/styles/base.css"), "html"), /background:\s*var\(--bg\)\s*!important/);
});

// A drag and a question hear Escape on the window, wherever the focus is, and stop it there.
test("an Escape that ends a drag or a question does nothing else", () => {
  for (const file of ["src/canvas/Grips.tsx", "src/canvas/AskDelete.tsx", "src/palette/useDrag.ts"]) {
    assert.match(read(file), /window\.addEventListener\("keydown", key, true\)/, file);
    assert.match(read(file), /\.stopPropagation\(\)/, file);
  }
});

// The library keeps drawings out of sight. The screen speaks of one only when it had to make way.
test("nowhere on the screen stands \"Earlier versions\"", () => {
  const files = readdirSync(new URL("../../src", import.meta.url), { recursive: true }).filter((file) => /\.(tsx?|css)$/.test(file) && !file.startsWith("bench"));
  assert.ok(files.length > 100, `only ${files.length} files`);
  assert.deepEqual(files.filter((file) => /earlier version/i.test(read(`src/${file}`))), []);
});
