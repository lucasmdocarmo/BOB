// Turns answers into the numbers that the trial is about.
import { DESIGNS, FLAWS } from "./design.mjs";

const COUNTS = ["warning", "mistake", "critical"];

/** The planted flaws that one finding names by the right part and in the right words. */
function flawsIn({ level, on, title, why, fix, hook }, flaws) {
  if (!COUNTS.includes(level)) return [];
  return flaws.filter((flaw) => on.some((id) => flaw.on.includes(id)) && flaw.words.test([title, why, fix, hook].join("\n"))).map((flaw) => flaw.id);
}

/** The planted flaws that some finding names. */
export function flawsFound(findings, flaws) {
  const named = new Set(findings.flatMap((finding) => flawsIn(finding, flaws)));
  return flaws.map((flaw) => flaw.id).filter((id) => named.has(id));
}

export function median(numbers) {
  if (!numbers.length) return null;
  const sorted = numbers.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const sum = (numbers) => numbers.reduce((total, n) => total + n, 0);
const oneLine = (text) => text.replace(/\s+/g, " ");

function seconds(ms) {
  if (ms === null) return "-"; // nothing was measured
  return ms === Infinity ? "none" : `${(ms / 1000).toFixed(1)} s`;
}

/**
 * The middle time. A request without a finding counts as slower than all others. Two kinds say nothing about
 * Claude's speed and are left out: those that were sent again, and those that an error other than the time cut short.
 */
function middle(results, key) {
  const timed = results.filter((r) => !r.retries && (!r.error || r.late));
  return seconds(median(timed.map((r) => r[key] ?? Infinity)));
}

function row(results) {
  const { model, session } = results[0];
  // The first message of a session kept open also waits for the program to start, so it is told apart.
  const timed = session === "open" ? results.filter((r) => r.request > 1) : results;
  const whole = results.filter((r) => !r.error).length;
  const again = results.map((r) => r.retries).filter(Boolean);
  const errors = results.map((r) => r.error).filter(Boolean);
  const said = oneLine([...new Set(errors)].join("; ")).replaceAll("|", "/");
  return [
    model,
    session,
    whole,
    middle(timed, "firstMs"),
    middle(timed, "lastMs"),
    session === "open" ? middle(results.slice(0, 1), "firstMs") : "-",
    `${sum(results.map((r) => r.flaws.length))} of ${whole * FLAWS.length}`,
    sum(results.map((r) => r.skipped)),
    again.length ? `${sum(again)} (in ${again.length} of ${results.length})` : 0,
    errors.length ? `${errors.length}: ${said}` : 0,
  ];
}

const HEAD = [
  ...["Model", "Session", `Whole answers of ${DESIGNS.length}`, "First finding", "Last finding", "First message (open only)"],
  ...["Flaws found", "Skipped lines", "Sent again", "Errors"],
];

/** A Markdown table with one row for each combination that was tried. The times are medians. */
export function summary(results) {
  const combinations = Object.values(Object.groupBy(results, (r) => `${r.model} ${r.session}`));
  return [HEAD, HEAD.map(() => "---"), ...combinations.map(row)]
    .map((cells, i) => (i === 1 ? `|${cells.join("|")}|` : `| ${cells.join(" | ")} |`))
    .join("\n");
}

/** Every finding with the flaw it was counted for, so that a person can confirm the count by reading titles. */
export function findingsList(results) {
  return results
    .map(({ model, session, request, error, findings }) => {
      const head = `${model}, ${session} session, ${request} of ${DESIGNS.length}${error ? `, ${oneLine(error)}` : ""}`;
      const lines = findings.map((finding) => {
        const flaws = error ? [] : flawsIn(finding, FLAWS);
        return `- ${flaws.join(" and ") || "not counted"}: ${finding.level} on ${finding.on.join(" ")}, ${oneLine(finding.title)}`;
      });
      return [head, ...(lines.length ? lines : ["- no findings"])].join("\n");
    })
    .join("\n\n");
}
