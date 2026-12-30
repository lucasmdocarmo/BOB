// While a lesson lies over a board, no key and no copy of it reaches the drawing.
import assert from "node:assert/strict";
import { test } from "node:test";
import { holdKeys, isHeld } from "../../src/lesson/keys.ts";

const body = new EventTarget();
globalThis.document = { body };
/** Whether an event that has come to the body goes on to the document. */
const goesOn = (type) => {
  const event = new Event(type, { bubbles: true });
  let stopped = false;
  event.stopPropagation = () => { stopped = true; };
  body.dispatchEvent(event);
  return !stopped;
};
const ALL = ["keydown", "keyup", "cut", "copy", "paste"];

test("while they are held no key and no copy goes on, and afterwards all do", () => {
  assert.equal(isHeld(), false);
  assert.deepEqual(ALL.filter(goesOn), ALL);
  const end = holdKeys();
  assert.equal(isHeld(), true);
  assert.deepEqual(ALL.filter(goesOn), []);
  assert.equal(goesOn("click"), true);
  end();
  assert.equal(isHeld(), false);
  assert.deepEqual(ALL.filter(goesOn), ALL);
});
test("React's development mode begins twice: one end leaves the other in force, and ends only once", () => {
  const [first, second] = [holdKeys(), holdKeys()];
  first();
  first();
  assert.equal(isHeld(), true);
  assert.deepEqual(ALL.filter(goesOn), []);
  second();
  assert.equal(isHeld(), false);
});
