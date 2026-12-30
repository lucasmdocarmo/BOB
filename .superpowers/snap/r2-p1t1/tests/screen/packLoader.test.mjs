import assert from "node:assert/strict";
import { test } from "node:test";
import { packLoader } from "../../src/catalogue/packLoader.ts";

const icon = (id) => ({ id, name: id, svg: "<svg/>" });
const [OLD, NEW] = [[icon("icon-aws-old")], [icon("icon-aws-new")]];

/** A loader whose readings are answered by hand, in any order. `now` is what it has set last. */
function byHand() {
  const asked = [];
  const seen = { now: null, times: 0 };
  const loader = packLoader(
    () => new Promise((gives, fails) => asked.push({ gives, fails })),
    (icons) => {
      seen.now = icons;
      seen.times += 1;
    },
  );
  return { ...loader, asked, seen };
}

/** Whether a promise has settled, once everything that waits for nothing has run. */
async function isOver(promise) {
  let over = false;
  void promise.then(() => (over = true));
  await new Promise((done) => setTimeout(done));
  return over;
}

test("with no reading on its way there is nothing to wait for", async () => {
  const { ready, asked } = byHand();
  assert.equal(await isOver(ready()), true);
  assert.equal(asked.length, 0, "and it reads nothing by itself");
});

test("ready waits for a reading that is on its way, and the icons are set by then", async () => {
  const { load, ready, asked, seen } = byHand();
  const loaded = load();
  let atReady = null;
  const waited = ready().then(() => (atReady = seen.now));
  assert.equal(await isOver(waited), false);
  asked[0].gives(NEW);
  await loaded;
  await waited;
  assert.equal(atReady, NEW);
  assert.equal(await isOver(ready()), true, "afterwards it waits no more");
});

test("ready waits for a reading that begins while it waits", async () => {
  const { load, ready, asked } = byHand();
  void load();
  const waited = ready();
  void load();
  asked[0].gives(OLD);
  assert.equal(await isOver(waited), false);
  asked[1].gives(NEW);
  assert.equal(await isOver(waited), true);
});

test("of two readings the newer answer stays, whichever arrives last", async () => {
  for (const order of [[0, 1], [1, 0]]) {
    const { load, asked, seen } = byHand();
    const both = [load(), load()];
    for (const n of order) {
      asked[n].gives([OLD, NEW][n]);
      await both[n];
    }
    assert.equal(seen.now, NEW, `answered in the order ${order.join(", ")}`);
  }
});

test("a reading that fails says why, leaves what was set, and lets the boards open", async () => {
  const { load, ready, asked, seen } = byHand();
  const first = load();
  asked[0].gives(OLD);
  await first;
  const second = load();
  const waited = ready();
  asked[1].fails("The library cannot be read.");
  await assert.rejects(second, (why) => why === "The library cannot be read.");
  await waited;
  assert.deepEqual([seen.now, seen.times], [OLD, 1]);

  // The next one works again.
  const third = load();
  asked[2].gives(NEW);
  await third;
  assert.equal(seen.now, NEW);
});

test("when the newer of two readings fails, the older one still counts", async () => {
  const { load, asked, seen } = byHand();
  const [first, second] = [load(), load()];
  asked[1].fails("no");
  await assert.rejects(second);
  asked[0].gives(OLD);
  await first;
  assert.equal(seen.now, OLD);
});

test("what fails before there is an answer to wait for is a failed reading too", async () => {
  const { load, ready } = packLoader(() => {
    throw new Error("no window");
  }, () => assert.fail("nothing was read"));
  await assert.rejects(load(), /no window/);
  await ready();
});

test("what the last reading failed with can be asked, and nothing after a good one", async () => {
  const { load, failure, asked } = byHand();
  assert.equal(failure(), null, "before any reading");
  const first = load();
  asked[0].fails("The library cannot be read.");
  await assert.rejects(first);
  assert.equal(failure(), "The library cannot be read.");
  const second = load();
  assert.equal(failure(), "The library cannot be read.", "until there is another answer");
  asked[1].gives(NEW);
  await second;
  assert.equal(failure(), null);
});

test("what failed follows the newest answer, as the icons do", async () => {
  // An older failure that arrives after a newer answer does not count.
  const late = byHand();
  const [first, second] = [late.load(), late.load()];
  late.asked[1].gives(NEW);
  await second;
  late.asked[0].fails("old");
  await assert.rejects(first);
  assert.equal(late.failure(), null);

  // Nor does an older answer take away what a newer reading failed with: the icons it gives are set all the same.
  const failed = byHand();
  const both = [failed.load(), failed.load()];
  failed.asked[1].fails("new");
  await assert.rejects(both[1]);
  failed.asked[0].gives(OLD);
  await both[0];
  assert.deepEqual([failed.seen.now, failed.failure()], [OLD, "new"]);

  // In the order they were asked for, the last one has the word.
  const order = byHand();
  const pair = [order.load(), order.load()];
  order.asked[0].fails("old");
  await assert.rejects(pair[0]);
  assert.equal(order.failure(), "old");
  order.asked[1].gives(NEW);
  await pair[1];
  assert.equal(order.failure(), null);
});
