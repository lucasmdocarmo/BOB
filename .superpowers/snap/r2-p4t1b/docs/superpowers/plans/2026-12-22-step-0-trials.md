# Step 0 Trials Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two small throwaway programs that answer two questions before BOB is built: is Claude on the learner's plan fast and sharp enough for continuous checking, and can Excalidraw carry pieces, nested groups and hover windows?

**Architecture:** Two independent folders. `trials/speed` is a dependency-free Node program that sends 20 requests through the installed Claude Code program and writes a table. `trials/canvas` is a Vite and React page around Excalidraw, with the logic in small pure modules, shown in a browser, in a bare Tauri window and on the iPad.

**Tech Stack:** Node 22, `node --test`; Vite 8, React 19, TypeScript 7, `@excalidraw/excalidraw` 0.18.1, Tauri 2.

**Spec:** `docs/superpowers/specs/2026-12-22-system-design-trainer-design.md`, section 15 step 0, with sections 8, 9 and 11 for the rules the trials imitate.

## Global Constraints

- **No git command of any kind.** Where a plan would commit, append one line to `.claude/progress.log` instead: date, what changed, how it was checked.
- **Never run the real `claude` program.** Every automated test uses the stand-in. Only the learner runs the real speed test.
- **No API key, no Claude API address, no credits.** `ANTHROPIC_*` and `CLAUDE*` variables never reach the program.
- **The Owl project (`/Users/lucasmariano/Documents/TAO`) is read-only.** Copy from it; write nothing in it, caches included.
- **Install nothing outside this repo.** `npm install` inside `trials/canvas` is fine. No global packages, no toolchains.
- `@excalidraw/excalidraw` is pinned exactly to `0.18.1`.
- No emojis in screens, output or code.
- Everything under `trials/` is throwaway. No abstractions for later.

## Review Focus

1. **Claude answers in one lump, with no word-by-word events:** the findings are still read, from the final message. (Task 1)
2. **A finding's line arrives cut into pieces, in the middle of a letter:** it is read once, whole. (Task 1)
3. **The plan's limit is reached halfway:** the run stops, says so, and keeps the results it has. (Task 1)
4. **Signed in with a Console account or an API key:** the run refuses before sending anything. (Task 1)
5. **Pressing a piece that sits inside a group:** only the piece moves, never its group. (Task 2)

---

### Task 1: The speed trial

**Files:**
- Create: `trials/speed/design.mjs`, `reader.mjs`, `claude.mjs`, `score.mjs`, `run.mjs`, `README.md`
- Test: `trials/speed/test/reader.test.mjs`, `claude.test.mjs`, `score.test.mjs`, `run.test.mjs`, and the stand-in `trials/speed/test/fake-claude.mjs`

**Interfaces:**
- `design.mjs`: `RULES: string`, `DESIGNS: string[]` (5), `FLAWS: { id: string, on: string[], words: RegExp }[]` (3), `prompt(design: string): string`
- `reader.mjs`: `createReader({ now: () => number, start: number })` returns `{ feed(chunk: Buffer): void, turn: Promise<Turn> , next(start: number): void }`, where `Turn = { firstMs: number | null, lastMs: number | null, totalMs: number, findings: Finding[], skipped: number, error: string | null, usage: object | null, text: string, retries: number }`. `next` starts a new turn for a session kept open and replaces `turn`.
- `claude.mjs`: `childEnv(env): object`, `argsFor({ model, keepOpen, rulesFile }): string[]`, `findProgram(env): string | null`, `signIn(program, env): Promise<{ ok: boolean, reason?: string, plan?: string }>`, `askOnce({ program, env, model, text, timeoutMs }): Promise<Turn>`, `openSession({ program, env, model, timeoutMs }): { ask(text): Promise<Turn>, close(): Promise<void> }`
- `score.mjs`: `flawsFound(findings, FLAWS): string[]`, `median(numbers): number | null`, `summary(results): string` (a Markdown table)
- `run.mjs`: `runTrial({ program, env, print, save }): Promise<Result[]>`, and the command line around it

**Values:**

- Four combinations, in this order, five requests each: `sonnet` new, `haiku` new, `sonnet` open, `haiku` open. Effort `low`. Timeout 90 seconds for each request. No retries. **Never more than 20 requests.**
- Arguments, as Owl uses them (`crates/owl-core/src/claude_app.rs:179`): `-p --output-format stream-json --verbose --include-partial-messages --no-session-persistence --strict-mcp-config --disable-slash-commands --setting-sources "" --system-prompt-file <file> --model <model> --effort low --tools ""`. Kept open adds `--input-format stream-json`.
- A message to a session kept open is one line: `{"type":"user","message":{"role":"user","content":"<text>"},"parent_tool_use_id":null}`. This shape is documented for the Agent SDK, not for the command line, so an open session that does not answer its first message within the timeout is recorded as "did not answer" and its other four requests are not sent.
- **Credits.** When Claude Code reports that usage credits are paying (`rate_limit_event`), the run stops. Its own repeats (`api_retry`) are counted and shown, and those requests are left out of the times.
- **Errors.** An error that Claude reports itself (a limit, signed out, an unknown option) stops the whole run, because the next request would meet it too. A timeout in a new session is recorded and the run goes on.
- Clocks: `firstMs` runs from starting the program (new) or writing the message (open) to the end of the first whole finding line. In an open session the first message is reported apart from the later four, because it includes starting the program.
- A finding line is JSON: `{"level":"suggestion|warning|mistake|critical","on":["p5"],"title":"","why":"","fix":"","hook":"","state":"new"}`. A line that is not a finding, or names an unknown level, counts in `skipped`.
- `RULES` tells Claude: you check system designs for someone preparing for interviews; the four levels with the meanings in section 9 of the spec; judge what is there, not what is missing; accept any design that meets the requirements; at most five findings, most serious first; one JSON object on each line and nothing else; no emojis; judge the whole design afresh each time.

**The design** (`DESIGNS[0]`). The other four each add one harmless change that touches no flaw: a renamed piece, a rate limiter between p3 and p4, a metrics piece fed by dashed arrows, a label on an arrow.

```text
Challenge: design a URL shortener. Stage 4: high-level design.
Requirements: create a short link; open a short link and be redirected; count clicks.
Redirects answer in under 100 ms and are available 99.99% of the time. Click counts must not be lost.
Numbers: 100 million new links a month, 10 billion redirects a month, links kept 5 years.

Groups:
g1 Region (region)
g2 Services (service boundary) in g1
g3 Data (plain group) in g1

Pieces:
p1 Browser (client)
p2 DNS (dns)
p3 Load balancer (load balancer, 2 copies) in g1
p4 API gateway (api gateway, 2 copies) in g1
p5 Redirect service (service, 6 copies) in g2
p6 Link service (service, 3 copies) in g2
p7 Id generator (service, 2 copies, hands out separate ranges) in g2
p8 Kafka "redirect lookups" (log) in g2
p9 Lookup worker (worker, 4 copies) in g2
p10 PostgreSQL "links" (sql database, one server, no replica) in g3
p11 Redis "click counts" (cache, in memory only, the only copy of the counts) in g3
p12 Dashboard service (service) in g2
p13 Object storage "exports" (object storage) in g3

Connections:
c1 p1 -> p2 "find address", waits
c2 p1 -> p3 "HTTPS", waits
c3 p3 -> p4, waits
c4 p4 -> p5 "open link", waits
c5 p4 -> p6 "create link", waits
c6 p6 -> p7 "next id", waits
c7 p6 -> p10 "save link", waits
c8 p5 -> p8 "look up code", waits
c9 p8 -> p9, later
c10 p9 -> p10 "read link", waits
c11 p9 -> p5 "long URL", later
c12 p5 -> p11 "add click", later
c13 p12 -> p11 "read counts", waits
c14 p12 -> p13 "monthly export", later
```

| Flaw | On | Words |
|---|---|---|
| `queue-on-redirect` | p8, p9, c8, c9, c11 | queue, wait, block, sync, async, latency, round trip |
| `single-database` | p10 | replica, single, standby, fail, one server, outage, redundan(t), second copy |
| `counts-in-memory` | p11, c12 | lost, loss, lose, losing, persist, durab(le), restart, memory, crash, wipe, gone, volatile |

A flaw counts as found when one finding of level warning, mistake or critical names one of its ids and uses one of its words.

- [ ] **Step 1: Write the failing reader tests** in `reader.test.mjs`
  - `"findings are timed as their lines end"`: with `now` stubbed, two findings fed as `stream_event` text deltas at 1000 and 2500 give `firstMs 1000`, `lastMs 2500`, two findings.
  - `"a line cut anywhere is read once, whole"`: the same bytes fed one at a time, with `ã` in a title, give the same two findings.
  - `"an answer that comes in one lump is read from the final message"`: no `stream_event`, only `{"type":"result","is_error":false,"result":"<two lines>"}`; two findings.
  - `"lines that are not findings are counted, not read"`: prose, a code fence and an unknown level give `skipped 3`.
  - `"an error is kept as Claude said it"`: `is_error: true` gives `error` equal to `result`.
- [ ] **Step 2: Run** `node --test trials/speed/test/reader.test.mjs`. Expected: fails, module not found.
- [ ] **Step 3: Implement `createReader`.** Decode with one `TextDecoder` in stream mode. Text comes from `event.delta.text` where `type` is `stream_event` and `event.delta.type` is `text_delta`; the `result` line ends the turn.
- [ ] **Step 4: Run it again.** Expected: 5 pass.
- [ ] **Step 5: Write the failing connection tests** in `claude.test.mjs`, all against `fake-claude.mjs`, which logs its arguments, its environment's names and each message, and plays an answer chosen by the variable `FAKE_ANSWER`
  - `"no key or server setting reaches the program"`: with `ANTHROPIC_API_KEY`, `ANTHROPIC_BASE_URL`, `CLAUDE_CODE_OAUTH_TOKEN` and `CLAUDECODE` set, the log holds no name starting with `ANTHROPIC_` or `CLAUDE`.
  - `"the arguments switch tools and the learner's own setup off"`: equals the list above, for both kinds.
  - `"only a plan sign-in is accepted"`: `{"loggedIn":true,"authMethod":"claude.ai","subscriptionType":"max"}` is ok; `authMethod: "console"`, a missing `subscriptionType`, `loggedIn: false` and output that is not JSON are refused, each with a reason; no reason or result contains the email address.
  - `"a session kept open answers several messages from one program"`: three `ask` calls, one program start in the log, three turns.
  - `"a program that never answers is ended"`: `timeoutMs: 300` gives `error` "no answer in 0.3 seconds", and the process is gone.
  - `"the rules file is removed"`: none is left after an answer, an error or a timeout.
- [ ] **Step 6: Run them.** Expected: fail. **Step 7: Implement `claude.mjs`.** The working folder is a new temporary folder, removed at the end. **Step 8: Run them.** Expected: pass.
- [ ] **Step 9: Write the failing score tests** in `score.test.mjs`
  - `"a flaw needs the right part, a right word and more than a suggestion"`: four cases, one for each condition missing, and one that counts.
  - `"every design still holds every flaw"`: all ids of `FLAWS` appear in each of the five designs, and no two designs are equal.
  - `"the table has a row for each combination"`: columns Model, Session, First finding, Last finding, First message (open only), Whole answers of 5, Flaws found (of three for each whole answer), Skipped lines, Sent again, Errors; medians in seconds with one decimal.
- [ ] **Step 10: Run, implement `design.mjs` and `score.mjs`, run again.** Expected: pass.
- [ ] **Step 11: Write the failing run tests** in `run.test.mjs`
  - `"twenty requests, never more"`: against the stand-in, the log holds exactly 20 messages.
  - `"a limit halfway stops the run and keeps what there is"`: the stand-in fails its 8th answer with "You've hit your limit"; 8 results are saved, the last with its error, and nothing is sent after it.
  - `"an open session that does not answer is skipped"`: its other four are not sent, and the next combination runs.
  - `"it refuses without a person at the keyboard"`: started with standard input that is not a terminal, it exits with code 2 and sends nothing.
- [ ] **Step 12: Run, implement `run.mjs`, run again.** The command line shows the plan's name, says that 20 requests will be sent on the learner's plan, asks them to note the usage shown in Claude's settings, and goes on only when they type `yes` at a terminal. It prints a line for each request and ends with the table. Results go to `trials/speed/results/<date-time>.json` and `.md`, raw answers included, account details never.
- [ ] **Step 13: Write `README.md`:** what it measures, the one command `node trials/speed/run.mjs`, what the thresholds in section 15 mean, and that it uses the plan.
- [ ] **Step 14: Check and log.** `node --test trials/speed/test/*.test.mjs` passes. `grep -rnE "api\.anthropic\.com|x-api-key" trials/speed` finds nothing. Append the progress line.

---

### Task 2: The canvas trial

**Files:**
- Create: `trials/canvas/package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `README.md`
- Create, copied from Owl and cut down: `trials/canvas/scripts/excalidraw-build.mjs` (only `mermaidStub` and `excalidrawFonts`) with its `.d.mts`, `src/excalidrawAssets.ts`, `src/stubs/mermaidToExcalidraw.ts`
- Create: `src/model.ts`, `src/nesting.ts`, `src/attach.ts`, `src/overlay.ts`, `src/meter.ts`, `src/icons.ts`, `src/Trial.tsx`, `src/main.tsx`, `src/style.css`
- Create: `src-tauri/` (`Cargo.toml`, `build.rs`, `src/main.rs`, `tauri.conf.json`, `capabilities/default.json`, one plain icon)
- Test: `trials/canvas/tests/nesting.test.mjs`, `attach.test.mjs`, `overlay.test.mjs`, `meter.test.mjs`, `model.test.mjs`

**Interfaces** (`El` is the few fields the logic reads: `id, type, x, y, width, height, isDeleted, groupIds, customData, startBinding, endBinding`)
- `model.ts`: `type Part = "body" | "icon" | "caption"`; `customData.bob = { v: 1, role: "piece" | "group" | "tag" | Part, owner: string, kind: string, name: string }`; `pieceSkeletons(p: { id, kind, name, x, y }): Skeleton[]`, `groupSkeletons(g: { id, name, x, y, width, height, level }): Skeleton[]`, `arrowSkeleton(a: { id, from: El, to: El, label?, later? }): Skeleton`
- `nesting.ts`: `groupOf(el: El, all: El[]): string | null`, `contentsOf(groupId: string, all: El[]): Set<string>`, `pressed(hit: El | null, all: El[]): Set<string> | null`
- `attach.ts`: `toBodies(all: El[]): { arrowId: string, end: "start" | "end", bodyId: string }[]`
- `overlay.ts`: `badgeAt(el: El, view: { scrollX, scrollY, zoom }): { left: number, top: number }`, relative to the canvas's own top left corner
- `meter.ts`: `frames(times: number[]): { median: number, p95: number, worst: number }`

**Values:**

- **A piece** is 96 by 104: icon 48 by 48 centred at the top, caption under it, and the body over both, all three sharing one Excalidraw group id. The body has no visible line and the fill `#ffffff01`. Excalidraw treats a fully transparent shape as hollow, so a press inside it would miss; this fill is invisible and can be pressed. **The body is the topmost of the three,** so presses and hand-drawn arrows meet it first.
- **A group** is a rounded rectangle with a small tag at its top left. Colours by level: 0 line `#b5762a`, fill `#3a2f1c`; 1 line `#5b3fd6`, fill `#261d3d`; 2 line `#2f6fb0`, fill `#1a2a35`. Canvas `#121212`, light text, Excalidraw's `theme="light"`.
- **Arrows** are made with `elbowed: true`, attached to the bodies. `later` is a dashed line. Arrows cannot be attached to pictures by `convertToExcalidrawElements` (0.18.1, `dist/dev/index.js`, `bindLinearElementToElement`), which is why the body exists.
- **Moving a group.** Excalidraw calls the `onPointerDown` property after it has chosen the selection and before it starts the drag (0.18.1, `dist/dev/index.js:27566`). There, take the pressed element from `pointerDownState.hit.element`, not from the app state, which React has not updated yet. When it is a group or its tag, set `selectedElementIds` to the group and everything in it, with `CaptureUpdateAction.NEVER`. The drag, the arrows and undo are then Excalidraw's own.
- **Contents of a group:** pieces with all their parts, groups inside it with theirs, and arrows attached at both ends to something inside.
- **Belonging** is by the centre of the body or group, in the smallest group that holds it. A group belongs only to a larger one.
- **Badges and hover windows** are ordinary page elements over the canvas. Their places are written straight to the elements' style in `onChange` and `onScrollChange`, not through React state, so they keep up while zooming. The layer lets presses through; the badges do not.
- **The meter** records the time between frames while a pointer is down and moving. Good enough: the 95th percentile is at most 35 ms with 80 pieces. (A steady 30 frames a second is 33.3 ms, so a limit of 33 would fail it.)

**The page:** a palette on the left (service, SQL database, cache, queue, gateway, each with an icon drawn for this trial), the canvas, and a bar with **Reset**, **Fill to 80 pieces**, the meter, and the checklist below. It starts with a small URL shortener: Region holding Services holding three pieces, Data holding two, right-angle arrows, one dashed, and three badges (warning, mistake, critical) that open windows like the one in section 9 of the spec. Palette items are dragged with pointer events, never with the browser's drag and drop, which Tauri's window takes for dropped files.

**The checklist shown on the page:**
1. Drag Region: everything inside moves with it.
2. Undo once: everything is back.
3. Drag one service: only it moves, and its arrows follow.
4. Draw an arrow from Link cache to the icon of Links (drag, do not tap), then drag Links: the arrow follows.
5. Drag a piece from the palette into Data, then drag Data: the new piece goes along.
6. Zoom and scroll: badges and an open window stay on their pieces.
7. Fill to 80 pieces, drag Region: smooth, and the meter's 95th percentile is at most 35 ms.

- [ ] **Step 1: Set up the folder.** Exact versions: `@excalidraw/excalidraw` `0.18.1`; the same ranges as Owl's `package.json` for `react`, `react-dom`, `vite`, `typescript`, `@vitejs/plugin-react`, `@types/react`, `@types/react-dom`, `@tauri-apps/cli`, `@tauri-apps/api`. Scripts: `dev` (`vite`), `build` (`tsc --noEmit && vite build`), `test` (`node --test tests/*.test.mjs`), `ipad` (`npm run build && vite preview --host --port 4173 --strictPort`), `mac` (`tauri dev`). Port 1430, so Owl's 1420 stays free. Run `npm install` in `trials/canvas`.
- [ ] **Step 2: Write the failing nesting tests** in `nesting.test.mjs`, on a made-up scene of Region > Services > (a, b), Region > Data > c, loose d
  - `"a piece belongs to the smallest group around its centre"`: `groupOf(a)` is Services, `groupOf(d)` is null, and a piece half outside with its centre inside still belongs.
  - `"groups belong to larger groups, never to themselves"`: `groupOf(Services)` is Region, `groupOf(Region)` is null; two groups of the same size do not contain each other.
  - `"a group's contents go all the way down"`: `contentsOf(Region)` holds both groups, their tags, and every part of a, b and c, but nothing of d.
  - `"an arrow goes along when both its ends do"`: a to b is in `contentsOf(Services)`; a to c is not, but is in `contentsOf(Region)`.
  - `"pressing a piece inside a group takes the piece alone"`: `pressed(body of a)` is null (Excalidraw's own selection stands); `pressed(Services)` and `pressed(tag of Services)` give the group and its contents; `pressed(null)` is null.
  - `"erased elements count for nothing"`.
- [ ] **Step 3: Run** `npm test`. Expected: fails. **Step 4: Implement `nesting.ts`. Step 5: Run.** Expected: pass.
- [ ] **Step 6: The same cycle for the other modules**
  - `attach.test.mjs`: `"an arrow caught by an icon or caption is moved to the body"`: one change for each such end, none for ends on bodies, groups or nothing.
  - `overlay.test.mjs`: `"a badge sits on the top right corner at any zoom"`: element at (100, 50), 96 wide: `{ scrollX: 0, scrollY: 0, zoom: 1 }` gives left 196, top 50; `{ scrollX: -20, scrollY: 10, zoom: 2 }` gives left 352, top 120.
  - `meter.test.mjs`: `"the slow frames show"`: 95 times 10 and 5 times 50 give median 10 and worst 50; an empty list gives zeros.
  - `model.test.mjs`: `"the body is last, invisible and still solid"`: the last skeleton of a piece is its body with `backgroundColor` `#ffffff01` and `strokeColor` `transparent`; all three share one group id and one `owner`. `"arrows start and end on bodies"`.
- [ ] **Step 7: Build the page** (`Trial.tsx`, `main.tsx`, `style.css`, `icons.ts`). For attaching a hand-drawn arrow to a body, read the 0.18.1 source for the binding fields of right-angle and ordinary arrows, and change them through `updateScene` once the arrow is finished. Run `npm run build`. Expected: no type errors, fonts in `dist/excalidraw/fonts`.
- [ ] **Step 8: Add the bare Tauri window.** Product name `BOB Trial`, identifier `study.bob.trial`, one window of 1320 by 840, the content policy from Owl's `tauri.conf.json`, no commands and no plugins. Run `cargo build` in `src-tauri`. Expected: it builds. Do not start the window.
- [ ] **Step 9: Write `README.md`:** `npm run mac` for the window, `npm run ipad` and the address to open on the iPad, the checklist, and that the page is open to the home network only while `npm run ipad` runs.
- [ ] **Step 10: Check and log.** `npm test` and `npm run build` pass. Append the progress line.

---

### Task 3: Results

**Files:**
- Create: `docs/superpowers/specs/2026-12-22-step-0-results.md`
- Modify: the design document, sections 9, 11, 15 and 19, where the results settle something

- [ ] **Step 1: The canvas in a browser,** by the agent: the seven points of the checklist, each with what was seen.
- [ ] **Step 2: The Mac window and the iPad,** by the learner: the same seven points.
- [ ] **Step 3: The speed run,** by the learner: `node trials/speed/run.mjs`, and the plan's usage before and after.
- [ ] **Step 4: Write the results** and what each decides: the model, new or open session, the pause before a check, the daily allowance, right-angle or straight arrows, the depth of groups. If something that must work does not, stop and decide with the learner.
- [ ] **Step 5: Remove nothing yet.** The trials are deleted when step 1 of the design has taken over what it needs, and with the learner's agreement.
