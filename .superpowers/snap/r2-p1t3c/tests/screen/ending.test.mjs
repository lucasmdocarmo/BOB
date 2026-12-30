// What the end of a question says of each stage.
import assert from "node:assert/strict";
import { test } from "node:test";
import { rowsOf } from "../../src/challenge/ending.ts";
import { STAGES } from "../../src/challenge/stages.ts";

const NOTHING = { text: "", version: 0, ready: null, solved: false, judged: null };
/** Nine stages of which these have something. A drawing makes each drawn stage without words one of the learner's own. */
function rows(some, isDrawn = false, messages = [], changed = []) {
  const answers = STAGES.map((_, i) => ({ ...NOTHING, ...some[i + 1] }));
  const states = answers.map(({ text, ready, solved, judged }, i) => {
    const isEmpty = !text && !(isDrawn && i >= 4 && i <= 7);
    return isEmpty ? { name: "empty", ready: null } : { name: changed.includes(i + 1) ? "changed" : judged ? "submitted" : solved ? "solved" : "own", ready };
  });
  return rowsOf(answers, states, messages);
}
const by = (all) => all.map((row) => ({ "Solved by BOB": "b", "Your answer": "y", "On the board": "o", Skipped: "-" })[row.by]).join("");

test("each of the nine stages has a row with its number and name", () => {
  const all = rows({});
  assert.deepEqual(all.map(({ stage }) => stage), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(all[5].name, "6 - System Design");
  assert.equal(by(all), "---------");
});

test("a stage is BOB's, the learner's or skipped, with its last verdict", () => {
  const all = rows({ 1: { text: "Reads", ready: true, judged: "a" }, 2: { text: "100 a day", solved: true, ready: false, judged: "b" }, 3: { text: "Post" }, 9: { text: "None" } });
  assert.equal(by(all), "yby-----y");
  assert.deepEqual(all.slice(0, 4).map(({ ready }) => ready), [true, false, null, null]);
});

test("a solution that was taken away again leaves the stage skipped", () => {
  assert.equal(by(rows({ 1: { solved: true } })), "---------");
});

test("the drawing is of the stages that have something to show for it", () => {
  // BOB solved stage 6, and the learner went on to the end: the drawing is not their answer to stages 5, 7 and 8.
  assert.equal(by(rows({ 6: { solved: true } }, true)), "----oboo-");
  assert.equal(by(rows({ 6: { ready: true, judged: "a" }, 8: { text: "The cache" } }, true)), "----oyoy-");
  // Nothing tells which of the four it was drawn for.
  assert.equal(by(rows({}, true)), "----oooo-");
});

const said = (aim, stage, more = {}) => ({ id: `${aim}-${stage}`, role: "claude", aim, stage, text: "So.", ended: "whole", ready: null, proposal: null, state: null, ...more });

test("a verdict shows only while it is about what stands there", () => {
  const judged = { text: "Reads", ready: false, judged: "a" };
  assert.deepEqual([rows({ 1: judged })[0].ready, rows({ 1: judged }, false, [], [1])[0].ready], [false, null]);
});

test("BOB's solution has a verdict only when Claude has judged it", () => {
  const both = { 6: { solved: true, ready: false, judged: "a" } };
  const ready = (messages) => rows(both, true, messages)[5].ready;
  const review = said("review", 6, { ready: false });
  // The answer is in words alone, or its changes were taken back: what was judged stands there again, and is not BOB's.
  assert.equal(ready([review, said("solve", 6)]), null);
  assert.equal(ready([review, said("solve", 6, { proposal: { edits: [{}], dropped: 0 }, state: "applied" })]), null);
  assert.equal(ready([said("solve", 6), review]), false);
  // What the learner does not have is nothing that could have been judged, nor is what was said of another stage.
  for (const state of ["open", "discarded"]) assert.equal(ready([review, said("solve", 6, { proposal: { edits: [{}], dropped: 0 }, state })]), false, state);
  assert.equal(ready([review, said("solve", 7), said("solve", 6, { ended: "stopped" })]), false);
  // The chat was cleared, or the lesson solved it: nothing speaks against it.
  assert.equal(ready([]), false);
});
