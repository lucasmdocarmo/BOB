import assert from "node:assert/strict";
import { test } from "node:test";
import { packWork } from "../../src/home/packWork.ts";

const AWS = { pack: { id: "aws", name: "AWS", icons: 722, added_at: 1 }, skipped: [] };

/** The work on the packs, with every answer given by hand. `asked` is what was asked for, in order. */
function byHand() {
  const asked = [];
  const ask = (what) => new Promise((gives, fails) => asked.push({ what, gives, fails }));
  const work = packWork({
    add: () => ask("add"),
    remove: (id) => ask(`remove ${id}`),
    page: (id) => ask(`page ${id}`),
    load: () => ask("load"),
  });
  const names = () => asked.map((a) => a.what);
  return { work, asked, names };
}

/** Once everything that waits for nothing has run. */
const settle = () => new Promise((done) => setTimeout(done));

test("from the press to the answer nothing else is started, however long the picker is open", async () => {
  const { work, names } = byHand();
  void work.add();
  assert.equal(work.state().busy, "add", "at once, before any answer");
  void work.add();
  void work.remove({ id: "aws", name: "AWS" });
  await settle();
  assert.deepEqual(names(), ["add"]);
});

test("when nothing was chosen, nothing is read and nothing is said", async () => {
  const { work, asked, names } = byHand();
  const done = work.add();
  asked[0].gives(null);
  await done;
  assert.deepEqual(names(), ["add"]);
  assert.deepEqual(work.state(), { busy: null, said: "", failed: "", changes: 0 });
});

test("after a pack is added the icons are read, and only then is it said and the list read anew", async () => {
  const { work, asked, names } = byHand();
  const done = work.add();
  asked[0].gives(AWS);
  await settle();
  assert.deepEqual(names(), ["add", "load"]);
  assert.deepEqual(work.state(), { busy: "add", said: "", failed: "", changes: 0 });
  asked[1].gives();
  await done;
  assert.deepEqual(work.state(), { busy: null, said: "AWS: 722 icons added.", failed: "", changes: 1 });
});

test("a pack is said to be added also when the icons cannot be read afterwards", async () => {
  const { work, asked } = byHand();
  const done = work.add();
  asked[0].gives(AWS);
  await settle();
  asked[1].fails("The library cannot be read.");
  await done;
  assert.deepEqual(work.state(), { busy: null, said: "AWS: 722 icons added.", failed: "", changes: 1 });
});

test("a refusal gives Rust's sentence, and the next try takes it away", async () => {
  const { work, asked } = byHand();
  const done = work.add();
  asked[0].fails("BOB does not know this pack.");
  await done;
  assert.deepEqual(work.state(), { busy: null, said: "", failed: "BOB does not know this pack.", changes: 1 });
  void work.add();
  assert.equal(work.state().failed, "");
});

test("a pack is removed, then the icons are read, and it is said", async () => {
  const { work, asked, names } = byHand();
  const done = work.remove({ id: "aws", name: "AWS" });
  assert.equal(work.state().busy, "remove");
  asked[0].gives(null);
  await settle();
  assert.deepEqual(names(), ["remove aws", "load"]);
  asked[1].gives();
  await done;
  assert.deepEqual(work.state(), { busy: null, said: "AWS removed.", failed: "", changes: 1 });
});

test("a page that does not open gives the sentence, also while a pack is read", async () => {
  const { work, asked } = byHand();
  void work.add();
  const done = work.openPage("aws");
  asked[1].fails("BOB could not open the page of this pack.");
  await done;
  assert.equal(work.state().failed, "BOB could not open the page of this pack.");
  assert.equal(work.state().busy, "add");
});

test("who listens is told, and what was said is forgotten when the last one has gone", async () => {
  const { work, asked } = byHand();
  let told = 0;
  const stop = work.subscribe(() => (told += 1));
  const done = work.add();
  asked[0].fails("no");
  await done;
  assert.ok(told >= 2, "at the press and at the answer");

  // React's strict mode stops and starts again at once: that is not leaving.
  stop();
  const again = work.subscribe(() => {});
  await settle();
  assert.equal(work.state().failed, "no");

  again();
  await settle();
  assert.equal(work.state().failed, "");
});

test("an answer that comes while nobody listens is kept for who comes next", async () => {
  const { work, asked } = byHand();
  const stop = work.subscribe(() => {});
  const done = work.add();
  stop();
  await settle();
  assert.equal(work.state().busy, "add", "leaving does not end the work");
  asked[0].gives(AWS);
  await settle();
  asked[1].gives();
  await done;
  assert.equal(work.state().said, "AWS: 722 icons added.");
});

test("a page that did not open is forgotten on leaving, also while a pack is read", async () => {
  const { work, asked } = byHand();
  const stop = work.subscribe(() => {});
  void work.add();
  const done = work.openPage("aws");
  asked[1].fails("BOB could not open the page of this pack.");
  await done;
  stop();
  await settle();
  assert.equal(work.state().failed, "");
  assert.equal(work.state().busy, "add");
});
