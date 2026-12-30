import type { ReactNode } from "react";
import { GROUPS, entry } from "../catalogue/catalogue.ts";
import type { Body } from "../pieces/bob.ts";
import { listName } from "../pieces/details.ts";
import { formOf } from "../pieces/outline.ts";
import type { Selected } from "../pieces/select.ts";
import { shownBy } from "../pieces/style.ts";
import type { Bob } from "./bob.ts";

/** What a button of the bar can open. */
export type WindowKind = "technologies" | "types" | "note" | "details";

/** The part that a piece shows. The piece remembers its technology's name, for when the entry is gone. */
const partName = ({ catalogue, technology }: Body): string => entry(catalogue)?.name ?? technology ?? "Unknown part";
const typeName = (id: string): string => GROUPS.find((type) => type.id === id)?.name ?? "Group";

type DoesProps = { text: string; onClick: () => void };
const Does = ({ text, onClick }: DoesProps): ReactNode => (
  <button type="button" onClick={onClick}>
    {text}
  </button>
);

/** `says` is the whole name of the button, where its text alone does not say what it is for. */
type OpensProps = { kind: WindowKind; text: string; says?: string; open: WindowKind | null; onOpen: (kind: WindowKind) => void };
const Opens = ({ kind, text, says, open, onOpen }: OpensProps): ReactNode => (
  <button type="button" className="opens" title={says} aria-label={says} aria-expanded={kind === open} onClick={() => onOpen(kind)}>
    <span>{text}</span>
  </button>
);

/** One of the two kinds of arrow, with a small line drawn as the arrow is. */
type KindProps = DoesProps & { says: string; line: "solid" | "dashed"; holds: boolean };
const Kind = ({ text, says, line, holds, onClick }: KindProps): ReactNode => (
  <button type="button" title={says} aria-label={`${text}: ${says}`} aria-pressed={holds} onClick={onClick}>
    <i className={`sample ${line}`} />
    {text}
  </button>
);

type Props = { bob: Bob; selected: Selected; open: WindowKind | null; onOpen: (kind: WindowKind) => void };

/** The buttons for what is selected. Nothing for what is drawn by hand: that has the style panel. */
export function BarButtons({ bob, selected, open, onOpen }: Props): ReactNode {
  const copyAndDelete = (
    <>
      <Does text="Duplicate" onClick={() => bob.duplicate()} />
      <Does text="Delete" onClick={() => bob.erase()} />
    </>
  );
  switch (selected.what) {
    case "piece":
    case "group": {
      const isPiece = selected.what === "piece";
      // An icon shows no list.
      const list = isPiece && shownBy(selected.body) === "drawn" ? listName(formOf(selected.body)) : null;
      const name = isPiece ? partName(selected.body) : typeName(selected.group.group);
      return (
        <>
          <Does text="Rename" onClick={() => bob.name(selected.owner)} />
          <Opens kind={isPiece ? "technologies" : "types"} text={name} says={`${isPiece ? "Technology" : "Type"}: ${name}`} open={open} onOpen={onOpen} />
          {list && <Opens kind="details" text={list} open={open} onOpen={onOpen} />}
          <Opens kind="note" text="Note" open={open} onOpen={onOpen} />
          {isPiece && <Does text={shownBy(selected.body) === "drawn" ? "Show icon" : "Draw it"} onClick={() => bob.showAlone(selected.owner, shownBy(selected.body) === "drawn" ? "icon" : "drawn")} />}
          {copyAndDelete}
        </>
      );
    }
    case "many":
      return (
        <>
          <Does text="Group" onClick={() => bob.wrap("plain")} />
          {copyAndDelete}
        </>
      );
    case "arrows":
      return (
        <>
          <Kind text="Waits" says="the sender waits for the answer" line="solid" holds={selected.later === false} onClick={() => bob.later(false)} />
          <Kind text="Later" says="nobody waits for the answer" line="dashed" holds={selected.later === true} onClick={() => bob.later(true)} />
        </>
      );
    default:
      return null;
  }
}
