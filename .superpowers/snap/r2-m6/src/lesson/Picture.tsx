// One drawing of a lesson, with its marks over it: what is new, what breaks, what is settled later, and the way of a request.
import { exportToSvg, getCommonBounds } from "@excalidraw/excalidraw";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { make, measure } from "../canvas/elements.ts";
import { lettering } from "../canvas/lettering.ts";
import { entry } from "../catalogue/catalogue.ts";
import type { Box, Point } from "../pieces/bob.ts";
import { shareOf } from "../pieces/follow.ts";
import { pairOf } from "../pieces/proposed.ts";
import { arrowId, drawingOf, type Drawing } from "./drawing.ts";
import type { Sketch, Told } from "./lesson.ts";

/** `fresh` are the keys of new pieces, and new arrows by "from to". `onLater` hears of a press on a "later" mark. */
export type Marks = { fresh?: ReadonlySet<string>; path?: readonly Told[]; onLater?: (hard: string) => void };
type Props = { sketch: Sketch; marks?: Marks };

/** Free around the drawing, in the measure of the board. */
const PAD = 24;
/** Pixels around it, for the marks that stand out of it. As in `.frame`. */
const EDGE = 14;
/** How much smaller or larger than on a board the learner can make it: `least` can still be read. To be there whole when it comes up it can be smaller, down to `whole`. */
const ZOOM = { whole: 0.5, least: 0.875, most: 2, step: 1.25 } as const;
const between = (zoom: number): number => Math.min(ZOOM.most, Math.max(ZOOM.least, zoom));

type Place = Omit<Box, "id">;
type Shown = { of: Sketch; svg: SVGSVGElement; drawing: Drawing; box: Place };

async function drawn(sketch: Sketch): Promise<Shown> {
  await lettering();
  const drawing = drawingOf(sketch, measure);
  // Excalidraw lays the words of a right-angle arrow elsewhere than on a board: they go where the rules have them.
  const words = new Map([...drawing.words].map(([pair, at]) => [arrowId(pair), at]));
  const elements = make(drawing.elements).map((e) => {
    const at = e.type === "text" ? words.get(e.containerId ?? "") : undefined;
    return at ? { ...e, x: at.x + (at.width - e.width) / 2, y: at.y + (at.height - e.height) / 2 } : e;
  });
  const svg = await exportToSvg({ elements: elements as never, files: null, skipInliningFonts: true, exportPadding: PAD, appState: { exportBackground: false } });
  const [left, top, right, bottom] = getCommonBounds(elements as never);
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  svg.setAttribute("aria-hidden", "true");
  return { of: sketch, svg, drawing, box: { x: left - PAD, y: top - PAD, width: right - left + 2 * PAD, height: bottom - top + 2 * PAD } };
}

const SIGNS = { fresh: "M6 2v8M2 6h8", breaks: "M2.5 2.5l7 7M9.5 2.5l-7 7", later: "M11 6A5 5 0 1 1 1 6a5 5 0 0 1 10 0M6 3v3l2 1.5" } as const;
/** A mark is a word with a sign, and not a colour alone. */
const Tag = ({ is, says }: { is: keyof typeof SIGNS; says: string }): ReactNode => (
  <span className={`tag ${is}`}>
    <svg viewBox="0 0 12 12">
      <path d={SIGNS[is]} />
    </svg>
    {says}
  </span>
);

/** Half the width of a mark, and the height of one, on the smallest drawing in the measure of the board. */
const MARK = { number: 16, word: 40, height: 32 } as const;
/** Where a mark on an arrow stands: at this share of it, and over the words there when it would lie on them. */
function markOn(way: readonly Point[], share: number, words: Place | undefined, half: number): Point {
  const [x, y] = shareOf(way, share);
  const { height } = MARK;
  const isFree = !words || x + half < words.x || x - half > words.x + words.width || y + height / 2 < words.y || y - height / 2 > words.y + words.height;
  return isFree ? [x, y] : [x, words.y - height / 2];
}

/** Whether the mark over the left corner of a piece would lie on the words of an arrow. Then it goes to the right one. */
const isTaken = ({ x, y }: Place, words: Drawing["words"]): boolean =>
  [...words.values()].some((of) => of.x < x + 2 * MARK.word && of.x + of.width > x && of.y < y && of.y + of.height > y - MARK.height - 8);

/** The numbers of a path, each on the arrow that it goes along. A request can go one way twice. */
function numbersOn(path: readonly Told[], { ways, words }: Drawing): { at: Point; says: string }[] {
  const found = new Map<string, { at: Point; numbers: number[] }>();
  path.forEach((told, n) => {
    const key = pairOf(told);
    const way = ways.get(key);
    if (!way) return;
    const mark = found.get(key) ?? { at: markOn(way, 0.2, words.get(key), MARK.number), numbers: [] };
    mark.numbers.push(n + 1);
    found.set(key, mark);
  });
  return [...found.values()].map(({ at, numbers }) => ({ at, says: numbers.join(", ") }));
}

function Over({ shown: { of, drawing, box }, marks }: { shown: Shown; marks: Marks }): ReactNode {
  const { fresh, path = [], onLater } = marks;
  const at = ([x, y]: Point): CSSProperties => ({ left: `${(100 * (x - box.x)) / box.width}%`, top: `${(100 * (y - box.y)) / box.height}%` });
  const around = ({ x, y, width, height }: Place): CSSProperties => ({ ...at([x, y]), width: `${(100 * width) / box.width}%`, height: `${(100 * height) / box.height}%` });
  return (
    <>
      {of.pieces.map(({ key, name, later }) => {
        const place = drawing.places.get(key);
        const [isNew, breaks] = [fresh?.has(key) ?? false, of.breaks?.includes(key) ?? false];
        if (!place || (!isNew && !breaks && later === undefined)) return null;
        return (
          <div key={key} className="around" data-new={isNew || undefined} data-breaks={breaks || undefined} data-right={(isNew && !breaks && isTaken(place, drawing.words)) || undefined} style={around(place)}>
            {isNew && <Tag is="fresh" says="New" />}
            {breaks && <Tag is="breaks" says="Breaks" />}
            {later !== undefined && (
              <button type="button" className="later" title={`What is still wrong with ${name}`} onClick={() => onLater?.(later)}>
                <Tag is="later" says="Later" />
                <span className="unseen">: {name}</span>
              </button>
            )}
          </div>
        );
      })}
      {of.joints.map((joint) => {
        const pair = pairOf(joint);
        const way = drawing.ways.get(pair);
        // One at a new piece is new with it.
        if (!way || !fresh?.has(pair) || fresh.has(joint.from) || fresh.has(joint.to)) return null;
        return (
          <span key={pair} className="on-arrow" style={at(markOn(way, 0.8, drawing.words.get(pair), MARK.word))}>
            <Tag is="fresh" says="New" />
          </span>
        );
      })}
      {numbersOn(path, drawing).map(({ at: place, says }) => (
        <span key={says} className="number" style={at(place)} aria-hidden="true">
          {says}
        </span>
      ))}
    </>
  );
}

/** The drawing in words, for who does not see it. */
function InWords({ sketch: { pieces, joints, breaks = [] }, fresh }: { sketch: Sketch; fresh: ReadonlySet<string> | undefined }): ReactNode {
  const names = new Map(pieces.map(({ key, name }) => [key, name]));
  return (
    <ul className="unseen" aria-label="The drawing in words">
      {pieces.map(({ key, name, entry: of, details = [] }) => (
        <li key={key}>
          {name}, {entry(of)?.name}
          {details.length > 0 && `: ${details.join(", ")}`}
          {fresh?.has(key) && ". New"}
          {breaks.includes(key) && ". It breaks"}
        </li>
      ))}
      {joints.map(({ from, to, says, later }) => (
        <li key={`${from} ${to}`}>
          {names.get(from)} to {names.get(to)}: {says}
          {later && ". Nobody waits for the answer"}
        </li>
      ))}
    </ul>
  );
}

export function Picture({ sketch, marks = {} }: Props): ReactNode {
  const [shown, setShown] = useState<Shown | null>(null);
  const [failed, setFailed] = useState(false);
  /** Null fits it to its place. */
  const [zoom, setZoom] = useState<number | null>(null);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const frame = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let isWanted = true;
    // The one that shows stays until this one is there, so nothing flashes.
    drawn(sketch).then(
      (next) => {
        if (!isWanted) return;
        setShown(next);
        setFailed(false);
      },
      (e: unknown) => {
        console.warn("A drawing of the lesson could not be made.", e);
        if (isWanted) setFailed(true);
      },
    );
    return () => void (isWanted = false);
  }, [sketch]);
  useLayoutEffect(() => {
    if (shown) sheet.current?.replaceChildren(shown.svg);
  }, [shown]);
  useLayoutEffect(() => {
    const { current } = frame;
    if (!current) return;
    const look = new ResizeObserver(() => setRoom({ width: current.clientWidth, height: current.clientHeight }));
    look.observe(current);
    return () => look.disconnect();
  }, []);

  const fits = useMemo(() => (shown && room.width > 0 ? Math.min(1.25, Math.max(ZOOM.whole, Math.min((room.width - 2 * EDGE) / shown.box.width, (room.height - 2 * EDGE) / shown.box.height))) : 1), [shown, room]);
  const now = zoom ?? fits;
  // Smaller than that it is drawn in the least size and shrunk with its marks, which else would cover its words.
  const drawnAt = Math.max(now, ZOOM.least);
  return (
    <div className="picture">
      <div className="frame" ref={frame} tabIndex={0} role="group" aria-label="Drawing. In a small window the arrow keys move it">
        {shown && (
          <div className="paper" style={{ width: shown.box.width * now, height: shown.box.height * now }}>
            <div className="shrinks" style={{ width: shown.box.width * drawnAt, height: shown.box.height * drawnAt, ...(now < drawnAt && { transform: `scale(${now / drawnAt})` }) }}>
              <div className="sheet" ref={sheet} />
              <Over shown={shown} marks={shown.of === sketch ? marks : {}} />
            </div>
          </div>
        )}
      </div>
      {failed && <p className="notice">This drawing could not be made. The words beside it still hold.</p>}
      <InWords sketch={sketch} fresh={marks.fresh} />
      <div className="zoom" role="group" aria-label="Size of the drawing">
        <button type="button" aria-label="Smaller" disabled={now <= ZOOM.least} onClick={() => setZoom(between(now / ZOOM.step))}>
          -
        </button>
        <button type="button" aria-pressed={zoom === null} onClick={() => setZoom(null)}>
          Fit
        </button>
        <button type="button" aria-label="Larger" disabled={now >= ZOOM.most} onClick={() => setZoom(between(now * ZOOM.step))}>
          +
        </button>
      </div>
    </div>
  );
}
