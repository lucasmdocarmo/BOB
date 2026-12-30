import { useEffect, useId, useRef, useSyncExternalStore } from "react";
import { tabRound } from "../canvas/AskDelete.tsx";
import { focusOn } from "../canvas/field.ts";
import { keepKeys } from "../canvas/scene.ts";
import { settingsWindow } from "../settings/store.ts";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";

const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

type Props = {
  /** What of the learner's it is about: the drawing, unless it says that the document is. */
  did?: "drew" | "wrote" | "drew and wrote";
  /** When the library last held all of it, in milliseconds. */
  since: number;
  /** Why it is not saved; "" when the library has given no reason yet. */
  why: string;
  onTryAgain: () => void;
  onStay: () => void;
  onLeave: () => void;
};

/**
 * What had the focus last, beside the question and Settings. By the time that the question comes nothing has it: in WebKit a press on
 * "Boards" takes it from the box of the chat, and a board that is left ends what is being typed.
 */
let last: Element | null = null;
/** That was in the document of an attempt, or in the chat, as a guess is. An element that is gone from the page does not tell. */
let wasInText = false;
window.addEventListener(
  "focusin",
  ({ target }) => {
    if (!(target instanceof Element) || target.closest(".unsaved, .settings")) return;
    last = target;
    wasInText = target.closest(".document, .chat") !== null;
  },
  true,
);

const isOnPage = () => document.activeElement === document.body;
const areSettingsOpen = () => settingsWindow.get() !== null;

/** Another stage was opened since then, maybe, and its field has come in place of that one. The next key would be for the drawing. */
const toLast = () => focusOn(wasInText && !last?.isConnected ? document.querySelector(".document .field") : last);

/** Whoever types on types where they did. What has taken the focus since the question came keeps it. Settings have it while they are open. */
function giveBack(): void {
  if (!areSettingsOpen()) return toLast();
  const stop = settingsWindow.watch(() => {
    if (areSettingsOpen()) return;
    stop();
    // They try to give it back themselves first, and that is to the question, when they were opened over it.
    setTimeout(() => isOnPage() && toLast());
  });
}

/** The question a board asks when it is left and the drawing, or the document, is not in safety. */
export function Unsaved({ did = "drew", since, why, onTryAgain, onStay, onLeave }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [what, reason] = [useId(), useId()];
  const isUnderSettings = useSyncExternalStore(settingsWindow.watch, areSettingsOpen);
  const hasCome = useRef(false);

  useEffect(() => {
    // It can come under Settings: whoever closes the window closes them too, and then they give the focus back to the drawing.
    if (isUnderSettings || hasCome.current) return;
    hasCome.current = true;
    // So that no key goes to the drawing behind the question.
    box.current?.focus({ preventScroll: true });
  }, [isUnderSettings]);
  useEffect(() => {
    const question = box.current;
    // Nor when the page gets the focus, for its keys are the drawing's. It does by a press on any button beside the question, such as
    // a second one on "Boards". A press on the drawing or into the chat gives it to those.
    const keep = () => void setTimeout(() => isOnPage() && question?.focus({ preventScroll: true }));
    document.addEventListener("focusout", keep);
    return () => {
      document.removeEventListener("focusout", keep);
      hasCome.current = false;
      if (isOnPage() || areSettingsOpen() || question?.contains(document.activeElement)) giveBack();
    };
  }, []);

  return (
    <div
      ref={box}
      className="unsaved"
      role="alertdialog"
      aria-label="Not saved"
      aria-describedby={`${what} ${reason}`}
      tabIndex={-1}
      onKeyDown={(e) => {
        // It answers nothing here, but macOS would leave full screen with it.
        if (e.key === "Escape") e.preventDefault();
        tabRound(e);
        keepKeys(e);
      }}
    >
      <p id={what}>
        What you {did} since {TIME.format(since)} is not saved yet.
      </p>
      <p id={reason} className="soft">
        {why || "BOB's library does not answer."}
      </p>
      <div className="acts">
        <button type="button" className="btn main" onClick={onTryAgain}>
          Try again
        </button>
        <button type="button" className="btn" onClick={onStay}>
          Stay here
        </button>
        <ConfirmButton confirm="Click again to lose it" onConfirm={onLeave}>
          Leave without it
        </ConfirmButton>
      </div>
    </div>
  );
}
