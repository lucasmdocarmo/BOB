// The canvas as a design: what is on the board, what hangs on what, and what is selected.
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { setPackIcons } from "../../src/catalogue/packs.ts";
import { designOf, namesOf } from "../../src/pieces/design.ts";
import { pressed } from "../../src/pieces/nesting.ts";
import { SHAPES, shapeSkeletons } from "../../src/pieces/shapes.ts";
import { AROUND, arrow, board, by, fixed, group, made, piece, shape, whole } from "./help/elements.mjs";

afterEach(() => setPackIcons([]));

const NONE = new Set();
/** What a body says of itself. */
const says = (owner, bob) => ({ customData: { bob: { v: 1, role: "body", owner, catalogue: "cache", kind: "cache", generic: null, technology: null, label: "Cache", note: "", ...bob } } });
const redis = { catalogue: "redis", generic: "cache", technology: "Redis" };
/** A group of a type, with a name. */
const area = (owner, x, y, width, height, bob) => group(owner, x, y, width, height, { customData: { bob: { v: 1, role: "group", owner, group: "plain", label: "Group", note: "", ...bob } } });
/** Words as Excalidraw keeps them, in a shape or an arrow, or by themselves. */
const words = (id, text, containerId = null, more = {}) => shape(id, 0, 0, 40, 16, { type: "text", text, originalText: text, containerId, ...more });
const palette = (owner, id, x = 0, y = 0) => shapeSkeletons({ owner, shape: id, x, y, ink: "#e6e6e6" }).flatMap(made);
const erased = (all, ...ids) => all.map((e) => (ids.includes(e.id) ? { ...e, isDeleted: true } : e));
const parts = (owner) => [`${owner}-body`, `${owner}-caption`, `${owner}-icon`];

/** Region > Services > (p, q), with a box in the region and two arrows. */
const scene = () => board(
  area("region", 0, 0, 1000, 800, { group: "region", label: "Region" }),
  area("services", 50, 50, 500, 300, { group: "boundary", label: "Services", note: "one team" }),
  piece("p", 80, 100, says("p", { catalogue: "service", kind: "compute", label: "Link service" })),
  piece("q", 300, 100, says("q", { ...redis, label: "Click counts", note: "in memory only" })),
  shape("cron", 100, 500, 120, 60), words("cron-words", "Cron job", "cron"),
  arrow("add", "p-body", "q-body", { strokeStyle: "dashed", startArrowhead: null, endArrowhead: "arrow" }), words("add-words", "add click", "add"),
  arrow("runs", "q-body", "cron", { startArrowhead: null, endArrowhead: "arrow" }),
);

test("a board says what is on it, in its own order", () => {
  const all = scene();
  assert.deepEqual(designOf(all, new Set(["add", ...parts("p")])), {
    groups: [
      { id: "g1", element: "region-group", label: "Region", kind: "Region", note: "", group: null },
      { id: "g2", element: "services-group", label: "Services", kind: "Service boundary", note: "one team", group: "g1" },
    ],
    pieces: [
      { id: "p1", element: "p-body", label: "Link service", technology: null, part: "Service", note: "", details: [], group: "g2" },
      { id: "p2", element: "q-body", label: "Click counts", technology: "Redis", part: "Cache", note: "in memory only", details: [], group: "g2" },
    ],
    drawn: [{ id: "b1", element: "cron", shape: "box", label: "Cron job", group: "g1" }],
    links: [
      { id: "c1", element: "add", from: "p1", to: "p2", label: "add click", heads: "end", later: true },
      { id: "c2", element: "runs", from: "p2", to: "b1", label: "", heads: "end", later: false },
    ],
    selected: ["p1", "c1"],
  });
  assert.deepEqual(designOf([], NONE), { pieces: [], groups: [], drawn: [], links: [], selected: [] });
});
test("reading a board changes nothing on it", () => {
  const all = scene();
  const before = structuredClone(all);
  designOf(all, new Set(["region-group"]));
  assert.deepEqual(all, before);
});
test("a piece in two nested groups names the smaller one, wherever the groups stand in the list", () => {
  const [region, services, p] = [area("region", 0, 0, 1000, 800), area("services", 50, 50, 500, 300), piece("p", 80, 100)];
  for (const all of [board(region, services, p), board(p, services, region)]) {
    const { groups, pieces } = designOf(all, NONE);
    const idOf = (element) => groups.find((g) => g.element === element).id;
    assert.equal(pieces[0].group, idOf("services-group"));
    assert.deepEqual(groups.map((g) => [g.element, g.group]).sort(), [["region-group", null], ["services-group", idOf("region-group")]]);
  }
});
test("only what is smaller than a group lies in it: a box drawn around one lies where that one lies", () => {
  const [region, services] = [area("region", 0, 0, 1000, 800, { label: "Region" }), area("services", 100, 100, 400, 300, { label: "Services" })];
  /** The name of the group that a box of this size, with its middle on the middle of "Services", is said to lie in. */
  const around = (width, height, ...groups) => {
    const box = shape("vpc", 300 - width / 2, 250 - height / 2, width, height);
    const { drawn, groups: said } = designOf(board(...groups, box, words("vpc-words", "VPC", "vpc")), NONE);
    assert.deepEqual(drawn.map((d) => d.label), ["VPC"]);
    return said.find((g) => g.id === drawn[0].group)?.label ?? null;
  };
  assert.equal(around(460, 360, services), null, "around the only group");
  assert.equal(around(460, 360, region, services), "Region", "around a group in another");
  assert.equal(around(400, 300, region, services), "Region", "as large as the group");
  assert.equal(around(390, 290, region, services), "Services");
  assert.equal(around(1200, 900, region, services), null, "around both");
});

const pair = (...arrows) => board(piece("p", 50, 80), piece("q", 250, 80), ...arrows);
test("a dashed arrow is for later, and no other", () => {
  const { links } = designOf(pair(arrow("a", "p-body", "q-body", { strokeStyle: "dashed" }), arrow("b", "p-body", "q-body"), arrow("c", "p-body", "q-body", { strokeStyle: "dotted" })), NONE);
  assert.deepEqual(links.map((l) => l.later), [true, false, false]);
});
/** What is said of the heads of an arrow from p1 to p2 with these marks at its start and its end. */
const headsOf = (startArrowhead, endArrowhead) => {
  const [{ from, to, heads }] = designOf(pair(arrow("a", "p-body", "q-body", { startArrowhead, endArrowhead })), NONE).links;
  assert.deepEqual([from, to], ["p1", "p2"], "it keeps the way it was drawn");
  return heads;
};
test("an arrow says at which ends it points", () => {
  assert.equal(headsOf(null, "arrow"), "end");
  assert.equal(headsOf("triangle", null), "start");
  assert.equal(headsOf("arrow", "triangle_outline"), "both");
  assert.equal(headsOf(null, null), "none");
  assert.equal(headsOf(undefined, undefined), "end", "one that does not say is drawn with a head at its end");
});
test("a dot, a bar, a diamond or a crow's foot points nowhere", () => {
  const said = [["circle", "arrow"], ["bar", "triangle"], ["crowfoot_one", "crowfoot_many"], ["circle", null], ["diamond", null]].map((marks) => headsOf(...marks));
  assert.deepEqual(said, ["end", "end", "none", "none", "none"]);
  for (const mark of ["bar", "dot", "circle", "circle_outline", "diamond", "diamond_outline", "crowfoot_one", "crowfoot_many", "crowfoot_one_or_many"]) {
    assert.deepEqual([headsOf(mark, "arrow"), headsOf("arrow", mark), headsOf(null, mark)], ["end", "start", "none"], mark);
  }
});
test("what cannot be described is not there", () => {
  const all = erased(
    pair(
      piece("gone", 450, 80), arrow("half", "p-body", null), arrow("free", null, null), arrow("to-gone", "p-body", "gone-body"), arrow("to-nowhere", "p-body", "never"),
      shape("pen", 0, 300, 50, 50, { type: "freedraw", points: [[0, 0], [50, 50]] }), shape("line", 0, 300, 50, 50, { type: "line", points: [[0, 0], [50, 50]] }),
      shape("picture", 0, 400, 50, 50, { type: "image", fileId: "f1" }), arrow("half-picture", "picture", null), arrow("gone-picture", "gone-body", "picture"),
      shape("empty", 100, 400, 50, 50), shape("blank", 200, 400, 50, 50), words("blank-words", " \n ", "blank"),
      words("free-words", "nobody hears this", "free"),
    ),
    ...parts("gone"),
  );
  const design = designOf(all, new Set(all.map((e) => e.id)));
  assert.deepEqual(design.pieces.map((p) => p.element), ["p-body", "q-body"]);
  assert.deepEqual([design.groups, design.drawn, design.links], [[], [], []]);
  assert.deepEqual(design.selected, ["p1", "p2"]);
});
test("a shape without words and a picture are there when an arrow leads from or to them, and only then", () => {
  const picture = (id, x) => shape(id, x, 400, 50, 50, { type: "image", fileId: "f1" });
  const all = pair(shape("a", 0, 400, 50, 50), shape("lone", 100, 400, 50, 50), picture("b", 200), picture("lone-b", 300), shape("c", 400, 400, 50, 50, { type: "ellipse" }),
    shape("pen", 500, 400, 50, 50, { type: "freedraw", points: [[0, 0], [50, 50]] }), shape("half", 600, 400, 50, 50),
    arrow("one", "p-body", "a"), arrow("two", "a", "q-body"), arrow("three", "c", "b"), arrow("to-pen", "half", "pen"), arrow("loose", "half", null));
  const { drawn, links } = designOf(all, NONE);
  assert.deepEqual(drawn, [
    { id: "b1", element: "a", shape: "box", label: "", group: null },
    { id: "b2", element: "b", shape: "picture", label: "", group: null },
    { id: "b3", element: "c", shape: "ellipse", label: "", group: null },
  ]);
  assert.deepEqual(links.map((l) => [l.element, l.from, l.to]), [["one", "p1", "b1"], ["two", "b1", "p2"], ["three", "b3", "b2"]]);
});
test("an erased arrow, an erased label and an erased group are not there", () => {
  const all = erased(scene(), "runs", "add-words", "services-group", "services-tag", "services-title");
  const { groups, pieces, links } = designOf(all, NONE);
  assert.deepEqual([groups.map((g) => g.element), pieces.map((p) => p.group)], [["region-group"], ["g1", "g1"]]);
  assert.deepEqual(links.map((l) => [l.element, l.label]), [["add", ""]]);
});
test("an arrow belongs to the thing that it holds on to, by whichever part", () => {
  const all = board(area("g", 600, 0, 300, 200), piece("p", 50, 80), piece("q", 250, 80), palette("list", "list", 50, 300), words("alone", "The internet"),
    arrow("a", "p-caption", "q-icon"), arrow("b", "g-tag", "list-3"), arrow("c", "g-group", "alone"), arrow("d", "p-body", "p-icon"));
  const { links, drawn } = designOf(all, NONE);
  assert.deepEqual(drawn.map((d) => [d.id, d.shape]), [["b1", "list"], ["b2", "words"]]);
  assert.deepEqual(links.map((l) => [l.from, l.to]), [["p1", "p2"], ["g1", "b1"], ["g1", "b2"], ["p1", "p1"]]);
});
test("a list that a piece keeps of its arrows says nothing", () => {
  const all = pair();
  by(all, "p-body").boundElements.push({ id: "never", type: "arrow" });
  assert.deepEqual(designOf(all, NONE).links, []);
});
test("the words on an arrow are its label, as they were typed, and nothing of their own", () => {
  const { links, drawn } = designOf(pair(arrow("a", "p-body", "q-body"), words("w", "reads,\n10k/s", "a", { originalText: " reads, 10k/s " })), NONE);
  assert.deepEqual([links[0].label, drawn], ["reads, 10k/s", []]);
});

test("what is selected counts as the thing that it is a part of", () => {
  const all = board(piece("p", 50, 80), piece("q", 250, 80), palette("s", "cylinder", 50, 300), arrow("a", "p-body", "q-body"), words("w", "reads", "a"), area("g", 600, 0, 300, 200));
  const of = (...ids) => designOf(all, new Set(ids)).selected;
  assert.deepEqual(of("p-caption"), ["p1"]);
  assert.deepEqual(of("g-title"), ["g1"]);
  assert.deepEqual(of("s-4"), ["b1"]);
  assert.deepEqual(of("w"), ["c1"]);
  assert.deepEqual(of("a", "s-1", "s-2", ...parts("q"), "g-tag", ...parts("p")), ["g1", "p1", "p2", "b1", "c1"], "each once, in the order of the text");
  assert.deepEqual(of("never"), []);
});
test("a selected group is named, and not all that is in it", () => {
  const all = scene();
  const of = (ids) => designOf(all, new Set(ids)).selected;
  const services = pressed(by(all, "services-group"), all);
  assert.deepEqual(of(services), ["g2"], "with its pieces and the arrow between them");
  assert.deepEqual(of(["services-group"]), ["g2"]);
  assert.deepEqual(of(pressed(by(all, "region-group"), all)), ["g1"], "with a group in it, too");
  assert.deepEqual(of([...services, "cron", "runs"]), ["g2", "b1", "c2"], "but what is selected beside it, and an arrow that leaves it");
  assert.deepEqual(of(parts("q")), ["p2"], "and a piece in a group that is not selected");
});

const braket = { catalogue: "pack-aws-amazon-braket", kind: "unknown", generic: null, technology: "Amazon Braket" };
test("a piece of a pack that is gone still has its label and part", () => {
  const all = board(piece("p", 50, 80, says("p", { ...braket, label: "Solver" })));
  const said = () => designOf(all, NONE).pieces.map((p) => [p.label, p.technology, p.part]);
  assert.deepEqual(said(), [["Solver", "Amazon Braket", "Amazon Braket"]]);
  setPackIcons([{ id: "icon-aws-amazon-braket", name: "Amazon Braket", svg: "<svg></svg>" }]);
  assert.deepEqual(said(), [["Solver", "Amazon Braket", "Amazon Braket"]], "the same as with the pack");
});
test("a piece whose entry is gone goes by what it remembers", () => {
  const of = (bob) => {
    const [{ technology, part }] = designOf(board(piece("p", 50, 80, says("p", bob))), NONE).pieces;
    return [technology, part];
  };
  assert.deepEqual(of({ catalogue: "gone-db", kind: "data", generic: "key-value", technology: "GoneDB" }), ["GoneDB", "Key-value store"]);
  assert.deepEqual(of({ catalogue: "gone-part", kind: "compute" }), [null, "Compute"], "its kind, and no other part of that kind");
  assert.deepEqual(of({ catalogue: "gone-db", kind: "data", generic: "gone-part", technology: "GoneDB" }), ["GoneDB", "Data"]);
  assert.deepEqual(of({ catalogue: "x", kind: "x" }), [null, ""], "nothing is known of it");
});
test("a piece without a name is called as its caption says, and a blank note is none", () => {
  const all = board(piece("p", 50, 80, says("p", { label: "", note: " \n" })), area("g", 0, 0, 400, 300, { label: "", note: "\t", group: "gone" }));
  const { pieces, groups } = designOf(all, NONE);
  assert.deepEqual([pieces[0].label, pieces[0].note], ["Piece", ""]);
  assert.deepEqual([groups[0].label, groups[0].note, groups[0].kind], ["Group", "", "Group"]);
});

test("each of the twelve shapes is one thing, with all its words or none", () => {
  const said = SHAPES.map(({ id }) => {
    const all = palette("s", id);
    const { drawn, ...rest } = designOf(all, NONE);
    assert.deepEqual([drawn.length, rest], [1, { pieces: [], groups: [], links: [], selected: [] }], id);
    assert.deepEqual([drawn[0].id, drawn[0].element, drawn[0].group], ["b1", all[0].id, null], id);
    return [drawn[0].shape, drawn[0].label];
  });
  assert.deepEqual(said, [
    ["titled box", "Titled box"], ["lane", "Lane"], ["list", "List\nItem 1\nItem 2\nItem 3\nItem 4"], ["diamond", ""], ["process", ""], ["cylinder", ""],
    ["user", ""], ["data store", ""], ["annotation", ""], ["bracket", ""], ["parallel mode", ""], ["transfer arrow", ""],
  ]);
});
test("a shape in a group is one thing there, also with words typed into it, and a copy is another", () => {
  // Excalidraw gives a copy new element and group ids, and keeps its customData, owner included.
  const copy = palette("s", "cylinder", 500, 100).map((e) => ({ ...e, id: `copy-${e.id}`, groupIds: ["copied"] }));
  const all = board(area("g", 0, 0, 400, 300), palette("s", "cylinder", 100, 100), words("in", "Orders", "s-1"), copy, words("beside", "Archive", null, { x: 500, y: 100, groupIds: ["copied"] }));
  assert.deepEqual(designOf(all, NONE).drawn, [
    { id: "b1", element: "s-1", shape: "cylinder", label: "Orders", group: "g1" },
    { id: "b2", element: "copy-s-1", shape: "cylinder", label: "Archive", group: null },
  ]);
});
test("a shape taken out of its Excalidraw group is no more than its parts, so two copies of it stay two", () => {
  // As the arrow buttons have it: `shapeOf` in reach.ts.
  const loose = (id, x, prefix = "") => palette("s", id, x).map((e) => ({ ...e, id: prefix + e.id, groupIds: [] }));
  const all = board(loose("cylinder", 0), loose("cylinder", 500, "copy-"), arrow("a", "s-1", "copy-s-1"));
  const { drawn, links } = designOf(all, NONE);
  assert.deepEqual(drawn.map((d) => [d.id, d.element, d.shape]), [["b1", "s-1", "ellipse"], ["b2", "copy-s-1", "ellipse"]]);
  assert.deepEqual(links.map((l) => [l.from, l.to]), [["b1", "b2"]]);
  assert.deepEqual(designOf(loose("process", 0), NONE).drawn, []);
  assert.deepEqual(designOf(loose("container", 0), NONE).drawn.map((d) => [d.shape, d.label]), [["box", "Titled box"]]);
});
test("shapes drawn by hand are there with their words, and words by themselves", () => {
  const all = board(
    shape("a", 0, 0, 80, 40), words("a-words", "Cron\njob", "a", { originalText: "Cron job" }), shape("b", 100, 0, 80, 40, { type: "ellipse" }), words("b-words", "Internet", "b"),
    shape("c", 200, 0, 80, 40, { type: "diamond" }), words("c-words", "Hit?", "c"), words("d", "TODO: ask about writes", null, { y: 200 }), words("e", "left behind", "never", { y: 300 }),
  );
  assert.deepEqual(designOf(all, NONE).drawn.map((d) => [d.id, d.element, d.shape, d.label]), [
    ["b1", "a", "box", "Cron job"], ["b2", "b", "ellipse", "Internet"], ["b3", "c", "diamond", "Hit?"], ["b4", "d", "words", "TODO: ask about writes"], ["b5", "e", "words", "left behind"],
  ]);
});
test("words grouped by hand with one shape are its words, and with more than one they stand alone", () => {
  const hand = { groupIds: ["hand"] };
  const one = board(piece("p", 300, 0), shape("a", 0, 0, 80, 40, hand), words("w", "Cron job", null, hand), arrow("to", "p-body", "a"));
  const { drawn, links } = designOf(one, NONE);
  assert.deepEqual([drawn.map((d) => [d.element, d.shape, d.label]), links.map((l) => l.to)], [[["a", "box", "Cron job"]], ["b1"]]);

  const store = palette("s", "cylinder").map((e) => ({ ...e, groupIds: [...e.groupIds, "hand"] }));
  assert.deepEqual(designOf(board(store, words("w", "Orders", null, hand)), NONE).drawn.map((d) => [d.shape, d.label]), [["cylinder", "Orders"]]);

  const two = board(shape("a", 0, 0, 80, 40, hand), shape("b", 0, 60, 80, 40, hand), words("w", "Cron job", null, { ...hand, y: 200 }));
  assert.deepEqual(designOf(two, NONE).drawn.map((d) => [d.element, d.shape]), [["w", "words"]]);
});
test("words typed in a box away from its middle are its words, though Excalidraw does not bind them", () => {
  const all = board(piece("p", 0, 0), piece("q", 600, 0), shape("box", 200, 0, 200, 120), words("w", "Cron job", null, { x: 206, y: 50 }), arrow("a", "p-body", "box"), arrow("b", "box", "q-body"), arrow("c", "w", "q-body"));
  const { drawn, links, selected } = designOf(all, new Set(["w"]));
  assert.deepEqual(drawn, [{ id: "b1", element: "box", shape: "box", label: "Cron job", group: null }]);
  assert.deepEqual(links.map((l) => [l.from, l.to]), [["p1", "b1"], ["b1", "p2"], ["b1", "p2"]]);
  assert.deepEqual(selected, ["b1"]);
});
test("words lie in a shape by their middle", () => {
  const at = (x, type = "rectangle", y = 40) => designOf(board(shape("s", 100, 0, 200, 100, { type }), words("w", "Job", null, { x, y })), NONE).drawn.map((d) => d.shape);
  assert.deepEqual([at(81), at(79), at(279), at(281)], [["box"], ["words"], ["box"], ["words"]], "from 100 to 300, and the words are 40 wide");
  assert.deepEqual([at(180, "ellipse"), at(85, "ellipse", 0), at(180, "diamond"), at(110, "diamond", 10)], [["ellipse"], ["words"], ["diamond"], ["words"]], "beside the line of a round shape is outside");
});
test("a name typed on the body of a cylinder is the cylinder's", () => {
  // Its ellipse is 30 high, and the body under it is lines alone, which hold no words. The words wait on the board before the shape, too.
  const name = words("w", "Orders DB", null, { x: 130, y: 180 });
  for (const all of [board(palette("s", "cylinder", 100, 100), name), board(name, palette("s", "cylinder", 100, 100))]) {
    assert.deepEqual(designOf(all, NONE).drawn, [{ id: "b1", element: "s-1", shape: "cylinder", label: "Orders DB", group: null }]);
  }
});
test("words lying in a shape that has words are further lines of it, in the order of the board", () => {
  const all = board(palette("s", "container", 100, 100), words("w1", "Reads links", null, { x: 120, y: 150 }), words("w2", "Counts clicks", null, { x: 120, y: 180 }));
  assert.deepEqual(designOf(all, NONE).drawn.map((d) => [d.shape, d.label]), [["titled box", "Titled box\nReads links\nCounts clicks"]]);
});
test("a big box drawn around pieces has the title that was typed at its top", () => {
  const all = board(shape("around", 0, 0, 600, 400), piece("p", 50, 80), piece("q", 250, 80), words("title", "Backend", null, { x: 10, y: 8 }), arrow("a", "p-body", "q-body"));
  const { pieces, drawn, links } = designOf(all, NONE);
  assert.deepEqual([pieces.length, links.length, drawn.map((d) => [d.element, d.shape, d.label])], [2, 1, [["around", "box", "Backend"]]]);
});
test("words that lie in two shapes, one in the other, are the smaller one's", () => {
  const [outer, inner] = [shape("outer", 0, 0, 600, 400), shape("inner", 100, 100, 200, 120)];
  const [title, name] = [words("title", "Backend", null, { x: 10, y: 8 }), words("name", "Cron job", null, { x: 110, y: 110 })];
  for (const shapes of [[outer, inner], [inner, outer]]) {
    const { drawn } = designOf(board(shapes, title, name), NONE);
    assert.deepEqual(drawn.map((d) => [d.element, d.label]).sort(), [["inner", "Cron job"], ["outer", "Backend"]]);
  }
});
/** What a board says of what was drawn by hand, as `id shape label`, and of its connections. */
const drawing = (...things) => {
  const { drawn, links } = designOf(board(...things), NONE);
  return { drawn: drawn.map((d) => `${d.id} ${d.shape} ${d.label}`), links: links.map((l) => `${l.from} ${l.to}`) };
};
const around = shape("around", 0, 0, 900, 300);
const title = words("title", "Backend", null, { x: 10, y: 8 });
test("words with arrows between them are things of their own in the box around them", () => {
  const nodes = [words("client", "Client", null, { x: 100, y: 150 }), words("server", "Server", null, { x: 400, y: 150 }), words("db", "DB", null, { x: 700, y: 150 })];
  assert.deepEqual(drawing(around, title, nodes, arrow("a", "client", "server"), arrow("b", "server", "db")), {
    drawn: ["b1 box Backend", "b2 words Client", "b3 words Server", "b4 words DB"],
    links: ["b2 b3", "b3 b4"],
  });
});
test("a word with an arrow to a piece beside it is no name of the box around both", () => {
  const internet = words("internet", "Internet", null, { x: 100, y: 150 });
  const p = piece("p", 400, 100);
  assert.deepEqual(drawing(around, title, internet, p, arrow("a", "internet", "p-body")), { drawn: ["b1 box Backend", "b2 words Internet"], links: ["b2 p1"] });
  assert.deepEqual(drawing(around, internet, p, arrow("a", "internet", "p-body")), { drawn: ["b1 words Internet"], links: ["b1 p1"] }, "nor when the box has no name");
  assert.deepEqual(drawing(around, title, internet, p, arrow("a", null, "internet")), { drawn: ["b1 box Backend", "b2 words Internet"], links: [] }, "also when the other end hangs loose");
  const gone = { ...arrow("a", "internet", "p-body"), isDeleted: true };
  assert.deepEqual(drawing(around, title, internet, p, gone).drawn, ["b1 box Backend\nInternet"], "an erased arrow holds on to nothing");
});
test("the only words in an empty box are its name, also when an arrow holds on to them", () => {
  const [p, q, box, name] = [piece("p", 0, 0), piece("q", 600, 0), shape("box", 200, 0, 200, 120), words("w", "Cron job", null, { x: 206, y: 50 })];
  const said = { drawn: ["b1 box Cron job"], links: ["p1 b1", "b1 p2"] };
  assert.deepEqual(drawing(p, q, box, name, arrow("a", "p-body", "w"), arrow("b", "box", "q-body")), said);
  const blank = [words("bound", " ", "box", { x: 280, y: 52 }), words("loose", " ", null, { x: 320, y: 20 })];
  assert.deepEqual(drawing(p, q, box, blank, name, arrow("a", "p-body", "w"), arrow("b", "box", "q-body")), said, "words that say nothing do not count");
  // Boxes lie around this one, one of them with its middle in it. They are not in it.
  const larger = [shape("one", 100, -90, 400, 300), ...area("g", 90, -100, 420, 320)];
  assert.deepEqual(drawing(p, q, larger, box, name, arrow("a", "p-body", "w"), arrow("b", "box", "q-body")), said);
});
test("words that an arrow holds on to are no name of a box with anything else in it, or with words of its own", () => {
  const [q, box, name, a] = [piece("q", 600, 0), shape("box", 200, 0, 200, 120), words("w", "Cron job", null, { x: 206, y: 50 }), arrow("a", "w", "q-body")];
  const others = {
    "a piece": piece("p", 300, 20), "a group": area("g", 320, 20, 60, 60), "a shape": shape("s", 320, 20, 40, 40), "a palette shape": palette("s", "user", 320, 20),
    "a picture": shape("s", 320, 20, 40, 40, { type: "image", fileId: "f1" }), "other words": words("o", "nightly", null, { x: 320, y: 20 }), "words of its own": words("o", "Jobs", "box", { x: 280, y: 52 }),
  };
  for (const [what, other] of Object.entries(others)) {
    const { drawn, links } = designOf(board(q, box, other, name, a), NONE);
    const said = drawn.find((d) => d.element === "w");
    assert.deepEqual([said?.shape, said?.label, links.map((l) => l.from)], ["words", "Cron job", [said?.id]], what);
  }
});
test("words without arrows are the lines of the box that they lie in, with or without others", () => {
  const [one, two] = [words("one", "Cron job", null, { x: 100, y: 100 }), words("two", "every night", null, { x: 100, y: 130 })];
  assert.deepEqual(drawing(around, one, two).drawn, ["b1 box Cron job\nevery night"]);
  assert.deepEqual(drawing(around, one, two, piece("p", 400, 100), arrow("a", "p-body", "two")), { drawn: ["b1 box Cron job", "b2 words every night"], links: ["p1 b2"] });
});
test("the smallest thing around words decides whose they are", () => {
  const [g, note] = [area("g", 500, 50, 380, 200), words("note", "Peak: 10k/s", null, { x: 600, y: 200 })];
  const said = (...things) => designOf(board(...things), NONE).drawn.map((d) => [d.shape, d.label, d.group]);
  assert.deepEqual(said(around, title, g, note), [["box", "Backend", null], ["words", "Peak: 10k/s", "g1"]], "a group in a big box");
  assert.deepEqual(said(around, title, g, shape("box", 580, 180, 100, 60), note), [["box", "Backend", null], ["box", "Peak: 10k/s", "g1"]], "a box in that group");
  assert.deepEqual(said(around, title, piece("p", 100, 100), words("v2", "v2", null, { x: 128, y: 116 })), [["box", "Backend", null], ["words", "v2", null]], "a piece in a big box");
  const picture = shape("picture", 100, 100, 100, 100, { type: "image", fileId: "f1" });
  assert.deepEqual(said(around, title, picture, words("on", "Whiteboard", null, { x: 120, y: 140 })), [["box", "Backend", null], ["words", "Whiteboard", null]], "a picture in a big box");
});
test("words that lie in a group, on a piece or on a picture stand alone", () => {
  const all = board(area("g", 0, 0, 600, 400), piece("p", 50, 80), shape("picture", 300, 100, 100, 100, { type: "image", fileId: "f1" }),
    words("in-group", "Peak: 10k/s", null, { x: 200, y: 300 }), words("on-piece", "v2", null, { x: 78, y: 96 }), words("on-picture", "Whiteboard", null, { x: 320, y: 140 }));
  assert.deepEqual(designOf(all, NONE).drawn.map((d) => [d.element, d.shape, d.group]), [["in-group", "words", "g1"], ["on-piece", "words", "g1"], ["on-picture", "words", "g1"]]);
});
test("what a newer BOB wrote is a drawing with its words", () => {
  const newer = piece("p", 50, 80).map((e) => ({ ...e, customData: { bob: { ...e.customData.bob, v: 2 } } }));
  const { pieces, drawn, links } = designOf(board(newer, piece("q", 250, 80), arrow("a", "q-body", "p-body")), NONE);
  assert.deepEqual([pieces.length, drawn.map((d) => [d.element, d.shape, d.label]), links.map((l) => l.to)], [1, [["p-body", "box", "Cache"]], ["b1"]]);
});

/** Regions side by side, each with a group in it, sixteen pieces and an arrow from each piece to the next: 3,000 elements and more. */
function large() {
  const [regions, inEach] = [50, 16];
  const things = [];
  for (let r = 0; r < regions; r += 1) {
    const x = r * 1000;
    things.push(area(`r${r}`, x, 0, 900, 900), area(`s${r}`, x + 50, 50, 800, 800));
    for (let n = 0; n < inEach; n += 1) {
      things.push(piece(`p${r}-${n}`, x + 80 + (n % 4) * 180, 100 + Math.floor(n / 4) * 180));
      if (n > 0) things.push(arrow(`a${r}-${n}`, `p${r}-${n - 1}-body`, `p${r}-${n}-body`), words(`w${r}-${n}`, "reads", `a${r}-${n}`));
    }
  }
  return board(...things);
}
test("a board of 3,000 elements is read in well under a tenth of a second, also with all of it selected", () => {
  const all = large();
  assert.ok(all.length >= 3000, `${all.length}`);
  const everything = new Set(all.map((e) => e.id));
  // The best of five: the first ones run before the code is compiled, and something else may hold up any of them.
  const times = [1, 2, 3, 4, 5].map(() => {
    const start = performance.now();
    const { pieces, links, selected } = designOf(all, everything);
    const took = performance.now() - start;
    assert.deepEqual([pieces.length, links.length, selected.length], [800, 750, 50]);
    return took;
  });
  assert.ok(Math.min(...times) < 100, `${times.map(Math.round)} ms`);
});
test("a board says the same after the rules have put it right", () => {
  const all = board(scene(), palette("s", "cylinder", 600, 500), piece("copied", 700, 100), arrow("late", "copied-icon", "s-1"));
  const tidied = fixed(all);
  whole(tidied, AROUND);
  const said = ({ groups, pieces, drawn, links }) => [groups, pieces, drawn, links].map((things) => things.map(({ id, ...rest }) => JSON.stringify(rest)).sort());
  assert.deepEqual(said(designOf(tidied, NONE)), said(designOf(all, NONE)));
});
test("what is selected is called by its name, or else by what it is", () => {
  const all = board(
    area("services", 50, 50, 500, 300, { label: "Services" }), area("unnamed", 2000, 0, 300, 300, { group: "region", label: "" }),
    piece("p", 80, 100, says("p", { label: "Click\ncounts" })), piece("q", 300, 100, says("q", { ...redis, label: " " })),
    shape("cron", 100, 500, 120, 60), words("cron-words", "Cron job", "cron"), shape("bare", 400, 500, 120, 60),
    arrow("add", "p-body", "q-body"), words("add-words", "add click", "add"), arrow("runs", "q-body", "cron"), arrow("to", "cron", "bare"),
  );
  const called = (...ids) => namesOf(designOf(all, new Set(ids)));
  assert.deepEqual(called("p-body", "q-body"), ["Click counts", "Piece"], "a piece without a name is a Piece for all of BOB");
  assert.deepEqual(called("services-group", "p-body"), ["Services"], "a group stands for what it holds");
  assert.deepEqual(called("unnamed-group"), ["Group"]);
  assert.deepEqual(called("cron", "bare"), ["Cron job", "Box"]);
  assert.deepEqual(called("add", "runs"), ["add click", "Arrow"]);
  assert.deepEqual(called(), []);
});
