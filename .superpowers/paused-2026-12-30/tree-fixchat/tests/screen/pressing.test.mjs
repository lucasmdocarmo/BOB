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
    checkedIn: () => null,
    explainedIn: () => null,
    spentIn: () => null,
    buttonOf: () => "Apply",
    fits: () => true,
    whyNot: () => "",
    hasLessons: () => false,
    ...Object.fromEntries(["ask", "say", "goTo", "askGuess", "askBeforeLesson", "teach", "teachMe", "markSolved", "open", "finish", "showResult", "tell", "light"].map((name) => [name, note(name)])),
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

test("the words name the button that is on the card, and say when it no longer fits", () => {
  const says = (button) => {
    const { does, log } = at([solution("open")], { buttonOf: ({ id }) => (assert.equal(id, "s-open"), button) });
    does.onSolve();
    assert.deepEqual(log[0], ["goTo", "s-open"]);
    return log[1][1];
  };
  assert.equal(says("Apply"), WAITS);
  assert.equal(says("Show these changes"), "BOB's answer is waiting in the chat. Press Show these changes there.");
  assert.equal(says("Discard"), "BOB's answer in the chat no longer fits your drawing. Press Discard there, then ask again.");
});

const SPENT = "Claude has answered this already. Its answer is in the chat. Change something first to ask again.";
test("what brought nothing for this answer and drawing is not asked again, whatever leads to it", () => {
  const nothing = { proposal: null, state: null };
  // Each press, the talk before it, and whether it is another way that would be asked for.
  for (const [press, messages, another] of [["onSolve", [], false], ["askSolution", [], false], ["onAnswer", [], false], ["onAnother", [solution("applied"), solution("open", nothing)], true], ["onSolve", [solution("discarded")], true], ["onSolve", [solution("discarded"), solution("open", { id: "e1", proposal: { edits: [], dropped: 3 } })], true]]) {
    const { does, log } = at(messages, { spentIn: (stage, isOther) => (stage === 6 && isOther === another ? "e1" : null) });
    does[press]();
    assert.deepEqual(log, [["goTo", "e1"], ["say", SPENT]], press);
    // The first solution brought nothing: that says nothing of another one, nor the other way round.
    const other = at(messages, { spentIn: (_, isOther) => (isOther === another ? null : "e1") });
    other.does[press]();
    assert.deepEqual(other.log.map(([name]) => name), [press === "onSolve" ? "askGuess" : "ask"], press);
  }
  const lesson = at([], { canTeach: true, spentIn: () => "e1" });
  lesson.does.onSolve();
  assert.deepEqual(lesson.log, [["askBeforeLesson", 6]], "a lesson has it without Claude");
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

test("after one that no longer fitted the learner wants a solution, and not a different one", () => {
  // They had to discard it, and have never had it.
  const { does, log } = at([solution("discarded")], { fits: ({ id }) => id !== "s-discarded" });
  does.askSolution();
  assert.deepEqual(log, [["ask", "Solved Stage 6: System Design", { aim: "solve", another: false }]]);
});

test("a lesson has the answers itself, and Claude is not asked for them", () => {
  const { does, log } = at([], { canTeach: true });
  does.onSolve();
  does.onTeach();
  does.onAnswer();
  assert.deepEqual(log, [["askBeforeLesson", 6], ["teachMe", 6], ["askBeforeLesson", 6]]);
});

test("Teach Me opens the window of the stage, and asks nothing in the chat", () => {
  const { does, log } = at([]);
  does.onTeach();
  assert.deepEqual(log, [["teachMe", 6]]);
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

test("the missing connections are asked for as a solution, and not as another way", () => {
  const { does, log } = at([solution("applied")]);
  does.onJoin(["Cache", "Change queue"]);
  assert.deepEqual(log, [["ask", "Add the missing connections: Cache, Change queue", { aim: "solve", isJoin: true }]]);
  const leaving = at([], { canAsk: false });
  leaving.does.onJoin(["Cache"]);
  assert.deepEqual(leaving.log, []);
});

test("the end of a question asks Claude nothing", () => {
  const { does, log } = at();
  does.onFinish();
  does.onResult();
  assert.deepEqual(log, [["finish"], ["showResult"]]);
});

test("another way is asked for, unless a solution waits", () => {
  const { does, log } = at([solution("applied"), solution("discarded", { id: "s2" })]);
  does.onAnother();
  assert.deepEqual(log, [["ask", "Solved Stage 6: System Design, another way", { aim: "solve", another: true }]]);
  const waiting = at([solution("applied"), solution("open")]);
  waiting.does.onAnother();
  assert.deepEqual(waiting.log.map(([name]) => name), ["goTo", "say"]);
});

test("a line that Claude has checked as all stands is not sent again", () => {
  const asked = [];
  const { does, log } = at([], { checkedIn: (question) => (asked.push(question), "m7") });
  assert.equal(does.check(6, " A cache "), "Claude has checked this line already. Its answer is in the chat.");
  assert.deepEqual([asked, log], [["Checked my answer to Stage 6: System Design\nA cache"], [["goTo", "m7"]]]);
  const fresh = at();
  assert.equal(fresh.does.check(6, "A cache"), "");
  assert.deepEqual(fresh.log, [["ask", "Checked my answer to Stage 6: System Design\nA cache", { aim: "ask", isCheck: true }]]);
});

const EXPLAIN = "Explain what you proposed, and why.";
test("Explain asks once about the card, and applies and discards nothing", () => {
  for (const state of ["open", "applied"]) {
    const { does, log } = at([solution(state)]);
    does.onExplain(solution(state));
    assert.deepEqual(log, [["ask", EXPLAIN, { aim: "ask", explains: `s-${state} ${state}` }]]);
  }
});
test("a second press goes to the explanation that is there, and lights it again", () => {
  const { does, log } = at([solution("open")], { explainedIn: (of) => (of === "s-open open" ? "e1" : null) });
  does.onExplain(solution("open"));
  assert.deepEqual(log, [["goTo", "e1"], ["light", "e1"]]);
  const applied = at([solution("applied")], { explainedIn: (of) => (of === "s-open open" ? "e1" : null) });
  applied.does.onExplain(solution("applied"));
  assert.deepEqual(applied.log.map(([name]) => name), ["ask"], "it is on the board since, so there is something else to say");
});
test("a card of another stage opens that first, for the question is about the open one", () => {
  const { does, log } = at([solution("open", { stage: 7 })]);
  does.onExplain(solution("open", { stage: 7 }));
  assert.deepEqual(log.map(([name, what]) => [name, what]), [["open", 7], ["ask", EXPLAIN]]);
  const own = at([], { attempt: { get: () => ({ attempt: null }) } });
  own.does.onExplain(solution("open", { stage: null }));
  assert.deepEqual(own.log.map(([name]) => name), ["ask"], "a board of the learner's own has none");
});
test("while nothing can be asked no other stage is opened for it, and the reason is told", () => {
  const { does, log } = at([solution("open", { stage: 7 })], { whyNot: () => "BOB is still looking for Claude." });
  does.onExplain(solution("open", { stage: 7 }));
  assert.deepEqual(log.map(([name]) => name), ["ask"], "that tells why, and sends nothing");
});
test("while an answer comes Explain says so in the chat", () => {
  const { does, log } = at([], { chat: { get: () => ({ messages: [solution("open")], asking: { id: "r1", question: EXPLAIN, text: "" } }) } });
  does.onExplain(solution("open"));
  assert.deepEqual(log, [["tell", "Claude is still answering. Wait for the end, or press Stop in the chat."]]);
  const leaving = at([], { canAsk: false });
  leaving.does.onExplain(solution("open", { stage: 7 }));
  assert.deepEqual(leaving.log, [], "while the board is left nothing goes out, and no stage opens");
});
