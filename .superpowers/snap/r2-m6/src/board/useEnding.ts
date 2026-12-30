// The end of a question on its board: what "Finish Question" and "See Result" do, and what the panel does that they open.
import { useEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { call, errorText } from "../api/tauri.ts";
import { focusOn } from "../canvas/field.ts";
import { finishTyping } from "../canvas/scene.ts";
import type { OpenAttempt } from "../challenge/attempt.ts";
import { toField } from "../challenge/Document.tsx";

type Screen = {
  attempt: OpenAttempt;
  /** Of the open stage, while the document shows. */
  field: RefObject<HTMLTextAreaElement | null>;
  /** Ends what the canvas asks, or its keys would go on under the panel. */
  quiet: () => void;
  /** Puts the board in safety first, and asks when that fails. */
  go: (to: () => void) => void;
  openStage: (stage: number) => void;
  /** Opens another board. */
  onOpen: (id: string) => void;
  /** Says at the top why something did not work, or "". */
  fail: (why: string) => void;
};

export function useEnding(id: string, { attempt, field, quiet, go, openStage, onOpen, fail }: Screen) {
  const [isShown, setIsShown] = useState(false);
  /** What had the focus when the panel came. */
  const before = useRef<Element | null>(null);
  const isStarting = useRef(false);
  const isHere = useRef(false);
  useEffect(() => {
    isHere.current = true;
    return () => void (isHere.current = false);
  }, []);

  const show = () => {
    // Whoever writes in the chat or in the document goes on there afterwards.
    if (!document.activeElement?.closest(".chat, .document")) void finishTyping();
    quiet();
    before.current = document.activeElement;
    setIsShown(true);
  };
  // At once: what is under it takes the focus only when it is gone.
  const hide = () => flushSync(() => setIsShown(false));
  const close = () => {
    hide();
    focusOn(before.current);
    // The document covers the drawing, which takes no focus then.
    if (document.activeElement === document.body) toField(field.current);
  };
  return {
    isShown,
    show,
    close,
    finish: () =>
      void call("finish_question", { board_id: id, finished: true }).then(
        () => {
          if (!isHere.current) return;
          fail("");
          attempt.finished(Math.floor(Date.now() / 1000));
          show();
        },
        (e: unknown) => fail(errorText(e)),
      ),
    toStage: (stage: number) => {
      hide();
      openStage(stage);
    },
    /** A second attempt, as from the list of questions. This board stays. */
    again: () =>
      go(() => {
        const question = attempt.get().attempt?.question;
        if (question === undefined || isStarting.current) return;
        isStarting.current = true;
        call("start_challenge", { id: question }).then(
          // The learner can have gone back to the list meanwhile. Then it stands there.
          (board) => isHere.current && onOpen(board.id),
          (e: unknown) => {
            isStarting.current = false;
            if (!isHere.current) return;
            close();
            fail(errorText(e));
          },
        );
      }),
  };
}
