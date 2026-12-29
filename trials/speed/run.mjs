// The speed trial: how fast, and how sharp, is Claude on the learner's own plan? See README.md.
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { askOnce, findProgram, noAnswer, openSession, signIn } from "./claude.mjs";
import { DESIGNS, FLAWS, prompt } from "./design.mjs";
import { findingsList, flawsFound, summary } from "./score.mjs";

const COMBINATIONS = [
  { model: "sonnet", session: "new" },
  { model: "haiku", session: "new" },
  { model: "sonnet", session: "open" },
  { model: "haiku", session: "open" },
];
const PLANNED = COMBINATIONS.length * DESIGNS.length;

const seconds = (ms) => (ms === null ? "none" : `${(ms / 1000).toFixed(1)} s`);

function describe({ model, session, request, error, firstMs, lastMs, flaws, skipped, retries }) {
  const what = error ?? `first finding ${seconds(firstMs)}, last ${seconds(lastMs)}, ${flaws.length} of ${FLAWS.length} flaws, ${skipped} lines skipped`;
  const again = retries ? `, sent again by Claude Code: ${retries}` : "";
  return `${model}, ${session} session, ${request} of ${DESIGNS.length}: ${what}${again}`;
}

/** Sends the requests one after another and never repeats one. `save` gets all results so far after each. */
export async function runTrial({ program, env, print, save, timeoutMs = 90_000 }) {
  const results = [];
  const stopped = () => {
    print(`Stopped after ${results.length} of ${PLANNED} requests. The results so far are kept.`);
    return results;
  };
  for (const { model, session } of COMBINATIONS) {
    const options = { program, env, model, timeoutMs };
    const open = session === "open" ? openSession(options) : null;
    try {
      for (const [i, design] of DESIGNS.entries()) {
        if (open?.credits()) break; // said after the last answer
        const text = prompt(design);
        const turn = open ? await open.ask(text) : await askOnce({ ...options, text });
        const late = turn.error === noAnswer(timeoutMs);
        if (late && open && i === 0) turn.error = "did not answer";
        // An answer that was cut short may still have found the rest, so its flaws are not counted.
        const result = { model, session, request: i + 1, ...turn, late, flaws: turn.error ? [] : flawsFound(turn.findings, FLAWS) };
        results.push(result);
        save(results);
        print(describe(result));

        if (turn.error && !late) return stopped(); // Claude said it itself, so the next request would meet it too
        if (late && open) break; // that program was ended, and its session with it
      }
    } finally {
      await open?.close();
    }
    const credits = open?.credits();
    if (credits) {
      Object.assign(results.at(-1), { error: credits, flaws: [] });
      save(results);
      print(credits);
      return stopped();
    }
  }
  return results;
}

/** Writes both files anew after each request, so that a run broken off keeps what it has. */
function saveTo(folder) {
  const name = new Date().toLocaleString("sv-SE").replace(" ", "T").replaceAll(":", "-"); // 2026-12-31T23-59-59
  const file = join(folder, name);
  mkdirSync(folder, { recursive: true });
  return {
    file,
    save(results) {
      writeFileSync(`${file}.json`, `${JSON.stringify(results, null, 2)}\n`);
      writeFileSync(`${file}.md`, `# Speed trial, ${name}\n\n${results.length} of ${PLANNED} requests sent.\n\n${summary(results)}\n\n## What was counted\n\n${findingsList(results)}\n`);
    },
  };
}

async function main() {
  // Before anything else: without a person here, not even the sign-in is looked up.
  if (!process.stdin.isTTY) {
    console.error("This sends requests on your Claude plan, so it only runs when you start it yourself in a terminal.");
    return 2;
  }
  const program = findProgram(process.env);
  if (!program) {
    console.error("Claude Code was not found. Install it and sign in with your claude.ai plan.");
    return 1;
  }
  const { ok, reason, plan } = await signIn(program, process.env);
  if (!ok) {
    console.error(`${reason} Nothing was sent.`);
    return 1;
  }

  console.log(`Claude Code is signed in with your claude.ai plan: ${plan}.
This sends ${PLANNED} requests on that plan, one after another. They count towards its limits.
When a server is busy, Claude Code may send a request again by itself. The table shows how often it did, as far as it can tell.
Before you go on, open Settings > Usage in Claude:
- Note the usage shown there. Look again after the run.
- If usage credits are on, turn them off, so that the run stops at your plan's limit and costs nothing extra.`);
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await terminal.question('Type "yes" to start: ').catch(() => ""); // Ctrl+C or Ctrl+D
  terminal.close();
  if (answer.trim() !== "yes") {
    console.log("Nothing was sent.");
    return 0;
  }

  const { file, save } = saveTo(fileURLToPath(new URL("results", import.meta.url)));
  const results = await runTrial({ program, env: process.env, print: console.log, save });
  console.log(`\n${summary(results)}\n\nSaved as ${file}.json and .md. Now note the usage in Claude's settings again.
The count of flaws goes by words. Confirm it with the list of findings in the .md file.`);
  return 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main();
