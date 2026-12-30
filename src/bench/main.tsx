// The bench: BOB's canvas on a page of its own, without the app around it, and scenarios that try it as a hand would.
// First of all the hand, which keeps copies away from the Mac's clipboard.
import { handOn } from "./hand.ts";
import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { useLook } from "../board/useLook.ts";
import Workspace from "../board/Workspace.tsx";
import type { Bob } from "../canvas/bob.ts";
import type { Working } from "../canvas/Canvas.tsx";
import { CaptureUpdateAction } from "../canvas/editor.ts";
import { showPanel } from "../canvas/panelShown.ts";
import { aroundOf } from "../canvas/elements.ts";
import { lettering } from "../canvas/lettering.ts";
import { DARK, keepKeys } from "../canvas/scene.ts";
import { roleOf, type El } from "../pieces/bob.ts";
import { STYLES } from "../pieces/style.ts";
import { wrongs } from "../pieces/check.ts";
import { crossesItsPieces } from "../pieces/follow.ts";
import type { Snapshot } from "../saving/saver.ts";
import { BOARDS, SCENARIOS, type Bench } from "./scenarios.ts";
import "../styles/base.css";
import "../styles/board.css";

type Result = { ok: boolean; saw: string[] };
declare global {
  interface Window {
    bench: {
      /** Runs a scenario by sending pointer and key events to the canvas, as a hand would. */
      run(name: string): Promise<Result>;
      /** What is not whole on the canvas now, as in the tests. Empty when all is well. */
      wrong(): string[];
      /** The board that shows, to try things by hand. Null while it opens. */
      board(): Bench | null;
    };
  }
}

/**
 * The arrows with a stretch that stays where it was put, by a hand or by BOB, that lie through a piece they are attached to. One
 * without is left out: between two pieces that nearly touch Excalidraw knows no other way.
 */
function throughTheirs({ editor }: Pick<Working, "editor">): string[] {
  const live = editor.getSceneElements() as readonly El[];
  return live.filter((e) => e.fixedSegments?.length && crossesItsPieces({ ...e, fixedSegments: null }, live)).map(({ id }) => id);
}

/** What is not whole on a board, by the same rules that the canvas works with. `known`: the arrows that lay through their pieces when it was opened. */
function wrongOn(working: Working, known: readonly string[]): string[] {
  const { editor } = working;
  const through = throughTheirs(working).filter((id) => !known.includes(id));
  return [...wrongs(editor.getSceneElementsIncludingDeleted(), aroundOf(editor.getAppState())), ...through.map((id) => `${id} runs through its own piece`)];
}

/** Calls back whenever BOB puts something right in the drawing, which it does outside undo. */
function listen({ editor }: Working, corrected: () => void): void {
  const { updateScene } = editor;
  editor.updateScene = (now) => {
    if (now.elements && now.captureUpdate === CaptureUpdateAction.NEVER) corrected();
    updateScene(now);
  };
}

function BenchPage() {
  const [shown, setShown] = useState(() => ({ number: 0, scene: BOARDS["URL shortener"]!(), palette: true }));
  const [counts, setCounts] = useState("Nothing changed yet");
  const [result, setResult] = useState<(Result & { name: string }) | null>(null);
  const [bob, setBob] = useState<Bob | null>(null);
  const look = useLook(shown.scene, bob);
  const board = useRef<Bench | null>(null);
  const snapshot = useRef<(() => Snapshot) | null>(null);
  const changes = useRef(0);
  const corrections = useRef(0);
  /** The arrows that lay through their own pieces when the board was opened. */
  const through = useRef<string[]>([]);
  /** Who waits for the board that is opening. */
  const opened = useRef<((b: Bench) => void) | null>(null);

  const count = () => {
    const now = snapshot.current?.();
    if (!now) return;
    const { elements } = JSON.parse(now.scene || '{"elements":[]}') as { elements: unknown[] };
    setCounts(`${elements.length} elements and ${now.files.length} pictures to save, ${changes.current} changes`);
  };
  const arrived = (working: Working | null) => {
    board.current?.hand.letGo();
    if (working) listen(working, () => (corrections.current += 1));
    board.current = working && {
      ...working,
      hand: handOn(working.editor),
      changes: () => changes.current,
      corrections: () => corrections.current,
      snapshot: snapshot.current!, // of this board, also when it is closed
      wrong: () => wrongOn(working, through.current),
    };
    if (!board.current) return;
    opened.current?.(board.current);
    opened.current = null;
  };
  /** Shows a board on a fresh canvas, and waits until it rests. */
  const open = async (scene: string, palette: boolean): Promise<Bench> => {
    await lettering();
    const there = new Promise<Bench>((done) => (opened.current = done));
    changes.current = 0;
    corrections.current = 0;
    through.current = [];
    setShown(({ number }) => ({ number: number + 1, scene, palette }));
    const b = await there;
    await b.hand.quiet(150);
    through.current = throughTheirs(b);
    count();
    return b;
  };

  const run = async (name: string): Promise<Result> => {
    const scenario = SCENARIOS[name];
    if (!scenario) throw new Error(`There is no scenario "${name}", only ${Object.keys(SCENARIOS).join(", ")}.`);
    const saw: string[] = [];
    const isPanelWanted = localStorage.getItem("bob.panel") !== "hidden";
    let ok = true;
    const check = (what: string, right: boolean) => {
      saw.push(right ? what : `WRONG: ${what}`);
      ok &&= right;
    };
    try {
      // The palette and the style panel lie over part of the board, where a scenario may press: only one that tries them gets them.
      await scenario({
        open: async (scene, palette = false, panel = false) => {
          showPanel(panel);
          const b = await open(scene || JSON.stringify({ elements: [], appState: { viewBackgroundColor: DARK } }), palette);
          // Nearly all of them are about boards of icons, and an empty one goes by its pen.
          const { roughness, strokeWidth, fontFamily } = STYLES.icon;
          if (b.bob.view().style === "drawn" && !b.editor.getSceneElements().some((e) => roleOf(e as El) === "body")) {
            b.editor.updateScene({ appState: { currentItemRoughness: roughness, currentItemStrokeWidth: strokeWidth, currentItemFontFamily: fontFamily }, captureUpdate: CaptureUpdateAction.NEVER });
            await b.hand.quiet();
          }
          return b;
        },
        fresh: (scene, palette = false) => {
          showPanel(false);
          return open(scene, palette);
        },
        check,
      });
    } catch (e) {
      check(`it stopped: ${String(e)}`, false);
    }
    showPanel(isPanelWanted);
    setResult({ name, ok, saw });
    return { ok, saw };
  };
  useEffect(() => {
    window.bench = { run, wrong: () => board.current?.wrong() ?? ["No board is open."], board: () => board.current };
  });

  return (
    <>
      <header className="bar" onKeyDown={keepKeys}>
        {Object.entries(BOARDS).map(([name, scene]) => (
          <button key={name} type="button" className="btn" onClick={() => void open(scene(), shown.palette)}>
            {name}
          </button>
        ))}
        <button type="button" className="btn" onClick={() => setShown((now) => ({ ...now, palette: !now.palette }))}>
          {shown.palette ? "Hide pieces" : "Pieces"}
        </button>
        <button type="button" className="btn" onClick={() => bob?.look(look === "light" ? "dark" : "light")}>
          {look === "light" ? "Dark board" : "Light board"}
        </button>
        {Object.keys(SCENARIOS).map((name) => (
          <button key={name} type="button" className="btn quiet" onClick={() => void run(name)}>
            Run {name}
          </button>
        ))}
      </header>
      <p className="line" role="status">
        {counts}
        {result && `. ${result.name}: ${result.ok ? "ok" : result.saw.filter((line) => line.startsWith("WRONG")).join(" ")}`}
      </p>
      <div className="body">
        <div className={`work on-${look}`}>
          <Workspace
            key={shown.number}
            scene={shown.scene}
            files={[]}
            palette={shown.palette}
            onReady={(give) => {
              snapshot.current = give;
            }}
            onChange={() => {
              changes.current += 1;
              count();
            }}
            onWorking={arrived}
            onBob={setBob}
          />
        </div>
      </div>
    </>
  );
}

const root = document.getElementById("root");
const query = new URLSearchParams(location.search);
// The whole app, with its commands pretended, in place of the canvas alone: see app.tsx.
if (query.get("show") === "app") void import("./app.tsx").then(({ showApp }) => showApp(query));
else if (query.get("show") === "lesson") void import("./lessonPage.tsx").then(({ showLesson }) => showLesson(query));
else if (root) {
  createRoot(root).render(
    <StrictMode>
      <BenchPage />
    </StrictMode>,
  );
}
