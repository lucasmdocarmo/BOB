// What the bench pretends for the questions of system design. The scenarios of the screens build on it, so it has to be what the
// core would do.
import assert from "node:assert/strict";
import { test } from "node:test";
import { answerAbout } from "../../src/bench/chat.ts";
import { pretendQuestions } from "../../src/bench/questions.ts";
import { asked, isWritten, STAGES } from "../../src/challenge/stages.ts";
import { designOf } from "../../src/pieces/design.ts";
import { planned } from "../../src/pieces/propose.ts";
import { board, measured, piece } from "./help/elements.mjs";

const stages = STAGES.map((_, i) => i + 1);
const nobody = { text: "", ready: null };
const EMPTY = designOf([], new Set());

/** A library of the bench with its boards, as app.tsx makes them. */
function pretended(query = "") {
  const boards = [];
  let last = 0;
  const add = (title) => {
    boards.unshift({ id: `b${++last}`, title, scene: "", version: 1, elements: 0, updated_at: 0, deleted_at: null, attempt: null });
    return boards[0];
  };
  return { boards, ...pretendQuestions(new URLSearchParams(query), boards, add) };
}

test("a review is not ready at first and ready after that, and says no verdict when it is told so", () => {
  for (const stage of stages) {
    // "Failure and growth" is the name of a stage, and no answer that fails.
    const review = (answer) => answerAbout({ stage, aim: "review" }, asked("review", stage), EMPTY, answer);
    assert.equal(review(nobody).ready, false);
    assert.equal(review({ text: "", ready: false }).ready, true);
    assert.equal(review({ text: "", ready: true }).ready, true);
    assert.equal(review({ text: "Give no verdict, please", ready: null }).ready, null);
    for (const each of [review(nobody), review({ text: "", ready: false })]) {
      assert.deepEqual([each.ended, each.fails, each.proposal, each.pieces.join("")], ["whole", undefined, null, each.text]);
    }
  }
});

test("a solution fits on every board, and gives lines for the document where a stage is written", () => {
  const drawn = board(piece("a", 0, 0), piece("b", 400, 0));
  for (const all of [[], drawn]) {
    const design = designOf(all, new Set());
    for (const stage of stages) {
      const { proposal, parts, ready } = answerAbout({ stage, aim: "solve" }, asked("solve", stage, "A cache"), design, nobody);
      const edits = proposal.edits;
      // A whole first design where nothing is drawn yet, and a step on from what is there otherwise.
      if (all.length === 0 && !isWritten(stage)) assert.equal(edits.length, 10, `stage ${stage}`);
      else assert.ok(edits.length >= 3 && edits.length <= 5, `${edits.length} changes in stage ${stage}`);
      assert.ok(edits.every(({ why }) => why.length > 20), "each has its reason");
      assert.equal(edits.some((edit) => edit.do === "write"), isWritten(stage), `stage ${stage}`);
      assert.equal(ready, null);
      const onBoard = { ...proposal, edits: edits.filter((edit) => edit.do !== "write") };
      const { steps, gone } = planned(onBoard, parts, all, measured);
      assert.deepEqual([steps.length, gone], [onBoard.edits.length, 0], `stage ${stage}`);
    }
  }
});

test("a comparison is a text, and a question about a stage is answered as any other", () => {
  const compared = answerAbout({ stage: 9, aim: "compare" }, asked("compare", 9), EMPTY, nobody);
  assert.deepEqual([compared.proposal, compared.ready, compared.ended], [null, null, "whole"]);
  assert.ok(compared.text.length > 200);
  const about = { stage: 4, aim: "ask" };
  assert.equal(answerAbout(about, "Will it fail?", EMPTY, nobody).fails, "Claude is very busy right now. Try again in a moment.");
  assert.equal(answerAbout(about, "Will it hold?", EMPTY, nobody).ready, null);
});

test("a verdict stays with the stage of its attempt", () => {
  const { boards, commands, answerOf, judged } = pretended("attempt=4");
  const { id } = boards[0];
  judged(id, 4, false);
  const marks = () => commands.attempt({ board_id: id }).answers.map(({ ready }) => ready);
  assert.deepEqual(marks(), [null, null, null, false, null, null, null, null, null]);
  assert.equal(answerOf(id, 4).ready, false);
  // An answer that is saved later keeps its mark, as in the core.
  commands.save_answer({ board_id: id, stage: 4, text: "More", base_version: 0 });
  assert.deepEqual([answerOf(id, 4).ready, answerOf(id, 4).text], [false, "More"]);
  for (const stage of [0, 10, 1.5]) assert.throws(() => answerOf(id, stage), (why) => why === "BOB has no such stage.");
  assert.throws(() => answerOf("b99", 4), (why) => why === "That challenge is no longer there.");
});

test("an own question stands before the older own ones, and can be started and removed", () => {
  const { boards, commands, wanted, written } = pretended();
  const own = () => commands.challenges(null).filter((each) => each.own).map(({ title }) => title);
  const before = own();
  assert.ok(before.length > 0, "one is there from the start");
  const made = written("  Design a chat for ships\nwith 40 ports");
  assert.deepEqual([made.title, made.own, made.going], ["A chat for ships", true, null]);
  assert.deepEqual(own(), ["A chat for ships", ...before]);
  assert.deepEqual(commands.challenges(null).slice(0, 3).map((each) => each.own), [false, false, false]);

  const { id } = commands.start_challenge({ id: made.id });
  assert.equal(boards[0].id, id);
  commands.remove_challenge({ id: made.id });
  assert.deepEqual(own(), before);
  // Its attempt stays.
  assert.equal(commands.attempt({ board_id: id }).questions.length, STAGES.length);

  assert.equal(written("design").title, "Design", "a title is never empty");
  assert.equal(Array.from(written("é".repeat(200)).title).length, 80);
  assert.throws(() => written("Half a parking garage"), (why) => why.startsWith("Claude's challenge was not complete,"));
  for (const [text, start] of [["", "Type what you want"], [" \n", "Type what you want"], ["a".repeat(8_001), "What you want to design can"]]) {
    assert.throws(() => wanted(text), (why) => why.startsWith(start));
  }
  assert.doesNotThrow(() => wanted(` ${"a".repeat(8_000)}\n`));
});

test("one question has neither deep dives nor, in a stage, mistakes: Claude may leave them out", () => {
  const { commands } = pretended();
  const bare = commands.challenges(null).find((each) => each.own);
  const { id } = commands.start_challenge({ id: bare.id });
  commands.open_stage({ board_id: id, stage: 9 });
  const guide = commands.marking_guide({ board_id: id });
  assert.deepEqual(guide.deep_dives, []);
  assert.deepEqual(guide.stages.map(({ mistakes }) => mistakes.length), [0, 1, 1, 1, 1, 1, 1, 1, 1]);
});

test("another way of the bench is not the first one again", () => {
  const nobody = { text: "", ready: null };
  for (const stage of [2, 6]) {
    const [first, other] = [false, true].map((another) => answerAbout({ stage, aim: "solve", another }, "Solve", EMPTY, nobody));
    assert.notEqual(other.text, first.text);
    assert.notDeepEqual(other.proposal.edits, first.proposal.edits);
  }
});
