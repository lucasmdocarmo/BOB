import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { argsFor, askOnce, openSession, signIn } from "../claude.mjs";

const program = fileURLToPath(new URL("fake-claude.mjs", import.meta.url));

/** What every request takes, and what the stand-in wrote down about it. */
function setUp(t, fake = {}) {
  const folder = mkdtempSync(join(tmpdir(), "bob-test-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const env = { ...process.env, FAKE_LOG: join(folder, "log"), ...fake };
  const log = () => (existsSync(env.FAKE_LOG) ? readFileSync(env.FAKE_LOG, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : []);
  return {
    request: { program, env, model: "sonnet", timeoutMs: 10_000 },
    starts: () => log().filter((entry) => entry.args),
    messages: () => log().flatMap((entry) => entry.message ?? []),
  };
}

const LISTED = [
  "-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages", "--no-session-persistence",
  "--strict-mcp-config", "--disable-slash-commands", "--setting-sources", "", "--system-prompt-file", "/tmp/rules.txt",
  "--model", "haiku", "--effort", "low", "--tools", "",
];

test("no key or server setting reaches the program", async (t) => {
  const secrets = { ANTHROPIC_API_KEY: "x", ANTHROPIC_BASE_URL: "x", CLAUDE_CODE_OAUTH_TOKEN: "x", CLAUDECODE: "1" };
  const { request, starts } = setUp(t, { ...secrets, FAKE_AUTH: "{}" });
  await askOnce({ ...request, text: "Check this." });
  const session = openSession(request);
  await session.ask("Check this.");
  await session.close();
  await signIn(program, request.env);

  assert.equal(starts().length, 3);
  for (const { env } of starts()) {
    assert.deepEqual(env.filter((name) => name.startsWith("ANTHROPIC_") || name.startsWith("CLAUDE")), []);
    assert.ok(env.includes("PATH"));
  }
});

test("the arguments switch tools and the learner's own setup off", async (t) => {
  assert.deepEqual(argsFor({ model: "haiku", keepOpen: false, rulesFile: "/tmp/rules.txt" }), LISTED);
  assert.deepEqual(argsFor({ model: "haiku", keepOpen: true, rulesFile: "/tmp/rules.txt" }), [...LISTED, "--input-format", "stream-json"]);

  // They are what the program really gets.
  const { request, starts } = setUp(t);
  await askOnce({ ...request, text: "Check this." });
  const { args } = starts()[0];
  const rulesFile = args[args.indexOf("--system-prompt-file") + 1];
  assert.deepEqual(args, argsFor({ model: "sonnet", keepOpen: false, rulesFile }));
});

test("only a plan sign-in is accepted", async (t) => {
  const said = (value) => signIn(program, setUp(t, { FAKE_AUTH: typeof value === "string" ? value : JSON.stringify(value) }).request.env);
  const plan = { loggedIn: true, authMethod: "claude.ai", email: "learner@example.com", subscriptionType: "max" };
  assert.deepEqual(await said(plan), { ok: true, plan: "max" });

  const refused = [
    { ...plan, authMethod: "console" },
    { ...plan, authMethod: "api_key" },
    { ...plan, authMethod: "oauth_token" },
    { ...plan, subscriptionType: undefined },
    { ...plan, subscriptionType: null },
    { ...plan, loggedIn: false },
    "learner@example.com is signed in",
    "null",
    "",
  ];
  for (const status of refused) {
    const answer = await said(status);
    assert.equal(answer.ok, false, JSON.stringify(status));
    assert.ok(answer.reason.length > 10);
    assert.doesNotMatch(JSON.stringify(answer), /learner|example\.com/);
  }
  assert.equal((await signIn("/nowhere/claude", process.env)).ok, false);
});

test("a session kept open answers several messages from one program", async (t) => {
  const { request, starts, messages } = setUp(t);
  const session = openSession(request);
  const turns = [await session.ask("one"), await session.ask("two\nlines"), await session.ask("three")];
  await session.close();

  assert.equal(starts().length, 1);
  assert.deepEqual(messages(), ["one", "two\nlines", "three"]);
  for (const turn of turns) assert.deepEqual([turn.findings.length, turn.skipped, turn.error], [2, 0, null]);
  assert.throws(() => process.kill(starts()[0].pid, 0), { code: "ESRCH" });
});

test("a program that never answers is ended", async (t) => {
  const { request, starts } = setUp(t, { FAKE_ANSWER: "silent" });
  const turn = await askOnce({ ...request, text: "Check this.", timeoutMs: 300 });
  assert.equal(turn.error, "no answer in 0.3 seconds");
  assert.deepEqual([turn.firstMs, turn.findings], [null, []]);

  const before = starts().length; // the first may have been ended before it could write itself down
  const session = openSession({ ...request, timeoutMs: 300 });
  while (starts().length === before) await sleep(20);
  assert.equal((await session.ask("Check this.")).error, "no answer in 0.3 seconds");
  await session.close();
  for (const { pid } of starts()) assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
});

test("a program that stops without an answer says why", async (t) => {
  const { request } = setUp(t, { FAKE_ANSWER: "stop" });
  assert.match((await askOnce({ ...request, text: "Check this." })).error, /unknown option '--new-thing'/);

  const session = openSession(request);
  await session.ask("one");
  assert.match((await session.ask("two")).error, /unknown option/, "a message to a program that is gone does not hang");
  await session.close();

  assert.match((await askOnce({ ...request, program: "/nowhere/claude", text: "Check this." })).error, /would not start/);
});

test("nothing more is sent once usage credits pay", async (t) => {
  const { request, starts, messages } = setUp(t, { FAKE_ANSWER: "credits-at-3" });
  const session = openSession(request);
  const errors = [];
  for (const text of ["one", "two", "three", "four"]) errors.push((await session.ask(text)).error);
  await session.close();
  assert.deepEqual(errors.slice(0, 2), [null, null]);
  for (const error of errors.slice(2)) assert.match(error, /usage credits/);
  assert.deepEqual(messages(), ["one", "two", "three"]);
  assert.throws(() => process.kill(starts()[0].pid, 0), { code: "ESRCH" });

  // Said only after the answer, it still counts for that request.
  const late = setUp(t, { FAKE_ANSWER: "credits-late" });
  assert.match((await askOnce({ ...late.request, text: "Check this." })).error, /usage credits/);
});

test("the rules file is removed", async (t) => {
  for (const [fake, timeoutMs] of [["", 10_000], ["lump", 10_000], ["error", 10_000], ["stop", 10_000], ["silent", 1500]]) {
    const { request, starts } = setUp(t, { FAKE_ANSWER: fake });
    await askOnce({ ...request, text: "Check this.", timeoutMs });
    const session = openSession({ ...request, timeoutMs });
    await session.ask("Check this.");
    await session.close();

    assert.equal(starts().length, 2);
    for (const { args, rulesThere } of starts()) {
      const rulesFile = args[args.indexOf("--system-prompt-file") + 1];
      assert.ok(rulesThere, "it was there while the program ran");
      assert.ok(!existsSync(dirname(rulesFile)), `${fake || "an answer"} left ${rulesFile}`);
    }
  }
});
