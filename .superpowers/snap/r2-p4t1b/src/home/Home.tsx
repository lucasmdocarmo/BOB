import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { call, errorText } from "../api/tauri.ts";
import type { BoardSummary, ChallengeSummary } from "../api/types.ts";
import { openSettings } from "../settings/store.ts";
import { Challenges } from "./Challenges.tsx";
import { attemptLine } from "./challengeWords.ts";
import { IconPacks } from "./IconPacks.tsx";
import { writing } from "./OwnQuestion.tsx";
import { TrashList } from "./TrashList.tsx";
import { whenText } from "./when.ts";

type RenameProps = { title: string; onDone: (title: string | null, byKey: boolean) => void };

/** A name while it is being changed, here and in a board's bar. It ends once: with the new name, or with null when given up. */
export function RenameField({ title, onDone }: RenameProps) {
  // Enter and Escape take the field away, and a field that goes away can still lose its focus: only the first counts.
  const ended = useRef(false);
  const end = (value: string | null, byKey: boolean) => {
    if (ended.current) return;
    ended.current = true;
    onDone(value, byKey);
  };
  return (
    <input
      className="field rename"
      aria-label="Name"
      autoFocus
      defaultValue={title}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={(e) => end(e.currentTarget.value, false)}
      onKeyDown={(e) => {
        // Enter also ends a word being composed (Japanese, accents): that Enter is not for the name. WebKit has ended
        // the composing by then, and marks the key with the code 229 instead.
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
        if (e.key === "Enter") {
          // Or the rest of the same press goes to whatever has the focus next: the button beside the name, which
          // takes Enter as a click and opens this field again.
          e.preventDefault();
          end(e.currentTarget.value, true);
        }
        if (e.key === "Escape") {
          e.preventDefault(); // or macOS leaves full screen
          end(null, true);
        }
      }}
    />
  );
}

type Props = { onOpen: (id: string) => void; onLearn: (question: string) => void };

export function Home({ onOpen, onLearn }: Props) {
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const [trash, setTrash] = useState<BoardSummary[]>([]);
  const [error, setError] = useState("");
  const [questions, setQuestions] = useState<ChallengeSummary[] | null>(null);
  // Why the questions could not be read, and why the last thing asked of one did not work.
  const [unread, setUnread] = useState("");
  const [refused, setRefused] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  // Only the newest reading of the lists is shown: an older answer can arrive after a newer one.
  const asked = useRef(0);
  // Changes go to the library one after the other, in the order they were asked for.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  // Boards and questions with a change on its way that takes their row away, and a board that is being made, by "New board" or by
  // "Start": a second click does nothing.
  const leaving = useRef(new Set<string>());
  const [shownLeaving, setShownLeaving] = useState<ReadonlySet<string>>(new Set());
  const adding = useRef(false);
  const isHere = useRef(false);
  const renameButtons = useRef(new Map<string, HTMLButtonElement>());
  const focusAfterRename = useRef<string | null>(null);
  const trashToggle = useRef<HTMLButtonElement>(null);
  const wish = useRef<HTMLTextAreaElement>(null);

  const load = useCallback(async () => {
    const mine = ++asked.current;
    const boards = async () => [await call("boards"), await call("trashed_boards")] as const;
    // Shown at once, so that nothing moves; but what cannot be read of one leaves the other.
    const [ofBoards, ofQuestions] = await Promise.allSettled([boards(), call("challenges")]);
    if (mine !== asked.current) return;
    if (ofBoards.status === "fulfilled") {
      setBoards(ofBoards.value[0]);
      setTrash(ofBoards.value[1]);
    } else setError(errorText(ofBoards.reason));
    if (ofQuestions.status === "fulfilled") setQuestions(ofQuestions.value);
    setUnread(ofQuestions.status === "fulfilled" ? "" : errorText(ofQuestions.reason));
  }, []);
  // Once more when Claude has written a question.
  const written = useSyncExternalStore(writing.watch, () => writing.get().written);
  useEffect(() => void load(), [load, written]);
  useEffect(() => {
    isHere.current = true;
    return () => void (isHere.current = false);
  }, []);

  useEffect(() => {
    if (renaming !== null || focusAfterRename.current === null) return;
    renameButtons.current.get(focusAfterRename.current)?.focus();
    focusAfterRename.current = null;
  }, [renaming]);

  /** Makes one change, then reads the lists again, so that the order and the count are the library's. */
  const run = (work: () => Promise<unknown>, say = setError): Promise<boolean> => {
    const done = queue.current.then(async () => {
      let ok = true;
      try {
        await work();
        say("");
      } catch (e) {
        ok = false;
        say(errorText(e));
      }
      await load();
      return ok;
    });
    queue.current = done;
    return done;
  };

  /** What was pressed goes away with a change that works, and the keyboard's focus moves on: to the Trash, or to `next`. */
  const thenFocus = async (change: Promise<boolean>, next: () => HTMLElement | null = () => trashToggle.current) => {
    const pressed = document.activeElement;
    const from = pressed?.closest(".row") ?? pressed;
    if (!(await change)) return;
    // Whoever has it somewhere else by now stays there: they may be typing a name.
    const at = document.activeElement;
    if (!at || at === document.body || (from !== document.body && from?.contains(at))) next()?.focus();
  };

  /** A change that takes a row away. */
  const move = async (id: string, work: () => Promise<unknown>, say = setError, next?: () => HTMLElement | null) => {
    if (leaving.current.has(id)) return;
    const show = () => setShownLeaving(new Set(leaving.current));
    leaving.current.add(id);
    show();
    const change = run(work, say).finally(() => {
      leaving.current.delete(id);
      show();
    });
    await thenFocus(change, next);
  };

  /** Makes a board, and opens it, unless another was opened meanwhile. Then it stands in the list the next time. */
  const add = async (work: () => Promise<BoardSummary>, say = setError) => {
    if (adding.current) return;
    adding.current = true;
    try {
      const board = await work();
      if (isHere.current) onOpen(board.id);
    } catch (e) {
      say(errorText(e));
      adding.current = false;
    }
  };

  const endRename = (board: BoardSummary, title: string | null, byKey: boolean) => {
    if (byKey) focusAfterRename.current = board.id;
    setRenaming(null);
    // An empty name, and the name it has already, change nothing. Any other name is for the library to judge.
    if (title === null || !title.trim() || title.trim() === board.title) return;
    void run(() => call("rename_board", { id: board.id, title }));
  };

  // Until both lists are read, or are known not to be, there is nothing that would have to move for them.
  const isRead = questions !== null || unread !== "";
  return (
    <main className="home">
      <section className="challenges">
        <div className="head">
          <h1>Challenges</h1>
          <button type="button" className="btn" onClick={() => openSettings()}>
            Settings
          </button>
        </div>
        {[...new Set([unread, refused])].filter(Boolean).map((why) => (
          <p className="error" role="alert" key={why}>
            {why}
          </p>
        ))}
        {isRead && (
          <Challenges
            list={questions}
            box={wish}
            leaving={shownLeaving}
            onOpen={onOpen}
            onLearn={onLearn}
            onStart={(id) => void add(() => call("start_challenge", { id }), setRefused)}
            onRemove={(id) => void move(id, () => call("remove_challenge", { id }), setRefused, () => wish.current)}
          />
        )}
      </section>
      <section className="boards" hidden={!isRead}>
        <div className="head">
          <h1>Your boards</h1>
          <button type="button" className="btn main" onClick={() => void add(() => call("add_board", { title: "Untitled board" }))}>
            New board
          </button>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {boards?.length === 0 && <p className="soft">Nothing here yet. Make your first board.</p>}
        {boards && boards.length > 0 && (
          <ul className="rows">
            {boards.map((b) => (
              <li className="row" key={b.id}>
                {renaming === b.id ? (
                  <RenameField title={b.title} onDone={(title, byKey) => endRename(b, title, byKey)} />
                ) : (
                  // Not by the second half of a double click on what stood here before, such as "Done, start" above.
                  <button type="button" className="open" onClick={(e) => e.detail <= 1 && onOpen(b.id)}>
                    {b.title}
                  </button>
                )}
                {b.attempt && (
                  <small className="attempt" title={attemptLine(b)}>
                    {attemptLine(b)}
                  </small>
                )}
                <small>{whenText(b.updated_at, new Date())}</small>
                <span className="acts">
                  <button
                    type="button"
                    className="btn quiet"
                    ref={(button) => {
                      if (button) renameButtons.current.set(b.id, button);
                      else renameButtons.current.delete(b.id);
                    }}
                    onClick={() => setRenaming(b.id)}
                  >
                    Rename
                  </button>
                  <button type="button" className="btn quiet" onClick={() => void move(b.id, () => call("trash_board", { id: b.id }))}>
                    Move to Trash
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
        {boards && (
          <TrashList
            boards={trash}
            toggle={trashToggle}
            onPutBack={(id) => void move(id, () => call("restore_board", { id }))}
            onEmpty={() => void thenFocus(run(() => call("empty_trash")))}
          />
        )}
        {boards && <IconPacks />}
      </section>
    </main>
  );
}
