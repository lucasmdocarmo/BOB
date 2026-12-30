import type { ReactNode } from "react";
import { ToClaude } from "../challenge/StageBar.tsx";

/** A way on that stands under the buttons of a stage as a small link: they offer what most learners want next. */
export const Way = ({ children, onPress }: { children: string; onPress: () => void }): ReactNode => (
  <p className="way">
    <ToClaude className="link" isOn onPress={onPress}>
      {children}
    </ToClaude>
  </p>
);
