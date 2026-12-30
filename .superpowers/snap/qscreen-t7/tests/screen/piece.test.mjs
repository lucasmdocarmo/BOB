import { test } from "node:test";
import assert from "node:assert/strict";
import { bobOf, isIcon, roleOf, stamp } from "../../src/pieces/bob.ts";
import { groupSkeletons } from "../../src/pieces/group.ts";
import { captionLines, cleanName, pieceSkeletons, under } from "../../src/pieces/piece.ts";
import { SHAPES, shapeSkeletons } from "../../src/pieces/shapes.ts";
import { measured } from "./help/elements.mjs";

test("a caption wraps at 14 characters and shows three lines", () => {
  assert.equal(captionLines("Redirect service"), "Redirect\nservice");
  assert.equal(captionLines("Cache"), "Cache");
  assert.equal(captionLines("One two three four five six seven eight nine ten"), "One two three\nfour five six\nseven eight...");
  assert.equal(captionLines("Averyveryverylongwordwithoutanyspace"), "Averyveryveryl...");
});

test("whatever is cut from a caption ends in three dots, where it was cut and once", () => {
  assert.equal(captionLines("Averyveryverylongword and more"), "Averyveryveryl...\nand more");
  assert.equal(captionLines("Links Averyveryverylongword"), "Links\nAveryveryveryl...");
  assert.equal(captionLines("one-is-longer two-is-longer Averyveryverylongword four"), "one-is-longer\ntwo-is-longer\nAveryveryveryl...");
  assert.equal(captionLines("exactlyfourtee n"), "exactlyfourtee\nn", "fourteen fit");
});

test("a typed name is cleaned", () => {
  assert.equal(cleanName("  Link   cache \n", "Cache"), "Link cache");
  assert.equal(cleanName("   ", "Cache"), "Cache");
  assert.equal(cleanName("x".repeat(80), "Cache").length, 60);
});

test("a cut never leaves half a character, which the library could not save", () => {
  const face = "\u{1F600}"; // two units of text, one character
  assert.equal(cleanName(`${"x".repeat(59)}${face}y`, "Cache"), `${"x".repeat(59)}${face}`);
  assert.equal(captionLines(`${"x".repeat(13)}${face}y`), `${"x".repeat(13)}${face}...`);
});

test("a piece is an icon, a caption and a body on top, in one group", () => {
  const [icon, caption, body] = pieceSkeletons({ owner: "p1", catalogue: "redis", kind: "cache", generic: "cache", technology: "Redis", label: "Link cache", icon: "icon-si-redis", ink: "#e6e6e6", measure: measured, x: 148, y: 224 });
  assert.deepEqual([icon.id, caption.id, body.id], ["p1-icon", "p1-caption", "p1-body"]);
  assert.deepEqual([icon.groupIds, caption.groupIds, body.groupIds], [["p1-parts"], ["p1-parts"], ["p1-parts"]]);
  assert.deepEqual({ x: icon.x, y: icon.y, width: icon.width, height: icon.height, fileId: icon.fileId, status: icon.status }, { x: 124, y: 200, width: 48, height: 48, fileId: "icon-si-redis", status: "saved" });
  assert.deepEqual({ x: caption.x, y: caption.y, text: caption.text, fontSize: caption.fontSize, fontFamily: caption.fontFamily, textAlign: caption.textAlign, strokeColor: caption.strokeColor },
    { x: 148, y: 256, text: "Link cache", fontSize: 14, fontFamily: 2, textAlign: "center", strokeColor: "#e6e6e6" });
  assert.deepEqual({ width: body.width, height: body.height, strokeColor: body.strokeColor, backgroundColor: body.backgroundColor, fillStyle: body.fillStyle }, { width: 70, height: 72, strokeColor: "transparent", backgroundColor: "#ffffff01", fillStyle: "solid" });
  assert.deepEqual(body.customData.bob, { v: 1, role: "body", owner: "p1", catalogue: "redis", kind: "cache", generic: "cache", technology: "Redis", label: "Link cache", note: "" });
  assert.deepEqual(icon.customData.bob, { v: 1, role: "icon", owner: "p1" });
});

// Excalidraw draws a text from a picture of its own, with a margin of half the text's size. With an odd size the picture of
// a text on a whole pixel lies between two rows of the screen, and one row of the letters is lost.
test("every text has an even size, or a row of its letters is lost on the screen", () => {
  const place = { x: 0, y: 0, width: 400, height: 300 };
  const drawn = {
    piece: pieceSkeletons({ owner: "p1", catalogue: "cache", kind: "cache", generic: null, technology: null, label: "Cache", icon: "icon-cache", ink: "#e6e6e6", measure: measured, x: 0, y: 0 }),
    group: groupSkeletons({ owner: "g1", group: "region", label: "Region", ...place, line: "#998800", fill: "#111111", tagText: "#ffffff" }),
    shapes: SHAPES.flatMap(({ id }) => shapeSkeletons({ owner: "s1", shape: id, x: 0, y: 0, ink: "#e6e6e6" })),
  };
  for (const [what, parts] of Object.entries(drawn)) {
    const sizes = parts.flatMap((part) => [...(part.type === "text" ? [part.fontSize] : []), ...(part.label ? [part.label.fontSize] : [])]);
    assert.ok(sizes.length > 0, `${what} has words`);
    for (const size of sizes) assert.equal(size % 2, 0, `${what}: ${size}`);
  }
});

test("the body is last, invisible and still solid", () => {
  const parts = pieceSkeletons({ owner: "p1", catalogue: "cache", kind: "cache", generic: null, technology: null, label: "Link cache", note: "Keeps links for a day", icon: "icon-cache", ink: "#e6e6e6", measure: measured, x: 45, y: 44 });
  assert.deepEqual(parts.map(roleOf), ["icon", "caption", "body"]);
  assert.deepEqual(parts.map((s) => bobOf(s).owner), ["p1", "p1", "p1"]);
  const body = parts.at(-1);
  assert.equal(body.type, "rectangle");
  assert.equal(body.fillStyle, "solid", "any other fill would let presses and arrows through");
  assert.deepEqual([body.x, body.y], [10, 20]);
  assert.equal(bobOf(body).note, "Keeps links for a day");
});

test("icon and caption have their place under a body", () => {
  assert.deepEqual(under({ x: 100, y: 200, width: 96, height: 104 }), { icon: { x: 124, y: 200, width: 48, height: 48 }, middle: 148, top: 256 });
});

test("what a newer BOB wrote is not read as BOB's", () => {
  assert.equal(bobOf({ customData: { bob: { v: 2, role: "body", owner: "x" } } }), undefined);
  assert.equal(bobOf({ customData: { bob: "body" } }), undefined);
  assert.equal(bobOf({}), undefined);
  assert.ok(isIcon("icon-cache") && !isIcon("abc") && !isIcon(null));
});

test("what is damaged is not read as BOB's either", () => {
  for (const bob of [null, 5, {}, { v: 1 }, { v: 1, role: "body" }, { v: 1, role: "body", owner: 7 }, { v: 1, role: "wheel", owner: "x" }]) {
    assert.equal(bobOf({ customData: { bob } }), undefined, JSON.stringify(bob));
  }
});

test("a damaged body or group is still BOB's, with a default for what cannot be read", () => {
  const read = (bob) => bobOf({ customData: { bob: { v: 1, owner: "x", ...bob } } });
  const nameless = { v: 1, role: "body", owner: "x", catalogue: "unknown", kind: "unknown", generic: null, technology: null, label: "Piece", note: "" };
  assert.deepEqual(read({ role: "body" }), nameless);
  assert.deepEqual(read({ role: "body", catalogue: 1, kind: null, generic: 2, technology: {}, label: 5, note: [] }), nameless);
  assert.deepEqual(read({ role: "body", catalogue: "redis", label: " \n " }), { ...nameless, catalogue: "redis" }, "Excalidraw erases an empty text, so a name has a word");
  assert.deepEqual(read({ role: "body", answer: 6 }), { ...nameless, answer: 6 }, "or the lesson's answer would come a second time");
  assert.deepEqual(read({ role: "body", answer: "6" }), nameless);
  assert.deepEqual(read({ role: "group", label: "VPC", note: 0 }), { v: 1, role: "group", owner: "x", group: "plain", label: "VPC", note: "" });
  assert.equal(read({ role: "group" }).label, "Group");
  const whole = { v: 1, role: "group", owner: "x", group: "vpc", label: "VPC", note: "" };
  assert.equal(bobOf({ customData: { bob: whole } }), whole, "what is whole is handed on as it is");
});

test("a stored name is handed out as clean as a typed one, and what is stored stays", () => {
  const names = ["Pay\tments", "Pay\r\nments", "Pay\rments", "Pay\nments", " Payments", "Payments ", "Pay  ments", "Cafe\u0301", "x".repeat(80), " \t\r\n "];
  for (const role of ["body", "group"]) {
    const rest = role === "body" ? { catalogue: "redis", kind: "cache", generic: null, technology: null } : { group: "vpc" };
    for (const label of names) {
      const bob = { v: 1, role, owner: "x", ...rest, label, note: "" };
      const before = structuredClone(bob);
      const clean = cleanName(label, role === "body" ? "Piece" : "Group");
      assert.deepEqual(bobOf({ customData: { bob } }), { ...before, label: clean });
      assert.deepEqual(bob, before);
      const whole = { ...bob, label: clean };
      assert.equal(bobOf({ customData: { bob: whole } }), whole, `${JSON.stringify(clean)} needs no more cleaning`);
    }
  }
  assert.equal(cleanName("Cafe\u0301", ""), "Caf\u00e9", "Excalidraw writes such a letter as one");
});

test("every stamp is new", () => {
  assert.equal(new Set(Array.from({ length: 1000 }, stamp)).size, 1000);
  assert.match(stamp(), /^[0-9a-z]+-\d+$/);
});

const FAMILY = "\u{1F468}\u200d\u{1F469}\u200d\u{1F467}\u200d\u{1F466}"; // one picture, seven characters
const ROCKET = "\u{1F680}";
const wraps = (names) => {
  for (const [name, lines] of Object.entries(names)) assert.equal(captionLines(name), lines.join("\n"), name);
};

test("wide letters count two, and a run of them breaks between any two", () => {
  wraps({
    "支付服务网关台": ["支付服务网关台"],
    "支付服务网关管理平台系统": ["支付服务网关管", "理平台系统"],
    "ペイメントゲートウェイサービス": ["ペイメントゲー", "トウェイサービ", "ス"],
    "결제서비스관리자화면": ["결제서비스관리", "자화면"],
    "ＡＢＣＤＥＦＧＨ": ["ＡＢＣＤＥＦＧ", "Ｈ"],
    ["支".repeat(60)]: ["支".repeat(7), "支".repeat(7), `${"支".repeat(7)}...`],
    ["支".repeat(21)]: ["支".repeat(7), "支".repeat(7), "支".repeat(7)],
  });
});
test("a word of wide letters stays whole when a line can hold it", () => {
  wraps({
    "결제 서비스 관리자 화면": ["결제 서비스", "관리자 화면"],
    "使用 Redis 缓存服务": ["使用 Redis", "缓存服务"],
    "Redis 缓存服务器集群管理": ["Redis 缓存服务", "器集群管理"],
  });
});
test("Latin words among wide letters are not broken, only cut when no line can hold them", () => {
  wraps({
    "订单Order服务Service网关": ["订单Order服务", "Service网关"],
    "中Averyveryverylongword文": ["中", "Averyveryveryl...", "文"],
  });
});
test("an emoji counts two and is never cut in half, a joined one neither", () => {
  wraps({
    [ROCKET.repeat(10)]: [ROCKET.repeat(7), ROCKET.repeat(3)],
    [ROCKET.repeat(30)]: [ROCKET.repeat(7), ROCKET.repeat(7), `${ROCKET.repeat(7)}...`],
    [FAMILY.repeat(8)]: [FAMILY.repeat(7), FAMILY],
    [`支付服务网关${FAMILY}`]: [`支付服务网关${FAMILY}`],
    [`支付服务网关台${FAMILY}`]: ["支付服务网关台", FAMILY],
    [`exactlythirte${FAMILY}n`]: [`exactlythirte${FAMILY}...`],
    [`exactlyfourtee${FAMILY}`]: ["exactlyfourtee..."],
    ["\u{1F1E7}\u{1F1F7}".repeat(8)]: ["\u{1F1E7}\u{1F1F7}".repeat(7), "\u{1F1E7}\u{1F1F7}"], // flags are two characters
    ["\u2764\ufe0f".repeat(8)]: ["\u2764\ufe0f".repeat(7), "\u2764\ufe0f"], // a sign turned into a picture
  });
  assert.equal(cleanName(`${"x".repeat(55)}${FAMILY}`, "Cache"), "x".repeat(55), "a name is not cut inside one either");
});
test("marks over a letter take no room", () => {
  const letter = "q\u030c"; // has no single character
  wraps({ [letter.repeat(14)]: [letter.repeat(14)], [letter.repeat(15)]: [`${letter.repeat(14)}...`] });
  assert.equal(cleanName(`q${"\u030c".repeat(80)}`, "Cache").length, 60, "one letter with too many marks still leaves a name");
});
test("marks beside a letter take room, as those of Hindi and Tamil do", () => {
  const [hindi, tamil] = ["\u092d\u093e", "\u0b95\u0bbe"]; // a letter and the vowel after it
  wraps({
    [hindi.repeat(7)]: [hindi.repeat(7)],
    [hindi.repeat(8)]: [`${hindi.repeat(7)}...`],
    [`${tamil.repeat(4)} ${tamil.repeat(4)}`]: [tamil.repeat(4), tamil.repeat(4)],
    ["\u0915\u0941".repeat(14)]: ["\u0915\u0941".repeat(14)], // this vowel is written under its letter
    ["exactlythirte\u0b95\u0bc6\u0bbe"]: ["exactlythirte..."], // a letter of three units would stand out by two
  });
});
test("no line begins with closing punctuation, unless nothing else is left", () => {
  wraps({
    "支付服务网关台、订单": ["支付服务网关", "台、订单"],
    "「支付服务网关」、订单": ["「支付服务网", "关」、订单"],
    "支付服务网关台!": ["支付服务网关", "台!"],
    "Averyveryverylongword、文": ["Averyveryveryl...", "文"], // it goes with what is cut
    "exactlyfourtee、文": ["exactlyfourtee", "、文"], // both do not fit
    ["。".repeat(10)]: ["。".repeat(7), "。".repeat(3)],
  });
});

const SEATS = { owner: "p1", catalogue: "postgresql", kind: "data", generic: "sql", technology: "PostgreSQL", label: "Seats", icon: "icon-si-postgresql", ink: "#1e1e1e", measure: measured, x: 200, y: 100, shown: "drawn" };

test("a drawn piece is an outline, its words and a body on top, around the point it was asked for", () => {
  const parts = pieceSkeletons(SEATS);
  assert.deepEqual(parts.map(roleOf), ["outline", "caption", "small", "body"]);
  const [outline, name, small, body] = parts;
  assert.deepEqual([outline.type, outline.roughness, outline.strokeColor, outline.backgroundColor], ["line", 1, "#1e1e1e", "transparent"]);
  assert.deepEqual([name.text, name.fontSize, name.fontFamily, small.text, small.fontSize, small.fontFamily], ["Seats", 16, 8, "PostgreSQL", 12, 8]);
  assert.deepEqual([body.x + body.width / 2, body.y + body.height / 2], [200, 100]);
  assert.deepEqual([outline.x + outline.points[0][0], outline.y], [body.x, body.y + 10], "a line lies where its first point is");
  assert.equal(name.x, 200);
  assert.equal(bobOf(body).shown, "drawn");
  assert.ok(parts.every((part) => part.groupIds[0] === "p1-parts"));
});

test("the same piece is sketched with the same strokes each time, and another with others", () => {
  const seed = (owner) => pieceSkeletons({ ...SEATS, owner })[0].seed;
  assert.equal(seed("p1"), seed("p1"));
  assert.notEqual(seed("p1"), seed("p2"));
});

test("what others run is a dashed box, and a person has the name under the figure", () => {
  const [box] = pieceSkeletons({ ...SEATS, catalogue: "stripe", kind: "edge", generic: "external-service", technology: "Stripe", label: "Payments" });
  assert.deepEqual([box.type, box.strokeStyle], ["rectangle", "dashed"]);
  const [figure, name] = pieceSkeletons({ ...SEATS, catalogue: "user", kind: "edge", generic: null, technology: null, label: "Buyer" });
  assert.equal(figure.height, 48);
  assert.equal(name.y, 100 + 24 + 8);
});
