import assert from "node:assert/strict";
import { test } from "node:test";
import { claudeStore, claudeWords, signInWords, testedWords } from "../../src/claude/status.ts";

const PLAN = { is: "plan", plan: "Max" };
const status = (more) => ({ program: "/opt/homebrew/bin/claude", sign_in: PLAN, credits: false, requests_today: 3, ...more });
const marks = (words) => words.steps.map((step) => (step.done ? "x" : "-")).join("");

test("before the first answer it looks for Claude", () => {
  const words = claudeWords(null);
  assert.deepEqual([words.ready, words.title, marks(words)], [false, "Looking for Claude...", "---"]);
  assert.deepEqual(words.steps.map((step) => step.text), ["Install Claude Code", "Sign in with your Claude plan", "Turn usage credits off"]);
});

test("each way that Claude is not ready has its title and its steps, and none says that credits are off", () => {
  const cases = [
    ["no program", status({ program: null, sign_in: null }), "Claude Code is not installed", "---", /\(step 1 in Settings\).*Check again in step 2/s],
    ["signed out", status({ sign_in: { is: "signed_out" } }), "Signed out of Claude Code", "x--", /\(step 2 in Settings\)/],
    ["not a plan", status({ sign_in: { is: "not_a_plan" } }), "Not a Claude plan", "x--", /Pro, Max or Team\..*nothing is billed beyond your plan\..*\(step 2 in Settings\)/s],
    ["a key beside", status({ sign_in: { is: "key_beside" } }), "Claude Code has an API key too", "x--", /Sign out and in again \(step 2 in Settings\).*remove it there/s],
    ["unknown", status({ sign_in: { is: "unknown" } }), "Sign-in not known", "x--", /Check again in step 2 in Settings/],
  ];
  for (const [name, now, title, done, help] of cases) {
    const words = claudeWords(now);
    assert.deepEqual([words.ready, words.title, marks(words)], [false, title, done], name);
    assert.match(words.help, help, name);
  }
});

test("a plan is ready, with its name", () => {
  for (const plan of ["Max", "Pro", "Team"]) {
    const words = claudeWords(status({ sign_in: { is: "plan", plan } }));
    assert.deepEqual([words.ready, words.title, marks(words)], [true, "In use", "xx-"]);
    assert.match(words.help, new RegExp(`Claude ${plan}\\b`));
  }
});

const CREDITS = "BOB stopped at once, because usage credits were paying. Turn usage credits off (step 3 in Settings), then press Try again in Settings.";
const KEY = "BOB stopped at once, because an API key was paying. Sign out and in again (step 2 in Settings), then press Try again in Settings.";
const UNSEEN =
  "BOB could not see who paid. Claude Code may have changed with an update, and BOB has to be adapted to it first. After an update of BOB, press Try again in Settings. Before that, BOB lets only one more question through.";

test("that the plan may not have paid goes before everything else, and says what paid", () => {
  for (const [sign_in, done] of [[PLAN, "xx-"], [{ is: "signed_out" }, "x--"], [{ is: "key_beside" }, "x--"]]) {
    for (const [paid_by, help] of [["credits", CREDITS], ["key", KEY], ["unseen", UNSEEN]]) {
      const words = claudeWords(status({ sign_in, credits: true, paid_by }));
      // The title has to be true for all three.
      assert.deepEqual([words.ready, words.title, marks(words), words.help], [false, "Your plan may not have paid", done, help]);
    }
  }
});

test("a mark without a cause reads as one of which BOB could not see who paid", () => {
  for (const more of [{}, { paid_by: null }, { paid_by: "something newer" }]) {
    assert.equal(claudeWords(status({ credits: true, ...more })).help, UNSEEN);
    assert.equal(signInWords(status({ credits: true, ...more })), "");
  }
});

const SIGN_IN = "Open Terminal, type `claude auth login` and sign in with your Claude account.";
const AGAIN = "Open Terminal and type `claude auth logout`. Then type `claude auth login` and sign in with your Claude account.";

test("step 2 names the commands that lead out of each way of not being signed in with a plan", () => {
  const of = (sign_in, more) => signInWords(status({ sign_in, ...more }));
  assert.equal(of({ is: "signed_out" }), SIGN_IN);
  assert.equal(of({ is: "not_a_plan" }), "Open Terminal, type `claude auth login` and sign in with the account that has your plan.");
  assert.equal(of({ is: "key_beside" }), AGAIN);
  assert.equal(of({ is: "unknown" }), SIGN_IN);
  assert.equal(signInWords(status({ program: null, sign_in: null })), SIGN_IN);
  assert.equal(signInWords(null), SIGN_IN);
  assert.equal(of(PLAN), "", "signed in: nothing to do");
  assert.equal(of(PLAN, { credits: true, paid_by: "key" }), AGAIN, "signing out takes the saved key away");
  assert.equal(of(PLAN, { credits: true, paid_by: "credits" }), "", "credits have nothing to do with the sign-in");
  assert.equal(of({ is: "signed_out" }, { credits: true, paid_by: "credits" }), SIGN_IN);
  for (const sign_in of [PLAN, { is: "signed_out" }, { is: "key_beside" }]) {
    assert.equal(of(sign_in, { credits: true, paid_by: "unseen" }), "", "no step in Terminal helps");
  }
  for (const is of ["signed_out", "not_a_plan", "key_beside", "unknown"]) {
    assert.doesNotMatch(claudeWords(status({ sign_in: { is } })).help + of({ is }), /\/log/, "no slash commands");
  }
});

/** The store, with every answer given by hand. `asked` is what was asked for, in order. */
function byHand() {
  const asked = [];
  const ask = (what) => new Promise((gives, fails) => asked.push({ what, gives, fails }));
  let time = 0;
  const store = claudeStore({ status: () => ask("status"), retry: () => ask("retry"), test: () => ask("test"), now: () => time });
  return { store, asked, names: () => asked.map((a) => a.what), later: (ms) => (time += ms) };
}

const settle = () => new Promise((done) => setTimeout(done));

test("two refreshes at once ask once, and the last status stays while a new one is fetched", async () => {
  const { store, asked, names } = byHand();
  let changes = 0;
  store.watch(() => changes++);
  const [one, two] = [store.refresh(), store.refresh()];
  assert.equal(store.looking(), true);
  assert.equal(store.get(), null);
  assert.deepEqual(names(), ["status"]);
  asked[0].gives(status());
  await Promise.all([one, two]);
  assert.equal(store.looking(), false);
  assert.equal(store.get().requests_today, 3);
  assert.ok(changes >= 2);
  void store.refresh();
  assert.deepEqual(names(), ["status", "status"]);
  assert.equal(store.get().requests_today, 3);
});

test("a status that cannot be had is said, and keeps the one before", async () => {
  const { store, asked } = byHand();
  const first = store.refresh();
  asked[0].fails("The library cannot be read.");
  await first;
  assert.deepEqual([store.get(), store.failure(), store.looking()], [null, "The library cannot be read.", false]);
  const second = store.refresh();
  asked[1].gives(status());
  await second;
  assert.equal(store.failure(), "");
  const third = store.refresh();
  asked[2].fails("No.");
  await third;
  assert.deepEqual([store.get().requests_today, store.failure()], [3, "No."]);
});

test("try again is its own question, and an older status that answers after it does not count", async () => {
  const { store, asked, names } = byHand();
  const looking = store.refresh();
  const retried = store.retry();
  assert.deepEqual(names(), ["status", "retry"]);
  asked[1].gives(status());
  await retried;
  asked[0].gives(status({ credits: true }));
  await looking;
  assert.equal(store.get().credits, false);
  assert.equal(store.looking(), false);
});

test("the window getting the focus asks while Claude is not ready, once every few seconds, and never when it is", async () => {
  const { store, asked, names, later } = byHand();
  const first = store.refresh();
  asked[0].gives(status({ sign_in: { is: "signed_out" } }));
  await first;
  later(1000);
  store.focused();
  assert.equal(names().length, 1, "too soon");
  later(5000);
  store.focused();
  store.focused();
  assert.equal(names().length, 2);
  asked[1].gives(status());
  await settle();
  later(60_000);
  store.focused();
  assert.equal(names().length, 2, "ready");
});

test("a test cannot be started twice, says what answered and how long, and reads the status after", async () => {
  const { store, asked, names } = byHand();
  const done = store.test();
  void store.test();
  assert.deepEqual(names(), ["test"]);
  assert.equal(store.tested().busy, true);
  asked[0].gives({ text: "Ready.", model: "claude-sonnet-5-6", checked_ms: 412, answered_ms: 4249, plan_confirmed: true });
  await done;
  const said = "Sonnet answered in 4.2 seconds. The sign-in check took 0.4 seconds.";
  assert.deepEqual(store.tested(), { busy: false, said, paid: "Claude Code confirmed that your plan paid for this.", failed: "" });
  assert.deepEqual(names(), ["test", "status"]);
});

test("a test says so when Claude Code did not tell who paid, and the next one takes the line away", async () => {
  const { store, asked } = byHand();
  const done = store.test();
  asked[0].gives({ text: "Ready.", model: null, checked_ms: 400, answered_ms: 4000, plan_confirmed: false });
  await done;
  assert.equal(store.tested().paid, "Claude Code did not say who paid. Check Settings > Usage on claude.ai.");
  void store.test();
  assert.deepEqual(store.tested(), { busy: true, said: "", paid: "", failed: "" });
});

test("a test that fails shows the sentence as it came, and reads the status again", async () => {
  const { store, asked, names } = byHand();
  const done = store.test();
  asked[0].fails("Claude is very busy right now. Try again in a moment.");
  await done;
  assert.deepEqual(store.tested(), { busy: false, said: "", paid: "", failed: "Claude is very busy right now. Try again in a moment." });
  assert.deepEqual(names(), ["test", "status"]);
});

test("a refresh after the question on its way was sent is followed by a fresh one, and by no more than one", async () => {
  const { store, asked, names } = byHand();
  const first = store.refresh();
  await settle();
  // Three questions of the chat that failed meanwhile: what is on its way was asked before them.
  const after = [store.refresh(), store.refresh(), store.refresh()];
  assert.equal(names().length, 1, "not beside it");
  asked[0].gives(status());
  await first;
  await settle();
  assert.equal(names().length, 2);
  asked[1].gives(status({ credits: true }));
  await Promise.all(after);
  await settle();
  assert.deepEqual([names().length, store.get().credits, store.looking()], [2, true, false]);
});

test("try again goes at once while a status is on its way, and only a second try again waits for the first", async () => {
  const { store, asked, names } = byHand();
  void store.refresh();
  await settle();
  const [one, two] = [store.retry(), store.retry()];
  assert.deepEqual(names(), ["status", "retry"]);
  asked[1].gives(status());
  await Promise.all([one, two]);
  void store.retry();
  assert.deepEqual(names(), ["status", "retry", "retry"]);
});

test("the status after a test does not overtake a try again, whose answer counts", async () => {
  const { store, asked, names } = byHand();
  const tried = store.test();
  const retried = store.retry();
  asked[0].fails("No.");
  await tried;
  await settle();
  assert.deepEqual(names(), ["test", "retry"]);
  asked[1].gives(status({ requests_today: 9 }));
  await retried;
  await settle();
  assert.equal(store.get().requests_today, 9);
  assert.deepEqual(names(), ["test", "retry", "status"]);
});

test("the model of a test is named as it can be told", () => {
  const tested = (model) => testedWords({ text: "", model, checked_ms: 1000, answered_ms: 12_000 });
  assert.equal(tested("claude-opus-5-6"), "Opus answered in 12.0 seconds. The sign-in check took 1.0 seconds.");
  assert.match(tested("claude-haiku-5-5-20261001"), /^Haiku answered/);
  assert.match(tested("something-else"), /^something-else answered/);
  assert.match(tested(null), /^Claude answered/);
});
