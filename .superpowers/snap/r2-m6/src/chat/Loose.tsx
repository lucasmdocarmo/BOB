// What stands under a solution that is on the board while a piece there has no arrow, and the one press that asks for the missing ones.
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Bob } from "../canvas/bob.ts";
import { designOf } from "../canvas/designOf.ts";
import { JOIN, joinWords, looseIn, looseWords } from "../challenge/loose.ts";
import { ToClaude } from "../challenge/StageBar.tsx";
import { printOfAll } from "../challenge/state.ts";
import type { Chat } from "./asking.ts";
import { joinedIn, watchChecks } from "./checks.ts";
import { ANSWERED } from "./words.ts";

/** The drawing is worked out at most so often, in ms. */
const EVERY = 300;

type On = { names: readonly string[]; /** Of the drawing. */ print: string };
/** No names when the drawing cannot be put into words. */
function on(bob: Bob): On {
  const design = designOf(bob);
  return design ? { names: looseIn(design), print: printOfAll([], design) } : { names: [], print: "" };
}

export function Loose({ bob, chat, onJoin }: { bob: Bob; chat: Pick<Chat, "get">; onJoin: (names: readonly string[]) => void }): ReactNode {
  const [{ names, print }, setNow] = useState(() => on(bob));
  useEffect(() => {
    let at: number | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const look = () => {
      timer = null;
      if (bob.version() === at) return;
      at = bob.version();
      setNow(on(bob));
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
  /** This goes while an answer comes or waits, and is a new one after it, so the chat need not be watched. */
  const isAsked = (now: On) => joinedIn(chat.get().messages, joinWords(now.names), now.print) !== null;
  const isThere = useSyncExternalStore(watchChecks, () => isAsked({ names, print }));
  if (names.length === 0) return null;
  return (
    <>
      <p>{looseWords(names)}</p>
      {isThere ? (
        <p className="soft">{ANSWERED}</p>
      ) : (
        <div className="acts">
          <ToClaude
            isOn
            onPress={() => {
              // As the board is now: the last arrow can have come a moment ago.
              const now = on(bob);
              if (now.names.length > 0 && !isAsked(now)) onJoin(now.names);
            }}
          >
            {JOIN}
          </ToClaude>
        </div>
      )}
    </>
  );
}
