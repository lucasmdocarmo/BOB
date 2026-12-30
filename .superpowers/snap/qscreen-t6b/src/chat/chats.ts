// The chats of all boards, joined to Rust. No React and nothing of the window's in here, so that Node can try it.
import type { caller } from "../api/commands.ts";
import type { ChatText } from "../api/types.ts";
import { createChat, type Chat } from "./asking.ts";

export type ChatsPorts = {
  call: ReturnType<typeof caller>;
  /** Hands over every piece of every answer from now on. */
  listen: (hear: (piece: ChatText) => void) => Promise<unknown>;
  newId: () => string;
  soon: (then: () => void) => void;
  failed: () => void;
};

export function createChats({ call, listen, newId, soon, failed }: ChatsPorts): (boardId: string) => Chat {
  /** Who hears the pieces of an answer, by the id of its question. */
  const hearing = new Map<string, (piece: ChatText) => void>();
  let listening: Promise<unknown> | null = null;
  /** One listener for the life of the page, never removed, and only once there is a question. Why only one: see main.tsx. */
  const listens = () =>
    (listening ??= listen((piece) => hearing.get(piece.request_id)?.(piece))
      // Without it an answer comes all at once, at its end. The next question tries again.
      .catch(() => void (listening = null)));

  const made = (boardId: string): Chat =>
    createChat({
      load: () => call("chat", { board_id: boardId }),
      async send(question, hear) {
        hearing.set(question.request_id, hear);
        try {
          await listens();
          return await call("send_chat", { ...question, board_id: boardId });
        } finally {
          hearing.delete(question.request_id);
        }
      },
      stop: (id) => call("stop_chat", { request_id: id }),
      clear: () => call("clear_chat", { board_id: boardId }),
      settle: (message_id, state) => call("settle_proposal", { message_id, state }),
      newId,
      soon,
      failed,
    });

  // Each lives for as long as BOB runs. A board that is left keeps what is typed in its box, and a question that ends
  // without an answer after that still finds its way back there.
  const chats = new Map<string, Chat>();
  return (boardId) => {
    const chat = chats.get(boardId) ?? made(boardId);
    chats.set(boardId, chat);
    return chat;
  };
}
