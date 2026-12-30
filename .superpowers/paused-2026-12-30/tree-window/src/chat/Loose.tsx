// What stands under a solution that is on the board while a piece there has no arrow, and the one press that asks for the missing ones.
import { useEffect, useState, type ReactNode } from "react";
import type { Bob } from "../canvas/bob.ts";
import { JOIN, looseIn, looseWords } from "../challenge/loose.ts";
import { ToClaude } from "../challenge/StageBar.tsx";

/** The drawing is worked out at most so often, in ms. */
const EVERY = 300;

/** None when the drawing cannot be put into words: that may not take the chat away. */
function namesOn(bob: Bob): string[] {
  try {
    return looseIn(bob.design());
  } catch (e) {
    console.warn("BOB could not look for pieces without an arrow.", e);
    return [];
  }
}

export function Loose({ bob, onJoin }: { bob: Bob; onJoin: (names: readonly string[]) => void }): ReactNode {
  const [words, setWords] = useState(() => looseWords(namesOn(bob)));
  useEffect(() => {
    let at: number | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const look = () => {
      timer = null;
      if (bob.version() === at) return;
      at = bob.version();
      setWords(looseWords(namesOn(bob)));
    };
    look();
    const stop = bob.watchDrawing(() => {
      if (bob.version() !== at) timer ??= setTimeout(look, EVERY);
    });
    return () => {
      stop();
      if (timer) clearTimeout(timer);
    };
  }, [bob]);
  if (!words) return null;
  return (
    <>
      <p>{words}</p>
      <div className="acts">
        <ToClaude
          isOn
          onPress={() => {
            // As the board is now: the last arrow can have come a moment ago.
            const names = namesOn(bob);
            if (names.length > 0) onJoin(names);
          }}
        >
          {JOIN}
        </ToClaude>
      </div>
    </>
  );
}
