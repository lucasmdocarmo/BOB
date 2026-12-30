// The box in which the learner says what they want to design, and has Claude write the question for it.
import { useEffect, useRef, useState, useSyncExternalStore, type FocusEvent, type ReactNode, type RefObject } from "react";
import { call } from "../api/tauri.ts";
import { isComposing, isWaiting } from "../canvas/field.ts";
import { Late } from "../chat/Late.tsx";
import { Credits, NotReady } from "../chat/NotReady.tsx";
import { claude, claudeWords } from "../claude/status.ts";
import { stamp } from "../pieces/bob.ts";
import { settings, settingsWindow } from "../settings/store.ts";
import { useMovedUnder } from "./useMovedUnder.ts";
import { createWriting } from "./writing.ts";
import "../styles/challenge.css";
import "../styles/not-ready.css";

/** It lives for as long as BOB runs: a question that is being written goes on while the learner is on a board. */
export const writing = createWriting({ call, newId: stamp, failed: () => void claude.refresh() });

// Once Claude can be asked again, why it could not is over: also when that comes in Settings, or on a board.
let wasReady = true;
claude.watch(() => {
  const { ready } = claudeWords(claude.get());
  if (ready && !wasReady) writing.clear();
  wasReady = ready;
});

type Props = {
  box: RefObject<HTMLTextAreaElement | null>;
  /** The question that was written last stands in the list. */
  isListed: boolean;
};

export function OwnQuestion({ box, isListed }: Props): ReactNode {
  const { draft, id, why, isStopping, end } = useSyncExternalStore(writing.watch, writing.get);
  const chosen = useSyncExternalStore(settings.watch, settings.get);
  const unread = useSyncExternalStore(settings.watch, settings.failure);
  const status = useSyncExternalStore(claude.watch, claude.get);
  const unknown = useSyncExternalStore(claude.watch, claude.failure);
  const isLooking = useSyncExternalStore(claude.watch, claude.looking);
  const isWriting = id !== null;
  const isReady = claudeWords(status).ready;
  const isUnknown = status === null && !unknown;
  // As in the chat: what stands here while nothing can be asked, in place of the button.
  const isBlocked = !isWriting && !isReady && !isUnknown;
  const isUnread = !isWriting && !isBlocked && !chosen && unread !== "";
  const isNew = !isWriting && isReady && chosen?.credits_noted === false;
  const canWrite = !isWriting && isReady && !isLooking && chosen?.credits_noted === true;

  // What did not work of the note about credits. It goes with the note, wherever that was read.
  const [unnoted, setUnnoted] = useState("");
  const reason = (isNew && unnoted) || why || (isUnread && unread);

  const block = useRef<HTMLDivElement>(null);
  const { isMovedUnder, isHeld: isHeldBack, lift } = useMovedUnder(() => `${block.current!.offsetTop}`);
  const says = useRef<HTMLDivElement>(null);
  const toBox = () => box.current?.focus({ preventScroll: true });
  // Whatever goes, Stop, "Check again" or "Done, start", takes the focus with it and tells nobody. If it was in here it stays here.
  const hasFocus = useRef(false);
  const isUnderSettings = useSyncExternalStore(settingsWindow.watch, settingsWindow.get) !== null;
  const lose = (e: FocusEvent<HTMLElement>) => {
    // Settings only borrow it.
    if (settingsWindow.get() !== null) return;
    if (e.target.isConnected && !isWaiting(e.target) && !e.currentTarget.contains(e.relatedTarget)) hasFocus.current = false;
  };
  useEffect(() => {
    if (!isUnderSettings && hasFocus.current && document.activeElement === document.body) toBox();
  });
  // With its first focus the caret goes to the end. What was typed before a board was opened is in the box from the start.
  const isFresh = useRef(true);
  // Enter that pressed a button, which gave the focus to the box, and is still held: its repeats are no lines of the question.
  const isHeld = useRef(false);

  return (
    <div ref={block} className="own-question" onFocus={() => (hasFocus.current = true)} onBlur={lose}>
      <div className="wish">
        <div className="grows" data-text={draft}>
          <textarea
            ref={box}
            className="field"
            rows={1}
            value={draft}
            aria-label="Your own question"
            placeholder={'Your own question: "Design Dropbox", or paste a brief'}
            onChange={(e) => {
              writing.type(e.target.value);
              // Whoever types here has seen where "Write it" is by now. It is no word about the rows: their "Remove" is not let go.
              lift();
            }}
            onFocus={(e) => {
              // A press puts it where it is pressed, after this.
              if (isFresh.current) e.target.setSelectionRange(e.target.value.length, e.target.value.length);
              isFresh.current = false;
              isHeld.current = true;
            }}
            onKeyDown={(e) => {
              if (!e.repeat) isHeld.current = false;
              // Nothing here closes by Escape, and macOS would leave full screen.
              if ((isHeld.current && e.key === "Enter") || (e.key === "Escape" && !isComposing(e))) e.preventDefault();
            }}
          />
        </div>
        {!isBlocked && !isUnread && !isNew && (
          <button
            type="button"
            className="btn main"
            data-held={isHeldBack || undefined}
            disabled={!canWrite || !draft.trim()}
            onClick={(e) => {
              // The second half of a double click is for what was here before. So is a slow press after "Click again to remove it"
              // above, and it would cost a request. A press by a key counts 0.
              if (e.detail > 1) return;
              if (e.detail === 0 || !isMovedUnder()) void writing.send();
              toBox();
            }}
          >
            Write it
          </button>
        )}
      </div>
      {!isWriting && (isUnknown || isLooking) && <Late>Looking for Claude...</Late>}
      <div className="going">
        {/* There before it has words, or a screen reader may not say them. The end is said too: the focus does not always go to the
            new row, and never after a Stop. */}
        <p className="doing" role="status">
          {isWriting && "Claude is writing your challenge. This can take a minute."}
          {end === "written" && isListed && "Your challenge is ready."}
          {end === "stopped" && "Stopped"}
        </p>
        {/* Not where "Write it" is: a press that comes too late to stop one would ask for another. */}
        {isWriting && (
          <button
            type="button"
            className="btn"
            aria-disabled={isStopping}
            onClick={() => {
              writing.stop();
              toBox();
            }}
          >
            Stop
          </button>
        )}
      </div>
      {reason && (
        <p className="error" role="alert">
          {reason}
        </p>
      )}
      {isUnread && (
        <button type="button" className="btn" onClick={() => settings.load()}>
          Try again
        </button>
      )}
      {isNew && (
        // Each press there is a new try.
        <div onClickCapture={() => setUnnoted("")}>
          <Credits onDone={toBox} say={setUnnoted} />
        </div>
      )}
      {isBlocked && <NotReady says={says} />}
    </div>
  );
}
