// "Two at once": two buyers a moment apart. The learner says first what will happen.
import { useEffect, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { GAP, LATER, run, type How, type Run } from "./twoAtOnce.ts";

/** Milliseconds on the screen for one thousandth of a second in the model: 40 of them take 2 seconds. */
const SLOW = 50;
const STILL = "(prefers-reduced-motion: reduce)";
const watchStill = (changed: () => void) => {
  const asks = matchMedia(STILL);
  asks.addEventListener("change", changed);
  return () => asks.removeEventListener("change", changed);
};

const DOES = { looks: "looks", writes: "writes", told: "is told" } as const;
const end = ({ events }: Run): number => events.at(-1)!.at;

export function Model(): ReactNode {
  const isStill = useSyncExternalStore(watchStill, () => matchMedia(STILL).matches);
  const [later, setLater] = useState<number>(20);
  const [guess, setGuess] = useState<number | null>(null);
  const [how, setHow] = useState<How>("two-steps");
  /** The moment that shows. Null before it begins. */
  const [now, setNow] = useState<number | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const going = run(later, how);
  const last = end(going);
  const isOver = now !== null && now >= last;

  useEffect(() => {
    if (!isRunning) return;
    let before = performance.now();
    let frame = requestAnimationFrame(function step(at) {
      // A page in the background gets no frames: it goes on where it was.
      const passed = Math.min(100, at - before);
      before = at;
      setNow((was) => Math.min(last, (was ?? 0) + passed / SLOW));
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [isRunning, last]);
  useEffect(() => {
    if (isOver) setIsRunning(false);
  }, [isOver]);

  const back = (next: How) => {
    setHow(next);
    setNow(null);
    setIsRunning(false);
  };
  const begin = (next: How) => {
    setHow(next);
    setNow(0);
    setIsRunning(!isStill);
  };
  const seen = now === null ? [] : going.events.filter(({ at }) => at <= now);
  const goOn = () => {
    setIsRunning(false);
    setNow(now === null ? 0 : (going.events.find(({ at }) => at > now)?.at ?? last));
  };

  const travels = how === "one-step" ? 0 : GAP;
  const dot = (start: number): CSSProperties => {
    const share = now === null || now < start ? 0 : travels === 0 ? 1 : Math.min(1, (now - start) / travels);
    return { left: `${share * 100}%` };
  };
  const { owners } = going;
  return (
    <section className="model" aria-label="Two at once">
      <h3>Two at once</h3>
      <p>Ana and Ben want seat 4. Each looks at it, and writes {GAP} thousandths of a second later.</p>
      <div className="chooses" role="group" aria-label="How much later Ben starts">
        <span>Ben starts</span>
        {LATER.map((each) => (
          <button
            key={each}
            type="button"
            aria-pressed={each === later}
            onClick={() => {
              setLater(each);
              setGuess(null);
              back("two-steps");
            }}
          >
            {each}
          </button>
        ))}
        <span>thousandths later</span>
      </div>
      <div className="chooses" role="group" aria-label="How many will be told yes">
        <span>How many will be told yes?</span>
        {[1, 2].map((each) => (
          <button key={each} type="button" aria-pressed={guess === each} disabled={now !== null} onClick={() => setGuess(each)}>
            {each === 1 ? "One" : "Two"}
          </button>
        ))}
      </div>
      <div className="tracks" aria-hidden="true">
        {(["Ana", "Ben"] as const).map((who) => (
          <div key={who} className="track">
            <span>{who}</span>
            <i>
              <b style={dot(who === "Ana" ? 0 : later)} data-told={owners.includes(who) && seen.some((each) => each.who === who && each.does === "told") ? "yes" : undefined} />
            </i>
            <span>Seat 4</span>
          </div>
        ))}
      </div>
      <div className="acts">
        {!isStill && (
          <button type="button" className="btn main" disabled={guess === null || isRunning || isOver} onClick={() => (now === null ? begin("two-steps") : setIsRunning(true))}>
            Run
          </button>
        )}
        <button type="button" className="btn" disabled={guess === null || isOver} onClick={goOn}>
          Next moment
        </button>
        {now !== null && (
          <button type="button" className="btn quiet" onClick={() => back(how)}>
            From the start
          </button>
        )}
      </div>
      <ol className="events">
        {seen.map(({ at, who, does, says }, n) => (
          <li key={n}>
            <span className="soft">{at}</span> <b>{who}</b> {DOES[does]}: {says}
          </li>
        ))}
      </ol>
      {/* Always there: a screen reader hears only of what comes into it later. */}
      <p className="outcome" role="status">
        {isOver && `${owners.length === 2 ? "Two are" : "One is"} told yes: ${owners.join(" and ")}. ${how === "two-steps" ? (guess === owners.length ? "You were right." : "Not what you said.") : "The write itself asked whether the seat was free."}`}
      </p>
      {isOver && how === "two-steps" && (
        <button type="button" className="btn" onClick={() => begin("one-step")}>
          The same with one write
        </button>
      )}
    </section>
  );
}
