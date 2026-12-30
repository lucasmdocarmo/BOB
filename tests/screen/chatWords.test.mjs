// The short sentences around a chat.
import assert from "node:assert/strict";
import { test } from "node:test";
import { aboutWords, cameWords, endedWords, leftOutWords, needsWords, nextWords, proposedWords, settledWords, subjectWords, tickedWords, untickedWords, verdictWords } from "../../src/chat/words.ts";

test("what is selected is named, three at most, and the rest is counted", () => {
  assert.equal(aboutWords([]), "");
  assert.equal(aboutWords(["Redis"]), "About: Redis");
  assert.equal(aboutWords(["Redis", "Kafka", "Links"]), "About: Redis, Kafka, Links");
  assert.equal(aboutWords(["Redis", "Kafka", "Links", "Users", "Gateway"]), "About: Redis, Kafka, Links +2");
});
test("a long name is cut, so that the others can be read too", () => {
  assert.equal(aboutWords(["Orders that wait for the payment provider", "Kafka"]), "About: Orders that wait for..., Kafka");
  assert.equal(aboutWords(["Orders that wait for pay"]), "About: Orders that wait for pay", "as long as it may be");
  assert.equal(aboutWords([`${"\u{1F600}".repeat(30)}`]), `About: ${"\u{1F600}".repeat(21)}...`, "never in the middle of a letter");
});
test("how an answer ended is said when it is not whole", () => {
  assert.equal(endedWords("whole"), "");
  assert.equal(endedWords("stopped"), "Stopped");
  assert.equal(endedWords("cut"), "The answer reached its length limit. Ask Claude to continue.");
});
test("what became of the changes is one word", () => {
  assert.deepEqual([settledWords("applied"), settledWords("discarded")], ["Applied", "Discarded"]);
});
test("what Claude was not shown is counted, and one change is one change", () => {
  assert.equal(leftOutWords(0), "");
  assert.equal(leftOutWords(1), "The board is large: Claude was not shown 1 of the things on it.");
  assert.equal(leftOutWords(12), "The board is large: Claude was not shown 12 of the things on it.");
  assert.equal(proposedWords(1), "Claude proposed 1 change.");
  assert.equal(proposedWords(3), "Claude proposed 3 changes.");
});
test("a verdict is said in words, and so is a review that has none", () => {
  assert.deepEqual([true, false, null].map(verdictWords), ["Ready", "Not ready yet", "Claude did not say whether this stage is ready."]);
});
test("after each stage the next one is offered by its number and its name, and after the last none", () => {
  assert.equal(nextWords(7), "Go to stage 8: Deep Dives");
  assert.deepEqual([1, 8].map(nextWords), ["Go to stage 2: Back of The Envelope", "Go to stage 9: Any Questions?"]);
  assert.equal(nextWords(9), "");
});
test("what is ticked is counted once something is not", () => {
  assert.equal(tickedWords(5, 5), "");
  assert.deepEqual([tickedWords(3, 5), tickedWords(1, 2), tickedWords(0, 5)], ["3 of 5 are ticked.", "1 of 2 is ticked.", "None is ticked."]);
  assert.deepEqual([untickedWords(0), untickedWords(1), untickedWords(2)], ["", "1 left out.", "2 left out."]);
});
test("a change that hangs on a piece that is not ticked names that piece", () => {
  assert.equal(needsWords("Redis"), "Needs Redis.");
});
test("lines that came into the document are counted, with their stage", () => {
  assert.equal(cameWords(1, 2), "1 line was added to stage 2: Back of The Envelope");
  assert.equal(cameWords(3, 6), "3 lines were added to stage 6: System Design");
});

test("the subject over the box names the board and, in an attempt, the open stage", () => {
  assert.equal(subjectWords("Ticket sales", 2), "Ticket sales, stage 2: Back of The Envelope");
  assert.equal(subjectWords("Ticket sales", null), "Ticket sales");
  assert.equal(subjectWords("", 2), "");
});
