import assert from "node:assert/strict";
import { test } from "node:test";
import { createReader } from "../reader.mjs";

const finding = (fields) => ({
  level: "critical",
  on: ["p8"],
  title: "The redirect waits for a queue",
  why: "The user needs the link now.",
  fix: "Read a cache, then the database.",
  hook: "Queue only what nobody waits for.",
  state: "new",
  ...fields,
});
const FIRST = finding({ title: "A ligação não espera" });
const SECOND = finding({ level: "mistake", on: ["p10"], title: "One server holds every link" });

const line = (value) => Buffer.from(`${JSON.stringify(value)}\n`);
const delta = (text) =>
  line({ type: "stream_event", event: { type: "content_block_delta", delta: { type: "text_delta", text } } });
const result = (fields) => line({ type: "result", subtype: "success", is_error: false, result: "", ...fields });

/** A reader on a clock that the test sets by hand. */
function setUp() {
  const clock = { ms: 0 };
  return { clock, reader: createReader({ now: () => clock.ms, start: 0 }) };
}

test("findings are timed as their lines end", async () => {
  const { clock, reader } = setUp();
  const [start, end] = [JSON.stringify(FIRST).slice(0, 30), JSON.stringify(FIRST).slice(30)];
  clock.ms = 400;
  reader.feed(delta(start));
  clock.ms = 1000;
  reader.feed(delta(`${end}\n`));
  clock.ms = 2500;
  reader.feed(delta(JSON.stringify(SECOND))); // the last line of an answer has no line break after it
  clock.ms = 2600;
  reader.feed(result({ result: "not read again", usage: { output_tokens: 90 } }));

  const turn = await reader.turn;
  assert.deepEqual(turn.findings, [FIRST, SECOND]);
  assert.deepEqual([turn.firstMs, turn.lastMs, turn.totalMs], [1000, 2500, 2600]);
  assert.deepEqual([turn.skipped, turn.error, turn.usage], [0, null, { output_tokens: 90 }]);
});

test("a line cut anywhere is read once, whole", async () => {
  const { reader } = setUp();
  const answer = `${JSON.stringify(FIRST)}\n${JSON.stringify(SECOND)}\n`;
  const pieces = answer.match(/[^]{1,7}/g).map(delta);
  for (const byte of Buffer.concat([...pieces, result({ result: answer })])) reader.feed(Buffer.from([byte]));

  const turn = await reader.turn;
  assert.deepEqual(turn.findings, [FIRST, SECOND]);
  assert.equal(turn.skipped, 0);
});

test("an answer that comes in one lump is read from the final message", async () => {
  const { clock, reader } = setUp();
  clock.ms = 3000;
  reader.feed(result({ result: `${JSON.stringify(FIRST)}\n${JSON.stringify(SECOND)}` }));

  const turn = await reader.turn;
  assert.deepEqual(turn.findings, [FIRST, SECOND]);
  assert.deepEqual([turn.firstMs, turn.lastMs], [3000, 3000]);
});

test("lines that are not findings are counted, not read", async () => {
  const { reader } = setUp();
  const lines = ["Here is what I found:", "```json", JSON.stringify(finding({ level: "terrible" })), "", JSON.stringify(FIRST)];
  reader.feed(delta(`${lines.join("\n")}\n`));
  reader.feed(result());

  const turn = await reader.turn;
  assert.equal(turn.skipped, 3);
  assert.deepEqual(turn.findings, [FIRST]);
});

test("a request that is sent again is counted, and its answer read from the start", async () => {
  const { clock, reader } = setUp();
  const answer = `${JSON.stringify(FIRST)}\n${JSON.stringify(SECOND)}`;
  clock.ms = 1000;
  reader.feed(delta(`${JSON.stringify(FIRST)}\n${JSON.stringify(SECOND).slice(0, 40)}`)); // and here the connection drops
  reader.feed(line({ type: "system", subtype: "api_retry", attempt: 1, max_retries: 10, retry_delay_ms: 500, error_status: null, error: "unknown" }));
  reader.feed(line({ type: "stream_event", event: { type: "message_start" } }));
  clock.ms = 5000;
  reader.feed(delta(answer));
  reader.feed(result({ result: answer }));

  const turn = await reader.turn;
  assert.deepEqual(turn.findings, [FIRST, SECOND]);
  assert.deepEqual([turn.firstMs, turn.lastMs, turn.skipped, turn.retries, turn.error, turn.text], [5000, 5000, 0, 1, null, answer]);
});

const event = (type) => line({ type: "stream_event", event: { type } });

test("a half answer gives way to the whole one in the final message", async () => {
  const { clock, reader } = setUp();
  const answer = `${JSON.stringify(FIRST)}\n${JSON.stringify(SECOND)}`;
  reader.feed(event("message_start"));
  clock.ms = 1000;
  reader.feed(delta(answer.slice(0, -40))); // the stream breaks off, and Claude Code fetches the answer in one piece
  clock.ms = 6000;
  reader.feed(result({ result: answer }));

  const turn = await reader.turn;
  assert.deepEqual(turn.findings, [FIRST, SECOND]);
  assert.deepEqual([turn.firstMs, turn.skipped, turn.retries, turn.text], [6000, 0, 1, answer]);
});

test("an answer that was streamed to its end is kept, whatever the final message says", async () => {
  const { clock, reader } = setUp();
  reader.feed(event("message_start"));
  clock.ms = 1000;
  reader.feed(delta(JSON.stringify(FIRST)));
  reader.feed(event("message_stop"));
  clock.ms = 1100;
  reader.feed(result({ result: "something else" }));

  const turn = await reader.turn;
  assert.deepEqual([turn.findings, turn.firstMs, turn.skipped, turn.retries], [[FIRST], 1000, 0, 0]);
});

test("an answer that begins twice was sent again, also when nothing says so", async () => {
  const { reader } = setUp();
  for (const type of ["message_start", "message_start"]) reader.feed(event(type));
  reader.feed(delta(JSON.stringify(FIRST)));
  reader.feed(event("message_stop"));
  reader.feed(result({ result: JSON.stringify(FIRST) }));
  assert.equal((await reader.turn).retries, 1);

  // Told beforehand, it is the same repeat and counts once.
  reader.next(0);
  reader.feed(event("message_start"));
  reader.feed(line({ type: "system", subtype: "api_retry", attempt: 1 }));
  reader.feed(event("message_start"));
  reader.feed(result({ result: "" }));
  assert.equal((await reader.turn).retries, 1);
});

test("usage credits end the turn at once", async () => {
  const limits = (rate_limit_info) => line({ type: "rate_limit_event", rate_limit_info });
  const { reader } = setUp();
  reader.feed(limits({ status: "allowed_warning", overageStatus: "allowed", isUsingOverage: false }));
  assert.equal(reader.credits, null, "nearly at the limit is not over it");
  reader.feed(limits({ status: "rejected", overageStatus: "allowed", isUsingOverage: true }));
  assert.match((await reader.turn).error, /usage credits/);

  // It may also be said after the answer. That turn is over, so whoever asks next has to look.
  const late = setUp().reader;
  late.feed(result({ result: JSON.stringify(FIRST) }));
  late.feed(limits({ status: "allowed", overageInUse: true }));
  assert.equal((await late.turn).error, null);
  assert.match(late.credits, /usage credits/);
});

test("an answer cut short has no last finding", async () => {
  const { clock, reader } = setUp();
  clock.ms = 1000;
  reader.feed(delta(`${JSON.stringify(FIRST)}\n`));
  reader.fail("no answer in 90 seconds");
  const turn = await reader.turn;
  assert.deepEqual([turn.firstMs, turn.lastMs, turn.findings], [1000, null, [FIRST]]);
});

test("an error is kept as Claude said it", async () => {
  const { reader } = setUp();
  reader.feed(result({ is_error: true, result: "You've hit your limit" }));
  assert.equal((await reader.turn).error, "You've hit your limit");

  // The other documented form of a failed turn has a list and no result.
  reader.next(0);
  reader.feed(line({ type: "result", subtype: "error_during_execution", is_error: true, errors: ["It broke"] }));
  const turn = await reader.turn;
  assert.deepEqual([turn.error, turn.findings, turn.skipped], ["It broke", [], 0]);
});
