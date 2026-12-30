// The Settings window, in the form of Owl's: sections at the left, their content at the right, "Done". It lies over
// whatever shows, a board too, and while it is open nothing under it hears a key or the wheel.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { claude } from "../claude/status.ts";
import { errorText } from "../api/tauri.ts";
import type { Choice, Settings as Chosen } from "../api/types.ts";
import { isHeldPress } from "../chat/keys.ts";
import { ClaudeSettings } from "./ClaudeSettings.tsx";
import { SHORTCUTS } from "./shortcuts.ts";
import { settings, settingsWindow, type Section } from "./store.ts";
import "../styles/settings.css";

const SECTIONS: { id: Section; name: string }[] = [
  { id: "claude", name: "Claude" },
  { id: "general", name: "General" },
  { id: "shortcuts", name: "Keyboard shortcuts" },
];

/** The window while it is open, for what listens before everything else. */
let shown: HTMLElement | null = null;

/** What Tab goes through, in order. */
const stopsIn = (box: HTMLElement): HTMLElement[] =>
  [...box.querySelectorAll<HTMLElement>("button, select, [tabindex='0']")].filter((e) => !e.matches(":disabled"));

/** Tab is moved by hand: WebKit passes buttons by unless the Mac is set otherwise, and after the last it leaves. */
function step(box: HTMLElement, back: boolean): void {
  const stops = stopsIn(box);
  const at = stops.indexOf(document.activeElement as HTMLElement);
  const next = at < 0 ? (back ? stops.length - 1 : 0) : (at + (back ? -1 : 1) + stops.length) % stops.length;
  stops[next]?.focus();
}

/**
 * Excalidraw and BOB's canvas listen on the page and on the whole window. These listen on the window before all of them,
 * because this file is loaded before any board: while Settings are open, what is typed, copied or pinched stops here.
 * What the browser does by itself with a key, such as pressing a button, still happens; but a key that is held presses it once.
 */
function guard(e: Event): void {
  if (!shown) return;
  e.stopImmediatePropagation();
  if (!(e instanceof KeyboardEvent) || e.type !== "keydown") return;
  if (e.key === "Escape") {
    e.preventDefault(); // or macOS leaves full screen
    settingsWindow.close();
  } else if (e.key === "Tab") {
    e.preventDefault();
    step(shown, e.shiftKey);
  } else if (isHeldPress(e) && e.target instanceof HTMLButtonElement) {
    e.preventDefault(); // or Enter that is held sends test after test, and each counts toward the plan
  }
}
for (const name of ["keydown", "keyup", "keypress", "copy", "cut", "paste", "gesturestart", "gesturechange", "gestureend", "wheel"]) {
  window.addEventListener(name, guard, { capture: true, passive: name === "wheel" });
}

export function Settings(): ReactNode {
  const at = useSyncExternalStore(settingsWindow.watch, settingsWindow.get);
  return at && <SettingsWindow at={at} />;
}

function SettingsWindow({ at }: { at: Section }): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const pressedBeside = useRef(false);
  const chosen = useSyncExternalStore(settings.watch, settings.get);
  // Watched by itself: a load that fails leaves `chosen` as it was, and nothing would be drawn again.
  const unread = useSyncExternalStore(settings.watch, settings.failure);
  const [failed, setFailed] = useState("");

  useEffect(() => {
    const before = document.activeElement;
    const dialog = box.current!;
    shown = dialog;
    dialog.querySelector<HTMLElement>("[aria-current]")?.focus();
    // What is under the window takes the focus by itself at times, such as a question that a board asks.
    const keep = (e: FocusEvent) => {
      if (e.target instanceof Node && !dialog.contains(e.target)) dialog.focus({ preventScroll: true });
    };
    document.addEventListener("focusin", keep);
    // A button can go away with the focus, as "Try again" does: the window takes it, not the page under it.
    const gone = new MutationObserver(() => {
      if (!dialog.contains(document.activeElement)) dialog.focus({ preventScroll: true });
    });
    gone.observe(dialog, { childList: true, subtree: true });
    // For "Requests today", and in case Claude was set up meanwhile.
    void claude.refresh();
    return () => {
      shown = null;
      gone.disconnect();
      document.removeEventListener("focusin", keep);
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  const change = (key: string, value: string) =>
    settings.change(key, value).then(
      () => setFailed(""),
      (e: unknown) => setFailed(errorText(e)),
    );

  return (
    <div
      className="settings-over"
      // A drag that began in the window and ended beside it is not a press beside it. Nor is the second half of a double click,
      // whose first half has just opened the window.
      onPointerDown={(e) => (pressedBeside.current = e.target === e.currentTarget)}
      onClick={(e) => e.target === e.currentTarget && pressedBeside.current && e.detail <= 1 && settingsWindow.close()}
    >
      <div ref={box} className="settings" role="dialog" aria-modal="true" aria-label="Settings" tabIndex={-1}>
        <nav aria-label="Parts of Settings">
          <h2>Settings</h2>
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              className="btn quiet"
              aria-current={at === s.id ? "page" : undefined}
              onClick={() => {
                settingsWindow.open(s.id);
                setFailed("");
              }}
            >
              {s.name}
            </button>
          ))}
        </nav>
        <div className="settings-body">
          {/* A new one for each section, so that it starts at its top. */}
          <div className="settings-content" key={at}>
            {at === "claude" && <ClaudeSettings chosen={chosen} change={change} />}
            {at === "general" && chosen && <General chosen={chosen} change={change} />}
            {at === "shortcuts" && <Shortcuts />}
            {failed && (
              <p className="error" role="alert">
                {failed}
              </p>
            )}
            {!chosen && unread && (
              <div className="unread">
                <p className="error" role="alert">
                  {unread}
                </p>
                <button type="button" className="btn" onClick={settings.load}>
                  Try again
                </button>
              </div>
            )}
          </div>
          <footer>
            <button type="button" className="btn main" onClick={settingsWindow.close}>
              Done
            </button>
          </footer>
        </div>
      </div>
    </div>
  );
}

type Change = (key: string, value: string) => void;

/** A row of choices where one is on. */
function Row({ name, value, options, onPick }: { name: string; value: string; options: Choice[]; onPick: (id: string) => void }): ReactNode {
  return (
    <div className="seg" role="group" aria-label={name}>
      {options.map((o) => (
        <button key={o.id} type="button" className={value === o.id ? "btn main" : "btn"} aria-pressed={value === o.id} onClick={() => onPick(o.id)}>
          {o.name}
        </button>
      ))}
    </div>
  );
}

function General({ chosen, change }: { chosen: Chosen; change: Change }): ReactNode {
  return (
    <>
      <section>
        <h3>App</h3>
        <p className="soft">How BOB looks around your boards.</p>
        <Row name="App" value={chosen.theme} options={chosen.themes} onPick={(id) => change("theme", id)} />
      </section>
      <section>
        <h3>New boards</h3>
        <p className="soft">The ground a new board starts with. Your boards stay as they are, and each has a button to change it.</p>
        <Row name="New boards" value={chosen.board} options={chosen.boards} onPick={(id) => change("board", id)} />
      </section>
      <section>
        <h3>Language</h3>
        <p className="soft">The language Claude writes in. BOB's own screens stay in English.</p>
        <Row name="The language Claude writes in" value={chosen.language} options={chosen.languages} onPick={(id) => change("language", id)} />
      </section>
      <section>
        <h3>Style and tone</h3>
        <p className="soft">How Claude words its answers in the chat.</p>
        <Row name="Style and tone" value={chosen.tone} options={chosen.tones} onPick={(id) => change("tone", id)} />
      </section>
    </>
  );
}

function Shortcuts(): ReactNode {
  return (
    <section>
      <h3>Keyboard shortcuts</h3>
      {/* A stop for Tab, so that the arrow keys can scroll what does not fit. */}
      <table tabIndex={0}>
        <tbody>
          {SHORTCUTS.map((s) => (
            <tr key={s.does}>
              <td>{s.does}</td>
              <td>
                {s.keys.split("  ").map((key) => (
                  <kbd key={key}>{key}</kbd>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
