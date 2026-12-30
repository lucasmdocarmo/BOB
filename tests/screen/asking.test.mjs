// One chat while its board is open: what it asks of Rust, in which order, and what the screen is told meanwhile.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createChat } from "../../src/chat/asking.ts";
import { appliedIn, canExplain, isQuiet, judgedIn, solutionIn, waitingIn } from "../../src/chat/talk.ts";

const idle = () => new Promise((ok) => setImmediate(ok));
const message = (id, role = "claude", more = {}) => ({ id, role, text: id, parts: {}, ended: "whole", proposal: null, state: null, created_at: 1, ...more });
const DESIGN = {
  pieces: [{ id: "p1", element: "cache-body", label: "Cache" }],
  groups: [{ id: "g1", element: "data-group", label: "Data" }],
  drawn: [{ id: "b1", element: "box", label: "" }],
  links: [{ id: "c1", element: "arrow", from: "p1", to: "b1", label: "" }],
  selected: [],
};

/** A chat with a Rust that answers when the test says so. */
function bench(more = {}) {
  const b = { log: [], frames: [], shown: 0, asked: [], refreshed: 0, n: 0 };
  const held = () => {
    let ends;
    const promise = new Promise((yes, no) => (ends = { yes, no }));
    return Object.assign(promise, ends);
  };
  b.chat = createChat({
    load: async () => [message("m1", "learner"), message("m2")],
    send: (question, hear) => {
      b.log.push(`send ${question.request_id} ${question.text}`);
      const answer = held();
      b.asked.push({ question, hear, answer });
      return answer;
    },
    stop: async (id) => void b.log.push(`stop ${id}`),
    clear: async () => void b.log.push("clear"),
    newId: () => `r${++b.n}`,
    soon: (then) => void b.frames.push(then),
    failed: () => void b.refreshed++,
    ...more,
  });
  b.chat.watch(() => void b.shown++);
  b.frame = () => b.frames.splice(0).forEach((then) => then());
  b.ask = (question = "Why?") => void b.chat.ask(question, async () => DESIGN);
  /** A chat that is read, with a question under way. */
  b.asking = async (question) => {
    await b.chat.load();
    b.ask(question);
    await idle();
    return b.asked.at(-1);
  };
  b.piece = (text, again = false, request_id = `r${b.n}`) => b.asked.at(-1).hear({ request_id, text, again });
  return b;
}

test("a chat is read first, and nothing is asked before that", async () => {
  const b = bench();
  assert.equal(b.chat.get().state, "reading");
  b.ask();
  await idle();
  assert.deepEqual([b.log, b.chat.get().asking], [[], null]);
  await b.chat.load();
  assert.deepEqual([b.chat.get().state, b.chat.get().messages.map(({ id }) => id)], ["ready", ["m1", "m2"]]);
});
test("a chat that cannot be read says why, and can be read again", async () => {
  let fails = true;
  const b = bench({ load: async () => { if (fails) throw "The library is locked."; return []; } });
  await b.chat.load();
  assert.deepEqual([b.chat.get().state, b.chat.get().why], ["unread", "The library is locked."]);
  b.ask();
  await idle();
  assert.deepEqual(b.log, []);
  fails = false;
  await b.chat.load();
  assert.deepEqual([b.chat.get().state, b.chat.get().why], ["ready", ""]);
});
test("only the newest reading of a chat counts", async () => {
  const answers = [];
  const b = bench({ load: () => new Promise((ok) => answers.push(ok)) });
  const [one, two] = [b.chat.load(), b.chat.load()];
  answers[1]([message("new")]);
  await two;
  answers[0]([]);
  await one;
  assert.deepEqual(b.chat.get().messages.map(({ id }) => id), ["new"]);
});
test("the question shows at once, and the design is read after it", async () => {
  const b = bench();
  await b.chat.load();
  b.chat.type("Why?");
  const order = [];
  void b.chat.ask("Why?", async () => {
    order.push(b.chat.get().asking?.question, b.chat.get().draft);
    return DESIGN;
  });
  await idle();
  assert.deepEqual(order, ["Why?", ""]);
  assert.deepEqual(b.log, ["send r1 Why?"]);
  assert.equal(b.asked[0].question.design, DESIGN);
  b.ask("A second one");
  await idle();
  assert.equal(b.log.length, 1, "one question at a time");
});
test("an empty question is none", async () => {
  const b = bench();
  await b.chat.load();
  b.ask(" \n");
  await idle();
  assert.deepEqual([b.log, b.chat.get().asking], [[], null]);
});
test("text is drawn at most once a frame, however many pieces come", async () => {
  const b = bench();
  await b.asking();
  const before = b.shown;
  for (const piece of ["Use ", "a ", "cache"]) b.piece(piece);
  assert.deepEqual([b.shown - before, b.frames.length, b.chat.get().asking.text], [0, 1, ""]);
  b.frame();
  assert.deepEqual([b.shown - before, b.chat.get().asking.text], [1, "Use a cache"]);
  b.piece(".");
  b.frame();
  assert.equal(b.chat.get().asking.text, "Use a cache.");
});
test("an answer that begins again takes the place of what was there, also within one frame", async () => {
  const b = bench();
  await b.asking();
  b.piece("Use ");
  b.frame();
  b.piece("a ");
  b.piece("Add ", true);
  b.piece("one.");
  b.frame();
  assert.equal(b.chat.get().asking.text, "Add one.");
});
test("the ids of an answer mean what they meant in the design that went along", async () => {
  const b = bench();
  await b.asking();
  assert.deepEqual(b.chat.get().parts, { p1: "cache-body", g1: "data-group", b1: "box", c1: "arrow" });
});
test("the whole answer takes the place of its pieces, and pieces that come later change nothing", async () => {
  const b = bench();
  const { answer } = await b.asking();
  b.piece("Use ");
  answer.yes({ messages: [message("m3", "learner"), message("m4")], left_out: 0 });
  await idle();
  b.piece("late");
  b.frame();
  const { messages, asking, notice } = b.chat.get();
  assert.deepEqual([messages.map(({ id }) => id), asking, notice], [["m1", "m2", "m3", "m4"], null, ""]);
  assert.equal(b.refreshed, 0);
});
test("pieces of one answer never get into the next", async () => {
  const b = bench();
  const first = await b.asking();
  b.piece("old");
  first.answer.yes({ messages: [message("m3")], left_out: 0 });
  await idle();
  b.ask("And now?");
  await idle();
  first.hear({ request_id: "r1", text: "older", again: false });
  b.frame();
  assert.equal(b.chat.get().asking.text, "");
  b.piece("new");
  b.frame();
  assert.equal(b.chat.get().asking.text, "new");
});
test("lines of the board that Claude was not shown are told", async () => {
  const b = bench();
  const { answer } = await b.asking();
  answer.yes({ messages: [message("m3")], left_out: 12 });
  await idle();
  assert.equal(b.chat.get().notice, "The board is large: Claude was not shown 12 of the things on it.");
});
test("after a failure the question is in the box again, with the reason, and how Claude stands is asked anew", async () => {
  const b = bench();
  const { answer } = await b.asking("Why is it slow?");
  answer.no("Claude is very busy right now.");
  await idle();
  const { draft, notice, asking } = b.chat.get();
  assert.deepEqual([draft, notice, asking, b.refreshed], ["Why is it slow?", "Claude is very busy right now.", null, 1]);
});
test("a design that cannot be read is a question that failed, and nothing is sent", async () => {
  const b = bench();
  await b.chat.load();
  await b.chat.ask("Why?", async () => { throw new Error("No canvas."); });
  assert.deepEqual([b.log, b.chat.get().draft, b.chat.get().asking], [[], "Why?", null]);
  assert.notEqual(b.chat.get().notice, "");
});
test("Stop is sent once, and what came is kept", async () => {
  const b = bench();
  const { answer } = await b.asking();
  b.piece("Use ");
  b.chat.stop();
  b.chat.stop();
  assert.equal(b.chat.get().isStopping, true);
  assert.deepEqual(b.log.slice(1), ["stop r1"]);
  answer.yes({ messages: [message("m3", "learner"), message("m4", "claude", { ended: "stopped" })], left_out: 0 });
  await idle();
  assert.deepEqual([b.chat.get().messages.at(-1).ended, b.chat.get().isStopping, b.refreshed], ["stopped", false, 0]);
  b.chat.stop();
  assert.equal(b.log.length, 2, "with nothing under way there is nothing to stop");
});
test("stopped before the first word, the question is in the box again without a word on the board's size", async () => {
  const b = bench();
  const { answer } = await b.asking();
  b.chat.stop();
  answer.yes({ messages: [], left_out: 12 });
  await idle();
  assert.deepEqual([b.chat.get().draft, b.chat.get().notice, b.chat.get().messages.length], ["Why?", "", 2]);
});
test("stopped while the design is read, the question is never sent", async () => {
  const b = bench();
  await b.chat.load();
  let read;
  void b.chat.ask("Why?", () => new Promise((ok) => (read = ok)));
  await idle();
  b.chat.stop();
  read(DESIGN);
  await idle();
  assert.deepEqual([b.log, b.chat.get().draft, b.chat.get().asking, b.chat.get().isStopping], [[], "Why?", null, false]);
});
test("a Stop that does not get through can be pressed again", async () => {
  const b = bench({ stop: async () => { throw "It did not get through."; } });
  await b.asking();
  b.chat.stop();
  await idle();
  assert.deepEqual([b.chat.get().isStopping, b.chat.get().notice], [false, "It did not get through."]);
});
test("an answer that something else has stopped asks how Claude stands", async () => {
  const b = bench();
  const { answer } = await b.asking();
  answer.yes({ messages: [message("m3", "learner"), message("m4", "claude", { ended: "stopped" })], left_out: 0 });
  await idle();
  assert.equal(b.refreshed, 1);
});
test("a chat is not cleared while an answer comes, nor is one asked while it is cleared", async () => {
  let done;
  const b = bench({ clear: () => new Promise((ok) => (done = ok)) });
  const { answer } = await b.asking();
  await b.chat.clear();
  assert.equal(done, undefined);
  answer.yes({ messages: [message("m3")], left_out: 0 });
  await idle();
  const cleared = b.chat.clear();
  b.ask();
  await idle();
  assert.equal(b.asked.length, 1);
  done();
  await cleared;
  assert.deepEqual(b.chat.get().messages, []);
});
/** An answer with changes in it, or with none that BOB could read. */
const offer = (id, edits = [{ do: "remove", of: "p1" }]) => message(id, "claude", { proposal: { edits, dropped: 1 }, state: "open" });

test("the newest card is marked on the board by itself for as long as it can be applied", async () => {
  const b = bench({ load: async () => [message("m1", "learner"), offer("m2")] });
  const { answer } = await b.asking();
  assert.equal(b.chat.get().shown, "m2", "also one from before, and while Claude is asked about it");
  answer.yes({ messages: [message("m3", "learner"), offer("m4")], left_out: 0 });
  await idle();
  assert.equal(b.chat.get().shown, "m4");
  b.ask("And now?");
  b.asked.at(-1).answer.no("No network.");
  await idle();
  assert.equal(b.chat.get().shown, "m4");
  b.ask("Explain it.");
  await idle();
  b.asked.at(-1).answer.yes({ messages: [message("m5", "learner"), message("m6")], left_out: 0 });
  await idle();
  assert.equal(b.chat.get().shown, "m4", "an answer in words takes nothing away");
  await b.chat.settle("m4", "discarded");
  assert.equal(b.chat.get().shown, null, "the one before does not come back by itself");
});
test("a card from before can be marked in place of the newest, until there is a newer one", async () => {
  const b = bench({ load: async () => [offer("m1"), offer("m2")] });
  await b.chat.load();
  b.chat.present("m1");
  assert.equal(b.chat.get().shown, "m1", "one at a time");
  const { answer } = await b.asking();
  assert.equal(b.chat.get().shown, "m1");
  answer.yes({ messages: [message("m3", "learner"), offer("m4")], left_out: 0 });
  await idle();
  assert.equal(b.chat.get().shown, "m4");
  b.chat.present("m1");
  await b.chat.settle("m1", "applied");
  assert.equal(b.chat.get().shown, "m4", "the newest still waits");
});
test("an answer without a change that could show marks nothing", async () => {
  const b = bench();
  const { answer } = await b.asking();
  answer.yes({ messages: [message("m3", "learner"), offer("m4", [])], left_out: 0 });
  await idle();
  assert.equal(b.chat.get().shown, null);
});
test("a proposal is settled on the screen at once, and then in the library", async () => {
  const b = bench({ load: async () => [offer("m1"), offer("m2")], settle: async (id, state) => void b.log.push(`settle ${id} ${state}`) });
  await b.chat.load();
  const settled = b.chat.settle("m1", "discarded");
  assert.deepEqual([b.chat.get().messages.map(({ state }) => state), b.chat.get().shown], [["discarded", "open"], "m2"]);
  await settled;
  await b.chat.settle("m2", "applied");
  assert.deepEqual([b.chat.get().messages.map(({ state }) => state), b.chat.get().shown], [["discarded", "applied"], null]);
  await b.chat.settle("m2", "discarded");
  assert.deepEqual(b.log, ["settle m1 discarded", "settle m2 applied"], "each once");
  assert.equal(b.chat.get().notice, "");
});
test("a proposal that the library cannot note stays as it is on the screen, and the reason is told", async () => {
  const b = bench({ load: async () => [offer("m1")], settle: async () => { throw "The disk is full."; } });
  await b.chat.load();
  await b.chat.settle("m1", "applied");
  assert.deepEqual([b.chat.get().messages[0].state, b.chat.get().notice], ["applied", "BOB could not note that these changes are applied. The disk is full. After a new start BOB offers them again: press Discard then."]);
});
test("a chat that is cleared shows nothing on the board", async () => {
  const b = bench({ load: async () => [offer("m1")] });
  await b.chat.load();
  assert.equal(b.chat.get().shown, "m1");
  await b.chat.clear();
  assert.deepEqual([b.chat.get().shown, b.chat.get().messages], [null, []]);
});
test("a chat that cannot be cleared stays, and says why", async () => {
  const b = bench({ clear: async () => { throw "The disk is full."; } });
  await b.chat.load();
  await b.chat.clear();
  assert.deepEqual([b.chat.get().messages.length, b.chat.get().notice], [2, "The disk is full."]);
  b.chat.type("a");
  assert.equal(b.chat.get().notice, "The disk is full.", "typing leaves the notice");
  b.chat.say("That model is not known.");
  assert.equal(b.chat.get().notice, "That model is not known.");
});

/** What a button asks about a stage: the words are BOB's, and the box has never had them. */
const REVIEW = { stage: 4, aim: "review" };
const FINISH = "Submit stage 4: High-level design";

test("what a question is about goes along with it, and comes back on the messages that were kept", async () => {
  const b = bench();
  await b.chat.load();
  const review = b.chat.ask(FINISH, async () => DESIGN, REVIEW);
  await idle();
  assert.deepEqual(b.asked[0].question.about, REVIEW);
  const kept = [message("m3", "learner", REVIEW), message("m4", "claude", { ...REVIEW, ready: false })];
  b.asked[0].answer.yes({ messages: kept, left_out: 0 });
  assert.deepEqual(await review, kept);
  assert.deepEqual(b.chat.get().messages.at(-1), kept[1]);

  const plain = b.chat.ask("Why?", async () => DESIGN);
  await idle();
  assert.equal(b.asked[1].question.about, null, "a board of its own has no stages");
  assert.deepEqual(b.asked.map(({ question }) => question.explains), [false, false], "said with every question");
  b.asked[1].answer.no("No network.");
  assert.deepEqual(await plain, [], "nothing was kept");
  assert.deepEqual(await b.chat.ask(" ", async () => DESIGN), []);
});
test("a question whose words could not be saved is not sent, and Claude is not looked for because of it", async () => {
  const b = bench();
  await b.chat.load();
  b.chat.type("Is this enough?");
  const kept = await b.chat.ask("Is this enough?", async () => { throw "The disk is full."; }, { stage: 4, aim: "ask" });
  const { draft, notice, asking } = b.chat.get();
  assert.deepEqual([kept, b.log, draft, notice, asking, b.refreshed], [[], [], "Is this enough?", "The disk is full.", null, 0]);
});
test("what a button asked never gets into the box, however it ends, and what stands there stays", async () => {
  for (const typed of ["", "My own question", FINISH]) {
    const b = bench();
    await b.chat.load();
    b.chat.type(typed);
    const press = async (read = async () => DESIGN) => {
      void b.chat.ask(FINISH, read, REVIEW);
      await idle();
      return b.asked.at(-1);
    };
    await press(async () => { throw "The disk is full."; });
    assert.deepEqual([b.chat.get().draft, b.chat.get().notice, b.asked.length], [typed, "The disk is full.", 0]);
    const first = await press();
    assert.equal(b.chat.get().draft, typed, "while it is under way");
    first.answer.no("No network.");
    await idle();
    assert.deepEqual([b.chat.get().draft, b.chat.get().notice], [typed, "No network."]);
    const second = await press();
    b.chat.stop();
    second.answer.yes({ messages: [], left_out: 0 });
    await idle();
    assert.deepEqual([b.chat.get().draft, b.chat.get().asking], [typed, null], "stopped before the first word");
  }
});

test("the solution of a stage is the newest whole one", () => {
  const solution = (id, more = {}) => message(id, "claude", { stage: 6, aim: "solve", ...more });
  assert.equal(solutionIn([solution("a"), solution("b"), solution("c", { ended: "cut" }), solution("d", { stage: 7 })], 6)?.id, "b");
  assert.equal(solutionIn([message("a")], 6), undefined);
});
test("a solution waits as long as the learner has not said yes or no to its changes", () => {
  const edits = [{ do: "write", text: "Reads", why: "" }];
  const solution = (id, more = {}) => message(id, "claude", { stage: 6, aim: "solve", proposal: { edits, dropped: 0 }, state: "open", ...more });
  assert.equal(waitingIn([], 6), undefined, "nothing was said, or the chat was cleared");
  assert.equal(waitingIn([solution("a"), solution("b"), message("c")], 6)?.id, "b", "the newest");
  assert.equal(waitingIn([solution("a"), solution("b", { state: "discarded" })], 6)?.id, "a");
  for (const state of ["applied", "discarded"]) assert.equal(waitingIn([solution("a", { state })], 6), undefined, state);
  assert.equal(waitingIn([solution("a", { stage: 5 })], 6), undefined, "another stage");
  for (const aim of ["ask", "review", "compare"]) assert.equal(waitingIn([solution("a", { aim })], 6), undefined, aim);
  assert.equal(waitingIn([solution("a", { proposal: { edits: [], dropped: 2 } })], 6), undefined, "there is nothing in it to apply");
  assert.equal(waitingIn([solution("a", { proposal: null, state: null })], 6), undefined, "nor in one of words alone");
});
test("the print that goes out is of the very design that goes out", async () => {
  const b = bench();
  await b.chat.load();
  const about = { stage: 6, aim: "review", another: false, print: null };
  let design = DESIGN;
  const later = { ...DESIGN, pieces: [] };
  const prints = [];
  const going = b.chat.ask("Submitted", async () => (await idle(), design), about, { isPressed: true, print: (of) => (prints.push(of), `print of ${of.pieces.length}`) });
  design = later;
  await idle(); await idle();
  assert.deepEqual(prints, [later], "worked out once, when it is read");
  assert.deepEqual(b.asked[0].question.about, { ...about, print: "print of 0" });
  b.asked[0].answer.yes({ messages: [message("a", "learner"), message("b")], left_out: 0 });
  await going;
});
test("a question with the words of a button does not come into the box when it fails, whatever it is for", async () => {
  const b = bench();
  await b.chat.load();
  const going = b.chat.ask("Checked my answer", async () => { throw "No board."; }, { stage: 6, aim: "ask", another: false, print: null }, { isPressed: true });
  await going;
  assert.deepEqual([b.chat.get().draft, b.chat.get().notice], ["", "No board."]);
});

test("the missing connections are looked for under the newest solution on the board, and not while another waits", () => {
  const of = (id, state, more = {}) => ({ id, role: "claude", aim: "solve", stage: 6, ended: "whole", state, proposal: { edits: [{}], dropped: 0 }, ...more });
  assert.equal(appliedIn([of("a", "applied"), of("b", "applied"), of("c", "discarded")], 6)?.id, "b");
  assert.equal(appliedIn([of("a", "applied"), of("b", "open")], 6), undefined);
  assert.equal(appliedIn([of("a", "applied"), of("b", "open", { stage: 7 })], 6)?.id, "a");
  assert.equal(appliedIn([of("a", "applied"), of("b", "open", { proposal: { edits: [], dropped: 1 } })], 6)?.id, "a", "there is nothing in it to wait for");
});

test("the small way to a solution is there only while nothing comes and none waits", () => {
  const waits = { id: "a", role: "claude", aim: "solve", stage: 6, ended: "whole", state: "open", proposal: { edits: [{}], dropped: 0 } };
  assert.equal(isQuiet({ asking: null, messages: [] }, 6), true);
  assert.equal(isQuiet({ asking: { id: "q", question: "Why?", text: "" }, messages: [] }, 6), false);
  assert.equal(isQuiet({ asking: null, messages: [waits] }, 6), false);
  assert.equal(isQuiet({ asking: null, messages: [waits] }, 7), true);
});

test("only the press on Explain says that it is one, whatever the words are", async () => {
  const b = bench();
  await b.chat.load();
  for (const explains of [undefined, false, true]) {
    void b.chat.ask("Explain a cache", async () => DESIGN, null, { isPressed: true, explains });
    await idle();
    assert.equal(b.asked.at(-1).question.explains, explains === true);
    b.asked.at(-1).answer.no("No network.");
    await idle();
  }
});

test("the review that is there is the newest whole one of the stage, and the comparison that of all", () => {
  const review = (id, more = {}) => ({ ...message(id), aim: "review", stage: 6, ready: null, ...more });
  const all = [review("r1", { ready: false }), review("r2"), review("r3", { ended: "stopped" }), review("r4", { stage: 5 }), review("c1", { aim: "compare", stage: 9 }), message("m9")];
  assert.equal(judgedIn(all, 6, "review"), "r2");
  assert.equal(judgedIn(all, 5, "review"), "r4");
  assert.equal(judgedIn(all, 9, "compare"), "c1");
  assert.deepEqual([judgedIn(all, 1, "review"), judgedIn([], 9, "compare")], [null, null], "the chat was cleared");
});

test("Explain stands on the newest proposal of a stage or of a board, and only while it is open or applied", () => {
  const of = (id, stage, state = "open", edits = 1) => ({ ...message(id), stage, state, proposal: { edits: Array(edits).fill({ do: "remove", of: "p1" }), dropped: 0 } });
  const on = (...messages) => messages.filter((each) => canExplain(messages, each)).map(({ id }) => id);
  assert.deepEqual(on(of("a", 6), of("b", 6), of("c", 7), message("d")), ["b", "c"], "one for each stage, whatever was said after it");
  assert.deepEqual(on(of("a", null), of("b", null)), ["b"], "a board of the learner's own");
  assert.deepEqual(on(of("a", 6, "applied")), ["a"]);
  assert.deepEqual(on(of("a", 6), of("b", 6, "discarded")), [], "Claude is given the newest one, and that is of no use any more");
  assert.deepEqual(on(of("a", 6), of("b", 6, "open", 0)), ["a"], "one of which nothing could be read is none");
});
