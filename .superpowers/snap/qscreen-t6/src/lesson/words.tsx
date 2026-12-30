// The small pieces of text that the parts of a lesson share.
import type { ReactNode } from "react";
import type { Sum, Told } from "./lesson.ts";
import { writtenWork } from "./sums.ts";

/** A heading and what it says, such as "Why". */
export const Says = ({ title, children }: { title: string; children: ReactNode }): ReactNode => (
  <section className="says">
    <h3>{title}</h3>
    {typeof children === "string" ? <p>{children}</p> : children}
  </section>
);
export const List = ({ lines }: { lines: readonly string[] }): ReactNode => (
  <ul>
    {lines.map((line) => (
      <li key={line}>{line}</li>
    ))}
  </ul>
);

export const SumOf = ({ sum: { title, lines, settles } }: { sum: Sum }): ReactNode => (
  <section className="sum">
    <h3>{title}</h3>
    <dl>
      {lines.map(({ says, work, is, unit }) => (
        <div key={says}>
          <dt>{says}</dt>
          <dd>
            {writtenWork({ work, is, unit })}
          </dd>
        </div>
      ))}
    </dl>
    <p className="settles">{settles}</p>
  </section>
);

/** The stops of a way. The numbers are those on the arrows. */
export const Stops = ({ path }: { path: readonly Told[] }): ReactNode => (
  <ol className="path">
    {path.map(({ says }, n) => (
      <li key={n}>{says}</li>
    ))}
  </ol>
);
/** The way of one request. */
export const PathOf = ({ path }: { path: readonly Told[] }): ReactNode =>
  path.length > 0 && (
    <Says title="One request on its way">
      <Stops path={path} />
    </Says>
  );
