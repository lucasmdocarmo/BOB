import { useLayoutEffect, useState, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import type { Bob } from "../canvas/bob.ts";
import Canvas, { type Working } from "../canvas/Canvas.tsx";
import { ColourKey } from "../canvas/ColourKey.tsx";
import { Layer } from "../canvas/Layer.tsx";
import { BobOfPanel, PanelButton } from "../canvas/Panel.tsx";
import { Palette } from "../palette/Palette.tsx";
import { usePlace } from "../palette/usePlace.ts";
import "../styles/pieces.css";

/**
 * `palette` says whether the palette shows, `covered` how much of the canvas lies under the chat, `coveredLeft` how much under the
 * document, and `from` how far from the left of the window it begins. `onMore` opens the document at a stage. `onBob` gets null when the canvas goes.
 */
type Props = Omit<ComponentProps<typeof Canvas>, "children"> & { palette: boolean; covered?: number; coveredLeft?: number; from?: number; onMore?: ((stage: number) => void) | undefined; onBob?: (bob: Bob | null) => void };

/** The canvas with everything of BOB's around it. */
export default function Workspace({ palette, covered = 0, coveredLeft = 0, from = 0, onMore, onBob, onWorking, ...canvas }: Props): ReactNode {
  const [working, setWorking] = useState<Working | null>(null);
  const [place, setPlace] = usePlace();
  const tell = (now: Working | null) => {
    setWorking(now);
    onWorking?.(now);
    onBob?.(now?.bob ?? null);
  };
  // Excalidraw notes where it is when its size changes. A canvas that has only moved would take every press beside it.
  useLayoutEffect(() => working?.editor.refresh(), [working, from]);
  return (
    <div className={`workspace${covered || coveredLeft ? " covered" : ""}`} style={{ "--covered": `${covered}px`, "--covered-left": `${coveredLeft}px` } as CSSProperties}>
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
