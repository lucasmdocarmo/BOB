// The chat of the board that is open.
import { useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { call } from "../api/tauri.ts";
import type { ChatText } from "../api/types.ts";
import { claude } from "../claude/status.ts";
import { stamp } from "../pieces/bob.ts";
import type { Chat } from "./asking.ts";
import { createChats } from "./chats.ts";

const chatOf = createChats({
  call,
  listen: (hear) => getCurrentWindow().listen<ChatText>("chat-text", ({ payload }) => hear(payload)),
  // A page that is not served safely has no `randomUUID`.
  newId: () => (typeof crypto.randomUUID === "function" ? crypto.randomUUID() : stamp()),
  soon: (then) => void requestAnimationFrame(then),
  failed: () => void claude.refresh(),
});

/** The chat of a board while its screen is there. Leaving it stops an answer that is coming. */
export function useChat(boardId: string): Chat {
  const chat = chatOf(boardId);
  useEffect(() => {
    void chat.load();
    return () => chat.stop();
  }, [chat]);
  return chat;
}
