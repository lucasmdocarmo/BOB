// What Claude answers in the bench, written beforehand: everything that an answer can be made of, and every way it can end.
// A word in the question picks the answer: "stop", "fail", "cut", "again", "large", "change", or "nothing" for changes of which none
// could be read. Anything else gets the long one. What a button asks about a stage of an attempt is answered by what it wants, and
// not by its words: "Failure and growth" is a stage.
import type { AboutStage, Change, Design, Edit, Ended, Proposal } from "../api/types.ts";
import { STAGES, isWritten } from "../challenge/stages.ts";
import { EXPLAIN } from "../chat/words.ts";

export type Answer = {
  text: string;
  /** The answer as it comes: small pieces, about as Claude sends them. Together they are `text`. */
  pieces: string[];
  /** Pieces that came first, before the answer began anew. */
  before?: string[];
  /** The ids that the text and the changes name, each with the element on the canvas that it means. */
  parts: Record<string, string>;
  ended: Ended;
  /** So long nothing more comes before the answer ends, in ms: Claude writes its changes then, and Rust holds them back. */
  still?: number;
  /** Why the question fails, once the pieces have come. */
  fails?: string;
  left_out: number;
  proposal: Proposal | null;
  /** What a review says of its stage. Null when it does not say, and for every other answer. */
  ready: boolean | null;
};

/** The bench's "URL shortener" as `designOf` names it, for an answer without a design. */
const SHORTENER: Record<string, [id: string, element: string]> = {
  "API gateway": ["p1", "gateway-body"],
  "Redirect service": ["p2", "redirect-body"],
  "Click queue": ["p3", "clicks-body"],
  "Link cache": ["p4", "cache-body"],
  Links: ["p5", "links-body"],
  Services: ["g2", "services-group"],
  Data: ["g3", "data-group"],
};

/** Every thing with a name in a design. */
const namesIn = (design: Design): Record<string, [string, string]> =>
  Object.fromEntries([...design.pieces, ...design.groups, ...design.drawn].filter(({ label }) => label).map(({ label, id, element }) => [label, [id, element]]));

const LONG = `This design answers most requests from memory, and that is its strength. The weak place is what happens when the {Link cache} is empty.

## Where it breaks first

1. **The first minute after a restart.** Every request misses {Link cache} and goes on to {Links}, which was sized for one read in twenty.
2. **A link that everybody opens.** One key lives on one node, so more nodes do not help.
   - Keep the ten hottest links in {Redirect service} itself.
   - Let them live for *five seconds*, not longer.
3. **A full {Click queue}.** The redirect must not wait for it: \`fire and forget\`, with a limit.

## What the numbers say

| Part | Reads per second | Takes |
| --- | --- | --- |
| {API gateway} | 12,000 | 2 ms |
| {Link cache} | 11,400 | 1 ms |
| {Links} | 600, and 12,000 without the cache | 8 ms |

The read path is short enough to write down:

\`\`\`
link = cache.get(code)
if link is None:
    link = db.get(code)      # one of these at a time per code
    cache.set(code, link, ttl=3600)
return redirect(link)
\`\`\`

So the group {Data} needs a plan for a cold start. Would you warm the cache before it takes traffic, or let only one request per link go on to the database?`;

const SHORT = "The {Link cache} takes most of the reads. Without it {Links} would see all 12,000 of them in a second, and it was sized for 600.";

/** With each `{name}` as a link when the design has it, and as words when it does not. */
function linked(text: string, names: Record<string, [string, string]>): Pick<Answer, "text" | "parts"> {
  const parts: Record<string, string> = {};
  const words = text.replace(/\{([^{}\n]+)\}/g, (_, name: string) => {
    const found = Object.hasOwn(names, name) ? names[name] : undefined;
    if (!found) return name;
    parts[found[0]] = found[1];
    return `[[${found[0]}|${name}]]`;
  });
  return { text: words, parts };
}

/** Pieces of one to fourteen characters, always the same ones: they end in the middle of words, signs and links. */
function piecesOf(text: string): string[] {
  const pieces: string[] = [];
  for (let at = 0, n = 0; at < text.length; n++) {
    const size = 1 + ((n * 7) % 14);
    pieces.push(text.slice(at, at + size));
    at += size;
  }
  return pieces;
}

/** What Rust says while the learner's plan may not have paid: HELD_BACK in src-tauri/src/asking.rs. */
export const HELD_BACK = "BOB stopped asking Claude, because your plan may not have paid for an answer. Open Settings to see what to do.";

/**
 * Every kind of change, on the "URL shortener". One of them names a piece that is on no board, and one BOB could not read. On
 * another board each change whose piece is missing no longer fits either.
 */
function changesTo(names: Record<string, [string, string]>): Pick<Answer, "proposal"> & { used: Record<string, string> } {
  const used: Record<string, string> = {};
  const of = (name: string): string => {
    const found = names[name];
    if (!found) return "p99";
    used[found[0]] = found[1];
    return found[0];
  };
  const edits: Edit[] = [
    { do: "add", id: "n1", part: "CDN", kind: "network", name: "Edge cache", group: null, near: of("API gateway") },
    { do: "connect", from: "n1", to: of("API gateway"), label: "on a miss", later: false },
    { do: "remove", of: of("Click queue") },
    { do: "add", id: "n2", part: "Kafka", kind: "messaging", name: "Click stream", group: of("Services"), near: of("Redirect service") },
    { do: "connect", from: of("Redirect service"), to: "n2", label: "count click", later: true },
    { do: "rename", of: of("Links"), name: "Link store" },
    { do: "swap", of: of("Link cache"), part: "Memcached", kind: "cache" },
    { do: "rename", of: "p99", name: "Nobody" },
  ];
  return { proposal: { edits: edits.map((edit) => ({ ...edit, why: "" })), dropped: 1 }, used };
}

/** Why, what else, and what it costs, with the first things of the board by their names. An arrow is named by its words. */
function explaining({ pieces: [first, second], links: [link] }: Design): Pick<Answer, "text" | "parts"> {
  const parts: Record<string, string> = {};
  const name = (of: { id: string; element: string; label: string } | undefined, otherwise: string) => {
    if (!of?.label) return otherwise;
    parts[of.id] = of.element;
    return `[[${of.id}|${of.label}]]`;
  };
  const text = `**Why.** ${name(first, "The service")} has to answer at once, so nothing slow may stand on the way to ${name(second, "the store")}.

**What else was possible.** A second copy of ${name(second, "the store")} would take the reads too. The call "${name(link, "reads")}" would stay as it is then, and the work would still wait for it.

**What it costs.** One more part that somebody has to run, and an answer that can be a few seconds old.`;
  return { text, parts };
}

/** The answer to a question. `design` is the board that went with it. */
export function answerFor(question: string, design?: Design): Answer {
  const names = design ? namesIn(design) : SHORTENER;
  const asks = (word: string) => question.toLowerCase().includes(word);
  const answer = (text: string, more: Partial<Answer> = {}): Answer => {
    const made = linked(text, names);
    return { ...made, pieces: piecesOf(made.text), ended: "whole", left_out: 0, proposal: null, ready: null, ...more };
  };
  if (question === EXPLAIN && design) {
    const made = explaining(design);
    return { ...answer(""), ...made, pieces: piecesOf(made.text) };
  }
  const half = LONG.slice(0, 420);
  if (asks("stop")) return answer(half, { ended: "stopped" });
  if (asks("fail")) return answer(half, { fails: "Claude is very busy right now. Try again in a moment." });
  if (asks("cut")) return answer(LONG.slice(0, 1100), { ended: "cut" });
  if (asks("again")) return answer(SHORT, { before: piecesOf("Every request goes through the ") });
  if (asks("large")) return answer(SHORT, { left_out: 12 });
  if (asks("nothing")) return answer(SHORT, { proposal: { edits: [], dropped: 2 } });
  if (asks("change")) {
    const { proposal, used } = changesTo(names);
    const said = answer("A CDN in front of {API gateway} takes the redirects that everybody asks for, and a stream keeps the clicks for whoever wants to read them.", { still: 3000, proposal });
    return { ...said, parts: { ...said.parts, ...used } };
  }
  return answer(LONG);
}

/** A whole first design, for a stage that is drawn and has nothing on its board yet. */
const FIRST_DESIGN: readonly Change[] = [
  { do: "add", id: "n1", part: "User", kind: "client", name: "Readers", group: null, near: null, why: "Everything starts with somebody who wants to read, on a phone or in a browser." },
  { do: "add", id: "n2", part: "Load balancer", kind: "network", name: "Load balancer", group: null, near: "n1", why: "It spreads the requests, so one server that stops takes nobody down with it." },
  { do: "add", id: "n3", part: "Service", kind: "service", name: "Feed service", group: null, near: "n2", why: "It keeps nothing itself, so more of them can be started when the evening comes." },
  { do: "add", id: "n4", part: "Redis", kind: "cache", name: "Newest posts", group: null, near: "n3", why: "Nearly everybody reads the same few posts, and memory answers those in a millisecond." },
  { do: "add", id: "n5", part: "PostgreSQL", kind: "database", name: "All posts", group: null, near: "n3", why: "It is the one place that may not lose a post, so it is written before anybody hears that it is done." },
  { do: "connect", from: "n1", to: "n2", label: "open the feed", later: false, why: "One address for all of them, whatever stands behind it." },
  { do: "connect", from: "n2", to: "n3", label: "GET /feed", later: false, why: "It goes to the server that has the least to do." },
  { do: "connect", from: "n3", to: "n4", label: "newest 50", later: false, why: "The cache is asked first, because it holds what most ask for." },
  { do: "connect", from: "n3", to: "n5", label: "new post", later: false, why: "A post is safe once it stands here, and not before." },
  { do: "connect", from: "n4", to: "n5", label: "on a miss", later: false, why: "What is not in the cache comes from here, once, and then stays there for a while." },
];

/** A solution that fits on every board, also on an empty one. A written stage gets lines for its document too. */
function solutionOf(stage: number, design: Design): Change[] {
  const first = design.pieces[0];
  if (!first && !isWritten(stage)) return [...FIRST_DESIGN];
  const edits: Change[] = [
    { do: "add", id: "n1", part: "Kafka", kind: "messaging", name: "Work to do", group: null, near: first?.id ?? null, why: "It keeps each task until somebody has done it, so a busy minute makes work later and loses none." },
    { do: "add", id: "n2", part: "Service", kind: "service", name: "Slow work", group: null, near: "n1", why: "It does what nobody waits for, and more of them can share it when the work piles up." },
    { do: "connect", from: "n1", to: "n2", label: "next task", later: true, why: "It takes tasks at its own speed, so a peak cannot push it down." },
  ];
  if (isWritten(stage)) {
    edits.push(
      { do: "write", text: "A task is done within a minute.", why: "Without a limit nobody can say whether the slow part is too slow." },
      { do: "write", text: "No task is lost when a server stops.", why: "It decides what has to be stored before the answer goes out." },
    );
  } else {
    edits.push({ do: "connect", from: first!.id, to: "n1", label: "new task", later: true, why: "Whoever asks gets an answer at once, and the rest is done after it." });
  }
  return edits;
}

/** What it proposes to whoever has a solution and wants another way. */
function otherWay(stage: number, design: Design): Change[] {
  if (isWritten(stage)) return [{ do: "write", text: "A result is made when somebody asks for it.", why: "Then no work is done for results that nobody looks at." }];
  const first = design.pieces[0];
  return [
    { do: "add", id: "n1", part: "Redis", kind: "cache", name: "Results just made", group: null, near: first?.id ?? null, why: "It keeps a result for a minute, so asking again costs nothing." },
    ...(first ? [{ do: "connect", from: first.id, to: "n1", label: "there already?", later: false, why: "The service asks here first, and makes the result only when it is not there." } as const] : []),
  ];
}

/**
 * The answer to something about a stage. `now` is what the attempt has of that stage: the first review of it says "not ready" and
 * each later one "ready", and none says either while "no verdict" stands in the learner's answer.
 */
export function answerAbout({ stage, aim, another = false }: Omit<AboutStage, "another"> & { another?: boolean }, question: string, design: Design, now: { text: string; ready: boolean | null }): Answer {
  if (aim === "ask") return answerFor(question, design);
  const answer = (text: string, more: Partial<Answer> = {}): Answer => ({ text, pieces: piecesOf(text), parts: {}, ended: "whole", left_out: 0, proposal: null, ready: null, ...more });
  const name = STAGES[stage - 1] ?? "";
  if (aim === "review") {
    const ready = /no verdict/i.test(now.text) ? null : now.ready !== null;
    if (ready) return answer(`**${name}** covers what it has to, and each choice has its reason.\n\nKeep one sentence ready for what you left out, because an interviewer will ask for it.`, { ready });
    return answer(
      `The backbone of **${name}** is there.\n\nWhat is still open, the most serious first:\n\n1. **Who waits.** Nothing says which work is done before the answer goes out, and which after it.\n2. **What may be lost.** Say which data can be made again, and which cannot.\n\nSettle the first of the two before you go on.`,
      { ready },
    );
  }
  // The steps themselves are in steps.ts: they never come into the chat.
  if (aim === "teach") return answer("We follow one request through this answer, from the first call to the place where it can break.", { still: 600 });
  if (aim === "compare") {
    return answer(
      "## What your design has\n\nThe way of a request is clear from its beginning to its end, and what is slow does not hold it up.\n\n## What a strong answer adds\n\n- **A number for each limit.** It says how much one store takes, and when a second one is needed.\n- **What it gives up.** Data that is a few seconds old is fine here, and it says so.\n\n## What to practise next\n\nTell the design in two minutes, with the reason for each part.",
    );
  }
  const first = design.pieces[0];
  if (another)
    return answer("Another way is to do the work when somebody asks for the result, and to keep that for a moment. It is the better one when most results are never looked at.", {
      still: 1000,
      proposal: { edits: otherWay(stage, design), dropped: 0 },
      parts: first ? { [first.id]: first.element } : {},
    });
  const edits = solutionOf(stage, design);
  return answer("The slow part must not hold up the answer, so it waits in a log until somebody has time for it.", {
    still: 1000,
    proposal: { edits, dropped: 0 },
    parts: first ? { [first.id]: first.element } : {},
  });
}
