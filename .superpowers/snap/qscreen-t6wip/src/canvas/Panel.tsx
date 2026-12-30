// BOB's own sections in Excalidraw's style panel, and the button that hides the panel. The build gives them a place in there:
// see `keepStylesPanel` in scripts/excalidraw-build.mjs. From Owl.
import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ALIGNS, leastFor } from "../pieces/align.ts";
import { withMorePicks } from "../pieces/picks.ts";
import { SHAPES } from "../pieces/shapes.ts";
import { RenderGuard } from "../ui/RenderGuard.tsx";
import { arrowType } from "./arrowType.ts";
import type { Bob } from "./bob.ts";
import { keepFocus } from "./field.ts";
import { AlignIcon, PanelIcon, ShapeIcon } from "./panelIcons.tsx";
import { showPanel, usePanel } from "./panelShown.ts";
import { keepKeys } from "./scene.ts";
import "../styles/panel.css";

/** What the build puts into Excalidraw asks for these. */
declare global {
  var __bobStylesPanelExtra: (() => ReactNode) | undefined;
  var __bobTopPicks: ((colours: readonly string[]) => readonly string[]) | undefined;
  var __bobArrowType: typeof arrowType | undefined;
}

/** The board whose panel it is, for what Excalidraw draws in there. Null while the board opens, and for an earlier version. */
export const BobOfPanel = createContext<Bob | null>(null);

type PressProps = { name: string; onPress: () => void; children: ReactNode };
/** A button in the look of the panel's others. */
const Press = ({ name, onPress, children }: PressProps): ReactNode => (
  <button type="button" className="zIndexButton" title={name} aria-label={name} onClick={onPress}>
    {children}
  </button>
);

/** In the rows of the panel: first the four from left to right, then those from top to bottom. */
const ROWS = [ALIGNS.slice(0, 4), ALIGNS.slice(4)];

function Sections({ bob }: { bob: Bob }): ReactNode {
  const { align } = useSyncExternalStore(bob.watch, bob.view);
  return (
    <>
      {align > 1 && (
        <fieldset className="bob-section bob-align" onMouseDown={keepFocus} onKeyDown={keepKeys}>
          <legend>Align</legend>
          {ROWS.map((row, at) => (
            <div key={at} className="buttonList">
              {row.map(({ how, name }) => align >= leastFor(how) && (
                <Press key={how} name={name} onPress={() => bob.align(how)}>
                  <AlignIcon how={how} />
                </Press>
              ))}
            </div>
          ))}
        </fieldset>
      )}
      <fieldset className="bob-section bob-shapes" onMouseDown={keepFocus} onKeyDown={keepKeys}>
        <legend>Shapes</legend>
        <div className="buttonList">
          {SHAPES.map(({ id, name }) => (
            <Press key={id} name={`Add a shape: ${name}`} onPress={() => bob.place({ shape: id }, null)}>
              <ShapeIcon shape={id} />
            </Press>
          ))}
        </div>
      </fieldset>
    </>
  );
}

/**
 * Excalidraw draws this in the middle of its own page, where an error would take the canvas off the screen: only the sections
 * go then, and they are tried again when something else shows.
 */
function Guarded({ bob }: { bob: Bob }): ReactNode {
  const [tries, setTries] = useState(0);
  const isBroken = useRef(false);
  useEffect(
    () =>
      bob.watch(() => {
        if (!isBroken.current) return;
        isBroken.current = false;
        setTries((times) => times + 1);
      }),
    [bob],
  );
  return (
    <RenderGuard key={tries} instead={null} onBroken={() => (isBroken.current = true)}>
      <Sections bob={bob} />
    </RenderGuard>
  );
}

function OwnSections(): ReactNode {
  const bob = useContext(BobOfPanel);
  return bob ? <Guarded bob={bob} /> : null;
}

globalThis.__bobStylesPanelExtra = () => <OwnSections />;
globalThis.__bobTopPicks = withMorePicks;
globalThis.__bobArrowType = arrowType;

/** Beside Excalidraw's menu button. The phone layout has the panel behind a button of its own, and not this one. */
export function PanelButton(): ReactNode {
  const isShown = usePanel();
  const name = isShown ? "Hide the style panel" : "Show the style panel";
  return (
    <button type="button" className="panel-button" title={name} aria-label={name} aria-pressed={isShown} onMouseDown={keepFocus} onKeyDown={keepKeys} onClick={() => showPanel(!isShown)}>
      <PanelIcon />
    </button>
  );
}
