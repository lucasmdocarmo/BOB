// Reads what the Claude Code program prints and picks out the findings, noting when each one was whole.

const LEVELS = ["suggestion", "warning", "mistake", "critical"];
const TEXTS = ["title", "why", "fix", "hook", "state"];
const CREDITS = "your plan's limit is reached, and usage credits are paying";

function parse(line) {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

function isFinding(value) {
  return (
    LEVELS.includes(value?.level) &&
    Array.isArray(value.on) &&
    value.on.every((id) => typeof id === "string") &&
    TEXTS.every((key) => typeof value[key] === "string")
  );
}

/** One turn: collects the answer's text as it comes and settles once, when the turn ends. */
function createTurn(now, start) {
  const nothing = () => ({ firstMs: null, lastMs: null, findings: [], skipped: 0 });
  let found = nothing();
  let retries = 0; // how often Claude Code sent the request again by itself
  let told = false; // whether it said so before the answer that comes next
  let state = "none"; // of the answer: "none", "begun" or "whole"
  let text = "";
  let unread = ""; // the answer's last line, as far as it has come
  let textMs = null; // when the newest piece of text came
  let settle;
  const turn = new Promise((resolve) => (settle = resolve));

  function readLine(line) {
    if (!line.trim()) return;
    const value = parse(line);
    if (!isFinding(value)) {
      found.skipped += 1;
      return;
    }
    found.findings.push(value);
    found.firstMs ??= textMs;
    found.lastMs = textMs;
  }

  function add(piece) {
    text += piece;
    textMs = now() - start;
    const lines = (unread + piece).split("\n");
    unread = lines.pop();
    lines.forEach(readLine);
  }

  /** An answer begins. When a connection dropped halfway, the whole answer comes again, and not every repeat is announced. */
  function begin() {
    if (state !== "none" && !told) retries += 1;
    [state, told] = ["begun", false];
    found = nothing();
    text = unread = "";
  }

  // Settling a second time does nothing, so whatever ends a turn first is what counts. The copy keeps out
  // anything that still arrives while a program is being ended. Which finding is the last, only a whole answer tells.
  const end = (error, usage) =>
    settle({ ...found, lastMs: error ? null : found.lastMs, findings: [...found.findings], retries, totalMs: now() - start, error, usage, text });

  function finish(result) {
    const usage = result.usage ?? null;
    if (result.is_error || typeof result.result !== "string") {
      end(result.result || result.errors?.join("; ") || "it reported an error", usage);
      return;
    }
    // The pieces broke off, and Claude Code fetched the answer again in one piece.
    if (state === "begun" && text.trim() !== result.result.trim()) begin();
    if (!text) add(result.result); // no pieces came, only the finished answer
    readLine(unread);
    end(null, usage);
  }

  function again() {
    retries += 1;
    told = true;
  }

  return { turn, begin, add, whole: () => (state = "whole"), finish, again, fail: (message) => end(message, null) };
}

export function createReader({ now, start }) {
  const decoder = new TextDecoder();
  let output = ""; // the program's last line, as far as it has come
  let current = createTurn(now, start);
  let credits = null;

  function readOutput(line) {
    const message = parse(line);
    if (message?.type === "stream_event") {
      if (message.event?.type === "message_start") current.begin();
      if (message.event?.type === "message_stop") current.whole();
      if (message.event?.delta?.type === "text_delta") current.add(message.event.delta.text);
    }
    if (message?.type === "system" && message.subtype === "api_retry") current.again();
    if (message?.type === "rate_limit_event") {
      const { isUsingOverage, overageInUse } = message.rate_limit_info ?? {};
      if (isUsingOverage || overageInUse) current.fail((credits = CREDITS));
    }
    if (message?.type === "result") current.finish(message);
  }

  return {
    feed(chunk) {
      const lines = (output + decoder.decode(chunk, { stream: true })).split("\n");
      output = lines.pop();
      lines.forEach(readOutput);
    },
    /** Ends the turn from outside: no answer in time, or the program stopped. */
    fail: (message) => current.fail(message),
    /** Starts the next turn of a session kept open. */
    next(from) {
      current = createTurn(now, from);
    },
    get turn() {
      return current.turn;
    },
    /** Why nothing more may be sent: usage credits pay. Null as long as the plan does. */
    get credits() {
      return credits;
    },
  };
}
