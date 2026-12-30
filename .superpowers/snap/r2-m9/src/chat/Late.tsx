// A line that comes only when the wait for something takes a moment.
import { useEffect, useState, type ReactNode } from "react";

/** Says that something is on its way, once that takes a moment: what is there at once would only make it flash. */
export function Late({ after = 200, children }: { after?: number; children: ReactNode }): ReactNode {
  const [isLate, setIsLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsLate(true), after);
    return () => clearTimeout(timer);
  }, []);
  return isLate && <p className="soft waits">{children}</p>;
}
