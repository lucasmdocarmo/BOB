import { useEffect, useRef, type ReactNode } from "react";
import { NOTE_LIMIT } from "../pieces/bob.ts";
import { noteToKeep, useKeepTyped } from "./field.ts";

/** The learner's own words on a piece or a group. They are kept whenever the field is left, or taken away. */
export function Note({ note, onKeep, says = "Your note", hint = says }: { note: string; onKeep: (note: string) => void; says?: string; hint?: string }): ReactNode {
  const field = useRef<HTMLTextAreaElement>(null);
  /** What the field held when it opened, and then when it was last kept. */
  const shown = useRef(note);

  const keep = (text: HTMLTextAreaElement) => {
    const typed = noteToKeep(text.value, shown.current, note);
    shown.current = text.value;
    if (typed !== null) onKeep(typed);
  };
  const keepNow = useRef(keep);
  useEffect(() => {
    keepNow.current = keep;
  });

  useEffect(() => {
    const { current: text } = field;
    if (!text) return;
    shown.current = text.value;
    text.focus({ preventScroll: true });
    text.setSelectionRange(text.value.length, text.value.length);
    // An undo, for one, can take the field away before it has lost the focus.
    return () => keepNow.current(text);
  }, []);
  useKeepTyped(() => field.current && keep(field.current));
  return (
    <textarea
      ref={field}
      className="field"
      aria-label={says}
      placeholder={hint}
      rows={4}
      maxLength={NOTE_LIMIT}
      defaultValue={note}
      onBlur={(e) => keep(e.currentTarget)}
    />
  );
}
