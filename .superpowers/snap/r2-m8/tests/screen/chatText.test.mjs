import assert from "node:assert/strict";
import { test } from "node:test";
import { blocksOf } from "../../src/chat/text.ts";

const text = (...of) => ({ is: "text", of });
const item = (words, ...under) => ({ of: [words], under });
const list = (ordered, ...items) => ({ is: "list", ordered, start: 1, items });
const from = (start, ...items) => ({ is: "list", ordered: true, start, items });

test("paragraphs are parted by an empty line", () => {
  assert.deepEqual(blocksOf(""), []);
  assert.deepEqual(blocksOf("  \n\n"), []);
  assert.deepEqual(blocksOf("One\ntwo\r\n\r\nThree"), [text("One\ntwo"), text("Three")]);
});

test("headings have one to four signs, and more are words", () => {
  assert.deepEqual(blocksOf("# A\n#### B **c**"), [
    { is: "heading", of: ["A"] },
    { is: "heading", of: ["B ", { bold: ["c"] }] },
  ]);
  assert.deepEqual(blocksOf("##### E"), [text("##### E")]);
  assert.deepEqual(blocksOf("#1 choice"), [text("#1 choice")]);
});

test("both kinds of list, with one level inside", () => {
  assert.deepEqual(blocksOf("- a\n  - b\n  - c\n- d"), [
    list(false, item("a", list(false, item("b"), item("c"))), item("d")),
  ]);
  assert.deepEqual(blocksOf("1. a\n   * b\n\n2. c"), [list(true, item("a", list(false, item("b"))), item("c"))]);
  // A deeper level goes with the one inside.
  assert.deepEqual(blocksOf("* a\n  * b\n      * c"), [list(false, item("a", list(false, item("b"), item("c"))))]);
  assert.deepEqual(blocksOf("Use:\n- a\n\nThen."), [text("Use:"), list(false, item("a")), text("Then.")]);
  assert.deepEqual(blocksOf("- a\n1. b"), [list(false, item("a")), list(true, item("b"))]);
  // A year at the start of a line is no list.
  assert.deepEqual(blocksOf("Since\n2024. More"), [text("Since\n2024. More")]);
});

test("what is indented under a list item stays with it", () => {
  assert.deepEqual(blocksOf("- a\n  still a\n- b"), [list(false, item("a\nstill a"), item("b"))]);
  assert.deepEqual(blocksOf("1. a\n   ```sh\n   run\n     more\n   ```\n2. b"), [
    list(true, item("a", { is: "code", text: "run\n  more" }), item("b")),
  ]);
});

test("a table, with rows filled or cut to the head's number", () => {
  assert.deepEqual(blocksOf("| A | B |\n|---|:--:|\n| 1 | 2 |\n| 3 |\n| 4 | 5 | 6 |\nAfter"), [
    { is: "table", head: [["A"], ["B"]], rows: [[["1"], ["2"]], [["3"], []], [["4"], ["5"]]] },
    text("After"),
  ]);
  assert.deepEqual(blocksOf("A | B\n--- | ---\n`x|y` | a \\| b"), [
    { is: "table", head: [["A"], ["B"]], rows: [[[{ code: "x|y" }], ["a | b"]]] },
  ]);
  assert.deepEqual(blocksOf("| Part | Why |\n|-|-|\n| [[p3|Redis]] | [[p4|Kaf", true), [
    { is: "table", head: [["Part"], ["Why"]], rows: [[[{ part: "p3", words: "Redis" }], ["Kaf"]]] },
  ]);
  assert.deepEqual(blocksOf("a | b\nc"), [text("a | b\nc")]);
});

test("code keeps what is in it, with or without a language, also before it ends", () => {
  assert.deepEqual(blocksOf("```js\n**a** [[p1|b]]\n\n- c\n```\nd"), [{ is: "code", text: "**a** [[p1|b]]\n\n- c" }, text("d")]);
  assert.deepEqual(blocksOf("```\nx"), [{ is: "code", text: "x" }]);
  assert.deepEqual(blocksOf("Say `**a** [[p1|b]]` now"), [text("Say ", { code: "**a** [[p1|b]]" }, " now")]);
  assert.deepEqual(blocksOf("`` a`b `` and `open"), [text({ code: "a`b" }, " and `open")]);
});

test("bold, italic and a part, also inside one another", () => {
  assert.deepEqual(blocksOf("**Use [[p3|Redis]] here**, *not* _there_."), [
    text({ bold: ["Use ", { part: "p3", words: "Redis" }, " here"] }, ", ", { italic: ["not"] }, " ", { italic: ["there"] }, "."),
  ]);
  assert.deepEqual(blocksOf("***both*** and **a *b* c**"), [
    text({ bold: [{ italic: ["both"] }] }, " and ", { bold: ["a ", { italic: ["b"] }, " c"] }),
  ]);
});

test("signs inside a word, alone or never closed are words", () => {
  for (const words of ["snake_case_name", "__init__", "2*3*4", "a * b * c", "**open", "_x_y"]) {
    assert.deepEqual(blocksOf(words), [text(words)], words);
  }
});

test("a link that is still coming loses its brackets", () => {
  const coming = (words) => blocksOf(words, true);
  assert.deepEqual(coming("Use [[p3|Red"), [text("Use Red")]);
  assert.deepEqual(coming("Use [[p3|Redis]"), [text("Use Redis")]);
  assert.deepEqual(coming("Use [[Redis]"), [text("Use Redis")]);
  for (const begun of ["Use [", "Use [[", "Use [[p3", "Use [[p3|"]) assert.deepEqual(coming(begun), [text("Use ")], begun);
  assert.deepEqual(coming("[[p3|"), []);
});

test("double brackets that are no link stay as written", () => {
  for (const words of [
    "if [[ -f x ]]; then", "[[1, 2], [3, 4]]", "a[b[0]]", "[[ -f x", "[[Redis", "Use [[p1|Red", "[[p1|Red\nis]]",
  ]) {
    assert.deepEqual(blocksOf(words), [text(words)], words);
  }
  assert.deepEqual(blocksOf("if [[ -f x ]]; then", true), [text("if [[ -f x ]]; then")]);
  assert.deepEqual(blocksOf("Use [[p1|Red\nnow", true), [text("Use [[p1|Red\nnow")]);
});

test("a whole link without an id is its words, and a part is a part", () => {
  assert.deepEqual(blocksOf("Use [[Redis]] and [[Link service]]."), [text("Use Redis and Link service.")]);
  assert.deepEqual(blocksOf("[[p1|Red [[p2|Kafka]]"), [text("[[p1|Red ", { part: "p2", words: "Kafka" })]);
  assert.deepEqual(blocksOf("[[p1|]] x"), [text(" x")]);
  assert.deepEqual(blocksOf("[[[p1|a]]"), [text("[", { part: "p1", words: "a" })]);
});

test("a numbered list keeps the number it starts with, also inside", () => {
  assert.deepEqual(blocksOf("1. a\n\n```\nx\n```\n\n2. b\n3. c"), [from(1, item("a")), { is: "code", text: "x" }, from(2, item("b"), item("c"))]);
  assert.deepEqual(blocksOf("- a\n  4. b"), [list(false, item("a", from(4, item("b"))))]);
  // A third level of another kind, or numbered, is words of the item above, marker and all.
  assert.deepEqual(blocksOf("- a\n  1. x\n     - y\n  2. z"), [list(false, item("a", from(1, item("x\n- y"), item("z"))))]);
  assert.deepEqual(blocksOf("- a\n  1. x\n     1. y\n  2. z"), [list(false, item("a", from(1, item("x\n1. y"), item("z"))))]);
});

test("a table indented under a list item is that item's", () => {
  assert.deepEqual(blocksOf("- a\n  | A |\n  |---|\n  | 1 |\n- b"), [
    list(false, item("a", { is: "table", head: [["A"]], rows: [[["1"]]] }), item("b")),
  ]);
});

test("stars that are a power or a star stay words", () => {
  for (const words of [
    "2**10 = 1024, 2**20 = 1M", "n**2 + m**2", "2**10*4**2", "a**b and c**d", "a*b and c*d", "(x+1)**2 + (y)**2",
    "2**(n+1) + 3**(m)", "SELECT COUNT(*) or SUM(*)",
  ]) {
    assert.deepEqual(blocksOf(words), [text(words)], words);
    assert.deepEqual(blocksOf(words, true), [text(words)], words);
  }
  assert.deepEqual(blocksOf("**O(n**2)** and **Cache**s"), [text({ bold: ["O(n**2)"] }, " and ", { bold: ["Cache"] }, "s")]);
});

test("a backslash gives the sign itself, outside code", () => {
  assert.deepEqual(blocksOf("\\*a\\* \\_b\\_ \\[[p1|c]] \\| \\`d\\`"), [text("*a* _b_ [[p1|c]] | `d`")]);
  assert.deepEqual(blocksOf("`\\*`"), [text({ code: "\\*" })]);
  assert.deepEqual(blocksOf("| a |\n|-|\n| \\`x \\| y |"), [{ is: "table", head: [["a"]], rows: [[["`x | y"]]] }]);
});

test("what is still coming is held back or closed, so that nothing flickers", () => {
  const same = (begun, shown) => assert.deepEqual(blocksOf(begun, true), blocksOf(shown), JSON.stringify(begun));
  for (const more of ["\n-", "\n- ", "\n**", "\n  -", "\n2.", "\n#", "\n`", "\n\n|", "\n- **", "\n- [[p3|"]) same(`- a${more}`, "- a");
  same("1. ", "");
  same("- ", "");
  same("| A |\n|-|\n| 1 |\n|", "| A |\n|-|\n| 1 |");
  for (const begun of ["| Part | Why", "| Part | Why |", "| Part | Why |\n", "| Part | Why |\n|", "| Part | Why |\n|:"]) same(begun, "");
  for (const begun of ["|-", "|---|", "|---|:"]) same(`| A | B |\n${begun}`, "| A | B |\n|-|-|");
  same("- a\n  | A |", "- a");
  same("- **Cach", "- **Cach**");
  same("**Cache*", "**Cache**");
  same("Some *it", "Some *it*");
  same("Run `db.ge", "Run `db.ge`");
  same("Run `", "Run ");
  same("**a `b", "**a `b`**");
  same("a **", "a ");
  // Only the last block: an earlier one is as it will stay.
  same("**a\n\nb", "**a\n\nb");
});

test("HTML and web links stay the words that were written", () => {
  for (const words of ["<img src=x onerror=alert(1)>", "[a](http://x)", "see http://x.io/a_b_c"]) {
    assert.deepEqual(blocksOf(words), [text(words)], words);
  }
});

const SAMPLE = [
  "# Title", "", "Some **bold [[p1|Redis]]** and `code **` with *it* and _it_.", "", "- one", "  - in", "1. two",
  "   ```py", "   x = '[['", "   ```", "", "| A | B |", "|---|---|", "| [[p2|Kafka]] | ***x*** |", "", "```", "**", "```", "<b>",
].join("\n");

const ANSWER = [
  "## Where it breaks", "", "The **[[p1|Link service]]** reads `links.get(code)` on *every* call, so put [[p2|Redis]] in front.", "",
  "- **Cache aside:** read [[p2|Redis]] first", "  - then the store", "  - fill it with a `ttl`", "- **Stampede:** one lock per key", "",
  "1. Measure the hit rate", "2. Add the cache", "", "   ```sh", "   redis-cli info stats", "   ```", "3. Watch `p99`", "",
  "| Part | Why |", "|---|:--:|", "| [[p2|Redis]] | **fast** reads |", "| [[p3|Kafka]] | _later_ |", "", "```js",
  "const a = b ** 2; // [[x]] |", "```", "", "1. Then ask what [[p3|Kafka]] is for.",
].join("\n");

/** Every string of words that a block shows, without its code. */
const strings = (blocks) => blocks.flatMap((block) => {
  const of = (inline) => inline.flatMap((x) => (typeof x === "string" ? [x] : "part" in x ? [x.words] : "code" in x ? [] : of(x.bold ?? x.italic)));
  if (block.is === "code") return [];
  if (block.is === "list") return block.items.flatMap((one) => [...of(one.of), ...strings(one.under)]);
  if (block.is === "table") return [...block.head, ...block.rows.flat()].flatMap(of);
  return of(block.of);
});

/** How many letters and digits are drawn, code included. */
const drawn = (value, key = "") => {
  if (typeof value === "string") return ["is", "part"].includes(key) ? 0 : (value.match(/[\p{L}\p{N}]/gu)?.length ?? 0);
  if (!value || typeof value !== "object") return 0;
  return Object.entries(value).reduce((sum, [name, inner]) => sum + drawn(inner, name), 0);
};

test("no beginning of an answer shows a raw sign or takes words back", () => {
  let before = 0;
  for (let end = 0; end <= ANSWER.length; end++) {
    const begun = ANSWER.slice(0, end);
    const blocks = blocksOf(begun, true);
    const at = JSON.stringify(begun.slice(-30));
    for (const words of strings(blocks)) {
      assert.doesNotMatch(words.trim(), /(\*\*|\||\[\[|\])$|^([-*_#`[]+|\d+\.)$/, `${at} shows ${JSON.stringify(words)}`);
    }
    assert.ok(drawn(blocks) >= before, `${at} takes words back`);
    before = drawn(blocks);
  }
  assert.deepEqual(blocksOf(ANSWER.slice(0, ANSWER.length), false), blocksOf(ANSWER));
  assert.deepEqual(blocksOf(ANSWER, true), blocksOf(ANSWER));
});

// No ratio of two short times: a busy Mac upsets those. Each input is so large that a reader whose time grows
// with the square of the length takes seconds, and the limit lies far above what a linear one takes.
const long = (piece, length) => piece.repeat(Math.ceil(length / piece.length)).slice(0, length);

/** Passes as soon as one of three runs is under `limit`: the fastest of them is what counts. */
const quick = (words, limit, name) => {
  for (const coming of [false, true]) {
    const runs = [];
    while (runs.length < 3 && !runs.some((ms) => ms < limit)) {
      const started = performance.now();
      blocksOf(words, coming);
      runs.push(performance.now() - started);
    }
    assert.ok(runs.some((ms) => ms < limit), `${name}, coming ${coming}: ${runs.map(Math.round).join(", ")} ms, over ${limit}`);
  }
};

test("a long answer is read in no time", () => {
  quick(long(`${ANSWER}\n\n`, 1_000_000), 1500, "a realistic answer");
});

test("openers of a link that never ends are not looked through again and again", () => {
  const openers = long("[[a|", 1_000_000);
  // Without an id, each looks for the end of its line. With one, for that and for "]]".
  quick(long("[[a", 1_000_000), 700, "no id");
  quick(openers, 700, "no end");
  quick(`${openers}]]`, 700, "one end, far off");
  // A table's head, where the cells are parted first.
  quick(`|${openers}|\n|-|`, 700, "in a row");
});

test("nothing that is written takes far longer than its length", () => {
  const hostile = [
    "**a ", "*a ", "_a ", "` ", "`a``b```", "[[", "]]", "|", "- ", " ", "#", "a|b\n-|-\n", "```\n",
    "- a\n", "  - a\n", "- a\n  | a |\n  |-|\n", "*a **b _c ", "\\", "(*)", "1. x\n     - y\n",
  ];
  for (const piece of hostile) quick(long(piece, 100_000), 700, JSON.stringify(piece));
  quick(long(`${"|a".repeat(64)}|\n${"|-".repeat(64)}|\n${"|x|\n".repeat(10000)}`, 40_000), 700, "a wide table");
  quick(`- ${" ".repeat(100_000)}\u2028x`, 700, "spaces");
});

test("signs that open again and again do not nest without end", () => {
  const depth = (of) => Math.max(0, ...of.map((x) => (typeof x === "string" ? 0 : 1 + depth(x.bold ?? x.italic ?? []))));
  const [block] = blocksOf("*a ".repeat(3000) + "b* ".repeat(3000));
  assert.ok(depth(block.of) <= 8);
});
