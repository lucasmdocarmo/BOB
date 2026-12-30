// The box for the next question, with what goes out along with it and the buttons under it.
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import type { Settings } from "../api/types.ts";
import { isComposing } from "../canvas/field.ts";
import { changing } from "../settings/store.ts";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import type { Chat, ChatNow } from "./asking.ts";
import { TOO_LATE, isUndo } from "./keys.ts";
import { Late } from "./Late.tsx";
import { aboutWords } from "./words.ts";

/** So high the box grows with what is typed in it. Then it scrolls. */
const HIGHEST = 180;

function Picks({ chat, chosen }: { chat: Chat; chosen: Settings }): ReactNode {
  const pick = (name: string, hint: string, key: "model" | "effort", options: Settings["models"]) => (
    <select className="field" aria-label={name} title={hint} value={chosen[key]} onChange={(e) => void changing(chat.say, key, e.target.value)}>
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.name}
        </option>
      ))}
    </select>
  );
  return (
    <>
      {pick("Model", "Which Claude answers.", "model", chosen.models)}
      {pick("Effort", "How long Claude thinks before it answers. More is slower, and uses more of your plan.", "effort", chosen.efforts)}
    </>
  );
}

type BoxProps = {
  chat: Chat;
  now: ChatNow;
  chosen: Settings | null;
  names: readonly string[];
  /** Whether a question can go out now, if there is one. */
  canAsk: boolean;
  /** BOB asks how Claude stands, and Send waits for that. */
  isLooking: boolean;
  box: RefObject<HTMLTextAreaElement | null>;
  /** Something was typed in the box since it came, or since the last question, Apply or Discard. Undo and redo are for that text then. */
  isTyped: RefObject<boolean>;
  /** Undoes or redoes the last step on the board. Null while nothing there may change. */
  onUndo: ((isRedo: boolean) => void) | null;
  onAsk: (question: string) => void;
};

export function Box({ chat, now, chosen, names, canAsk, isLooking, box, isTyped, onUndo, onAsk }: BoxProps): ReactNode {
  const { draft, asking, isStopping } = now;
  const about = aboutWords(names);
  const row = useRef<HTMLDivElement>(null);
  const isComing = asking !== null;
  // All of the row but Stop goes off by that, and would drop the focus to the page.
  useLayoutEffect(() => {
    if (isComing && row.current?.contains(document.activeElement)) box.current?.focus({ preventScroll: true });
  }, [isComing]);
  /** Stop had the focus. When it goes the box gets it, and Enter that was still meant for Stop would ask there, and pay. */
  const wasOnStop = useRef(false);
  const goneAt = useRef(-Infinity);
  useLayoutEffect(() => {
    if (!isComing && wasOnStop.current) goneAt.current = performance.now();
    wasOnStop.current = false;
  }, [isComing]);
  // What it shows when it comes was typed in the box before it, and this one cannot undo that.
  useLayoutEffect(() => {
    isTyped.current = false;
  }, []);
  // With the next focus the caret goes to the end. A field that has just come has it at its start, and to put it elsewhere
  // without the focus would take the focus.
  const isNew = useRef(true);
  // The field as it is before React puts the new text in, with which the caret goes to the end.
  const before = box.current && { text: box.current.value, start: box.current.selectionStart, end: box.current.selectionEnd };
  useLayoutEffect(() => {
    const field = box.current;
    if (!field) return;
    field.style.height = "auto";
    // The border is no part of `scrollHeight`.
    field.style.height = `${Math.min(field.scrollHeight + 2, HIGHEST)}px`;
    // A question that got no answer comes in above what is typed, and the caret stays where it was in that.
    if (!before || before.text === draft || !draft.endsWith(before.text)) return;
    const by = draft.length - before.text.length;
    if (document.activeElement === field) field.setSelectionRange(before.start + by, before.end + by);
    else isNew.current = true;
  }, [draft]);
  return (
    <>
      {about && (
        <p className="about" title={names.join(", ")}>
          {about}
        </p>
      )}
      <textarea
        ref={box}
        className="field"
        rows={2}
        value={draft}
        aria-label="Your question"
        placeholder="Ask about your design"
        onChange={(e) => {
          isTyped.current = true;
          chat.type(e.target.value);
        }}
        onFocus={(e) => {
          // A press puts it where it is pressed, after this.
          if (isNew.current) e.target.setSelectionRange(e.target.value.length, e.target.value.length);
          isNew.current = false;
        }}
        onKeyDown={(e) => {
          if (isUndo(e) && !isTyped.current && onUndo) {
            e.preventDefault();
            onUndo(e.shiftKey);
          }
          if (e.key !== "Enter" || e.shiftKey || isComposing(e)) return;
          e.preventDefault();
          if (!e.repeat && performance.now() - goneAt.current > TOO_LATE) onAsk(draft);
        }}
      />
      {isLooking && <Late>Looking for Claude...</Late>}
      <div className="under" ref={row}>
        {/*
          Stop has the place of the pickers, which keep it meanwhile, so that nothing of the row moves. A press on Stop that comes too
          late, or twice, meets a picker then. Where Send is it would ask, and pay, for what is typed in the box.
        */}
        <div className={isComing ? "first coming" : "first"}>
          <div className="picks">{chosen && <Picks chat={chat} chosen={chosen} />}</div>
          {isComing && (
            <button
              type="button"
              className="btn main"
              // Said outright, or WebKit's Tab goes past it, out of the chat, and the next keys are the drawing's.
              tabIndex={0}
              aria-disabled={isStopping}
              onFocus={() => (wasOnStop.current = true)}
              onClick={(e) => {
                if (e.detail > 1) return;
                chat.stop();
                box.current?.focus({ preventScroll: true });
              }}
            >
              Stop
            </button>
          )}
        </div>
        <ConfirmButton
          className="btn quiet"
          confirm="Clear all?"
          disabled={now.messages.length === 0 || isComing || now.isClearing}
          onConfirm={() => {
            void chat.clear();
            // The button is off once there is nothing to clear, and would drop the focus.
            box.current?.focus({ preventScroll: true });
          }}
        >
          Clear Chat
        </ConfirmButton>
        <button type="button" className="btn main push" disabled={!canAsk || !draft.trim()} onClick={(e) => e.detail <= 1 && onAsk(draft)}>
          Send
        </button>
      </div>
    </>
  );
}
