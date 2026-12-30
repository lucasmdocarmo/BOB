// The bench's pretended questions and attempts, joined to the other commands in app.tsx. The texts are made up, in the form
// of the real ones. What it does and refuses, sentences included, is what the core does.
// In the address: `attempt=<1 to 9>` puts an attempt at "News feed", in that stage, into the list of boards from the start;
// `save=fails` lets `save_answer` fail until `window.benchApp.mend()`.
// "half" in the text of an own question gives half a question, which is not kept.
import type { Commands } from "../api/commands.ts";
import type { Answer, Attempt, BoardSummary, ChallengeSummary, Guide } from "../api/types.ts";
import { STAGES } from "../challenge/stages.ts";

type Question = Pick<Attempt, "title" | "difficulty" | "brief" | "questions"> & { id: string; own: boolean; guide: Guide };
type Kept = BoardSummary & { scene: string };
type At = { question: Question; stage: number; answers: Answer[]; finished_at: number | null; compared: string | null; worked: number };
const EMPTY: Answer = { text: "", version: 0, ready: null, solved: false, judged: null };

/** A question whose guide says in each point what it is about. */
function question(id: string, title: string, difficulty: Question["difficulty"], brief: string, questions: string[], dives: string[]): Question {
  const guide: Guide = {
    stages: STAGES.map((name) => ({ covers: [`${title}: what a good answer to "${name}" says first`, "A reason for each choice"], mistakes: [`Skipping "${name}"`] })),
    deep_dives: dives.map((dive) => ({ title: dive, covers: [`How ${dive.toLowerCase()} works, and what it costs`] })),
  };
  return { id, title, difficulty, brief, questions, own: false, guide };
}

const QUESTIONS: Question[] = [
  question("ticket-sales", "Ticket sales", "medium", "Design a service that sells seats for concerts and shows.", [
    "What must never happen to a seat?",
    "How many people come when a sale opens?",
    "Which things does the feature have to remember?",
    "Which call takes a seat, and what is kept of it?",
    "Follow one request from start to end.",
    "Draw the way from the event to the ticket.",
    "What happens to a sale when a part stops?",
    "Two people press the same seat. What happens?",
    "What would you change first?",
  ], ["One seat", "The opening"]),
  question("url-shortener", "URL shortener", "easy", "Design a service that gives a short address for a long one and sends a visitor on.", [
    "What must the service do, and what may it leave out?",
    "How many links are made and followed each second?",
    "Which things does the feature have to remember?",
    "Which calls does it offer, and what does it keep?",
    "Follow one request from start to end.",
    "Draw the path of a new link and of a visit.",
    "What happens when the store is slow or gone?",
    "How is a short code chosen so that no two are alike?",
    "What would you change with more time?",
  ], ["Making codes", "Caching visits"]),
  question("news-feed", "News feed", "medium", "Design the page that shows people the newest posts of those they follow.", [
    "What does a reader see, and how fresh must it be?",
    "How many posts are written and feeds read each day?",
    "Which things does the feature have to remember?",
    "What does the feed call, and how is a post kept?",
    "Follow one request from start to end.",
    "Draw how a post reaches the feeds of its readers.",
    "What fails first when the readers double?",
    "What do you do for a writer with millions of followers?",
    "Which choice are you least sure of?",
  ], ["Fan out", "Ranking"]),
  question("chat-system", "Chat system", "hard", "Design a chat in which people send messages to one another and to small groups.", [
    "Which messages must arrive, and in what order?",
    "How many people are connected at once?",
    "Which things does the feature have to remember?",
    "What is sent over the connection, and what is stored?",
    "Follow one request from start to end.",
    "Draw the way of a message from one phone to another.",
    "What happens when a chat server stops?",
    "How does a message reach someone who was offline?",
    "What would you measure first?",
  ], ["Order of messages", "Presence"]),
  own("parking-garage", "Parking garage", "Design the system of a parking garage with 500 places and 4 entrances."),
];

/** One of the learner's own. Claude left out what it may leave out: the deep dives, and the mistakes of a stage. */
function own(id: string, title: string, brief: string): Question {
  const made = question(id, title, "easy", brief, STAGES.map((name) => `What matters most here: ${name.toLowerCase()}?`), []);
  made.guide.stages[0]!.mistakes = [];
  return { ...made, own: true };
}

const WRITTEN = ["Posts from followed people, newest first.\n- no adverts", "10 million readers a day, 40 posts a second.", "A post, its author, and who follows whom.", "GET /feed?after=id\nposts: id, author, text, time"];

const nowSeconds = () => Math.floor(Date.now() / 1000);
const noChallenge = "That challenge is no longer there.";
const notComplete = "Claude's challenge was not complete, so BOB did not keep it. Try again.";

let broken = false;
/** Lets `save_answer` work again. */
export function mend(): void {
  broken = false;
}

/** `boards` is the bench's own list, and `add` puts a new board at its front. */
export function pretendQuestions(query: URLSearchParams, boards: Kept[], add: (title: string) => Kept) {
  broken = query.get("save") === "fails";
  const questions = [...QUESTIONS];
  // By the board itself, not its id: an attempt goes with its board.
  const attempts = new Map<Kept, At>();
  let work = 0;
  let made = 0;

  const find = (board_id: string): At | undefined => {
    const board = boards.find((b) => b.id === board_id);
    return board && attempts.get(board);
  };
  const there = (board_id: string): At => {
    const found = find(board_id);
    if (!found) throw noChallenge;
    return found;
  };
  const checkStage = (stage: number) => {
    if (!Number.isInteger(stage) || stage < 1 || stage > STAGES.length) throw "BOB has no such stage.";
  };

  function start(id: string): Kept {
    const asked = questions.find((q) => q.id === id);
    if (!asked) throw noChallenge;
    const board = add(asked.title);
    Object.assign(board, { version: 0, attempt: { title: asked.title, stage: 1, finished: false } });
    attempts.set(board, { question: asked, stage: 1, answers: STAGES.map(() => EMPTY), finished_at: null, compared: null, worked: ++work });
    return board;
  }

  /** Of the attempts that are not in the Trash, the one that was worked on last. */
  function going(id: string): ChallengeSummary["going"] {
    let last: [Kept, At] | null = null;
    for (const [board, at] of attempts) {
      if (at.question.id === id && board.deleted_at === null && boards.includes(board) && (!last || at.worked > last[1].worked)) last = [board, at];
    }
    return last && { board_id: last[0].id, stage: last[1].stage, finished: last[1].finished_at !== null };
  }

  function open(board_id: string, stage: number): void {
    const at = there(board_id);
    Object.assign(at, { stage, worked: ++work });
    const board = boards.find((b) => b.id === board_id)!;
    board.attempt = { title: at.question.title, stage, finished: at.finished_at !== null };
  }

  const from = Number(query.get("attempt"));
  if (Number.isInteger(from) && from >= 1 && from <= STAGES.length) {
    const board = start("news-feed");
    const at = attempts.get(board)!;
    // Words in the written stages before this one.
    WRITTEN.slice(0, from - 1).forEach((text, i) => (at.answers[i] = { ...EMPTY, text, version: 1 }));
    open(board.id, from);
  }

  /** What Claude is asked for, or why it is not asked. */
  function wanted(text: string): string {
    const typed = text.trim();
    if (!typed) throw "Type what you want to design first.";
    if (Array.from(typed).length > 8_000) throw "What you want to design can have at most 8,000 characters. Make it shorter.";
    return typed;
  }

  /** The question that Claude wrote. The newest stands before the other own ones. */
  function written(text: string): ChallengeSummary {
    const typed = wanted(text);
    if (/\bhalf\b/i.test(typed)) throw notComplete;
    const line = typed.split("\n")[0]!;
    const name = line.replace(/^design\s+/i, "");
    const title = Array.from(name.charAt(0).toUpperCase() + name.slice(1)).slice(0, 80).join("");
    const asked = own(`own-${++made}`, title, `${line.slice(0, 300)}. It has 10,000 users a day.`);
    const newest = questions.findIndex((q) => q.own);
    questions.splice(newest < 0 ? questions.length : newest, 0, asked);
    return listed(asked);
  }

  const listed = ({ id, title, difficulty, brief, own }: Question): ChallengeSummary => ({ id, title, difficulty, brief, own, going: going(id) });

  /** What an attempt has of a stage, for a question about it. */
  function answerOf(board_id: string, stage: number): Answer {
    const at = there(board_id);
    checkStage(stage);
    return at.answers[stage - 1]!;
  }

  /** Keeps what a review said of a stage, with the print of what it was about. */
  function judged(board_id: string, stage: number, ready: boolean | null, print: string | null): void {
    there(board_id).answers[stage - 1] = { ...answerOf(board_id, stage), ready, judged: print };
  }

  /** The learner has a solution of BOB's for the stage. */
  function solved(board_id: string, stage: number): void {
    there(board_id).answers[stage - 1] = { ...answerOf(board_id, stage), solved: true };
  }

  /** Keeps the print of what a whole comparison was about. */
  function compared(board_id: string, print: string | null): void {
    there(board_id).compared = print;
  }

  type Name = "challenges" | "start_challenge" | "attempt" | "open_stage" | "mark_solved" | "finish_question" | "save_answer" | "marking_guide" | "remove_challenge";
  const commands: { [K in Name]: (ask: Commands[K]["ask"]) => Commands[K]["gives"] } = {
    challenges: () => questions.map(listed),
    start_challenge: ({ id }) => {
      const { scene: _, ...summary } = start(id);
      return summary;
    },
    attempt: ({ board_id }) => {
      const at = find(board_id);
      if (!at) return null;
      const { title, difficulty, brief, questions: opening } = at.question;
      // A copy, as over the wire: the screens hold what this library gave them.
      return structuredClone({ board_id, question: at.question.id, title, difficulty, brief, questions: opening, stage: at.stage, answers: at.answers, finished_at: at.finished_at, compared: at.compared });
    },
    open_stage: ({ board_id, stage }) => {
      checkStage(stage);
      open(board_id, stage);
      return null;
    },
    mark_solved: ({ board_id, stage }) => {
      solved(board_id, stage);
      return null;
    },
    finish_question: ({ board_id, finished }) => {
      const at = there(board_id);
      at.finished_at = finished ? nowSeconds() : null;
      open(board_id, at.stage);
      return null;
    },
    save_answer: ({ board_id, stage, text, base_version }) => {
      checkStage(stage);
      if (Array.from(text).length > 10_000) throw "An answer can have at most 10,000 characters. Make it shorter, so that BOB can keep it.";
      const at = there(board_id);
      const answer = at.answers[stage - 1]!;
      if (answer.version !== base_version) throw "This answer was changed on another screen. Copy yours, leave the board and open it again.";
      if (broken) throw "The disk is full.";
      at.answers[stage - 1] = { ...answer, text, version: base_version + 1 };
      at.worked = ++work;
      return { version: base_version + 1 };
    },
    marking_guide: ({ board_id }) => {
      const at = there(board_id);
      if (at.stage !== 9) throw `The marking guide opens in stage 9, and BOB has noted stage ${at.stage} for you. If you are in stage 9, press "Try again" at the top.`;
      return structuredClone(at.question.guide);
    },
    remove_challenge: ({ id }) => {
      const index = questions.findIndex((q) => q.id === id && q.own);
      if (index < 0) throw noChallenge;
      questions.splice(index, 1);
      return null;
    },
  };

  /** The drawing of a board changed, which is work on its attempt too. */
  const drawn = (board: Kept) => {
    const at = attempts.get(board);
    if (at) Object.assign(at, { worked: ++work });
    board.updated_at = nowSeconds();
  };
  return { commands, drawn, wanted, written, answerOf, judged, solved, compared };
}
