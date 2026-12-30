# Facts for step 2

Checked on 2026-12-24 for the [plan of step 2](../../plans/2026-12-24-step-2-claude.md). "Owl" is the app in the `TAO` folder, read only. "Seen" means tried on this Mac. The real `claude` was not asked anything.

## What Anthropic's pages say

| Fact | Page |
|---|---|
| Print mode (`claude -p`), signed in with a plan, counts towards the plan's usual limits and uses no API credits. | support.claude.com, article 17154008 |
| **Fable in print mode can be paid with usage credits, without asking.** Which plans that concerns depends on plan and seat. | code.claude.com/docs/en/headless and /model-config |
| Usage credits are turned off under Settings > Usage (`https://claude.ai/settings/usage`). | article 12429409 |
| `--model` takes `sonnet`, `opus`, `haiku`, today Sonnet 5.6, Opus 5.6 and Haiku 5.5. All three take the efforts `low`, `medium`, `high`, `xhigh`, `max`; `medium` is their default. | /model-config |
| `claude auth status` prints JSON. `authMethod` is `none`, `claude.ai`, `oauth_token`, `api_key`, `api_key_helper` or `third_party`. It ends with 1 when signed out. | /cli-reference |
| `system/api_retry` says that the program sends a request again by itself. | /headless |
| A failed request ends with a `result` line whose `is_error` is true, even when its `subtype` is `success`. | /headless |
| Words for a limit: "You've hit your session limit", "... weekly limit", "... Opus limit". For the sign-in: "Not logged in · Please run /login", "Login expired · Please run /login". | /errors |
| Anthropic does not let developers route requests through plan credentials on behalf of their users. A person signing in to the unmodified program with their own plan is not prevented. | /legal-and-compliance |

**Not in the pages.** `loggedIn` and `subscriptionType` of `auth status`, the fields of `rate_limit_event`, `stop_reason` in `result`, and whether `--setting-sources ""` is allowed. The first two were read from version 2.1.332 for the speed trial (`trials/speed/claude.mjs`, `reader.mjs`). Owl uses the last two every day.

**One thing to watch.** The pages announce that `--bare` will become the default of print mode in a later version, without a date. It does not use the plan's sign-in. BOB would then be told "Not logged in": nothing would be billed, because BOB passes no key, but the connection would need a change.

## Who pays, in the program's own words

Read in the installed file (2.1.332) during the review of Task 1. The program was not started.

- The first line of an answer (`system`, `init`) carries `apiKeySource`: the name of a key, `apiKeyHelper`, `/login managed key` (a Console account), or `none`. A plan gives `none`, but so does a bearer token, so the check of the sign-in stays. BOB ends the program when it is anything but `none`.
- `auth status` prints `apiKeySource` too, only when a key is around.
- **A clean environment is not enough.** The program copies the `env` map of `~/.claude.json` and of managed settings into its own environment, whatever `--setting-sources` says. In print mode a key found there is used before the plan, without asking.
- After `max_tokens` the program asks for the rest in a second message. The first part stays.

## Seen on this Mac

- Plain threads are enough: 3 MB written to a program that answers meanwhile, a line read with a time limit, the program ended in 2 ms. Tokio is not needed, and `Cargo.lock` does not change.
- **After the program is ended its output can stay open.** A `sleep` that the stand-in had started still held it 2 seconds later. So the thread that reads is never waited for.
- SQLite 3.54 gives the learner's day: `date(?1, 'unixepoch', 'localtime')`.
- Excalidraw 0.18.1 has `scrollToContent` for "go to this piece".
- Claude Code is version 2.1.332, in `/opt/homebrew/bin`. A program started from the Finder has no such folder in its `PATH`.

## What Owl does

| Part | Where in Owl | In BOB |
|---|---|---|
| Finding and starting the program, its arguments, the clean environment | `crates/owl-core/src/claude_app.rs` | the same, with threads |
| Earlier turns as `<conversation_so_far>`, 20 messages | `claude_app.rs`, `tutor.rs` | the same |
| Languages and the five tones, with their wording | `tutor.rs:369` and `:409` | the same |
| The answer as it comes: `ai-delta` with a request's id | `src-tauri/src/lib.rs:1269`, `src/useChat.ts` | the same way, own names |
| The card "Claude" with numbered steps, the test, model and effort | `src/components/ConnectionsSettings.tsx`, `AiPicker.tsx` | the same, and the plan's name |
| One `<changes>` block with one JSON object on each line | `crates/owl-core/src/graph_talk.rs` | the same form; Owl carries it out at once with Undo, BOB shows it first |
| An API key, and the advice to use one at the limit | `claude_app.rs`, `ConnectionsSettings.tsx` | left out |
| Markdown with formulas (`react-markdown`, KaTeX) | `src/components/Markdown.tsx` | a small reader of BOB's own: no new packages |
