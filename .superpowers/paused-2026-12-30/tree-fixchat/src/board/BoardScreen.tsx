import { Suspense, lazy, useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { packs } from "../api/packs.ts";
import { call, errorText } from "../api/tauri.ts";
import type { Board, ChatMessage, Proposal } from "../api/types.ts";
import type { Bob } from "../canvas/bob.ts";
import { CommentsButton } from "../canvas/CommentsButton.tsx";
import { focusOn, keepFocus } from "../canvas/field.ts";
import { finishTyping, keepKeys } from "../canvas/scene.ts";
import type { OpenAttempt } from "../challenge/attempt.ts";
import { Document, toField } from "../challenge/Document.tsx";
import { Finished } from "../challenge/Finished.tsx";
import { StageButtons, StageQuestion, ViewButtons, type StageActs } from "../challenge/Foot.tsx";
import { canvasIn, fitted, layoutOf, type Wants } from "../challenge/layout.ts";
import { StageBar } from "../challenge/StageBar.tsx";
import { pressing } from "../challenge/pressing.ts";
import { asked, isWritten } from "../challenge/stages.ts";
import { useAttempt } from "../challenge/useAttempt.ts";
import { useStageState } from "../challenge/useStageState.ts";
import { useWhy } from "../challenge/useWhy.ts";
import { view, type View } from "../challenge/view.ts";
import { widths } from "../challenge/widths.ts";
import type { ToBoard } from "../chat/Answer.tsx";
import { ChatPanel } from "../chat/ChatPanel.tsx";
import { Guess, type Guessing } from "../chat/Guess.tsx";
import { isHeldPress } from "../chat/keys.ts";
import { showChat, useChatShown, useLayout } from "../chat/shown.ts";
import { buttonOf, fits } from "../chat/picked.ts";
import { useLighting } from "../chat/useLighting.ts";
import { useAsking } from "../chat/useAsking.ts";
import { useChat } from "../chat/useChat.ts";
import { ANSWERED, cameWords } from "../chat/words.ts";
import { RenameField } from "../home/Home.tsx";
import { leaving } from "../leaving.ts";
import { PUT, answerOf, drawingsOf, isAnswered, isThere, notIn } from "../lesson/answer.ts";
import { LESSONS, hasLesson } from "../lesson/going.ts";
import type { Lesson } from "../lesson/lesson.ts";
import { OverBoard } from "../lesson/OverBoard.tsx";
import { withoutNotes, type El } from "../pieces/bob.ts";
import { settled } from "../saving/settle.ts";
import type { Snapshot } from "../saving/saver.ts";
import { canBeLost, isSafe } from "../saving/worse.ts";
import { TeachMe } from "../teach/Teach.tsx";
import { useTeaching } from "../teach/useTeaching.ts";
import { Edge } from "../ui/Edge.tsx";
import { RenderGuard } from "../ui/RenderGuard.tsx";
import { Aside, NOT_PUT, asideWords } from "./Aside.tsx";
import { OnceWordsAreSaved, StateOfBoth, UnsavedOfBoth } from "./SavingOfBoth.tsx";
import { later, useBoardSaving } from "./useBoardSaving.ts";
import { useEnding } from "./useEnding.ts";
import { useKept } from "./useKept.ts";
import { useNotes } from "./useNotes.ts";
import { useLook, useStyle } from "./useLook.ts";

// Excalidraw is large: it is loaded when the first board opens, not with Home.
const Workspace = lazy(() => import("./Workspace.tsx"));

/**
 * What was typed as a guess, by the board and the stage, until BOB quits: none is lost when the question fails, or when the learner
 * looks something up first or leaves the board.
 */
const guesses = new Map<string, string>();
const guessAt = (board: string, stage: number) => `${board} ${stage}`;

/** So long the document says that something came in, in ms. */
const CAME = 5000;

/** Says that the board is on its way, once that takes a moment: one that is there at once would only make it flash. */
function Opening(): ReactNode {
  const [isLate, setIsLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsLate(true), 200);
    return () => clearTimeout(timer);
  }, []);
  return isLate && <p className="notice soft">Opening</p>;
}

/**
 * The board as the library has it now, once the packs' icons are there too: its pieces show them from the start. And once BOB
 * knows whether it is an attempt: the row and the document take their room before the canvas opens.
 */
const letters = () => import("../canvas/lettering.ts").then(({ lettering }) => lettering());
async function fetched(id: string, attempt: OpenAttempt): Promise<Board> {
  const [board] = await Promise.all([call("board", { id }), packs.ready(), attempt.load(), letters()]);
  return board;
}

/** The lesson's words would make an answer longer than the library takes. */
const NO_ROOM = "The lesson's answer does not fit here: a stage can have at most 10,000 characters. Nothing was added. Make your answer shorter, then put it on your board again.";

export function BoardScreen({ id, onHome, onOpen }: { id: string; onHome: () => void; /** Opens another board. */ onOpen: (id: string) => void }): ReactNode {
  // The board as the canvas was given it. A new object, and a new number, for every fresh canvas.
  const [board, setBoard] = useState<Board | null>(null);
  const [shown, setShown] = useState(0);
  // The canvas's own way to say what is drawn on it; null until that canvas is there.
  const [snapshot, setSnapshot] = useState<(() => Snapshot) | null>(null);
  // What of BOB's works on that canvas.
  const [bob, setBob] = useState<Bob | null>(null);
  const [title, setTitle] = useState("");
  const [renaming, setRenaming] = useState(false);
  // Why the board could not be loaded, or why the last thing asked for did not work.
  const [error, setError] = useState("");
  // How many are leaving the board at this moment: the canvas takes no stroke meanwhile.
  const [busy, setBusy] = useState(0);
  // Where the learner was going when not everything could be put in safety. The question shows while this is set.
  const [asking, setAsking] = useState<(() => void) | null>(null);
  const [broken, setBroken] = useState(false);
  const saving = useBoardSaving(board, snapshot);
  const { saver, state, now, savedAt } = saving;
  // The question that this board is an attempt at, if there is one. Nor is that a state of this screen, for the same reason as the
  // chat below: only whether there is one, and what the library refused of it.
  const attempt = useAttempt(id);
  const reading = useSyncExternalStore(attempt.watch, () => attempt.get().state);
  const refused = useSyncExternalStore(attempt.watch, () => attempt.get().why);
  const wantedView = useSyncExternalStore(view.watch, view.get);
  /** Of the open stage, while the document shows. */
  const field = useRef<HTMLTextAreaElement>(null);
  const style = useStyle(bob);
  const look = useLook(board?.scene ?? "", bob);
  const nameButton = useRef<HTMLButtonElement>(null);
  const focusName = useRef(false);
  // The chat goes on while its panel is hidden. It is no state of this screen: with every word that comes the canvas would be
  // drawn anew.
  const chat = useChat(id);
  const wantsChat = useChatShown();
  /** Whether the learner has anything on the board, also what Claude cannot be told of. */
  const isDrawnOn = () => withoutNotes((JSON.parse(snapshot?.().scene || "{}") as { elements?: El[] }).elements ?? []).length > 0;
  /** The chat shows, and moves nobody. */
  const bringChat = () => {
    calledChat.current = false;
    showChat(true);
  };
  const [why, sayWhy] = useWhy(attempt, bob, chat);
  const goToMessage = (message: string) => {
    bringChat();
    setGoTo({ message });
  };
  const asker = useAsking(chat, bob, attempt, { isDrawnOn, say: sayWhy, toChat: bringChat, goTo: goToMessage });
  const lighting = useLighting(chat, attempt);
  const teacher = useTeaching(id, attempt, chat, asker);
  /** The button that opened the window that teaches. */
  const teachButton = useRef<HTMLElement | null>(null);
  const states = useStageState(attempt, bob);
  // Nor while BOB asks which of two drawings stays: a note would go away with the one that does not.
  const { applied: noteApplied, flush: putNotes, another: noteAnother } = useNotes(id, bob, chat, attempt, busy === 0 && asking === null && !broken && state.name !== "conflict");
  /** The same as `broken`, at once: a drawing that broke takes no note, and would only seem to have it. */
  const isBroken = useRef(false);
  // What stands beside the canvas is there from the start, so that the canvas opens in the size it keeps. A board that cannot be
  // loaded has none of it. When the drawing breaks the document stays, beside what says so: its words can still be read, written
  // and saved.
  const isBoard = board !== null || !error;
  const isWorking = isBoard && !broken;
  const isAttempt = isBoard && reading === "ready";
  const wants: Wants = { view: !isAttempt ? "canvas" : broken ? "both" : wantedView, chat: isWorking && wantsChat };
  const { at, wide } = useLayout(wants);
  const isChat = at.chat !== "gone";
  const { covered, coveredLeft } = canvasIn(innerWidth, at, wide);
  /** The row at the bottom. Beside a drawing that broke there is nothing to choose, nor to ask about. */
  const hasFoot = isAttempt && !broken;
  // Whether the palette shows: the learner's choice, and at first whether the canvas has room for it. Below 730px
  // Excalidraw turns to its phone layout, and the palette would cover much of the board.
  const [palette, setPalette] = useState<boolean | null>(null);
  // It is measured once everything has its place, and the canvas is to be seen.
  const canMeasure = board !== null && at.document !== "full";
  const measure = useCallback(
    (work: HTMLDivElement | null) => {
      if (work && canMeasure) setPalette((now) => now ?? work.clientWidth - covered - coveredLeft >= 730);
    },
    [canMeasure, covered, coveredLeft],
  );
  /** The learner has asked for the chat with its button, and it takes the focus. */
  const calledChat = useRef(false);
  /** The chat asks what the learner would do, before Claude solves this stage. */
  const [guessing, setGuessing] = useState<Guessing | null>(null);
  const solve = useRef<HTMLButtonElement>(null);
  /** The question has a lesson, which asks for the guess itself and needs no Claude. */
  const question = useSyncExternalStore(attempt.watch, () => attempt.get().attempt?.question);
  const canTeach = question !== undefined && hasLesson(question);
  const [teaching, setTeaching] = useState<Guessing | null>(null);
  /** What the lesson would put on the board. Without it, a lesson that cannot be read says so when it is opened. */
  const taught = useRef<Lesson | null>(null);
  useEffect(() => {
    let isWanted = true;
    if (canTeach) LESSONS[question]?.().then((read) => isWanted && (taught.current = read), () => {});
    return () => {
      isWanted = false;
      taught.current = null;
    };
  }, [canTeach, question]);
  /** The message that the learner goes to in the chat. */
  const [goTo, setGoTo] = useState<{ message: string } | null>(null);
  /** The lesson that lies over the board. */
  const [lesson, setLesson] = useState<{ chapter: number; guess: string; isSolving: boolean } | null>(null);
  /** The stage that the lesson was to solve, when the learner came back without its answer. */
  const [unput, setUnput] = useState<number | null>(null);
  useEffect(() => {
    if (!isChat) setGuessing(null);
  }, [isChat]);
  /** What came into the document from a proposal, for a moment. */
  const [came, setCame] = useState("");
  useEffect(() => {
    if (!came) return;
    const timer = setTimeout(() => setCame(""), CAME);
    return () => clearTimeout(timer);
  }, [came]);
  const write = useCallback(
    (stage: number, lines: readonly string[]) => {
      attempt.append(stage, lines, () => noteApplied(stage));
      setCame(cameWords(lines.length, stage));
    },
    [attempt, noteApplied],
  );
  // A board that broke has no chat to read the answer in.
  useEffect(() => {
    if (broken) chat.stop();
  }, [broken, chat]);

  const show = useCallback((next: Board) => {
    setBoard(next);
    setShown((n) => n + 1);
    setSnapshot(null);
    setTitle(next.title);
    isBroken.current = false;
    setBroken(false);
    setError("");
  }, []);
  const kept = useKept(id, { board, state, savedAt, isBroken: broken, show, fail: setError });

  useEffect(() => {
    // React's development mode runs this twice: only the answer to the second asking is shown.
    let live = true;
    fetched(id, attempt).then(
      (next) => live && show(next),
      (e: unknown) => live && setError(errorText(e)),
    );
    return () => {
      live = false;
    };
  }, [id, attempt, show]);

  /** Shows the board as the library has it now, on a fresh canvas. If it cannot be loaded, what shows now stays, and it gives false. */
  const loadAgain = useCallback(async () => {
    setBusy((n) => n + 1);
    try {
      show(await fetched(id, attempt));
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      setBusy((n) => n - 1);
    }
  }, [id, attempt, show]);

  /**
   * The one way of leaving the board: for "Boards", for the window, and for a fresh canvas in place of this one. It
   * puts the drawing and the document in safety first. True means: go on. After a no the question shows, and remembers `to`.
   */
  const leave = useCallback(
    async (to: () => void): Promise<boolean> => {
      setBusy((n) => n + 1);
      try {
        await finishTyping();
        // A note that waited for a moment without drawing is saved with the board. The canvas tells of it a moment later.
        if (!isBroken.current && now.current.name !== "conflict" && putNotes()) await new Promise<void>((done) => setTimeout(done));
        const made = saver.current;
        const safe = await Promise.all([!made || settled(made.flush, 5000, later), settled(attempt.flush, 5000, later)]);
        const yes = safe.every(Boolean);
        setAsking(yes ? null : () => to);
        return yes;
      } finally {
        setBusy((n) => n - 1);
      }
    },
    [saver, attempt, putNotes, now],
  );
  const go = useCallback(
    (to: () => void) =>
      void leave(to).then((yes) => {
        if (yes) to();
      }),
    [leave],
  );

  useEffect(() => {
    // After a yes the window closes by itself. "Leave without it" has to close it.
    const ask = () => leave(() => void getCurrentWindow().destroy());
    leaving.ask = ask;
    return () => {
      if (leaving.ask === ask) leaving.ask = null;
    };
  }, [leave]);

  // BOB keeps trying by itself. Once everything is saved, there is nothing left to ask.
  useEffect(() => {
    if (!asking || canBeLost(state)) return;
    const look = () => isSafe(attempt.get().saving) && setAsking(null);
    look();
    return attempt.watch(look);
  }, [asking, state, attempt]);

  useEffect(() => {
    if (renaming || !focusName.current) return;
    focusName.current = false;
    nameButton.current?.focus();
  }, [renaming]);

  const endRename = (typed: string | null, byKey: boolean) => {
    focusName.current = byKey;
    setRenaming(false);
    const next = typed?.trim();
    // An empty name, and the name it has already, change nothing. Any other name is for the library to judge.
    if (!typed || !next || next === title) return;
    call("rename_board", { id, title: typed }).then(
      () => setTitle(next),
      (e: unknown) => setError(errorText(e)),
    );
  };

  /** Puts a drawing that the library kept in place of the one that shows, which is put in safety first. */
  const bring = (kind: "bringBack" | "bringLast") => {
    setError("");
    go(() => {
      // Another screen has changed the board meanwhile: BOB asks about that first.
      if (now.current.name === "conflict") return;
      noteAnother();
      setBusy((n) => n + 1);
      void kept[kind]()
        .catch((e: unknown) => setError(errorText(e)))
        .finally(() => setBusy((n) => n - 1));
    });
  };

  /** The drawing broke beside the document while the learner wrote there: the field gets the focus back once it can be written in again. */
  const wasWriting = useRef(false);
  useEffect(() => {
    if (busy > 0 || !wasWriting.current) return;
    wasWriting.current = false;
    // A question takes it, and gives it back itself.
    if (!asking && document.activeElement === document.body) toField(field.current);
  }, [busy, asking]);
  /** Excalidraw can fail in the middle of drawing too, so what was drawn until then is put in safety. */
  const broke = () => {
    wasWriting.current = field.current !== null && document.activeElement === field.current;
    isBroken.current = true;
    setBroken(true);
    const made = saver.current;
    // Without a saver nothing was drawn. From a board that cannot be shown, the way on is the list of boards.
    void leave(onHome).then((yes) => {
      if (yes) made?.stop();
    });
  };

  /** Opens a stage, and lets the learner write where the document shows. While the question about leaving stands it has the focus. */
  const openStage = useCallback(
    (stage: number) => {
      // At once, so that its field is there to take the focus.
      if (attempt.get().attempt?.stage !== stage) {
        flushSync(() => {
          setGuessing(null);
          setTeaching(null);
          setUnput(null);
          attempt.open(stage);
        });
      }
      if (!asking) toField(field.current);
    },
    [attempt, asking],
  );
  const chooseView = useCallback((next: View) => {
    const focused = document.activeElement;
    const isOn = (part: string) => focused === document.body || focused?.closest(part) != null;
    const isOnFoot = focused?.closest(".foot") != null;
    const [isOnDocument, isOnCanvas] = [isOn(".document"), isOn(".work")];
    // What is being typed on the board ends before the canvas goes out of reach.
    if (next === "document" && isOnCanvas) void finishTyping();
    flushSync(() => view.set(next));
    // The focus goes along with what had it. On a button of the row it stays.
    if (next === "document" && isOnCanvas) toField(field.current);
    if (next === "canvas" && isOnDocument) focusOn(null);
    // What had it there can be gone with this: the question's line shows only while no document does.
    if (isOnFoot && document.activeElement === document.body) toField(field.current);
  }, []);

  /**
   * For what in the chat leads to the drawing: the document makes way where there is no room beside it for what the learner goes to.
   * One that covers the whole drawing does so wherever it cannot stand beside the canvas.
   */
  const toBoard = useCallback<ToBoard>(
    (what, then) => {
      const now = isAttempt ? view.get() : "canvas";
      const all: Wants = { view: "both", chat: true };
      const wide = fitted(innerWidth, all, widths.kept());
      const both = layoutOf(innerWidth, all, wide);
      const isRoom = (now === "both" || both.document === "beside") && bob?.fits(what, canvasIn(innerWidth, both, wide)) !== false;
      const next = now === "canvas" || !isRoom ? "canvas" : "both";
      if (next === now) return then();
      chooseView(next);
      // The canvas has another size now. Excalidraw hears of that with the next frame, and goes by it from then on. The palette can
      // open only now, and take of the room.
      requestAnimationFrame(() => requestAnimationFrame(() => toBoard(what, then)));
    },
    [isAttempt, bob, chooseView],
  );
  // Not while the board is being left, nor while BOB asks about that: the answer would be stopped at once, and paid for.
  const canAsk = busy === 0 && asking === null;
  /** The learner has BOB's solution of the stage. The library keeps that by itself when it came from Claude. */
  const markSolved = (stage: number) => {
    if (attempt.get().attempt?.answers[stage - 1]?.solved) return;
    attempt.solved(stage);
    call("mark_solved", { board_id: id, stage }).catch((e: unknown) => setError(errorText(e)));
  };
  /** Nothing goes out by this: first the learner says what they would do. */
  const askGuess = (stage: number) => {
    // A text on the board ends by the press, not by the focus that the guess takes: while React draws, Excalidraw cannot draw that.
    if (!document.activeElement?.closest(".chat, .document")) void finishTyping();
    bringChat();
    // The guess can be written meanwhile.
    asker.tellIfLooking();
    const text = guesses.get(guessAt(id, stage)) ?? "";
    const isSaid = chat.get().messages.some(({ role, text: said }) => role === "learner" && [asked("solve", stage, text), asked("solve", stage, text, "another")].includes(said));
    setGuessing({ stage, text: isSaid ? "" : text });
  };
  /** The same for a lesson, in a window of its own: it asks Claude nothing, so it also works where the chat cannot. */
  const askBeforeLesson = (stage: number) => {
    void finishTyping();
    setTeaching({ stage, text: guesses.get(guessAt(id, stage)) ?? "" });
  };
  const cancelTeaching = () => {
    solve.current?.focus({ preventScroll: true });
    setTeaching(null);
  };
  /** `isSolving`: the learner wants this stage solved, and does not only read the lesson again. */
  const teach = (stage: number, guess: string, isSolving: boolean) => {
    // Its keys would go on under the lesson.
    if (bob?.view().ask) bob.answer("cancel");
    setTeaching(null);
    setUnput(null);
    setLesson({ chapter: stage, guess: guess.trim(), isSolving });
  };
  /** For the word "more" in a stage's note: all of the answer stands in the document. */
  const moreOf = (stage: number) => {
    if (view.get() === "canvas") chooseView("both");
    openStage(stage);
  };
  const toStage = (stage: number) => {
    openStage(stage);
    // Without the document there is no field to write in.
    if (document.activeElement === document.body) solve.current?.focus({ preventScroll: true });
  };
  const teachMe = (stage: number, from: HTMLElement | null) => {
    void finishTyping();
    if (attempt.get().attempt?.stage !== stage) openStage(stage);
    // Its steps are shown on the drawing.
    if (at.document === "full" && !isWritten(stage)) chooseView("canvas");
    if (bob?.view().ask) bob.answer("cancel");
    teachButton.current = from;
    teacher.open(stage);
    document.querySelector<HTMLElement>(".teach")?.focus({ preventScroll: true });
  };
  const ending = useEnding(id, { attempt, field, quiet: () => bob?.view().ask && bob.answer("cancel"), go, openStage: toStage, onOpen, fail: setError });
  /** What the board would do now for some changes that name these parts. */
  const planWith = (parts: ChatMessage["parts"]) => bob && ((proposal: Proposal) => bob.wouldBe({ proposal, parts }));
  const does = pressing({
    attempt,
    chat,
    canTeach,
    isAnswering: asker.isAnswering,
    canAsk,
    ask: asker.ask,
    checkedIn: asker.checkedIn,
    explainedIn: asker.explainedIn,
    spentIn: asker.spentIn,
    buttonOf: ({ id, stage, proposal, parts }) => (proposal ? buttonOf({ id, stage, proposal }, chat.get().shown, planWith(parts)) : "Apply"),
    fits: ({ stage, proposal, parts }) => proposal !== null && fits({ stage, proposal }, planWith(parts)),
    whyNot: asker.whyNot,
    tell: chat.say,
    light: lighting.on,
    say: sayWhy,
    goTo: goToMessage,
    askGuess,
    askBeforeLesson,
    teach: (stage, isSolving) => {
      void finishTyping();
      teach(stage, "", isSolving);
    },
    teachMe: (stage) => teachMe(stage, null),
    hasLessons: (stage) => taught.current !== null && isThere(answerOf(taught.current, stage), attempt.get().attempt?.answers[stage - 1]?.text ?? "", bob?.hasAnswer(stage) ?? false),
    markSolved,
    open: toStage,
    finish: ending.finish,
    showResult: ending.show,
  });
  const leaveLesson = () => {
    flushSync(() => setLesson(null));
    solve.current?.focus({ preventScroll: true });
  };
  /** Whoever wanted the stage solved can take the lesson's drawing for one that is on the board. */
  const backFromLesson = () => {
    const { current: of } = taught;
    if (lesson?.isSolving && of && isAnswered(of, lesson.chapter) && !isOnBoard(lesson.chapter, of)) setUnput(lesson.chapter);
    leaveLesson();
  };
  /**
   * The lesson's answer goes into the document below what the learner wrote, and beside what they drew. What is there already does not
   * come a second time. It needs no library: while the board meets a conflict, or cannot be saved, it is on the screen like all that
   * the learner does, and is kept or set aside with it.
   */
  const put = (stage: number, of: Lesson) => {
    const { sketch, lines } = answerOf(of, stage);
    leaveLesson();
    openStage(stage);
    const fresh = notIn(attempt.get().attempt?.answers[stage - 1]?.text ?? "", lines);
    const isRoom = attempt.fits(stage, fresh);
    setError(isRoom ? "" : NO_ROOM);
    if (!isRoom) return;
    if (fresh.length > 0) write(stage, fresh);
    // Its note can be gone from the board all the same.
    else noteApplied(stage);
    if (!sketch) {
      markSolved(stage);
      return setUnput(null);
    }
    if (at.document === "full") chooseView("canvas");
    // The canvas has its size again with the next frame.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!bob?.drawAnswer(stage, drawingsOf(of))) return;
      markSolved(stage);
      setUnput(null);
      focusOn(null);
    }));
  };
  /** Whether a press would bring nothing new to the board. The words of a drawing do not count: the learner may have made them their own. */
  const isOnBoard = (stage: number, of: Lesson): boolean => {
    const { sketch, lines } = answerOf(of, stage);
    if (sketch) return bob?.isDrawn(stage, drawingsOf(of)) ?? false;
    return (bob?.hasNote(stage) ?? false) && notIn(attempt.get().attempt?.answers[stage - 1]?.text ?? "", lines).length === 0;
  };
  const acts: StageActs | null = hasFoot ? { attempt, states, chat, ...does, why, canWork: canAsk && !asker.isAnswering, solve } : null;

  /** The way back to the list, from the bar and from a message that stands in place of the canvas. */
  const boards = (style: string) => (
    <button type="button" className={style} onClick={() => go(onHome)}>
      Boards
    </button>
  );
  // Only a canvas that is there takes pieces.
  const canPlace = snapshot !== null && !broken;
  const isConflict = state.name === "conflict";
  /** One question at a time: that about another screen comes first, and a board that broke has its own way on. */
  const isAside = kept.aside !== null && !isConflict && !broken;
  const isUnput = unput !== null && !isConflict && hasFoot;
  /** Its button goes by the press. A key that comes after must not find the page, or Delete would erase what is selected on the board. */
  const offAside = (to: HTMLElement | null) => {
    if (document.activeElement?.closest(".aside")) to?.focus({ preventScroll: true });
  };
  const toStay = () => offAside(document.querySelector<HTMLElement>('.foot .views [aria-pressed="true"]') ?? nameButton.current);
  const aside = isUnput ? (
    <Aside
      key="unput"
      says={NOT_PUT}
      act={PUT}
      isBusy={!bob || busy > 0}
      onAct={() => taught.current && put(unput, taught.current)}
      onClose={() => {
        offAside(solve.current);
        setUnput(null);
      }}
    />
  ) : isAside ? (
    <Aside
      key={kept.aside}
      says={asideWords(kept.count)}
      act={kept.count > 1 ? "Bring one back" : "Bring it back"}
      isBusy={busy > 0}
      onAct={() => {
        toStay();
        bring("bringBack");
      }}
      onClose={() => {
        toStay();
        kept.close();
      }}
    />
  ) : null;

  // Under a lesson the board stays as it is, in its size: what is half typed, an answer that comes, and the saving go on. A question
  // about leaving is on the board, so the lesson makes way for it.
  const isUnder = lesson !== null && asking === null;
  const isEnded = ending.isShown && hasFoot && asking === null;
  return (
    <>
      <div className="board" inert={isUnder || isEnded} data-under={isUnder || undefined} style={{ "--document": `${wide.document}px`, "--chat": `${wide.chat}px` } as CSSProperties}>
      <header className="bar" onKeyDown={keepKeys}>
        {boards("btn quiet")}
        {board &&
          (renaming ? (
            <RenameField title={title} onDone={endRename} />
          ) : (
            <button
              type="button"
              className="name"
              title="Rename"
              ref={nameButton}
              onClick={() => {
                setError("");
                setRenaming(true);
              }}
            >
              {title}
            </button>
          ))}
        {/* Only a canvas that is there has a state of saving, or a document. */}
        {(snapshot || isAttempt) && <StateOfBoth drawing={state} attempt={attempt} />}
        {canPlace && (
          // Over a canvas that is covered nobody would see them come.
          <button type="button" className="btn push" disabled={at.document === "full"} onClick={() => setPalette(!palette)}>
            {palette ? "Hide pieces" : "Pieces"}
          </button>
        )}
        {canPlace && bob && <CommentsButton bob={bob} />}
        {canPlace && (
          <button type="button" className="btn" onClick={() => bob?.look(look === "light" ? "dark" : "light")}>
            {look === "light" ? "Dark board" : "Light board"}
          </button>
        )}
        {canPlace && bob && (
          <div className="views" role="group" aria-label="How the board looks">
            {(["drawn", "icon"] as const).map((each) => (
              <button key={each} type="button" aria-pressed={style === each} onClick={() => style !== each && bob.show(each)}>
                {each === "drawn" ? "Drawn" : "Icons"}
              </button>
            ))}
          </div>
        )}
        {canPlace && (
          <button
            type="button"
            className="btn"
            aria-expanded={isChat}
            onKeyDown={(e) => {
              // Enter that is held would hide it and show it again.
              if (isHeldPress(e)) e.preventDefault();
            }}
            onClick={() => {
              calledChat.current = !isChat;
              showChat(!isChat);
            }}
          >
            Chat
          </button>
        )}
      </header>
      <p className="unseen" role="status">
        {isUnput ? NOT_PUT : isAside ? asideWords(kept.count) : ""}
      </p>
      {isAttempt && <StageBar attempt={attempt} states={states} onOpen={openStage} />}
      {refused && isBoard && (
        // It goes by the press. Whoever was writing goes on.
        <div className="line" role="alert" onKeyDown={keepKeys} onMouseDown={keepFocus}>
          <span>{refused}</span>
          <button type="button" className="btn" onClick={() => void attempt.again()}>
            Try again
          </button>
        </div>
      )}
      {board && error && (
        <p className="line" role="alert" onKeyDown={keepKeys}>
          {error}
        </p>
      )}
      {/* An attempt has it in the row at the bottom, where it takes no height from the canvas. */}
      {aside && !acts && (
        <div className="line" onKeyDown={keepKeys} onMouseDown={keepFocus}>
          {aside}
        </div>
      )}
      {isConflict && (
        <div className="line" role="alert" onKeyDown={keepKeys}>
          <span>This board was changed on another screen.</span>
          {state.why && <span className="soft">{state.why}</span>}
          <button
            type="button"
            className="btn"
            title="Your drawing is set aside, and you can bring it back."
            onClick={() => {
              setError("");
              const offer = kept.loadsTheirs();
              go(() => {
                noteAnother();
                void loadAgain().then((isThere) => isThere && offer());
              });
            }}
          >
            Load theirs
          </button>
          <button
            type="button"
            className="btn"
            title="The other drawing is set aside, and you can bring it back."
            onClick={() => {
              kept.keepsMine();
              void saver.current?.keepMine();
            }}
          >
            Keep mine
          </button>
        </div>
      )}
      <div className="body">
        {(at.document === "beside" || at.document === "over") && <Edge of="document" wants={wants} />}
        {at.document !== "gone" && (
          <Document
            attempt={attempt}
            states={states}
            place={at.document}
            isBesideChat={isChat}
            isBusy={busy > 0}
            field={field}
            onOpen={openStage}
            onCompare={broken ? null : () => does.askAbout("compare")}
            acts={acts}
            came={came}
          />
        )}
        {/* The message of a board that cannot be shown stands where the canvas stood, and its buttons always work. */}
        <div className={board ? `work on-${look}` : "work"} ref={measure} inert={(busy > 0 && !broken) || at.document === "full"}>
          {!board && !error && <Opening />}
          {!board && error && (
            <div className="message" role="alert" onKeyDown={keepKeys}>
              <p>{error}</p>
              <p className="acts">
                <button type="button" className="btn main" onClick={() => void loadAgain()}>
                  Try again
                </button>
                {boards("btn")}
              </p>
            </div>
          )}
          {board && (
            <Suspense fallback={<p className="notice soft">Opening</p>}>
              <RenderGuard
                key={shown}
                onBroken={broke}
                instead={
                  <div className="message" role="alert" onKeyDown={keepKeys}>
                    <p>
                      {kept.isSecond ? "That drawing could not be shown either." : "This board could not be shown."}
                      {isSafe(state) && <OnceWordsAreSaved attempt={attempt}> Nothing was lost.</OnceWordsAreSaved>}
                      {kept.isSecond && kept.hasLast === false && " BOB has no other drawing of this board."}
                    </p>
                    <p className="acts">
                      {kept.hasLast && !isConflict && (
                        <button type="button" className="btn main" disabled={busy > 0} onClick={(e) => e.detail < 2 && bring("bringLast")}>
                          {kept.isSecond ? "Bring back the one before" : "Bring back the last drawing"}
                        </button>
                      )}
                      {boards("btn")}
                    </p>
                  </div>
                }
              >
                <Workspace
                  scene={board.scene}
                  files={board.files}
                  palette={palette === true}
                  covered={covered}
                  coveredLeft={coveredLeft}
                  from={at.document === "beside" ? wide.document : 0}
                  onChange={() => {
                    kept.drawn();
                    saver.current?.changed();
                  }}
                  onReady={(give) => setSnapshot(() => give)}
                  onBob={setBob}
                  onMore={isAttempt ? moreOf : undefined}
                />
              </RenderGuard>
            </Suspense>
          )}
        </div>
        {isChat && <Edge of="chat" wants={wants} />}
        {/* While the question about leaving stands too: what is applied then would go with "Leave without it", and the card would still say that it was. */}
        {isChat && (
          <ChatPanel
            chat={chat}
            asker={asker}
            bob={bob}
            title={title}
            attempt={isAttempt ? attempt : null}
            onOpen={openStage}
            onWrite={isAttempt ? write : null}
            onJoin={does.onJoin}
            onTeach={teachMe}
            onExplain={does.onExplain}
            lighting={lighting}
            guess={
              guessing && {
                guessing,
                onType: (text) => void guesses.set(guessAt(id, guessing.stage), text),
                onAsk: (text) => {
                  setGuessing(null);
                  // For the stage that it was written for, or not at all.
                  if (attempt.get().attempt?.stage === guessing.stage) does.askSolution(text);
                },
                onCheck: (text) => {
                  const not = attempt.get().attempt?.stage === guessing.stage ? does.check(guessing.stage, text) : "";
                  if (!not) setGuessing(null);
                  return not;
                },
                onCancel: () => {
                  solve.current?.focus({ preventScroll: true });
                  setGuessing(null);
                },
                onBlocked: () => setGuessing(null),
              }
            }
            goTo={goTo}
            toBoard={toBoard}
            isOver={at.chat === "over"}
            isBusy={busy > 0 || asking !== null}
            takesFocus={calledChat.current}
          />
        )}
        {teaching && !asking && (
          <div className="before-lesson" onKeyDown={keepKeys}>
            <Guess
              guessing={teaching}
              whyNot={asker.whyNot}
              isLesson
              onType={(text) => void guesses.set(guessAt(id, teaching.stage), text)}
              onAsk={(text) => teach(teaching.stage, text, true)}
              onCheck={(text) => {
                const not = does.check(teaching.stage, text);
                if (!not) setTeaching(null);
                return not;
              }}
              onCancel={cancelTeaching}
            />
          </div>
        )}
        <TeachMe
          teacher={teacher}
          attempt={attempt}
          bob={broken ? null : bob}
          // One thing at a time lies over the board, and nothing does while it is left.
          isOff={!hasFoot || busy > 0 || asking !== null || lesson !== null || teaching !== null || ending.isShown}
          onAsk={(question) => {
            // The question has the whole step in it, so the answer to the same one is about this step.
            const there = asker.checkedIn(question);
            if (there) {
              goToMessage(there);
              return ANSWERED;
            }
            const not = asker.whyNot();
            if (!not) asker.ask(question, { aim: "ask", isCheck: true });
            else bringChat();
            return not;
          }}
          onLesson={(stage) => teach(stage, "", false)}
          panels={`${at.document} ${at.chat}`}
          onClosed={() => (teachButton.current?.isConnected ? teachButton.current : solve.current)?.focus({ preventScroll: true })}
        />
        {asking && (
          <UnsavedOfBoth
            drawing={saving}
            attempt={attempt}
            onTryAgain={() => go(asking)}
            onStay={() => setAsking(null)}
            onLeave={() => {
              setAsking(null);
              asking();
            }}
          />
        )}
      </div>
      {acts && (
        // A press leaves the focus where it is, as in the row of the stages.
        <div className="foot" onKeyDown={keepKeys} onMouseDown={keepFocus}>
          <ViewButtons onView={chooseView} />
          {at.document === "gone" && <StageButtons {...acts} />}
          {aside || (at.document === "gone" && <StageQuestion attempt={attempt} />)}
        </div>
      )}
      </div>
      {isEnded && <Finished attempt={attempt} states={states} chat={chat} onStage={ending.toStage} onBoards={() => go(onHome)} onAgain={ending.again} onClose={ending.close} />}
      {lesson && question && (
        <OverBoard
          id={question}
          chapter={lesson.chapter}
          guess={lesson.guess}
          isSolving={lesson.isSolving}
          isAway={!isUnder}
          onBack={backFromLesson}
          onPut={{ put, isThere: isOnBoard, not: bob && busy === 0 ? null : "Your board is not ready." }}
        />
      )}
    </>
  );
}
