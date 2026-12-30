import assert from "node:assert/strict";
import { test } from "node:test";
import { bobOf, roleOf } from "../../src/pieces/bob.ts";
import { withIcons } from "../../src/pieces/icons.ts";
import { applied, tidy } from "../../src/pieces/tidy.ts";
import { AROUND, arrow, board, by, group, made, piece, shape } from "./help/elements.mjs";

/** What a pack says: another file than the pieces were stored with. */
const packed = (body) => `icon-aws-${body.catalogue}`;
const asStored = (body) => `icon-${body.catalogue}`;

/** These elements with one of them changed. */
const having = (all, id, more) => all.map((e) => (e.id === id ? { ...e, ...more } : e));
/** Says that every element but these is the very object that it was. */
function same(before, after, but = []) {
  assert.equal(after.length, before.length);
  for (const [n, e] of before.entries()) if (!but.includes(e.id)) assert.equal(after[n], e, `${e.id} is another object`);
}

test("the icon of a piece gets the file that its body's entry has now, and nothing else changes", () => {
  const all = board(group("g", -20, -40, 400, 200), piece("p", 0, 0), piece("q", 200, 0), arrow("a", "p-body", "q-body"));
  const before = structuredClone(all);
  const now = withIcons(all, packed);
  assert.deepEqual(all, before, "what it is given stays as it is");
  assert.notEqual(now, all);
  same(all, now, ["p-icon", "q-icon"]);
  for (const id of ["p-icon", "q-icon"]) assert.deepEqual(by(now, id), { ...by(all, id), fileId: "icon-aws-cache" });
});

test("an icon that shows the right file already is left alone", () => {
  const all = board(piece("p", 0, 0), piece("q", 200, 0));
  same(all, withIcons(all, asStored));
  // Of two pieces only the one that shows another file is new.
  const half = having(all, "q-icon", { fileId: "icon-aws-gone" });
  const now = withIcons(half, asStored);
  same(half, now, ["q-icon"]);
  assert.equal(by(now, "q-icon").fileId, "icon-cache");
});

test("each icon goes by its own body", () => {
  const all = board(piece("p", 0, 0), piece("q", 200, 0));
  const other = having(all, "q-body", { customData: { bob: { ...bobOf(by(all, "q-body")), catalogue: "queue" } } });
  const now = withIcons(other, packed);
  assert.deepEqual([by(now, "p-icon").fileId, by(now, "q-icon").fileId], ["icon-aws-cache", "icon-aws-queue"]);
  // Two pieces with one owner, as a copy has it until it is given its own: the icon goes with the body of its group.
  const copy = piece("p", 200, 0).map((e) => ({ ...e, id: `${e.id}-copy`, groupIds: ["made-up"] }));
  const twins = having([...piece("p", 0, 0), ...copy], "p-body-copy", { customData: { bob: { ...bobOf(copy[2]), catalogue: "queue" } } });
  const both = withIcons(twins, packed);
  assert.deepEqual([by(both, "p-icon").fileId, by(both, "p-icon-copy").fileId], ["icon-aws-cache", "icon-aws-queue"]);
});

test("what no body decides stays the same: a lost icon, a picture of the learner's, what is erased, and what a newer BOB wrote", () => {
  const all = board(piece("p", 0, 0));
  const newer = (id) => having(all, id, { customData: { bob: { ...by(all, id).customData.bob, v: 2 } } });
  const boards = {
    "an icon without a body": all.filter((e) => e.id !== "p-body"),
    "a picture of the learner's": [shape("own", 0, 0, 80, 60, { type: "image", fileId: "f00d", status: "saved" }), shape("bare", 0, 0, 80, 60, { type: "image", fileId: "icon-aws-cache" })],
    "an erased icon": having(all, "p-icon", { isDeleted: true }),
    "an icon whose body is erased": having(all, "p-body", { isDeleted: true }),
    "an icon of a newer BOB": newer("p-icon"),
    "an icon whose body a newer BOB wrote": newer("p-body"),
    "a board with nothing on it": [],
  };
  for (const [what, elements] of Object.entries(boards)) {
    assert.ok(elements.length === 0 || elements.some((e) => e.type === "image"), what);
    same(elements, withIcons(elements, packed));
  }
});

test("the icon of a body that a newer BOB wrote does not go by another body with the same owner", () => {
  const copy = piece("p", 200, 0).map((e) => ({ ...e, id: `${e.id}-copy`, groupIds: ["made-up"] }));
  copy[0].fileId = "icon-queue";
  copy[2].customData = { bob: { ...bobOf(copy[2]), catalogue: "queue", v: 2 } };
  const all = board(piece("p", 0, 0), copy);
  const now = withIcons(all, packed);
  assert.deepEqual([by(now, "p-icon").fileId, by(now, "p-icon-copy").fileId], ["icon-aws-cache", "icon-queue"]);
  same(all, now, ["p-icon"]);
});

test("an icon goes by the same body as in `tidy`, however two pieces with one owner lie in groups", () => {
  const around = { ...AROUND, iconOf: packed };
  const [icon, , body] = piece("p", 0, 0);
  const part = (e, id, groupIds, more = {}) => ({ ...e, id, groupIds, customData: { bob: { ...bobOf(e), ...more } } });
  const places = [["p-parts"], ["made-up"], []];
  let boards = 0;
  for (const one of places) for (const two of places) for (const iconOne of places) for (const iconTwo of places) {
    for (const [v, w] of [[1, 1], [1, 2], [2, 1], [2, 2]]) {
      const all = board(
        part(body, "one", one, { v }),
        part(body, "two", two, { v: w, catalogue: "queue" }),
        part(icon, "icon-one", iconOne),
        part(icon, "icon-two", iconTwo),
        part(body, "other", [], { v: 2, owner: "q" }),
      );
      const [now, tidied] = [withIcons(all, packed), applied(all, tidy(all, around), made)];
      for (const id of ["icon-one", "icon-two"]) {
        // A second icon of one body is erased there, and nobody sees which file it had.
        if (!by(tidied, id).isDeleted) assert.equal(by(now, id).fileId, by(tidied, id).fileId, JSON.stringify({ id, one, v, two, w, iconOne, iconTwo }));
      }
      boards++;
    }
  }
  assert.equal(boards, 324);
});

test("only an icon is asked for, once for each piece", () => {
  const asked = [];
  const all = board(group("g", -20, -40, 400, 200), piece("p", 0, 0), piece("q", 200, 0));
  withIcons(all, (body) => {
    asked.push(body);
    return "icon-cache";
  });
  assert.deepEqual(asked, all.filter((e) => roleOf(e) === "body").map(bobOf));
});
