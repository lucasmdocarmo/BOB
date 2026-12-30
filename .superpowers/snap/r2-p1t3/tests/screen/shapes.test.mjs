import { test } from "node:test";
import assert from "node:assert/strict";
import { entry } from "../../src/catalogue/catalogue.ts";
import { SHAPES, shapeSize, shapeSkeletons } from "../../src/pieces/shapes.ts";
import { tidy } from "../../src/pieces/tidy.ts";
import { AROUND, made } from "./help/elements.mjs";

const drawn = (shape) => shapeSkeletons({ owner: "s1", shape, x: 10, y: 20, ink: "#e6e6e6" });

test("there are twelve shapes, and each says what it is", () => {
  assert.equal(SHAPES.length, 12);
  for (const { id, means } of SHAPES) {
    const parts = shapeSkeletons({ owner: "s1", shape: id, x: 10, y: 20, ink: "#e6e6e6" });
    assert.ok(parts.length > 0, id);
    assert.ok(parts.every((p) => p.customData.bob.role === "shape" && p.customData.bob.shape === id && p.customData.bob.owner === "s1"), id);
    assert.equal(new Set(parts.map((p) => p.groupIds?.[0])).size, 1, id);
    if (means) assert.ok(entry(means), `${id} means ${means}`);
  }
  assert.deepEqual(SHAPES.filter((s) => ["container", "hcontainer"].includes(s.id)).map((s) => s.name), ["Titled box", "Lane"]);
});

test("the rules leave a shape alone", () => {
  const parts = shapeSkeletons({ owner: "s1", shape: "cylinder", x: 0, y: 0, ink: "#e6e6e6" }).flatMap(made);
  parts[0].width *= 3;
  assert.deepEqual(tidy(parts, AROUND), { fixes: [], order: null });
});

// Excalidraw gives the text it makes inside a box neither the box's group nor its customData.
test("the words in a box carry the box's group and tag", () => {
  for (const { id } of SHAPES) {
    for (const part of drawn(id).filter((p) => p.label)) {
      assert.deepEqual(part.label.groupIds, part.groupIds, id);
      assert.deepEqual(part.label.customData, part.customData, id);
    }
  }
});

// What is placed with its middle somewhere needs the size before Excalidraw has made it.
test("a shape lies where it is put and is as large as it says", () => {
  for (const { id } of SHAPES) {
    const boxes = drawn(id).filter((p) => p.type !== "text").map((p) => {
      const xs = p.points?.map(([x]) => p.x + x) ?? [p.x, p.x + p.width];
      const ys = p.points?.map(([, y]) => p.y + y) ?? [p.y, p.y + p.height];
      return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
    });
    const { width, height } = shapeSize(id);
    assert.equal(Math.min(...boxes.map((b) => b.left)), 10, id);
    assert.equal(Math.min(...boxes.map((b) => b.top)), 20, id);
    assert.equal(Math.max(...boxes.map((b) => b.right)), 10 + width, id);
    assert.equal(Math.max(...boxes.map((b) => b.bottom)), 20 + height, id);
  }
});

test("a shape that does not exist has no parts", () => {
  assert.deepEqual(drawn("hexagon"), []);
  assert.deepEqual(shapeSize("hexagon"), { width: 0, height: 0 });
});

test("a shape looks as BOB's pen draws, until something else is picked", () => {
  const PEN = { strokeColor: "#e6e6e6", backgroundColor: "transparent", strokeWidth: 1, roughness: 0 };
  for (const { id } of SHAPES) {
    for (const part of drawn(id).filter((p) => p.type !== "text" && p.backgroundColor === "transparent")) {
      for (const [name, value] of Object.entries(PEN)) assert.equal(part[name], value, `${id} ${name}`);
    }
  }
});

test("a shape gets what is picked in the style panel, and so do its words", () => {
  const pen = { strokeColor: "#e03131", backgroundColor: "#ffc9c9", fillStyle: "hachure", strokeWidth: 4, strokeStyle: "dashed", roughness: 2, opacity: 40 };
  for (const { id } of SHAPES) {
    for (const part of shapeSkeletons({ owner: "s1", shape: id, x: 0, y: 0, ink: "#e6e6e6", pen })) {
      const words = part.type === "text" ? part : part.label;
      if (words) assert.deepEqual([words.strokeColor, words.opacity], ["#e03131", 40], id);
      if (part.type === "text") continue;
      // The yellow diamonds are what marks parallel mode.
      const isMark = id === "parallel" && part.type === "diamond";
      const wanted = isMark ? { ...pen, backgroundColor: "#ffd43b", fillStyle: "solid" } : pen;
      for (const [name, value] of Object.entries(wanted)) assert.equal(part[name], value, `${id} ${name}`);
      assert.ok(part.roundness === null || part.type === "line", id);
    }
  }
});
