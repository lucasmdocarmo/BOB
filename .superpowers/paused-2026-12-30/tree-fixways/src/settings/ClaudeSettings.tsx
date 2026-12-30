// Settings, Claude: whether it is ready, the three steps, a test, and which model answers. In the form of Owl's card.
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { claude, claudeWords, signInWords } from "../claude/status.ts";
import { call, errorText } from "../api/tauri.ts";
import type { Choice, Settings } from "../api/types.ts";

/** One numbered step of setting Claude up. A step that is done says so in place of its number. */
function Step({ n, step, children }: { n: number; step: { done: boolean; text: string }; children: ReactNode }): ReactNode {
  return (
    <li className={step.done ? "done" : ""}>
      <span className="step-n" aria-hidden="true">
        {step.done ? (
          <svg viewBox="0 0 16 16" width="12" height="12">
            <path d="M3 8.5l3.2 3.2L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
          </svg>
        ) : (
          n
        )}
      </span>
      <div>
        <strong>
          {step.text}
          {step.done && <span className="unseen">: done</span>}
        </strong>
        {children}
      </div>
    </li>
  );
}

function Picker({ name, value, options, onPick }: { name: string; value: string; options: Choice[]; onPick: (id: string) => void }): ReactNode {
  return (
    <label>
      {name}
      <select className="field" value={value} onChange={(e) => onPick(e.target.value)}>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ClaudeSettings({ chosen, change }: { chosen: Settings | null; change: (key: string, value: string) => void }): ReactNode {
  const status = useSyncExternalStore(claude.watch, claude.get);
  const looking = useSyncExternalStore(claude.watch, claude.looking);
  const unknown = useSyncExternalStore(claude.watch, claude.failure);
  const tested = useSyncExternalStore(claude.watch, claude.tested);
  const [pageFailed, setPageFailed] = useState("");
  const words = claudeWords(status);
  const [install, signIn, credits] = words.steps as [Words, Words, Words];
  const toDo = signInWords(status);

  const open = (page: "install" | "usage") =>
    void call("open_claude_page", { page }).then(
      () => setPageFailed(""),
      (e: unknown) => setPageFailed(errorText(e)),
    );
  // Not disabled while it looks: a disabled button would drop the focus, and one that is asked meanwhile follows the one under way.
  const again = (
    <button type="button" className="btn" onClick={() => void claude.refresh()}>
      Check again
    </button>
  );
  const problems = [...new Set([unknown, pageFailed])].filter(Boolean);

  return (
    <>
      <section className={"ai-card" + (words.ready ? " on" : "")} aria-label="Claude">
        <header>
          <span className="ai-badge" aria-hidden="true">
            C
          </span>
          <div>
            <h3>Claude</h3>
            <p className="soft">By Anthropic. BOB asks through your Claude plan, with the Claude Code program.</p>
          </div>
        </header>
        <div className="standing" role="status">
          <strong className={words.ready ? "ai-inuse" : status ? "ai-wrong" : ""}>{status || !unknown ? words.title : "BOB could not look for Claude"}</strong>
          {words.help && <p>{words.help}</p>}
          {looking && status && <p className="soft">Looking for Claude...</p>}
        </div>
        {status?.credits && (
          <button type="button" className="btn main" onClick={(e) => e.detail <= 1 && void claude.retry()}>
            Try again
          </button>
        )}
        {problems.map((why) => (
          <p className="error" role="alert" key={why}>
            {why}
          </p>
        ))}
        <ol className="steps">
          <Step n={1} step={install}>
            {status?.program && <p className="soft">Found at {status.program}</p>}
            {status?.program === null && (
              <p className="with-address">
                <button type="button" className="btn" onClick={() => open("install")}>
                  Open the page
                </button>
                <span className="soft">claude.com/claude-code</span>
              </p>
            )}
          </Step>
          <Step n={2} step={signIn}>
            {/* Every second part stood between backquotes: a command. */}
            {toDo && <p className="soft">{toDo.split("`").map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part))}</p>}
            <p>{again}</p>
          </Step>
          <Step n={3} step={credits}>
            <p className="soft">With usage credits off, nothing is billed beyond your plan. BOB cannot see this setting.</p>
            <p className="with-address">
              <button type="button" className="btn" onClick={() => open("usage")}>
                Open Claude's usage page
              </button>
              <span className="soft">claude.ai/settings/usage</span>
            </p>
          </Step>
        </ol>
      </section>

      <section>
        <h3>Test the connection</h3>
        <p className="soft">This sends one short question. It counts toward your plan's limit.</p>
        <p>
          {/* Not disabled while it waits, or the focus would be lost: a second press does nothing. */}
          <button type="button" className="btn" aria-disabled={tested.busy} disabled={!words.ready && !tested.busy} onClick={() => void claude.test()}>
            {tested.busy ? "Waiting for Claude..." : "Test the connection"}
          </button>
        </p>
        <div role="status">
          {tested.said && <p>{tested.said}</p>}
          {tested.paid && <p>{tested.paid}</p>}
        </div>
        {tested.failed && (
          <p className="error" role="alert">
            {tested.failed}
          </p>
        )}
      </section>

      <section>
        <h3>Model and effort</h3>
        <p className="soft">More effort is slower and uses more of your plan.</p>
        {chosen && (
          <div className="pickers">
            <Picker name="Model" value={chosen.model} options={chosen.models} onPick={(id) => change("model", id)} />
            <Picker name="Effort" value={chosen.effort} options={chosen.efforts} onPick={(id) => change("effort", id)} />
          </div>
        )}
        {status && <p>Requests today: {status.requests_today}</p>}
      </section>
    </>
  );
}

type Words = { done: boolean; text: string };
