import type { ReactNode } from "react";
import { ToClaude } from "../challenge/StageBar.tsx";

/** A way on that stands under an answer as a small link: the buttons of the stage offer what most learners want next. */
export const Way = ({ children, onPress }: { children: string; onPress: () => void }): ReactNode => (
  <p className="way">
    <ToClaude className="link" isOn onPress={onPress}>
      {children}
    </ToClaude>
  </p>
);

/** Under a solution that the learner has. */
export const AnotherWay = ({ onPress }: { onPress: () => void }): ReactNode => <Way onPress={onPress}>Show another way</Way>;
