// The lesson of a question over the board of an attempt at it. The board stays there below, with all that goes on in it.
import { Suspense, lazy, useEffect, type ComponentProps, type ReactNode } from "react";
import { holdKeys } from "./keys.ts";

const LessonScreen = lazy(() => import("./Lesson.tsx").then(({ LessonScreen: each }) => ({ default: each })));

/** `isAway` hides it while the board asks something. Where the learner is in it stays. */
export function OverBoard({ isAway, ...lesson }: Omit<ComponentProps<typeof LessonScreen>, "back"> & { isAway: boolean }): ReactNode {
  useEffect(() => (isAway ? undefined : holdKeys()), [isAway]);
  return (
    <div className="over-board" hidden={isAway}>
      <Suspense fallback={null}>
        <LessonScreen {...lesson} back="Back to my drawing" />
      </Suspense>
    </div>
  );
}
