// An answer of Claude's as blocks, for the screens to draw. Never HTML. It is read again with every piece that
// arrives, so it takes any beginning of an answer, and its time grows with the length and no faster. While the
// answer is `coming`, what is only half there is held back or closed, so that nothing flickers between two forms.

export type Inline = string | { bold: Inline[] } | { italic: Inline[] } | { code: string } | { part: string; words: string };
export type Block = { is: "text"; of: Inline[] } | { is: "heading"; of: Inline[] } | { is: "list"; ordered: boolean; start: number; items: { of: Inline[]; under: Block[] }[] }
  | { is: "table"; head: Inline[][]; rows: Inline[][][] } | { is: "code"; text: string };

// No expression here has two neighbours that can take the same characters, so none can run away.
const HEADING = /^ {0,3}#{1,4}[ \t]+([\s\S]*)$/;
const ITEM = /^([ \t]*)(?:[-*]|(\d{1,9})\.)[ \t]+([\s\S]*)$/;
const FENCE = /^([ \t]*)(`{3,})[^`]*$/;
const RULE = /^:?-+:?$/; // one cell of the line of dashes under a table's head
const LINK = /\[\[([A-Za-z0-9]+)\|/y;
const WORD = /[\p{L}\p{N}]/u;
const SPACE = /\s/;
const SIGNS = /[`*_[\\]/;
/** What a backslash before it makes a plain sign. */
const ESCAPED = /[*_[|`]/;
/** `**` between such a sign and a digit is a power, as in 2**10, n**2 and (x+1)**2. */
const BASE = /[\p{L}\p{N})\]]/u;
const DIGIT = /\d/;
/** The words of a link without an id. */
const BARE = /[^[\]|\n]*/y;
const ID = /^[\p{L}\p{N}]*$/u;
/** A line of markers and signs alone: what it will be is not yet to be seen. */
const MARKS = /^(?:[ \t\-*_#`|[\]:>\\]|\d{1,9}(?:\.|$))*$/;
/** A line of dashes under a table's head, as far as it has come. */
const RULING = /^:?-*:?$/;
/** Every row is filled to the head's number of cells, so a head without end would cost its length in every row. */
const COLUMNS = 64;
/** How many signs may be open at once. It bounds how deep the screens have to draw. */
const OPEN = 8;

export function blocksOf(text: string, coming = false): Block[] {
  const lines = text.split(/\r?\n/);
  if (coming) holdBack(lines);
  const blocks: Block[] = [];
  let words: string[] = []; // the lines of the paragraph that is being read
  let after = 0; // the line after the paragraph's last
  /** Whether what ends before line `end` is the end of an answer that is still coming. */
  const last = (end: number) => coming && end === lines.length;
  const paragraph = () => {
    if (words.length) blocks.push({ is: "text", of: inline(words.join("\n"), last(after)) });
    words = [];
  };

  for (let i = 0; i < lines.length; ) {
    const line = lines[i] ?? "";
    const heading = HEADING.exec(line);
    const item = ITEM.exec(line);
    let head: string[] | null = null;
    if (!line.trim()) {
      paragraph();
      i++;
    } else if (FENCE.test(line)) {
      paragraph();
      const code = fenced(lines, i);
      blocks.push({ is: "code", text: code.text });
      i = code.end;
    } else if (heading) {
      paragraph();
      i++;
      blocks.push({ is: "heading", of: inline(heading[1] ?? "", last(i)) });
    } else if (item && (!words.length || item[2] === undefined || Number(item[2]) === 1)) {
      // Only a list that starts at 1 breaks into a paragraph: a line may well start with a year.
      paragraph();
      const list = listed(lines, i, coming);
      blocks.push(list.block);
      i = list.end;
    } else if ((head = headOf(lines, i, coming))) {
      paragraph();
      const table = tabled(lines, i, head, coming, 0);
      blocks.push(table.block);
      i = table.end;
    } else if (coming && i === lines.length - 1 && line.trimStart().startsWith("|")) {
      i++; // it may be a table's head: that shows with the line of dashes
    } else {
      words.push(line);
      after = ++i;
    }
  }
  paragraph();
  return coming ? blocks.filter(filled) : blocks;
}

/** Takes off the end of a coming answer the empty lines, and a last line that is only a marker or a sign. */
function holdBack(lines: string[]): void {
  const blank = () => {
    while (lines.length && !lines.at(-1)?.trim()) lines.pop();
  };
  blank();
  const end = lines.at(-1) ?? "";
  // Dashes under a line with bars make a table of it, so they stay.
  const ruling = end.includes("-") && lines.at(-2)?.includes("|") && cellsOf(end)?.every((cell) => RULING.test(cell));
  if (!ruling && MARKS.test(end)) lines.pop();
  blank();
}

/** Whether a block has anything to show. What has no words yet is left out of a coming answer. */
function filled(block: Block): boolean {
  if (block.is === "code" || block.is === "table") return true;
  if (block.is !== "list") return block.of.length > 0;
  block.items = block.items.filter((item) => {
    item.under = item.under.filter(filled);
    return item.of.length > 0 || item.under.length > 0;
  });
  return block.items.length > 0;
}

/** The table whose head is at `from`. Its rows are indented more than `beyond`: inside a list item they must be. */
function tabled(lines: string[], from: number, head: string[], coming: boolean, beyond: number): { block: Block; end: number } {
  const rows: Inline[][][] = [];
  let i = from + 2;
  for (; i < lines.length; i++) {
    const row = lines[i] ?? "";
    if (beyond && row.length - row.trimStart().length <= beyond) break;
    const cells = row.includes("|") && !FENCE.test(row) && !HEADING.test(row) && !ITEM.test(row) ? cellsOf(row) : null;
    if (!cells) break;
    // The answer ends inside the last cell that was written, unless a bar has closed it.
    // (A bar that is still in the last cell is that of a link, not one that closed it.)
    const closed = row.trimEnd().endsWith("|") && !cells.at(-1)?.endsWith("|");
    const open = coming && i === lines.length - 1 && !closed ? cells.length - 1 : -1;
    rows.push(head.map((_, column) => inline(cells[column] ?? "", column === open)));
  }
  return { block: { is: "table", head: head.map((cell) => inline(cell)), rows }, end: Math.min(i, lines.length) };
}

/** The code that the fence at `from` opens, to its closing line or to the end of what has come. */
function fenced(lines: string[], from: number): { text: string; end: number } {
  const [, indent = "", ticks = ""] = FENCE.exec(lines[from] ?? "") ?? [];
  const code: string[] = [];
  let i = from + 1;
  for (; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const closing = line.trim();
    if (closing.length >= ticks.length && /^`+$/.test(closing)) {
      i++;
      break;
    }
    // The fence's own indent is not part of the code.
    let cut = 0;
    while (cut < indent.length && (line[cut] === " " || line[cut] === "\t")) cut++;
    code.push(line.slice(cut));
  }
  return { text: code.join("\n"), end: i };
}

type Sub = { ordered: boolean; start: number; items: string[]; indent: number };
type Under = Sub | { block: Block } | { words: string };
type Item = { words: string; under: Under[] };

/** The list that starts at `from`, with one level inside: whatever is indented further goes there too. */
function listed(lines: string[], from: number, coming: boolean): { block: Block; end: number } {
  const first = ITEM.exec(lines[from] ?? "");
  const base = first?.[1]?.length ?? 0;
  const ordered = first?.[2] !== undefined;
  const items: Item[] = [];
  let i = from;
  let apart = false; // an empty line came before this one
  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (!line.trim()) {
      apart = true;
      i++;
      continue;
    }
    const indent = line.length - line.trimStart().length;
    const match = ITEM.exec(line);
    const last = items.at(-1);
    const inside = last !== undefined && indent >= base + 2;
    const under = last?.under.at(-1);
    const sub = under && "items" in under ? under : undefined;
    let head: string[] | null = null;
    if (match) {
      const itsOrder = match[2] !== undefined;
      const words = match[3] ?? "";
      if (inside) {
        // A third level joins the second when both have bullets. With numbers it would upset the count, so it
        // stays words of the item above, marker and all.
        const deeper = sub !== undefined && indent >= sub.indent + 2;
        if (deeper && (itsOrder || sub.ordered)) sub.items.push(`${sub.items.pop() ?? ""}\n${line.trim()}`);
        else if (sub && (deeper || sub.ordered === itsOrder)) sub.items.push(words);
        else last.under.push({ ordered: itsOrder, start: Number(match[2] ?? 1), items: [words], indent });
      } else if (itsOrder === ordered) {
        items.push({ words, under: [] });
      } else break;
    } else if (inside && FENCE.test(line)) {
      const code = fenced(lines, i);
      last.under.push({ block: { is: "code", text: code.text } });
      i = code.end;
      apart = false;
      continue;
    } else if (last && indent > base && (head = headOf(lines, i, coming))) {
      const table = tabled(lines, i, head, coming, base);
      last.under.push({ block: table.block });
      i = table.end;
      apart = false;
      continue;
    } else if (coming && i === lines.length - 1 && indent > base && line.trimStart().startsWith("|")) {
      i++; // as outside a list: perhaps a table's head
      continue;
    } else if (last && indent > base && !HEADING.test(line)) {
      // More words of the item above.
      const more = line.trim();
      if (!apart && sub) sub.items.push(`${sub.items.pop() ?? ""}\n${more}`);
      else if (!apart && under && "words" in under) under.words += `\n${more}`;
      else if (apart || under) last.under.push({ words: more });
      else last.words += `\n${more}`;
    } else break;
    apart = false;
    i++;
  }
  // The words that the answer ends in, if it ends in this list and is still coming.
  const ends = coming && i === lines.length;
  const inner = (under: Under, tail: boolean): Block => {
    if ("block" in under) return under.block;
    if ("words" in under) return { is: "text", of: inline(under.words, tail) };
    const { ordered, start, items } = under;
    return { is: "list", ordered, start, items: items.map((words, n) => ({ of: inline(words, tail && n === items.length - 1), under: [] })) };
  };
  const whole = items.map(({ words, under }, n) => {
    const tail = ends && n === items.length - 1;
    return { of: inline(words, tail && !under.length), under: under.map((one, m) => inner(one, tail && m === under.length - 1)) };
  });
  return { block: { is: "list", ordered, start: Number(first?.[2] ?? 1), items: whole }, end: Math.min(i, lines.length) };
}

/** The cells of a table's head at `at`, when the line under it is one of dashes. */
function headOf(lines: string[], at: number, coming: boolean): string[] | null {
  const line = lines[at] ?? "";
  const under = lines[at + 1];
  if (!line.includes("|") || !under?.includes("|")) return null;
  const dashes = coming && at + 2 === lines.length && under.includes("-") ? RULING : RULE;
  if (!cellsOf(under)?.every((cell) => dashes.test(cell))) return null;
  return cellsOf(line);
}

/** A row's cells. A bar inside code or inside a link to a part does not end one. */
function cellsOf(line: string): string[] | null {
  const row = line.trim();
  const closing = tickRuns(row);
  const cells: string[] = [];
  let cell = "";
  let from = 0; // where what is not yet in `cell` starts
  let close = -1; // the next "]]", once it was looked for
  let opening = -1; // the next "[[", likewise
  let bars = 0;
  for (let i = 0; i < row.length; ) {
    LINK.lastIndex = i;
    if (row[i] === "`") {
      const length = runLength(row, i);
      const end = closing(i + length, length);
      i = end < 0 ? i + length : end + length;
    } else if (LINK.test(row)) {
      const words = LINK.lastIndex;
      if (close < words) close = indexFrom(row, "]]", words);
      if (opening < words) opening = indexFrom(row, "[[", words);
      i = close < Infinity && close < opening ? close + 2 : words;
    } else if (row[i] === "\\" && (row[i + 1] === "`" || row[i + 1] === "[")) {
      i += 2; // the sign itself: it starts no code and no link
    } else if (row.startsWith("\\|", i)) {
      cell += `${row.slice(from, i)}|`;
      from = i += 2;
    } else if (row[i] === "|") {
      bars++;
      if (i > 0) cells.push((cell + row.slice(from, i)).trim());
      if (cells.length > COLUMNS) return null;
      cell = "";
      from = ++i;
    } else i++;
  }
  if (from < row.length) cells.push((cell + row.slice(from)).trim());
  return bars && cells.length && cells.length <= COLUMNS ? cells : null;
}

const indexFrom = (text: string, sought: string, from: number) => {
  const at = text.indexOf(sought, from);
  return at < 0 ? Infinity : at;
};

function runLength(text: string, at: number): number {
  let end = at;
  while (text[end] === text[at]) end++;
  return end - at;
}

/** Where the next run of just so many backticks starts, at or after `from`; -1 for none. Asked from left to right. */
function tickRuns(text: string): (from: number, length: number) => number {
  const runs = new Map<number, { at: number[]; next: number }>();
  for (let i = text.indexOf("`"); i >= 0; ) {
    const length = runLength(text, i);
    const same = runs.get(length);
    if (same) same.at.push(i);
    else runs.set(length, { at: [i], next: 0 });
    i = text.indexOf("`", i + length);
  }
  return (from, length) => {
    const same = runs.get(length);
    if (!same) return -1;
    while ((same.at[same.next] ?? Infinity) < from) same.next++;
    return same.at[same.next] ?? -1;
  };
}

type Sign = "**" | "*" | "_";

/** The words of one paragraph, item or cell. With `coming` they are the end of an answer that is still coming. */
function inline(text: string, coming = false): Inline[] {
  // Most cells and many lines have no sign at all, and a table can hold very many empty ones.
  if (!SIGNS.test(text)) return text ? [text] : [];
  const out: Inline[] = [];
  const open: { sign: Sign; at: number }[] = []; // `at`: where the sign lies in `out`, as words until it is closed
  const waiting = { "**": 0, "*": 0, _: 0 };
  const closing = tickRuns(text);
  let close = -1; // the next "]]", once it was looked for
  let opening = -1; // the next "[[", likewise
  let newline = -1; // the next end of a line, likewise
  let linking = false; // the text ends inside a link
  let plain = 0; // where the words that are not yet in `out` start

  const flush = (to: number) => {
    if (to > plain) out.push(text.slice(plain, to));
  };

  const node = (mark: Sign, inside: Inline[]): Inline => (mark === "**" ? { bold: inside } : { italic: inside });

  /** One sign of emphasis: it ends what it opened before, or it opens, or it is words. A `dangling` one, at the
   *  end of what has come, is held back instead of shown as it is. */
  const sign = (mark: Sign, canOpen: boolean, canClose: boolean, dangling: boolean) => {
    if (canClose && waiting[mark]) {
      // Signs that were opened after this one and never closed stay words.
      for (let top = open.pop(); top; top = open.pop()) {
        waiting[top.sign]--;
        if (top.sign !== mark) continue;
        const inside = out.splice(top.at + 1);
        out[top.at] = node(mark, inside);
        return;
      }
    }
    if (canOpen && open.length < OPEN) {
      open.push({ sign: mark, at: out.length });
      waiting[mark]++;
    } else if (dangling) return;
    out.push(mark);
  };

  for (let i = 0; i < text.length; ) {
    const char = text[i];
    if (char === "\\" && ESCAPED.test(text[i + 1] ?? "")) {
      flush(i);
      plain = i + 1;
      i += 2;
    } else if (char === "`") {
      const length = runLength(text, i);
      const end = closing(i + length, length);
      if (end >= 0) {
        flush(i);
        let code = text.slice(i + length, end);
        // One space on each side lets code start or end with a backtick.
        if (code.startsWith(" ") && code.endsWith(" ") && code.trim()) code = code.slice(1, -1);
        out.push({ code });
        plain = i = end + length;
      } else if (coming) {
        // Closed for now: the rest is code.
        flush(i);
        const code = text.slice(i + length);
        if (code.trim()) out.push({ code });
        plain = i = text.length;
      } else i += length;
    } else if (char === "[" && text[i + 1] === "[" && WORD.test(text[i + 2] ?? "")) {
      // What looks like a link: whole, or at the very end of what has come. All else stays as written.
      LINK.lastIndex = i;
      const part = LINK.exec(text)?.[1];
      if (newline < i) newline = indexFrom(text, "\n", i);
      if (part !== undefined) {
        const from = LINK.lastIndex;
        if (close < from) close = indexFrom(text, "]]", from);
        if (opening < from) opening = indexFrom(text, "[[", from);
        if (close < opening && close < newline) {
          flush(i);
          if (close > from) out.push({ part, words: text.slice(from, close) });
          plain = i = close + 2;
        } else if (coming && opening === Infinity && newline === Infinity) {
          flush(i);
          linking = true;
          plain = i = from; // its words so far are read as any others
        } else i++;
      } else {
        BARE.lastIndex = i + 2;
        BARE.exec(text);
        const end = BARE.lastIndex;
        const words = text.slice(i + 2, end);
        if (text.startsWith("]]", end)) {
          flush(i);
          out.push(words);
          plain = i = end + 2;
        } else if (coming && (end === text.length || (end === text.length - 1 && text[end] === "]"))) {
          flush(i);
          // An id that is still coming shows nothing yet.
          if (end < text.length || !ID.test(words)) out.push(words);
          plain = i = text.length;
        } else i++;
      }
    } else if (coming && char === "[" && (text.slice(i) === "[[" || (i === text.length - 1 && !WORD.test(text[i - 1] ?? " ")))) {
      flush(i); // a link that is about to start
      plain = i = text.length;
    } else if (coming && char === "\\" && i === text.length - 1) {
      flush(i);
      plain = i = text.length;
    } else if (char === "*" || char === "_") {
      const length = runLength(text, i);
      const before = text[i - 1] ?? " ";
      const after = text[i + length] ?? " ";
      const dangling = coming && i + length === text.length;
      // Bold may end inside a word, italic may not: snake_case_name and 2*3*4 stay.
      const canOpen = !SPACE.test(after);
      const canClose = !SPACE.test(before);
      const italicOpens = canOpen && !WORD.test(before);
      const italicCloses = canClose && !WORD.test(after);
      const power = BASE.test(before) && DIGIT.test(after);
      const boldOpens = canOpen && !power && !WORD.test(before);
      const boldCloses = canClose && !power;
      // A star alone in brackets is the star of SQL.
      const star = char === "*" && length === 1 && before === "(" && after === ")";
      if (star || length > (char === "*" ? 3 : 1)) {
        if (dangling) {
          flush(i);
          plain = i + length;
        }
        i += length;
        continue;
      }
      flush(i);
      if (char === "_" || length === 1) sign(char, italicOpens, italicCloses, dangling);
      else if (length === 2) sign("**", boldOpens, boldCloses, dangling);
      else if (canClose && open.at(-1)?.sign === "*") {
        sign("*", italicOpens, italicCloses, dangling);
        sign("**", boldOpens, boldCloses, dangling);
      } else {
        sign("**", boldOpens, boldCloses, dangling);
        sign("*", italicOpens, italicCloses, dangling);
      }
      plain = i += length;
    } else i++;
  }
  // The one "]" of a link that is about to end is not shown.
  flush(linking && text.endsWith("]") ? text.length - 1 : text.length);
  // What is still open at the end of a coming answer is closed for now. A sign with nothing after it goes.
  for (let top = coming ? open.pop() : undefined; top; top = open.pop()) {
    const inside = out.splice(top.at + 1);
    if (inside.length) out[top.at] = node(top.sign, inside);
    else out.pop();
  }
  return joined(out);
}

/** Words that lie side by side become one. */
function joined(parts: Inline[]): Inline[] {
  const whole: Inline[] = [];
  for (const part of parts) {
    const last = whole.at(-1);
    if (typeof part === "string" && typeof last === "string") whole[whole.length - 1] = last + part;
    else if (typeof part === "string") whole.push(part);
    else if ("bold" in part) whole.push({ bold: joined(part.bold) });
    else if ("italic" in part) whole.push({ italic: joined(part.italic) });
    else whole.push(part);
  }
  return whole;
}
