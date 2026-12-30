// The window that teaches a stage step by step. It lies over the board, can be moved and made larger, and changes nothing there: the light
// on the drawing goes with it, however it goes.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { later } from "../board/useBoardSaving.ts";
import type { Bob } from "../canvas/bob.ts";
import { keepFocus } from "../canvas/field.ts";
import { setPanelAside } from "../canvas/panelShown.ts";
import { inTextField, keepKeys } from "../canvas/scene.ts";
import type { OpenAttempt } from "../challenge/attempt.ts";
import { STAGES, isWritten } from "../challenge/stages.ts";
import { isHeldPress } from "../chat/keys.ts";
import { settingsWindow } from "../settings/store.ts";
import { RenderGuard } from "../ui/RenderGuard.tsx";
import { createPlaying, timeFor } from "./playing.ts";
import { SceneOf } from "./Scene.tsx";
import { ASKS, flowsBefore, lettersIn, questionAbout } from "./steps.ts";
import type { Now, Shown, Teacher } from "./teaching.ts";
import { useFrame, type Frame } from "./useFrame.ts";
import { useChanged } from "./useTeaching.ts";
import "./teach.css";

/** A stage that is drawn needs less of it: its picture is the canvas. */
const DRAWN = { width: 480, height: 330 };
const WRITTEN = { width: 480, height: 520 };

const PREPARING = "BOB is preparing the steps...";
const NOT_THERE = "The parts of this step are not on your board now.";
const ASKED = "The answer comes in the chat.";
const never = () => () => {};
/** So far an arrow key scrolls the text, in pixels. */
const LINE = 40;
/** Not the second half of a double click: what it meets has only just come to stand there. */
const press = (then: () => void) => (e: MouseEvent) => {
  if (e.detail <= 1) then();
};

type Does = {
  teacher: Teacher;
  attempt: OpenAttempt;
  /** Null while there is no canvas. */
  bob: Bob | null;
  /** Asks in the chat. Gives why nothing went out, or "". */
  onAsk: (question: string) => string;
  /** Opens the whole lesson at this stage. */
  onLesson: (stage: number) => void;
  /** Gives the focus back to the button that opened it. */
  onClosed: () => void;
  /** Which panels stand where: the window goes by them. */
  panels: string;
};

/** `isOff`: something else has the board now, such as a lesson or a question about leaving. */
export function TeachMe({ isOff, ...does }: Does & { isOff: boolean }): ReactNode {
  const { teacher, attempt, bob } = does;
  const now = useSyncExternalStore(teacher.watch, teacher.get);
  const stage = useSyncExternalStore(attempt.watch, () => attempt.get().attempt?.stage);
  const isAway = isOff || (now !== null && now.stage !== stage);
  useEffect(() => {
    if (isAway) teacher.close();
  }, [isAway, teacher]);
  useEffect(() => () => teacher.close(), [teacher]);
  // Until the library has answered there is nothing to show, and that takes a moment only.
  const isThere = now !== null && !isAway && now.state !== "looking";
  const wasThere = useRef(false);
  useLayoutEffect(() => {
    // However it went: what had the focus went with it, and the next key would be for the drawing.
    if (wasThere.current && !isThere && document.activeElement === document.body) does.onClosed();
    wasThere.current = isThere;
  }, [isThere]);
  if (!isThere) return null;
  return (
    <RenderGuard
      key={now.opening}
      instead={null}
      onBroken={() => {
        bob?.spotlight(null);
        teacher.close();
      }}
    >
      <Window now={now} {...does} />
    </RenderGuard>
  );
}

function Window({ now, ...does }: Does & { now: Now }): ReactNode {
  const { teacher, onClosed, panels } = does;
  const { stage, state, shown, why } = now;
  const root = useRef<HTMLElement>(null);
  const frame = useFrame(root, isWritten(stage) ? WRITTEN : DRAWN, !isWritten(stage), panels);
  const close = () => {
    teacher.close();
    onClosed();
  };
  const closes = useRef(close);
  closes.current = close;

  useLayoutEffect(() => root.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    // Also while the drawing has the focus, which the learner may have scrolled. Not from the chat or the document: there it means something else.
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape" || e.isComposing || e.defaultPrevented || inTextField(e.target) || settingsWindow.get() !== null) return;
      const on = e.target instanceof Element ? e.target : null;
      if (on !== document.body && !on?.closest(".teach, .work")) return;
      // What is half done on the board ends by it first, and so do a tool in hand and an open menu there.
      if (does.bob?.isInUse() || does.bob?.view().ask) return;
      if (!on?.closest(".teach") && ((does.bob && does.bob.view().tool !== "selection") || document.querySelector(".work .dropdown-menu"))) return;
      e.preventDefault(); // or macOS leaves full screen
      if (!e.repeat) closes.current();
    };
    addEventListener("keydown", onKey, true);
    return () => removeEventListener("keydown", onKey, true);
  }, [does.bob]);
  // A button that goes takes the focus with it, and the next key would be for the drawing.
  const hadFocus = useRef(true);
  useLayoutEffect(() => {
    if (hadFocus.current && document.activeElement === document.body) root.current?.focus({ preventScroll: true });
  });

  const name = `Teach Me: ${stage} - ${STAGES[stage - 1] ?? ""}`;
  return (
    <section
      ref={root}
      className="teach"
      role="dialog"
      aria-label={name}
      tabIndex={-1}
      // No button takes the focus by a press, but the window does: the arrow keys after it are to turn its pages, and move no piece.
      onPointerDown={() => {
        if (!root.current?.contains(document.activeElement)) root.current?.focus({ preventScroll: true });
      }}
      onFocus={() => (hadFocus.current = true)}
      onBlur={(e) => {
        if (e.target.isConnected) hadFocus.current = false;
      }}
      onKeyDown={(e) => {
        keepKeys(e);
        if (isHeldPress(e) && e.target instanceof HTMLButtonElement) e.preventDefault();
      }}
    >
      {shown && state === "ready" ? (
        // New steps begin at the first.
        <Steps key={keyOf(shown)} {...does} name={name} stage={stage} shown={shown} why={why} frame={frame} onClose={close} />
      ) : (
        <>
          <Head name={name} frame={frame} onClose={close} />
          <div className="body">
            <p role="status">{state === "preparing" ? PREPARING : why}</p>
            {state === "preparing" && <p className="soft">This takes about a minute. The steps are kept, so it is asked once.</p>}
          </div>
          <div className="foot-of">
            <div className="acts">
              {state === "preparing" ? (
                <button type="button" className="btn" onMouseDown={keepFocus} onClick={press(() => teacher.stop())}>
                  Stop
                </button>
              ) : (
                <button type="button" className="btn next" onMouseDown={keepFocus} onClick={press(() => teacher.open(stage))}>
                  Try again
                </button>
              )}
            </div>
          </div>
        </>
      )}
      <span className="corner" onPointerDown={frame.resize} aria-hidden="true" />
    </section>
  );
}

let made = 0;
const keys = new WeakMap<object, number>();
/** Another one for other steps. */
function keyOf({ steps }: Shown): number {
  const key = keys.get(steps) ?? ++made;
  keys.set(steps, key);
  return key;
}

const Head = ({ name, at, frame, onClose }: { name: string; at?: string; frame: Frame; onClose: () => void }): ReactNode => (
  <header onPointerDown={frame.move}>
    <h2>{name}</h2>
    {at && <span className="at">{at}</span>}
    <button type="button" className="btn quiet" onMouseDown={keepFocus} onClick={onClose}>
      Close
    </button>
  </header>
);

/** One of the short texts, with the word that says what it is. */
const Says = ({ is, className, children }: { is: string; className?: string; children: string }): ReactNode =>
  children && (
    <p className={className}>
      <b>{is}:</b> {children}
    </p>
  );

type StepsProps = Does & { name: string; stage: number; shown: Shown; why: string; frame: Frame; onClose: () => void };

function Steps({ teacher, attempt, bob, onAsk, onLesson, name, stage, shown, why, frame, onClose }: StepsProps): ReactNode {
  const { steps, isLesson, print } = shown;
  const [playing] = useState(() => createPlaying(steps.map((step) => timeFor(lettersIn(step))), later));
  const { at, isPlaying } = useSyncExternalStore(playing.watch, playing.get);
  useEffect(() => () => playing.end(), [playing]);
  const step = steps[at]!;
  const isLast = at === steps.length - 1;

  /** What the step shows on the board. The parts of a lesson are found by their keys. */
  const parts = useMemo(() => (isLesson ? step.show.flatMap((key) => bob?.ofLesson(key) ?? []) : step.show), [bob, step, isLesson]);
  /** How many of them are there now: the learner can erase one while its step shows. */
  const lit = useSyncExternalStore(bob?.watchDrawing ?? never, () => (bob ? parts.filter((part) => bob.has(part)).length : 0));
  const isLit = lit > 0;
  useLayoutEffect(() => {
    if (!bob) return;
    const giveBack = bob.holdView();
    // The parts of the step need the room more. A written stage shows none.
    if (!isWritten(stage)) setPanelAside(true);
    return () => {
      bob.spotlight(null);
      setPanelAside(false);
      giveBack();
    };
  }, [bob, stage]);
  useLayoutEffect(() => {
    if (!bob) return;
    const light = () => bob.spotlight(isLit ? parts : null);
    // Only with the first step: later its buttons stay under the pointer, and the drawing makes way.
    if (at === 0) frame.keepOff(bob, parts);
    light();
    frame.onPlaced(light);
    return () => frame.onPlaced(null);
  }, [bob, parts, isLit, at, frame]);

  const isChanged = useChanged(bob, attempt, stage, print);
  /** The step whose other way is open. */
  const [ifAt, setIfAt] = useState<number | null>(null);
  const isIf = ifAt === at && step.if_not !== "";
  /** What came of a press on one of the three questions, and for which step. */
  const [said, setSaid] = useState<{ at: number; words: string } | null>(null);
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => void (body.current!.scrollTop = 0), [at]);
  useLayoutEffect(() => {
    if (isIf) body.current!.scrollTop = body.current!.scrollHeight;
  }, [isIf]);

  // The keys of the window, wherever in it the focus is.
  useEffect(() => {
    const on = body.current?.closest<HTMLElement>(".teach");
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || inTextField(e.target)) return;
      const down = e.key === "ArrowDown" ? LINE : e.key === "ArrowUp" ? -LINE : 0;
      if (down) body.current!.scrollTop += down;
      else if (e.repeat) return;
      else if (e.key === "ArrowRight") playing.next();
      else if (e.key === "ArrowLeft") playing.back();
      else return;
      e.preventDefault();
    };
    on?.addEventListener("keydown", onKey);
    return () => on?.removeEventListener("keydown", onKey);
  }, [playing]);

  const scene = step.scene && !isLit ? step.scene : null;
  return (
    <>
      <Head name={name} at={`Step ${at + 1} of ${steps.length}`} frame={frame} onClose={onClose} />
      <div className="body" ref={body} aria-live="polite">
        {why && <p className="notice-of">{why}</p>}
        {isChanged && (
          <p className="notice-of">
            {isWritten(stage) ? "Your answer has changed since these steps were made." : "Your drawing has changed since these steps were made."}{" "}
            <button type="button" className="link" onMouseDown={keepFocus} onClick={press(() => teacher.anew())}>
              Make new steps
            </button>
          </p>
        )}
        <h3>{step.title}</h3>
        {/* Another one for each step, so that it begins anew. */}
        {scene && <SceneOf key={at} scene={scene} before={flowsBefore(steps, at)} />}
        <p className="what">{step.what}</p>
        <Says is="Why">{step.why}</Says>
        <Says is="Theory" className="soft">
          {step.theory}
        </Says>
        {isIf && (
          <Says is="If not" className="if-not">
            {step.if_not}
          </Says>
        )}
        {parts.length + step.show.length > 0 && !isLit && !scene && <p className="soft">{NOT_THERE}</p>}
      </div>
      <div className="foot-of">
        <div className="acts">
          <button type="button" className="btn" aria-disabled={at === 0} onMouseDown={keepFocus} onClick={playing.back}>
            Back
          </button>
          <button type="button" className="btn next" aria-disabled={isLast} onMouseDown={keepFocus} onClick={playing.next}>
            Next
          </button>
          {steps.length > 1 && (
            <button type="button" className="btn" onMouseDown={keepFocus} onClick={() => {
                // Nothing that is being read goes away by itself.
                setIfAt(null);
                if (isPlaying) playing.pause();
                else playing.play();
              }}>
              {isPlaying ? "Pause" : "Play"}
            </button>
          )}
          {step.if_not && (
            <button type="button" className="btn push" aria-expanded={isIf} onMouseDown={keepFocus} onClick={() => {
                playing.pause();
                setIfAt(isIf ? null : at);
              }}>
              What if not?
            </button>
          )}
        </div>
        <div className="acts asks-of">
          {ASKS.map((asks) => (
            <button
              key={asks}
              type="button"
              className="link"
              onMouseDown={keepFocus}
              onClick={press(() => {
                playing.pause();
                setSaid({ at, words: onAsk(questionAbout(asks, stage, step)) || ASKED });
              })}
            >
              {asks}
            </button>
          ))}
          {isLesson && (
            <button type="button" className="link push" onMouseDown={keepFocus} onClick={press(() => onLesson(stage))}>
              Open the lesson
            </button>
          )}
        </div>
        <p className="said-of" role="status">
          {said?.at === at ? said.words : ""}
        </p>
      </div>
    </>
  );
}
