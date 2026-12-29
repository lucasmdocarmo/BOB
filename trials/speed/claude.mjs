// The connection to the installed Claude Code program, the way Owl does it: the learner's own plan answers,
// with nothing of their own setup loaded and every tool switched off.
import { execFile, spawn } from "node:child_process";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { RULES } from "./design.mjs";
import { createReader } from "./reader.mjs";

/** The environment without anything that points the program at a key, another account or another server. */
export function childEnv(env) {
  return Object.fromEntries(Object.entries(env).filter(([name]) => !name.startsWith("ANTHROPIC_") && !name.startsWith("CLAUDE")));
}

export function argsFor({ model, keepOpen, rulesFile }) {
  return [
    ...["-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages"],
    ...["--no-session-persistence", "--strict-mcp-config", "--disable-slash-commands"],
    ...["--setting-sources", "", "--system-prompt-file", rulesFile],
    ...["--model", model, "--effort", "low", "--tools", ""],
    ...(keepOpen ? ["--input-format", "stream-json"] : []),
  ];
}

/** The program that typing "claude" would start, or else one in the folders where it usually lives. */
export function findProgram(env) {
  const home = env.HOME ?? homedir();
  const usual = ["/opt/homebrew/bin", "/usr/local/bin", join(home, ".local/bin"), join(home, ".claude/local"), join(home, ".npm-global/bin")];
  const folders = [...(env.PATH ?? "").split(delimiter).filter(Boolean), ...usual];
  return folders.map((folder) => join(folder, "claude")).find((file) => statSync(file, { throwIfNoEntry: false })?.isFile()) ?? null;
}

/** Whether a claude.ai plan answers. The command answers on this computer; the email address in it is dropped here. */
export async function signIn(program, env) {
  const output = await new Promise((resolve) => {
    // It ends with an error code when signed out, and still says so on its output.
    const options = { cwd: tmpdir(), env: childEnv(env), timeout: 20_000 };
    execFile(program, ["auth", "status"], options, (_error, stdout) => resolve(stdout));
  });
  const refuse = (reason) => ({ ok: false, reason });
  let status;
  try {
    status = JSON.parse(output);
  } catch {
    return refuse("Claude Code did not say how it is signed in.");
  }
  if (status?.loggedIn !== true) return refuse("Claude Code is signed out. Open it and sign in with your claude.ai plan.");
  if (status.authMethod !== "claude.ai") return refuse("Claude Code is not signed in with a claude.ai plan. A Console account or an API key is not used here.");
  if (typeof status.subscriptionType !== "string" || !status.subscriptionType) return refuse("Claude Code names no plan for this sign-in.");
  return { ok: true, plan: status.subscriptionType };
}

export const noAnswer = (timeoutMs) => `no answer in ${timeoutMs / 1000} seconds`;

const now = () => performance.now();

/** Starts the program in a new folder of its own, which holds the rules file and goes away with it. */
function startProgram({ program, env, model, timeoutMs, keepOpen }) {
  const folder = mkdtempSync(join(tmpdir(), "bob-speed-"));
  const rulesFile = join(folder, "rules.txt");
  writeFileSync(rulesFile, RULES);

  const started = now();
  const child = spawn(program, argsFor({ model, keepOpen, rulesFile }), { cwd: folder, env: childEnv(env) });
  const reader = createReader({ now, start: started });
  child.stdout.on("data", reader.feed);
  let complaints = "";
  child.stderr.setEncoding("utf8").on("data", (text) => (complaints += text));
  child.stdin.on("error", () => {}); // it stopped before it read everything; "close" says why

  let stopped = null; // why nothing more will come
  const stop = (reason) => reader.fail((stopped ??= reason));
  child.on("error", (error) => stop(`it would not start (${error.code})`));
  child.on("close", (code, signal) => {
    const last = complaints.trim().split("\n").at(-1) || "it stopped without an answer";
    stop(`${last} (${signal ?? `exit code ${code}`})`);
  });
  const gone = new Promise((resolve) => child.on("exit", resolve).on("error", resolve));

  return {
    started,
    async ask(text, from) {
      reader.next(from);
      const over = stopped ?? reader.credits;
      if (over) reader.fail(over);
      else if (keepOpen) child.stdin.write(`${JSON.stringify({ type: "user", message: { role: "user", content: text }, parent_tool_use_id: null })}\n`);
      else child.stdin.end(text); // closing the pipe says that the prompt is complete
      const timer = setTimeout(() => reader.fail(noAnswer(timeoutMs)), timeoutMs);
      const turn = await reader.turn;
      clearTimeout(timer);
      if (turn.error) child.kill("SIGKILL"); // whatever went wrong, it does no more work
      return turn;
    },
    credits: () => reader.credits,
    async close() {
      child.stdin.end();
      const timer = setTimeout(() => child.kill("SIGKILL"), 5000);
      await gone;
      clearTimeout(timer);
      rmSync(folder, { recursive: true, force: true });
    },
  };
}

/** One request, one run of the program. The clock runs from starting it. */
export async function askOnce({ text, ...options }) {
  const run = startProgram({ ...options, keepOpen: false });
  const turn = await run.ask(text, run.started);
  await run.close();
  turn.error ??= run.credits(); // it may say so after the answer
  return turn;
}

/** One run of the program for several requests. The clock of each runs from writing the message. */
export function openSession(options) {
  const run = startProgram({ ...options, keepOpen: true });
  return { ask: (text) => run.ask(text, now()), credits: run.credits, close: run.close };
}
