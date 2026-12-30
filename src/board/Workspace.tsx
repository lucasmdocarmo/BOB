import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import type { Bob } from "../canvas/bob.ts";
import Canvas, { type Working } from "../canvas/Canvas.tsx";
import { ColourKey } from "../canvas/ColourKey.tsx";
import { TIGHT } from "../canvas/floating.ts";
import { Layer } from "../canvas/Layer.tsx";
import { BobOfPanel, PanelButton } from "../canvas/Panel.tsx";
import { widths } from "../challenge/widths.ts";
import { Palette } from "../palette/Palette.tsx";
import { usePlace } from "../palette/usePlace.ts";
import "../styles/pieces.css";

/**
 * `palette` says whether the palette shows, `covered` how much of the canvas lies under the chat, `coveredLeft` how much under the
 * document, and `from` how far from the left of the window it begins. `onMore` opens the document at a stage. `onBob` gets null when the canvas goes.
 */
type Props = Omit<ComponentProps<typeof Canvas>, "children"> & { palette: boolean; covered?: number; coveredLeft?: number; from?: number; onMore?: ((stage: number) => void) | undefined; onBob?: (bob: Bob | null) => void };

/** Where the canvas begins in the window: where its parent does. The workspace itself begins beside a document that lies over the canvas. */
const leftOf = (workspace: HTMLElement | null): number => workspace?.parentElement?.getBoundingClientRect().left ?? 0;

/** The canvas with everything of BOB's around it. */
export default function Workspace({ palette, covered = 0, coveredLeft = 0, from = 0, onMore, onBob, onWorking, ...canvas }: Props): ReactNode {
  const [working, setWorking] = useState<Working | null>(null);
  const [place, setPlace] = usePlace();
  const ground = useRef<HTMLDivElement>(null);
  const tell = (now: Working | null) => {
    setWorking(now);
    onWorking?.(now);
    onBob?.(now?.bob ?? null);
  };
  /** Where the canvas began before the move that is on its way: this hears of one before anything has moved by it. Excalidraw's own `offsetLeft` can be some moves behind. */
  const before = useRef(0);
  useEffect(() => {
    const note = () => void (before.current = leftOf(ground.current));
    const stop = widths.watch(note);
    window.addEventListener("resize", note, true);
    return () => {
      stop();
      window.removeEventListener("resize", note, true);
    };
  }, []);
  // How many rows the tools need goes by what is seen of the canvas, at every moment that an edge is pulled.
  useEffect(() => {
    const on = ground.current;
    if (!on) return;
    const seen = new ResizeObserver(() => {
      const width = on.clientWidth;
      on.style.setProperty("--high", `${on.clientHeight}px`);
      on.style.setProperty("--wide", `${width}px`);
      // Too low for the windows that open beside the panel of styles.
      on.toggleAttribute("data-low", on.clientHeight < 600);
      if (width >= TIGHT.two) delete on.dataset.rows;
      else on.dataset.rows = width < TIGHT.three ? "3" : "2";
    });
    seen.observe(on);
    return () => seen.disconnect();
  }, []);
  const stood = useRef({ from, coveredLeft });
  useLayoutEffect(() => {
    const was = stood.current;
    stood.current = { from, coveredLeft };
    if (!working) return;
    const { editor } = working;
    // The document went from beside the canvas to over it, or back, as its edge was pulled or the window changed. What is drawn stays
    // where it was in the window, and does not jump by the width of the document.
    if ((was.from > 0 && coveredLeft > 0) || (was.coveredLeft > 0 && from > 0)) {
      const { scrollX, zoom } = editor.getAppState();
      editor.updateScene({ appState: { scrollX: scrollX + (before.current - leftOf(ground.current)) / zoom.value } });
    }
    // Excalidraw notes where it is when its size changes. A canvas that has only moved would take every press beside it.
    editor.refresh();
  }, [working, from, coveredLeft]);
  return (
    // As wide as the panels are at the moment: while an edge is pulled that is more or less than what came in here.
    <div ref={ground} className={`workspace${covered || coveredLeft ? " covered" : ""}`} style={{ "--covered": covered ? "var(--chat)" : "0px", "--covered-left": coveredLeft ? "var(--document)" : "0px" } as CSSProperties}>
      {/* Before the canvas, so that the Tab key reaches it from the bar. It lies over the canvas and is no part of it:
          what is let go of over the palette is not placed. */}
      {working && palette && <Palette bob={working.bob} onPlace={(what, at) => working.bob.place(what, at)} place={place} onMove={setPlace} />}
      {/* Around Excalidraw, which draws the panel that BOB's own sections are in. */}
      <BobOfPanel value={working?.bob ?? null}>
        <Canvas {...canvas} onWorking={tell}>
          {working && <Layer editor={working.editor} bob={working.bob} palette={palette ? place.dock : null} covered={covered} coveredLeft={coveredLeft} onMore={onMore} />}
          {working && <PanelButton />}
          {working && <ColourKey bob={working.bob} />}
        </Canvas>
      </BobOfPanel>
    </div>
  );
}
