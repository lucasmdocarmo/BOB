import { useEffect, useId, useRef, type KeyboardEvent as Key, type ReactNode } from "react";
import type { Removal } from "../pieces/remove.ts";
import type { Bob } from "./bob.ts";
import { goneTo, useOutside } from "./field.ts";

type Props = { bob: Bob; ask: NonNullable<Removal["ask"]>; /** The id of the group. */ over: string };

/**
 * As the `onKeyDown` of a question that can lose something. The question itself takes the focus, or the next key would answer it,
 * and Tab goes round its buttons. By hand: WebKit passes buttons by unless the Mac is set otherwise.
 */
export function tabRound(e: Key<HTMLElement>): void {
  if (e.key !== "Tab") return;
  e.preventDefault();
  const buttons = [...e.currentTarget.querySelectorAll("button")];
  const to = goneTo(e.shiftKey ? "ArrowUp" : "ArrowDown", buttons.findIndex((button) => button === e.target), buttons.length);
  if (to !== null) buttons[to]?.focus();
}

/** The question before a group is erased with what it holds. It stands over that group: the layer places it. */
export function AskDelete({ bob, ask, over }: Props): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const title = useId();

  useEffect(() => {
    const canvas = box.current?.closest(".canvas")?.querySelector<HTMLElement>(".excalidraw");
    box.current?.focus({ preventScroll: true });
    // Or the next Delete, or Cmd+V, would reach nothing.
    return () => canvas?.focus({ preventScroll: true });
  }, []);
  useOutside(
    (target) => box.current?.contains(target) ?? false,
    () => bob.answer("cancel"),
  );
  useEffect(() => {
    // Wherever the focus is by then.
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // or macOS leaves full screen
      e.stopPropagation();
      bob.answer("cancel");
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [bob]);

  return (
    <div ref={box} className="ask-delete" role="alertdialog" aria-labelledby={title} tabIndex={-1} data-over={over} onKeyDown={tabRound}>
      <p id={title}>
        Delete {ask.label} and {ask.holds === 1 ? "the thing" : `the ${ask.holds} things`} in it?
      </p>
      <div className="acts">
        <button type="button" className="btn main" onClick={() => bob.answer("everything")}>
          Delete everything
        </button>
        <button type="button" className="btn" onClick={() => bob.answer("group")}>
          Only the group
        </button>
        <button type="button" className="btn" onClick={() => bob.answer("cancel")}>
          Cancel
        </button>
      </div>
    </div>
  );
}
