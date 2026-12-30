// Elements as the rules meet them on the canvas, for every test of `src/pieces`. Pieces and groups are made from BOB's own
// descriptions, so a test never works on a piece that the app would not make.
import { wrongs } from "../../../src/pieces/check.ts";
import { groupSkeletons } from "../../../src/pieces/group.ts";
import { LOOKS } from "../../../src/pieces/look.ts";
import { pieceSkeletons } from "../../../src/pieces/piece.ts";
import { applied, tidy } from "../../../src/pieces/tidy.ts";

const { ink: INK, outer, tagText } = LOOKS.dark;
const plain = () => ({ angle: 0, locked: false, isDeleted: false, groupIds: [], boundElements: [] });

/** Every letter is 7 wide and every line 16 high. */
export const measured = (text) => {
  const lines = text.split("\n");
  return { width: 7 * Math.max(...lines.map((line) => line.length)), height: 16 * lines.length };
};

/** One description as the elements that Excalidraw makes of it: a tag gives two, itself and its title. */
export function made(skeleton) {
  const { label, ...own } = structuredClone(skeleton);
  if (own.type === "text") {
    const size = measured(own.text);
    const x = own.textAlign === "center" ? own.x - size.width / 2 : own.x;
    return [{ ...plain(), containerId: null, originalText: own.text, ...own, ...size, x }];
  }
  if (own.type === "image") return [{ ...plain(), scale: [1, 1], crop: null, ...own }];
  if (!label) return [{ ...plain(), ...own }];
  // Excalidraw leaves 5 beside a label. This is the tag as BOB leaves it, with 10.
  const size = measured(label.text);
  const title = { ...plain(), originalText: label.text, ...label, ...size, type: "text", x: own.x + 10, y: own.y + (own.height - size.height) / 2, containerId: own.id };
  return [{ ...plain(), ...own, width: size.width + 20, boundElements: [{ id: title.id, type: "text" }] }, title];
}

/** The parts of a piece, its body last, with the icon 24 to the right of (x, y) and its top there. `more` changes the body, `own` is what else is asked for. */
export function piece(owner, x, y, more = {}, own = {}) {
  const known = { owner, catalogue: "cache", kind: "cache", generic: null, technology: null, label: "Cache", icon: "icon-cache", ink: INK, ...own };
  const parts = pieceSkeletons({ ...known, measure: measured, x: x + 48, y: y + 24 }).flatMap(made);
  Object.assign(parts.at(-1), structuredClone(more));
  return parts;
}

/** The rectangle, the tag and the title of a group. `more` changes the rectangle; the title says the label it is given there. */
export function group(owner, x, y, width, height, more = {}) {
  const { group: type = "plain", label = "Group" } = more.customData?.bob ?? {};
  const parts = groupSkeletons({ owner, group: type, label, x, y, width, height, ...outer, tagText }).flatMap(made);
  Object.assign(parts[0], structuredClone(more));
  return parts;
}

/** One right-angle arrow attached to these ids, `null` for a free end. */
export function arrow(id, fromId, toId, more = {}) {
  const on = (elementId, share) => elementId && { elementId, fixedPoint: [share, 0.5], focus: 0, gap: 0 };
  return {
    ...plain(), id, type: "arrow", x: 0, y: 0, width: 10, height: 0, points: [[0, 0], [10, 0]], elbowed: true, strokeColor: INK, strokeStyle: "solid",
    startBinding: on(fromId, 1.05), endBinding: on(toId, -0.05), ...structuredClone(more),
  };
}

/** One rectangle that is not BOB's. */
export const shape = (id, x, y, width, height, more = {}) => ({
  ...plain(), id, type: "rectangle", x, y, width, height, strokeColor: INK, backgroundColor: "transparent", ...structuredClone(more),
});

export const by = (all, id) => all.find((e) => e.id === id);

/** One board of all these, single elements or lists of them. Every arrow is listed by what it is attached to. */
export function board(...things) {
  const all = things.flat();
  for (const each of all.filter((e) => e.type === "arrow")) {
    for (const id of new Set([each.startBinding?.elementId, each.endBinding?.elementId])) by(all, id)?.boundElements.push({ id: each.id, type: "arrow" });
  }
  return all;
}

export const AROUND = { look: "dark", tool: "selection", iconOf: (body) => `icon-${body.catalogue}`, measure: measured, empty: "icon" };
export const fixed = (all, around = AROUND) => applied(all, tidy(all, around), made);

/** Throws what is not whole on a board. */
export function whole(all, around) {
  const found = wrongs(all, around);
  if (found.length) throw new Error(found.join("; "));
}

/** How bright a colour written as #rrggbb is, from 0 for black to 1 for white: WCAG's relative luminance. */
function luminance(colour) {
  const [red, green, blue] = [1, 3, 5].map((at) => {
    const share = parseInt(colour.slice(at, at + 2), 16) / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** How well one colour is read on another, from 1 to 21. */
export function contrast(a, b) {
  const [dark, light] = [luminance(a), luminance(b)].sort((one, other) => one - other);
  return (light + 0.05) / (dark + 0.05);
}
