// What Claude is asked to check.

export const RULES = `You check system designs for someone who is preparing for system design interviews.

You get a challenge with its requirements and numbers, and a design written as text: groups, pieces and connections, each with a short id such as g1, p5 or c8. "waits" means that the caller waits for the answer. "later" means that nobody waits.

Give each finding one of four levels:
- suggestion: fine as it is; here is another option.
- warning: works now, but has a cost or will hurt at the stated scale.
- mistake: the wrong part or connection for this need.
- critical: breaks a stated requirement, loses data, or lets one failure stop everything.

How to judge:
- Judge what is there, not what is missing.
- Accept any design that meets the requirements. Several designs are usually right. Use "suggestion" for taste.
- Give at most five findings, the most serious first.
- Judge the whole design afresh each time, whatever you said about an earlier one.

How to answer: one JSON object on each line, and nothing else. No introduction, no code fences, no closing words. Each line has exactly this form:
{"level":"suggestion|warning|mistake|critical","on":["p5"],"title":"","why":"","fix":"","hook":"","state":"new"}
- level: one of the four words.
- on: the ids it concerns, taken from the design.
- title: up to 60 characters.
- why: one or two sentences.
- fix: one or two sentences.
- hook: a short line that is easy to remember.
- state: always "new".
If there is nothing to say, answer with nothing.
Never use emojis.`;

const BASE = `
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
`.trim();

const LAST_PIECE = `p13 Object storage "exports" (object storage) in g3`;
const LAST_CONNECTION = `c14 p12 -> p13 "monthly export", later`;

/** Five designs with the same three flaws. Each of the last four has one harmless change of its own. */
export const DESIGNS = [
  BASE,
  // A piece renamed.
  BASE.replace("p12 Dashboard service", "p12 Statistics page"),
  // A rate limiter between the load balancer and the gateway.
  BASE.replace(LAST_PIECE, `${LAST_PIECE}\np14 Rate limiter (rate limiter, 2 copies) in g1`)
    .replace("c3 p3 -> p4, waits", "c3 p3 -> p14, waits")
    .replace(LAST_CONNECTION, `${LAST_CONNECTION}\nc15 p14 -> p4, waits`),
  // A metrics piece that the services write to.
  BASE.replace(LAST_PIECE, `${LAST_PIECE}\np14 Prometheus (metrics) in g1`).replace(
    LAST_CONNECTION,
    `${LAST_CONNECTION}\nc15 p5 -> p14 "metrics", later\nc16 p6 -> p14 "metrics", later`,
  ),
  // A label on an arrow that had none.
  BASE.replace("c3 p3 -> p4, waits", `c3 p3 -> p4 "forward", waits`),
];

/** What was planted, the parts it sits on, and the words that suggest Claude means it. A first guess: a person confirms it. */
export const FLAWS = [
  {
    id: "queue-on-redirect",
    on: ["p8", "p9", "c8", "c9", "c11"],
    words: /\b(queue|wait|block|a?sync|latency|round.trip)/i,
  },
  { id: "single-database", on: ["p10"], words: /\b(replica|single|standby|fail|one server|outage|redundan|second copy)/i },
  { id: "counts-in-memory", on: ["p11", "c12"], words: /\b(los[st]|los(e|ing)|persist|durab|restart|memory|crash|wipe|gone|volatile)/i },
];

export const prompt = (design) => `Check this design.\n\n${design}`;
