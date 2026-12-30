import type { Board, BoardSave, BoardSummary, IconPack, PackAdded, PackIcon, SaveBoard, VersionSummary } from "./types.ts";
import type { ChatMessage, ChatReply, ChatText, ClaudeStatus, ProposalState, SendChat, Settings, Teaching, Tested } from "./types.ts";
import type { Attempt, ChallengeSummary, Guide } from "./types.ts";

export type Commands = {
  boards: { ask: null; gives: BoardSummary[] };
  add_board: { ask: { title: string }; gives: BoardSummary };
  rename_board: { ask: { id: string; title: string }; gives: null };
  board: { ask: { id: string }; gives: Board };
  save_board: { ask: SaveBoard; gives: BoardSave };
  board_versions: { ask: { board_id: string }; gives: VersionSummary[] };
  restore_board_version: { ask: { board_id: string; version_id: string }; gives: Board };
  trash_board: { ask: { id: string }; gives: null };
  trashed_boards: { ask: null; gives: BoardSummary[] };
  restore_board: { ask: { id: string }; gives: null };
  empty_trash: { ask: null; gives: number };
  icon_packs: { ask: null; gives: IconPack[] };
  pack_icons: { ask: null; gives: PackIcon[] };
  add_icon_pack: { ask: null; gives: PackAdded | null }; // null: nothing was chosen
  remove_icon_pack: { ask: { id: string }; gives: null };
  open_pack_page: { ask: { id: string }; gives: null };
  claude_status: { ask: null; gives: ClaudeStatus };
  retry_claude: { ask: null; gives: ClaudeStatus }; // only for the learner's "Try again": it forgets that the plan may not have paid
  test_claude: { ask: null; gives: Tested };
  open_claude_page: { ask: { page: "install" | "usage" }; gives: null };
  settings: { ask: null; gives: Settings };
  change_setting: { ask: { key: string; value: string }; gives: Settings };
  chat: { ask: { board_id: string }; gives: ChatMessage[] };
  clear_chat: { ask: { board_id: string }; gives: null };
  send_chat: { ask: SendChat; gives: ChatReply }; // its answer comes in pieces meanwhile, as "chat-text"
  stop_chat: { ask: { request_id: string }; gives: null };
  settle_proposal: { ask: { message_id: string; state: ProposalState }; gives: null };
  teaching: { ask: { board_id: string; stage: number }; gives: Teaching | null }; // null: `send_chat` with the aim "teach" makes some
  challenges: { ask: null; gives: ChallengeSummary[] };
  start_challenge: { ask: { id: string }; gives: BoardSummary };
  attempt: { ask: { board_id: string }; gives: Attempt | null }; // null: a board of its own
  open_stage: { ask: { board_id: string; stage: number }; gives: null };
  mark_solved: { ask: { board_id: string; stage: number }; gives: null }; // for a solution that no message of the chat tells of
  finish_question: { ask: { board_id: string; finished: boolean }; gives: null }; // false: takes it back
  save_answer: { ask: { board_id: string; stage: number; text: string; base_version: number }; gives: { version: number } };
  marking_guide: { ask: { board_id: string }; gives: Guide }; // when the library has another stage than 9 it says which
  write_challenge: { ask: { request_id: string; question: string }; gives: ChallengeSummary | null }; // null: `stop_chat` stopped it
  remove_challenge: { ask: { id: string }; gives: null };
};

/** What Rust tells the main window by itself: the name to listen for, and what comes with it. */
export type Events = {
  edit: string; // an item of the Edit menu, see src/editMenu.ts
  "open-settings": null; // "Settings..." in BOB's own menu
  "chat-text": ChatText;
};

/** One example or more of what each command takes and gives, as Rust writes them. */
export type Samples = { [K in keyof Commands]: { ask: Commands[K]["ask"][]; gives: Commands[K]["gives"][] } };
export type EventSamples = { [K in keyof Events]: Events[K][] };

type Send = (name: string, args?: { ask: unknown }) => Promise<unknown>;
type Rest<K extends keyof Commands> = Commands[K]["ask"] extends null ? [] : [ask: Commands[K]["ask"]];

/** Sends each command under its own name, with one argument called `ask`, or with none. */
export const caller =
  (send: Send) =>
  <K extends keyof Commands>(name: K, ...rest: Rest<K>): Promise<Commands[K]["gives"]> =>
    send(name, rest.length ? { ask: rest[0] } : undefined) as Promise<Commands[K]["gives"]>;
