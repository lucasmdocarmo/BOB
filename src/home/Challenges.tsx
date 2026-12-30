// The questions of system design on Home: the written ones, the learner's own, and the box for one more.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import type { ChallengeSummary } from "../api/types.ts";
import { hasLesson } from "../lesson/going.ts";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { firstSentence, LEVELS } from "./challengeWords.ts";
import { OwnQuestion, writing } from "./OwnQuestion.tsx";
import { useMovedUnder } from "./useMovedUnder.ts";

/** So many of the learner's own show at first, the newest: "Your boards" come after them. */
const SHOWN = 5;

type Does = {
  onOpen: (boardId: string) => void;
  /** Opens the lesson about it. */
  onLearn: (id: string) => void;
  onStart: (id: string) => void;
  onRemove: (id: string) => void;
};

type RowProps = Does & {
  challenge: ChallengeSummary;
  isWritten: boolean;
  isLeaving: boolean;
  /** The rows have come to where they are under a pointer that rests. */
  isMovedUnder: () => boolean;
  isHeld: boolean;
};

function Row({ challenge, isWritten, isLeaving, isMovedUnder, isHeld, ...on }: RowProps): ReactNode {
  const { id, title, difficulty, brief, own, going } = challenge;
  const about = firstSentence(brief);
  const of = <span className="unseen">{title}</span>;
  return (
    // The one that Claude has just written gets the focus. It is no button: the next key that the learner types would press it.
    <li className="row" id={`question-${id}`} tabIndex={isWritten ? -1 : undefined}>
      <span className="title" title={title}>
        {title}
      </span>
      <small className="level">{LEVELS[difficulty]}</small>
      <span className="brief" title={about}>
        {about}
      </span>
      <span className="acts">
        {hasLesson(id) && (
          <button type="button" className="btn" onClick={() => on.onLearn(id)}>
            Learn {of}
          </button>
        )}
        {going ? (
          <>
            <small className="stage">{going.finished ? "Finished" : `Stage ${going.stage}`}</small>
            <button type="button" className="btn" onClick={() => on.onOpen(going.board_id)}>
              {going.finished ? "Open" : "Continue"} {of}
            </button>
            <button type="button" className="btn quiet" title={'Starts a second attempt. The first stays in "Your boards".'} onClick={() => on.onStart(id)}>
              Start again {of}
            </button>
          </>
        ) : (
          <button type="button" className="btn" onClick={() => on.onStart(id)}>
            Start {of}
          </button>
        )}
        {own && (
          // A row comes and goes, and "Remove" of another one lies where "Write it" or "Remove" was. The plan has paid for that
          // question: a press there by a pointer that has not moved is not for it, and does not even ask. A press by a key counts 0.
          <span className="remove" data-held={isHeld || undefined} onClickCapture={(e) => e.detail > 0 && isMovedUnder() && e.stopPropagation()}>
            <ConfirmButton
              className="btn quiet"
              confirm={
                <>
                  {isLeaving ? "Removing..." : "Click again to remove it"}
                  <span className="unseen">: {title}</span>
                </>
              }
              onConfirm={() => on.onRemove(id)}
            >
              {isLeaving ? "Removing..." : "Remove"} {of}
            </ConfirmButton>
          </span>
        )}
      </span>
    </li>
  );
}

/** Whether some of it is to be seen. */
function isInView(of: HTMLElement): boolean {
  const { top, bottom } = of.getBoundingClientRect();
  return bottom > 0 && top < window.innerHeight;
}

type Props = Does & {
  /** Null until they are read. */
  list: ChallengeSummary[] | null;
  /** The box for the learner's own: Home sends the keyboard's focus there when one of them goes away. */
  box: RefObject<HTMLTextAreaElement | null>;
  /** Those that are being removed. */
  leaving: ReadonlySet<string>;
};

export function Challenges({ list, box, leaving, ...on }: Props): ReactNode {
  const [isAll, setIsAll] = useState(false);
  const written = useSyncExternalStore(writing.watch, () => writing.get().written);
  // One that was written while the learner was on a board is there from the start, and disturbs nobody.
  const known = useRef(written);
  useEffect(() => {
    const row = written === known.current ? null : document.getElementById(`question-${written}`);
    if (!row) return;
    known.current = written;
    // Whoever has gone on to something else meanwhile stays there, and whoever types the next question too.
    const [at, field] = [document.activeElement, box.current];
    const isElsewhere = at !== null && at !== document.body && (at !== field || field.value !== "");
    if (!isElsewhere) row.focus({ preventScroll: !field || !isInView(field) });
  }, [written, list, box]);

  // Which question stands where: one can take the place of another at the same height.
  const mine = useRef<HTMLUListElement>(null);
  const { isMovedUnder, isHeld } = useMovedUnder(() => [...(mine.current?.children ?? [])].map((row) => `${row.id} ${(row as HTMLElement).offsetTop}`).join());

  const own = list?.filter((each) => each.own) ?? [];
  const row = (each: ChallengeSummary) => <Row key={each.id} challenge={each} isWritten={each.id === written} isLeaving={leaving.has(each.id)} isMovedUnder={isMovedUnder} isHeld={isHeld} {...on} />;
  return (
    <>
      {list && <ul className="rows">{list.filter((each) => !each.own).map(row)}</ul>}
      <h2>My challenges</h2>
      {own.length > 0 && <ul className="rows" ref={mine}>{(isAll ? own : own.slice(0, SHOWN)).map(row)}</ul>}
      {own.length > SHOWN && (
        <p className="more">
          <button type="button" className="btn quiet" aria-expanded={isAll} onClick={() => setIsAll(!isAll)}>
            {isAll ? "Show fewer" : `Show all ${own.length}`}
          </button>
        </p>
      )}
      <OwnQuestion box={box} isListed={own.some((each) => each.id === written)} />
    </>
  );
}
