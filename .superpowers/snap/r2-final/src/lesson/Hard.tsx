// A hard part of a design: a story in which it goes wrong, the learner's own idea, and only then the ways to do it.
import { useRef, useState, type ReactNode } from "react";
import { isComposing } from "../canvas/field.ts";
import { useEscape } from "./escape.ts";
import { shows, type Goes } from "./going.ts";
import type { Hard, Way } from "./lesson.ts";
import { Model } from "./Model.tsx";
import { List, PathOf, Says, SumOf } from "./words.tsx";

export const MARKS: Readonly<Record<Way["mark"], string>> = { weak: "Weak", good: "Good", strong: "Strong" };
/** The drawing of a hard part that shows: a way or a press by its place in the list, or the one that the learner's has become. */
export type Chosen = { is: "way" | "press"; at: number } | { is: "after" };

type Props = { hard: Hard; going: Goes; chosen: Chosen; onChoose: (chosen: Chosen) => void };

/** Longer ones do not fit into the field. */
const LONGEST = 500;

function YourTurn({ hard, going }: Pick<Props, "hard" | "going">): ReactNode {
  const [text, setText] = useState(() => going.draft(hard.id));
  const answer = () => {
    if (!text.trim()) return;
    going.guess(hard.id, text);
    going.show(hard.id);
  };
  return (
    <section className="your-turn">
      <h3>Your turn</h3>
      <p id="your-turn-asks">{hard.yourTurn}</p>
      <textarea
        className="field"
        rows={2}
        maxLength={LONGEST}
        value={text}
        aria-labelledby="your-turn-asks"
        placeholder="One line is enough"
        onChange={(e) => {
          setText(e.target.value);
          going.type(hard.id, e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.shiftKey || e.repeat || isComposing(e)) return;
          e.preventDefault();
          answer();
        }}
      />
      <div className="acts">
        <button type="button" className="btn main" disabled={!text.trim()} onClick={answer}>
          Show me the ways
        </button>
        <button type="button" className="btn" onClick={() => going.show(hard.id)}>
          Go on without
        </button>
      </div>
    </section>
  );
}

function PressOf({ press: { button, asks, works, fails }, isOpen, onOpen }: { press: Hard["presses"][number]; isOpen: boolean; onOpen: () => void }): ReactNode {
  const [isAsked, setIsAsked] = useState(false);
  const [isShown, setIsShown] = useState(false);
  const isAsking = isAsked && !isShown;
  const own = useRef<HTMLButtonElement>(null);
  useEscape(isAsking, () => {
    own.current?.focus({ preventScroll: true });
    setIsAsked(false);
  });
  return (
    <section className="press">
      <button
        ref={own}
        type="button"
        className="btn"
        aria-expanded={isAsked}
        onClick={() => {
          setIsAsked(true);
          if (isShown) onOpen();
        }}
      >
        {button}
      </button>
      {isAsked && <p>{asks}</p>}
      {isAsking && (
        <button
          type="button"
          className="btn main"
          onClick={() => {
            setIsShown(true);
            onOpen();
          }}
        >
          Show me
        </button>
      )}
      {isShown && (
        <div data-open={isOpen || undefined}>
          <h4>Still works</h4>
          <List lines={works} />
          <h4>Does not</h4>
          <List lines={fails} />
        </div>
      )}
    </section>
  );
}

/** The buttons above the drawing. */
export const WaysBar = ({ hard: { ways }, chosen, onChoose }: Pick<Props, "hard" | "chosen" | "onChoose">): ReactNode => (
  <div className="ways-bar" role="group" aria-label="What the drawing shows">
    {ways.map(({ id, name, mark }, at) => (
      <button key={id} type="button" aria-pressed={chosen.is === "way" && chosen.at === at} onClick={() => onChoose({ is: "way", at })}>
        {name} <b data-mark={mark}>{MARKS[mark]}</b>
      </button>
    ))}
    <button type="button" aria-pressed={chosen.is === "after"} onClick={() => onChoose({ is: "after" })}>
      Our drawing now
    </button>
  </div>
);

export function HardOf({ hard, going, chosen, onChoose }: Props): ReactNode {
  const { id, title, story, sum, ways, presses, model, theory, heard, remember, again, interview, step } = hard;
  const { guesses } = going.get();
  const may = shows(hard, going.get());
  return (
    <>
      <h2 tabIndex={-1}>{title}</h2>
      {story.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {!may.ways && <YourTurn hard={hard} going={going} />}
      {may.ways && (
        <>
          <Says title="The question was">{hard.yourTurn}</Says>
          {guesses[id] && <Says title="You said">{guesses[id]}</Says>}
          {sum && <SumOf sum={sum} />}
          <h3>The ways</h3>
          {ways.map(({ id: way, name, mark, how, costs, rightWhen }, at) => (
            <section key={way} className="way" data-chosen={(chosen.is === "way" && chosen.at === at) || undefined}>
              <h4>
                <button type="button" onClick={() => onChoose({ is: "way", at })}>
                  {name}
                </button>{" "}
                <b data-mark={mark}>{MARKS[mark]}</b>
              </h4>
              <p>{how}</p>
              <p>
                <b>{mark === "weak" ? "What goes wrong" : "What it costs"}</b> {costs}
              </p>
              <p>
                <b>Right when</b> {rightWhen}
              </p>
            </section>
          ))}
          {model === "two-at-once" && <Model />}
          <Says title="The idea behind it">{theory}</Says>
          {heard && (
            <section className="heard">
              <p>
                <b>One often hears</b> {heard.says}
              </p>
              <p>
                <b>Right is</b> {heard.right}
              </p>
            </section>
          )}
          <Says title="To remember">{remember}</Says>
          <Says title="It comes back in">
            <List lines={again} />
          </Says>
          <Says title="To say">{interview}</Says>
          {presses.length > 0 && <h3>Break it</h3>}
          {presses.map((press, at) => (
            <PressOf key={press.button} press={press} isOpen={chosen.is === "press" && chosen.at === at} onOpen={() => onChoose({ is: "press", at })} />
          ))}
          <section className="after">
            <h3>{step.title}</h3>
            <p>{step.isNew}</p>
            <button type="button" className="btn" onClick={() => onChoose({ is: "after" })}>
              Show it in our drawing
            </button>
            <Says title="Why">{step.why}</Says>
            <PathOf path={step.path} />
            <Says title="Where it breaks next">{step.breaks}</Says>
          </section>
        </>
      )}
    </>
  );
}
