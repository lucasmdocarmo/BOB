// A group at another size: its rectangle, and the arrows that are attached to it. What lies in it stays where it is.
import { drawnPoints, type Box, type Point } from "../pieces/bob.ts";
import { along } from "../pieces/aim.ts";
import { onMiddle, through } from "../pieces/follow.ts";
import { newElementWith } from "./editor.ts";
import { holdersOf, type Arrow, type Element, type Elements } from "./elements.ts";
import { meanwhile, routedAnyhow, type Bindings } from "./linking.ts";

type Place = Omit<Box, "id">;

/** `all` with the group at `box`. The group must be on the canvas: Excalidraw finds the way of a right-angle arrow only there. */
export function groupAt(box: Place, group: Element, all: Elements): Elements {
  const next = new Map<string, Element>([[group.id, newElementWith(group, box as never)]]);
  const held = all.filter((e): e is Arrow => e.type === "arrow" && !e.isDeleted && holdersOf(e).includes(group.id));
  for (const arrow of held) {
    // The ends at the group go as far as the side they lie at.
    const points = drawnPoints(arrow);
    const [start, end] = holdersOf(arrow);
    if (start === group.id) points[0] = along(points[0]!, group, box);
    if (end === group.id) points[points.length - 1] = along(points.at(-1)!, group, box);
    const moved = arrow.elbowed ? rerouted(arrow, points, group, box, all) : newElementWith(arrow, through(points) as never);
    next.set(arrow.id, moved);
    for (const word of all) if (word.type === "text" && word.containerId === arrow.id) next.set(word.id, newElementWith(word, onMiddle(word, drawnPoints(moved as Arrow))));
  }
  return all.map((e) => next.get(e.id) ?? e);
}

/** A right-angle arrow between the first and the last of these points, with the group at `box`. */
function rerouted(arrow: Arrow, points: readonly Point[], group: Element, box: Place, all: Elements): Element {
  const ends = [points[0]!, points.at(-1)!].map(([x, y]) => [x - arrow.x, y - arrow.y]);
  // It keeps an end as shares of the group's sides.
  const held = (binding: Arrow["startBinding"], [x, y]: Point) =>
    binding && { ...binding, ...(binding.elementId === group.id && { fixedPoint: [(x - box.x) / box.width, (y - box.y) / box.height] }) };
  const to = { points: ends, startBinding: held(arrow.startBinding, points[0]!), endBinding: held(arrow.endBinding, points.at(-1)!) };
  return meanwhile([[group, box]], () => routedAnyhow(arrow, all, to as unknown as Bindings));
}
