// An answer of Claude's on the screen. text.ts reads it as blocks, and React writes every word as text: no HTML gets in here.
import { memo, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from "react";
import type { Bob } from "../canvas/bob.ts";
import { keepFocus } from "../canvas/field.ts";
import type { Mark } from "../pieces/proposed.ts";
import { blocksOf, type Block, type Inline } from "./text.ts";

/** Has the drawing show, with room beside the document for this element or these marks, and then does something on it. */
export type ToBoard = (what: string | readonly Mark[], then: () => void) => void;

/**
 * `parts` says which element each id in the text means. `coming`: the end of the text is still on its way. `bob` is null while there
 * is no canvas.
 */
type Props = { text: string; parts: Readonly<Record<string, string>>; bob: Bob | null; toBoard: ToBoard; coming?: boolean };
type With = Pick<Props, "parts" | "bob" | "toBoard">;

/** A part of the board that the answer names. On its name a ring lies around it, and a click goes to it. Once it is erased, its name is a word like any other. */
function Part({ words, element, bob, toBoard }: { words: string; element: string; bob: Bob } & Pick<Props, "toBoard">): ReactNode {
  const isThere = useSyncExternalStore(bob.watchDrawing, () => bob.has(element));
  const isLit = useRef(false);
  const light = (on: boolean) => {
    if (on === isLit.current) return;
    isLit.current = on;
    bob.light(on ? [element] : []);
  };
  // The name can go while the pointer is on it: with the panel, with the chat, or with what it stands for.
  useEffect(
    () => () => {
      if (isLit.current) bob.light([]);
      isLit.current = false;
    },
    [bob, element, isThere],
  );
  if (!isThere) return words;
  return (
    <button
      type="button"
      className="part-name"
      title="Show it on the board"
      onMouseDown={keepFocus}
      onMouseEnter={() => light(true)}
      onMouseLeave={() => light(false)}
      onFocus={() => light(true)}
      onBlur={() => light(false)}
      onClick={() => toBoard(element, () => bob.goTo(element))}
    >
      {words}
    </button>
  );
}

function Words({ of, ...on }: With & { of: readonly Inline[] }): ReactNode {
  return of.map((each, at) => {
    if (typeof each === "string") return each;
    if ("bold" in each) return <strong key={at}><Words of={each.bold} {...on} /></strong>;
    if ("italic" in each) return <em key={at}><Words of={each.italic} {...on} /></em>;
    if ("code" in each) return <code key={at}>{each.code}</code>;
    const element = Object.hasOwn(on.parts, each.part) ? on.parts[each.part] : undefined;
    return element !== undefined && on.bob ? <Part key={at} words={each.words} element={element} bob={on.bob} toBoard={on.toBoard} /> : each.words;
  });
}

function Blocks({ blocks, ...on }: With & { blocks: readonly Block[] }): ReactNode {
  return blocks.map((block, at) => {
    switch (block.is) {
      case "text":
        return <p key={at}><Words of={block.of} {...on} /></p>;
      case "heading":
        return <h3 key={at}><Words of={block.of} {...on} /></h3>;
      case "code":
        // The keyboard can scroll what is wider than the panel.
        return <pre key={at} tabIndex={0} role="group" aria-label="Code"><code>{block.text}</code></pre>;
      case "list": {
        const items = block.items.map(({ of, under }, n) => (
          <li key={n}>
            <Words of={of} {...on} />
            <Blocks blocks={under} {...on} />
          </li>
        ));
        return block.ordered ? <ol key={at} start={block.start}>{items}</ol> : <ul key={at}>{items}</ul>;
      }
      case "table":
        return (
          <div key={at} className="table" tabIndex={0} role="group" aria-label="Table">
            <table>
              <thead>
                <tr>{block.head.map((cell, n) => <th key={n} scope="col"><Words of={cell} {...on} /></th>)}</tr>
              </thead>
              <tbody>
                {block.rows.map((row, n) => (
                  <tr key={n}>{row.map((cell, m) => <td key={m}><Words of={cell} {...on} /></td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        );
    }
  });
}

export const Answer = memo(function Answer({ text, parts, bob, toBoard, coming = false }: Props): ReactNode {
  const blocks = useMemo(() => blocksOf(text, coming), [text, coming]);
  return (
    <div className="answer">
      <Blocks blocks={blocks} parts={parts} bob={bob} toBoard={toBoard} />
    </div>
  );
});
