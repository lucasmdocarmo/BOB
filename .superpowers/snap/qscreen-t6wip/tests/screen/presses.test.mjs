import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

// These rules were found by trying the built window. Node has no page to press keys on, so each test reads the
// source: it holds the rule in place, and the window is where the rule is proven.

// One press of Enter is a keydown and then a keypress. The field ends on the keydown and the focus goes to the button
// beside the name; without this the keypress is a click on that button, and the field opens again with the old name.
test("Enter in the rename field ends with that field", () => {
  const field = /export function RenameField[\s\S]*?\n}\n/.exec(read("src/home/Home.tsx"))?.[0] ?? "";
  assert.match(field, /if \(e\.key === "Enter"\) \{[^}]*e\.preventDefault\(\);[^}]*end\(e\.currentTarget\.value, true\);/);
});

// "Empty Trash" cannot be undone: the first click arms the button, and only a click of its own acts.
test("the second half of a double click, and a key held down, do not confirm", () => {
  const button = read("src/ui/ConfirmButton.tsx");
  assert.match(button, /if \(e\.detail > 1\) return;\s*setArmed\(false\);\s*onConfirm\(\);/);
  // Only Return: a held Tab has to go on to the next button.
  assert.match(button, /if \(e\.repeat && e\.key === "Enter"\) e\.preventDefault\(\);/);
});

test("an earlier version that cannot be shown cannot be made the board", () => {
  assert.match(read("src/board/BoardScreen.tsx"), /disabled=\{busy > 0 \|\| broken\} onClick=\{\(\) => void goBack\(looking\.id\)\}/);
});

// Erasing much makes an earlier version of what was there. With the list open, it has to appear in it.
test("the list of earlier versions is read again after every save", () => {
  assert.match(read("src/board/BoardScreen.tsx"), /<VersionsPanel[\s\S]*?fresh=\{savedAt\}/);
  assert.match(read("src/board/VersionsPanel.tsx"), /\}, \[boardId, fresh\]\);/);
});
