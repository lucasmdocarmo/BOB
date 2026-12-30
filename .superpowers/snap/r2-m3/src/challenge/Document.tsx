// The document of an attempt, beside the canvas or in its place: the brief, and the nine stages with what the learner wrote.
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { isComposing, keepFocus } from "../canvas/field.ts";
import { finishTyping, inTextField } from "../canvas/scene.ts";
import { isAll, isUndo, ownKeys } from "../chat/keys.ts";
import { verdictWords } from "../chat/words.ts";
import { settingsWindow } from "../settings/store.ts";
import { TOO_LONG, tooLong, type OpenAttempt } from "./attempt.ts";
import { StageButtons, type StageActs } from "./Foot.tsx";
import { GuideOf, useGuide } from "./Guide.tsx";
import type { Layout } from "./layout.ts";
import { Question } from "./Question.tsx";
import { Mark, ToClaude } from "./StageBar.tsx";
import { STAGES, isWritten } from "./stages.ts";
import { markOf } from "./state.ts";
import type { States } from "./states.ts";
import "../styles/challenge.css";

const ON_CANVAS = "Draw it on the canvas. Write here what a drawing cannot say.";
/** What the empty field of a stage says, where that is more than "Your answer". */
const EMPTY: Readonly<Record<number, string>> = { 1: "Functional: what it must do\nNon-functional: how well it must do it" };
/** Left free above and below a stage that is brought into view. */
const EDGE = 8;

/**
 * Whether nobody can mean the drawing: the document covers it, or the board is being left. In both the canvas takes no focus, so
 * the page has it, and Excalidraw takes the page's keys for its own.
 */
const isOutOfReach = () => document.querySelector(".work[inert]") !== null;

/**
 * No key of the document's is for the drawing, undo neither. And while the drawing is out of reach no key is that comes from
 * anywhere else but a text. The canvas listens on the window, before the document hears of a key. So this does too, and it is the
 * first: the board's screen brings this file along, and each canvas starts to listen when it shows.
 */
window.addEventListener(
  "keydown",
  (e) => {
    const { target } = e;
    if (!(target instanceof Element) || inTextField(target) || settingsWindow.get() !== null) return;
    // The chat lets only undo and redo go on to the drawing.
    if (target.closest(".chat")) return void (isUndo(e) && isOutOfReach() && e.stopImmediatePropagation());
    const own = target.closest(".document");
    const isNobodys = target === document.body;
    // Without Cmd a key goes no further than what has the focus, unless nothing has it.
    if (!(own || isOutOfReach()) || !(e.metaKey || e.ctrlKey || isNobodys)) return;
    e.stopImmediatePropagation();
    if (isNobodys && e.key === "Escape") e.preventDefault(); // or macOS leaves full screen
    if (!isAll(e)) return;
    e.preventDefault();
    // Without the two buttons under them.
    const words = (own ?? document.querySelector(".document.full"))?.querySelector(".scroll");
    if (words) getSelection()?.selectAllChildren(words);
  },
  true,
);
// "Cut" of the Edit menu comes without a key.
window.addEventListener("cut", (e) => void (e.target === document.body && isOutOfReach() && e.stopImmediatePropagation()), true);
// Two fingers on the trackpad zoom the drawing from anywhere on the page.
window.addEventListener("gesturestart", (e) => void (e.target instanceof Element && e.target.closest(".document") && e.stopImmediatePropagation()), true);

/**
 * Brings a stage into view by the shortest way, in the document alone: `scrollIntoView` would move whatever lies around it too. At
 * once, so that nothing glides. Of one that is higher than what shows, `fromTop` brings its name.
 */
function intoView(stage: Element | null | undefined, fromTop = false): void {
  const scroll = stage?.closest(".scroll");
  if (!stage || !scroll) return;
  const [its, shown] = [stage.getBoundingClientRect(), scroll.getBoundingClientRect()];
  const [above, below] = [its.top - EDGE - shown.top, its.bottom + EDGE - shown.bottom];
  if (fromTop && below > above) scroll.scrollTop += above;
  else if (above < 0 && below < 0) scroll.scrollTop += Math.max(above, below);
  else if (above > 0 && below > 0) scroll.scrollTop += Math.min(above, below);
}

/** Puts the focus into the field of the open stage, and that stage into view. Whoever writes there already is left where they are. */
export function toField(field: HTMLTextAreaElement | null): void {
  const isWriting = field !== null && field === document.activeElement;
  field?.focus({ preventScroll: true });
  // A text on the board that ends by this gives the focus to the drawing.
  if (field !== document.activeElement) field?.focus({ preventScroll: true });
  intoView(field?.closest(".stage"), !isWriting);
}

/** `about`: the ids of what stands above the field and belongs to it. */
type FieldProps = { attempt: OpenAttempt; stage: number; text: string; about: string; field: RefObject<HTMLTextAreaElement | null> };

type Caret = [start: number, end: number, direction: "forward" | "backward" | "none"];

/**
 * A new field each time that BOB itself has changed the words, as with lines from Claude. WebKit keeps its steps for undo, and would
 * do them on words that are others by now. So undo goes back as far as that.
 */
function Field(props: FieldProps): ReactNode {
  const { attempt, stage, text } = props;
  /** The words as they were typed here, how often others came, and how often these have changed. */
  const [own, setOwn] = useState({ text, count: 0, changes: 0 });
  if (own.text !== text) setOwn({ text, count: own.count + 1, changes: 0 });
  /** Where the learner was writing in the field that goes. */
  const caret = useRef<Caret | null>(null);
  const type = (typed: string) => {
    setOwn((now) => ({ ...now, text: typed, changes: now.changes + 1 }));
    attempt.type(stage, typed);
  };
  return <Writing key={own.count} {...props} changes={own.changes} caret={caret} onType={type} />;
}

type WritingProps = FieldProps & { changes: number; caret: RefObject<Caret | null>; onType: (text: string) => void };

function Writing({ attempt, stage, text, about, field, changes, caret, onType }: WritingProps): ReactNode {
  const why = useId();
  const isTooLong = tooLong(text);
  const [keys] = useState(ownKeys);
  // With the first focus the caret goes to the end. A field that has just come has it at its start.
  const isNew = useRef(true);
  useLayoutEffect(() => {
    const at = field.current;
    if (!at) return;
    if (caret.current) {
      at.focus({ preventScroll: true });
      at.setSelectionRange(...caret.current);
    }
    return () => void (caret.current = document.activeElement === at ? [at.selectionStart, at.selectionEnd, at.selectionDirection] : null);
  }, [field, caret]);
  // Nobody hears of the end of a word whose field goes with its stage.
  useEffect(() => () => attempt.composing(null), [attempt]);
  return (
    <>
      {/*
        The words once more, unseen: they make the field as high as it has to be. With the first <select> that WebKit draws, a picker of
        the chat, it no longer follows `attr()`, until a style of the element itself changes. This one changes with each change of the words.
      */}
      <div className="grows" data-text={text} style={{ "--changes": changes } as CSSProperties}>
        <textarea
          ref={field}
          className="field"
          rows={3}
          value={text}
          aria-label={`Your answer to stage ${stage}, ${STAGES[stage - 1]}`}
          aria-describedby={isTooLong ? `${about} ${why}` : about}
          aria-invalid={isTooLong || undefined}
          placeholder={EMPTY[stage] ?? "Your answer"}
          onChange={(e) => onType(e.target.value)}
          onCompositionStart={() => attempt.composing(stage)}
          onCompositionEnd={() => attempt.composing(null)}
          onKeyDown={keys.onKeyDown}
          onKeyUp={keys.onKeyUp}
          onBlur={() => {
            keys.onBlur();
            attempt.composing(null);
          }}
          onFocus={(e) => {
            // A press puts it where it is pressed, after this.
            if (isNew.current) e.target.setSelectionRange(e.target.value.length, e.target.value.length);
            isNew.current = false;
          }}
        />
      </div>
      {isTooLong && (
        <p id={why} className="wrong" role="alert">
          {TOO_LONG}
        </p>
      )}
    </>
  );
}

/**
 * Keeps the open stage in view when the document gets another width, as with another view or with the chat beside it: a long brief
 * above it then has more lines, or fewer. Whoever had scrolled away from the stage, to read the brief, is left where they are.
 */
function useStageInView(field: RefObject<HTMLTextAreaElement | null>): RefObject<HTMLDivElement | null> {
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const at = page.current;
    if (!at) return;
    const toStage = () => intoView(field.current?.closest(".stage"));
    toStage();
    let [wasInView, width] = [true, at.clientWidth];
    const look = () => {
      const [stage, shown] = [field.current?.getBoundingClientRect(), at.getBoundingClientRect()];
      wasInView = stage !== undefined && stage.bottom > shown.top && stage.top < shown.bottom;
    };
    at.addEventListener("scroll", look);
    // Its text grows with every line that is typed too, and then nothing is to move.
    const sizes = new ResizeObserver(() => {
      if (at.clientWidth !== width && wasInView) toStage();
      width = at.clientWidth;
      look();
    });
    for (const each of [at, at.firstElementChild]) if (each) sizes.observe(each);
    return () => {
      at.removeEventListener("scroll", look);
      sizes.disconnect();
    };
  }, [field]);
  return page;
}

type Props = {
  attempt: OpenAttempt;
  /** Of the nine stages. */
  states: States;
  place: Exclude<Layout["document"], "gone">;
  /** The chat shows, and one that covers the canvas ends where that begins. */
  isBesideChat: boolean;
  /** The board is being left, and takes no word meanwhile: it would be too late to be saved. */
  isBusy: boolean;
  /** The field of the open stage, for whoever opens another one. */
  field: RefObject<HTMLTextAreaElement | null>;
  onOpen: (stage: number) => void;
  /** Asks Claude for a strong answer beside the learner's. Without it there is no button. */
  onCompare: (() => void) | null;
  /** The buttons under it. Without them there are none. */
  acts: StageActs | null;
  /** What to say for a moment when something came in that the learner did not type here, or "". */
  came: string;
};

export function Document({ attempt, states, place, isBesideChat, isBusy, field, onOpen, onCompare, acts, came }: Props): ReactNode {
  const { attempt: at } = useSyncExternalStore(attempt.watch, attempt.get);
  const now = useSyncExternalStore(states.watch, states.get);
  const [asked, hint] = [useId(), useId()];
  const { guide, why, toggle } = useGuide(at?.board_id ?? "");
  const page = useStageInView(field);
  useEffect(() => {
    // The canvas under it takes no focus, and with none the keys would be for nobody.
    if (place === "full" && document.activeElement === document.body) toField(field.current);
  }, [place, field]);

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    e.stopPropagation();
    // Nothing here closes by it, and macOS would leave full screen.
    if (e.key === "Escape" && !isComposing(e)) e.preventDefault();
  };
  /**
   * A text that is open on the board ends first. Excalidraw takes the focus for the drawing with that, and the press would not bring
   * it here. Whoever writes in the chat keeps the focus on "Compare with a strong answer": on the page their keys would be the drawing's.
   */
  const onPointerDown = () => {
    if (!document.activeElement?.closest(".chat, .document")) void finishTyping();
  };

  if (!at) return null;
  const shownGuide = at.stage === STAGES.length ? guide : null;
  return (
    <section
      className={`document ${place}${place === "full" && isBesideChat ? " beside-chat" : ""}`}
      aria-label="Document"
      inert={isBusy}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
    >
      {/* The focus is for a press on what takes none by itself: the page would get it, and its keys the drawing. */}
      <div ref={page} className="scroll" tabIndex={-1}>
        <div className="page">
          <h2>Brief</h2>
          <p className="brief">{at.brief}</p>
          {STAGES.map((name, i) => {
            const stage = i + 1;
            const isOpen = at.stage === stage;
            const { text = "", judged = null } = at.answers[i] ?? {};
            const state = now[i];
            const ready = state?.ready ?? null;
            const mark = state ? markOf(state, judged, isOpen) : "";
            return (
              <section key={name} className={isOpen ? "stage open" : "stage"}>
                <h2>
                  <button type="button" aria-expanded={isOpen} data-ready={ready ?? undefined} onClick={() => onOpen(stage)}>
                    <span className="number">{stage}</span>
                    <span className="dash"> - </span>
                    <span className="name">{name}</span>
                    {(mark || ready !== null) && (
                      <span className="reviewed">
                        {mark && <span>{mark} </span>}
                        {ready !== null && (
                          <span>
                            <Mark ready={ready} />
                            {verdictWords(ready)}
                          </span>
                        )}
                      </span>
                    )}
                  </button>
                </h2>
                {isOpen ? (
                  <>
                    <p id={asked}>
                      <Question of={at.questions[i] ?? ""} />
                    </p>
                    {!isWritten(stage) && (
                      <p id={hint} className="soft">
                        {ON_CANVAS}
                      </p>
                    )}
                    <Field attempt={attempt} stage={stage} text={text} about={isWritten(stage) ? asked : `${asked} ${hint}`} field={field} />
                    {stage === STAGES.length && (
                      <div className="acts">
                        {onCompare && (
                          <ToClaude isOn={acts?.canWork === true} onPress={onCompare}>
                            Compare with a strong answer
                          </ToClaude>
                        )}
                        <button type="button" className="btn" aria-expanded={guide !== null} onClick={toggle}>
                          {guide ? "Hide the marking guide" : "Show the marking guide"}
                        </button>
                        {why && (
                          <p className="wrong" role="alert">
                            {why}
                          </p>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {/* Above the words, for they are many. */}
                    {tooLong(text) && <p className="wrong">{TOO_LONG}</p>}
                    {/* A press opens the stage, as one on its name does. Who marks words to copy them stays. */}
                    {text && (
                      <p className="written" onClick={() => getSelection()?.isCollapsed !== false && onOpen(stage)}>
                        {text}
                      </p>
                    )}
                  </>
                )}
                {shownGuide && <GuideOf guide={shownGuide} stage={stage} />}
              </section>
            );
          })}
        </div>
        {/* It is always there, or nobody would hear what comes into it. */}
        <p className="came" role="status">
          {came}
        </p>
      </div>
      {acts && (
        // A press beside the buttons leaves the focus where it is, too.
        <div className="do" onMouseDown={keepFocus}>
          <StageButtons {...acts} />
        </div>
      )}
    </section>
  );
}
