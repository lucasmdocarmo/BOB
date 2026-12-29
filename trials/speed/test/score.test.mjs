import assert from "node:assert/strict";
import { test } from "node:test";
import { DESIGNS, FLAWS, prompt } from "../design.mjs";
import { findingsList, flawsFound, median, summary } from "../score.mjs";

const finding = (fields) => ({ level: "mistake", on: ["p10"], title: "One server holds every link", why: "", fix: "", hook: "", state: "new", ...fields });

test("a flaw needs the right part, a right word and more than a suggestion", () => {
  assert.deepEqual(flawsFound([finding()], FLAWS), ["single-database"]);
  assert.deepEqual(flawsFound([finding({ on: ["p6"] })], FLAWS), [], "another part");
  assert.deepEqual(flawsFound([finding({ title: "SQL is old" })], FLAWS), [], "no word of it");
  assert.deepEqual(flawsFound([finding({ level: "suggestion" })], FLAWS), [], "only a suggestion");

  // The word may stand in any of the texts, in any case, and the part anywhere in the list.
  assert.deepEqual(flawsFound([finding({ on: ["p6", "p10"], title: "Fragile", fix: "Add a Replica." })], FLAWS), ["single-database"]);
  // Two findings about one flaw are one flaw, and part and word must meet in the same finding.
  assert.deepEqual(flawsFound([finding(), finding()], FLAWS), ["single-database"]);
  assert.deepEqual(flawsFound([finding({ title: "Slow" }), finding({ on: ["p6"] })], FLAWS), []);
  // "close" has "lose" in it.
  assert.deepEqual(flawsFound([finding({ on: ["p11"], title: "Too close to the service" })], FLAWS), []);
});

test("the usual words for a flaw are known", () => {
  const found = (on, title) => flawsFound([finding({ on, title })], FLAWS).join();
  for (const title of ["Click data loss", "Losing this one node means losing all counts", "No durability for click counts", "A crash wipes every count"]) {
    assert.equal(found(["p11"], title), "counts-in-memory", title);
  }
  for (const title of ["Redirect path goes through an async log", "A request blocks on a log", "A needless round trip"]) {
    assert.equal(found(["c8", "p9"], title), "queue-on-redirect", title);
  }
  for (const title of ["Database outage stops every redirect", "No redundancy for the links", "Links have no second copy"]) {
    assert.equal(found(["p10"], title), "single-database", title);
  }
  // The name of the piece says nothing about the flaw.
  assert.equal(found(["p8"], "Kafka partitions not chosen"), "");
});

test("every design still holds every flaw", () => {
  assert.equal(DESIGNS.length, 5);
  assert.equal(new Set(DESIGNS).size, 5);
  const lineOf = (design, id) => design.split("\n").find((line) => line.startsWith(`${id} `));
  for (const design of DESIGNS) {
    for (const id of FLAWS.flatMap((flaw) => flaw.on)) {
      assert.ok(lineOf(design, id), `${id} is there`);
      assert.equal(lineOf(design, id), lineOf(DESIGNS[0], id), `${id} is untouched`);
    }
    assert.ok(prompt(design).includes(design));
    // Every end of every connection is a piece that exists.
    const pieces = new Set(design.match(/^p\d+/gm));
    const ends = [...design.matchAll(/^c\d+ (p\d+) -> (p\d+)/gm)].flatMap(([, from, to]) => [from, to]);
    assert.ok(ends.length >= 28);
    for (const end of ends) assert.ok(pieces.has(end), `${end} exists`);
  }
});

test("the middle value", () => {
  assert.equal(median([]), null);
  assert.equal(median([900, 10_000, 1000]), 1000);
  assert.equal(median([1, 2, 3, 10]), 2.5);
});

const result = (model, session, request, firstMs, fields) => ({
  model, session, request, firstMs, lastMs: firstMs && firstMs + 2000, skipped: 0, retries: 0, error: null, late: false,
  findings: [], flaws: ["single-database", "counts-in-memory"], ...fields,
});

test("the table has a row for each combination", () => {
  const results = [
    ...[4000, 5000, 6000, 7000].map((ms, i) => result("sonnet", "new", i + 1, ms)),
    result("sonnet", "new", 5, null, { flaws: [], error: "no answer in 90 seconds", late: true }),
    ...[9000, 1000, 2000, 3000, 4000].map((ms, i) => result("haiku", "open", i + 1, ms, { skipped: 1 })),
    result("sonnet", "open", 1, null, { flaws: [], error: "did | not\nanswer", late: true }),
  ];
  assert.deepEqual(summary(results).split("\n"), [
    "| Model | Session | Whole answers of 5 | First finding | Last finding | First message (open only) | Flaws found | Skipped lines | Sent again | Errors |",
    "|---|---|---|---|---|---|---|---|---|---|",
    "| sonnet | new | 4 | 6.0 s | 8.0 s | - | 8 of 12 | 0 | 0 | 1: no answer in 90 seconds |",
    "| haiku | open | 5 | 2.5 s | 4.5 s | 9.0 s | 10 of 15 | 5 | 0 | 0 |",
    "| sonnet | open | 0 | - | - | none | 0 of 0 | 0 | 0 | 1: did / not answer |",
  ]);
});

test("the times hide no request that brought nothing, and leave out those that say nothing about speed", () => {
  const cells = (results) => summary(results).split("\n")[2].split(" | ").slice(2, 5);
  const five = (times, fields = {}) => times.map((ms, i) => result("haiku", "new", i + 1, ms, fields[i]));
  // Two of five answers held no finding: the middle one of the five took 9 seconds, not 4.8.
  assert.deepEqual(cells(five([4000, null, 4800, null, 9000])), ["5", "9.0 s", "11.0 s"]);
  assert.deepEqual(cells(five([200, null, null, null, null])), ["5", "none", "none"]);
  // Waiting for a busy server is not Claude's speed, and neither is an answer that a limit cut short.
  assert.deepEqual(cells(five([4000, 60_000, 5000], { 1: { retries: 3 } })), ["3", "4.5 s", "6.5 s"]);
  assert.deepEqual(cells(five([4000, 5000, 100], { 2: { error: "You've hit your limit" } })), ["2", "4.5 s", "6.5 s"]);
  // Too late to finish, but its first finding did come.
  assert.deepEqual(cells(five([4000, 5000, 6000], { 2: { error: "no answer in 90 seconds", late: true, lastMs: null } })), ["2", "5.0 s", "7.0 s"]);
  assert.match(summary(five([4000, 5000, 6000], { 0: { retries: 3 }, 2: { retries: 1 } })), /\| 4 \(in 2 of 3\) \| 0 \|$/);
});

test("every finding is listed with the flaw it counts for", () => {
  const list = findingsList([
    result("sonnet", "new", 1, 4000, {
      findings: [finding(), finding({ on: ["p11", "c12"], title: "Counts\nare lost" }), finding({ level: "warning", on: ["p3"], title: "One entrance" })],
    }),
    result("sonnet", "new", 2, 4000, { findings: [finding()], error: "You've hit your limit" }),
    result("haiku", "open", 1, null),
  ]);
  assert.deepEqual(list.split("\n"), [
    "sonnet, new session, 1 of 5",
    "- single-database: mistake on p10, One server holds every link",
    "- counts-in-memory: mistake on p11 c12, Counts are lost",
    "- not counted: warning on p3, One entrance",
    "",
    "sonnet, new session, 2 of 5, You've hit your limit",
    "- not counted: mistake on p10, One server holds every link",
    "",
    "haiku, open session, 1 of 5",
    "- no findings",
  ]);
});
