// What an attempt has at the bottom: the buttons for the open stage, what of the attempt shows, and the question while no document has it.
import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import type { Chat } from "../chat/asking.ts";
import { isHeldPress } from "../chat/keys.ts";
import type { OpenAttempt } from "./attempt.ts";
import { Question } from "./Question.tsx";
import { ToClaude } from "./StageBar.tsx";
import { StageWay } from "./StageWay.tsx";
import { pressesOf, type Press } from "./state.ts";
import type { States } from "./states.ts";
import { VIEWS, view, type View } from "./view.ts";
import "../styles/challenge.css";

export type StageActs = {
  attempt: OpenAttempt;
  /** Of the nine stages: the open one's tells which buttons there are. */
  states: States;
  chat: Pick<Chat, "get" | "watch">;
  /** First asks what the learner would do. Then the lesson of the question opens at the open stage, or Claude solves it. */
  onSolve: () => void;
  onTeach: () => void;
  /** Asks Claude to review the open stage. */
  onSubmit: () => void;
  onNext: () => void;
  onFinish: () => void;
  onResult: () => void;
  /** The small ways to a solution, and to another one. */
  onAnswer: () => void;
  onAnother: () => void;
  /** Why the last press did nothing, or "". */
  why: string;
  /** False while an answer comes: its Stop is in the chat. For the comparison: the buttons here never look off, and say why. */
  canWork: boolean;
  /** The first of them, for the focus when the learner does not want the stage solved after all. */
  solve: RefObject<HTMLButtonElement | null>;
};

const NAMES: Readonly<Record<Press, string>> = {
  solve: "Solve This Stage",
  teach: "Teach Me",
  submit: "Submit Answer",
  next: "Next Stage",
  finish: "Finish Question",
  result: "See Result",
};

/**
 * What a button is to React. The first one keeps the focus when it becomes another one, or the next key would be for the drawing, and so
 * does the end of a question. Any other is a new one: who has just pressed it does not mean what comes to stand there.
 */
const keyOf = (press: Press, at: number): string => (at === 0 ? "first" : press === "result" ? "finish" : press);

/** So long, in ms, a press can still be one for the button that stood there before: the second one of two slow ones. */
const SLIP = 1500;
/** And so long when the learner's own drawing has changed it. They are not pressing anything then, but can be on their way to it. */
const DRAWN = 500;

/**
 * No press goes through a button that has just become another one. The focus does not go over to what comes in its place, but to the group
 * of the buttons, where Enter does nothing and Tab leads on. A press of the mouse can be on its way at that moment too, so for a while
 * there is none: `isMeant` tells.
 */
function useNoSlip(stage: number | undefined, text: string, presses: readonly Press[]) {
  const group = useRef<HTMLDivElement>(null);
  /** The button that has the focus. */
  const focused = useRef<string | null>(null);
  /**
   * Until then no press of a button at the right counts in this stage, but for one that means what stood there before: `was`. Whoever opens
   * another stage from the bar is pressing something else.
   */
  const slip = useRef<{ stage: number | undefined; was: Press | undefined; until: number }>({ stage, was: undefined, until: -Infinity });
  const before = useRef({ stage, text, presses });
  const names = presses.join();
  useLayoutEffect(() => {
    const was = before.current;
    before.current = { stage, text, presses };
    const isJudged = presses.length > 0 && was.presses.includes("submit") && !presses.includes("submit");
    const isBack = was.presses.length > 0 && !was.presses.includes("submit") && presses.includes("submit");
    if (was.stage === stage) {
      if (isJudged) slip.current = { stage, was: "submit", until: performance.now() + SLIP };
      // Who has typed since then is pressing nothing any more, and may submit at once.
      else if (was.text !== text) slip.current.until = -Infinity;
      else if (isBack) slip.current = { stage, was: was.presses[1], until: performance.now() + DRAWN };
    }
    if (focused.current === null || presses.some((press, at) => keyOf(press, at) === focused.current)) return;
    focused.current = null;
    if (document.activeElement === document.body) group.current?.focus({ preventScroll: true });
  }, [stage, text, names]);
  return {
    group,
    onFocus: (key: string) => void (focused.current = key),
    // One that goes takes the focus with it, and is no longer in the page when it tells of that, if it does.
    onBlur: (from: Element) => {
      if (from.isConnected) focused.current = null;
    },
    isMeant: (press: Press) => {
      // These have not changed their place, and the last one shows no more than what is there.
      if (press === "solve" || press === "teach" || press === "result") return true;
      if (slip.current.stage === stage && slip.current.was !== press && performance.now() < slip.current.until) return false;
      // The next stage can have another button in the same place. When it has the same, the learner turns the pages.
      if (press === "next" && stage) slip.current = { stage: stage + 1, was: "next", until: performance.now() + SLIP };
      return true;
    },
  };
}

/** They show once: under the document, or in the row at the bottom while no document shows. */
export function StageButtons({ attempt, states, chat, why, solve, ...on }: StageActs): ReactNode {
  const at = useSyncExternalStore(attempt.watch, attempt.get).attempt;
  const now = useSyncExternalStore(states.watch, states.get)[(at?.stage ?? 0) - 1];
  const presses = at && now ? pressesOf(now, at.stage, at.finished_at !== null) : [];
  const does: Readonly<Record<Press, () => void>> = { solve: on.onSolve, teach: on.onTeach, submit: on.onSubmit, next: on.onNext, finish: on.onFinish, result: on.onResult };
  const { group, onFocus, onBlur, isMeant } = useNoSlip(at?.stage, at?.answers[at.stage - 1]?.text ?? "", presses);
  /** The way goes while the answer comes, and would take the focus with it. */
  const fromWay = (then: () => void) => () => {
    if (document.activeElement?.closest(".way")) group.current?.focus({ preventScroll: true });
    then();
  };
  return (
    <>
      <div
        ref={group}
        className="stage-buttons presses"
        role="group"
        aria-label="What to do with this stage"
        tabIndex={-1}
        onFocus={(e) => {
          const n = [...e.currentTarget.children].indexOf(e.target);
          const press = presses[n];
          if (press) onFocus(keyOf(press, n));
        }}
        onBlur={(e) => onBlur(e.target)}
      >
        {presses.map((press, n) => (
          <ToClaude key={keyOf(press, n)} button={n === 0 ? solve : undefined} className={n === 0 ? "btn press" : "btn press go"} isOn onPress={() => isMeant(press) && does[press]()}>
            {NAMES[press]}
          </ToClaude>
        ))}
      </div>
      <StageWay attempt={attempt} states={states} chat={chat} onAnswer={fromWay(on.onAnswer)} onAnother={fromWay(on.onAnother)} />
      {/* It is always there, or nobody would hear what comes into it. */}
      <p className="why-not" role="status" title={why || undefined}>
        {why}
      </p>
    </>
  );
}

/**
 * The question of the open stage, on one line: cut short where there is no room for it. A press shows it whole above the row, over the
 * canvas, which keeps its size. There it stays while the learner draws, until it is closed or the stage changes.
 */
export function StageQuestion({ attempt }: { attempt: OpenAttempt }): ReactNode {
  const { attempt: at } = useSyncExternalStore(attempt.watch, attempt.get);
  const question = at?.questions[at.stage - 1] ?? "";
  const line = useRef<HTMLButtonElement>(null);
  const whole = useId();
  const [openAt, setOpenAt] = useState<number | null>(null);
  const isOpen = at !== null && openAt === at.stage;
  const show = (stage: number | null) => {
    setOpenAt(stage);
    // By a press of the mouse too, so that Escape closes it.
    line.current?.focus({ preventScroll: true });
  };
  return (
    <>
      <button
        ref={line}
        type="button"
        className="asks"
        title={question}
        aria-expanded={isOpen}
        aria-controls={isOpen ? whole : undefined}
        onKeyDown={(e) => {
          // Enter that is held would close it and show it again.
          if (isHeldPress(e)) e.preventDefault();
          if (e.key !== "Escape" || !isOpen) return;
          e.preventDefault(); // or macOS leaves full screen
          show(null);
        }}
        onClick={() => at && show(isOpen ? null : at.stage)}
      >
        {question}
      </button>
      {isOpen && (
        <div id={whole} className="asks-all">
          <p>
            <Question of={question} />
          </p>
        </div>
      )}
    </>
  );
}

export function ViewButtons({ onView }: { onView: (view: View) => void }): ReactNode {
  const shown = useSyncExternalStore(view.watch, view.get);
  return (
    <div className="views" role="group" aria-label="What shows">
      {VIEWS.map(({ id, name }) => (
        <button key={id} type="button" aria-pressed={shown === id} onClick={() => onView(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}
