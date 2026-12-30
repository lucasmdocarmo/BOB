// Solutions that nobody has tuned anything for: from a number, always the same one. They are more crowded than those of Claude, with
// long names and whole sentences on arrows, so not all of them can be drawn without a fault. They show when a change makes it worse.
import type { Edit } from "../api/types.ts";
import type { Solution } from "./solutions.ts";

const KINDS = [["Service", "service"], ["Redis", "cache"], ["PostgreSQL", "sql"], ["Apache Kafka", "queue"], ["Worker", "worker"], ["CDN", "cdn"], ["Web client", "client"]] as const;
const NAMES = ["API", "Orders", "Payment and settlement orchestration service", "注文サービス", "Кэш", "Worker", "Search index", "Поисковый индекс заказов"];
const LABELS = ["reads", "writes the order", "asks for a link", "", "is it allowed", "sends the event to all of them", "注文を保存する", "a much longer sentence that says what this arrow is there for"];
/** Two next to each other, and one that lies in the first. */
const GROUPS = [
  { id: "g1", label: "Selling", x: 260, y: 0, width: 700, height: 520 },
  { id: "g2", label: "Data", x: 1060, y: 0, width: 420, height: 520 },
  { id: "g3", label: "Inner", x: 300, y: 60, width: 320, height: 260 },
];

/** Numbers from 0 to 1 that look like chance. */
export function dice(seed: number): () => number {
  let s = seed * 7919 + 13;
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
}

/** 3 to 12 pieces, or `pieces` of them, and about as many arrows. `inGroups`: some of the pieces go into one of three groups that stand there. */
export function chanceOf(seed: number, { inGroups = false, pieces = 0 } = {}): Solution {
  const next = dice(seed);
  const pick = <T>(all: readonly T[]): T => all[Math.floor(next() * all.length)]!;
  const count = pieces || 3 + Math.floor(next() * 10);
  const edits: Edit[] = [];
  for (let k = 0; k < count; k += 1) {
    const [part, kind] = pick(KINDS);
    const name = pick(NAMES);
    const near = k ? `n${Math.floor(next() * k)}` : null;
    edits.push({ do: "add", id: `n${k}`, part, kind, name, group: inGroups && next() < 0.6 ? pick(GROUPS).id : null, near });
  }
  const arrows = Math.floor(count * (0.8 + next() * 0.7));
  for (let k = 0; k < arrows; k += 1) {
    const from = Math.floor(next() * count);
    const to = k < count - 1 ? k + 1 : Math.floor(next() * count);
    edits.push({ do: "connect", from: `n${from}`, to: `n${to}`, label: pick(LABELS), later: next() < 0.3 });
  }
  return { edits, ...(inGroups && { groups: GROUPS }) };
}
