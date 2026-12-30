import { useEffect, useLayoutEffect, useReducer, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { bobOf, roleOf } from "../pieces/bob.ts";
import type { Dock } from "../palette/dock.ts";
import { withTheirComments } from "../pieces/comment.ts";
import { boxOnScreen } from "../pieces/overlay.ts";
import { placeOf } from "../pieces/reach.ts";
import { AskDelete } from "./AskDelete.tsx";
import type { Bob } from "./bob.ts";
import type { Editor } from "./editor.ts";
import { chosen, isBusy } from "./elements.ts";
import { freeRoom, panelShows, type Drawing } from "./floating.ts";
import { Grips } from "./Grips.tsx";
import { NoteMore } from "./NoteMore.tsx";
import { usePanel } from "./panelShown.ts";
import { Preview } from "./Preview.tsx";
import { Soft } from "./Soft.tsx";
import { Reach } from "./Reach.tsx";
import { keepKeys } from "./scene.ts";
import { SelectionBar } from "./SelectionBar.tsx";
import { Along } from "../teach/Along.tsx";
import { RenderGuard } from "../ui/RenderGuard.tsx";

/** How far a question keeps off what stands at the edges of the canvas. */
const OFF = 8;

const between = (at: number, low: number, high: number) => Math.max(low, Math.min(at, high));

/** The box that `data-at` gives. */
function boxFrom(numbers: string): { x: number; y: number; width: number; height: number } {
  const [x = 0, y = 0, width = 0, height = 0] = numbers.split(" ").map(Number);
  return { x, y, width, height };
}

/** `onMore` opens the document at a stage, where there is one. `palette` says where the palette stands, or null when it does not show. `covered` is how much of the canvas lies under the chat, and `coveredLeft` under the document. */
type Props = { editor: Editor; bob: Bob; palette: Dock | null; covered: number; coveredLeft: number; onMore?: ((stage: number) => void) | undefined };
type Around = Pick<Props, "palette" | "covered" | "coveredLeft"> & { panel: boolean };

/** The drawing as it is now, for what goes by it. `isHeld`: the pointer has a grip or a new arrow, of which Excalidraw knows nothing. */
function drawingOn(editor: Editor, around: Around, isHeld: boolean): Drawing {
  const state = editor.getAppState();
  const { scrollX, scrollY, zoom, width, height, newElement, multiElement, selectedLinearElement: line } = state;
  const drawn = newElement?.id ?? multiElement?.id ?? (line?.isDragging ? line.elementId : null);
  return { elements: editor.getSceneElements(), selected: chosen(state), scrollX, scrollY, zoom: zoom.value, width, height, ...around, busy: isHeld || isBusy(state), drawn };
}

/**
 * The bar, the name field and the marks, or the arrow buttons. They are drawn again with every report of Excalidraw's and every
 * scroll. They ask the rules while React draws, where one that throws would take the canvas off the screen: only this goes then,
 * and the next report tries it again.
 */
function OverDrawing({ editor, around, isHeld, children }: { editor: Editor; around: Around; isHeld: boolean; children: (drawing: Drawing) => ReactNode }): ReactNode {
  const [, again] = useReducer((times: number) => times + 1, 0);
  const isBroken = useRef(false);
  const tries = useRef(0);
  useEffect(() => {
    const renew = () => {
      if (isBroken.current) tries.current += 1;
      isBroken.current = false;
      again();
    };
    const stops = [editor.onChange(renew), editor.onScrollChange(renew)];
    return () => {
      for (const stop of stops) stop();
    };
  }, [editor]);
  return (
    <RenderGuard key={tries.current} instead={null} onBroken={() => (isBroken.current = true)}>
      {children(drawingOn(editor, around, isHeld))}
    </RenderGuard>
  );
}

/**
 * What BOB shows over the canvas. A child with `data-on`, the id of an element, lies exactly over that element, and one with
 * `data-around` over all of the thing that the element is a part of. One with `data-over` has a size of its own: it stands over
 * the middle of what shows of the element, and always whole on the canvas. One with `data-at` lies over a box on the board, given
 * as its x, y, width and height, and `--zoom` tells what is in it how large the drawing shows. The places are written to the page
 * directly, not through React, so that everything keeps up while the learner drags and zooms.
 */
export function Layer({ editor, bob, palette, covered, coveredLeft, onMore }: Props): ReactNode {
  const layer = useRef<HTMLDivElement>(null);
  const view = useSyncExternalStore(bob.watch, bob.view);
  /** Whether a grip is dragged, or an arrow from one of the arrow buttons. */
  const [isHeld, setHeld] = useState(false);
  const panel = usePanel();
  const around = { palette, covered, coveredLeft, panel };
  const { selected, ask, tool, lit, proposed, pointed, spot, glow } = view;
  const asked = ask && editor.getSceneElements().find((e) => roleOf(e) === "group" && bobOf(e)?.owner === ask.owner);

  const place = () => {
    const idOf = ({ dataset }: HTMLElement) => dataset.on ?? dataset.over ?? dataset.around ?? dataset.at;
    const over = [...(layer.current?.children ?? [])].filter((child): child is HTMLElement => child instanceof HTMLElement && Boolean(idOf(child)));
    if (!over.length) return;
    const { scrollX, scrollY, zoom, ...canvas } = editor.getAppState();
    const elements = editor.getSceneElements();
    const live = new Map(elements.map((e) => [e.id, e]));
    layer.current?.style.setProperty("--zoom", String(zoom.value));
    for (const child of over) {
      const id = idOf(child) ?? "";
      const on = child.dataset.at ? boxFrom(id) : child.dataset.around ? placeOf(id, elements) : live.get(id);
      child.hidden = !on;
      if (!on) continue;
      const { left, top, width, height } = boxOnScreen(on, { scrollX, scrollY, zoom: zoom.value });
      if (child.dataset.over) {
        const room = freeRoom({ ...canvas, palette, covered, coveredLeft }, panelShows({ ...canvas, panel }));
        // Before it is measured: with the panel and the palette on a narrow canvas its buttons go into more rows.
        child.style.maxWidth = `${room.right - room.left - 2 * OFF}px`;
        const across = (Math.max(left, room.left) + Math.min(left + width, room.right)) / 2;
        const down = (Math.max(top, room.top) + Math.min(top + height, room.bottom)) / 2;
        const x = between(across - child.offsetWidth / 2, room.left + OFF, room.right - OFF - child.offsetWidth);
        const y = between(down - child.offsetHeight / 2, room.top + OFF, room.bottom - OFF - child.offsetHeight);
        child.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
        continue;
      }
      child.style.transform = `translate(${left}px, ${top}px)`;
      child.style.width = `${width}px`;
      child.style.height = `${height}px`;
    }
  };
  // What shows may have changed with every drawing of React's.
  useLayoutEffect(place);

  useEffect(() => {
    const stops = [editor.onChange(place), editor.onScrollChange(place)];
    return () => {
      for (const stop of stops) stop();
    };
  }, [editor, palette, covered, coveredLeft, panel]);

  useEffect(() => {
    // Scrolling and zooming go on while the pointer is over something of BOB's.
    const over = layer.current;
    const pass = (e: WheelEvent) => {
      e.preventDefault();
      over?.parentElement?.querySelector("canvas.interactive")?.dispatchEvent(new WheelEvent("wheel", e));
    };
    over?.addEventListener("wheel", pass, { passive: false });
    return () => over?.removeEventListener("wheel", pass);
  }, []);

  return (
    <div className={`layer${selected.bob ? " over-bob" : ""}${panel ? "" : " no-panel"}`} ref={layer} onKeyDown={keepKeys}>
      {/* First, so that it dims the drawing alone and nothing of what BOB shows over it. */}
      {spot && (
        <OverDrawing editor={editor} around={around} isHeld={isHeld}>
          {(drawing) => <Along spot={withTheirComments(spot, drawing.elements)} drawing={drawing} />}
        </OverDrawing>
      )}
      {/* Under all the others. A step that is taught has a light of its own, and while it shows nothing else is spoken of. */}
      {!spot && glow.length > 0 && (
        <OverDrawing editor={editor} around={around} isHeld={isHeld}>
          {(drawing) => <Soft glow={glow} drawing={drawing} />}
        </OverDrawing>
      )}
      {/* The two keys differ also for a copy: its rectangle and its owner have the same id. */}
      {selected.what === "group" && tool === "selection" && <Grips key={`grips ${selected.box.id}`} editor={editor} bob={bob} owner={selected.owner} on={selected.box.id} onHold={setHeld} />}
      {/* What an answer in the chat names, while the learner is on its name there. */}
      {lit.map((id) => (
        <div key={`lit ${id}`} className="lit" data-around={id} aria-hidden="true" />
      ))}
      <Preview proposed={spot ? null : proposed} pointed={pointed} />
      <OverDrawing editor={editor} around={around} isHeld={isHeld}>
        {(drawing) => <SelectionBar bob={bob} view={view} drawing={drawing} />}
      </OverDrawing>
      <OverDrawing editor={editor} around={around} isHeld={isHeld}>
        {(drawing) => <Reach editor={editor} bob={bob} view={view} drawing={drawing} onHold={setHeld} />}
      </OverDrawing>
      {onMore && (
        <OverDrawing editor={editor} around={around} isHeld={isHeld}>
          {(drawing) => <NoteMore tool={tool} drawing={drawing} onMore={onMore} />}
        </OverDrawing>
      )}
      {ask && asked && <AskDelete key={`ask ${ask.owner}`} bob={bob} ask={ask} over={asked.id} />}
    </div>
  );
}
