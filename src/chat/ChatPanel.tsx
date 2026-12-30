// The chat with Claude beside the canvas: what was said, and the box for the next question.
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type FocusEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import type { Bob } from "../canvas/bob.ts";
import type { OpenAttempt } from "../challenge/attempt.ts";
import { isWritten } from "../challenge/stages.ts";
import { isComposing, isWaiting } from "../canvas/field.ts";
import { finishTyping, inTextField } from "../canvas/scene.ts";
import { claude, claudeWords } from "../claude/status.ts";
import { settings, settingsWindow } from "../settings/store.ts";
import { Answer, type ToBoard } from "./Answer.tsx";
import { Box } from "./Box.tsx";
import type { Chat } from "./asking.ts";
import { Guess } from "./Guess.tsx";
import { isAll, isHeldPress, isUndo } from "./keys.ts";
import { Late } from "./Late.tsx";
import type { Lighting, Lit } from "./lighting.ts";
import { LitParts } from "./Lit.tsx";
import { Credits, NotReady } from "./NotReady.tsx";
import { Proposed } from "./Proposed.tsx";
import { appliedIn, canExplain, type Settled } from "./talk.ts";
import type { Asker } from "./useAsking.ts";
import { Verdict } from "./Verdict.tsx";
import { endedWords, subjectWords } from "./words.ts";
import "../styles/chat.css";
import "../styles/not-ready.css";

const OFFERS = ["What would an interviewer ask about this design?", "Where does this design break first?"];
/** On an attempt, about the stage that is open. */
const OFFERS_OF_STAGE = ["Give me a hint for this stage.", "What would an interviewer ask here?"];
const ABOUT_SELECTED = "Explain the parts I selected.";
/** So near its end the text counts as read to the end, and scrolls along. */
const AT_END = 4;
/** So much room stays above a message that the learner goes back to. */
const ABOVE = 10;
/** After so long without a word an answer looks finished, in ms. */
const QUIET = 1500;

const LEAVING = "The board is not ready. Press again in a moment.";
const NOTHING: readonly string[] = [];
const never = () => () => {};

/**
 * Cmd+A takes the messages, and of the other keys with Cmd only undo and redo go on to the drawing. The canvas listens for those
 * on the window, before the panel hears of them. So this does too, and it is the first: the board's screen brings this file
 * along, and each canvas starts to listen when it shows.
 */
window.addEventListener(
  "keydown",
  (e) => {
    const said = e.target instanceof Element && !inTextField(e.target) ? e.target.closest(".chat")?.querySelector(".all-said") : null;
    if (!said || !(e.metaKey || e.ctrlKey) || isUndo(e)) return;
    e.stopImmediatePropagation();
    if (!isAll(e)) return;
    e.preventDefault();
    getSelection()?.selectAllChildren(said);
  },
  true,
);

/** `lit`: the parts of the board that this answer has lit, or null when it lights none. */
type MessageProps = Omit<ComponentProps<typeof Verdict>, "message"> & ComponentProps<typeof Proposed> & { lit: Lit | null; onUnlit: () => void };

const Message = memo(function Message({ message, onOpen, lit, onUnlit, ...on }: MessageProps): ReactNode {
  const ended = endedWords(message.ended);
  if (message.role === "learner") return <Question text={message.text} />;
  return (
    <div className={message.odd ? "said odd" : "said"} data-message={message.id}>
      <span className="unseen">Claude: </span>
      {/* In words, not by the edge alone. */}
      {message.odd && <p className="odd-title">This question does not fit here</p>}
      <Answer text={message.text} parts={message.parts} bob={on.bob} toBoard={on.toBoard} />
      {lit && on.bob && <LitParts lit={lit} bob={on.bob} onClear={onUnlit} />}
      <Proposed message={message} {...on} />
      {ended && <p className="soft">{ended}</p>}
      <Verdict message={message} onOpen={onOpen} />
    </div>
  );
});

function Question({ text }: { text: string }): ReactNode {
  return (
    <div className="question">
      <span className="unseen">You: </span>
      {text}
    </div>
  );
}

/** Keeps the end of a text in view while it grows, unless the learner has scrolled up in it. */
function useEndInView(changed: unknown) {
  const view = useRef<HTMLDivElement>(null);
  const isAtEnd = useRef(true);
  const last = useRef(0);
  const toEnd = () => {
    const at = view.current;
    if (!at || !isAtEnd.current) return;
    at.scrollTop = at.scrollHeight;
    // The browser tells of this only later, and the learner may have scrolled up by then.
    last.current = at.scrollTop;
  };
  useLayoutEffect(toEnd, [changed]);
  useEffect(() => {
    if (!view.current) return;
    // The box under it grows with what is typed, and takes from its height. The list of what Claude proposes grows by what is drawn.
    const sizes = new ResizeObserver(toEnd);
    for (const each of [view.current, view.current.querySelector(".all-said")]) if (each) sizes.observe(each);
    return () => sizes.disconnect();
  }, []);
  const onScroll = () => {
    const at = view.current;
    if (!at) return;
    // Only a move up is the learner's: the text can have grown since the last one down.
    if (at.scrollHeight - at.scrollTop - at.clientHeight <= AT_END) isAtEnd.current = true;
    else if (at.scrollTop < last.current) isAtEnd.current = false;
    last.current = at.scrollTop;
  };
  const goToEnd = () => {
    isAtEnd.current = true;
    toEnd();
  };
  /** Whatever grows now grows downwards: what the learner has just pressed stays under the pointer. */
  const stay = () => void (isAtEnd.current = false);
  return { view, onScroll, goToEnd, stay };
}

type Props = {
  chat: Chat;
  /** The one way out for a question. */
  asker: Asker;
  /** Null while there is no canvas. */
  bob: Bob | null;
  /** The name of the board. */
  title: string;
  /** Null for a board that is no attempt at a question. */
  attempt: OpenAttempt | null;
  /** Opens a stage of it. */
  onOpen: (stage: number) => void;
  /** Adds lines to its document. Null while there is none. */
  onWrite: ComponentProps<typeof Proposed>["onWrite"];
  /** Asks Claude for the connections that these pieces lack. */
  onJoin: (names: readonly string[]) => void;
  onTeach: NonNullable<ComponentProps<typeof Proposed>["onTeach"]>;
  onExplain: NonNullable<ComponentProps<typeof Proposed>["onExplain"]>;
  /** What the newest explanation lights on the board. */
  lighting: Lighting;
  /** Whether the learner is asked for a guess before a stage of it is solved, and what comes of that. Null when they are not. */
  guess: Pick<ComponentProps<typeof Guess>, "guessing" | "onType" | "onAsk" | "onCheck" | "onCancel"> & { /** Claude cannot be asked, and the chat says why. */ onBlocked: () => void } | null;
  /** The message that the learner goes back to. A new one with each time. */
  goTo: { message: string } | null;
  toBoard: ToBoard;
  /** It lies over the canvas, for which the window has no room beside it. */
  isOver: boolean;
  /** The board is being left, or another drawing is on its way to the canvas, which takes no stroke meanwhile. */
  isBusy: boolean;
  /** The learner has just asked for it, and wants to type. A board that opens keeps the focus on its canvas. */
  takesFocus: boolean;
};

export function ChatPanel({ chat, asker, bob, title, attempt, onOpen, onWrite, onJoin, onTeach, onExplain, lighting, guess, goTo, toBoard, isOver, isBusy, takesFocus }: Props): ReactNode {
  const now = useSyncExternalStore(chat.watch, chat.get);
  const lit = useSyncExternalStore(lighting.watch, lighting.get);
  const chosen = useSyncExternalStore(settings.watch, settings.get);
  const unread = useSyncExternalStore(settings.watch, settings.failure);
  const status = useSyncExternalStore(claude.watch, claude.get);
  const unknown = useSyncExternalStore(claude.watch, claude.failure);
  const isLooking = useSyncExternalStore(claude.watch, claude.looking);
  const names = useSyncExternalStore(bob?.watchDrawing ?? never, () => bob?.about() ?? NOTHING);
  /** The open one. */
  const stage = useSyncExternalStore(attempt?.watch ?? never, () => attempt?.get().attempt?.stage ?? null);
  const { messages, asking, state } = now;
  // While the board is being left an answer would be stopped at once, and paid for.
  const canAsk = asker.canAsk && !isBusy;
  const isReady = claudeWords(status).ready;
  const isNoted = chosen?.credits_noted === true;
  const isUnknown = status === null && !unknown;
  // While an answer comes there is its Stop, and while BOB still looks for Claude the question can be typed.
  const isBlocked = !asking && !isReady && !isUnknown;
  // A box that holds something, or has had the focus, stays under what blocks it: whoever is typing sees nothing of theirs go.
  const [isUsed, setIsUsed] = useState(false);
  const hasBox = !isBlocked || isUsed || now.draft !== "";

  // While BOB looks for Claude again nothing goes away that the learner may be writing in: only its buttons are off then. But a guess
  // goes with its stage, also when the library says that another one is open.
  const isAsked = !asking && state !== "unread" && guess?.guessing.stage === stage;
  const canGuess = isAsked && !isBlocked && isNoted && !asker.why;
  useEffect(() => {
    if (guess && !canGuess && state !== "reading") guess.onBlocked();
  }, [guess, canGuess, state]);
  /** The newest solution on the board of the open stage, if that is a drawn one. */
  const applied = stage === null || asking || isWritten(stage) ? undefined : appliedIn(messages, stage);

  const box = useRef<HTMLTextAreaElement>(null);
  const says = useRef<HTMLDivElement>(null);
  /** Never to a button by itself: the next key that the learner types would press it. */
  const toBox = useCallback(() => {
    const at = box.current ?? says.current;
    at?.focus({ preventScroll: true });
    // A text on the board that ends by this gives the focus to the drawing.
    if (at !== document.activeElement) at?.focus({ preventScroll: true });
  }, []);
  const isTyped = useRef(false);
  const settle = useCallback(
    (id: string, state: Settled) => {
      const of = chat.get().messages.find((message) => message.id === id);
      void chat.settle(id, state);
      // The library keeps that with the proposal itself.
      if (state === "applied" && of?.aim === "solve" && of.stage !== null) attempt?.solved(of.stage);
      isTyped.current = false;
      toBox();
    },
    [chat, attempt, toBox],
  );
  const unlight = useCallback(() => {
    lighting.off();
    // The button goes with its line, and without this the drawing would have the next key.
    isTyped.current = false;
    toBox();
  }, [lighting, toBox]);
  const { view, onScroll, goToEnd, stay } = useEndInView(now);
  const request = asking?.id;
  useLayoutEffect(() => {
    // A button beside the chat can have asked it, and whoever pressed that wants to see the answer come.
    if (request !== undefined) goToEnd();
  }, [request]);

  useLayoutEffect(() => {
    const said = goTo && view.current?.querySelector(`[data-message="${CSS.escape(goTo.message)}"]`);
    if (!said) return;
    stay();
    view.current!.scrollTop += said.getBoundingClientRect().top - view.current!.getBoundingClientRect().top - ABOVE;
  }, [goTo]);

  const ask = (question: string) => {
    if (!canAsk || !question.trim()) return;
    asker.ask(question);
    isTyped.current = false;
    goToEnd();
    toBox();
  };

  const askWith = (words: string) => {
    guess?.onAsk(words);
    isTyped.current = false;
    toBox();
  };
  const checkWith = (words: string): string => {
    const not = guess?.onCheck(words) ?? "";
    // The line stays to be made better.
    if (not) return not;
    isTyped.current = false;
    toBox();
    return "";
  };

  // Whatever goes, a name in an answer that has ended, Stop or "Check again", takes the focus with it and tells nobody. If it was
  // in the panel it stays there: no keys of the chat's are to reach the drawing.
  const panel = useRef<HTMLElement>(null);
  const [hasFocus] = useState(() => ({ current: takesFocus }));
  const lose = (e: FocusEvent<HTMLElement>) => {
    // Settings only borrow it.
    if (settingsWindow.get() !== null) return;
    if (e.target.isConnected && !isWaiting(e.target) && !e.currentTarget.contains(e.relatedTarget)) hasFocus.current = false;
  };
  const keep = () => {
    if (hasFocus.current && document.activeElement === document.body) toBox();
  };
  useEffect(() => {
    if (takesFocus) toBox();
    if (!panel.current) return;
    const changes = new MutationObserver(keep);
    changes.observe(panel.current, { childList: true, subtree: true });
    return () => changes.disconnect();
  }, []);
  const isUnderSettings = useSyncExternalStore(settingsWindow.watch, settingsWindow.get) !== null;
  useEffect(() => {
    // By now Settings have given the focus back, for React cleans up what goes before it calls any effect. But what had it can
    // be gone, or off while BOB asks how Claude stands, and then nothing has it.
    if (!isUnderSettings) keep();
  }, [isUnderSettings]);

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (inTextField(e.target) || !isUndo(e)) e.stopPropagation();
    if (isHeldPress(e) && e.target instanceof HTMLButtonElement) e.preventDefault();
    // Nothing here closes by it, and macOS would leave full screen.
    if (e.key === "Escape" && !isComposing(e)) e.preventDefault();
  };
  /**
   * A text that is open on the board ends first. Excalidraw takes the focus for the drawing with that, and the press would not bring
   * it here. Whoever writes in the document keeps the focus: no button here takes it, and on the page its keys would be the drawing's.
   */
  const onPointerDown = () => {
    if (!document.activeElement?.closest(".chat, .document")) void finishTyping();
  };
  /**
   * A press on a button leaves the focus where it is, or whoever types on after it would type on the drawing. So does the second
   * press of a double click that began on one: by then the button can be gone, and it lies on what was behind.
   */
  const wasOnButton = useRef(false);
  const onMouseDown = (e: MouseEvent<HTMLElement>) => {
    const isOnButton = e.target instanceof Element && e.target.closest("button, label") !== null;
    if (e.detail <= 1) wasOnButton.current = isOnButton;
    if (isOnButton || (wasOnButton.current && !inTextField(e.target))) e.preventDefault();
  };

  const own = attempt ? OFFERS_OF_STAGE : OFFERS;
  const offers = names.length > 0 ? [...own, ABOUT_SELECTED] : own;
  const isEmpty = state === "ready" && messages.length === 0 && !asking;
  return (
    <aside
      ref={panel}
      className={isOver ? "chat over" : "chat"}
      aria-label="Chat with Claude"
      // For a press on what takes no focus by itself, such as the reason of a failure: the page would get it, and its keys the drawing.
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onMouseDown={onMouseDown}
      onFocus={() => (hasFocus.current = true)}
      onBlur={lose}
    >
      {status?.recorded && <p className="recorded">Test copy: these are recorded answers. BOB Dev never asks Claude.</p>}

      <div className="talk" ref={view} onScroll={onScroll} tabIndex={0} role="group" aria-label="Messages">
        {state === "unread" && (
          <div className="before" role="alert">
            <p>{now.why}</p>
            <button type="button" className="btn" onClick={() => void chat.load()}>
              Try again
            </button>
          </div>
        )}
        <div className="all-said">
          {/* It is there only once the chat is read, or all of it would be read out. */}
          {state === "ready" && (
            <div role="log" aria-label="What was said" onChange={stay}>
              {/* What was settled is not drawn anew when the board is left. Every other one is: one with lines alone needs no marks to be applied. */}
              {messages.map((message, at) => (
                <Message
                  key={message.id}
                  message={message}
                  chat={chat}
                  bob={bob}
                  isShown={message.id === now.shown}
                  canGoOn={!asking && at === messages.length - 1 && message.stage === stage}
                  isBusy={isBusy && message.state === "open"}
                  toBox={toBox}
                  toBoard={toBoard}
                  onWrite={onWrite}
                  onSettle={settle}
                  onOpen={!asking && at === messages.length - 1 ? onOpen : null}
                  onJoin={message === applied ? onJoin : null}
                  onTeach={attempt && !isBusy && message.stage !== null && message === appliedIn(messages, message.stage) ? onTeach : null}
                  onExplain={!isBusy && canExplain(messages, message) ? onExplain : null}
                  lit={lit?.at === message.id ? lit : null}
                  onUnlit={unlight}
                />
              ))}
            </div>
          )}
          {/* Beside the log: read out piece by piece, nobody could follow it. The whole answer goes into the log. */}
          {asking && (
            <div aria-live="off">
              <Question text={asking.question} />
              <div className="said">
                {asking.text ? <Answer text={asking.text} parts={now.parts} bob={bob} toBoard={toBoard} coming /> : <p className="soft">Claude is thinking</p>}
                {lit?.at === asking.id && bob && <LitParts lit={lit} bob={bob} onClear={unlight} />}
                {/* No words come while Claude writes its changes, and whoever presses Stop then loses them. A new one with every word. */}
                {asking.text && !now.isStopping && (
                  <Late key={asking.text} after={QUIET}>
                    Claude is still writing...
                  </Late>
                )}
              </div>
            </div>
          )}
        </div>
        {(state === "reading" || (state === "ready" && !bob)) && <Late>Opening the chat...</Late>}
        <p className="unseen" role="status">
          {asking ? "Claude is thinking" : ""}
        </p>
        {isReady && chosen && !isNoted && <Credits onDone={toBox} say={chat.say} />}
        {isEmpty && isReady && isNoted && !asker.why && (
          <div className="before">
            {/* They come to stand where "Done, start" or "Try again" was, under a pointer that may still be clicking. */}
            {offers.map((offer) => (
              <button key={offer} type="button" className="btn offer" disabled={!canAsk} onClick={(e) => e.detail <= 1 && ask(offer)}>
                {offer}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="asking">
        {/* It scrolls where the window is too low for all of it: the row with Send stays in view. */}
        <div className="why">
          {now.notice && (
            <p className="chat-notice" role="alert">
              {now.notice}
            </p>
          )}
          {unread && !chosen && (
            <div className="chat-notice" role="alert">
              <p>{unread}</p>
              <button type="button" className="btn" onClick={() => settings.load()}>
                Try again
              </button>
            </div>
          )}
          {asker.why && (
            <p className="chat-notice" role="alert">
              {asker.why}
            </p>
          )}
          {isBlocked && <NotReady says={says} />}
        </div>
        {title && (
          <p className="subject" title={subjectWords(title, stage)}>
            <span>{title}</span>
            {stage !== null && <span>{subjectWords(title, stage).slice(title.length)}</span>}
          </p>
        )}
        {guess && canGuess && <Guess {...guess} whyNot={() => (isBusy ? LEAVING : asker.whyNot())} onAsk={askWith} onCheck={checkWith} />}
        {hasBox && (
          <div onFocus={() => setIsUsed(true)}>
            <Box
              chat={chat}
              now={now}
              chosen={chosen}
              names={names}
              canAsk={canAsk}
              isLooking={!asking && (isUnknown || isLooking)}
              box={box}
              isTyped={isTyped}
              onUndo={bob && !isBusy ? (isRedo) => (isRedo ? bob.redo() : bob.undo()) : null}
              onAsk={ask}
            />
          </div>
        )}
      </div>
    </aside>
  );
}
