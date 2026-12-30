import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { attemptLine, firstSentence, LEVELS } from "../../src/home/challengeWords.ts";

test("the first sentence of a brief ends where it ends", () => {
  assert.equal(firstSentence("Design a chat app. 50 million people use it."), "Design a chat app.");
  assert.equal(firstSentence("Can 3.5 million people park? Design it."), "Can 3.5 million people park?");
  assert.equal(firstSentence("Design a service for files, e.g. photos, that syncs. It is fast."), "Design a service for files, e.g. photos, that syncs.");
  assert.equal(firstSentence("Design a service like others, e.g. Dropbox. It syncs."), "Design a service like others, e.g. Dropbox.");
  assert.equal(firstSentence('Design "Where is my car?" Ten people use it.'), 'Design "Where is my car?"');
});

test("the full stop after a single capital letter ends no sentence", () => {
  assert.equal(firstSentence("Design the ticket sale of the U.S. Open for one million fans. It opens at noon."), "Design the ticket sale of the U.S. Open for one million fans.");
  assert.equal(firstSentence("Design the archive of J. Doe. It is large."), "Design the archive of J. Doe.");
  assert.equal(firstSentence("Design an API. It is small."), "Design an API.");
});

test("a brief without a full stop, or with a new line before it, gives its first line", () => {
  assert.equal(firstSentence("Design Dropbox"), "Design Dropbox");
  assert.equal(firstSentence("\n  Design Dropbox\n\nIt has 10 users. "), "Design Dropbox");
  assert.equal(firstSentence(""), "");
});

test("each written question has a first sentence that says what to design", () => {
  const folder = new URL("../../crates/bob-core/challenges/", import.meta.url);
  const briefs = readdirSync(folder).map((file) => JSON.parse(readFileSync(new URL(file, folder), "utf8")).brief);
  assert.equal(briefs.length, 4);
  for (const brief of briefs) {
    const sentence = firstSentence(brief);
    assert.match(sentence, /^Design .+\.$/);
    assert.ok(brief.startsWith(`${sentence} `) && sentence.length <= 90, sentence);
  }
});

test("a board that is an attempt says so with its stage, and names the question once the board is called something else", () => {
  assert.equal(attemptLine({ title: "News feed", attempt: null }), "");
  assert.equal(attemptLine({ title: "News feed", attempt: { title: "News feed", stage: 4, finished: false } }), "Challenge, stage 4");
  assert.equal(attemptLine({ title: "My second try", attempt: { title: "News feed", stage: 1, finished: false } }), "Challenge, stage 1: News feed");
  assert.equal(attemptLine({ title: "News feed", attempt: { title: "News feed", stage: 9, finished: true } }), "Challenge, finished");
  assert.equal(attemptLine({ title: "My second try", attempt: { title: "News feed", stage: 2, finished: true } }), "Challenge, finished: News feed");
});

test("how hard a question is, is said in a word", () => {
  assert.deepEqual(LEVELS, { easy: "Easy", medium: "Medium", hard: "Hard" });
});
