// One chat while its board is open: what it asks of Rust, and when. What comes of it is worked out in talk.ts. It is no part of
// React, so that a word that comes draws the chat anew and not the canvas beside it.
import { errorText } from "../api/tauri.ts";
import type { ChatMessage, ChatReply, ChatText, Design, SendChat } from "../api/types.ts";
import { isOpen, newestOpen, next, type Happening, type Settled, type Talk } from "./talk.ts";
import { leftOutWords } from "./words.ts";

/** A question on its way out. Which board it is about is for whoever sends it. */
export type Question = Omit<SendChat, "board_id">;
/** What else there is to a question that a button asked. */
export type Pressed = {
  /** It has the words of a button, which do not come into the box when it fails. */
  isPressed: boolean;
  /** Gives the print of what goes out with it, by the design that does. */
  print?: ((design: Design) => string | null) | undefined;
  /** Called when Claude has written the steps that teach a stage. They are in the library then, and never in the chat. */
  onTaught?: () => void;
  /** It is the press on "Explain" under what was proposed last. The answer proposes nothing. */
  explains?: boolean | undefined;
};
export type ChatPorts = {
  load: () => Promise<ChatMessage[]>;
  /** Asks, and hands over each piece of the answer as it comes. It ends when the answer is kept. */
  send: (question: Question, hear: (piece: ChatText) => void) => Promise<ChatReply>;
  stop: (id: string) => Promise<unknown>;
  clear: () => Promise<unknown>;
  /** Notes in the library what became of the proposal of this message. */
  settle: (message: string, state: Settled) => Promise<unknown>;
  newId: () => string;
  /** Calls back when the screen is drawn next. */
  soon: (then: () => void) => void;
  /** A question that went out has failed, or something else than Stop has ended its answer: how Claude stands may be the reason. */
  failed: () => void;
};

export type ChatNow = Talk & {
  /** "unread": the library could not be read, and `why` says so. Nothing is asked before the chat is "ready". */
  state: "reading" | "ready" | "unread";
  why: string;
  /** The elements that the ids in the answer that is coming mean. A message that is kept has its own. */
  parts: Readonly<Record<string, string>>;
  /** Stop was pressed, and the answer has not ended yet. */
  isStopping: boolean;
  isClearing: boolean;
  /**
   * The message whose proposal is marked on the board while the chat shows, on every canvas that the board gets. One at a time: the newest,
   * for as long as it can be applied, or an older one that the learner has asked for.
   */
  shown: string | null;
};

export type Chat = ReturnType<typeof createChat>;

export function createChat(ports: ChatPorts) {
  let now: ChatNow = { messages: [], draft: "", asking: null, notice: "", state: "reading", why: "", parts: {}, isStopping: false, isClearing: false, shown: null };
  const watching = new Set<() => void>();
  /** The older one that the learner has asked for, until there is a newer one than there was then. */
  let called: string | null = null;
  const shownIn = (messages: readonly ChatMessage[]): string | null => (messages.find((message) => message.id === called && isOpen(message)) ?? newestOpen(messages))?.id ?? null;
  const show = (change: Partial<ChatNow>) => {
    now = { ...now, ...change };
    now.shown = shownIn(now.messages);
    for (const changed of [...watching]) changed();
  };
  const tell = (happening: Happening, change: Partial<ChatNow> = {}) => show({ ...next(now, happening), ...change });

  /** Only the newest reading counts: React's development mode asks for two. */
  let readings = 0;
  /** Whether the question that is under way has gone out. Before that there is nothing in Rust to stop. */
  let isOut = false;
  /** What has come of the answer since the screen was drawn last. */
  let waiting: { id: string; text: string; again: boolean } | null = null;

  const draw = () => {
    const piece = waiting;
    waiting = null;
    if (piece && now.asking?.id === piece.id) tell({ is: "text", ...piece });
  };
  const hear = ({ request_id: id, text, again }: ChatText) => {
    if (now.asking?.id !== id) return;
    if (!waiting) ports.soon(draw);
    const before = waiting?.id === id && !again ? waiting : { text: "", again };
    waiting = { id, text: before.text + text, again: before.again };
  };
  const ended = { isStopping: false };

  return {
    get: () => now,
    watch(changed: () => void): () => void {
      watching.add(changed);
      return () => void watching.delete(changed);
    },

    /** Reads what was said, once: after that only this page adds to it. A board that is opened again finds its chat as it was. */
    async load(): Promise<void> {
      if (now.state === "ready") return;
      const mine = ++readings;
      show({ state: "reading", why: "" });
      try {
        const messages = await ports.load();
        if (mine === readings) tell({ is: "loaded", messages }, { state: "ready" });
      } catch (e) {
        if (mine === readings) show({ state: "unread", why: errorText(e) });
      }
    },

    type: (draft: string) => tell({ is: "typed", draft }),
    /** Something about the chat that did not work, to be read above the box. */
    say: (notice: string) => show({ notice }),

    /**
     * `read` gives the board as it is by then: a text that is being typed on it ends first. The question shows meanwhile. When it
     * fails nothing goes out. Gives the messages that were kept, and [] when nothing was.
     */
    async ask(question: string, read: () => Promise<Design>, about: SendChat["about"] = null, { isPressed, print, onTaught, explains = false }: Pressed = { isPressed: about !== null && about.aim !== "ask" }): Promise<ChatMessage[]> {
      if (now.asking || now.state !== "ready" || now.isClearing || !question.trim()) return [];
      const id = ports.newId();
      isOut = false;
      tell({ is: "sent", id, question, isPressed }, { parts: {}, isStopping: false });
      try {
        const design = await read();
        if (now.isStopping) {
          tell({ is: "answered", id, messages: [], notice: "" }, ended);
          return [];
        }
        const things = [design.pieces, design.groups, design.drawn, design.links].flat();
        show({ parts: Object.fromEntries(things.map((thing) => [thing.id, thing.element])) });
        isOut = true;
        const of = about && print ? { ...about, print: print(design) } : about;
        const { messages, left_out, taught } = await ports.send({ request_id: id, text: question, design, about: of, explains }, hear);
        const isEndedElsewhere = messages.at(-1)?.ended === "stopped" && !now.isStopping;
        if (newestOpen(messages)) called = null;
        tell({ is: "answered", id, messages, notice: messages.length ? leftOutWords(left_out) : "" }, ended);
        if (isEndedElsewhere) ports.failed();
        if (taught) onTaught?.();
        return messages;
      } catch (e) {
        tell({ is: "failed", id, why: errorText(e) }, ended);
        if (isOut) ports.failed();
        return [];
      }
    },

    /** Ends the answer that is coming. What came is kept, and the question with it. */
    stop(): void {
      const id = now.asking?.id;
      if (id === undefined || now.isStopping) return;
      show({ isStopping: true });
      if (!isOut) return;
      ports.stop(id).catch((e: unknown) => {
        if (now.asking?.id === id) show({ isStopping: false, notice: errorText(e) });
      });
    },

    /** Marks the proposal of this message on the board, in place of any other. */
    present: (id: string) => {
      called = id;
      show({});
    },

    /**
     * A proposal was applied or discarded. It is so on the screen from now on, also when the library cannot note it: the
     * drawing has changed by then, and nobody is to apply it twice.
     */
    async settle(id: string, state: Settled): Promise<void> {
      if (!now.messages.some((message) => message.id === id && isOpen(message))) return;
      tell({ is: "settled", id, state });
      try {
        await ports.settle(id, state);
      } catch (e) {
        show({ notice: `BOB could not note that these changes are ${state}. ${errorText(e)} After a new start BOB offers them again: press Discard then.` });
      }
    },

    /** Not while an answer comes: Rust would keep that answer, and its question, in the empty chat. */
    async clear(): Promise<void> {
      if (now.asking || now.isClearing) return;
      show({ isClearing: true });
      try {
        await ports.clear();
        tell({ is: "cleared" }, { isClearing: false });
      } catch (e) {
        show({ isClearing: false, notice: errorText(e) });
      }
    },
  };
}
