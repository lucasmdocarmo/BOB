// What Claude was asked by a button about this very board, so that nobody pays for it twice.
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkedIn, joinedIn, keepCheck } from "../../src/chat/checks.ts";

const asked = (text) => ({ id: `q-${text}`, role: "learner", text, proposal: null, state: null });
const answer = (id, more = {}) => ({ id, role: "claude", text: "So.", proposal: null, state: null, ...more });

test("the answer to the same line about the same board is found, while it is in the chat", () => {
  keepCheck("a1", "print");
  const chat = [asked("A cache"), answer("a1")];
  assert.equal(checkedIn(chat, "A cache", "print"), "a1");
  assert.deepEqual([checkedIn(chat, "A queue", "print"), checkedIn(chat, "A cache", "other"), checkedIn([], "A cache", "print")], [null, null, null]);
});

test("missing connections are asked for once about the same pieces and drawing, until something came of it that is gone again", () => {
  const JOIN = "Add the missing connections: Cache";
  const after = (id, more) => {
    keepCheck(id, "drawing");
    return [asked(JOIN), answer(id, more)];
  };
  assert.equal(joinedIn(after("b1"), JOIN, "drawing"), "b1", "in words alone");
  assert.equal(joinedIn(after("b2", { proposal: { edits: [], dropped: 2 }, state: "open" }), JOIN, "drawing"), "b2", "nothing that BOB can use");
  assert.equal(joinedIn(after("b3", { proposal: { edits: [{}], dropped: 0 }, state: "applied" }), JOIN, "drawing"), null, "applied, and the drawing is as before: that was taken back");
  const refused = after("b4", { proposal: { edits: [{}], dropped: 0 }, state: "discarded" });
  assert.equal(joinedIn(refused, JOIN, "drawing"), null, "the learner did not want that one");
  assert.equal(joinedIn([...refused, ...after("b5")], JOIN, "drawing"), "b5", "the newest counts");
  assert.deepEqual([joinedIn(after("b1"), JOIN, "another"), joinedIn(after("b1"), `${JOIN}, Queue`, "drawing")], [null, null]);
  assert.equal(joinedIn([asked(JOIN), answer("never kept")], JOIN, "drawing"), null, "one that was stopped");
});
