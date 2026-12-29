import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { findProgram } from "../claude.mjs";
import { DESIGNS, prompt } from "../design.mjs";
import { runTrial } from "../run.mjs";

const program = fileURLToPath(new URL("fake-claude.mjs", import.meta.url));
const runFile = fileURLToPath(new URL("../run.mjs", import.meta.url));

function setUp(t, answer = "") {
  const folder = mkdtempSync(join(tmpdir(), "bob-test-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const env = { ...process.env, FAKE_LOG: join(folder, "log"), FAKE_ANSWER: answer };
  const log = () => (existsSync(env.FAKE_LOG) ? readFileSync(env.FAKE_LOG, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : []);
  const saved = [];
  const printed = [];
  const save = (results) => saved.push(structuredClone(results));
  return {
    folder,
    env,
    saved,
    printed,
    trial: { program, env, print: (line) => printed.push(line), save },
    models: () => log().filter((entry) => entry.args).map(({ args }) => `${args[args.indexOf("--model") + 1]} ${args.includes("--input-format") ? "open" : "new"}`),
    messages: () => log().flatMap((entry) => entry.message ?? []),
  };
}

const five = (value) => Array(5).fill(value);
const kind = (result) => `${result.model} ${result.session}`;

test("twenty requests, never more", async (t) => {
  const { trial, models, messages, saved, printed } = setUp(t);
  const results = await runTrial(trial);

  assert.equal(messages().length, 20);
  assert.deepEqual(messages(), [1, 2, 3, 4].flatMap(() => DESIGNS.map(prompt)));
  assert.deepEqual(models(), [...five("sonnet new"), ...five("haiku new"), "sonnet open", "haiku open"]);
  assert.deepEqual(results.map(kind), ["sonnet new", "haiku new", "sonnet open", "haiku open"].flatMap(five));
  assert.ok(results.every((r) => r.error === null && r.firstMs > 0 && r.lastMs >= r.firstMs));
  assert.deepEqual(results[0].flaws, ["queue-on-redirect", "single-database"]);
  assert.match(results[0].text, /^\{"level":"critical"/, "the answer is kept as it came");
  assert.deepEqual(saved.at(-1), results);
  assert.equal(printed.length, 20);
});

test("a limit halfway stops the run and keeps what there is", async (t) => {
  const { trial, messages, saved, printed } = setUp(t, "limit-at-8");
  const results = await runTrial(trial);

  assert.equal(messages().length, 8);
  assert.equal(results.length, 8);
  assert.deepEqual(saved.at(-1), results);
  assert.deepEqual(results.map((r) => r.error), [...Array(7).fill(null), "You've hit your limit"]);
  assert.match(printed.at(-1), /stopped.*8 of 20/i);
  assert.deepEqual([results[7].findings.length, results[7].flaws], [1, []], "an answer cut short finds no flaws");
});

test("usage credits stop the run", async (t) => {
  const { trial, messages, printed } = setUp(t, "credits-at-3");
  const results = await runTrial(trial);
  assert.equal(messages().length, 3);
  assert.deepEqual(results.map((r) => /usage credits/.test(r.error)), [false, false, true]);
  assert.match(printed.at(-1), /stopped.*3 of 20/i);
});

test("usage credits told only after an answer of an open session stop the run too", async (t) => {
  for (const last of [13, 15]) { // in the middle of an open session, and at its end
    const { trial, messages, saved, printed } = setUp(t, `credits-after-${last}`);
    const results = await runTrial(trial);
    assert.equal(messages().length, last, "nothing is sent after it");
    assert.equal(results.length, last, "and nothing is counted that was not sent");
    assert.deepEqual(results.map((r) => /usage credits/.test(r.error)), [...Array(last - 1).fill(false), true]);
    assert.deepEqual(saved.at(-1), results);
    assert.match(printed.at(-1), new RegExp(`stopped.*${last} of 20`, "i"));
  }
});

test("requests that Claude Code sent again by itself are told", async (t) => {
  const { trial, printed } = setUp(t, "busy");
  const results = await runTrial(trial);
  assert.deepEqual(results.map((r) => r.retries), Array(20).fill(3));
  for (const line of printed) assert.match(line, /sent again by Claude Code: 3$/);
});

test("an open session that does not answer is skipped", async (t) => {
  const { trial, models, messages } = setUp(t, "silent-sonnet-open");
  const results = await runTrial({ ...trial, timeoutMs: 1500 });

  assert.equal(messages().length, 16);
  assert.deepEqual(models().slice(-2), ["sonnet open", "haiku open"]);
  assert.deepEqual(results.slice(10).map(kind), ["sonnet open", ...five("haiku open")]);
  assert.deepEqual(results.slice(10).map((r) => r.error), ["did not answer", ...five(null)]);
  assert.deepEqual(results.slice(10).map((r) => r.late), [true, ...five(false)]);
});

test("a new session that does not answer in time is recorded and the run goes on", async (t) => {
  const { trial, messages } = setUp(t, "silent");
  const results = await runTrial({ ...trial, timeoutMs: 700 });
  assert.equal(results.length, 12);
  assert.deepEqual(results.map((r) => r.error), [...Array(10).fill("no answer in 0.7 seconds"), "did not answer", "did not answer"]);
  assert.ok(messages().length <= 12);
});

test("it refuses without a person at the keyboard", (t) => {
  const { folder, env, models } = setUp(t);
  // The stand-in comes first on the PATH, so that no mistake here can start the real program.
  symlinkSync(program, join(folder, "claude"));
  const guarded = { ...env, PATH: [folder, env.PATH].join(delimiter), FAKE_AUTH: '{"loggedIn":true,"authMethod":"claude.ai","subscriptionType":"max"}' };
  assert.equal(findProgram(guarded), join(folder, "claude"));

  const { status, stdout, stderr } = spawnSync(process.execPath, [runFile], { env: guarded, input: "yes\n", encoding: "utf8" });
  assert.equal(status, 2);
  assert.match(stdout + stderr, /terminal/);
  assert.deepEqual(models(), [], "nothing was started, so nothing was sent");
});
