// The pieces, groups and shapes, floating over the canvas. A row is dragged to where it should lie, or pressed to be
// put in the middle of what shows. By its top edge the palette itself is dragged to a side or anywhere over the canvas.
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Bob } from "../canvas/bob.ts";
import type { New } from "../canvas/elements.ts";
import { isComposing } from "../canvas/field.ts";
import { underTools } from "../canvas/floating.ts";
import { keepKeys } from "../canvas/scene.ts";
import { GROUPS, KINDS, family, iconOf, sections, type Entry } from "../catalogue/catalogue.ts";
import { iconUrl } from "../catalogue/icons.ts";
import { packIcons } from "../catalogue/packs.ts";
import { search, withNamed } from "../catalogue/search.ts";
import { vendorOf } from "../catalogue/vendor.ts";
import { familyOf, familyOfKind, type Family } from "../pieces/family.ts";
import { lineStyle } from "../pieces/group.ts";
import { SHAPES } from "../pieces/shapes.ts";
import { Dot } from "./Dot.tsx";
import { freeAt, landing, otherSide, type Place } from "./dock.ts";
import { useDrag } from "./useDrag.ts";
import "../styles/palette.css";

type Row = {
  /** Tells a row from every other, and says what a drag carries. */
  key: string;
  what: New;
  name: string;
  /** Said after the name of what a search found: a part's vendor, or that it is a group or a shape. */
  from?: string;
  /** The icon of a part. */
  picture?: string;
  /** The line of a group type's small outline. */
  outline?: "solid" | "dashed";
  /** Whose colour a part will have on the board. */
  of?: Family;
};

/** `of` is the family of most of its parts. A vendor's are of all families. */
type Section = { id: string; title: string; folded: boolean; of?: Family; rows: (Row & { more?: Row[] })[] };

const row = (what: New, name: string, look?: Pick<Row, "picture" | "outline" | "of">): Row => ({ key: JSON.stringify(what), what, name, ...look });
const pieceRow = (e: Entry) => {
  const known = { catalogue: e.id, kind: e.kind, generic: e.generic };
  return row({ piece: e.id }, e.name, { picture: iconUrl(iconOf(known)), of: familyOf(known) });
};
/** The family of a kind of parts: that of the part it falls back on. */
const familyOfAll = (section: string): Family | undefined => {
  const kind = KINDS.find(({ id }) => id === section);
  return kind && familyOfKind(kind.fallback);
};

const groupRows = GROUPS.map((g) => row({ group: g.id }, g.name, { outline: lineStyle(g.id) }));
const shapeRows = SHAPES.map((s) => row({ shape: s.id }, s.name));

/** The catalogue's sections, a generic part with its technologies, and then the groups and the shapes. */
const allSections = (): Section[] => [
  ...sections().map(({ id, title, folded, entries }) => ({
    id,
    title,
    folded,
    of: familyOfAll(id),
    rows: entries.map((e) => {
      const technologies = e.generic === null ? family({ catalogue: e.id, kind: e.kind, generic: null }).filter((t) => t.id !== e.id) : [];
      return { ...pieceRow(e), more: technologies.map(pieceRow) };
    }),
  })),
  { id: "groups", title: "Groups", folded: true, rows: groupRows },
  { id: "shapes", title: "Shapes", folded: true, rows: shapeRows },
];

let made: { of: ReturnType<typeof packIcons>; sections: readonly Section[] } | undefined;
/** Made when the palette first shows, with the packs' icons that are there by then, and anew only for other ones. */
function sectionsNow(): readonly Section[] {
  const of = packIcons();
  if (made?.of !== of) made = { of, sections: allSections() };
  return made.sections;
}

/** What a typed text finds: parts, best first, and the group types and the shapes of that name. */
function found(typed: string): Row[] {
  const parts = search(typed).map((e) => ({ ...pieceRow(e), from: vendorOf(e) }));
  // A group type or a shape can be called what a part is, "User" for one, so each says which it is.
  const others = [...groupRows.map((r) => ({ ...r, from: "group" })), ...shapeRows.map((r) => ({ ...r, from: "shape" }))];
  return withNamed(parts, others, typed);
}

// Which sections are open or closed, where the learner has said so: { [section]: open }.
const STORE = "bob.palette";

function remembered(): Record<string, boolean> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORE) ?? "{}");
    if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter((pair): pair is [string, boolean] => typeof pair[1] === "boolean"));
  } catch {
    // Not there to be read, or not to be understood: nothing is remembered.
    return {};
  }
}

function remember(open: Record<string, boolean>): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(open));
  } catch {
    // The sections stay as they are for as long as the palette shows.
  }
}

/** On less of a canvas than this there is no room beside Excalidraw's tools. */
const NARROW = 730;

type Props = {
  bob: Bob;
  /** `at` is where a dragged row was let go of over the canvas, or null for the middle of what shows. */
  onPlace: (what: New, at: { clientX: number; clientY: number } | null) => void;
  place: Place;
  onMove: (place: Place) => void;
};

export function Palette({ bob, onPlace, place, onMove }: Props) {
  const { look, style } = useSyncExternalStore(bob.watch, bob.view);
  /** Icons have no colours of families. */
  const dot = (of: Family | undefined) => of && style === "drawn" && <Dot family={of} look={look} />;
  const aside = useRef<HTMLElement>(null);
  /** The canvas's size, by which a free palette is kept on it. The palette's parent is exactly as large. */
  const [canvas, setCanvas] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const around = aside.current?.parentElement;
    if (!around) return;
    const measure = () => setCanvas({ width: around.clientWidth, height: around.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(around);
    return () => watch.disconnect();
  }, []);

  /** Where the palette is while it is dragged, as shares of the canvas, and where it would stay. */
  const [carried, setCarried] = useState<{ x: number; y: number; lands: Place } | null>(null);
  /** Where on the palette it was taken hold of. */
  const grip = useRef({ x: 0, y: 0 });
  const spotAt = (x: number, y: number) => {
    const around = aside.current!.parentElement!.getBoundingClientRect();
    return { left: x - around.left - grip.current.x, top: y - around.top - grip.current.y };
  };
  const moving = useDrag<Place>({
    at: (_, x, y) => landing(spotAt(x, y), canvas),
    drop: (_, lands) => onMove(lands),
    carry: {
      to: (x, y) => {
        const { left, top } = spotAt(x, y);
        setCarried({ x: left / canvas.width, y: top / canvas.height, lands: landing({ left, top }, canvas) });
      },
      over: () => setCarried(null),
    },
  });
  const free = carried ?? (place.dock === "free" ? place : null);
  // The tools take the whole width of a canvas that lies under something: there it stands below them, also when it was let go of higher.
  const spot = free && freeAt(free, canvas, canvas.width < NARROW ? underTools(canvas.width) : 0);
  const other = otherSide(place, canvas.width);
  const toOther = `Move to the ${other} side`;
  const stands = place.dock === "free" ? "Pieces free over the canvas" : `Pieces at the ${place.dock} side`;

  const [typed, setTyped] = useState("");
  const [open, setOpen] = useState(remembered);
  const [widened, setWidened] = useState<ReadonlySet<string>>(new Set());
  const { start } = useDrag<{ canvas: true }>({
    // Only the canvas takes a drop: not the palette, a bar, or anything else that lies over it.
    at: (_, x, y) => (document.elementFromPoint(x, y)?.closest(".canvas") ? { canvas: true } : null),
    drop: (key, _, clientX, clientY) => onPlace(JSON.parse(key) as New, { clientX, clientY }),
  });

  const toggle = (id: string, to: boolean) => {
    const next = { ...open, [id]: to };
    setOpen(next);
    remember(next);
  };
  const widen = (key: string) => {
    const next = new Set(widened);
    if (!next.delete(key)) next.add(key);
    setWidened(next);
  };

  const button = ({ key, what, name, from, picture, outline, of }: Row) => (
    <button type="button" className="part" onPointerDown={(e) => start(e, key, name, picture)} onClick={() => onPlace(what, null)}>
      {dot(of)}
      {picture && <img src={picture} alt="" width={24} height={24} draggable={false} />}
      {outline && <span className={`outline ${outline}`} aria-hidden="true" />}
      <span>
        {name}
        {from && <span className="soft">, {from}</span>}
      </span>
    </button>
  );

  const results = typed.trim() ? found(typed) : null;
  const outcome = !results ? "" : results.length ? `${results.length} found` : "Nothing found. Try another word.";

  return (
    <>
      <aside ref={aside} className={`palette ${place.dock}`} style={spot ? { left: spot.left, top: spot.top, right: "auto", maxHeight: spot.most } : undefined} aria-label="Pieces" onKeyDown={keepKeys}>
        {/* The pointer alone drags it; the button does the same for the keyboard. */}
        <div
          className="top"
          title="Drag to move"
          onPointerDown={(e) => {
            if (e.target instanceof Element && e.target.closest("button")) return;
            const box = aside.current!.getBoundingClientRect();
            grip.current = { x: e.clientX - box.left, y: e.clientY - box.top };
            moving.start(e, "palette", "Pieces");
          }}
        >
          <span className="handle" aria-hidden="true" />
          <span className="title" aria-hidden="true">
            Pieces
          </span>
          <button type="button" className={`to-side ${other}`} aria-label={toOther} title={toOther} onClick={() => onMove({ dock: other })} />
        </div>
        <input
          className="field"
          // Not of type "search": Excalidraw takes its Cmd keys for the drawing.
          type="text"
          role="searchbox"
          aria-label="Search pieces"
          placeholder="Search"
          autoComplete="off"
          spellCheck={false}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            // As a search field does by itself.
            if (e.key !== "Escape" || !typed || isComposing(e)) return;
            e.preventDefault(); // or macOS leaves full screen
            setTyped("");
          }}
        />
        {/* Always there, so that a screen reader hears it change. It shows only when there is nothing else to show. */}
        <p role="status" className={results?.length === 0 ? undefined : "unseen"}>
          {outcome}
        </p>
        {results ? (
          <ul>
            {results.map((result) => (
              <li key={result.key}>{button(result)}</li>
            ))}
          </ul>
        ) : (
          sectionsNow().map(({ id, title, folded, of, rows }) => {
            const shown = open[id] ?? !folded;
            return (
              <section key={id}>
                <h2>
                  <button type="button" className="fold" aria-expanded={shown} onClick={() => toggle(id, !shown)}>
                    {dot(of)}
                    {title}
                  </button>
                </h2>
                {shown && (
                  <ul>
                    {rows.map((part) => {
                      const wide = widened.has(part.key);
                      return (
                        <li key={part.key}>
                          <div className="line-of-part">
                            {button(part)}
                            {!!part.more?.length && <button type="button" className="widen" aria-label={`Technologies of ${part.name}`} aria-expanded={wide} onClick={() => widen(part.key)} />}
                          </div>
                          {wide && (
                            <ul className="technologies">
                              {part.more?.map((technology) => (
                                <li key={technology.key}>{button(technology)}</li>
                              ))}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })
        )}
        {/* The button's own name says where it puts the palette, not where the palette is. */}
        <p role="status" className="unseen">
          {stands}
        </p>
      </aside>
      {carried && carried.lands.dock !== "free" && <div className={`palette-outline ${carried.lands.dock}`} aria-hidden="true" />}
    </>
  );
}
