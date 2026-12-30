import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { followTheme } from "../../src/settings/theme.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

/** What a page has at its root, and a place that keeps things on the device. */
function page(kept, isBlocked = false) {
  const classes = new Set();
  const store = new Map(kept === undefined ? [] : [["bob.theme", kept]]);
  const root = { style: { background: "#161618" }, classList: { add: (name) => classes.add(name), toggle: (name, on) => void (on ? classes.add(name) : classes.delete(name)) } };
  const meta = { content: "dark" };
  const localStorage = {
    getItem: (key) => { if (isBlocked) throw new Error("Not here."); return store.get(key) ?? null; },
    setItem: (key, value) => { if (isBlocked) throw new Error("Not here."); store.set(key, value); },
  };
  return { root, store, meta, localStorage, isLight: () => classes.has("light"), document: { documentElement: root, querySelector: () => meta } };
}

/** The settings as the screens know them, given by hand. */
function settings() {
  let [value, failure] = [null, ""];
  const watching = [];
  return {
    get: () => value,
    failure: () => failure,
    watch: (changed) => void watching.push(changed),
    gives: (theme) => { [value, failure] = [{ theme }, ""]; watching.forEach((changed) => changed()); },
    fails: () => { failure = "The library cannot be read."; watching.forEach((changed) => changed()); },
  };
}

const paint = (on) => new Function("localStorage", "document", read("public/first-look.js"))(on.localStorage, on.document);

test("the first paint has the look of the last time, and is dark when there was none or it says nothing", () => {
  for (const [kept, isLight] of [["light", true], ["dark", false], [undefined, false], ["blue", false]]) {
    const on = page(kept);
    paint(on);
    assert.deepEqual([on.isLight(), on.root.style.background, on.meta.content], isLight ? [true, "#f4f3ef", "light"] : [false, "#161618", "dark"], String(kept));
  }
  const blocked = page("light", true);
  paint(blocked);
  assert.equal(blocked.isLight(), false);
});

test("the page runs it before anything is painted, and it has the ground of the light look", () => {
  const html = read("index.html");
  assert.match(html, /<script src="\/first-look\.js"><\/script>[\s\S]*<\/head>/);
  // A file of the page's own: Vite takes public/ along as it is, and the rules for the built page allow no script in the page itself.
  const { csp } = JSON.parse(read("src-tauri/tauri.conf.json")).app.security;
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)/);
  assert.match(read("bench.html"), /<script src="\/first-look\.js"><\/script>[\s\S]*<\/head>/, "the bench has it too");
  const light = /\n:root\.light \{([^}]*)\}/.exec(read("src/styles/base.css"))[1];
  assert.equal(/--bg:\s*(#\w+)/.exec(light)[1], /background = "(#\w+)"/.exec(read("public/first-look.js"))[1]);
});

test("the page follows the setting, and keeps it for the next first paint", () => {
  const [on, chosen] = [page("light"), settings()];
  paint(on);
  followTheme(chosen, on.root, on.localStorage);
  assert.equal(on.isLight(), true, "until the settings are read nothing moves");
  chosen.gives("dark");
  assert.deepEqual([on.isLight(), on.store.get("bob.theme")], [false, "dark"]);
  chosen.gives("light");
  assert.deepEqual([on.isLight(), on.store.get("bob.theme")], [true, "light"]);
});

test("settings that cannot be read, and a word that BOB does not know, give a dark page", () => {
  const [on, chosen] = [page("light"), settings()];
  paint(on);
  followTheme(chosen, on.root, on.localStorage);
  chosen.fails();
  // What was chosen is not known, so nothing is kept of it.
  assert.deepEqual([on.isLight(), on.store.get("bob.theme")], [false, "light"]);
  chosen.gives("light");
  chosen.gives("blue");
  assert.equal(on.isLight(), false);
});

test("where nothing can be kept the page follows all the same", () => {
  const [on, chosen] = [page(undefined, true), settings()];
  followTheme(chosen, on.root, on.localStorage);
  chosen.gives("light");
  assert.equal(on.isLight(), true);
});
