// A part of a chapter in words, beside the drawing.
import type { ReactNode } from "react";
import { CardOf } from "./Card.tsx";
import { drawnBy, stepBy, type Goes } from "./going.ts";
import { HardOf, type Chosen } from "./Hard.tsx";
import { needsAt, type Lesson, type Part, type Sketch } from "./lesson.ts";
import { PracticeOf } from "./Practice.tsx";
import { List, PathOf, Says, Stops, SumOf } from "./words.tsx";

type Props = { lesson: Lesson; part: Part; going: Goes; chosen: Chosen; onChoose: (chosen: Chosen) => void; onShow: (sketch: Sketch) => void };

/** The needs, and which are met by now. `isLong` names the step that met each. */
export function Needs({ lesson, step, isLong = false }: { lesson: Lesson; step: string | undefined; isLong?: boolean }): ReactNode {
  const met = step === undefined ? new Set<string>() : needsAt(lesson, step);
  return (
    <ul className="needs">
      {lesson.needs.map(({ id, says }) => (
        <li key={id} data-met={met.has(id) || undefined}>
          <svg viewBox="0 0 12 12" aria-hidden="true">
            {met.has(id) ? <path d="M2.5 6.5 5 9l4.5-6" /> : <circle cx="6" cy="6" r="3.2" />}
          </svg>
          <span>
            {says}
            {met.has(id) && isLong && <span className="soft"> Met in "{stepBy(lesson, id)?.title}".</span>}
            <span className="unseen">{met.has(id) ? " (met)" : " (not met yet)"}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function PartOf({ lesson, part, going, chosen, onChoose, onShow }: Props): ReactNode {
  const cards = (ids: readonly string[]) => lesson.cards.filter(({ id }) => ids.includes(id)).map((card) => <CardOf key={card.id} card={card} onShow={onShow} />);
  const { at, seen } = going.get();
  switch (part.is) {
    case "words":
      return (
        <>
          <h2 tabIndex={-1}>{part.title}</h2>
          {part.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </>
      );
    case "sum":
      return (
        <>
          <h2 tabIndex={-1} className="unseen">
            A sum
          </h2>
          <SumOf sum={part.sum} />
        </>
      );
    case "card":
      return (
        <>
          <h2 tabIndex={-1}>A choice to make</h2>
          {cards([part.card])}
        </>
      );
    case "calls":
      return (
        <>
          <h2 tabIndex={-1}>The calls</h2>
          <dl className="calls">
            {part.lines.map(({ call, says }) => (
              <div key={call}>
                <dt>{call}</dt>
                <dd>{says}</dd>
              </div>
            ))}
          </dl>
        </>
      );
    case "needs":
      return (
        <>
          <h2 tabIndex={-1}>What it has to do</h2>
          <Needs lesson={lesson} step={drawnBy(lesson, at, seen)?.id} isLong />
        </>
      );
    case "flow":
      return (
        <>
          <h2 tabIndex={-1}>{part.title}</h2>
          <Stops path={part.path} />
        </>
      );
    case "step": {
      const { title, isNew, why, breaks, path, cards: own } = part.step;
      return (
        <>
          <h2 tabIndex={-1}>{title}</h2>
          <Says title="New">{isNew}</Says>
          <Says title="Why">{why}</Says>
          <PathOf path={path} />
          {cards(own)}
          <Says title="Where it breaks">{breaks}</Says>
        </>
      );
    }
    case "hard":
      return (
        <>
          <HardOf key={part.hard.id} hard={part.hard} going={going} chosen={chosen} onChoose={onChoose} />
          {seen.includes(part.hard.id) && cards(part.hard.step.cards)}
        </>
      );
    case "levels":
      return (
        <>
          <h2 tabIndex={-1}>What each would say</h2>
          {([["A middle engineer", part.middle], ["A senior engineer", part.senior], ["A leading engineer", part.leading]] as const).map(([who, lines]) => (
            <Says key={who} title={who}>
              <List lines={lines} />
            </Says>
          ))}
        </>
      );
    case "practice":
      return <PracticeOf part={part} lesson={lesson} going={going.get()} />;
  }
}
