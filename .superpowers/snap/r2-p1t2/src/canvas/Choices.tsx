import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { GROUPS, family, iconOf, type Entry, type Known } from "../catalogue/catalogue.ts";
import { iconUrl } from "../catalogue/icons.ts";
import { search } from "../catalogue/search.ts";
import { vendorOf } from "../catalogue/vendor.ts";
import { lineStyle } from "../pieces/group.ts";
import { isComposing, keepFocus } from "./field.ts";

type Choice = { id: string; name: string; from?: string; picture: ReactNode };
/** `fromTop` shows the first choices, and not where the one that holds is. */
type RowsProps = { choices: readonly Choice[]; now: string; onPick: (id: string) => void; takesFocus?: boolean; fromTop?: boolean };

/** The choices as a list of buttons, the one that holds marked. */
function Rows({ choices, now, onPick, takesFocus, fromTop }: RowsProps): ReactNode {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const own = list.current;
    const row = own?.querySelector<HTMLElement>("[aria-current]");
    // Not `scrollIntoView`, which would scroll what lies around the list too.
    if (own && row && !fromTop) own.scrollTop = row.offsetTop - own.clientHeight / 2;
    if (takesFocus) (row ?? own?.querySelector("button"))?.focus({ preventScroll: true });
  }, [takesFocus, fromTop]);
  useEffect(() => {
    // The layer passes the wheel on to the drawing. Here it scrolls the list, and only a pinch still goes on, to zoom.
    const own = list.current;
    const keep = (e: WheelEvent) => {
      if (!e.ctrlKey) e.stopPropagation();
    };
    own?.addEventListener("wheel", keep, { passive: true });
    return () => own?.removeEventListener("wheel", keep);
  }, []);
  return (
    <ul ref={list}>
      {choices.map(({ id, name, from, picture }) => (
        <li key={id}>
          <button type="button" aria-current={id === now || undefined} onMouseDown={keepFocus} onClick={() => onPick(id)}>
            {picture}
            <span>
              {name}
              {from && <small className="soft"> {from}</small>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

const partChoice = (e: Entry): Choice => ({
  id: e.id,
  name: e.name,
  from: vendorOf(e),
  picture: <img src={iconUrl(iconOf({ catalogue: e.id, kind: e.kind, generic: e.generic }))} alt="" width={24} height={24} draggable={false} />,
});

type Props = { now: string; onPick: (id: string) => void };

/** What a piece can be switched to: its own family, and with the search any part there is. */
export function Technologies({ of, now, onPick }: Props & { of: Known }): ReactNode {
  const [typed, setTyped] = useState("");
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus({ preventScroll: true }), []);

  const { catalogue, kind, generic } = of;
  const own = useMemo(() => family({ catalogue, kind, generic }).map(partChoice), [catalogue, kind, generic]);
  const isSearch = typed.trim() !== "";
  const choices = useMemo(() => (isSearch ? search(typed).map(partChoice) : own), [isSearch, typed, own]);
  const [best] = choices;
  return (
    <>
      {/* A new list for every search, so that it begins at the best one. */}
      <Rows key={isSearch ? typed : ""} choices={choices} now={now} onPick={onPick} fromTop={isSearch} />
      <p role="status" className={isSearch && !best ? "soft" : "unseen"}>
        {isSearch && (best ? `${choices.length} found` : "Nothing found. Try another word.")}
      </p>
      <input
        ref={field}
        className="field"
        // Not of type "search": Excalidraw takes its Cmd keys for the drawing.
        type="text"
        role="searchbox"
        aria-label="Search all parts"
        placeholder="Search all parts"
        autoComplete="off"
        spellCheck={false}
        value={typed}
        onChange={(e) => setTyped(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || isComposing(e)) return;
          e.preventDefault();
          if (isSearch && best) onPick(best.id);
        }}
      />
    </>
  );
}

const TYPES: readonly Choice[] = GROUPS.map(({ id, name }) => ({ id, name, picture: <i className={`outline ${lineStyle(id)}`} /> }));

/** The types of a group. */
export const GroupTypes = (props: Props): ReactNode => <Rows {...props} choices={TYPES} takesFocus />;
