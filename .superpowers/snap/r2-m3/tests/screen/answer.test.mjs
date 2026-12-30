// The lesson's design on a board: what a stage adds to it, and where the new pieces go.
import assert from "node:assert/strict";
import { test } from "node:test";
import { drawingsOf } from "../../src/lesson/answer.ts";
import { LESSONS } from "../../src/lesson/going.ts";
import { FRAME, driftOf, hasOthers, isPutOn, lessonMark, missingAt, placedIn, thereOn, wantedAt } from "../../src/pieces/answer.ts";
import { figureOf } from "../../src/pieces/piece.ts";
import { leftAs } from "../../src/pieces/touched.ts";

const REACH = { side: 40, above: 24, below: 56 };
const reach = () => REACH;
const add = (key, x, y, label = key) => ({ do: "add", key, entry: "service", label, x, y, inside: null, outside: null, by: 0 });
const join = (from, to, label = "") => ({ do: "connect", from, to, label, later: false, by: 0 });
const DRAWINGS = {
  5: [add("a", 0, 0, "Ana"), add("b", 200, 0), join("a", "b", "asks")],
  6: [add("a", 0, 0, "Buyer"), add("b", 200, 0), add("c", 400, 0), join("a", "b", "takes"), join("b", "c", "saves")],
  // The balancer stands between the two by now.
  7: [add("a", 0, 0, "Buyer"), add("b", 200, 0), add("c", 400, 0), add("l", 100, 200), join("a", "l", "takes"), join("l", "b", ""), join("b", "c", "saves each")],
};
const drawings = (stage) => DRAWINGS[stage] ?? [];

let made = 0;
/** A piece on the board, by the middle of its icon. `is` is its key in the lesson; without one it is the learner's own. */
const body = (id, x, y, { is, label = is ?? id, says = label, stages = [6], of = id } = {}) => ({
  id, type: "rectangle", x: x - 40, y: y - 24, width: 80, height: 80, isDeleted: false, groupIds: [`g${++made}`],
  customData: { bob: { v: 1, role: "body", owner: id, catalogue: "service", kind: "service", generic: null, technology: null, label, note: "" }, ...(is !== undefined && { lesson: { of, is, says, stages } }) },
});
const arrow = (id, from, to, label, { is, says = label } = {}) => [
  { id, type: "arrow", x: from.x + 80, y: from.y + 40, width: 100, height: 0, points: [[0, 0], [to.x - from.x - 80, to.y - from.y]], isDeleted: false, groupIds: [], startBinding: { elementId: from.id }, endBinding: { elementId: to.id }, endArrowhead: "arrow", customData: is ? { lesson: { of: id, is, says } } : undefined },
  { id: `${id}-words`, type: "text", x: from.x + 100, y: from.y + 30, width: 60, height: 20, text: label, originalText: label, containerId: id, isDeleted: false, groupIds: [] },
];
/** The board after stage 6 was put on an empty one. */
const six = () => {
  const [a, b, c] = [body("A", 0, 0, { is: "a", label: "Buyer" }), body("B", 200, 0, { is: "b" }), body("C", 400, 0, { is: "c" })];
  return [a, b, c, ...arrow("ab", a, b, "takes", { is: "a b" }), ...arrow("bc", b, c, "saves", { is: "b c" })];
};
const told = (steps) => steps.map((step) => (step.do === "add" ? `add ${step.key}` : step.do === "connect" ? `join ${step.from} ${step.to}` : step.do === "remove" ? `remove ${step.element}` : `${step.element}: ${step.to.label}`));
const but = (all, id, change) => all.map((e) => (e.id === id ? { ...e, ...change } : e));

test("on an empty board a stage has all of its drawing to add", () => {
  assert.deepEqual(told(missingAt(6, drawings, [])), ["add a", "add b", "add c", "join a b", "join b c"]);
  assert.equal(hasOthers([]), false);
});
test("a later stage adds what is new, joined to what is there, and brings words up to date", () => {
  assert.deepEqual(told(missingAt(7, drawings, six())), ["add l", "join A l", "join l B", "bc: saves each"]);
  assert.deepEqual(missingAt(6, drawings, six()), []);
});
test("moved and renamed it is there all the same, and the learner's words stay", () => {
  const all = but(but(six(), "bc-words", { originalText: "mine", text: "mine" }), "B", { x: 900, y: 900 });
  assert.deepEqual(told(missingAt(7, drawings, all)), ["add l", "join A l", "join l B"]);
  const renamed = body("A", 0, 0, { is: "a", label: "Me", says: "Ana", stages: [5] });
  assert.deepEqual(told(missingAt(6, drawings, [renamed])).filter((each) => each.startsWith("A:")), []);
  const untouched = body("A", 0, 0, { is: "a", label: "Ana", says: "Ana", stages: [5] });
  assert.deepEqual(told(missingAt(6, drawings, [untouched])).filter((each) => each.startsWith("A:")), ["A: Buyer"]);
});
test("an earlier stage brings back nothing that a later one has replaced", () => {
  const all = [body("A", 0, 0, { is: "a", label: "Buyer", stages: [7] }), body("B", 200, 0, { is: "b", stages: [7] }), body("C", 400, 0, { is: "c", stages: [7] }), body("L", 100, 200, { is: "l", stages: [7] })];
  const whole = [...all, ...arrow("bc", all[1], all[2], "saves each", { is: "b c" })];
  assert.deepEqual(missingAt(6, drawings, whole), []);
  assert.deepEqual(told(wantedAt(6, drawings, 7)), ["add a", "add b", "add c", "join b c"]);
  assert.deepEqual(told(missingAt(6, drawings, whole.filter(({ id }) => id !== "C" && !id.startsWith("bc")))), ["add c", "join B c"]);
});
test("each stage is put there by its own press", () => {
  assert.equal(isPutOn(6, six()), true);
  assert.equal(isPutOn(7, six()), false);
  assert.equal(isPutOn(6, six().map((e) => ({ ...e, isDeleted: true }))), false);
});
test("what was taken away comes back, and a loose arrow of it goes for the new one", () => {
  const all = but(six().filter(({ id }) => id !== "C"), "bc", { endBinding: null });
  assert.deepEqual(told(missingAt(6, drawings, all)), ["add c", "remove bc", "join B c"]);
  const own = but(but(all, "bc-words", { originalText: "mine" }), "bc", {});
  assert.equal(missingAt(7, drawings, own).find((step) => step.do === "connect" && step.to === "c").label, "mine", "with the words that the learner wrote on it");
  // The piece is there, and the learner has pulled the arrow off it.
  assert.deepEqual(missingAt(6, drawings, but(six(), "bc", { endBinding: null })), []);
});
test("an arrow that the learner drew between them is not drawn once more", () => {
  const all = six().filter(({ id }) => !id.startsWith("bc"));
  const [b, c] = [all.find(({ id }) => id === "B"), all.find(({ id }) => id === "C")];
  assert.deepEqual(told(missingAt(6, drawings, all)), ["join B C"]);
  assert.deepEqual(missingAt(6, drawings, [...all, ...arrow("own", b, c, "mine")]), []);
  assert.deepEqual(told(missingAt(6, drawings, [...all, ...arrow("own", c, b, "mine")])), ["join B C"], "one that leads the other way is another one");
});
test("a copy has the mark of its original, and is the learner's own", () => {
  const copy = body("copy", 0, 500, { is: "a", of: "A" });
  assert.equal(lessonMark(copy), undefined);
  assert.equal(thereOn([copy]).pieces.size, 0);
  assert.equal(hasOthers([...six(), copy]), true);
  assert.equal(hasOthers(six()), false);
});
test("a damaged mark is none, or has a default for what cannot be read", () => {
  for (const lesson of [null, 5, "a", {}, { of: "A" }, { of: "A", is: 1 }, { is: "a" }]) assert.equal(lessonMark({ id: "A", customData: { lesson } }), undefined);
  assert.deepEqual(lessonMark({ id: "A", customData: { lesson: { of: "A", is: "a", says: 1, stages: [6, "7", 1.5] } } }), { of: "A", is: "a", says: "", stages: [6] });
  assert.equal(lessonMark({ id: "A" }), undefined);
});

const moveAll = (all, dx, dy) => all.map((e) => ({ ...e, x: e.x + dx, y: e.y + dy }));
/** The same things as the lesson has left them: how they look and lie now is in their marks. */
const asLeft = (all, by = [0, 0]) => all.map((e) => (lessonMark(e) && e.customData.lesson.is !== FRAME ? { ...e, customData: { ...e.customData, lesson: { ...e.customData.lesson, left: leftAs(e, all, by) } } } : e));
const gone = (all, stage = 7) => told(missingAt(stage, drawings, all)).filter((each) => each.startsWith("remove"));
// Chapter 8 has neither the store nor the way from the buyer.
DRAWINGS[8] = [add("a", 0, 0, "Buyer"), add("b", 200, 0), add("l", 100, 200), join("a", "l", "takes"), join("l", "b", "")];

test("a later stage takes away what it has no more, and an earlier one nothing", () => {
  const all = asLeft(six());
  assert.deepEqual(told(missingAt(7, drawings, all)), ["remove ab", "add l", "join A l", "join l B", "bc: saves each"]);
  assert.deepEqual(gone(all, 8), ["remove ab", "remove bc", "remove C"]);
  assert.deepEqual(gone(all, 6), []);
  assert.deepEqual(gone(all, 5), []);
  assert.deepEqual(gone(all, 9), [], "a stage without a drawing");
});
test("what does not say how the lesson has left it counts as touched", () => {
  assert.deepEqual(gone(six(), 8), []);
  const damaged = asLeft(six()).map((e) => (e.customData?.lesson ? { ...e, customData: { ...e.customData, lesson: { ...e.customData.lesson, left: { look: 1 } } } } : e));
  assert.deepEqual(gone(damaged, 8), []);
});
test("an arrow that the learner has touched stays", () => {
  const all = asLeft(six());
  for (const [what, id, change] of [
    ["its words", "ab-words", { originalText: "mine", text: "mine" }],
    ["the colour of its words", "ab-words", { strokeColor: "#e03131" }],
    ["its colour", "ab", { strokeColor: "#e03131" }],
    ["its line", "ab", { strokeStyle: "dashed" }],
    ["how thick it is", "ab", { strokeWidth: 4 }],
    ["how rough it is", "ab", { roughness: 2 }],
    ["how thin it is", "ab", { roughness: 2, strokeWidth: 1 }],
    ["its head", "ab", { endArrowhead: "dot" }],
    ["its kind", "ab", { elbowed: true }],
    ["another point", "ab", { points: [[0, 0], [50, 50], [100, 0]] }],
    ["its end on another piece", "ab", { endBinding: { elementId: "C" } }],
    ["its end pulled off", "ab", { endBinding: null }],
    ["a group", "ab", { groupIds: ["theirs"] }],
    ["a link", "ab", { link: "https://example.com" }],
  ]) assert.deepEqual(gone(but(all, id, change)), [], what);
  // The two inks, and the letters and the lines of both looks.
  const other = but(but(all, "ab", { strokeColor: "#1e1e1e", roughness: 1 }), "ab-words", { strokeColor: "#1e1e1e", fontFamily: 8 });
  const back = but(but(asLeft(other), "ab", { strokeColor: "#e6e6e6", roughness: 0 }), "ab-words", { strokeColor: "#e6e6e6", fontFamily: 2 });
  assert.deepEqual(gone(back), ["remove ab"], "the look of the board");
  const strong = but(asLeft(but(all, "ab", { strokeWidth: 1, roughness: 1 })), "ab", { strokeWidth: 2, roughness: 2 });
  assert.deepEqual(gone(strong), ["remove ab"], "the strong lines of `Colour by kind`");
  const left = asLeft(strong);
  assert.deepEqual(gone(left), ["remove ab"], "strong, as the lesson has left it");
  assert.deepEqual(gone(but(left, "ab", { strokeWidth: 1, roughness: 1 })), [], "made thin by hand");
  assert.deepEqual(gone(but(left, "ab", { strokeWidth: 1, roughness: 0 })), ["remove ab"], "on a board of icons");
  assert.deepEqual(gone(but(left, "ab", { strokeWidth: 1, roughness: 0, customData: { ...left.find(({ id }) => id === "ab").customData, rough: 1 } })), [], "made thin by hand, on a board of icons");
  assert.deepEqual(gone(but(all, "ab", { x: 5, points: [[0, 0], [300, 20]] })), ["remove ab"], "it followed its piece");
});
test("an end that the learner has brought to another side of the same piece stays there", () => {
  const at = (elementId, x, y) => ({ elementId, fixedPoint: [x, y], focus: 0, gap: 0 });
  const all = asLeft(but(six(), "ab", { elbowed: true, startBinding: at("A", 1.05, 0.5), endBinding: at("B", -0.05, 0.5) }));
  assert.deepEqual(gone(all), ["remove ab"]);
  assert.deepEqual(gone(but(all, "ab", { endBinding: at("B", 0.5, -0.05) })), [], "the top");
  assert.deepEqual(gone(but(all, "ab", { endBinding: at("B", -0.05, 0.3) })), ["remove ab"], "another place on the same side, where BOB can put it");
  // BOB leads an arrow anew when its piece was moved over it, and the side is not the learner's choice then.
  const b = all.find(({ id }) => id === "B");
  assert.deepEqual(gone(but(but(all, "B", { y: b.y + 400 }), "ab", { endBinding: at("B", 0.5, -0.05) })), ["remove ab"], "its piece was moved");
});
test("the lines of a piece count while the board has the look in which the lesson has left it", () => {
  const part = { id: "C-line", type: "rectangle", x: 380, y: -10, width: 40, height: 40, isDeleted: false, strokeColor: "#1e1e1e", backgroundColor: "transparent", strokeStyle: "solid", strokeWidth: 1, fillStyle: "solid", roughness: 1 };
  const its = six();
  const c = its.find(({ id }) => id === "C");
  const all = asLeft([...its, { ...part, groupIds: c.groupIds, customData: { bob: { v: 1, role: "outline", owner: "C" } } }]);
  assert.ok(gone(all, 8).includes("remove C"));
  for (const [what, change] of [
    ["the kind of line", { strokeStyle: "dotted" }],
    ["the width", { strokeWidth: 4 }],
    ["the fill", { fillStyle: "hachure" }],
    ["how rough", { roughness: 2 }],
  ]) assert.ok(!gone(but(all, "C-line", change), 8).includes("remove C"), what);
  // As `Colour by kind` leaves it: BOB's own colours and lines are no touch of the learner's, and theirs still are.
  const coloured = { strokeColor: "#1f5fcc", backgroundColor: "#dfeaff", strokeWidth: 2, roughness: 2 };
  assert.ok(gone(but(all, "C-line", coloured), 8).includes("remove C"), "coloured by kind");
  assert.ok(!gone(but(all, "C-line", { ...coloured, backgroundColor: "#ffc9c9" }), 8).includes("remove C"), "a fill of the learner's");
  // A lesson of today: what BOB has coloured and drawn strong, and is so no more, was changed by hand.
  const own = asLeft(but(all, "C-line", coloured));
  assert.ok(gone(own, 8).includes("remove C"), "as the lesson has left it");
  for (const [what, change] of [
    ["hollow", { backgroundColor: "transparent" }],
    ["a line in ink", { strokeColor: "#1e1e1e" }],
    ["both", { backgroundColor: "transparent", strokeColor: "#1e1e1e" }],
    ["thin", { strokeWidth: 1, roughness: 1 }],
  ]) assert.ok(!gone(but(own, "C-line", change), 8).includes("remove C"), what);
  // With icons BOB draws other parts.
  const shown = { customData: { ...all.find(({ id }) => id === "C").customData } };
  shown.customData.bob = { ...shown.customData.bob, shown: "drawn" };
  // BOB keeps the middle where it is.
  const [was, now] = [c, { ...c, ...shown }].map((e) => figureOf(e));
  Object.assign(shown, { x: c.x + was.x + was.width / 2 - now.x - now.width / 2, y: c.y + was.y + was.height / 2 - now.y - now.height / 2 });
  assert.ok(gone(but(but(all, "C", shown), "C-line", { strokeWidth: 0.5, roughness: 0 }), 8).includes("remove C"), "the other look");
});
test("what an older BOB has left says less, and that is no change by the learner", () => {
  const older = asLeft(six()).map((e) => {
    const lesson = e.customData?.lesson;
    if (!lesson?.left) return e;
    const { look, bends, at } = lesson.left;
    return { ...e, customData: { ...e.customData, lesson: { ...lesson, left: { look, bends, ...(at && { at }) } } } };
  });
  assert.deepEqual(gone(older, 8), gone(asLeft(six()), 8));
});
test("a piece that the learner has touched stays, and so does one that something hangs on", () => {
  const all = asLeft(six());
  const bob = (change) => ({ customData: { ...all.find(({ id }) => id === "C").customData, bob: { ...all.find(({ id }) => id === "C").customData.bob, ...change } } });
  const plain = { isDeleted: false, groupIds: [] };
  const theirs = (x, y, width, height) => ({ id: "G", type: "rectangle", x, y, width, height, ...plain, customData: { bob: { v: 1, role: "group", owner: "G", group: "plain", label: "", note: "" } } });
  const c = all.find(({ id }) => id === "C");
  for (const [what, board] of [
    ["moved", but(all, "C", { x: c.x + 5 })],
    ["renamed", but(all, "C", bob({ label: "Mine" }))],
    ["with a note", but(all, "C", bob({ note: "mine" }))],
    ["another technology", but(all, "C", bob({ technology: "x" }))],
    ["fainter", but(all, "C", { opacity: 40 })],
    ["in a group", but(all, "C", { groupIds: [...c.groupIds, "theirs"] })],
    ["in a frame of theirs", [...all, theirs(c.x - 20, c.y - 20, 120, 120)]],
    ["joined to something else", [...all, ...arrow("own", c, body("X", 900, 0), "")]],
  ]) assert.ok(!gone(board, 8).includes("remove C"), what);
  // The arrow that the learner has coloured hangs on it still.
  assert.deepEqual(gone(but(all, "bc", { strokeColor: "#e03131" }), 8), ["remove ab"]);
});
test("a design that was moved as a whole was not touched", () => {
  const all = asLeft(six());
  assert.deepEqual(gone(moveAll(all, 300, 90), 8), ["remove ab", "remove bc", "remove C"], "without a frame: all alike");
  const box = { x: -64, y: -68, width: 528, height: 148 };
  const frame = { id: "F", type: "rectangle", ...box, isDeleted: false, groupIds: [], customData: { bob: { v: 1, role: "group", owner: "F", group: "plain", label: "x", note: "" }, lesson: { of: "F", is: FRAME, says: "", moored: { box, by: [0, 0] } } } };
  const framed = [...all, frame];
  assert.deepEqual(gone(moveAll(framed, 300, 90), 8), ["remove ab", "remove bc", "remove C"]);
  // One piece was moved before that, or all but one by hand while the frame stayed.
  assert.deepEqual(gone(moveAll(but(framed, "C", { x: 380 }), 300, 90), 8), ["remove ab", "remove bc"]);
  assert.deepEqual(gone([...moveAll(all, 300, 90), frame], 8), ["remove ab", "remove bc"]);
  assert.deepEqual(gone(but(framed, "F", { x: -200, width: 700 }), 8), ["remove ab", "remove bc", "remove C"], "larger, by its left side");
  // A frame of theirs around the whole design says nothing of a piece in it.
  const around = { ...frame, id: "G", x: -300, y: -300, width: 2000, height: 2000, customData: { bob: { ...frame.customData.bob, owner: "G" } } };
  assert.deepEqual(gone([...framed, around], 8), ["remove ab", "remove bc", "remove C"]);
  assert.deepEqual(driftOf(thereOn(moveAll(framed, 300, 90))), [300, 90]);
});
test("an arrow that lost its end with a piece that was taken away goes as well", () => {
  const all = asLeft(six());
  assert.deepEqual(gone(but(all.filter(({ id }) => id !== "B"), "ab", { endBinding: null })), ["remove ab", "remove bc"], "the other one comes anew with its piece");
});

const placesOf = (steps) => Object.fromEntries(steps.flatMap((step) => (step.do === "add" ? [[step.key, [step.x, step.y]]] : [])));
const put = (stage, all, frame = null) => placesOf(placedIn(missingAt(stage, drawings, all), wantedAt(stage, drawings, thereOn(all).last), all, frame, reach));
const boxAt = ([x, y]) => ({ x: x - 40, y: y - 24, width: 80, height: 80 });
const isApart = (a, b, off) => a.x >= b.x + b.width + off || b.x >= a.x + a.width + off || a.y >= b.y + b.height + off || b.y >= a.y + a.height + off;

test("a new piece lies beside the others as in the lesson, wherever the learner has put the design", () => {
  assert.deepEqual(put(7, six()), { l: [100, 200] });
  assert.deepEqual(put(7, moveAll(six(), 1000, -300)), { l: [1100, -100] });
  const one = but(moveAll(six(), 1000, 0), "A", { x: 0, y: 700 });
  assert.deepEqual(put(7, one), { l: [1100, 200] }, "most of them tell where");
});
test("it lies on nothing: no box, no words, no line", () => {
  const plain = { isDeleted: false, groupIds: [] };
  for (const [what, own] of Object.entries({
    box: { id: "own", type: "rectangle", x: 80, y: 180, width: 60, height: 60, ...plain },
    words: { id: "own", type: "text", text: "mine", x: 80, y: 200, width: 40, height: 20, ...plain },
    line: { id: "own", type: "line", x: 0, y: 200, width: 300, height: 0, points: [[0, 0], [300, 0]], ...plain },
    pen: { id: "own", type: "freedraw", x: 80, y: 180, width: 60, height: 60, points: [[0, 0], [60, 60]], ...plain },
  })) {
    const { l } = put(7, [...six(), own]);
    assert.notDeepEqual(l, [100, 200], what);
    assert.ok(isApart(boxAt(l), own, 6), `${what}: ${l}`);
    assert.ok(Math.hypot(l[0] - 100, l[1] - 200) < 260, `${what}: ${l}`);
    assert.ok(six().filter(({ type }) => type === "rectangle").every((e) => isApart(boxAt(l), e, 12)), `${what}: ${l}`);
  }
});
test("the frame grows around it without anything of the learner's coming into it", () => {
  const frame = { x: -64, y: -68, width: 528, height: 148 };
  const box = { id: "own", type: "rectangle", x: 380, y: 160, width: 60, height: 60, isDeleted: false, groupIds: [] };
  const { l } = put(7, [...six(), box], frame);
  const next = { x: Math.min(frame.x, l[0] - 64), y: Math.min(frame.y, l[1] - 68), right: Math.max(464, l[0] + 64), bottom: Math.max(80, l[1] + 80) };
  assert.ok(isApart({ x: next.x, y: next.y, width: next.right - next.x, height: next.bottom - next.y }, box, 16), `${l}`);
  assert.deepEqual(put(7, six(), frame), { l: [100, 200] });
});
test("in a frame that the learner has emptied it begins at the corner", () => {
  const frame = { id: "F", type: "rectangle", x: 1000, y: 500, width: 528, height: 148, isDeleted: false, groupIds: [], customData: { bob: { v: 1, role: "group", owner: "F", group: "plain", label: "x", note: "" }, lesson: { of: "F", is: FRAME, says: "" } } };
  assert.equal(thereOn([frame]).frame, frame);
  assert.deepEqual(put(6, [frame], { x: 1000, y: 500, width: 528, height: 148 }).a, [1064, 568]);
});
test("where there is no room at all it still comes, and lies on nothing", () => {
  const wall = { id: "own", type: "rectangle", x: -5000, y: -5000, width: 10_000, height: 10_000, isDeleted: false, groupIds: [] };
  assert.ok(isApart(boxAt(put(7, [...six(), wall]).l), wall, 0));
});

for (const [id, load] of Object.entries(LESSONS)) {
  test(`${id}: the drawings of the chapters are one design, whose pieces keep their keys to the end`, async () => {
    const of = drawingsOf(await load());
    const drawn = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((stage) => of(stage).flatMap((step) => (step.do === "add" ? [step.key] : []))).filter((keys) => keys.length > 0);
    const last = new Set(drawn.at(-1));
    assert.deepEqual(drawn.flat().filter((key) => !last.has(key)), []);
  });
}
