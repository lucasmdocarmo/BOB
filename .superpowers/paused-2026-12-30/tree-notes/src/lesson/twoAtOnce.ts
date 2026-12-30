// Two buyers want one seat, a moment apart. Worked out and not left to chance: the same setting always gives the same.

/** In two steps a buyer's request looks first and writes `GAP` later. In one step the write itself holds only for a free seat. */
export type How = "two-steps" | "one-step";
type Who = "Ana" | "Ben";
export type Event = { at: number; who: Who; does: "looks" | "writes" | "told"; says: string };
export type Run = { events: Event[]; owners: Who[] };

/** Thousandths of a second between a look and the write that follows it. */
export const GAP = 40;
/** How much later Ben can start. None of them is the gap itself: there both would happen at once. */
export const LATER = [10, 20, 30, 50, 60] as const;

/** What happens when Ana starts at 0 and Ben `later`. `owners` are all who were told that the seat is theirs. */
export function run(later: number, how: How): Run {
  const events: Event[] = [];
  const owners: Who[] = [];
  let owner: Who | null = null;
  const tell = (at: number, who: Who, isYes: boolean) => {
    events.push({ at, who, does: "told", says: isYes ? "Yes, it is yours." : "It is taken." });
    if (isYes) owners.push(who);
  };
  const write = (at: number, who: Who) => {
    const isFree = owner === null;
    if (how === "one-step" && !isFree) {
      events.push({ at, who, does: "writes", says: `Only if it is free: nothing changes. It is ${owner}'s.` });
      return tell(at, who, false);
    }
    const says = how === "one-step" ? `Only if it is free: it is ${who}'s now.` : isFree ? `The seat is ${who}'s.` : `The seat is ${who}'s. ${owner}'s name is gone.`;
    events.push({ at, who, does: "writes", says });
    owner = who;
    tell(at, who, true);
  };
  const look = (at: number, who: Who) => {
    events.push({ at, who, does: "looks", says: owner === null ? "It is free." : `It is ${owner}'s.` });
    if (owner === null) todo.push({ at: at + GAP, act: write, who });
    else tell(at, who, false);
  };

  const first = how === "one-step" ? write : look;
  const todo: { at: number; act: (at: number, who: Who) => void; who: Who }[] = [{ at: 0, act: first, who: "Ana" }, { at: later, act: first, who: "Ben" }];
  while (todo.length > 0) {
    todo.sort((a, b) => a.at - b.at);
    const { at, act, who } = todo.shift()!;
    act(at, who);
  }
  return { events, owners };
}
