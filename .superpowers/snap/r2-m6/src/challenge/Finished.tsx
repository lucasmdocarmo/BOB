// The end of a question: a panel over the board with what became of each stage, and the ways on from there.
import { useEffect, useId, useRef, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { tabRound } from "../canvas/AskDelete.tsx";
import { keepFocus } from "../canvas/field.ts";
import type { Chat } from "../chat/asking.ts";
import { verdictWords } from "../chat/words.ts";
import { holdKeys } from "../lesson/keys.ts";
import type { OpenAttempt } from "./attempt.ts";
import { rowsOf } from "./ending.ts";
import { Mark, ToClaude } from "./StageBar.tsx";
import type { States } from "./states.ts";
import "../styles/finished.css";

type Props = {
  attempt: OpenAttempt;
  states: States;
  chat: Pick<Chat, "get" | "watch">;
  onStage: (stage: number) => void;
  onBoards: () => void;
  onAgain: () => void;
  onClose: () => void;
};

export function Finished({ attempt, states, chat, onStage, onBoards, onAgain, onClose }: Props): ReactNode {
  const { attempt: at } = useSyncExternalStore(attempt.watch, attempt.get);
  const now = useSyncExternalStore(states.watch, states.get);
  const { messages } = useSyncExternalStore(chat.watch, chat.get);
  const box = useRef<HTMLDivElement>(null);
  const title = useId();
  // The board shows under it, and hears none of its keys.
  useEffect(() => holdKeys(), []);
  // The panel itself, and none of its buttons: a second Enter that was meant for "Finish Question" would press that.
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // They end here: with the panel goes what holds them back from the drawing, while Escape is still on its way.
    e.stopPropagation();
    tabRound(e);
    if (e.key !== "Escape") return;
    e.preventDefault(); // or macOS leaves full screen
    onClose();
  };
  return (
    // A press leaves the focus in the panel: on the page Escape would close nothing.
    <div className="finished-over" onMouseDown={keepFocus}>
      <div ref={box} className="finished" role="dialog" aria-modal="true" aria-labelledby={title} tabIndex={-1} onKeyDown={onKeyDown}>
        <header>
          <h2 id={title}>Question finished</h2>
          <ToClaude className="btn quiet" isOn onPress={onClose}>
            Close
          </ToClaude>
        </header>
        <ol>
          {rowsOf(at?.answers ?? [], now, messages).map(({ stage, name, by, ready }) => (
            <li key={stage}>
              <span className="name">{name}</span>
              <span className="soft">{by}</span>
              <span className="verdict">
                {ready !== null && (
                  <>
                    <Mark ready={ready} />
                    {verdictWords(ready)}
                  </>
                )}
              </span>
              {/* The panel comes under a pointer that may still be clicking. */}
              <button type="button" className="btn" onClick={(e) => e.detail <= 1 && onStage(stage)}>
                Go to stage<span className="unseen"> {name}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="acts">
          <ToClaude className="btn main" isOn onPress={onBoards}>
            Back to Boards
          </ToClaude>
          <ToClaude isOn onPress={onAgain}>
            Start again
          </ToClaude>
        </div>
      </div>
    </div>
  );
}
