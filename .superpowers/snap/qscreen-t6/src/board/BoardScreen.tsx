import { Suspense, lazy, useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { packs } from "../api/packs.ts";
import { call, errorText } from "../api/tauri.ts";
import type { Board, VersionContent } from "../api/types.ts";
import type { Bob } from "../canvas/bob.ts";
import { focusOn, keepFocus } from "../canvas/field.ts";
import { finishTyping, inTextField, keepKeys, onLayer } from "../canvas/scene.ts";
import type { OpenAttempt } from "../challenge/attempt.ts";
import { Document, toField } from "../challenge/Document.tsx";
import { StageButtons, StageQuestion, ViewButtons, type StageActs } from "../challenge/Foot.tsx";
import { canvasIn, DOCUMENT, layoutOf } from "../challenge/layout.ts";
import { StageBar } from "../challenge/StageBar.tsx";
import { asked } from "../challenge/stages.ts";
import { useAttempt } from "../challenge/useAttempt.ts";
import { view, type View } from "../challenge/view.ts";
import type { ToBoard } from "../chat/Answer.tsx";
import { ChatPanel } from "../chat/ChatPanel.tsx";
import { Guess, type Guessing } from "../chat/Guess.tsx";
import { HasSolution, type WaysOn } from "../chat/HasSolution.tsx";
import { isHeldPress } from "../chat/keys.ts";
import { showChat, useChatShown, useLayout } from "../chat/shown.ts";
import { solutionIn, solvedIn } from "../chat/talk.ts";
import { useAsking } from "../chat/useAsking.ts";
import { useChat } from "../chat/useChat.ts";
import { cameWords } from "../chat/words.ts";
import { RenameField } from "../home/Home.tsx";
import { leaving } from "../leaving.ts";
import { answerOf, isThere, notIn, type LessonAnswer } from "../lesson/answer.ts";
import { asSteps } from "../lesson/drawing.ts";
import { LESSONS, hasLesson } from "../lesson/going.ts";
import { isHeld } from "../lesson/keys.ts";
import type { Lesson } from "../lesson/lesson.ts";
import { OverBoard } from "../lesson/OverBoard.tsx";
import { withoutNotes, type El } from "../pieces/bob.ts";
import { settled } from "../saving/settle.ts";
import type { Snapshot } from "../saving/saver.ts";
import { canBeLost, isSafe } from "../saving/worse.ts";
import { RenderGuard } from "../ui/RenderGuard.tsx";
import { OnceWordsAreSaved, StateOfBoth, UnsavedOfBoth } from "./SavingOfBoth.tsx";
import { VersionsPanel } from "./VersionsPanel.tsx";
import { later, useBoardSaving } from "./useBoardSaving.ts";
import { useNotes } from "./useNotes.ts";
import { useLook, useStyle } from "./useLook.ts";

// Excalidraw is large: it is loaded when the first board opens, not with Home. An earlier version shows on the canvas
// alone: nothing of BOB's works on it.
const Canvas = lazy(() => import("../canvas/Canvas.tsx"));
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

export function BoardScreen({ id, onHome }: { id: string; onHome: () => void }): ReactNode {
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
  const [panel, setPanel] = useState(false);
  // The earlier version that is looked at, in place of the board, on a canvas without a saver.
  const [looking, setLooking] = useState<{ id: string; content: VersionContent } | null>(null);
  // Counts what was asked to be shown: an answer that arrives after a newer asking is not shown.
  const wanted = useRef(0);
  const saving = useBoardSaving(board, snapshot);
  const { saver, state, savedAt } = saving;
  // The question that this board is an attempt at, if there is one. Nor is that a state of this screen, for the same reason as the
  // chat below: only whether there is one, and what the library refused of it.
  const attempt = useAttempt(id);
  const reading = useSyncExternalStore(attempt.watch, () => attempt.get().state);
  const refused = useSyncExternalStore(attempt.watch, () => attempt.get().why);
  const wantedView = useSyncExternalStore(view.watch, view.get);
  /** Of the open stage, while the document shows. */
  const field = useRef<HTMLTextAreaElement>(null);
  const style = useStyle(looking ? null : bob);
  const look = useLook((looking?.content ?? board)?.scene ?? "", looking ? null : bob);
  const nameButton = useRef<HTMLButtonElement>(null);
  const focusName = useRef(false);
  // The chat goes on while its panel makes way for Earlier versions. It is no state of this screen: with every word that
  // comes the canvas would be drawn anew.
  const chat = useChat(id);
  const wantsChat = useChatShown();
  /** Whether the learner has anything on the board, also what Claude cannot be told of. */
  const isDrawnOn = () => withoutNotes((JSON.parse(snapshot?.().scene || "{}") as { elements?: El[] }).elements ?? []).length > 0;
  const asker = useAsking(chat, bob, attempt, isDrawnOn);
  const { applied: noteApplied, flush: putNotes } = useNotes(id, bob, chat, attempt, busy === 0 && asking === null && !looking && !broken);
  // What stands beside the canvas is there from the start, so that the canvas opens in the size it keeps. An earlier version has
  // none of it, nor has a board that cannot be read. When the drawing breaks the document stays, beside what says so: its words
  // can still be read, written and saved.
  const isBoard = !looking && (board !== null || !error);
  const isWorking = isBoard && !broken;
  const isAttempt = isBoard && reading === "ready";
  const at = useLayout({ view: !isAttempt ? "canvas" : broken ? "both" : wantedView, chat: isWorking && wantsChat, versions: panel });
  const isChat = at.chat !== "gone";
  const { covered, coveredLeft } = canvasIn(innerWidth, at);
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
  const [teaching, setTeaching] = useState<(Guessing & { isSolved: boolean }) | null>(null);
  /** The lesson's own answers tell whether the learner has one of them. Without it, a lesson that cannot be read says so when it is opened. */
  const taught = useRef<Lesson | null>(null);
  useEffect(() => {
    let isWanted = true;
    if (canTeach) LESSONS[question]?.().then((read) => isWanted && (taught.current = read), () => {});
    return () => {
      isWanted = false;
      taught.current = null;
    };
  }, [canTeach, question]);
  /** What the learner goes back to in the chat. */
  const [goTo, setGoTo] = useState<{ message: string } | null>(null);
  /** The lesson that lies over the board. */
  const [lesson, setLesson] = useState<{ chapter: number; guess: string } | null>(null);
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
  // Neither an earlier version nor a board that broke has a chat to read the answer in.
  useEffect(() => {
    if (looking || broken) chat.stop();
  }, [looking, broken, chat]);

  const show = useCallback((next: Board) => {
    wanted.current += 1;
    setLooking(null);
    setBoard(next);
    setShown((n) => n + 1);
    setSnapshot(null);
    setTitle(next.title);
    setBroken(false);
    setError("");
  }, []);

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

  /** Shows the board as the library has it now, on a fresh canvas. If it cannot be loaded, what shows now stays. */
  const loadAgain = useCallback(async () => {
    setBusy((n) => n + 1);
    try {
      show(await fetched(id, attempt));
    } catch (e) {
      setError(errorText(e));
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
        if (putNotes()) await new Promise<void>((done) => setTimeout(done));
        const made = saver.current;
        const safe = await Promise.all([!made || settled(made.flush, 5000, later), settled(attempt.flush, 5000, later)]);
        const yes = safe.every(Boolean);
        setAsking(yes ? null : () => to);
        return yes;
      } finally {
        setBusy((n) => n - 1);
      }
    },
    [saver, attempt, putNotes],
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

  /**
   * Shows an earlier version in place of the board. The board was left before this is called. Taking the canvas's
   * snapshot away stops its saver, so nothing can write the version, or anything else, over the board.
   */
  const lookAt = useCallback(
    async (versionId: string) => {
      const mine = ++wanted.current;
      setBusy((n) => n + 1);
      try {
        const content = await call("board_version", { board_id: id, version_id: versionId });
        if (mine !== wanted.current) return;
        setSnapshot(null);
        setBroken(false);
        setError("");
        setLooking({ id: versionId, content });
      } catch (e) {
        if (mine === wanted.current) setError(errorText(e));
      } finally {
        setBusy((n) => n - 1);
      }
    },
    [id],
  );

  /** Makes the version that is looked at the board again. The library keeps the drawing it replaces as an earlier version. */
  const goBack = async (versionId: string) => {
    setBusy((n) => n + 1);
    try {
      show(await call("restore_board_version", { board_id: id, version_id: versionId }));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy((n) => n - 1);
    }
  };

  // Escape closes the version first, then the panel. Excalidraw stops Escape before it gets to the page, so this
  // listens before it; a text field, Excalidraw's own included, keeps its Escape, and so does what lies over the drawing.
  // Not on the window itself: there a drag and a question listen, wherever the focus is, and stop an Escape that is theirs.
  useEffect(() => {
    if (!panel && !looking) return;
    const key = (e: KeyboardEvent) => {
      if (isHeld() || e.key !== "Escape" || inTextField(e.target) || onLayer(e.target)) return;
      e.preventDefault(); // or macOS leaves full screen
      // Not while an answer is on its way, as with the "Close" button: a second Escape would load the board twice.
      if (looking) {
        if (busy === 0) void loadAgain();
      } else setPanel(false);
    };
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  }, [panel, looking, loadAgain, busy]);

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
    const [isOnDocument, isOnCanvas] = [isOn(".document"), isOn(".work")];
    // What is being typed on the board ends before the canvas goes out of reach.
    if (next === "document" && isOnCanvas) void finishTyping();
    flushSync(() => {
      setPanel(false);
      view.set(next);
    });
    // The focus goes along with what had it. On a button of the row it stays.
    if (next === "document" && isOnCanvas) toField(field.current);
    if (next === "canvas" && isOnDocument) focusOn(null);
  }, []);

  /**
   * For what in the chat leads to the drawing: the document makes way where there is no room beside it for what the learner goes to.
   * One that covers the whole drawing does so wherever it cannot stand beside the canvas.
   */
  const toBoard = useCallback<ToBoard>(
    (what, then) => {
      const now = isAttempt ? view.get() : "canvas";
      const both = layoutOf(innerWidth, { view: "both", chat: true });
      const isRoom = (now === "both" || both.document === "beside") && bob?.fits(what, canvasIn(innerWidth, both)) !== false;
      const next = now === "canvas" || !isRoom ? "canvas" : "both";
      if (next === now) return then();
      chooseView(next);
      // The canvas has another size now. Excalidraw hears of that with the next frame, and goes by it from then on. The palette can
      // open only now, and take of the room.
      requestAnimationFrame(() => requestAnimationFrame(() => toBoard(what, then)));
    },
    [isAttempt, bob, chooseView],
  );
  /** The chat shows, and moves nobody. */
  const bringChat = () => {
    calledChat.current = false;
    setPanel(false);
    showChat(true);
  };
  /** Asks Claude for something about the open stage. The chat has the answer, or the reason why there is none. */
  const askAbout = (aim: "review" | "compare" | "solve", guess?: string, another?: "another") => {
    const stage = attempt.get().attempt?.stage;
    if (stage === undefined) return;
    bringChat();
    asker.ask(asked(aim, stage, guess, another), aim, another !== undefined);
  };
  /** Whether the stage has a solution that the learner has seen: from Claude, or from the lesson and put on the board. */
  const isSolved = (stage: number): boolean => {
    if (solvedIn(chat.get().messages, stage)) return true;
    const text = attempt.get().attempt?.answers[stage - 1]?.text ?? "";
    return taught.current !== null && isThere(answerOf(taught.current, stage), text, bob?.hasAnswer(stage) ?? false);
  };
  /** The ways on from a stage that is solved. `close` takes the question away. */
  const waysOn = (stage: number, close: () => void): WaysOn => ({
    onGoOn: () => {
      const said = solutionIn(chat.get().messages, stage);
      if (said) {
        bringChat();
        setGoTo({ message: said.id });
      }
      solve.current?.focus({ preventScroll: true });
      close();
      toField(field.current);
    },
    // Without a guess: the learner has read it already.
    onLesson: canTeach ? () => teach(stage, "") : undefined,
    onAnother: () => {
      close();
      // For the stage that was asked about, or not at all.
      if (attempt.get().attempt?.stage === stage) askAbout("solve", undefined, "another");
    },
    onNext: () => {
      close();
      openStage(stage + 1);
    },
  });
  /** Nothing goes out by this: first the learner says what they would do, or what they want when the stage is solved. */
  const askGuess = () => {
    const stage = attempt.get().attempt?.stage;
    if (stage === undefined) return;
    // A text on the board ends by the press, not by the focus that the guess takes: while React draws, Excalidraw cannot draw that.
    if (!document.activeElement?.closest(".chat, .document")) void finishTyping();
    bringChat();
    // The guess can be written meanwhile.
    if (!isSolved(stage)) asker.tellIfLooking();
    const text = guesses.get(guessAt(id, stage)) ?? "";
    const isSaid = chat.get().messages.some((message) => message.role === "learner" && message.text === asked("solve", stage, text));
    setGuessing({ stage, text: isSaid ? "" : text });
  };
  /** The same for a lesson, in a window of its own: it asks Claude nothing, so it also works where the chat cannot. */
  const askBeforeLesson = () => {
    const stage = attempt.get().attempt?.stage;
    if (stage === undefined) return;
    void finishTyping();
    setTeaching({ stage, text: guesses.get(guessAt(id, stage)) ?? "", isSolved: isSolved(stage) });
  };
  const cancelTeaching = () => {
    solve.current?.focus({ preventScroll: true });
    setTeaching(null);
  };
  const teach = (stage: number, guess: string) => {
    // Its keys would go on under the lesson.
    if (bob?.view().ask) bob.answer("cancel");
    setTeaching(null);
    setLesson({ chapter: stage, guess: guess.trim() });
  };
  const leaveLesson = () => {
    flushSync(() => setLesson(null));
    solve.current?.focus({ preventScroll: true });
  };
  /**
   * The lesson's answer goes into the document below what the learner wrote, and beside what they drew. What is there already does not
   * come a second time.
   */
  const put = (stage: number, { sketch, lines }: LessonAnswer) => {
    leaveLesson();
    openStage(stage);
    const fresh = notIn(attempt.get().attempt?.answers[stage - 1]?.text ?? "", lines);
    if (fresh.length > 0) write(stage, fresh);
    // Its note can be gone from the board all the same.
    else noteApplied(stage);
    if (!sketch) return;
    if (at.document === "full") chooseView("canvas");
    // The canvas has its size again with the next frame.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (bob?.drawAnswer(stage, asSteps(sketch))) focusOn(null);
    }));
  };
  // Not while the board is being left, nor while BOB asks about that: the answer would be stopped at once, and paid for.
  const canWork = !asker.isAnswering && busy === 0 && asking === null;

  const acts: StageActs | null = hasFoot ? { onSolve: canTeach ? askBeforeLesson : askGuess, onSubmit: () => askAbout("review"), canWork, canSolve: canTeach || canWork, solve } : null;

  /** The way back to the list, from the bar and from a message that stands in place of the canvas. */
  const boards = (style: string) => (
    <button type="button" className={style} onClick={() => go(onHome)}>
      Boards
    </button>
  );
  const earlier = (style: string) => (
    <button
      type="button"
      className={style}
      aria-expanded={panel}
      onClick={() => {
        // The chat that comes back after it was not called for.
        calledChat.current = false;
        setPanel(!panel);
      }}
    >
      Earlier versions
    </button>
  );
  // Only a canvas that is there takes pieces. An earlier version is only looked at.
  const canPlace = snapshot !== null && !broken && !looking;

  // Under a lesson the board stays as it is, in its size: what is half typed, an answer that comes, and the saving go on. A question
  // about leaving is on the board, so the lesson makes way for it.
  const isUnder = lesson !== null && asking === null;
  return (
    <>
      <div className="board" inert={isUnder} data-under={isUnder || undefined}>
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
              setPanel(false);
              showChat(!isChat);
            }}
          >
            Chat
          </button>
        )}
        {board && earlier(canPlace ? "btn" : "btn push")}
      </header>
      {isAttempt && <StageBar attempt={attempt} onOpen={openStage} />}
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
      {state.name === "conflict" && (
        <div className="line" role="alert" onKeyDown={keepKeys}>
          <span>This board was changed on another screen.</span>
          {state.why && <span className="soft">{state.why}</span>}
          <button
            type="button"
            className="btn"
            title="Your drawing stays under Earlier versions."
            onClick={() => {
              setError("");
              go(() => void loadAgain());
            }}
          >
            Load theirs
          </button>
          <button type="button" className="btn" title="The other drawing stays under Earlier versions." onClick={() => void saver.current?.keepMine()}>
            Keep mine
          </button>
        </div>
      )}
      <div className="body">
        {at.document !== "gone" && (
          <Document
            attempt={attempt}
            place={at.document}
            isBesideChat={isChat}
            isBusy={busy > 0}
            field={field}
            onOpen={openStage}
            onCompare={broken ? null : () => askAbout("compare")}
            acts={acts}
            came={came}
          />
        )}
        {/* Before the canvas, so that the Tab key reaches it from the bar; the styles put it on the right. */}
        {panel && (
          <VersionsPanel
            key={shown}
            boardId={id}
            fresh={savedAt}
            chosen={looking?.id ?? null}
            onChoose={(versionId) => {
              setError("");
              go(() => void lookAt(versionId));
            }}
            onClose={() => setPanel(false)}
          />
        )}
        {/* The message of a board that cannot be shown stands where the canvas stood, and its buttons always work. */}
        <div className="work" ref={measure} inert={(busy > 0 && !broken) || at.document === "full"}>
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
          {looking && (
            <div className="strip" onKeyDown={keepKeys}>
              <span>You are looking at an earlier version.</span>
              {/* Not twice: a second going back would keep the version itself as one more earlier version. And not
                  to a version that cannot be shown: it would become the board. */}
              <button type="button" className="btn" disabled={busy > 0 || broken} onClick={() => void goBack(looking.id)}>
                Go back to this version
              </button>
              <button type="button" className="btn" disabled={busy > 0} onClick={() => void loadAgain()}>
                Close
              </button>
            </div>
          )}
          {board && (
            <Suspense fallback={<p className="notice soft">Opening</p>}>
              <RenderGuard
                key={looking ? `version ${looking.id}` : shown}
                onBroken={broke}
                instead={
                  <div className="message" role="alert" onKeyDown={keepKeys}>
                    <p>
                      {looking ? "This earlier version could not be shown." : "This board could not be shown."}
                      {isSafe(state) && <OnceWordsAreSaved attempt={attempt}> Nothing was lost.</OnceWordsAreSaved>}
                    </p>
                    <p className="acts">
                      {boards("btn")}
                      {earlier("btn")}
                    </p>
                  </div>
                }
              >
                {looking ? (
                  <Canvas scene={looking.content.scene} files={looking.content.files} viewOnly />
                ) : (
                  <Workspace
                    scene={board.scene}
                    files={board.files}
                    palette={palette === true}
                    covered={covered}
                    coveredLeft={coveredLeft}
                    from={at.document === "beside" ? DOCUMENT : 0}
                    onChange={() => saver.current?.changed()}
                    onReady={(give) => setSnapshot(() => give)}
                    onBob={setBob}
                  />
                )}
              </RenderGuard>
            </Suspense>
          )}
        </div>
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
            guess={
              guessing && {
                guessing,
                onType: (text) => void guesses.set(guessAt(id, guessing.stage), text),
                onAsk: (text) => {
                  setGuessing(null);
                  // For the stage that it was written for, or not at all.
                  if (attempt.get().attempt?.stage === guessing.stage) askAbout("solve", text);
                },
                onCancel: () => {
                  solve.current?.focus({ preventScroll: true });
                  setGuessing(null);
                },
                onBlocked: () => setGuessing(null),
                ...waysOn(guessing.stage, () => setGuessing(null)),
              }
            }
            goTo={goTo}
            toBoard={toBoard}
            isOver={at.chat === "over"}
            isBusy={busy > 0 || asking !== null}
            takesFocus={calledChat.current}
          />
        )}
        {teaching?.isSolved && !asking && (
          <div className="before-lesson" onKeyDown={keepKeys}>
            {/* When Claude cannot be asked the chat says why, as for "Submit Answer". */}
            <HasSolution guessing={teaching} canAsk={canWork} {...waysOn(teaching.stage, () => setTeaching(null))} onCancel={cancelTeaching} />
          </div>
        )}
        {teaching && !teaching.isSolved && !asking && (
          <div className="before-lesson" onKeyDown={keepKeys}>
            <Guess
              guessing={teaching}
              canAsk
              isLesson
              onType={(text) => void guesses.set(guessAt(id, teaching.stage), text)}
              onAsk={(text) => teach(teaching.stage, text)}
              onCancel={cancelTeaching}
            />
          </div>
        )}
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
          {at.document === "gone" && <StageQuestion attempt={attempt} />}
        </div>
      )}
      </div>
      {lesson && question && (
        <OverBoard
          id={question}
          chapter={lesson.chapter}
          guess={lesson.guess}
          isAway={!isUnder}
          onBack={leaveLesson}
          onPut={{ put, not: bob ? null : "Your board is not ready." }}
        />
      )}
    </>
  );
}
