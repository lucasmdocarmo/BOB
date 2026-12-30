// What Claude proposes with an answer: a card under it, which goes with the marks on the board. Neither the drawing nor the document
// changes before "Apply".
import { useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import type { ChatMessage, Proposal } from "../api/types.ts";
import type { Bob, Proposed as Marked } from "../canvas/bob.ts";
import { marksAt } from "../pieces/proposed.ts";
import type { ToBoard } from "./Answer.tsx";
import type { Chat } from "./asking.ts";
import { changesIn, leftOut, numberOf, type Line } from "./changes.ts";
import { isForBoard as hasMarks, offered, type Card, type Row } from "./picked.ts";
import { keepFit, keepMisfit } from "./checks.ts";
import { Loose } from "./Loose.tsx";
import type { Settled } from "./talk.ts";
import { GO_ON, proposedWords, settledWords, tickedWords, untickedWords } from "./words.ts";

type With = {
  chat: Chat;
  /** Null while there is no canvas. */
  bob: Bob | null;
  /** Its changes are marked on the board, or will be as soon as there is a canvas. */
  isShown: boolean;
  /** The learner goes on from it: its stage is the open one, nothing was said after it, and nothing is being asked. */
  canGoOn: boolean;
  /** Asks for the connections of these pieces. Null but under the newest solution of the open stage that is on the board, where that is drawn. */
  onJoin: ((names: readonly string[]) => void) | null;
  /** Asks why Claude proposes this, or goes to the answer that is there. Null but on the newest proposal of a stage, or of a board of its own. */
  onExplain: ((message: ChatMessage) => void) | null;
  /** Goes through the stage of this solution step by step. The button gets the focus back. Null but under the newest solution of a stage that is on the board. */
  onTeach: ((stage: number, from: HTMLElement) => void) | null;
  /** The board is being left, or another drawing is on its way to the canvas: nothing is applied to this one any more. */
  isBusy: boolean;
  /** Gives the focus to the chat's box. */
  toBox: () => void;
  toBoard: ToBoard;
  /** Adds lines to the learner's answer to a stage. Null while there is no document that can be written in. */
  onWrite: ((stage: number, lines: readonly string[]) => void) | null;
  /** Notes what became of the proposal of a message, and gives the focus to the box too: the buttons here go with the press on them. */
  onSettle: (id: string, state: Settled) => void;
};

/** The list, or none when the drawing cannot be put into words: that may not take the chat away. The marks still show the changes. */
function told({ steps, marks }: Marked, bob: Bob): Line[] {
  try {
    return changesIn(steps, bob.design(), new Set(marks.flatMap((mark) => (mark.do === "remove" && mark.way ? [mark.id] : []))));
  } catch (e) {
    console.warn("The changes that Claude proposes could not be listed.", e);
    return [];
  }
}

/**
 * What the learner has done with each proposal: the places of the changes that are not ticked, and what was applied. It stands here
 * so that it is still there when the chat was hidden meanwhile. The library does not keep it, so a new start forgets it.
 */
type Kept = { off: ReadonlySet<number>; applied: { rows: readonly Row[]; left: number } | null };
const kept = new WeakMap<Proposal, Kept>();
/** The answers, by their ids, whose marks have shown: the canvas goes to them by itself once at the most. */
const seen = new Set<string>();

export function Proposed({ message, ...on }: With & { message: ChatMessage }): ReactNode {
  const { proposal, state, aim } = message;
  if (!proposal) return null;
  const { edits, dropped } = proposal;
  const isOffer = state === "open" && edits.length > 0;
  const applied = state === "applied" ? kept.get(proposal)?.applied : null;
  return (
    <div className="proposed">
      <p>{proposedWords(numberOf(proposal))}</p>
      {isOffer && <Offer message={message} proposal={proposal} {...on} />}
      {state === "open" && !isOffer && <Left why={leftOut({ dropped, gone: 0, left: 0 })} />}
      {applied && applied.rows.length > 0 && (
        <ul>
          {applied.rows.map((row) => (
            <li key={row.places[0]}>
              <Words of={row} />
              <Reasons of={row} />
            </li>
          ))}
        </ul>
      )}
      {state !== null && state !== "open" && <p className="soft">{settledWords(state)}</p>}
      {applied && applied.left > 0 && <p className="soft">{untickedWords(applied.left)}</p>}
      {state === "applied" && aim === "solve" && on.canGoOn && <p>{GO_ON}</p>}
      {state === "applied" && (on.onExplain || on.onTeach) && (
        <p className="acts">
          <Explain message={message} {...on} />
          {on.onTeach && message.stage !== null && (
            <button type="button" className="btn" onClick={(e) => e.detail <= 1 && on.onTeach!(message.stage!, e.currentTarget)}>
              Teach Me
            </button>
          )}
        </p>
      )}
      {on.onJoin && on.bob && <Loose bob={on.bob} chat={on.chat} onJoin={on.onJoin} />}
    </div>
  );
}

/** It asks and tells only: nothing is applied by it, and nothing discarded. */
const Explain = ({ message, bob, onExplain }: Pick<With, "bob" | "onExplain"> & { message: ChatMessage }): ReactNode =>
  onExplain && (
    <button type="button" className="btn" aria-disabled={!bob} onClick={(e) => e.detail <= 1 && bob && onExplain(message)}>
      Explain
    </button>
  );

/** What is left out, with a line for each reason. */
const Left = ({ why }: { why: readonly string[] }): ReactNode => why.map((words) => <p key={words}>{words}</p>);

const Words = ({ of: { words } }: { of: Row }): ReactNode =>
  words.map((each, n) => (
    <span key={n} className="does">
      {each}
    </span>
  ));

/** What else there is to know of a change, and why Claude proposes it. */
const Reasons = ({ of: { notes, why } }: { of: Row }): ReactNode =>
  [...notes, ...why].map((each, n) => (
    <span key={n} className="soft">
      {each}
    </span>
  ));

/** What the learner is on: with the pointer, and with the keys. */
type By = "pointer" | "keys";

/**
 * One line with its tick. `onPoint` hears when the learner comes to it, and when they go. `onGo` goes to its mark, by a press on the words
 * and by Return on the tick. It is null for a line that has none: a press on its words ticks it then, like one on the tick.
 */
function Tick({ row, onTick, onPoint, onGo }: { row: Row; onTick: () => void; onPoint: (by: By, isOn: boolean) => void; onGo: (() => void) | null }): ReactNode {
  const about = useId();
  const hasMore = row.needs !== "" || row.notes.length + row.why.length > 0;
  return (
    <li className={row.isTicked ? "" : "off"} onMouseEnter={() => onPoint("pointer", true)} onMouseLeave={() => onPoint("pointer", false)} onFocus={() => onPoint("keys", true)} onBlur={() => onPoint("keys", false)}>
      <label>
        {/* One that cannot be ticked is not disabled: whoever comes to it with the keys has to hear why. */}
        <input type="checkbox" checked={row.isTicked} aria-disabled={row.needs !== "" || undefined} aria-describedby={hasMore ? about : undefined} onChange={() => row.needs === "" && onTick()} aria-keyshortcuts={onGo ? "Enter" : undefined} onKeyDown={(e) => e.key === "Enter" && !e.repeat && onGo?.()} />
        <span
          className={onGo ? "goes" : undefined}
          title={onGo ? "Show it on the board" : undefined}
          onClick={(e) => {
            if (!onGo) return;
            // Or the label ticks it.
            e.preventDefault();
            if (e.detail <= 1) onGo();
          }}
        >
          <Words of={row} />
        </span>
      </label>
      {hasMore && (
        <div id={about}>
          {row.needs && <span className="needs">{row.needs}</span>}
          <Reasons of={row} />
        </div>
      )}
    </li>
  );
}

/** One that the learner can still say yes or no to. */
function Offer({ message, proposal, chat, bob, isShown, isBusy, toBox, toBoard, onExplain, onWrite, onSettle }: With & { message: ChatMessage; proposal: Proposal }): ReactNode {
  const { id, parts, stage, aim } = message;
  /** The stage that this is a solution of: its comments take the place of those of the one before. */
  const solves = aim === "solve" && stage !== null ? stage : undefined;
  /** One with nothing for the board has no marks, which the learner would have to see first. */
  const isForBoard = hasMarks(proposal);
  const isListed = isShown || !isForBoard;
  /** The learner has asked for the marks, and goes where they are once they are there. */
  const isCalled = useRef(false);
  /** The line that the learner is on with each, by the places of its changes. */
  const pointed = useRef<Partial<Record<By, readonly number[]>>>({});
  const [off, setOff] = useState<ReadonlySet<number>>(() => kept.get(proposal)?.off ?? new Set());
  /** What is marked, in words. Null while that is not worked out, as without a canvas. */
  const [worked, setWorked] = useState<Omit<Card, "left"> | null>(null);
  /** What the card says as the board is now, for what is ticked. */
  const cardOn = (on: Bob) => offered(proposal, stage, off, (some) => on.wouldBe({ proposal: some, parts }), (of) => told(of, on));
  // These two before the screen is drawn, so that it never shows a list without its marks. The first ends what shows, and the
  // second only changes it: with each tick the marks and the list stay, and nothing flashes.
  useLayoutEffect(() => {
    if (!bob || !isListed) return;
    // On an empty board there is nothing that the learner could be looking at, and most of a first design would be out of view. But
    // the canvas does not move under a pointer that has hold of it.
    if (isForBoard && !seen.has(id) && bob.isEmpty() && !bob.isHeld()) isCalled.current = true;
    if (isForBoard) seen.add(id);
    return () => {
      if (isForBoard) bob.preview(null);
      pointed.current = {};
      setWorked(null);
    };
  }, [bob, isListed, isForBoard, id, proposal, parts]);
  useLayoutEffect(() => {
    if (!bob || !isListed) return;
    let at: number | null = null;
    let marked: string | null = null;
    // By every change of the drawing, and not by the marks: they stay the same when something on the board gets another name.
    const follow = () => {
      if (bob.version() === at) return;
      at = bob.version();
      const { left, ...card } = cardOn(bob);
      // The marks follow the drawing by themselves, as long as they are for the same changes.
      const places = left.map((edit) => edit.at).join();
      if (isForBoard && places !== marked) bob.preview({ proposal: { ...proposal, edits: left }, parts, solves });
      marked = places;
      const next = isForBoard && !bob.view().proposed ? null : card;
      setWorked((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    };
    follow();
    const stop = bob.watchDrawing(follow);
    if (isCalled.current) bob.goToMarks();
    isCalled.current = false;
    return stop;
  }, [bob, isListed, isForBoard, proposal, parts, stage, solves, off]);

  const { rows, steps, lines, all, gone, dropped } = worked ?? { rows: [], steps: 0, lines: [], all: 0, gone: 0, dropped: 0 };
  const ticked = rows.filter((row) => row.isTicked);
  const count = tickedWords(ticked.length, rows.length);
  /** As `buttonOf` has it for the words at the stage. */
  const hasFit = !worked || all > 0;
  const didFit = worked !== null && all > 0;
  useEffect(() => {
    if (didFit) keepFit(id);
  }, [didFit, id]);
  const canApply = steps + lines.length > 0 && (lines.length === 0 || onWrite !== null) && !isBusy;

  const discard = () => {
    if (!hasFit) keepMisfit(id);
    onSettle(id, "discarded");
  };
  const tick = ({ places, isTicked }: Row) => {
    const next = new Set(off);
    for (const place of places) {
      if (isTicked) next.add(place);
      else next.delete(place);
    }
    kept.set(proposal, { off: next, applied: null });
    setOff(next);
  };
  const point = (by: By, { places }: Row, isOn: boolean) => {
    if (isOn) pointed.current[by] = places;
    else delete pointed.current[by];
    if (isForBoard) bob?.point(pointed.current.pointer ?? pointed.current.keys ?? []);
  };
  /** Marks this older one, in place of the newest. */
  const show = () => {
    if (!bob) return;
    const { marks } = bob.wouldBe({ proposal: { ...proposal, edits: cardOn(bob).left }, parts });
    toBoard(marks, () => {
      isCalled.current = true;
      chat.present(id);
    });
  };
  const isOnBoard = ({ places, isTicked }: Row) => isTicked && places.some((place) => proposal.edits[place]?.do !== "write");
  const goTo = ({ places }: Row) => {
    const proposed = bob?.view().proposed;
    if (!bob || !proposed) return;
    // The document makes way for all the marks, but not for one that is seen beside it.
    toBoard(bob.seesMarks(places) ? marksAt(proposed, places) : proposed.marks, () => bob.goToMarks(places));
  };
  const apply = (e: MouseEvent) => {
    // The second half of a double click has not read what it would do.
    if (e.detail > 1 || !canApply || !bob) return;
    // The board has said why when it cannot be done, and the marks are still there. Then nothing goes into the document either.
    if (steps > 0 && !bob.apply()) return toBox();
    if (stage !== null && lines.length > 0) onWrite?.(stage, lines);
    kept.set(proposal, { off, applied: { rows: ticked, left: rows.length - ticked.length } });
    onSettle(id, "applied");
  };
  return (
    <>
      {rows.length > 0 && (
        <ul className="ticks">
          {rows.map((row) => (
            <Tick key={row.places[0]} row={row} onTick={() => tick(row)} onPoint={(by, isOn) => point(by, row, isOn)} onGo={isOnBoard(row) ? () => goTo(row) : null} />
          ))}
        </ul>
      )}
      <Left why={worked ? leftOut({ dropped, gone, left: all }) : []} />
      {count && <p className="soft">{count}</p>}
      {/* Of what BOB could not use there is nothing to say yes or no to. */}
      {proposal.edits.length > 0 && (
        // Always in this order: a button that moves would lose the focus, and come to lie under a pointer that still clicks. None is disabled, for the same reason.
        <div className="acts">
          {/* Where nothing fits the drawing any more there is nothing to apply, until something does again. But the card can go: as long as it waits no other solution is asked for. */}
          {hasFit && <Explain message={message} bob={bob} onExplain={onExplain} />}
          {!hasFit ? null : isListed ? (
            <button key="apply" type="button" className="btn main" aria-disabled={!canApply} onClick={apply}>
              Apply
            </button>
          ) : (
            // The marks of another one are on the board. These have to be seen before they can be applied.
            <button key="show" type="button" className="btn main" aria-disabled={!bob} onClick={show}>
              Show these changes
            </button>
          )}
          <button key="discard" type="button" className="btn" onClick={(e) => e.detail <= 1 && discard()}>
            Discard
          </button>
        </div>
      )}
    </>
  );
}
