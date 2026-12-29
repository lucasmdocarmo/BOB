#!/usr/bin/env node
// A stand-in for the Claude Code program. It sends nothing anywhere. It writes what it was given to the file
// named by FAKE_LOG, one JSON object on each line, and plays the answer named by FAKE_ANSWER:
//   (none)              two findings, in pieces, the way the real program streams them
//   lump                the same two findings, only in the final message
//   error               an error that Claude reports itself
//   limit-at-8          findings, until the 8th message of the whole log meets the plan's limit, after one finding
//   credits-at-3        findings, but from the 3rd message of the whole log usage credits pay, which is said first
//   credits-late        findings, and only after them that usage credits pay
//   credits-after-N     the same, from the Nth message of the whole log on
//   busy                findings, after the request was sent again three times
//   stop                ends without an answer, as for an option it does not know
//   silent              never answers and never ends by itself
//   silent-sonnet-open  the same, but only for sonnet in a session kept open
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline";

const args = process.argv.slice(2);
const answer = process.env.FAKE_ANSWER ?? "";
const log = (entry) => appendFileSync(process.env.FAKE_LOG, `${JSON.stringify(entry)}\n`);
const print = (value) => process.stdout.write(`${JSON.stringify(value)}\n`);
const valueOf = (option) => args[args.indexOf(option) + 1];

const finding = (level, on, title, why) => ({ level, on, title, why, fix: "Change it.", hook: "Remember it.", state: "new" });
const FINDINGS = [
  finding("critical", ["p8", "c8"], "The redirect waits for a queue", "The user needs the link now."),
  finding("mistake", ["p10"], "One server holds every link", "There is no replica to take over."),
]
  .map((f) => JSON.stringify(f))
  .join("\n");

// The fields as version 2.1.332 of the real program sends them.
const CREDITS = {
  type: "rate_limit_event",
  rate_limit_info: { status: "rejected", rateLimitType: "five_hour", overageStatus: "allowed", isUsingOverage: true },
};

const rulesFile = args.includes("--system-prompt-file") ? valueOf("--system-prompt-file") : null;
log({ args, env: Object.keys(process.env), pid: process.pid, rulesThere: rulesFile !== null && existsSync(rulesFile) });

if (args[0] === "auth") {
  process.stdout.write(process.env.FAKE_AUTH ?? "");
  process.exit(process.env.FAKE_AUTH?.includes('"loggedIn":true') ? 0 : 1);
}

const open = args.includes("--input-format");
const silent = answer === "silent" || (answer === "silent-sonnet-open" && open && valueOf("--model") === "sonnet");
if (silent) setInterval(() => {}, 1000);

const messagesSoFar = () => readFileSync(process.env.FAKE_LOG, "utf8").split("\n").filter((l) => l.startsWith('{"message"')).length;

function reply(message) {
  log({ message });
  if (silent) return;
  if (answer === "stop") {
    process.stderr.write("error: unknown option '--new-thing'\n");
    process.exit(1);
  }
  print({ type: "system", subtype: "init", tools: [], apiKeySource: "none" });
  const limit = answer === "error" || (answer === "limit-at-8" && messagesSoFar() === 8);
  if (answer === "credits-at-3" && messagesSoFar() >= 3) print(CREDITS);
  if (answer === "busy") {
    for (const attempt of [1, 2, 3]) print({ type: "system", subtype: "api_retry", attempt, max_retries: 10, retry_delay_ms: 1, error_status: 529, error: "overloaded" });
  }
  if (answer !== "lump" && answer !== "error") {
    print({ type: "stream_event", event: { type: "message_start" } });
    for (const text of (limit ? `${FINDINGS.split("\n")[0]}\n` : FINDINGS).match(/[^]{1,20}/g)) {
      print({ type: "stream_event", event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } } });
    }
    print({ type: "stream_event", event: { type: "message_stop" } });
  }
  if (limit) {
    print({ type: "result", subtype: "success", is_error: true, result: "You've hit your limit" });
    return;
  }
  print({ type: "assistant", message: { role: "assistant", content: [{ type: "text", text: FINDINGS }] } });
  const result = { type: "result", subtype: "success", is_error: false, result: FINDINGS, usage: { input_tokens: 9, output_tokens: 90 } };
  // In one piece, so that the reader has both before anyone can act on the first.
  const from = Number(answer.match(/^credits-after-(\d+)$/)?.[1] ?? NaN);
  if (answer === "credits-late" || messagesSoFar() >= from) process.stdout.write(`${JSON.stringify(result)}\n${JSON.stringify(CREDITS)}\n`);
  else print(result);
}

if (open) {
  for await (const line of createInterface({ input: process.stdin })) reply(JSON.parse(line).message.content);
} else {
  let text = "";
  for await (const piece of process.stdin.setEncoding("utf8")) text += piece;
  reply(text);
}
