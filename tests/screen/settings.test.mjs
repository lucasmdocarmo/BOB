import assert from "node:assert/strict";
import { test } from "node:test";
import { keyFor } from "../../src/pieces/keys.ts";
import { SHORTCUTS } from "../../src/settings/shortcuts.ts";
import { openSettings, settingsStore, settingsWindow } from "../../src/settings/store.ts";

const SETTINGS = { model: "sonnet", language: "en" };
const settle = () => new Promise((done) => setTimeout(done));

function byHand() {
  const asked = [];
  const ask = (what) => new Promise((gives, fails) => asked.push({ what, gives, fails }));
  const store = settingsStore({ load: () => ask("load"), change: (key, value) => ask(`${key}=${value}`) });
  return { store, asked, names: () => asked.map((a) => a.what) };
}

test("the settings are read when somebody first watches them, and once", async () => {
  const { store, asked, names } = byHand();
  assert.equal(store.get(), null);
  let told = 0;
  store.watch(() => told++);
  store.watch(() => {});
  await settle();
  assert.deepEqual(names(), ["load"]);
  asked[0].gives(SETTINGS);
  await settle();
  assert.equal(store.get(), SETTINGS);
  assert.equal(told, 1);
});

test("settings that cannot be read say why, and are tried again for the next who watches", async () => {
  const { store, asked, names } = byHand();
  const off = store.watch(() => {});
  await settle();
  asked[0].fails("The library cannot be read.");
  await settle();
  assert.equal(store.failure(), "The library cannot be read.");
  off();
  store.watch(() => {});
  await settle();
  assert.deepEqual(names(), ["load", "load"]);
  asked[1].gives(SETTINGS);
  await settle();
  assert.equal(store.failure(), "");
});

test("settings can be read once more, and who watches sees why they could not be, and then that they could", async () => {
  const { store, asked, names } = byHand();
  const seen = [];
  store.watch(() => seen.push(store.failure()));
  await settle();
  asked[0].fails("The library cannot be read.");
  await settle();
  store.load();
  store.load();
  await settle();
  assert.deepEqual(names(), ["load", "load"], "once, however often it is pressed");
  asked[1].gives(SETTINGS);
  await settle();
  assert.deepEqual(seen, ["The library cannot be read.", ""]);
});

test("a change that fails leaves the old value and passes the sentence on", async () => {
  const { store, asked } = byHand();
  store.watch(() => {});
  await settle();
  asked[0].gives(SETTINGS);
  await settle();
  const change = store.change("model", "opus");
  await settle();
  asked[1].fails("BOB has no such setting.");
  await assert.rejects(change, (why) => why === "BOB has no such setting.");
  assert.equal(store.get(), SETTINGS);
  // The next one is not held up by it.
  const next = store.change("language", "pt");
  await settle();
  asked[2].gives({ ...SETTINGS, language: "pt" });
  await next;
  assert.equal(store.get().language, "pt");
});

test("changes go one after the other, so that an older answer never comes last", async () => {
  const { store, asked, names } = byHand();
  void store.change("model", "opus");
  void store.change("language", "pt");
  await settle();
  assert.deepEqual(names(), ["model=opus"]);
  asked[0].gives({ ...SETTINGS, model: "opus" });
  await settle();
  assert.deepEqual(names(), ["model=opus", "language=pt"]);
});

test("a second opening only changes the section", () => {
  let told = 0;
  const off = settingsWindow.watch(() => told++);
  assert.equal(settingsWindow.get(), null);
  openSettings();
  assert.equal(settingsWindow.get(), "claude");
  openSettings("shortcuts");
  openSettings();
  assert.equal(settingsWindow.get(), "shortcuts", "without a section the one that shows stays");
  settingsWindow.close();
  assert.equal(settingsWindow.get(), null);
  openSettings("general");
  assert.equal(settingsWindow.get(), "general");
  settingsWindow.close();
  off();
  assert.equal(told, 5);
});

/** A row's keys as the events that keyFor is asked about. Keys with words between them are not of the drawing. */
function eventsOf(keys) {
  return keys.split("  ").flatMap((one) => {
    const meta = one.includes("⌘");
    const shift = one.includes("⇧");
    const alt = one.includes("⌥");
    const name = one.replace(/[⌘⇧⌥]/g, "");
    const named = { "←": "ArrowLeft", "→": "ArrowRight", "↑": "ArrowUp", "↓": "ArrowDown", Delete: "Delete", Backspace: "Backspace", Enter: "Enter" }[name];
    if (!named && name.length !== 1) return [];
    const key = named ?? (shift ? name : name.toLowerCase());
    const code = named ?? (/[a-z]/i.test(name) ? `Key${name.toUpperCase()}` : /\d/.test(name) ? `Digit${name}` : name);
    return [{ key, code, meta, shift, alt }];
  });
}

const SAYS = { wrap: /group around/, cut: /^Cut/, rename: /Rename/, erase: /Delete/, left: /left/i, right: /right/i, top: /top/i, bottom: /bottom/i, across: /across/, down: /down/ };

test("every key in the list that BOB itself takes does what is written, and none of the others is blocked", () => {
  const found = new Set();
  for (const { does, keys } of SHORTCUTS) {
    if (does.startsWith("In the chat")) continue;
    for (const event of eventsOf(keys)) {
      const gets = keyFor(event, { bob: true, one: "piece", typing: false });
      if (gets === null) continue;
      const what = typeof gets === "string" ? gets : gets.align;
      assert.notEqual(what, "stop", `${keys} is listed, and BOB blocks it`);
      found.add(what);
      // Option+H and Option+V line up centres.
      assert.match(does, SAYS[what], `${keys}: ${does}`);
    }
  }
  assert.deepEqual([...found].sort(), Object.keys(SAYS).sort(), "every key of BOB's own is listed");
});

test("no key is listed twice", () => {
  const all = SHORTCUTS.filter((row) => !row.does.startsWith("In the chat")).flatMap((row) => row.keys.split("  "));
  assert.deepEqual(all, [...new Set(all)]);
});
