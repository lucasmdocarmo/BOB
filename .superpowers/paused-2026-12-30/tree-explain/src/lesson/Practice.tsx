// The end of a lesson: what the learner guessed beside what is strong, what to say, and sums to work out alone.
import type { ReactNode } from "react";
import type { Going } from "./going.ts";
import { hardsOf, type Lesson, type Part } from "./lesson.ts";
import { List, Says, SumOf } from "./words.tsx";

export function PracticeOf({ part: { sayings, sums }, lesson, going: { guesses, seen } }: { part: Extract<Part, { is: "practice" }>; lesson: Lesson; going: Going }): ReactNode {
  const hards = hardsOf(lesson);
  // What is strong in a part that the learner has not come to would give it away.
  const missing = hards.filter(({ id }) => !seen.includes(id));
  return (
    <>
      <h2 tabIndex={-1}>Now you</h2>
      {hards
        .filter(({ id }) => seen.includes(id))
        .map(({ id, title, ways }) => (
          <section key={id} className="beside">
            <h3>{title}</h3>
            <p>
              <b>You said</b> {guesses[id] ?? "Nothing: you went on without a guess."}
            </p>
            {ways
              .filter(({ mark }) => mark === "strong")
              .map(({ id: way, name, how }) => (
                <p key={way}>
                  <b>Strong</b> {name}. {how}
                </p>
              ))}
          </section>
        ))}
      {missing.length > 0 ? (
        <p className="missing">
          What to say in an interview shows once you have been through each hard part. Still missing: {missing.map(({ title }) => `"${title}"`).join(", ")}.
        </p>
      ) : (
        <Says title="To say">
          <List lines={sayings} />
        </Says>
      )}
      <h3>Work it out</h3>
      {sums.map(({ asks, sum }) => (
        <details key={asks} className="work-out">
          <summary>{asks}</summary>
          <SumOf sum={sum} />
        </details>
      ))}
    </>
  );
}
