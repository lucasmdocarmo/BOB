import "./excalidrawAssets.ts";
import "@excalidraw/excalidraw/index.css";
import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type PointerEvent as ReactPointer, type ReactNode, type RefObject } from "react";
import { CaptureUpdateAction, Excalidraw, MainMenu, convertToExcalidrawElements, mutateElement, newElementWith, viewportCoordsToSceneCoords } from "@excalidraw/excalidraw";
import { landOn, toBodies, toFacing } from "./attach.ts";
import { PALETTE, iconFiles } from "./icons.ts";
import { GOOD_MS, frames } from "./meter.ts";
import { PIECE, TEXT, filling, pieceSkeletons, urlShortener, type El, type Finding, type Skeleton } from "./model.ts";
import { alone, partsOf, pressed } from "./nesting.ts";
import { badgeAt } from "./overlay.ts";

type ExcalidrawProps = ComponentProps<typeof Excalidraw>;
type Api = Parameters<NonNullable<ExcalidrawProps["excalidrawAPI"]>>[0];
type Elements = Parameters<NonNullable<ExcalidrawProps["onChange"]>>[0];
type Element = Elements[number];
type Arrow = Extract<Element, { type: "arrow" }>;
type Item = (typeof PALETTE)[number];
type Reading = ReturnType<typeof frames> & { count: number; pieces: number };

const PIECES = 80;
const ENDS = ["pointerup", "pointercancel", "blur"];
const CHECKLIST = [
  "Drag Region: everything inside moves with it.",
  "Undo once: everything is back.",
  "Drag one service: only it moves, and its arrows follow.",
  "Draw an arrow from Link cache to the icon of Links (drag, do not tap), then drag Links: the arrow follows.",
  "Drag a piece from the palette into Data, then drag Data: the new piece goes along.",
  "Zoom and scroll: badges and an open window stay on their pieces.",
  `Fill to ${PIECES} pieces, drag Region: smooth, and the meter's 95th percentile is at most ${GOOD_MS} ms.`,
];

/** No arrow is being drawn. Excalidraw 0.18.1 keeps one that a click has started when the tool changes, and then undo does nothing. */
const NOT_DRAWING = { multiElement: null, newElement: null, startBoundElement: null, selectedLinearElement: null };

let made = 0;
/** New for every piece and drawing. `crypto.randomUUID` is missing on the iPad, where the page is not served over https. */
const stamp = () => `${Date.now().toString(36)}-${(made += 1)}`;

const roleOf = (e: Element) => (e as El).customData?.bob?.role;

/** Excalidraw's own elements from descriptions of them. */
function make(skeletons: Skeleton[]): Element[] {
  const drawn = new Map(skeletons.map((s) => [s.id, s]));
  // Excalidraw checks the descriptions itself; the types it wants are its own.
  return convertToExcalidrawElements(skeletons as never, { regenerateIds: false }).map((e) => {
    // Converting pulls an arrow's ends in by half a pixel, which leaves a right-angle arrow slightly crooked.
    const arrow = e.type === "arrow" ? drawn.get(e.id)! : null;
    const place = arrow && { x: arrow.x, y: arrow.y, width: arrow.width, height: arrow.height, points: arrow.points };
    // No order of its own: Excalidraw gives new elements their place after the others.
    return { ...e, ...place, index: null } as unknown as Element;
  });
}

export function Trial() {
  const api = useRef<Api | null>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const latest = useRef<Elements>([]);
  const shift = useRef(false);
  const drawing = useRef<string | null>(null);
  const [first] = useState(() => {
    const { skeletons, findings } = urlShortener(stamp());
    return { elements: make(skeletons), findings };
  });
  const [findings, setFindings] = useState<Finding[]>(first.findings);
  const [reading, setReading] = useState<Reading | null>(null);
  const countPieces = () => latest.current.filter((e) => !e.isDeleted && roleOf(e) === "body").length;

  /** Puts the badges where their pieces are now. Written to the page directly, so they keep up while zooming. */
  const place = () => {
    const state = api.current?.getAppState();
    if (!state || !layer.current) return;
    const view = { scrollX: state.scrollX, scrollY: state.scrollY, zoom: state.zoom.value };
    for (const badge of layer.current.children as HTMLCollectionOf<HTMLElement>) {
      const body = latest.current.find((e) => e.id === badge.dataset.on && !e.isDeleted);
      badge.hidden = !body;
      if (!body) continue;
      const { left, top } = badgeAt(body, view);
      badge.style.transform = `translate(${left}px, ${top}px)`;
      // Its window opens towards the middle of the canvas.
      badge.dataset.side = left > state.width / 2 ? "left" : "right";
      badge.dataset.rise = top > state.height / 2 ? "up" : "down";
    }
  };
  useLayoutEffect(place, [findings]);

  /** Turns the ends of a right-angle arrow just drawn by hand to the sides that face each other. False if they do. */
  const turn = (id: string | null, elements: Elements) => {
    const arrow = elements.find((e): e is Arrow => e.id === id && !e.isDeleted && e.type === "arrow");
    const { start, end } = arrow ? toFacing(arrow, [...elements]) : {};
    if (!arrow || (!start && !end)) return false;
    // Excalidraw finds the route only for an arrow on the canvas, which it changes in place. Undo would mix that up with
    // the next change, so the arrow gets its old state back and the new one goes in like any other change from here.
    const before = { ...arrow };
    const sides = {
      ...(start && { startBinding: { ...arrow.startBinding, fixedPoint: start } }),
      ...(end && { endBinding: { ...arrow.endBinding, fixedPoint: end } }),
    };
    mutateElement(arrow, sides as never, false);
    const routed = { ...arrow };
    Object.assign(arrow, before);
    api.current?.updateScene({ elements: elements.map((e) => (e === arrow ? routed : e)), captureUpdate: CaptureUpdateAction.NEVER });
    return true;
  };

  /** Moves the ends of hand-drawn arrows that lie on an icon or a caption, or inside a body, to the body's edge. */
  const settle = (elements: Elements) => {
    const moves = toBodies([...elements]);
    if (!moves.length) return;
    const next = new Map<string, Element>(elements.map((e) => [e.id, e]));
    for (const { arrowId, end, bodyId } of moves) {
      const arrow = next.get(arrowId) as Arrow;
      const side = end === "start" ? "startBinding" : "endBinding";
      const old = next.get(arrow[side]!.elementId)!;
      const { binding, ...geometry } = landOn(arrow, end, next.get(bodyId)!);
      const changes = { ...geometry, [side]: { elementId: bodyId, ...binding }, ...(arrow.elbowed ? { fixedSegments: null } : {}) };
      const moved = newElementWith(arrow, changes as never) as Arrow;
      next.set(arrowId, moved);
      // Both sides know of a binding, so the old one forgets it, unless the arrow's other end is still there.
      if (moved.startBinding?.elementId !== old.id && moved.endBinding?.elementId !== old.id) {
        next.set(old.id, newElementWith(old, { boundElements: old.boundElements?.filter((b) => b.id !== arrowId) ?? null }));
      }
      const body = next.get(bodyId)!;
      if (!body.boundElements?.some((b) => b.id === arrowId)) {
        next.set(bodyId, newElementWith(body, { boundElements: [...(body.boundElements ?? []), { id: arrowId, type: "arrow" }] }));
      }
    }
    api.current?.updateScene({ elements: [...next.values()], captureUpdate: CaptureUpdateAction.NEVER });
  };

  const onChange: ExcalidrawProps["onChange"] = (elements, state) => {
    // Excalidraw opens at 100%, which cuts the drawing off on an iPad held upright.
    if (!latest.current.length) api.current?.scrollToContent(undefined, { fitToContent: true });
    latest.current = elements;
    place();
    const left = state.activeTool.type === "selection" ? state.multiElement : null;
    if (left) {
      // Started with a click and left there for the selection tool: it goes away.
      drawing.current = null;
      const rest = elements.map((e) => (e.id === left.id ? newElementWith(e, { isDeleted: true }) : e));
      api.current?.updateScene({ elements: rest, appState: NOT_DRAWING, captureUpdate: CaptureUpdateAction.NEVER });
      return;
    }
    const drawn = state.newElement ?? state.multiElement;
    if (drawn) drawing.current = drawn.id;
    else if (state.cursorButton === "up") {
      if (!turn(drawing.current, elements)) settle(elements);
      drawing.current = null;
    }
  };

  /** Excalidraw has chosen what is selected and has not started the drag, so what is selected here is what moves. */
  const onPointerDown: ExcalidrawProps["onPointerDown"] = (tool, down) => {
    const editor = api.current;
    if (!editor || tool.type !== "selection" || down.withCmdOrCtrl) return;
    const all: El[] = [...editor.getSceneElements()];
    const hit: El | null = down.hit.element;
    // React has not updated the state yet: this is what was selected before the press.
    const before = editor.getAppState();
    const selected = new Set(Object.keys(before.selectedElementIds));
    let taken = pressed(hit, all);
    if (taken && shift.current) for (const id of selected) taken.add(id);
    if (!taken && !shift.current) {
      // After a double click Excalidraw takes the parts of a piece one by one, and a drag would pull it apart.
      taken = hit && before.editingGroupId ? partsOf(hit, all) : alone(hit, all, selected);
    }
    if (!taken) return;
    const groups = all.filter((e) => taken.has(e.id) && e.groupIds.length).map((e) => e.groupIds[e.groupIds.length - 1]!);
    editor.updateScene({
      appState: {
        selectedElementIds: Object.fromEntries([...taken].map((id) => [id, true as const])),
        selectedGroupIds: Object.fromEntries(groups.map((id) => [id, true])),
        selectedLinearElement: null,
        editingGroupId: null,
      },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  };

  /** Times the frames of a drag on the canvas: those in which the pointer moved, and the next, which that move can slow. */
  const watch = (e: ReactPointer) => {
    shift.current = e.shiftKey;
    const times: number[] = [];
    let [last, moved, before] = [0, false, false];
    const tick = (now: number) => {
      if (last && (moved || before)) times.push(now - last);
      [last, moved, before] = [now, false, moved];
      frame = requestAnimationFrame(tick);
    };
    let frame = requestAnimationFrame(tick);
    const move = () => (moved = true);
    const end = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      for (const name of ENDS) window.removeEventListener(name, end);
      // Not for a click, which may move a little. Counted in time, so that a drag of a few slow frames shows too.
      if (times.reduce((sum, t) => sum + t, 0) >= 250) setReading({ ...frames(times), count: times.length, pieces: countPieces() });
    };
    window.addEventListener("pointermove", move);
    for (const name of ENDS) window.addEventListener(name, end);
  };

  const drop = (item: Item, clientX: number, clientY: number) => {
    const editor = api.current;
    const box = canvas.current?.getBoundingClientRect();
    if (!editor || !box || clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom) return;
    const { x, y } = viewportCoordsToSceneCoords({ clientX, clientY }, editor.getAppState());
    const piece = make(pieceSkeletons({ id: stamp(), kind: item.kind, name: item.name, x: x - PIECE.width / 2, y: y - PIECE.height / 2 }));
    editor.setActiveTool({ type: "selection" });
    editor.updateScene({ elements: [...editor.getSceneElementsIncludingDeleted(), ...piece], captureUpdate: CaptureUpdateAction.IMMEDIATELY });
  };

  const reset = () => {
    const editor = api.current;
    if (!editor) return;
    const fresh = urlShortener(stamp());
    editor.updateScene({
      elements: make(fresh.skeletons),
      appState: { ...NOT_DRAWING, selectedElementIds: {}, selectedGroupIds: {}, editingGroupId: null },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    editor.history.clear();
    editor.scrollToContent(undefined, { fitToContent: true });
    setFindings(fresh.findings);
    setReading(null);
  };

  const fill = () => {
    const editor = api.current;
    if (!editor) return;
    const all = editor.getSceneElementsIncludingDeleted();
    const region = all.find((e) => !e.isDeleted && roleOf(e) === "group" && (e as El).customData?.bob?.name === "Region");
    const { skeletons, width, height } = filling(region ?? { id: "", x: 0, y: 0, width: 0, height: 0 }, PIECES - countPieces(), stamp());
    if (!skeletons.length) return;
    const grown = all.map((e) => (e === region ? newElementWith(e, { width, height }) : e));
    editor.updateScene({ elements: [...grown, ...make(skeletons)], captureUpdate: CaptureUpdateAction.IMMEDIATELY });
    editor.scrollToContent(undefined, { fitToContent: true });
  };

  return (
    <div className="trial">
      <aside className="palette">
        <h1>Pieces</h1>
        {PALETTE.map((item) => (
          <div key={item.kind} className="item" onPointerDown={(e) => dragOut(e, item, drop)}>
            <img src={item.icon} alt="" draggable={false} />
            {item.name}
          </div>
        ))}
        <p>Drag one onto the canvas.</p>
      </aside>
      <main className="canvas" ref={canvas}>
        <div className="editor" onPointerDownCapture={watch}>
          <Excalidraw
            initialData={{
              elements: first.elements,
              files: Object.fromEntries(iconFiles().map((f) => [f.id, f])) as never,
              appState: {
                viewBackgroundColor: "#121212",
                currentItemStrokeColor: TEXT,
                currentItemRoughness: 0,
                currentItemStrokeWidth: 1,
                currentItemArrowType: "elbow",
              },
              scrollToContent: true,
            }}
            excalidrawAPI={(editor) => {
              api.current = editor;
            }}
            onChange={onChange}
            onScrollChange={place}
            onPointerDown={onPointerDown}
            // Real colours on a dark canvas. Excalidraw's dark theme only inverts the drawing with a filter.
            theme="light"
            langCode="en"
            // Undo works right after a press on the page's own buttons and palette too.
            handleKeyboardGlobally
            aiEnabled={false}
            validateEmbeddable={false}
            onLinkOpen={(_element, event) => event.preventDefault()}
            UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, export: false, saveAsImage: false, toggleTheme: null } }}
          >
            {/* Without Excalidraw's own menu, whose items lead to its websites. */}
            <MainMenu>
              <MainMenu.DefaultItems.ClearCanvas />
            </MainMenu>
          </Excalidraw>
        </div>
        <Badges layer={layer} canvas={canvas} findings={findings} onDismiss={(gone) => setFindings((all) => all.filter((f) => f !== gone))} />
      </main>
      <footer className="bar">
        <div className="tools">
          <button onClick={reset}>Reset</button>
          <button onClick={fill}>Fill to {PIECES} pieces</button>
          <Meter reading={reading} />
        </div>
        <ol className="checklist">
          {CHECKLIST.map((line) => (
            <li key={line}>
              <label>
                <input type="checkbox" /> {line}
              </label>
            </li>
          ))}
        </ol>
      </footer>
    </div>
  );
}

function Meter({ reading }: { reading: Reading | null }) {
  if (!reading) return <output className="meter">Drag something on the canvas to time its frames.</output>;
  const good = reading.p95 <= GOOD_MS;
  return (
    <output className="meter" data-good={good}>
      <b>{good ? "Smooth enough" : "Too slow"}</b> 95th percentile {reading.p95.toFixed(1)} ms (limit {GOOD_MS}), median {reading.median.toFixed(1)}, worst{" "}
      {reading.worst.toFixed(1)}, over {reading.count} frames with {reading.pieces} pieces
    </output>
  );
}

/**
 * Follows the pointer itself instead of using the browser's drag and drop, whose events Tauri's window takes for files
 * dropped from outside. So it works alike in the window and with a finger.
 */
function dragOut(e: ReactPointer, item: Item, drop: (item: Item, x: number, y: number) => void) {
  if (e.button !== 0) return;
  e.preventDefault();
  const { pointerId } = e;
  const ghost = new Image(PIECE.icon, PIECE.icon);
  ghost.src = item.icon;
  ghost.className = "ghost";
  const move = (m: PointerEvent) => {
    if (m.pointerId === pointerId) ghost.style.transform = `translate(${m.clientX - PIECE.icon / 2}px, ${m.clientY - PIECE.icon / 2}px)`;
  };
  const end = () => {
    ghost.remove();
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", end);
    window.removeEventListener("blur", end);
  };
  const up = (u: PointerEvent) => {
    if (u.pointerId !== pointerId) return;
    end();
    drop(item, u.clientX, u.clientY);
  };
  move(e.nativeEvent);
  document.body.append(ghost);
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", end);
  window.addEventListener("blur", end);
}

type BadgesProps = { layer: RefObject<HTMLDivElement | null>; canvas: RefObject<HTMLDivElement | null>; findings: Finding[]; onDismiss: (f: Finding) => void };

/** The findings, over the canvas. `Trial` places them; this only says what each shows. */
function Badges({ layer, canvas, findings, onDismiss }: BadgesProps) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  useEffect(() => {
    // Scrolling and zooming go on when the pointer is over a badge or a window.
    const over = layer.current!;
    const pass = (e: WheelEvent) => {
      e.preventDefault();
      canvas.current?.querySelector("canvas.interactive")?.dispatchEvent(new WheelEvent("wheel", e));
    };
    over.addEventListener("wheel", pass, { passive: false });
    return () => over.removeEventListener("wheel", pass);
  }, []);
  return (
    <div className="badges" ref={layer}>
      {findings.map((f) => {
        const id = f.bodyId;
        const open = hovered === id || pinned === id;
        return (
          <div
            key={id}
            data-on={id}
            className="badge"
            data-level={f.level}
            data-open={open}
            onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(id)}
            onPointerLeave={() => setHovered(null)}
          >
            <button className="mark" aria-expanded={open} onClick={() => setPinned(pinned === id ? null : id)}>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                {MARKS[f.level]}
              </svg>
              {f.level}
            </button>
            {open && (
              <div className="window">
                <button className="dismiss" aria-label="Dismiss" title="Dismiss. Reset brings it back." onClick={() => onDismiss(f)}>
                  x
                </button>
                <h2>
                  <span>{f.level}</span> {f.title}
                </h2>
                <dl>
                  <dt>Why</dt>
                  <dd>{f.why}</dd>
                  <dt>Fix</dt>
                  <dd>{f.fix}</dd>
                  <dt>Hook</dt>
                  <dd>"{f.hook}"</dd>
                </dl>
                <p>
                  {["Explain", "Trade-offs", "Show fix", "I disagree"].map((name) => (
                    <button key={name} disabled title="Not part of this trial">
                      {name}
                    </button>
                  ))}
                </p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** A shape for each level, so it never shows by colour alone. */
const MARKS: Record<Finding["level"], ReactNode> = {
  warning: <path d="M8 1.5 15 14H1z" />,
  mistake: <path d="M8 1 15 8l-7 7-7-7z" />,
  critical: <path d="M5 1h6l4 4v6l-4 4H5l-4-4V5z" />,
};
