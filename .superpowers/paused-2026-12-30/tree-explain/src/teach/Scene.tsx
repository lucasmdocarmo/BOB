// The small moving picture of a step whose stage has no drawing. All its words are there from the start, and only the look comes little by
// little: whoever has "reduce motion" on, or has the page read out, is told the same.
import type { CSSProperties, ReactNode } from "react";
import type { Scene } from "../api/types.ts";
import "./teach.css";

type Is<K extends Scene["is"]> = Extract<Scene, { is: K }>;
type Thing = Is<"things">["things"][number];

/** When something comes, in tenths of a second. */
const comes = (tenths: number): CSSProperties => ({ "--comes": `${tenths / 10}s` }) as CSSProperties;

const Card = ({ name, fields }: Thing): ReactNode => (
  <div className="thing">
    <b>{name}</b>
    {fields.length > 0 && (
      <ul>
        {fields.map((field, n) => (
          <li key={n}>{field}</li>
        ))}
      </ul>
    )}
  </div>
);
const End = ({ children }: { children: string }): ReactNode => <b className="end">{children}</b>;
/** An arrow that is drawn as it is told, with a dot at its head. `isBack`: from right to left. */
const Lane = ({ words, isBack = false, after }: { words: string; isBack?: boolean; after: number }): ReactNode => (
  <div className={isBack ? "lane back" : "lane"} style={comes(after)}>
    {words && <span className="words">{words}</span>}
    <span className="arrow" aria-hidden="true">
      <i />
    </span>
  </div>
);

function Things({ things, link }: Is<"things">): ReactNode {
  if (!link) return <div className="others">{things.map((thing, n) => <Card key={n} {...thing} />)}</div>;
  // A link can name a thing that has no card.
  const cardOf = (name: string): Thing => things.find((thing) => thing.name === name) ?? { name, fields: [] };
  const others = things.filter(({ name }) => name !== link.from && name !== link.to);
  return (
    <>
      <div className="joined">
        <Card {...cardOf(link.from)} />
        <Lane words={link.words} after={4} />
        <Card {...cardOf(link.to)} />
      </div>
      {others.length > 0 && <div className="others">{others.map((thing, n) => <Card key={n} {...thing} />)}</div>}
    </>
  );
}

const Call = ({ from, to, asks, gets }: Is<"call">): ReactNode => (
  <div className="joined">
    <End>{from}</End>
    <div className="lanes">
      <Lane words={asks} after={4} />
      {gets && <Lane words={gets} isBack after={22} />}
    </div>
    <End>{to}</End>
  </div>
);

/** `before` has what went over in the steps before this one. */
const Flow = ({ from, to, words, before }: Is<"flow"> & { before: readonly Is<"flow">[] }): ReactNode => (
  <>
    {before.length > 0 && (
      <ol className="before">
        {before.map((each, n) => (
          <li key={n}>
            {each.from} to {each.to}
            {each.words && `: ${each.words}`}
          </li>
        ))}
      </ol>
    )}
    <div className="joined">
      <span className="number" aria-hidden="true">{before.length + 1}</span>
      <End>{from}</End>
      <Lane words={words} after={4} />
      <End>{to}</End>
    </div>
  </>
);

const Lines = ({ lines }: Is<"lines">): ReactNode => (
  <ol className="lines">
    {lines.map((line, n) => (
      <li key={n} style={comes(3 + 9 * n)}>
        {line}
      </li>
    ))}
  </ol>
);

export function SceneOf({ scene, before }: { scene: Scene; before: readonly Is<"flow">[] }): ReactNode {
  return (
    <div className="scene" data-scene={scene.is}>
      {scene.is === "things" ? <Things {...scene} /> : scene.is === "call" ? <Call {...scene} /> : scene.is === "flow" ? <Flow {...scene} before={before} /> : <Lines {...scene} />}
    </div>
  );
}
