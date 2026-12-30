import type { CSSProperties, ReactNode } from "react";
import { entry, iconOf, type Entry } from "../catalogue/catalogue.ts";
import { iconUrl } from "../catalogue/icons.ts";
import { enclosing, type Box, type Point } from "../pieces/bob.ts";
import { onMiddle, shareOf } from "../pieces/follow.ts";
import { captionLines, layoutOf, outlineShape, placeOf, wordsOf } from "../pieces/piece.ts";
import { looksFor, type Step } from "../pieces/propose.ts";
import { pairOf, type Mark } from "../pieces/proposed.ts";
import type { Proposed } from "./bob.ts";
import { measure } from "./elements.ts";

type Place = Omit<Box, "id">;
/** A box on the board, for the layer to lay a mark over it. */
const at = ({ x, y, width, height }: Place) => [x, y, width, height].join(" ");
const point = ([x, y]: Point): Place => ({ x, y, width: 0, height: 0 });

const SIGNS = { plus: "M6 2v8M2 6h8", minus: "M2 6h8", change: "M1.5 4h8M7 1.5 9.5 4M10.5 8h-8M5 10.5 2.5 8" } as const;
/** What a mark says without its colour: comes, goes, or becomes something else. */
const Sign = ({ is }: { is: keyof typeof SIGNS }): ReactNode => (
  <svg className="sign" data-sign={is} viewBox="0 0 12 12">
    <path d={SIGNS[is]} />
  </svg>
);

/** How a mark stands out while the learner is on the line of its change in the chat. A change can have several marks, and the first of them says it. */
type Stands = { more: string; tag: ReactNode };
const PLAIN: Stands = { more: "", tag: null };
const tagged = (isFirst: boolean): Stands => ({ more: " pointed", tag: isFirst && <span className="this-one">This change</span> });

/** A piece as it will be on a drawn board: its outline, and its words in it. */
function Sketched({ mark, part, stands: { more, tag } }: { mark: Extract<Mark, { do: "add" }>; part: Entry; stands: Stands }): ReactNode {
  const looks = looksFor(part, mark.label, "drawn");
  const layout = layoutOf(looks, measure);
  const { outline } = layout;
  const { points, width, height, strokeStyle } = outlineShape(looks, outline);
  const box = { ...mark.box, x: 0, y: 0 };
  return (
    <div className={`step-mark add drawn${more}`} data-of={mark.id} data-at={at(mark.box)} aria-hidden="true">
      <svg className="sketch" viewBox={at(box)} data-line={strokeStyle}>
        {points ? <polyline points={points.map(([x, y]) => `${outline.x + x},${outline.y + y}`).join(" ")} /> : <rect x={outline.x} y={outline.y} width={width} height={height} rx="8" />}
      </svg>
      {wordsOf(looks).map(({ role, words, font }) => {
        const place = placeOf(layout, role);
        return (
            <span key={role} className="words" style={{ ...within(box, [place.x + place.width / 2, place.y]), "--font": `${font}px` } as CSSProperties}>
              {words}
            </span>
        );
      })}
      <Sign is="plus" />
      {tag}
    </div>
  );
}

/** A piece as it will be. Its name stands there also while its icon is still on its way. */
function Coming({ mark, stands: { more, tag } }: { mark: Extract<Mark, { do: "add" }>; stands: Stands }): ReactNode {
  const part = entry(mark.entry);
  if (part && mark.shown === "drawn") return <Sketched mark={mark} part={part} stands={{ more, tag }} />;
  return (
    <div className={`step-mark add${more}`} data-of={mark.id} data-at={at(mark.box)} aria-hidden="true">
      {part && <img src={iconUrl(iconOf({ catalogue: part.id, kind: part.kind, generic: part.generic }))} alt="" draggable={false} />}
      <span className="caption">{captionLines(mark.label)}</span>
      <Sign is="plus" />
      {tag}
    </div>
  );
}

/** Added around the way of an arrow, so that a level one has a height too. */
const PAD = 10;
/** The box over which a way is drawn. */
function boxAround(way: readonly Point[]): Place {
  const { x, y, width, height } = enclosing(way.map(point));
  return { x: x - PAD, y: y - PAD, width: width + 2 * PAD, height: height + 2 * PAD };
}
/** Where a place on the board is in a mark that lies over this box: in percent, as the mark grows with the zoom. */
const within = (box: Place, [x, y]: Point) => ({ left: `${(100 * (x - box.x)) / box.width}%`, top: `${(100 * (y - box.y)) / box.height}%` });
const Way = ({ way, box }: { way: readonly Point[]; box: Place }): ReactNode => (
  <svg className="way" viewBox={at(box)}>
    <polyline points={way.map((each) => each.join()).join(" ")} />
  </svg>
);

/** The way that the arrow will have, with a head at its end, and its words where they will stand. */
function Joining({ mark: { id, way, label }, stands: { more, tag } }: { mark: Extract<Mark, { do: "connect" }>; stands: Stands }): ReactNode {
  const box = boxAround(way);
  const [before, end] = [way.at(-2)!, way.at(-1)!];
  const middle = onMiddle({ width: 0, height: 0 }, way);
  return (
    <div className={`step-mark connect${more}`} data-of={id} data-at={at(box)} aria-hidden="true">
      <Way way={way} box={box} />
      <i className="head" style={{ ...within(box, end), transform: `rotate(${Math.atan2(end[1] - before[1], end[0] - before[0])}rad)` }} />
      <span className="says" style={within(box, [middle.x, middle.y])}>
        <Sign is="plus" />
        {label && <span>{label}</span>}
        {tag}
      </span>
    </div>
  );
}

function Leaving({ mark: { id, box, way }, stands: { more, tag } }: { mark: Extract<Mark, { do: "remove" }>; stands: Stands }): ReactNode {
  if (!way) {
    return (
      <div className={`step-mark remove${more}`} data-of={id} data-at={at(box)} aria-hidden="true">
        <Sign is="minus" />
        {tag}
      </div>
    );
  }
  const wide = boxAround(way);
  return (
    <div className={`step-mark remove along${more}`} data-of={id} data-at={at(wide)} aria-hidden="true">
      <Way way={way} box={wide} />
      {/* Not in the middle, where its words stand. */}
      <span className="spot" style={within(wide, shareOf(way, 0.25))}>
        <Sign is="minus" />
        {tag}
      </span>
    </div>
  );
}

const Changing = ({ mark: { id, at: under, words }, stands: { more, tag } }: { mark: Extract<Mark, { do: "change" }>; stands: Stands }): ReactNode => (
  <div className={`step-mark change${more}`} data-of={id} data-at={at(point(under))} aria-hidden="true">
    <span className="says">
      <Sign is="change" />
      <span>
        {words.map((each, n) => (
          <span key={n}>{each}</span>
        ))}
      </span>
      {tag}
    </span>
  </div>
);

const keyOf = ({ do: what, id }: Mark): string => `${what} ${id}`;
/** The mark that a step has. */
const markOf = (step: Step): string => `${step.do} ${step.do === "add" ? step.key : step.do === "connect" ? pairOf(step) : step.element}`;

function drawn(mark: Mark, stands: Stands): ReactNode {
  const key = keyOf(mark);
  switch (mark.do) {
    case "add":
      return <Coming key={key} mark={mark} stands={stands} />;
    case "connect":
      return <Joining key={key} mark={mark} stands={stands} />;
    case "remove":
      return <Leaving key={key} mark={mark} stands={stands} />;
    case "change":
      return <Changing key={key} mark={mark} stands={stands} />;
  }
}

/**
 * The marks of what Claude proposes: children of the layer, which lays each where it belongs. None of them takes a press, and
 * nothing of them is in the drawing. Those of the changes at the places `pointed` stand out.
 */
export function Preview({ proposed, pointed }: { proposed: Proposed | null; pointed: readonly number[] }): ReactNode {
  const { steps = [], marks = [] } = proposed ?? {};
  const own = new Set(steps.filter(({ by, also = [] }) => [by, ...also].some((place) => pointed.includes(place))).map(markOf));
  const first = marks.find((mark) => own.has(keyOf(mark)));
  return (
    <>
      {/* Always there: a screen reader hears only of what comes into it later. How many there are, the card in the chat says. */}
      <p className="unseen" role="status">
        {steps.length ? "What Claude proposes is marked on the board." : ""}
      </p>
      {marks.map((mark) => drawn(mark, own.has(keyOf(mark)) ? tagged(mark === first) : PLAIN))}
    </>
  );
}
