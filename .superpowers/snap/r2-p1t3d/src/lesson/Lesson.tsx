// A lesson: words at the left, one drawing at the right that grows with them, and what the design must do in sight.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { errorText } from "../api/tauri.ts";
import { STAGES } from "../challenge/stages.ts";
import { PUT, answerOf } from "./answer.ts";
import { inTextField } from "../canvas/scene.ts";
import { pairOf } from "../pieces/proposed.ts";
import { isCovered } from "./escape.ts";
import { LESSONS, drawnBy, goingIn, placeIn } from "./going.ts";
import { WaysBar, type Chosen } from "./Hard.tsx";
import { flowBy, hardsOf, sketchAt, type Lesson, type Sketch, type StepOf } from "./lesson.ts";
import { Picture, type Marks } from "./Picture.tsx";
import { Needs, PartOf } from "./Step.tsx";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import "../styles/challenge.css";
import "../styles/lesson.css";

type Does = {
  onBack: () => void;
  back: "Boards" | "Back to my drawing";
  /** Starts an attempt at the question. */
  onStart?: () => Promise<void>;
  /** Puts the answer of a stage on the learner's board and in their document. `isThere`: it is there already. A text says why it can't. */
  onPut?: { put: (stage: number, lesson: Lesson) => void; isThere: (stage: number, lesson: Lesson) => boolean; not: string | null };
};
/** `chapter` opens that one, from 1 on, and `guess` is what the learner said for it before. `isSolving`: they want that stage solved. */
type Opened = { chapter?: number; guess?: string; isSolving?: boolean };
type Props = Does & Opened & { id: string };

const FIRST: Chosen = { is: "way", at: 0 };
const newIn = ({ grows: { add = [], join = [] } }: StepOf): ReadonlySet<string> => new Set([...add.map(({ key }) => key), ...join.map(pairOf)]);

function Start({ onStart }: { onStart: () => Promise<void> }): ReactNode {
  const [error, setError] = useState("");
  const [isGoing, setIsGoing] = useState(false);
  const start = () => {
    setIsGoing(true);
    // When it works, the board takes the place of the lesson.
    onStart().catch((e: unknown) => {
      setError(errorText(e));
      setIsGoing(false);
    });
  };
  return (
    <div className="acts">
      <button type="button" className="btn main" disabled={isGoing} onClick={start}>
        Start this question
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

/** Whether this is a drawing that is wider than its place. There the arrow keys move it. */
function canMove(target: EventTarget | null): boolean {
  const frame = target instanceof Element ? target.closest(".frame") : null;
  return frame !== null && frame.scrollWidth > frame.clientWidth;
}

const WIDE = "(min-width: 1100px)";

/** The page is light while a lesson shows, whatever the board under it is. */
function useLightPage(): void {
  useLayoutEffect(() => {
    const { classList } = document.documentElement;
    const was = classList.contains("light");
    classList.add("light");
    return () => void classList.toggle("light", was);
  }, []);
}

export function LessonOf({ lesson, chapter: opened, guess, isSolving = false, onBack, back, onStart, onPut }: Does & Opened & { lesson: Lesson }): ReactNode {
  useLightPage();
  const going = useMemo(() => {
    const goes = goingIn(lesson.id);
    if (opened !== undefined) goes.go(opened - 1, 0);
    return goes;
  }, [lesson, opened]);
  const now = useSyncExternalStore(going.watch, going.get);
  const [chapter, place] = placeIn(lesson, now.at);
  const here = `${chapter} ${place}`;
  const parts = lesson.chapters[chapter]!;
  const part = parts[place]!;

  // What the learner has picked to see belongs to this place alone.
  const [picked, setPicked] = useState<{ here: string; chosen: Chosen; sketch: Sketch | null; later: string }>({ here, chosen: FIRST, sketch: null, later: "" });
  const { chosen, sketch: asked, later } = picked.here === here ? picked : { chosen: FIRST, sketch: null, later: "" };
  const pick = (next: Partial<typeof picked>) => setPicked({ here, chosen, sketch: null, later: "", ...next });

  const hard = part.is === "hard" && now.seen.includes(part.hard.id) ? part.hard : null;
  const flow = flowBy(parts, place);
  const step = drawnBy(lesson, [chapter, place], now.seen);
  const shown = useMemo((): { sketch: Sketch; marks: Marks } | null => {
    if (asked) return { sketch: asked, marks: {} };
    if (hard && chosen.is === "way") return { sketch: hard.ways[chosen.at]!.sketch, marks: {} };
    if (hard && chosen.is === "press") return { sketch: hard.presses[chosen.at]!.sketch, marks: {} };
    if (flow) return { sketch: flow.sketch, marks: { path: flow.path } };
    if (!step) return null;
    const isItsOwn = part.is === "step" || hard !== null;
    return { sketch: sketchAt(lesson, step.id), marks: isItsOwn ? { fresh: newIn(step), path: step.path } : {} };
  }, [lesson, part, flow, step, hard, asked, chosen.is, chosen.is === "after" ? 0 : chosen.at]);
  // A weak way meets no need: they are those of the drawing before it.
  const hasWay = hard === null || chosen.is === "after" || (chosen.is === "way" && hard.ways[chosen.at]!.mark === "strong");
  const reached = hasWay ? step : drawnBy(lesson, [chapter, place], []);
  const tellLater = (id: string) => {
    const of = hardsOf(lesson).find((each) => each.id === id);
    const where = lesson.chapters.findIndex((each) => each.some((own) => own.is === "hard" && own.hard === of));
    pick({ sketch: asked, later: of ? `This is settled in chapter ${where + 1}, "${of.title}".` : "" });
  };

  const all = useMemo(() => lesson.chapters.flatMap((each, n) => each.map((_, m) => [n, m] as const)), [lesson]);
  const at = all.findIndex(([n, m]) => n === chapter && m === place);
  const goBy = (by: 1 | -1) => {
    const next = all[at + by];
    if (next) going.go(...next);
  };

  const told = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    told.current?.scrollTo(0, 0);
    told.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  }, [here]);
  // On the body: what listens for the drawing under the lesson lies further out.
  const turn = useRef(goBy);
  /** "Begin again" as it was before its first press. */
  const [asks, setAsks] = useState(0);
  const escape = () => {
    const isArmed = document.querySelector(".lesson > .bar .danger") !== null;
    if (!isArmed && !inTextField(document.activeElement)) return onBack();
    // What asks, or is written in, is left first.
    if (isArmed) setAsks(asks + 1);
    told.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  };
  const leave = useRef(escape);
  // Before the page shows, not after: a key pressed at the first sight of it would be lost.
  useLayoutEffect(() => {
    turn.current = goBy;
    leave.current = escape;
  });
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isCovered()) return;
      if (e.key === "Escape" && !e.isComposing) {
        e.preventDefault(); // or macOS leaves full screen
        // One that is held closed something else, and has not meant the lesson.
        if (!e.repeat) leave.current();
        return;
      }
      if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || inTextField(e.target) || canMove(e.target)) return;
      e.preventDefault();
      turn.current(e.key === "ArrowRight" ? 1 : -1);
    };
    document.body.addEventListener("keydown", onKey);
    return () => document.body.removeEventListener("keydown", onKey);
  }, []);

  // In a narrow window they stand above the words, and would push them down.
  const [areNeedsOpen, setAreNeedsOpen] = useState(() => matchMedia(WIDE).matches);
  const isEnd = at === all.length - 1;
  const answer = useMemo(() => answerOf(lesson, chapter + 1), [lesson, chapter]);
  const isAnswer = answer.sketch !== null || answer.lines.length > 0;
  const isPut = onPut !== undefined && isAnswer && onPut.isThere(chapter + 1, lesson);
  // What they came for. In every other chapter, and once it is there, the way goes on.
  const isPutFirst = isSolving && opened === chapter + 1 && onPut?.not === null && isAnswer && !isPut;
  return (
    <main className="lesson">
      <header className="bar">
        <button type="button" className="btn quiet" onClick={onBack}>
          {back}
        </button>
        <h1 className="name">{lesson.title}</h1>
        <ConfirmButton key={asks} className="btn quiet push" confirm="Click again to forget all" onConfirm={() => going.again()}>
          <span title="Forgets your place and your guesses in this lesson">Begin again</span>
        </ConfirmButton>
      </header>
      <div className="chapter-bar">
        <nav className="chapters" aria-label="Chapters">
          {STAGES.map((name, n) => (
            <button key={name} type="button" title={`Chapter ${n + 1}, ${name}`} aria-label={`Chapter ${n + 1}, ${name}`} aria-current={n === chapter ? "step" : undefined} onClick={() => going.go(n, 0)}>
              {n + 1}
            </button>
          ))}
        </nav>
        <p className="opens-with">
          {STAGES[chapter]} <span className="soft">{parts.length > 1 && `${place + 1} of ${parts.length}`}</span>
        </p>
        {onPut && isAnswer && (
          <button
            type="button"
            className={isPutFirst ? "btn main" : "btn"}
            disabled={onPut.not !== null}
            title={
              onPut.not ??
              (isPut
                ? `${answer.sketch ? "This drawing" : "This answer"} is on your board already. Press to go to it.`
                : `Adds the answer to stage ${chapter + 1} to your document, and ${answer.sketch ? "what is new in its drawing" : "a note"} to your canvas. Nothing of yours changes.`)
            }
            onClick={(e) => e.detail <= 1 && onPut.put(chapter + 1, lesson)}
          >
            {isPut ? "On your board" : PUT}
          </button>
        )}
        <button type="button" className="btn" disabled={at === 0} onClick={() => goBy(-1)}>
          Before
        </button>
        <button type="button" className={isPutFirst ? "btn" : "btn main"} disabled={isEnd} onClick={() => goBy(1)}>
          Next
        </button>
      </div>
      <div className="lesson-body" data-alone={shown === null || undefined}>
        {shown && (
          <details className="needs-box" open={areNeedsOpen} onToggle={(e) => setAreNeedsOpen(e.currentTarget.open)}>
            <summary>What it has to do</summary>
            <Needs lesson={lesson} step={reached?.id} />
          </details>
        )}
        <div className="told" ref={told}>
          <PartOf
            key={here}
            lesson={lesson}
            part={part}
            going={going}
            chosen={chosen}
            onChoose={(next) => pick({ chosen: next })}
            onShow={(sketch) => pick({ sketch })}
          />
          {guess && opened === chapter + 1 && place === parts.length - 1 && (
            <section className="says">
              <h3>Before, you said</h3>
              <p>{guess}</p>
            </section>
          )}
          {isEnd && onStart && (
            <Start onStart={onStart} />
          )}
        </div>
        {shown && (
          <div className="shown">
            {hard && <WaysBar hard={hard} chosen={chosen} onChoose={(next) => pick({ chosen: next })} />}
            <Picture sketch={shown.sketch} marks={{ ...shown.marks, onLater: tellLater }} />
            <div className="under">
              <p role="status">{later}</p>
              {asked && (
                <button type="button" className="btn" onClick={() => pick({})}>
                  Back to our drawing
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

/** The lesson of a question, read when it is opened. */
export function LessonScreen({ id, ...does }: Props): ReactNode {
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let isWanted = true;
    const read = LESSONS[id];
    (read ? read() : Promise.reject(new Error(`There is no lesson "${id}".`))).then(
      (each) => isWanted && setLesson(each),
      (e: unknown) => {
        console.warn("The lesson could not be read.", e);
        if (isWanted) setFailed(true);
      },
    );
    return () => void (isWanted = false);
  }, [id]);
  if (lesson) return <LessonOf lesson={lesson} {...does} />;
  return (
    <main className="lesson">
      <header className="bar">
        <button type="button" className="btn quiet" onClick={does.onBack}>
          {does.back}
        </button>
      </header>
      <p className="notice">{failed ? "This lesson could not be read. Go back and try again." : ""}</p>
    </main>
  );
}
