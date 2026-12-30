// The key of the colours: one small line at the bottom of the canvas with the families that are on the board. And what the menu has
// about colours.
import { useContext, useSyncExternalStore, type ReactNode } from "react";
import { Dot } from "../palette/Dot.tsx";
import { FAMILIES } from "../pieces/family.ts";
import type { Bob } from "./bob.ts";
import { MainMenu } from "./editor.ts";
import { keepFocus } from "./field.ts";
import { BobOfPanel } from "./Panel.tsx";
import { showKey, useKey } from "./panelShown.ts";
import { keepKeys } from "./scene.ts";

export function ColourKey({ bob }: { bob: Bob }): ReactNode {
  const { families, look } = useSyncExternalStore(bob.watch, bob.view);
  if (!useKey() || families.length === 0) return null;
  return (
    // It lies on the board and not on the page, so it is in the colours of the board.
    <div className="colour-key" data-look={look} role="group" aria-label="What the colours mean" onMouseDown={keepFocus} onKeyDown={keepKeys}>
      <div>
        <ul>
          {FAMILIES.filter(({ id }) => families.includes(id)).map(({ id, name }) => (
            <li key={id}>
              <Dot family={id} look={look} />
              {name}
            </li>
          ))}
        </ul>
        <button type="button" aria-label="Hide what the colours mean" title="Hide. The menu brings it back." onClick={() => showKey(false)}>
          <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
            <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}

function Items({ bob }: { bob: Bob }): ReactNode {
  const { families, isPlain } = useSyncExternalStore(bob.watch, bob.view);
  const isKey = useKey();
  return (
    <>
      {isPlain && <MainMenu.Item onSelect={() => void bob.colourByKind()}>Colour by kind</MainMenu.Item>}
      {!isKey && families.length > 0 && <MainMenu.Item onSelect={() => showKey(true)}>Show what the colours mean</MainMenu.Item>}
    </>
  );
}
/** For a board from before there were colours, and for a key that was closed. */
export function ColourItems(): ReactNode {
  const bob = useContext(BobOfPanel);
  return bob ? <Items bob={bob} /> : null;
}
