import { useEffect, useState, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  /** What the button says once armed, such as "Click again to delete". */
  confirm: ReactNode;
  onConfirm: () => void;
  className?: string;
  disabled?: boolean;
};

/**
 * A button for things that cannot be undone: the first click arms it, the second acts. A double click only arms it.
 * Webviews do not all show `window.confirm`, and buttons do not take focus on click in
 * every one, so it disarms itself after a few seconds instead of on blur alone.
 */
export function ConfirmButton({ children, confirm, onConfirm, className = "btn", disabled }: Props) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(t);
  }, [armed]);

  return (
    <button
      type="button" // it can sit in a form, which it must not send
      className={className + (armed ? " danger" : "")}
      disabled={disabled}
      onBlur={() => setArmed(false)}
      onKeyDown={(e) => {
        // A held Return repeats, and every repeat would be one more click. Space clicks once, when it is let go,
        // and a held Tab has to go on.
        if (e.repeat && e.key === "Enter") e.preventDefault();
      }}
      onClick={(e) => {
        if (!armed) {
          setArmed(true);
          return;
        }
        // The second half of a double click is not a second decision. The count is the system's own, taken with
        // the double-click speed that is set on this Mac; a click made with a key counts 0.
        if (e.detail > 1) return;
        setArmed(false);
        onConfirm();
      }}
    >
      {armed ? confirm : children}
    </button>
  );
}
