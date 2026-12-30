// What the buttons of a stage do, without the screen: above all what they do not ask Claude for a second time.
import assert from "node:assert/strict";
import { test } from "node:test";
import { pressing } from "../../src/challenge/pressing.ts";

const solution = (state, more = {}) => ({ id: `s-${state}`, role: "claude", aim: "solve", stage: 6, ended: "whole", text: "So.", state, proposal: { edits: [{ do: "write", text: "A line.", why: "" }], dropped: 0 }, ...more });

/** The presses at stage 6, and all that came of them, in order. */
function at(messages = [], more = {}) {
  const log = [];
  const note = (name) => (...of) => void log.push([name, ...of]);
  const does = pressing({
    attempt: { get: () => ({ attempt: { stage: 6 } }) },
    chat: { get: () => ({ messages }) },
    canTeach: false,
    isAnswering: false,
    canAsk: true,
    hasLessons: () => false,
    ...Object.fromEntries(["ask", "say", "goTo", "askGuess", "askBeforeLesson", "teach", "markSolved", "open", "finish"].map((name) => [name, note(name)])),
    ...more,
  });
  return { does, log };
}
const WAITS = "BOB's answer is waiting in the chat. Press Apply there.";

test("a solution that waits is gone to, whatever leads to a solution", () => {
  for (const press of ["onSolve", "onAnswer", "askSolution"]) {
    const { does, log } = at([solution("open")]);
    does[press]();
    assert.deepEqual(log, [["goTo", "s-open"], ["say", WAITS]], press);
  }
});

test("one of another stage does not hold this one up", () => {
  const { does, log } = at([solution("open", { stage: 7 })]);
  does.onSolve();
  assert.deepEqual(log, [["askGuess", 6]]);
});

test("after a discarded one another is asked for, and only then", () => {
  for (const [messages, another] of [[[], false], [[solution("discarded")], true]]) {
    const { does, log } = at(messages);
    does.askSolution("A cache");
    assert.equal(log.length, 1);
    assert.deepEqual(log[0][2], { aim: "solve", another });
    assert.equal(log[0][1], `Solved Stage 6: System Design${another ? ", another way" : ""}\nMy guess: A cache`);
  }
});

test("a lesson has the answers itself, and Claude is not asked for them", () => {
  const { does, log } = at([], { canTeach: true });
  does.onSolve();
  does.onTeach();
  does.onAnswer();
  assert.deepEqual(log, [["askBeforeLesson", 6], ["teach", 6, false], ["teach", 6, true]]);
});

test("a lesson's answer that is there from before makes the stage solved", () => {
  const { does, log } = at([], { canTeach: true, hasLessons: () => true });
  does.onSolve();
  assert.deepEqual(log, [["markSolved", 6], ["teach", 6, false]]);
});

test("while an answer comes Solve says so, and while the board is left nothing goes out", () => {
  const coming = at([], { isAnswering: true });
  coming.does.onSolve();
  assert.deepEqual(coming.log.map(([name]) => name), ["say"]);
  const leaving = at([], { canAsk: false });
  for (const press of ["onSolve", "onTeach", "onAnswer", "onSubmit"]) leaving.does[press]();
  leaving.does.check(6, "A cache");
  assert.deepEqual(leaving.log, []);
});

test("Next Stage opens the next one", () => {
  const { does, log } = at();
  does.onNext();
  assert.deepEqual(log, [["open", 7]]);
});
