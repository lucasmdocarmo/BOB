// The shapes that a drawn piece has: which one, how large, and where its words lie in it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { entry, technologyOf } from "../../src/catalogue/catalogue.ts";
import { enclosing } from "../../src/pieces/bob.ts";
import { formOf, smallLine, strokeOf } from "../../src/pieces/outline.ts";
import { layoutOf, sizeOf } from "../../src/pieces/piece.ts";
import { measured } from "./help/elements.mjs";

/** What the body of a piece says, for an entry of the catalogue. */
function body(id, label, more = {}) {
  const { kind, generic, ...e } = entry(id);
  return { v: 1, role: "body", owner: "p", catalogue: id, kind, generic, technology: technologyOf({ ...e, kind, generic }), label, note: "", shown: "drawn", ...more };
}
const isInside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height;
const PLACES = ["user", "service", "postgresql", "kafka", "stripe"];

test("the shape tells the type", () => {
  const form = (id) => formOf(body(id, "x"));
  assert.deepEqual(
    ["user", "service", "worker", "api-gateway", "postgresql", "redis", "object-storage", "kafka", "queue", "stripe", "external-service", "dns"].map(form),
    ["person", "box", "box", "box", "cylinder", "cylinder", "cylinder", "tube", "tube", "dashed", "dashed", "box"],
  );
});

test("the product stands under the name, and only when the name does not say it", () => {
  assert.equal(smallLine(body("postgresql", "Seats")), "PostgreSQL");
  assert.equal(smallLine(body("postgresql", "PostgreSQL")), "");
  assert.equal(smallLine(body("postgresql", "postgresql")), "");
  assert.equal(smallLine(body("metrics", "Sales watch")), "Metrics");
  assert.equal(smallLine(body("service", "Booking", { catalogue: "gone", technology: null })), "");
});

for (const label of ["Seats", "Booking service for all events of the year", "Averyveryverylongwordwithoutanyspace", "\u4e88\u7d04\u30b5\u30fc\u30d3\u30b9\u306e\u30c7\u30fc\u30bf"]) {
  for (const id of PLACES) {
    test(`the words of "${label}" lie inside ${id}, and apart`, () => {
      const { body: size, outline, name, small } = layoutOf(body(id, label), measured);
      const whole = { x: 0, y: 0, ...size };
      for (const place of [outline, name, small].filter(Boolean)) assert.ok(isInside(place, whole), JSON.stringify({ place, whole }));
      if (id !== "user") for (const place of [name, small].filter(Boolean)) assert.ok(isInside(place, outline));
      if (small) assert.ok(small.y >= name.y + name.height);
      assert.equal(size.width % 2, 0);
      assert.equal(outline.height % 2, 0);
      assert.equal(outline.x + outline.width / 2, size.width / 2);
    });
  }
}

test("words keep off the lid of a cylinder and off the compartments of a tube", () => {
  const { outline, name } = layoutOf(body("postgresql", "Seats"), measured);
  assert.ok(name.y >= outline.y + 20);
  const tube = layoutOf(body("kafka", "A long name of a queue"), measured);
  assert.ok(tube.name.x + tube.name.width <= tube.outline.x + tube.outline.width - 56);
});

test("a short name has a box of the least size", () => {
  assert.deepEqual(sizeOf(body("service", "Api"), measured), { width: 120, height: 60 });
});

test("a stroke fills its box exactly, and a box has none", () => {
  for (const form of ["person", "cylinder", "tube"]) {
    const points = strokeOf(form, { width: 140, height: 80 });
    assert.deepEqual(enclosing(points.map(([x, y]) => ({ x, y, width: 0, height: 0 }))), { x: 0, y: 0, width: 140, height: 80 }, form);
    assert.ok(points.length < 120);
  }
  assert.equal(strokeOf("box", { width: 140, height: 80 }), null);
  assert.equal(strokeOf("dashed", { width: 140, height: 80 }), null);
});

test("a body from before is as large as it was", () => {
  const { shown, ...old } = body("cache", "Link cache");
  assert.equal(shown, "drawn");
  assert.deepEqual(sizeOf(old, measured), { width: 70, height: 72 });
  assert.deepEqual(sizeOf({ ...old, shown: "icon" }, measured), { width: 70, height: 72 });
});
