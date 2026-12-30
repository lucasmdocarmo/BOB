import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { NAME_LIMIT, cleanName } from "../pieces/bob.ts";
import type { Bob } from "./bob.ts";
import { focusOn, isComposing, isWaiting, neededWidth, useKeepTyped, useOutside } from "./field.ts";
import { fieldAt, type Drawing, type Named } from "./floating.ts";

type Props = { bob: Bob; owner: string; named: Named; drawing: Drawing };

/**
 * The field for the name of a piece or a group, over the old name. Only Escape drops what was typed. Before anything is
 * typed Cmd+Z is for the drawing: a new group asks for its name at once, and whoever made it by mistake presses that.
 */
export function NameField({ bob, owner, named, drawing }: Props): ReactNode {
  const field = useRef<HTMLInputElement>(null);
  // Read while drawing: right after, the field has the focus.
  const [before] = useState(() => document.activeElement);
  // Enter and Escape take the field away, and a field that goes away can still lose its focus: only the first counts.
  const ended = useRef(false);
  /** The focus is on its way to something else, by the Tab key for one, and stays there. */
  const isGoing = useRef(false);
  const isTyped = useRef(false);
  /** The name before all of this, which Escape brings back. */
  const [old] = useState(named.label);

  const keep = (typed: string) => {
    const label = cleanName(typed, named.label);
    if (label !== named.label) bob.change(owner, { label });
  };
  const end = (typed: string) => {
    if (ended.current) return;
    ended.current = true;
    keep(typed);
    bob.name(null);
  };

  useOutside(
    (target) => target === field.current,
    () => field.current && end(field.current.value),
  );
  useKeepTyped(() => field.current && keep(field.current.value));
  useEffect(() => {
    const { current: input } = field;
    if (!input) return;
    input.focus({ preventScroll: true });
    input.select();
    return () => {
      // Something else has taken the field away, before it lost the focus.
      if (!ended.current) keep(input.value);
      // The field is gone by now, and a button of the bar shows again.
      if (!isGoing.current && document.activeElement === document.body) focusOn(before);
    };
  }, [before]);

  // It shows the whole of a name that is not very long. Measured with every drawing, because its letters grow with the zoom.
  const [needs, setNeeds] = useState(0);
  const measure = () => field.current && setNeeds(neededWidth(field.current));
  useLayoutEffect(() => void measure());

  const { left, top, width, height, font } = fieldAt(named, drawing, needs);
  return (
    <input
      ref={field}
      className={`name-field${named.of === "group" ? " of-group" : ""}${named.isDrawn ? " of-drawn" : ""}`}
      aria-label="Name"
      autoComplete="off"
      spellCheck={false}
      maxLength={NAME_LIMIT}
      defaultValue={named.label}
      style={{ transform: `translate(${left}px, ${top}px)`, width, height, fontSize: font }}
      onInput={() => {
        isTyped.current = true;
        measure();
      }}
      onBlur={(e) => {
        if (isWaiting(e.currentTarget)) return;
        isGoing.current = e.relatedTarget !== null;
        end(e.currentTarget.value);
      }}
      onKeyDown={(e) => {
        const isUndo = !isTyped.current && e.metaKey && !e.shiftKey && e.key.toLowerCase() === "z";
        if (isComposing(e) || (e.key !== "Enter" && e.key !== "Escape" && !isUndo)) return;
        // Or Enter goes on to what has the focus next, and Escape makes macOS leave full screen.
        e.preventDefault();
        end(e.key === "Enter" ? e.currentTarget.value : old);
        if (isUndo) bob.undo();
      }}
    />
  );
}
