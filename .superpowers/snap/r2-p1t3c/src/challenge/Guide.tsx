// The marking guide of a question: what a good answer covers. It stays in Rust until the learner asks for it in the last stage.
import { useState, type ReactNode } from "react";
import { call, errorText } from "../api/tauri.ts";
import type { Guide } from "../api/types.ts";

/** The stage whose name says that it is about the deep dives. */
const DIVES = 8;

/** The guide while the learner wants to see it, why it could not be read, and what its button does. */
export function useGuide(board_id: string): { guide: Guide | null; why: string; toggle: () => void } {
  const [guide, setGuide] = useState<Guide | null>(null);
  const [why, setWhy] = useState("");
  const toggle = () => {
    setWhy("");
    if (guide) return setGuide(null);
    call("marking_guide", { board_id }).then(setGuide, (e: unknown) => setWhy(errorText(e)));
  };
  return { guide, why, toggle };
}

const Points = ({ points }: { points: readonly string[] }): ReactNode => (
  <ul>
    {points.map((point, i) => (
      <li key={i}>{point}</li>
    ))}
  </ul>
);

/** What the guide says of one stage. */
export function GuideOf({ guide, stage }: { guide: Guide; stage: number }): ReactNode {
  const its = guide.stages[stage - 1];
  if (!its) return null;
  return (
    <div className="guide">
      <h3>What a good answer covers</h3>
      <Points points={its.covers} />
      {stage === DIVES &&
        guide.deep_dives.map(({ title, covers }) => (
          <div key={title}>
            <h4>{title}</h4>
            <Points points={covers} />
          </div>
        ))}
      {/* A question of the learner's own may have none. */}
      {its.mistakes.length > 0 && (
        <>
          <h3>Common mistakes</h3>
          <Points points={its.mistakes} />
        </>
      )}
    </div>
  );
}
