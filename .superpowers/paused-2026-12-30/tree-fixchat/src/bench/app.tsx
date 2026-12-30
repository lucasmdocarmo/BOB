// The whole of BOB in the bench, with every command of src/api/commands.ts pretended, at
// `bench.html?show=app&claude=<none|signed_out|not_a_plan|key_beside|unknown|plan|credits>&noted=<0|1>`.
// Also: `open=<general|claude|shortcuts>` shows Settings at once, `slow=<ms>` is how long the status takes,
// `fail=1` makes a test and a question fail. `window.benchApp.menu()` does what "Settings..." in the menu does, and
// `window.benchApp.last` is what Claude was asked last: a question, or an own challenge that it writes.
// For the questions of system design (`attempt=`, `save=fails`), see questions.ts.
// `theme=light` is the look of the page that was chosen, and `board=dark` that of new boards.
// `lesson=<id>` gives this question the sample lesson.
// Nothing here reaches Claude, and nothing is kept: every load starts afresh.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { emit } from "@tauri-apps/api/event";
import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";
import type { Commands } from "../api/commands.ts";
import { DARK } from "../canvas/scene.ts";
import { packs } from "../api/packs.ts";
import type { BoardSummary, ChatMessage, ChatText, ClaudeStatus, Settings, SignIn, Teaching } from "../api/types.ts";
import { App } from "../App.tsx";
import { LESSONS } from "../lesson/going.ts";
import { listenForSettings } from "../settings/listen.ts";
import { openSettings, settings as chosen, type Section } from "../settings/store.ts";
import { followTheme } from "../settings/theme.ts";
import { HELD_BACK, answerAbout, answerFor } from "./chat.ts";
import { handOn } from "./hand.ts";
import { mend, pretendQuestions } from "./questions.ts";
import { taughtNow } from "./steps.ts";
import { standStill } from "./still.ts";
import { SAMPLE } from "./sampleLesson.ts";
import { BOARDS } from "./scenarios.ts";
import "../styles/base.css";
import "../styles/home.css";
import "../styles/board.css";

declare global {
  interface Window {
    benchApp?: { menu(): Promise<void>; mend(): void; hand: typeof handOn; last: Asked | null };
    /** Of a scenario that shows the app in a frame. It keeps the library itself, which so outlives a new start of that page. */
    benchLibrary?: Library;
    /** Tells the page of the app what comes of an answer. The library calls it, and can be out of that page's frame. */
    benchTells?: (piece: ChatText) => Promise<void>;
  }
}

type Asked = Commands["send_chat"]["ask"] | Commands["write_challenge"]["ask"];

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const nowSeconds = () => Math.floor(Date.now() / 1000);
const choices = (...all: [string, string][]) => all.map(([id, name]) => ({ id, name }));

const SENTENCES: Record<Exclude<SignIn["is"], "plan">, string> = {
  signed_out: "Claude Code is signed out. Open Terminal, type claude auth login, and sign in with your Claude account.",
  not_a_plan: "Claude Code is not signed in with a Claude plan that is paid for already (Pro, Max or Team). BOB uses nothing else, so that nothing is billed beyond your plan. Open Settings to see what to do.",
  key_beside: "Claude Code has an API key besides your Claude plan, and could use it. BOB asks nothing until the key is gone. Open Settings to see what to do.",
  unknown: "Claude Code did not say how it is signed in. Ask again in a moment, or open Settings.",
};

type Kept = BoardSummary & { scene: string };

type Library = { [K in keyof Commands]: (ask: Commands[K]["ask"]) => Commands[K]["gives"] | Promise<Commands[K]["gives"]> };

export function library(query: URLSearchParams): Library {
  const how = query.get("claude") ?? "plan";
  const fails = query.get("fail") === "1";
  const slow = Number(query.get("slow") ?? 300);
  let credits = how === "credits";
  let requests = 3;

  const signIn = (): SignIn | null => {
    if (how === "none") return null;
    if (how === "signed_out" || how === "not_a_plan" || how === "key_beside" || how === "unknown") return { is: how };
    return { is: "plan", plan: "Max" };
  };
  const status = (): ClaudeStatus => ({ program: how === "none" ? null : "/opt/homebrew/bin/claude", sign_in: signIn(), credits, paid_by: credits ? "credits" : null, requests_today: requests, recorded: false });
  /** Why a question cannot be asked now, as Rust would say it. */
  const refused = (): string | null => {
    if (credits) return HELD_BACK;
    if (how === "none") return "BOB could not find Claude Code on this Mac. Open Settings to see how to get it.";
    const is = signIn()?.is;
    if (is && is !== "plan") return SENTENCES[is];
    return fails ? "Claude is very busy right now. Try again in a moment." : null;
  };

  const settings: Settings = {
    model: "opus",
    effort: "medium",
    language: "en",
    tone: "normal",
    theme: query.get("theme") ?? "dark",
    board: query.get("board") ?? "light",
    credits_noted: query.get("noted") === "1",
    models: choices(["sonnet", "Sonnet"], ["opus", "Opus"], ["haiku", "Haiku"]),
    efforts: choices(["low", "Quick"], ["medium", "Standard"], ["high", "Deep"], ["xhigh", "Deeper"], ["max", "Max"]),
    languages: choices(["en", "English"], ["pt", "Português"]),
    tones: choices(["normal", "Normal"], ["academic", "Academic"], ["efficient", "Efficient"], ["professional", "Professional"], ["friendly", "Friendly"]),
    themes: choices(["dark", "Dark"], ["light", "Light"]),
    boards: choices(["light", "White"], ["dark", "Dark"]),
  };

  const board = (id: string, title: string, scene: string): Kept => ({ id, title, scene, version: 1, elements: scene.includes('"elements":[{') ? 1 : 0, updated_at: nowSeconds(), deleted_at: null, attempt: null });
  const boards = [board("b1", "URL shortener", BOARDS["URL shortener"]!()), board("b2", "Payments", "")];
  const summary = ({ scene: _, ...rest }: Kept): BoardSummary => rest;
  const find = (id: string): Kept => {
    const found = boards.find((b) => b.id === id);
    if (!found) throw "There is no such board.";
    return found;
  };
  // Counted on, and not taken from the length: after "Empty Trash" a new board must not get the id of one that is there.
  let lastBoard = boards.length;
  const add = (title: string): Kept => {
    boards.unshift(board(`b${++lastBoard}`, title, settings.board === "dark" ? JSON.stringify({ elements: [], appState: { viewBackgroundColor: DARK } }) : ""));
    return boards[0]!;
  };
  const questions = pretendQuestions(query, boards, add);

  const chats = new Map<string, ChatMessage[]>();
  /** The steps of "Teach Me", by the board and the stage. */
  const taught = new Map<string, Teaching>();
  const stopped = new Set<string>();
  let made = 0;

  /** The answer that src/bench/chat.ts has for the question comes in pieces, and Stop keeps what has come. */
  async function send({ request_id, board_id, text, design, about, explains }: Commands["send_chat"]["ask"]): Promise<Commands["send_chat"]["gives"]> {
    await wait(slow);
    const now = about && questions.answerOf(board_id, about.stage);
    const why = refused();
    if (why) throw why;
    requests += 1;
    const answer = about && now ? answerAbout(about, text, design, now) : answerFor(text, design);
    const tell = (piece: string, again = false) => window.benchTells?.({ request_id, text: piece, again });
    let said = "";
    const come = async (pieces: readonly string[]) => {
      for (const piece of pieces) {
        await wait(30);
        if (stopped.has(request_id)) return;
        said += piece;
        await tell(piece);
      }
    };
    if (answer.before) {
      await come(answer.before);
      said = "";
      await tell("", true);
    }
    await come(answer.pieces);
    for (let left = answer.still ?? 0; left > 0 && !stopped.has(request_id); left -= 50) await wait(50);
    const isStopped = stopped.has(request_id);
    if (answer.fails && !isStopped) throw answer.fails;
    const isToTeach = about?.aim === "teach";
    // As the library has it: a lesson that is not whole leaves nothing, and not the old one worse.
    if (!said || (isToTeach && stopped.has(request_id))) return { messages: [], left_out: 0, taught: false };
    if (isToTeach) taught.set(`${board_id} ${about!.stage}`, taughtNow(about!.stage, about!.print, design));
    const message = (role: ChatMessage["role"], words: string, more: Partial<ChatMessage> = {}): ChatMessage => ({
      id: `m${++made}`,
      role,
      text: words,
      parts: {},
      ended: "whole",
      stage: about?.stage ?? null,
      aim: about?.aim ?? "ask",
      ready: null,
      odd: false,
      proposal: null,
      state: null,
      created_at: nowSeconds(),
      ...more,
    });
    const proposal = isStopped || explains ? null : answer.proposal;
    const ready = isStopped ? null : answer.ready;
    const isWhole = !isStopped && answer.ended === "whole";
    if (about && (ready !== null || (about.aim === "review" && isWhole))) questions.judged(board_id, about.stage, ready, about.print);
    if (about?.aim === "compare" && isWhole) questions.compared(board_id, about.print);
    if (about?.aim === "solve" && isWhole && !proposal) questions.solved(board_id, about.stage);
    const reply = message("claude", said, { parts: answer.parts, ended: isStopped ? "stopped" : answer.ended, ready, proposal, state: proposal && "open" });
    const messages = [message("learner", text), reply];
    chats.set(board_id, [...(chats.get(board_id) ?? []), ...messages]);
    return { messages, left_out: answer.left_out, taught: isToTeach };
  }

  /** Takes two seconds, and tells nobody of it meanwhile. Nothing is kept when it is stopped. */
  async function write({ request_id, question }: Commands["write_challenge"]["ask"]): Promise<Commands["write_challenge"]["gives"]> {
    questions.wanted(question);
    await wait(slow);
    const why = refused();
    if (why) throw why;
    requests += 1;
    for (let left = 2000; left > 0 && !stopped.has(request_id); left -= 50) await wait(50);
    return stopped.has(request_id) ? null : questions.written(question);
  }

  const commands: Library = {
    boards: () => boards.filter((b) => b.deleted_at === null).map(summary),
    add_board: ({ title }) => summary(add(title)),
    rename_board: ({ id, title }) => {
      find(id).title = title.trim();
      return null;
    },
    board: ({ id }) => {
      const { title, version, scene } = find(id);
      return { id, title, version, scene, files: [] };
    },
    save_board: ({ id, scene }) => {
      const kept = find(id);
      Object.assign(kept, { scene, version: kept.version + 1 });
      questions.drawn(kept);
      return { outcome: "saved", version: kept.version, kept_files: [] };
    },
    board_versions: () => [],
    restore_board_version: () => {
      throw "The bench keeps no earlier versions.";
    },
    trash_board: ({ id }) => {
      find(id).deleted_at = nowSeconds();
      return null;
    },
    trashed_boards: () => boards.filter((b) => b.deleted_at !== null).map(summary),
    restore_board: ({ id }) => {
      find(id).deleted_at = null;
      return null;
    },
    empty_trash: () => {
      const gone = boards.filter((b) => b.deleted_at !== null);
      for (const each of gone) boards.splice(boards.indexOf(each), 1);
      return gone.length;
    },
    icon_packs: () => [],
    pack_icons: () => [],
    add_icon_pack: () => null,
    remove_icon_pack: () => null,
    open_pack_page: () => null,
    claude_status: async () => {
      await wait(slow);
      return status();
    },
    retry_claude: async () => {
      await wait(slow);
      credits = false;
      return status();
    },
    test_claude: async () => {
      await wait(1500);
      const why = refused();
      if (why) throw why;
      requests += 1;
      return { text: "Ready.", model: `claude-${settings.model}-5`, checked_ms: 412, answered_ms: 4249, plan_confirmed: true };
    },
    open_claude_page: () => null,
    settings: () => ({ ...settings }),
    change_setting: ({ key, value }) => {
      Object.assign(settings, { [key]: key === "credits_noted" ? value === "true" : value });
      return { ...settings };
    },
    chat: ({ board_id }) => chats.get(board_id) ?? [],
    teaching: ({ board_id, stage }) => taught.get(`${board_id} ${stage}`) ?? null,
    clear_chat: ({ board_id }) => {
      chats.delete(board_id);
      return null;
    },
    send_chat: send,
    stop_chat: ({ request_id }) => {
      stopped.add(request_id);
      return null;
    },
    settle_proposal: ({ message_id, state }) => {
      const isIt = (message: ChatMessage) => message.id === message_id && message.state === "open";
      const [board_id, messages] = [...chats].find(([, each]) => each.some(isIt)) ?? [];
      if (!board_id || !messages) throw "These changes were applied or discarded already.";
      // Copies: the screens hold what this library gave them.
      chats.set(board_id, messages.map((message) => (isIt(message) ? { ...message, state } : message)));
      const { aim, stage } = messages.find(isIt)!;
      if (state === "applied" && aim === "solve" && stage !== null) questions.solved(board_id, stage);
      return null;
    },
    write_challenge: write,
    ...questions.commands,
  };
  return commands;
}

export function showApp(query: URLSearchParams): void {
  standStill(query);
  const taught = query.get("lesson");
  // With `real` it is the lesson that BOB has, for a question whose board the bench can open.
  const real = LESSONS["ticket-sales"]!;
  if (taught) Object.assign(LESSONS, { [taught]: async () => ({ ...(query.has("real") ? await real() : SAMPLE), id: taught }) });
  const commands = window.parent.benchLibrary ?? library(query);
  // On the window whose library it is, because the events of Tauri go to the page that sends them.
  (window.parent.benchLibrary ? window.parent : window).benchTells = (piece) => emit("chat-text", piece);
  let last: Asked | null = null;
  mockWindows("main");
  mockIPC(
    (name, args) => {
      // What the page asks of Tauri itself, such as of its window, has nothing to answer.
      if (name.startsWith("plugin:")) return null;
      const command = commands[name as keyof Commands] as (ask: unknown) => unknown;
      if (!command) throw `The bench has no command "${name}".`;
      const ask = (args as { ask?: unknown } | undefined)?.ask;
      if (name === "send_chat" || name === "write_challenge") last = structuredClone(ask as Asked);
      return command(ask);
    },
    { shouldMockEvents: true },
  );
  packs.load().catch(() => {});
  followTheme(chosen);
  listenForSettings();
  window.addEventListener("focus", () => void emit("tauri://focus", true));
  window.benchApp = {
    menu: () => emit("open-settings"),
    mend,
    hand: handOn,
    get last() {
      return last;
    },
  };

  const root = document.getElementById("root");
  if (root) {
    createRoot(root).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  }
  const open = query.get("open");
  if (open === "general" || open === "claude" || open === "shortcuts") openSettings(open satisfies Section);
}
