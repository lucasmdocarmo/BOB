// What BOB shows over the drawing: the bar for what is selected with its windows, the name field, and the marks of the board.
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Selected } from "../pieces/select.ts";
import type { Bob, View } from "./bob.ts";
import { BarButtons, type WindowKind } from "./BarButtons.tsx";
import { BarWindow } from "./BarWindow.tsx";
import { focusOn, isComposing, keepFocus } from "./field.ts";
import { barAt, freeRoom, marksOn, named, panelShows, selectedArea, shows, windowAt, type Drawing } from "./floating.ts";
import { Marks } from "./Marks.tsx";
import { NameField } from "./NameField.tsx";
import "../styles/bar.css";

/** `drawing` is a new one with every report of Excalidraw's and every scroll. All of this lies in the layer, which keeps its keys. */
type Props = { bob: Bob; view: View; drawing: Drawing };

export function SelectionBar({ bob, view, drawing }: Props): ReactNode {
  const { naming } = view;
  const now = naming === null ? null : named(drawing.elements, naming);
  return (
    <>
      <Bar bob={bob} view={view} drawing={drawing} isNaming={now !== null} />
      {naming !== null && now && <NameField key={naming} bob={bob} owner={naming} named={now} drawing={drawing} />}
      {/* Last, so that a screen reader meets the bar before all the marks of the board. */}
      <Marks {...marksOn(drawing)} />
    </>
  );
}

/** How large each window may get. Its width is in here alone. */
const SIZES: Record<WindowKind, { width: number; height: number }> = {
  technologies: { width: 240, height: 320 },
  types: { width: 180, height: 250 },
  note: { width: 240, height: 124 },
  details: { width: 240, height: 124 },
};

/** The name of the whole bar, for a screen reader. */
function titleOf(selected: Selected): string {
  if (selected.what === "piece") return selected.body.label;
  if (selected.what === "group") return selected.group.label;
  return selected.what === "arrows" ? "Arrow" : "Selection";
}

function Bar({ bob, view, drawing, isNaming }: Props & { isNaming: boolean }): ReactNode {
  const { selected } = view;
  const bar = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  /** The open window, whose it is, and what had the focus before. */
  const [open, setOpen] = useState<{ kind: WindowKind; owner: string; before: Element | null } | null>(null);
  const owner = "owner" in selected ? selected.owner : null;
  if (open && open.owner !== owner) setOpen(null);

  const area = selectedArea(selected, drawing);
  // Not while something is dragged, drawn or typed. While a window is open the bar stays, also when the learner scrolls away.
  const isHidden = drawing.busy || isNaming || !area || !(open || shows(area, drawing));

  // The bar is as wide as its words, so it is placed once it is there, and before it is seen.
  useLayoutEffect(() => {
    if (!bar.current || !area || isHidden) return;
    const room = freeRoom(drawing, panelShows(drawing));
    // Narrower than its words, the bar wraps: said before it is measured.
    bar.current.style.maxWidth = `${Math.max(0, room.right - room.left)}px`;
    const { offsetWidth: width, offsetHeight: height } = bar.current;
    const { left, top, side } = barAt(area, { width, height }, room, "box" in selected);
    bar.current.style.transform = `translate(${left}px, ${top}px)`;

    const button = bar.current.querySelector<HTMLElement>("[aria-expanded=true]");
    if (!open || !box.current || !button) return;
    const from = left + button.offsetLeft;
    const size = SIZES[open.kind];
    const at = windowAt({ left: from, right: from + button.offsetWidth, top, bottom: top + height }, size, room, side);
    const { style } = box.current;
    style.width = `${size.width}px`;
    style.maxHeight = `${at.most}px`;
    style.left = `${at.left}px`;
    // Held at the side next to the bar, from which it does not come away when a search makes it smaller.
    style.top = at.side === "below" ? `${at.edge}px` : "auto";
    style.bottom = at.side === "above" ? `${drawing.height - at.edge}px` : "auto";
  });

  // A button or a field that goes away takes the focus with it, and Excalidraw would hear of no copy any more. The name
  // field takes the focus for itself.
  const hasFocus = useRef(false);
  useLayoutEffect(() => {
    if (!hasFocus.current || isNaming || (!isHidden && document.activeElement !== document.body)) return;
    hasFocus.current = false;
    focusOn(null);
  });

  const leave = () => {
    // A field in the window loses the focus first: that keeps what was typed.
    const { activeElement } = document;
    if (activeElement instanceof HTMLElement && box.current?.contains(activeElement)) activeElement.blur();
    setOpen(null);
  };
  const done = () => {
    leave();
    focusOn(open?.before ?? null);
  };

  if (!area) return null;
  return (
    <div
      hidden={isHidden}
      onFocus={() => (hasFocus.current = true)}
      onBlur={() => (hasFocus.current = false)}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || isComposing(e)) return;
        e.preventDefault(); // or macOS leaves full screen
        if (open) done();
        else focusOn(null);
      }}
    >
      <div ref={bar} className="selection-bar" role="group" aria-label={titleOf(selected)} onMouseDown={keepFocus}>
        {/* By its key a button never turns into another one, "Group" into "Rename", while it has the focus. */}
        <BarButtons
          key={selected.what}
          bob={bob}
          selected={selected}
          open={open?.kind ?? null}
          onOpen={(kind) => (open?.kind === kind || owner === null ? done() : setOpen({ kind, owner, before: document.activeElement }))}
        />
      </div>
      {open && "owner" in selected && <BarWindow key={open.kind} box={box} kind={open.kind} bob={bob} selected={selected} onDone={done} onLeave={leave} />}
    </div>
  );
}
