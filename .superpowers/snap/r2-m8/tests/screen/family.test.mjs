import assert from "node:assert/strict";
import { test } from "node:test";
import { ENTRIES } from "../../src/catalogue/catalogue.ts";
import { bobOf, roleOf } from "../../src/pieces/bob.ts";
import { FAMILIES, colouredByKind, familiesOn, familyColours, familyOf, familyOfKind } from "../../src/pieces/family.ts";
import { LOOKS } from "../../src/pieces/look.ts";
import { inksOn } from "../../src/pieces/ink.ts";
import { arranged, outlineShape } from "../../src/pieces/piece.ts";
import { applied, tidy } from "../../src/pieces/tidy.ts";
import { AROUND as ICONS, arrow, board, by, contrast, fixed, group, made, piece, shape, whole } from "./help/elements.mjs";

const AROUND = { ...ICONS, empty: "drawn" };
const KINDS = {
  client: "user client browser mobile",
  net: "dns cdn api-gateway load-balancer reverse-proxy ingress rate-limiter realtime-gateway",
  service: "service worker scheduled-job batch-job function container vm ml-model stream-processing batch-processing workflow coordination platform-tool container-registry",
  store: "database sql document-db key-value wide-column graph-db search time-series vector-db object-storage warehouse file-storage",
  cache: "cache",
  queue: "queue event-log pubsub",
  watch: "metrics logs traces dashboards alerts",
  secure: "firewall sign-in permissions secrets keys",
};
const REDIS = { catalogue: "redis", kind: "cache", generic: "cache", technology: "Redis", label: "Seats" };
const KAFKA = { catalogue: "kafka", kind: "messaging", generic: "event-log", technology: "Apache Kafka", label: "Orders" };
const drawn = (owner, x, more = {}, own = {}) => piece(owner, x, 0, {}, { shown: "drawn", ink: LOOKS.light.ink, ...REDIS, ...more, ...own });
const LIGHT = { ...AROUND, look: "light" };
const DARK = { ...AROUND, look: "dark" };
const turned = (all, around) => applied(all, tidy(all, { ...around, turned: true }), made);
const paint = (all, id) => (({ strokeColor, backgroundColor }) => ({ line: strokeColor, fill: backgroundColor }))(by(all, id));
const live = (all) => all.filter((e) => !e.isDeleted);
/** As BOB drew a piece before there were families: in ink, thin, and with a line that does not close. */
const fromBefore = (parts) =>
  parts.map((e) => {
    if (roleOf(e) !== "outline") return e;
    const { points } = outlineShape(bobOf(parts.at(-1)), e);
    const at = points && { points: points.map(([x, y]) => [x - points[0][0], y - points[0][1]]) };
    return { ...e, ...at, strokeColor: LOOKS.light.ink, backgroundColor: "transparent", strokeWidth: 1, roughness: 1, roundness: null };
  });

test("every generic part of the catalogue has the family of the table", () => {
  const wanted = new Map(Object.entries(KINDS).flatMap(([family, ids]) => ids.split(" ").map((id) => [id, family])));
  const generic = ENTRIES.filter((e) => e.generic === null).map((e) => e.id);
  for (const id of generic) assert.equal(familyOfKind(id), wanted.get(id) ?? "other", id);
  for (const id of wanted.keys()) assert.ok(generic.includes(id), id);
  assert.deepEqual(generic.filter((id) => familyOfKind(id) === "other"), ["external-service", ...generic.filter((id) => id.startsWith("flow-"))]);
});

test("a technology has the family of its part, and one that is gone that of its kind", () => {
  assert.equal(familyOf({ catalogue: "redis", kind: "cache", generic: "cache" }), "cache");
  assert.equal(familyOf({ catalogue: "gone", kind: "messaging", generic: "gone-too" }), "queue");
  assert.equal(familyOf({ catalogue: "pack-aws-thing", kind: "unknown", generic: null }), "other");
});

test("every line can be seen on its fill and its board, and every name read on the fill", () => {
  assert.equal(FAMILIES.length, 9);
  for (const look of ["light", "dark"]) {
    const { ink, canvas } = LOOKS[look];
    for (const { id } of FAMILIES) {
      const { line, fill } = familyColours(look, id);
      assert.ok(contrast(line, fill) >= 3 && contrast(line, canvas) >= 3, `${look} ${id}: the line`);
      assert.ok(contrast(ink, fill) >= 4.5, `${look} ${id}: the name`);
    }
  }
});

test("a drawn piece has the line and the fill of its family, rough and strong", () => {
  const all = drawn("a", 0);
  const outline = by(all, "a-outline");
  assert.deepEqual(paint(all, "a-outline"), familyColours("light", "cache"));
  assert.deepEqual([outline.fillStyle, outline.roughness, outline.strokeWidth], ["solid", 2, 2]);
  assert.equal(by(all, "a-caption").strokeColor, LOOKS.light.ink);
  assert.deepEqual(outline.points[0], outline.points.at(-1), "only a closed line has a fill");
  assert.deepEqual(tidy(all, LIGHT), { fixes: [], order: null });
});

test("the families turn with the board and back, and a colour of the learner stays", () => {
  const all = [...drawn("a", 0), ...drawn("b", 300)];
  Object.assign(by(all, "b-outline"), { strokeColor: "#e03131", backgroundColor: "#ffc9c9" });
  const dark = turned(all, DARK);
  assert.deepEqual(paint(dark, "a-outline"), familyColours("dark", "cache"));
  assert.equal(by(dark, "a-caption").strokeColor, LOOKS.dark.ink);
  assert.deepEqual(paint(dark, "b-outline"), { line: "#e03131", fill: "#ffc9c9" });
  whole(dark, DARK);
  const light = turned(dark, LIGHT);
  assert.deepEqual(light, turned(all, LIGHT));
  assert.deepEqual(paint(light, "a-outline"), familyColours("light", "cache"));
});

test("a name is read on the fill of its piece, whatever lies under that", () => {
  const under = shape("s", -100, -100, 500, 400, { backgroundColor: "#1a1a1a", fillStyle: "solid" });
  const all = fixed([under, ...drawn("a", 0)], LIGHT);
  assert.equal(by(all, "a-caption").strokeColor, LOOKS.light.ink);
});

test("a piece that is swapped has the colours of its new kind", () => {
  const all = drawn("a", 0);
  Object.assign(bobOf(by(all, "a-body")), KAFKA);
  const next = fixed(all, LIGHT);
  const [outline, ...more] = live(next).filter((e) => roleOf(e) === "outline");
  assert.equal(more.length, 0);
  assert.deepEqual(paint(next, outline.id), familyColours("light", "queue"));
  whole(next, LIGHT);
});

test("a swap keeps what the learner has set on the outline, also when its shape is another", () => {
  const all = drawn("a", 0);
  Object.assign(by(all, "a-outline"), { strokeColor: "#e03131", strokeWidth: 4 });
  Object.assign(bobOf(by(all, "a-body")), { ...KAFKA, catalogue: "service", kind: "compute", generic: null });
  const outline = live(fixed(all, LIGHT)).find((e) => roleOf(e) === "outline");
  assert.deepEqual([outline.type, outline.strokeColor, outline.strokeWidth, outline.backgroundColor], ["rectangle", "#e03131", 4, familyColours("light", "service").fill]);
});

test("a copy has the colours of its kind, also on a board of the other look", () => {
  const copy = drawn("a", 0).map((e) => ({ ...e, id: `${e.id}-2`, x: e.x + 300, groupIds: ["copied"] }));
  const all = fixed([...drawn("a", 0), ...copy], DARK);
  for (const id of ["a-outline", "a-outline-2"]) assert.deepEqual(paint(all, id), familyColours("dark", "cache"));
  whole(all, DARK);
});

const old = () => {
  const service = { catalogue: "service", kind: "compute", generic: null, technology: null, label: "Booking" };
  // Their bodies get the size that they had by the first pass of the rules.
  const pieces = [drawn("a", 0), drawn("b", 300, KAFKA), drawn("c", 600, service)].flatMap((parts) => fixed(fromBefore(parts), LIGHT));
  const line = { strokeColor: LOOKS.light.ink, strokeWidth: 1, roughness: 1, roundness: null };
  return board(group("g", -100, -200, 1000, 90, { strokeWidth: 1, roughness: 1 }), pieces, arrow("x", "a-body", "c-body", line), arrow("thick", "a-body", "b-body", { ...line, strokeWidth: 4 }), shape("s", 0, 400, 50, 50, { strokeWidth: 1, roughness: 1 }));
};

test("a board from before stays as it is", () => {
  const all = fixed(old(), LIGHT);
  assert.deepEqual(paint(all, "a-outline"), { line: LOOKS.light.ink, fill: "transparent" });
  assert.deepEqual(tidy(all, LIGHT), { fixes: [], order: null });
  assert.deepEqual(familiesOn(all), []);
  const dark = turned(all, DARK);
  assert.deepEqual(paint(dark, "a-outline"), { line: LOOKS.dark.ink, fill: "transparent" });
  assert.deepEqual(turned(dark, LIGHT), turned(all, LIGHT));
  // Its pieces change with a swap as before: in the ink of the board.
  Object.assign(bobOf(by(all, "a-body")), KAFKA);
  const outline = by(fixed(all, LIGHT), "a-outline");
  assert.deepEqual([outline.strokeColor, outline.backgroundColor, outline.strokeWidth, outline.roughness], [LOOKS.light.ink, "transparent", 1, 1]);
});

test("a board from before that shows its icons for a while comes back as it was", () => {
  const all = fixed(old(), LIGHT);
  const to = (now, shown) => applied(now, tidy(now, { ...LIGHT, shown }), made);
  const back = to(to(all, "icon"), "drawn");
  for (const id of ["a-outline", "x", "thick", "g-group"]) assert.deepEqual([by(back, id).strokeWidth, by(back, id).roughness], [by(all, id).strokeWidth, by(all, id).roughness], id);
});

test("colour by kind gives a board from before its families and its lines, and leaves what the learner has set", () => {
  const all = fixed(old(), LIGHT);
  by(all, "c-outline").strokeColor = "#e03131";
  const next = all.map((e) => ({ ...e, ...colouredByKind(all, "light").get(e.id) }));
  const tidied = fixed(next, LIGHT);
  assert.deepEqual(paint(tidied, "a-outline"), familyColours("light", "cache"));
  assert.deepEqual(paint(tidied, "b-outline"), familyColours("light", "queue"));
  assert.deepEqual(by(tidied, "c-outline"), by(all, "c-outline"), "coloured by hand");
  const line = (id) => [by(tidied, id).strokeWidth, by(tidied, id).roughness];
  assert.deepEqual([line("a-outline"), line("x"), line("g-group")], [[2, 2], [2, 2], [2, 2]]);
  assert.deepEqual(line("thick"), [4, 1], "thick by hand");
  assert.deepEqual(line("s"), [1, 1], "a shape of the learner's");
  whole(tidied, LIGHT);
  assert.equal(colouredByKind(tidied, "light").size, 0, "nothing is left to colour");
  assert.deepEqual(familiesOn(tidied), ["cache", "queue"]);
});

test("nothing is to colour on a new board, nor on one of icons", () => {
  assert.equal(colouredByKind(drawn("a", 0), "light").size, 0);
  assert.equal(colouredByKind(piece("a", 0, 0), "light").size, 0);
  assert.deepEqual(familiesOn(piece("a", 0, 0)), []);
  // In ink and hollow by hand: its line is still as strong as BOB draws them now.
  const cleared = drawn("a", 0).map((e) => (roleOf(e) === "outline" ? { ...e, strokeColor: LOOKS.light.ink, backgroundColor: "transparent" } : e));
  assert.equal(colouredByKind(cleared, "light").size, 0, "cleared by hand");
});

test("an arrow and its words never lie hidden under a filled piece", () => {
  const words = { ...shape("x-words", 200, 20, 60, 16), type: "text", text: "asks", containerId: "x", backgroundColor: "transparent" };
  const line = arrow("x", null, null, { x: -200, y: 30, width: 600, points: [[0, 0], [600, 0]], boundElements: [{ id: "x-words", type: "text" }], strokeColor: LOOKS.light.ink });
  const ids = (all) => live(all).map((e) => e.id);
  const all = fixed([line, words, ...drawn("a", 0)], LIGHT);
  assert.deepEqual(ids(all), ["a-outline", "a-caption", "a-small", "a-body", "x", "x-words"]);
  whole(all, LIGHT);
  const beside = { ...line, y: 900 };
  assert.equal(ids(fixed([beside, { ...words, y: 890 }, ...drawn("a", 0)], LIGHT))[0], "x", "one that is not under it stays");
  assert.equal(ids(fixed([line, words, ...fromBefore(drawn("a", 0))], LIGHT))[0], "x", "a piece from before hides nothing");
});

test("a name has the ink for a fill that shows, and for no other", () => {
  const service = { catalogue: "service", kind: "compute", generic: null, technology: null, label: "Booking" };
  const filled = turned(drawn("a", 0, service), DARK);
  by(filled, "a-outline").backgroundColor = "#ffec99";
  const all = fixed(filled, DARK);
  assert.equal(by(all, "a-caption").strokeColor, LOOKS.light.ink);
  // Swapped for a cylinder it has a new outline, which must be closed for the fill to show.
  Object.assign(bobOf(by(all, "a-body")), REDIS);
  const next = fixed(all, DARK);
  const outline = live(next).find((e) => roleOf(e) === "outline");
  assert.deepEqual([outline.type, outline.backgroundColor], ["line", "#ffec99"]);
  assert.deepEqual(outline.points[0], outline.points.at(-1), "its line is closed");
  assert.equal(by(next, "a-caption").strokeColor, LOOKS.light.ink);
  whole(next, DARK);
});

test("on a board from before no fill picked by hand changes the ink of a name or the order", () => {
  const service = { catalogue: "service", kind: "compute", generic: null, technology: null, label: "Booking" };
  const line = arrow("x", null, null, { x: -200, y: 30, width: 1400, points: [[0, 0], [1400, 0]], strokeColor: LOOKS.light.ink });
  const was = turned(fixed([line, ...fromBefore(drawn("a", 0)), ...fromBefore(drawn("b", 300, KAFKA)), ...fromBefore(drawn("c", 600, service))], LIGHT), DARK);
  // The fill of a cylinder and of a tube from before does not show. That of a box does, and its name stays as it is all the same.
  for (const id of ["a", "b", "c"]) by(was, `${id}-outline`).backgroundColor = "#ffec99";
  assert.deepEqual(tidy(was, DARK), { fixes: [], order: null });
  // The learner changes it now, and only then the name goes by it. The next edit elsewhere leaves that.
  const refilled = new Set(["a-outline", "c-outline"]);
  const now = applied(was, tidy(was, { ...DARK, refilled }), made);
  assert.deepEqual(["a", "b", "c"].map((id) => by(now, `${id}-caption`).strokeColor), [LOOKS.dark.ink, LOOKS.dark.ink, LOOKS.light.ink]);
  assert.deepEqual(tidy(now, DARK), { fixes: [], order: null });
});

test("a name keeps clear of a lid and of the rings, and a piece from before keeps its size", () => {
  const words = { caption: { width: 90, height: 20 }, small: { width: 60, height: 15 } };
  const body = (own) => ({ v: 1, role: "body", owner: "a", note: "", shown: "drawn", ...own });
  // The front of a lid lies 20 under the top, the first ring 56 from the right. A line of roughness 2 comes up to 6 off its way.
  const lid = arranged(body(REDIS), words);
  assert.ok(lid.name.y >= 20 + 6 && lid.small.y + lid.small.height <= lid.outline.height - 12, JSON.stringify(lid));
  const tube = arranged(body(KAFKA), words);
  assert.ok(tube.name.x + tube.name.width <= tube.outline.width - 56 - 6 && tube.name.x >= 6, JSON.stringify(tube));
  assert.deepEqual([arranged(body(REDIS), words, true).body, arranged(body(KAFKA), words, true).body], [{ width: 120, height: 74 }, { width: 164, height: 62 }]);
  for (const own of [REDIS, KAFKA]) {
    const sizes = (all) => Object.fromEntries(["caption", "small"].map((role) => [role, by(all, `a-${role}`)]));
    const [before, now] = [fixed(fromBefore(drawn("a", 0, own)), LIGHT), drawn("a", 0, own)];
    const sizeOf = ({ width, height }) => ({ width, height });
    assert.deepEqual(sizeOf(by(before, "a-body")), arranged(body(own), sizes(before), true).body, "from before");
    assert.deepEqual(sizeOf(by(now, "a-body")), arranged(body(own), sizes(now)).body, "new");
    whole(before, LIGHT);
    whole(now, LIGHT);
  }
});

test("icons for a while leave every line as strong as it was", () => {
  const line = { strokeColor: LOOKS.light.ink, roundness: null };
  const lines = { strong: [2, 2], thin: [1, 1], flat: [0, 1], flatThick: [0, 4], thick: [1, 4], bold: [2, 4] };
  const shapes = Object.entries(lines).map(([id, [roughness, strokeWidth]], n) => shape(id, n * 100, 400, 50, 50, { roughness, strokeWidth }));
  // New pieces and one from before on one board.
  const all = fixed(board(drawn("a", 0), fromBefore(drawn("b", 300, KAFKA)), arrow("x", "a-body", "b-body", { ...line, strokeWidth: 2, roughness: 2 }), arrow("y", "b-body", "a-body", { ...line, strokeWidth: 1, roughness: 1 }), shapes), LIGHT);
  const to = (now, shown) => applied(now, tidy(now, { ...LIGHT, shown }), made);
  const icons = to(all, "icon");
  assert.deepEqual([by(icons, "thin").roughness, by(icons, "strong").strokeWidth], [0, 1]);
  const back = to(icons, "drawn");
  // The arrows are led anew between pieces of another size.
  const lineOf = ({ roughness, strokeWidth, customData }) => ({ roughness, strokeWidth, customData });
  for (const id of ["x", "y"]) assert.deepEqual(lineOf(by(back, id)), lineOf(by(all, id)), id);
  const plainly = (e) => JSON.parse(JSON.stringify(e));
  for (const id of Object.keys(lines)) assert.deepEqual(plainly(by(back, id)), plainly(by(all, id)), id);
});

test("the words of an arrow come over a piece also where its line is free", () => {
  const words = { ...shape("x-words", 20, 20, 60, 16), type: "text", text: "asks", containerId: "x", backgroundColor: "transparent" };
  const line = arrow("x", null, null, { x: -200, y: -90, width: 600, points: [[0, 0], [600, 0]], boundElements: [{ id: "x-words", type: "text" }], strokeColor: LOOKS.light.ink });
  const ids = live(fixed([line, words, ...drawn("a", 0)], LIGHT)).map((e) => e.id);
  assert.deepEqual(ids.slice(-2), ["x", "x-words"]);
});

test("when the rules cannot turn a board, its inks and its families turn all the same", () => {
  const all = [...drawn("a", 0), ...fromBefore(drawn("b", 300))];
  const next = all.map((e) => ({ ...e, ...inksOn(all, "dark").get(e.id) }));
  assert.deepEqual(paint(next, "a-outline"), familyColours("dark", "cache"));
  assert.deepEqual(paint(next, "b-outline"), { line: LOOKS.dark.ink, fill: "transparent" });
  assert.equal(by(next, "a-caption").strokeColor, LOOKS.dark.ink);
});

test("colour by kind makes the lines of the notes strong too", () => {
  const note = shape("n", 0, 500, 200, 100, { strokeWidth: 1, roughness: 1, customData: { bob: { role: "note", stage: 1 } } });
  assert.deepEqual(colouredByKind([...old(), note], "light").get("n"), { strokeWidth: 2, roughness: 2 });
});
