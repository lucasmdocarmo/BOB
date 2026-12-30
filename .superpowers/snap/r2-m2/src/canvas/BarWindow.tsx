import type { ReactNode, RefObject } from "react";
import { formOf } from "../pieces/outline.ts";
import type { Selected } from "../pieces/select.ts";
import type { WindowKind } from "./BarButtons.tsx";
import type { Bob } from "./bob.ts";
import { GroupTypes, Technologies } from "./Choices.tsx";
import { useOutside, walk } from "./field.ts";
import { Details } from "./Details.tsx";
import { Note } from "./Note.tsx";

const TITLES: Record<WindowKind, string> = { technologies: "Technologies", types: "Types of group", note: "Note", details: "What it does or keeps" };

type Props = {
  box: RefObject<HTMLDivElement | null>;
  kind: WindowKind;
  bob: Bob;
  selected: Extract<Selected, { owner: string }>;
  /** The learner is done here, and the focus goes back to where it was. */
  onDone: () => void;
  /** The learner has moved the focus to something else. */
  onLeave: () => void;
};

/** The window that a button of the bar opens, for one piece or one group. */
export function BarWindow({ box, kind, bob, selected, onDone, onLeave }: Props): ReactNode {
  const { owner } = selected;
  // Its own button closes it by the click that follows. Closed by the press already, it would open again.
  const isOwn = (target: Node) => target instanceof Element && target.closest(".selection-bar [aria-expanded=true]") !== null;
  useOutside((target) => box.current?.contains(target) || isOwn(target), onDone);

  const pick = (now: string, change: (id: string) => void) => (id: string) => {
    if (id !== now) change(id);
    onDone();
  };
  const content = () => {
    if (kind === "note") {
      const { note } = selected.what === "piece" ? selected.body : selected.group;
      return <Note note={note} onKeep={(typed) => bob.change(owner, { note: typed })} />;
    }
    if (selected.what === "piece") {
      const { body } = selected;
      if (kind === "details") return <Details details={body.details ?? []} form={formOf(body)} onKeep={(details) => bob.change(owner, { details })} />;
      return <Technologies of={body} now={body.catalogue} onPick={pick(body.catalogue, (catalogue) => bob.change(owner, { catalogue }))} />;
    }
    const { group: type } = selected.group;
    return <GroupTypes now={type} onPick={pick(type, (group) => bob.change(owner, { group }))} />;
  };

  return (
    <div
      ref={box}
      className={`selection-window ${kind}`}
      role="group"
      aria-label={TITLES[kind]}
      // A press beside the field leaves the focus in here.
      tabIndex={-1}
      onKeyDown={kind === "note" || kind === "details" ? undefined : walk}
      onBlur={(e) => {
        // When the learner goes to another app the focus comes back, and the window waits for it.
        if (document.hasFocus() && !e.currentTarget.contains(e.relatedTarget)) onLeave();
      }}
    >
      {content()}
    </div>
  );
}
