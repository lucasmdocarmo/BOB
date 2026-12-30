// The shapes that Rust and the screens exchange, with Rust's names. tests/contract/samples.ts proves they match.
export type BoardSummary = {
  id: string;
  title: string;
  version: number;
  elements: number;
  updated_at: number;
  deleted_at: number | null;
  attempt: { title: string; stage: number; finished: boolean } | null; // the question it is an attempt at, and the open stage; null: a board of its own
};
export type BoardFile = { file_id: string; mime: string; data_url: string };
export type Board = { id: string; title: string; version: number; scene: string; files: BoardFile[] };
export type OnConflict = "ask" | "keep_mine" | "set_aside";
export type SaveBoard = { id: string; scene: string; base_version: number; new_files: BoardFile[]; on_conflict: OnConflict };
export type BoardSave =
  | { outcome: "saved"; version: number; kept_files: string[] }
  | { outcome: "changed_elsewhere"; version: number }
  | { outcome: "set_aside"; version: number };
export type Reason = "auto" | "shrunk" | "replaced" | "set_aside" | "before_restore";
export type VersionSummary = { id: string; reason: Reason; elements: number; drawn_at: number; kept_at: number };
export type IconPack = { id: string; name: string; icons: number; added_at: number | null }; // null: not added
export type PackIcon = { id: string; name: string; svg: string };
export type PackAdded = { pack: IconPack; skipped: string[] };
export type SignIn = { is: "plan"; plan: string } | { is: "signed_out" } | { is: "not_a_plan" } | { is: "key_beside" } | { is: "unknown" }; // key_beside: a plan with an API key beside it
export type ClaudeStatus = {
  program: string | null; // where Claude Code is; null: not found
  sign_in: SignIn | null; // null: there is no program to ask
  credits: boolean; // credits or a key paid, or BOB could not see who did, so nothing is sent until `retry_claude`
  paid_by?: "credits" | "key" | "unseen" | null; // which of the three it was; null: `credits` is false. Rust always sends it
  requests_today: number;
  recorded: boolean; // BOB Dev, which can only play the recordings of its stand-in
};
export type Tested = {
  text: string;
  model: string | null;
  checked_ms: number; // the sign-in check
  answered_ms: number; // the answer after it
  plan_confirmed: boolean; // Claude Code said that the plan paid; false: it did not say
};
export type Choice = { id: string; name: string };
export type Settings = {
  model: string;
  effort: string;
  language: string;
  tone: string;
  theme: string; // how the app looks
  board: string; // how a new board begins to look
  credits_noted: boolean; // the learner has seen the note about usage credits
  models: Choice[];
  efforts: Choice[];
  languages: Choice[];
  tones: Choice[];
  themes: Choice[];
  boards: Choice[];
};
// A board as Claude is told of it. The ids (p1, g1, b1, c1) hold for one question; `element` is the canvas's own id, and Claude never sees it.
export type Design = {
  pieces: { id: string; element: string; label: string; technology: string | null; part: string; note: string; details: string[]; group: string | null; comment?: string }[]; // comment: what BOB wrote beside it, and nobody else
  groups: { id: string; element: string; label: string; kind: string; note: string; group: string | null }[];
  drawn: { id: string; element: string; shape: string; label: string; group: string | null }[];
  links: { id: string; element: string; from: string; to: string; label: string; heads: "end" | "start" | "both" | "none"; later: boolean }[];
  selected: string[];
};
export type Ended = "whole" | "stopped" | "cut"; // cut: the answer's length limit
export type ProposalState = "open" | "applied" | "discarded";
export type Edit =
  | { do: "add"; id: string; part: string; kind: string; name: string; group: string | null; near: string | null }
  | { do: "connect"; from: string; to: string; label: string; later: boolean }
  | { do: "remove"; of: string }
  | { do: "rename"; of: string; name: string }
  | { do: "swap"; of: string; part: string; kind: string }
  | { do: "write"; text: string } // a line for the document of the stage that the message is about
  | { do: "comment"; of: string; text: string }; // a hint beside a piece. After all others, and with no reason: the learner is not asked about it
export type Change = Edit & { why: string }; // the reason for it, "" without one
export type Proposal = { edits: Change[]; dropped: number };
export type ChatMessage = { id: string; role: "learner" | "claude"; text: string; parts: Record<string, string>; ended: Ended; stage: number | null; aim: Aim; ready: boolean | null; odd: boolean; proposal: Proposal | null; state: ProposalState | null; created_at: number };
export type SendChat = { request_id: string; board_id: string; text: string; design: Design; about: AboutStage | null; explains: boolean };
/** A stage of an attempt, from 1, and what the learner wants to have about it. Null: the question is about the board alone. */
// another: it is solved, and a different solution is wanted. print: stands for the work that goes out with it, at most 64 characters.
export type AboutStage = { stage: number; aim: Aim; another: boolean; print: string | null };
export type ChatReply = { messages: ChatMessage[]; left_out: number; taught: boolean }; // the question and its answer, or none: stopped before the first word. taught: there are new steps for `teaching`
export type ChatText = { request_id: string; text: string; again: boolean }; // again: all the text so far goes
export type Difficulty = "easy" | "medium" | "hard";
/** One stage of an attempt. ready: the last verdict, and judged: the print of what it was about, null where BOB does not know. */
export type Answer = { text: string; version: number; ready: boolean | null; solved: boolean; judged: string | null };
export type Attempt = { board_id: string; question: string; title: string; difficulty: Difficulty; brief: string; questions: string[]; stage: number; answers: Answer[]; finished_at: number | null; compared: string | null }; // compared: the print of the last comparison
export type Aim = "ask" | "review" | "solve" | "compare" | "teach"; // no message has "teach": the chat keeps what teaches as "ask"
/** What the window draws of a step. things: a link can name a thing that has no card. */
export type Scene =
  | { is: "things"; things: { name: string; fields: string[] }[]; link: { from: string; to: string; words: string } | null }
  | { is: "call"; from: string; to: string; asks: string; gets: string }
  | { is: "flow"; from: string; to: string; words: string }
  | { is: "lines"; lines: string[] };
/** One step of Claude's. why, theory, if_not: "" where Claude gave none. show: ids of elements, which may be gone by now. */
export type Step = { title: string; what: string; why: string; theory: string; if_not: string; show: string[]; scene: Scene | null };
/** The steps that the library has for a stage. print: of the work that was taught, as it went out with `send_chat`. */
export type Teaching = { stage: number; print: string | null; steps: Step[]; made_at: number };
export type ChallengeSummary = { id: string; title: string; difficulty: Difficulty; brief: string; own: boolean; going: { board_id: string; stage: number; finished: boolean } | null };
export type Guide = { stages: { covers: string[]; mistakes: string[] }[]; deep_dives: { title: string; covers: string[] }[] }; // the marking guide
