import { test } from "node:test";
import assert from "node:assert/strict";
import { around, groupSkeletons } from "../../src/pieces/group.ts";

const vpc = (more = {}) => groupSkeletons({ owner: "g1", group: "vpc", label: "VPC", x: 0, y: 0, width: 320, height: 200, fill: "#deb85c14", line: "#8a7440", tagText: "#ffffff", ...more });

test("a group drawn around pieces leaves room for its tag", () => {
  assert.deepEqual(around([{ x: 100, y: 100, width: 96, height: 104 }, { x: 300, y: 150, width: 96, height: 104 }]), { x: 76, y: 56, width: 344, height: 222 });
});

test("a group is a rectangle and a tag with its title", () => {
  const [box, tag] = groupSkeletons({ owner: "g1", group: "vpc", label: "VPC", x: 0, y: 0, width: 320, height: 200, fill: "#deb85c14", line: "#8a7440", tagText: "#ffffff" });
  assert.deepEqual([box.id, tag.id, box.groupIds, tag.groupIds], ["g1-group", "g1-tag", ["g1-parts"], ["g1-parts"]]);
  assert.deepEqual(box.customData.bob, { v: 1, role: "group", owner: "g1", group: "vpc", label: "VPC", note: "" });
  assert.deepEqual({ x: tag.x, y: tag.y, height: tag.height, backgroundColor: tag.backgroundColor, text: tag.label.text, colour: tag.label.strokeColor }, { x: 10, y: 10, height: 22, backgroundColor: "#8a7440", text: "VPC", colour: "#ffffff" });
});

test("a group shows the colours it is given, on a fill that a press meets", () => {
  const [box, tag] = vpc();
  assert.deepEqual([box.strokeColor, box.backgroundColor, box.fillStyle, tag.fillStyle], ["#8a7440", "#deb85c14", "solid", "solid"]);
  assert.deepEqual(tag.customData.bob, { v: 1, role: "tag", owner: "g1" });
});

test("a title belongs to its group from the start", () => {
  const { label } = vpc()[1];
  assert.deepEqual([label.id, label.groupIds, label.customData.bob], ["g1-title", ["g1-parts"], { v: 1, role: "title", owner: "g1" }]);
});

test("a tag has no width: Excalidraw makes it as wide as its title, and would break a title that is wider", () => {
  assert.ok(!("width" in vpc()[1]));
});

test("only a service boundary has a dashed line", () => {
  assert.deepEqual([vpc()[0].strokeStyle, vpc({ group: "boundary" })[0].strokeStyle], ["solid", "dashed"]);
});
