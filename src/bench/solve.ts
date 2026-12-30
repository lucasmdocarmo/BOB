// "Solve This Stage": the guess before it, the card with a tick for each change, and what "Apply" does to the board and to the
// document. Tried in the whole app, as in challenge.ts.
import type { Change, Edit } from "../api/types.ts";
import { aroundOf } from "../canvas/elements.ts";
import { boxOf, drawnPoints, noteOf, roleOf, withoutNotes } from "../pieces/bob.ts";
import { wrongs } from "../pieces/check.ts";
import { during, inApp, inTurn, until, type App } from "./challenge.ts";
import { FIRST, STILL, UNREAD, WIDE, WRITE_FIRST, answered, box, canAsk, change, coming, hold, isOff, last, notice, openEmpty, said, sent, why } from "./finish.ts";
import { wait } from "./hand.ts";
import { live, type Bench, type Scenario } from "./scenarios.ts";

const ASKS = "Before Claude shows its answer: what would you do? One line is enough.";
const AGAIN = "Go on from here yourself. Then press Submit Answer.";
const WAITS = "BOB's answer is waiting in the chat. Press Apply there.";

const solve = (app: App) => app.button("Solve This Stage");
const guess = (app: App) => app.find(".guess");
const guessField = (app: App) => app.find(".guess textarea") as HTMLTextAreaElement | null;
const inGuess = (app: App, words: string) => app.button(words, ".guess");
const whyInGuess = (app: App) => app.find(".guess .why-not")?.textContent ?? "";
/** The buttons of the open stage, from left to right. */
const buttons = (app: App) => app.all(".stage-buttons .btn").map((each) => each.textContent).join(" / ");
/** The small way under the buttons. */
const links = (app: App) => app.all(".way button").map((each) => each.textContent).join(" / ");
/** Presses "Solve This Stage" and goes on without a guess, until the answer is there. */
const solved = async (app: App) => {
  await app.press(solve(app));
  await app.press(inGuess(app, "Show me the Answer"));
  await answered(app);
};

const card = (app: App) => said(app).at(-1)?.querySelector<HTMLElement>(".proposed") ?? null;
const reads = (app: App) => (card(app)?.innerText ?? "nothing").replace(/\s*\n\s*/g, " / ");
const ticks = (app: App) => [...(card(app)?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]') ?? [])];
/** The words of a change, which lead to its mark. */
const line = (app: App, words: string) => [...card(app)!.querySelectorAll<HTMLElement>(".goes")].find((each) => each.innerText.includes(words))!;
/** The change with these words, and what a screen reader says after them. */
const tick = (app: App, words: string) => {
  const found = ticks(app).find((each) => each.labels![0]!.innerText.includes(words));
  if (!found) throw new Error(`There is no "${words}", only ${ticks(app).map((each) => each.labels![0]!.innerText).join(", ")}.`);
  return found;
};
const about = (app: App, words: string) => app.page().document.getElementById(tick(app, words).getAttribute("aria-describedby") ?? "")?.innerText.replace(/\s*\n\s*/g, " / ") ?? "";
/** x for each one that is ticked, - for one that is not, and o for one that cannot be. */
const state = (app: App) => ticks(app).map((each) => (each.checked ? "x" : each.getAttribute("aria-disabled") === "true" ? "o" : "-")).join("");
const applyButton = (app: App) => app.button("Apply", ".proposed");

const marks = (app: App) => app.all(".layer > .step-mark").filter((mark) => !mark.hidden);
/** The marks of new pieces that cannot be seen whole on the canvas, beside what lies over it: the chat, the document, the palette and Excalidraw's style panel. */
const unseen = (app: App) => {
  const edge = app.find(".workspace")!.getBoundingClientRect();
  const tools = app.find(".App-toolbar")!.getBoundingClientRect();
  const over = app.all(".chat, .document, .workspace > .palette, .App-menu__left").map((each) => each.getBoundingClientRect());
  return marks(app).filter((mark) => mark.matches(".add")).filter((mark) => {
    const { left, top, right, bottom } = mark.getBoundingClientRect();
    const isInside = left >= edge.left && right <= edge.right && top >= tools.bottom && bottom <= edge.bottom;
    return !isInside || over.some((each) => left < each.right && right > each.left && top < each.bottom && bottom > each.top);
  }).map((mark) => mark.querySelector(".caption")?.textContent ?? "").join(", ");
};
const areInView = (app: App) => unseen(app) === "";
/** A window with room for a first design beside the document, the palette and the chat: the canvas shows all of it without a press. */
const ROOMY = { width: 1800, height: 900 };
const viewOf = (app: App) => app.all('[aria-label="What shows"] [aria-pressed="true"]').map((each) => each.textContent).join();
/** The marks that stand out, with what stands on them. */
const pointed = (app: App) => marks(app).filter((mark) => mark.matches(".pointed")).map((mark) => `${mark.dataset.of} ${mark.querySelector(".this-one")?.textContent ?? "none"}`).join(", ");
/** What the learner has on the board: all but the notes of the stages. */
const scene = (b: Bench) => JSON.stringify(withoutNotes(live(b)).map(({ id, x, y, width, height, text }) => [id, ...[x, y, width, height].map((n) => Math.round(n ?? 0)), text]));
const bodiesOf = (b: Bench) => live(b).filter((e) => roleOf(e) === "body").map((e) => ({ id: e.id, ...boxOf(e) }));
/** The pieces that lie on another one. */
const meeting = (b: Bench): string[] =>
  bodiesOf(b).flatMap((one, n, all) => all.slice(n + 1).filter((other) => one.x < other.x + other.width && other.x < one.x + one.width && one.y < other.y + other.height && other.y < one.y + one.height).map((other) => `${one.id} on ${other.id}`));
/** The names of the new pieces in a card. */
const addsIn = (on: HTMLElement | null) => [...(on?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]') ?? [])].map((each) => each.labels![0]!.innerText).filter((each) => each.startsWith("Add "));
/** What is not whole on the board, by the rules that the canvas works with. */
const wrong = ({ editor }: Bench) => wrongs(editor.getSceneElementsIncludingDeleted(), aroundOf(editor.getAppState()));
/** What the notes on the board say. */
const noted = (b: Bench) => live(b).filter((e) => noteOf(e) !== undefined).map((e) => live(b).find((each) => each.containerId === e.id)?.originalText);
const captions = (b: Bench) => live(b).filter((e) => roleOf(e) === "caption").map((e) => e.text!.replace(/\s+/g, " "));
const isJoined = (b: Bench) => live(b).filter((e) => e.type === "arrow").every((e) => [e.startBinding, e.endBinding].every((end) => end && live(b).some(({ id }) => id === end.elementId)));
/** Where the board stands on the screen, and how large. */
const place = ({ editor }: Bench) => {
  const { scrollX, scrollY, zoom } = editor.getAppState();
  return [scrollX, scrollY, 100 * zoom.value].map(Math.round).join();
};
type Changed = NonNullable<Parameters<typeof inApp>[2]>;
/** The app with a Claude that proposes these. `of` gives the id by which Claude knows what is on the board. */
const proposing = (ask: string, make: (of: (element: string) => string) => Change[], more: Changed = () => ({})) =>
  inApp(WIDE, ask, (own) => ({
    send_chat: async (question) => {
      const reply = await own.send_chat(question);
      const { pieces, groups, drawn, links } = question.design;
      const all = [...pieces, ...groups, ...drawn, ...links];
      const edits = make((element) => all.find((each) => each.element === element)!.id);
      const parts = Object.fromEntries(all.map(({ id, element }) => [id, element]));
      return { ...reply, messages: reply.messages.map((message) => (message.proposal ? { ...message, parts, proposal: { edits, dropped: 0 } } : message)) };
    },
    ...more(own),
  }));
const undone = async (app: App, b: Bench) => {
  app.find(".excalidraw-container")!.focus();
  app.key("z", { metaKey: true });
  await b.hand.quiet();
};

/** The guess comes first, nothing goes out without a press, and one press is one request. */
const guessed: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=6");
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await canAsk(app);
    const was = scene(b);
    solve(app).focus();
    await hold(app, (repeats) => repeats === 10);
    const words = [...(guess(app)?.querySelectorAll("p, button") ?? [])].map((each) => each.textContent).filter(Boolean).join(" / ");
    check(`"Solve This Stage" asks first: "${words}"`, words === `${ASKS} / Show me the Answer / Check my Answer / Cancel` && sent(app) === 0 && !coming(app));
    check(`it stands above the chat's box, and its field has the focus: ${app.focused()?.getAttribute("aria-label")}`, app.focused() === guessField(app) && guessField(app)!.getBoundingClientRect().bottom < box(app).getBoundingClientRect().top);
    check(`Enter that is held on the button writes nothing into it, and sends nothing: ${JSON.stringify(guessField(app)!.value)}`, guessField(app)!.value === "" && sent(app) === 0);
    const three = app.all(".guess .btn").map((each) => [each, each.getBoundingClientRect()] as const);
    check(`three buttons of one size, and none looks off: ${three.map(([, { width, height }]) => `${Math.round(width)} by ${height}`).join()}`, three.length === 3 && three.every(([each, { width, height }]) => !isOff(each) && Math.abs(width - three[0]![1].width) < 1 && height === three[0]![1].height));
    app.key("Enter");
    check("Enter sends no empty one", sent(app) === 0 && !coming(app) && guess(app) !== null);
    await app.press(inGuess(app, "Check my Answer"));
    check(`there is nothing to check, and that is said under the buttons: "${whyInGuess(app)}"`, whyInGuess(app) === WRITE_FIRST && app.find(".guess .why-not")!.getAttribute("role") === "status" && sent(app) === 0 && guess(app) !== null);

    guessField(app)!.focus();
    await app.type("A cache");
    check(`which goes with the first letter: "${whyInGuess(app)}"`, whyInGuess(app) === "");
    check(`Escape takes it away, and the focus is where it began: ${app.focused()?.textContent}`, !app.key("Escape") && (await wait(60), guess(app) === null) && app.focused() === solve(app));
    check("nothing went out, and nothing is on the board or in the document", sent(app) === 0 && !coming(app) && scene(b) === was && app.field()!.value === "");
    await app.press(solve(app));
    check(`what was typed is still there on coming back: "${guessField(app)?.value}"`, guessField(app)?.value === "A cache" && app.focused() === guessField(app));
    await app.press(inGuess(app, "Cancel"));
    check(`"Cancel" does as Escape: ${app.focused()?.textContent}`, guess(app) === null && app.focused() === solve(app) && sent(app) === 0);

    await app.press(solve(app));
    await app.stage("Deep Dives");
    check(`it goes when another stage is opened: ${app.current()}`, guess(app) === null && sent(app) === 0);
    await app.stage("System Design");
    await app.press(solve(app));
    await app.type(" and a queue");
    app.key("Enter", { shiftKey: true });
    check("Shift and Enter send nothing", sent(app) === 0 && !coming(app));
    app.key("Enter");
    app.key("Enter", { repeat: true });
    await until("request", () => sent(app) === 1);
    const { text, about: of, design } = last(app);
    check(`Enter sends it with the guess: ${JSON.stringify(text)}, ${JSON.stringify(of)}`, text === "Solved Stage 6: System Design\nMy guess: A cache and a queue" && of?.stage === 6 && of.aim === "solve" && design.pieces.length === 2);
    check(`it stands in the chat, and the focus is in the box: ${app.focused()?.getAttribute("aria-label")}`, coming(app)?.querySelector(".question")?.textContent === `You: ${text}` && guess(app) === null && app.focused() === box(app));
    solve(app).click();
    await wait(60);
    check(`while the answer comes the button looks as always, and says why it does nothing: "${why(app)}"`, !isOff(solve(app)) && why(app) === STILL && guess(app) === null);
    await answered(app);
    check(`and one press was one request: ${sent(app)}`, sent(app) === 1 && guess(app) === null);
    check("with the answer nothing has changed on the board or in the document", scene(b) === was && app.field()!.value === "" && marks(app).length > 0);

    // In a stage without a solution.
    await app.stage("Deep Dives");
    await app.press(solve(app));
    check(`the next guess begins anew: "${guessField(app)?.value}"`, guessField(app)?.value === "");
    const { MouseEvent } = app.page();
    const click = (detail: number) => inGuess(app, "Show me the Answer").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail }));
    click(2);
    await wait(100);
    check("the second half of a double click alone presses nothing", sent(app) === 1 && guess(app) !== null);
    click(1);
    await answered(app);
    check(`without a guess "Show me the Answer" sends none: "${last(app).text}"`, last(app).text === "Solved Stage 8: Deep Dives" && last(app).about?.aim === "solve" && last(app).about?.another === false && sent(app) === 2);

    // Only a look at what the learner would do.
    await app.stage("Enhancements");
    await app.press(solve(app));
    await app.type("Two queues");
    await app.press(inGuess(app, "Check my Answer"));
    await until("request", () => sent(app) === 3);
    check(`"Check my Answer" asks about it, and for no solution: ${JSON.stringify(last(app).text)}, ${last(app).about?.aim}`, last(app).text === "Checked my answer to Stage 7: Enhancements\nTwo queues" && last(app).about?.aim === "ask" && last(app).about?.stage === 7 && guess(app) === null);
    await until("words", () => (coming(app)?.querySelector(".said")?.textContent ?? "").length > 10);
    await app.press(app.button("Stop", ".chat"));
    await until("end", () => !coming(app));
    check(`and the stage is as it was: ${buttons(app)}`, buttons(app) === "Solve This Stage / Submit Answer");
  });
};

/** What is ticked shows, and only that is applied: to the board in one step, and to the document of its own stage. */
const applied: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=2");
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await canAsk(app);
    await app.press(app.field()!);
    await app.type("40 reads a second");
    const [was, had] = [scene(b), live(b).length];
    await solved(app);
    check(`the card has every change with its reason: "${reads(app)}"`, ["Add Work to do (Apache Kafka) / It keeps each task until", "Add Slow work (Service) / It does what nobody waits for", "Connect Work to do to Slow work: next task / Later: nobody waits for the answer. / It takes tasks at its own speed", "Write: A task is done within a minute. / Without a limit", "Write: No task is lost when a server stops. / It decides what"].every((each) => reads(app).includes(each)));
    check(`all are ticked at first, and all are marked: ${state(app)}, ${marks(app).length} marks`, state(app) === "xxxxx" && marks(app).length === 3 && !reads(app).includes("ticked"));
    check(`a tick belongs to its change, and the reason to the tick: "${about(app, "Add Work to do")}"`, tick(app, "Add Work to do").type === "checkbox" && about(app, "Add Work to do").startsWith("It keeps each task until"));
    const isUntouched = async () => scene(b) === was && app.field()!.value === "40 reads a second" && (await app.kept()).answers[1]!.text === "40 reads a second";
    check("nothing has changed on the board, on the screen or in the library", await isUntouched());

    // The marks of a change, for whoever is on its line.
    const { MouseEvent } = app.page();
    const line = tick(app, "Connect Work to do").closest("li")!;
    line.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    await wait(60);
    const [at] = marks(app).filter((mark) => mark.matches(".pointed"));
    check(`the marks of the line under the pointer stand out, and say so: ${pointed(app)}`, marks(app).filter((mark) => mark.matches(".pointed")).length === 1 && at!.matches(".connect") && at!.querySelector(".this-one")?.textContent === "This change");
    line.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: app.find(".talk") }));
    await wait(60);
    check(`and are as the others again: "${pointed(app)}"`, pointed(app) === "");
    tick(app, "Add Slow work").focus();
    await wait(60);
    check(`so do those of the line that has the focus: ${pointed(app)}`, pointed(app) === "n2 This change");

    // A piece that is not wanted, with the keys.
    const space = async (words: string) => {
      tick(app, words).focus();
      if (app.key(" ")) tick(app, words).click();
      await b.hand.quiet();
    };
    const tool = b.editor.getAppState().activeTool.type;
    await space("Add Work to do");
    check(`Space takes the tick from a piece, and what hangs on it goes along: ${state(app)}, ${marks(app).map((mark) => mark.dataset.of).join()}`, state(app) === "-xoxx" && marks(app).map((mark) => mark.dataset.of).join() === "n2");
    check(`the connection says why: "${about(app, "Connect Work to do")}"`, about(app, "Connect Work to do").startsWith("Needs Work to do. / Later"));
    check(`and it is counted: "${reads(app)}"`, reads(app).includes(" / 3 of 5 are ticked. / Explain / Apply"));
    await space("Connect Work to do");
    check(`it cannot be ticked by itself: ${state(app)}`, state(app) === "-xoxx");
    app.key("Enter");
    app.key("Delete");
    app.key("r");
    await b.hand.quiet();
    check("no key in the card reaches the drawing, and Enter applies nothing", (await isUntouched()) && b.editor.getAppState().activeTool.type === tool && card(app)!.querySelector("button") !== null);
    await space("Add Work to do");
    check(`ticked again, all of it is back: ${state(app)}, ${marks(app).length} marks`, state(app) === "xxxxx" && marks(app).length === 3 && !reads(app).includes("Needs"));

    // With none there is nothing to apply.
    for (const each of ["Add Work to do", "Add Slow work", "Write: A task", "Write: No task"]) await app.press(tick(app, each).labels![0]!);
    check(`with none ticked "Apply" is off, and "Discard" is there: ${state(app)}, "${reads(app)}"`, state(app) === "--o--" && isOff(applyButton(app)) && reads(app).includes("None is ticked. / Explain / Apply / Discard") && marks(app).length === 0);
    applyButton(app).click();
    await wait(60);
    check("and a press on it does nothing", (await isUntouched()) && !reads(app).includes("Applied"));
    for (const each of ["Add Work to do", "Add Slow work", "Write: No task"]) await app.press(tick(app, each).labels![0]!);
    await app.press(tick(app, "Connect Work to do").labels![0]!);
    check(`two are left out: ${state(app)}, ${marks(app).length} marks`, state(app) === "xx--x" && marks(app).length === 2);

    // The chat is hidden meanwhile, and another stage is open by the time it is applied.
    await app.press(app.button("Chat"));
    check(`without the chat there are no marks: ${marks(app).length}`, marks(app).length === 0);
    await app.press(app.button("Chat"));
    await b.hand.quiet();
    check(`with it the ticks are as they were: ${state(app)}, ${marks(app).length} marks`, state(app) === "xx--x" && marks(app).length === 2);
    await app.stage("API Design");
    const places = marks(app).length;
    await app.press(applyButton(app));
    await b.hand.quiet();
    check(`what was ticked is on the board, and nothing else of the learner's: ${captions(b).join(", ")}`, places === 2 && withoutNotes(live(b)).length === had + 6 && captions(b).includes("Work to do") && captions(b).includes("Slow work") && !live(b).some((e) => e.text === "next task"));
    check(`nothing hangs in the air: ${wrong(b).join("; ") || "whole"}`, wrong(b).length === 0 && isJoined(b) && marks(app).length === 0);
    const answer = "40 reads a second\n- No task is lost when a server stops.";
    const written = () => app.sections()[1]!.querySelector(".written")?.textContent;
    check(`its line stands in the answer of its own stage: ${JSON.stringify(written())}, and stage 4 has "${app.field()!.value}"`, written() === answer && app.field()!.value === "" && app.current() === "API Design");
    check(`the document says so for a moment, and moves nobody: "${app.find(".document .came")?.textContent}", ${app.focused()?.getAttribute("aria-label")}`, app.find(".document .came")?.textContent === "1 line was added to stage 2: Back of The Envelope" && app.focused() === box(app));
    const [strip, page] = [app.find(".document .came")!.getBoundingClientRect(), app.find(".document .scroll")!.getBoundingClientRect()];
    check(`at the lower edge of the document: ${Math.round(page.bottom - strip.bottom)} px above it`, Math.abs(page.bottom - strip.bottom) < 1 && strip.height > 20);
    await until("saved answer", () => app.state().startsWith("Saved"));
    check("the library has it", (await app.kept()).answers[1]!.text === answer && (await app.kept()).answers[3]!.text === "");
    check(`the card says what was applied: "${reads(app)}"`, /^Claude proposed 5 changes\. \/ Add Work to do .* \/ Add Slow work .* \/ Write: No task is lost .* \/ Applied \/ 2 left out\. \/ Explain \/ Teach Me$/.test(reads(app)) && !reads(app).includes("Connect") && ticks(app).length === 0);
    check(`with stage 4 open the button would not go on from there, and it does not say so: "${reads(app).slice(-60)}"`, app.current() === "API Design" && !reads(app).includes(AGAIN));
    await app.stage("Back of The Envelope");
    check(`in its own stage it does: "${reads(app).slice(-60)}"`, reads(app).endsWith(` / 2 left out. / ${AGAIN} / Explain / Teach Me`));
    await app.stage("API Design");
    check("and when that is left it is gone again", !reads(app).includes(AGAIN));

    check(`the note of stage 2 says it too: ${JSON.stringify(noted(b))}`, noted(b).length === 1 && noted(b)[0] === `Stage 2: Back of The Envelope\n${answer}`);
    await undone(app, b);
    check(`one Cmd+Z takes the note away, and nothing of the drawing: ${captions(b).join(", ")}`, noted(b).length === 0 && scene(b) !== was && captions(b).includes("Work to do"));
    await undone(app, b);
    check(`the next one takes the board back: ${captions(b).join(", ")}`, scene(b) === was && wrong(b).length === 0);
    check("and leaves the document", written() === answer);
    app.key("z", { metaKey: true });
    await b.hand.quiet();
    check("a third one finds nothing more to take back", scene(b) === was);
    await until("end of the sign", () => !app.find(".document .came")?.textContent);

    // A new start keeps none of the ticks.
    await app.start();
    await app.open("News feed");
    await until("card", () => card(app));
    check(`after a new start the card says only that: "${reads(app)}"`, reads(app) === "Claude proposed 5 changes. / Applied / Explain / Teach Me");
    await app.stage("Back of The Envelope");
    check(`and in its own stage how to go on: "${reads(app)}"`, reads(app) === `Claude proposed 5 changes. / Applied / ${AGAIN} / Explain / Teach Me`);
    await canAsk(app);
    await app.press(box(app));
    await app.type("Is it large?");
    app.key("Enter");
    await answered(app);
    const older = said(app).at(-3)?.querySelector<HTMLElement>(".proposed")?.innerText ?? "";
    check(`with something said after it, the way on is an old one: "${older.replace(/\s*\n\s*/g, " / ")}"`, older.includes("Applied") && !older.includes(AGAIN));
  });
};

/** When the board refuses, nothing goes into the document. When the document is full, the lines show and it says that it is. */
const refused: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=2");
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await canAsk(app);
    await app.press(app.field()!);
    const long = "x".repeat(9_980);
    app.page().document.execCommand("insertText", false, long);
    await solved(app);
    const { apply } = b.bob;
    const was = scene(b);
    b.bob.apply = () => false;
    await app.press(applyButton(app));
    b.bob.apply = apply;
    check(`when the board refuses, nothing is written, and the card stays: ${app.field()!.value.length} characters, ${state(app)}`, app.field()!.value === long && scene(b) === was && state(app) === "xxxxx" && app.find(".document .came")!.textContent === "" && app.focused() === box(app));

    await app.press(applyButton(app));
    await b.hand.quiet();
    const why = app.find(".document .wrong")?.textContent;
    check(`an answer that gets too long has all of it on the screen, and says so: ${app.field()!.value.length} characters, "${why}"`, captions(b).includes("Work to do") && app.field()!.value === `${long}\n- A task is done within a minute.\n- No task is lost when a server stops.` && why === "This answer is too long to be saved. The limit is 10,000 characters.");
    app.page().document.querySelector<HTMLElement>(".document textarea")!.focus();
    app.page().document.execCommand("selectAll");
    app.page().document.execCommand("insertText", false, "40 reads a second");
    await until("saved answer", () => app.state().startsWith("Saved"));

    // Only lines: no places are marked on the board, and nothing of the drawing changes.
    await app.stage("Core Entities");
    await app.press(app.field()!);
    await app.type("40 reads a second");
    await solved(app);
    const [before, places] = [scene(b), marks(app).length];
    for (const each of ["Add Work to do", "Add Slow work"]) await app.press(tick(app, each).labels![0]!);
    await app.press(applyButton(app));
    await b.hand.quiet();
    check(`lines alone go into the document and its note, and the drawing stays: ${JSON.stringify(app.field()!.value)}`, places > 0 && noted(b).includes(`Stage 3: Core Entities\n${app.field()!.value}`) && scene(b) === before && app.field()!.value === "40 reads a second\n- A task is done within a minute.\n- No task is lost when a server stops.");
  });
};

/** Where Claude cannot be asked, or is not to be, nobody is asked for a guess, and the chat says why. */
const blocked: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=6&claude=signed_out");
  await during(check, app, async () => {
    await app.open("News feed");
    await until("reason", () => app.find(".chat .not-ready"));
    await app.press(solve(app));
    await wait(200);
    check(`signed out: no guess, and the chat says why: "${app.find(".chat .not-ready")?.innerText.slice(0, 60)}"`, guess(app) === null && sent(app) === 0 && !coming(app));
  });
  let refuses = "The library is busy.";
  let isBusy = true;
  const other = await inApp(WIDE, "attempt=6", (own) => ({
    attempt: (ask) => {
      if (refuses) throw refuses;
      return own.attempt(ask);
    },
    send_chat: async (ask) => {
      if (isBusy) throw "Claude is very busy right now.";
      return own.send_chat(ask);
    },
  }));
  await during(check, other, async () => {
    await other.open("News feed");
    await canAsk(other);
    check(`an attempt that cannot be read has no stage to solve: "${notice(other)}"`, other.find(".stage-bar") === null && notice(other) === UNREAD && guess(other) === null);
    refuses = "";
    await other.press(other.button("Try again", ".line"));
    await until("row", () => other.find(".stage-bar"));
    await other.press(solve(other));
    check("once it is read the guess is asked for", guess(other) !== null && other.focused() === guessField(other) && sent(other) === 0);

    // A question that fails gives the guess back, and not to the box, where it would be a question of the learner's own.
    await other.type("Two queues");
    await other.press(inGuess(other, "Show me the Answer"));
    await until("reason", () => notice(other) !== "");
    check(`a question that failed says why: "${notice(other)}", and the box has "${box(other).value}"`, sent(other) === 1 && notice(other) === "Claude is very busy right now." && box(other).value === "");
    await canAsk(other);
    await other.press(solve(other));
    check(`and the guess is still there: "${guessField(other)?.value}"`, guessField(other)?.value === "Two queues");
    isBusy = false;
    await canAsk(other);
    await wait(500);
    await other.press(inGuess(other, "Show me the Answer"));
    await answered(other);
    check(`with which it goes out: ${JSON.stringify(last(other).text)}`, last(other).text === "Solved Stage 6: System Design\nMy guess: Two queues" && sent(other) === 2);
  });
};

/** What Claude proposes on a board of its own has no reasons and no lines, and the ticks all the same. */
const plain: Scenario = async ({ check }) => {
  const app = await inApp({ width: 1320, height: 840 }, "attempt=6");
  await during(check, app, async () => {
    const b = await app.open("URL shortener");
    await canAsk(app);
    await app.press(box(app));
    await app.type("What would you change?");
    app.key("Enter");
    await answered(app);
    const all = state(app);
    check(`a proposal without reasons has its ticks: ${all}, "${reads(app)}"`, /^x+$/.test(all) && all.length >= 2);
    await app.press(ticks(app)[0]!.labels![0]!);
    const left = [marks(app).length, state(app)];
    await app.press(applyButton(app));
    await b.hand.quiet();
    check(`and what has none is not applied: ${left.join(", ")}, ${captions(b).join(", ")}`, !captions(b).includes("Edge cache") && wrong(b).length === 0 && isJoined(b) && reads(app).includes("left out.") && !reads(app).includes(AGAIN));
  });
};

/** What Claude can propose besides: only lines, or lines where there is no document. */
const odd: Scenario = async ({ check }) => {
  let isKept = (_: Edit): boolean => true;
  const app = await inApp({ width: 1320, height: 840 }, "attempt=2", (own) => ({
    send_chat: async (ask) => {
      const reply = await own.send_chat(ask);
      const line = { do: "write", text: "- Say how much one store takes.", why: "" } as const;
      return {
        ...reply,
        messages: reply.messages.map((message) => {
          if (!message.proposal) return message;
          const edits = message.proposal.edits.filter(isKept);
          return { ...message, proposal: { ...message.proposal, edits: message.stage === null ? [line, ...edits] : edits } };
        }),
      };
    },
  }));
  const undo = () => app.find('[data-testid="button-undo"]') as HTMLButtonElement;
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await canAsk(app);
    await app.press(app.field()!);
    await app.type("40 reads a second");
    // Reviewed twice, and ready by then.
    for (let n = 0; n < 2; n++) {
      if (n) await change(app, ".");
      await app.press(app.button("Submit Answer"));
      await answered(app);
    }
    const isReady = app.find('.stages [aria-current="step"]')?.dataset.ready;
    isKept = (edit) => edit.do === "write";
    const was = scene(b);
    // Without BOB's solution the learner gets to it from their review.
    await app.press(app.button("Show me the Answer", ".way"));
    await answered(app);
    check(`a stage that is ready can be solved as any other: ${isReady}, ${last(app).about?.aim}`, isReady === "true" && last(app).about?.aim === "solve" && last(app).about?.stage === 2);
    check(`with nothing for the board there is nothing to show there: "${reads(app)}"`, /^Claude proposed 2 changes\. \/ Write: A task .* \/ Write: No task .* \/ Apply \/ Discard$/.test(reads(app)) && marks(app).length === 0);
    await app.press(tick(app, "Write: A task").labels![0]!);
    await app.press(applyButton(app));
    await b.hand.quiet();
    check(`it is a step in the document, and on the board one for the note alone: ${JSON.stringify(app.field()!.value)}`, app.field()!.value === "40 reads a second.\n- No task is lost when a server stops." && scene(b) === was && noted(b).join() === `Stage 2: Back of The Envelope\n${app.field()!.value}` && !undo().disabled && reads(app).includes("Applied / 1 left out."));

    await app.press(app.button("Boards"));
    const plainOne = await app.open("URL shortener");
    await canAsk(app);
    isKept = (edit) => edit.do === "rename";
    await app.press(box(app));
    await app.type("What would you change?");
    app.key("Enter");
    await answered(app);
    check(`without a document its line is left out: "${reads(app)}"`, reads(app).includes("Rename Links to Link store") && !reads(app).includes("Write") && reads(app).includes("2 changes are left out: BOB could not use them.") && state(app) === "x");
    await app.press(applyButton(app));
    await plainOne.hand.quiet();
    check(`and the rest can be applied: ${captions(plainOne).join(", ")}`, captions(plainOne).includes("Link store") && reads(app).includes("Applied"));
  });
};

/** Two changes that share a line: it has one tick, and what does not have that is not done, whatever the drawing does meanwhile. */
const shared: Scenario = async ({ check }) => {
  const why = "Because.";
  const app = await proposing("attempt=6", (of) => [{ do: "remove", of: of("a"), why }, { do: "remove", of: of("q-body"), why }]);
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await canAsk(app);
    const was = scene(b);
    await solved(app);
    check(`a piece and its connection go in one line: ${state(app)}, "${reads(app)}"`, state(app) === "x" && reads(app).includes("Remove Links and its connection") && marks(app).length === 2);
    const { MouseEvent } = app.page();
    ticks(app)[0]!.closest("li")!.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    await wait(60);
    check(`under the pointer both of them stand out, and the first says so: ${pointed(app)}`, marks(app).filter((mark) => mark.matches(".pointed")).length === 2 && pointed(app).split("This change").length === 2);
    ticks(app)[0]!.closest("li")!.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: app.find(".talk") }));
    await wait(60);
    check(`and neither of them after it: "${pointed(app)}"`, pointed(app) === "");

    // The learner takes the arrow away, does not want the piece to go, and takes their own change back.
    const all = b.editor.getSceneElementsIncludingDeleted();
    b.editor.updateScene({ elements: all.map((e) => (e.id === "a" || ("containerId" in e && e.containerId === "a") ? { ...e, isDeleted: true, version: e.version + 1, versionNonce: 5 } : e)), captureUpdate: "IMMEDIATELY" });
    await b.hand.quiet();
    await app.press(ticks(app)[0]!.labels![0]!);
    check(`without the arrow only the piece is in it, and is not ticked: ${state(app)}, "${reads(app)}"`, state(app) === "-" && reads(app).includes("Remove Links / Because.") && marks(app).length === 0);
    await undone(app, b);
    check(`with the arrow back nothing of the line is ticked: ${state(app)}, ${marks(app).length} marks, "${reads(app)}"`, scene(b) === was && state(app) === "-" && marks(app).length === 0 && reads(app).includes("None is ticked."));
    const isOffNow = isOff(applyButton(app));
    applyButton(app).click();
    await b.hand.quiet();
    check("and there is nothing to apply", isOffNow && scene(b) === was && !reads(app).includes("Applied"));
    await app.press(ticks(app)[0]!.labels![0]!);
    check(`ticked again both go: ${state(app)}, ${marks(app).length} marks`, state(app) === "x" && marks(app).length === 2);
    await app.press(applyButton(app));
    await b.hand.quiet();
    check(`and nothing hangs in the air: ${wrong(b).join("; ") || "whole"}`, !live(b).some(({ id }) => id === "a" || id === "q-body") && wrong(b).length === 0);
    await undone(app, b);
    check("one Cmd+Z brings both back", scene(b) === was);
  });
};

/** While BOB asks about leaving, nothing more goes into the document from any card: it would go with "Leave without it". */
const unsaved: Scenario = async ({ check }) => {
  let fails = false;
  const app = await proposing("attempt=2", () => [{ do: "write", text: "One store is enough.", why: "Because." }], (own) => ({
    save_answer: async (ask) => {
      if (fails) throw "The disk is full.";
      return own.save_answer(ask);
    },
  }));
  await during(check, app, async () => {
    await app.open("News feed");
    await canAsk(app);
    await solved(app);
    await app.stage("Core Entities");
    await solved(app);
    const buttons = () => app.all(".proposed button").filter((each) => each.textContent === "Apply");
    check(`two cards with lines alone can both be applied: ${buttons().map((each) => !isOff(each)).join()}`, buttons().length === 2 && buttons().every((each) => !isOff(each)));
    fails = true;
    await app.press(app.field()!);
    await app.type("Mine");
    await app.press(app.button("Boards"));
    await until("question", () => app.question());
    check(`while the question about leaving stands neither can: ${buttons().map((each) => !isOff(each)).join()}`, buttons().length === 2 && buttons().every(isOff));
    for (const each of buttons()) each.click();
    await wait(100);
    check(`and a press on them writes nothing: ${JSON.stringify(app.field()!.value)}`, app.field()!.value === "Mine" && buttons().length === 2);
    await app.press(app.button("Stay here"));
    fails = false;
    check("they can again for whoever stays", buttons().length === 2 && buttons().every((each) => !isOff(each)));
    await app.press(buttons()[0]!);
    await app.stage("Back of The Envelope");
    check(`the older one as well, in its own stage: ${JSON.stringify(app.field()!.value)}`, app.field()!.value === "- One store is enough." && buttons().length === 1);
    await until("saved answer", () => app.state().startsWith("Saved"));
  });
};

/** What was typed as a guess is kept as the chat's draft is: for its board and its stage, until BOB quits. */
const kept: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=6");
  await during(check, app, async () => {
    app.commands.start_challenge({ id: "chat-system" });
    await app.start();
    const go = async (title: string) => {
      if (!app.isHome()) await app.press(app.button("Boards"));
      await until("list", app.isHome);
      await app.open(title);
      await canAsk(app);
      await app.stage("System Design");
      await app.press(solve(app));
      return guessField(app)?.value;
    };
    await go("News feed");
    await app.type("A cache");
    const other = await go("Chat system");
    await app.type("Two queues");
    const [own, again] = [await go("News feed"), await go("Chat system")];
    check(`each board has its own guess after "Boards" and back: "${other}", "${own}", "${again}"`, other === "" && own === "A cache" && again === "Two queues" && sent(app) === 0);
    // The first Enter on "Solve This Stage" gives the focus to the guess, and a second one, meant for the button, finds it there.
    await wait(650);
    app.key("Enter");
    await wait(150);
    check(`a second, slow Enter on the button does not send the guess of before: ${sent(app)}`, sent(app) === 0 && guessField(app)?.value === "Two queues");
    await app.start();
    check(`and a new start has none: "${await go("News feed")}"`, guessField(app)?.value === "");
  });
};

/** The guess belongs to its stage, also when the library says that another one is open. */
const moved: Scenario = async ({ check }) => {
  let isElsewhere = false;
  const app = await inApp(WIDE, "attempt=6", (own) => ({
    save_board: async (ask) => {
      if (!isElsewhere) return own.save_board(ask);
      return { outcome: ask.on_conflict === "set_aside" ? "set_aside" : "changed_elsewhere", version: 99 };
    },
  }));
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await canAsk(app);
    isElsewhere = true;
    b.editor.updateScene({ appState: { scrollX: 0, scrollY: 100 } });
    await b.hand.quiet();
    await b.hand.click([600, 92]);
    await b.hand.key("ArrowRight");
    await until("conflict", () => app.line().includes("changed on another screen"));
    await app.press(solve(app));
    await app.type("A cache");
    app.commands.open_stage({ board_id: app.id, stage: 2 });
    await app.press(app.button("Load theirs"));
    await until("other stage", () => app.current() === "Back of The Envelope");
    isElsewhere = false;
    await app.canvas();
    await canAsk(app);
    const isGone = guess(app) === null;
    if (!isGone) await app.press(inGuess(app, "Show me the Answer"));
    await wait(300);
    check(`with another stage open the guess is gone, and nothing goes out: ${isGone}, ${sent(app) ? JSON.stringify(last(app).text) : "nothing"}`, isGone && sent(app) === 0);
    await app.press(solve(app));
    check(`the one for this stage begins empty: "${guessField(app)?.value}", ${guessField(app)?.getAttribute("aria-label")}`, guessField(app)?.value === "" && guessField(app)!.getAttribute("aria-label")!.includes("stage 2"));
    await app.stage("System Design");
    await app.press(solve(app));
    check(`and what was typed is there in its own: "${guessField(app)?.value}"`, guessField(app)?.value === "A cache" && sent(app) === 0);
  });
};

/** "Solve This Stage" while a text is open on the board. */
const typing: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=6");
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await canAsk(app);
    b.editor.setActiveTool({ type: "text" });
    await b.hand.quiet();
    // Without the mouse's own events: after them a made press gives the focus to the canvas, where a real one leaves it to the text.
    const canvas = app.find("canvas.interactive")!;
    const { x, y } = canvas.getBoundingClientRect();
    const { PointerEvent } = app.page();
    for (const type of ["pointerdown", "pointerup"]) {
      canvas.dispatchEvent(new PointerEvent(type, { clientX: x + 200, clientY: y + 400, bubbles: true, cancelable: true, composed: true, view: app.page(), pointerId: 1, isPrimary: true, pointerType: "mouse", buttons: type === "pointerdown" ? 1 : 0 }));
      await wait(60);
    }
    const isOpen = app.find(".excalidraw-wysiwyg") !== null;
    await app.type("Half a word");
    await app.press(solve(app));
    await b.hand.quiet();
    check(`the text on the board ends, and stays there: ${isOpen}, ${live(b).map(({ text }) => text).filter(Boolean).join()}`, isOpen && app.find(".excalidraw-wysiwyg") === null && live(b).some(({ text }) => text === "Half a word"));
    const was = scene(b);
    await app.type("A cache");
    check(`and the guess has the next keys: "${guessField(app)?.value}"`, guessField(app)?.value === "A cache" && app.focused() === guessField(app) && scene(b) === was);
  });
};

/** A first design of ten changes on a board that nobody has drawn on, in both looks. */
const empty: Scenario = async ({ check }) => {
  for (const look of ["dark", "light"]) {
    const app = await inApp(ROOMY, "attempt=0");
    await during(check, app, async () => {
      const b = await openEmpty(app);
      await canAsk(app);
      // A new board is light.
      if (look === "dark") await app.press(app.button("Dark board"));
      await app.stage("System Design");
      await solved(app);
      await b.hand.quiet();
      check(`${look}: ten changes, all marked: ${state(app)}, ${marks(app).length} marks`, state(app) === "x".repeat(10) && marks(app).length === 10);
      check(`${look}: with nothing on the board to look at, it shows the whole of it at once`, areInView(app));
      await app.press(applyButton(app));
      await b.hand.quiet();
      const [bodies, meets] = [bodiesOf(b), meeting(b)];
      check(`${look}: no piece lies on another: ${bodies.length} pieces, ${meets.join(", ") || "none"}`, bodies.length === 5 && meets.length === 0);
      const arrows = live(b).filter((e) => e.type === "arrow");
      check(`${look}: every arrow is attached at both ends: ${arrows.length} arrows, ${wrong(b).join("; ") || "whole"}`, arrows.length === 5 && isJoined(b) && wrong(b).length === 0);
      // An arrow that leads through a piece says something that is not so.
      const through = arrows.flatMap((e) => {
        const own = [e.startBinding?.elementId, e.endBinding?.elementId];
        const way = drawnPoints({ ...e, points: e.points ?? [] });
        return bodies.filter(({ id }) => !own.includes(id)).filter((body) => way.slice(1).some(([x, y], n) => {
          const [fromX, fromY] = way[n]!;
          return Math.min(x, fromX) < body.x + body.width - 1 && Math.max(x, fromX) > body.x + 1 && Math.min(y, fromY) < body.y + body.height - 1 && Math.max(y, fromY) > body.y + 1;
        })).map(({ id }) => `${e.id} through ${id}`);
      });
      check(`${look}: and none leads through a piece: ${through.join(", ") || "none"}`, through.length === 0);
      await undone(app, b);
      check(`${look}: one Cmd+Z leaves the board empty: ${live(b).length}`, live(b).length === 0);
    });
  }
};

/** The canvas goes to a first design by itself once, and never under a pointer that has hold of it. */
const once: Scenario = async ({ check }) => {
  const app = await inApp(ROOMY, "attempt=0");
  await during(check, app, async () => {
    const b = await openEmpty(app);
    await canAsk(app);
    await app.stage("System Design");
    const began = place(b);
    await solved(app);
    await b.hand.quiet();
    check(`it goes to the marks when the answer is there: from ${began} to ${place(b)}`, place(b) !== began && areInView(app));
    const away = async () => {
      b.editor.updateScene({ appState: { scrollX: 1500, scrollY: 900 } });
      await b.hand.quiet();
      return place(b);
    };
    const left = await away();
    await app.press(app.button("Chat"));
    await app.press(app.button("Chat"));
    await b.hand.quiet();
    check(`who has scrolled away stays there when the chat comes back: ${left}, ${place(b)}`, place(b) === left && marks(app).length === 10);
    await app.press(tick(app, "Connect").labels![0]!);
    check(`and with a tick: ${place(b)}`, place(b) === left);
    await app.press(line(app, "Add Load balancer"));
    await b.hand.quiet();
    check(`a press on a line goes there each time, and to all of them where there is room: ${place(b)}`, place(b) !== left && areInView(app));
  });

  for (const tool of ["selection", "hand"] as const) {
    const other = await inApp(ROOMY, "attempt=0");
    await during(check, other, async () => {
      const b = await openEmpty(other);
      await canAsk(other);
      await other.stage("System Design");
      await other.press(solve(other));
      await other.press(inGuess(other, "Show me the Answer"));
      await until("question", () => coming(other));
      b.editor.setActiveTool({ type: tool });
      await b.hand.quiet();
      const { scrollX, scrollY } = b.editor.getAppState();
      let [held, after] = ["", ""];
      await b.hand.drag([200 - scrollX, 300 - scrollY], [300 - scrollX, 380 - scrollY], {}, async () => {
        held = place(b);
        await until("answer", () => !coming(other));
        await until("marks", () => marks(other).length === 10);
        await wait(200);
        after = place(b);
      });
      check(`${tool}: the board does not move under a pointer that holds it: ${held}, ${after}, and ${place(b)} when it lets go`, held === after && place(b) === held && marks(other).length === 10);
      await other.press(line(other, "Add Load balancer"));
      await b.hand.quiet();
      check(`${tool}: its lines are there for that: ${place(b)}`, place(b) !== held && areInView(other));
    });
  }
};

/**
 * A first design needs more room than there is beside the document in BOB's own window, or beside the document and the palette in a
 * wider one, and gets it when the learner asks for the board.
 */
const room: Scenario = async ({ check }) => {
  for (const [width, height, to] of [[1320, 840, "Canvas"], [1512, 860, "Canvas"], [ROOMY.width, ROOMY.height, "Both"]] as const) {
    // A stage has one open solution at a time, so the other one is of the next stage.
    const app = await inApp({ width, height }, "attempt=0", (own) => ({ send_chat: (ask) => own.send_chat(ask.about?.stage === 7 ? { ...ask, about: { ...ask.about, another: true } } : ask) }));
    await during(check, app, async () => {
      const b = await openEmpty(app);
      await canAsk(app);
      await app.stage("System Design");
      const show = async () => {
        await app.press(line(app, "Add "));
        await b.hand.quiet(100);
      };
      await app.view("Document");
      await solved(app);
      check(`${width}: an answer that comes leaves the view as it is: ${viewOf(app)}`, viewOf(app) === "Document" && state(app) === "x".repeat(10));
      await show();
      check(`${width}, from "Document": a press on a line goes to "${viewOf(app)}", with all of it in view: ${unseen(app) || "all"}`, viewOf(app) === to && marks(app).length === 10 && areInView(app));
      await app.view("Both");
      check(`${width}: the learner can go back to both: ${viewOf(app)}`, viewOf(app) === "Both");
      await app.stage("Enhancements");
      await solved(app);
      await b.hand.quiet(100);
      check(`${width}: and the next answer leaves that too: ${viewOf(app)}, ${state(app)}`, viewOf(app) === "Both" && /^x+$/.test(state(app)));
      const firstAdds = addsIn(said(app).find((each) => each.querySelector(".proposed"))!);
      const otherAdds = addsIn(card(app));
      check(`${width}: it adds something that the first one has not, and marks it: ${otherAdds.join(", ") || "nothing"}`, otherAdds.length > 0 && otherAdds.every((each) => !firstAdds.includes(each)) && marks(app).filter((mark) => mark.matches(".add")).length === otherAdds.length);
      b.editor.updateScene({ appState: { scrollX: 3000 } });
      await b.hand.quiet(100);
      await show();
      // It is one piece, which has room beside the document in each of them.
      check(`${width}, from "Both": it goes to "${viewOf(app)}", with all of it in view: ${unseen(app) || "all"}`, viewOf(app) === "Both" && areInView(app));
      const at = place(b);
      await show();
      check(`${width}: pressed again it all stays: ${viewOf(app)}, ${at}, ${place(b)}`, viewOf(app) === "Both" && place(b) === at);

      // An older card, whose marks are not on the board yet, and then with only one piece left in it, which fits beside the document.
      await app.view("Both");
      const older = said(app).find((each) => each.querySelector(".proposed"))!.querySelector<HTMLElement>(".proposed")!;
      const press = async () => {
        // The button for its marks, and once they are there its first line.
        await app.press([...older.querySelectorAll("button")].find((each) => each.textContent === "Show these changes") ?? older.querySelector<HTMLElement>(".goes")!);
        await b.hand.quiet(100);
      };
      await press();
      check(`${width}: an older card does as the last one: ${viewOf(app)}, ${unseen(app) || "all"}`, viewOf(app) === to && marks(app).length === 10 && areInView(app));
      const adds = [...older.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].filter((each) => /^Add/.test(each.labels![0]!.innerText));
      for (const each of adds.slice(1)) await app.press(each.labels![0]!);
      await app.view("Both");
      await press();
      check(`${width}: with one piece left of it there is room beside the document: ${viewOf(app)}, ${marks(app).length} marks, ${unseen(app) || "all"}`, viewOf(app) === "Both" && marks(app).length === 1 && areInView(app));
      await app.press(applyButton(app));
      await b.hand.quiet(100);
      check(`${width}: an applied piece leaves the view as well: ${viewOf(app)}`, viewOf(app) === "Both" && live(b).filter((e) => roleOf(e) === "body").length === 1);
      // Of the first answer that piece is on the board now, and the second one goes beside it.
      await show();
      await app.press(applyButton(app));
      await b.hand.quiet(100);
      check(`${width}: the other way comes onto the board as well, and lies on nothing of the first: ${captions(b).join(", ")}; ${meeting(b).join(", ") || "none"}`, bodiesOf(b).length === 1 + otherAdds.length && otherAdds.every((each) => captions(b).some((name) => each.startsWith(`Add ${name}`))) && meeting(b).length === 0 && wrong(b).length === 0);
    });
  }
};

/** Solved, applied, and another way after that: Claude is given the board as it is then. */
const parts: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=6");
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await canAsk(app);
    await solved(app);
    const names = () => last(app).design.pieces.map(({ label }) => label);
    const first = names();
    await app.press(tick(app, "Connect Work to do").labels![0]!);
    await app.press(applyButton(app));
    await b.hand.quiet();
    check(`the way on stands under it, and which piece has no arrow by that: "${reads(app)}"`, reads(app).endsWith(`Applied / 1 left out. / ${AGAIN} / Explain / Teach Me / 1 piece has no connection yet: Slow work. / Add the missing connections`));
    await app.press(app.button("Show another way", ".way"));
    await until("request", () => sent(app) === 2);
    const { design } = last(app);
    const joined = design.links.map(({ label }) => label);
    check(`Claude is given the board as it is by then: ${first.join()}, then ${names().join()}; ${joined.join()}`, !first.includes("Work to do") && names().includes("Work to do") && names().includes("Slow work") && joined.includes("new task") && !joined.includes("next task"));
    check(`and the card before it has no way on any more: "${said(app).at(-1)?.querySelector<HTMLElement>(".proposed")?.innerText.slice(-40)}"`, !said(app).some((each) => each.textContent?.includes(AGAIN)));
    await answered(app);
    check(`the other way can be applied as well: ${state(app)}`, /^x+$/.test(state(app)));
    await app.press(applyButton(app));
    await b.hand.quiet();
    check(`and leaves the board whole: ${wrong(b).join("; ") || "whole"}`, wrong(b).length === 0 && isJoined(b) && captions(b).includes("Results just made"));
    check(`with no piece on another: ${bodiesOf(b).length} pieces, ${meeting(b).join(", ") || "none"}`, meeting(b).length === 0);
  });
};

/** What asks for the same thing twice costs twice, and brings the learner no further: a solution that waits, one that they have, and one that they do not want. */
const ways: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=6");
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await canAsk(app);
    /** Whether the top of the message shows in the talk. */
    const isSeen = (id: string | undefined) => {
      const [talk, own] = [app.find(".talk")!.getBoundingClientRect(), said(app).find((each) => each.dataset.message === id)!.getBoundingClientRect()];
      return own.top >= talk.top - 1 && own.top < talk.bottom - 20;
    };
    const mark = () => app.find('.stages [aria-current="step"]')!.getAttribute("aria-label");

    // One that was stopped is none.
    await app.press(solve(app));
    await app.press(inGuess(app, "Show me the Answer"));
    await until("words", () => (coming(app)?.querySelector(".said")?.textContent ?? "").length > 40);
    await app.press(app.button("Stop", ".chat"));
    await until("end", () => !coming(app));
    await app.press(solve(app));
    check("a solution that was stopped does not count: the guess is asked for again", guessField(app) !== null);
    await app.press(inGuess(app, "Show me the Answer"));
    await answered(app);
    const solution = said(app).at(-1)!.dataset.message;
    check(`one that waits for a press on "Apply" leaves the stage as it was: ${buttons(app)}, "${mark()}", "${links(app)}"`, buttons(app) === "Solve This Stage / Submit Answer" && mark() === "Stage 6, System Design" && links(app) === "");

    // With something said after it, it is out of sight.
    await app.press(box(app));
    await app.type("Is it large?");
    app.key("Enter");
    await answered(app);
    await app.press(app.button("Chat", ".bar"));
    const [was, count] = [scene(b), sent(app)];
    solve(app).focus();
    await hold(app, (repeats) => repeats === 10);
    check(`"Solve This Stage" goes to it in place of a second request: "${why(app)}", ${sent(app) - count} sent`, why(app) === WAITS && guess(app) === null && sent(app) === count && !coming(app));
    check("the chat came back with it, and its beginning is in view", app.find(".chat") !== null && isSeen(solution));
    check("nothing changed on the board", scene(b) === was);

    // Not wanted: the next one is a different one.
    await app.press(app.button("Discard", ".proposed"));
    await wait(60);
    check(`the line goes with that: "${why(app)}"`, why(app) === "" && buttons(app) === "Solve This Stage / Submit Answer");
    await solved(app);
    check(`after a discarded one the request says that another is wanted: "${last(app).text}", ${JSON.stringify(last(app).about)}`, last(app).text === "Solved Stage 6: System Design, another way" && last(app).about?.another === true && last(app).about?.aim === "solve");

    // Applied, it is the learner's.
    await app.press(applyButton(app));
    await b.hand.quiet(400);
    check(`applied the stage is solved, and nobody is asked to solve it again: ${buttons(app)}, "${mark()}"`, buttons(app) === "Teach Me / Submit Answer" && mark() === "Stage 6, System Design, solved" && app.find(".document .stage.open .reviewed")?.textContent?.trim() === "Solved");
    check(`the other way is a small link under it: "${links(app)}"`, links(app) === "Show another way");
    const { MouseEvent } = app.page();
    const click = (detail: number) => app.button("Show another way", ".way").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail }));
    const before = sent(app);
    click(2);
    await wait(100);
    check("the second half of a double click asks for nothing", sent(app) === before);
    app.button("Show another way", ".way").focus();
    click(1);
    await until("question", () => coming(app));
    check(`the focus goes to the group of the buttons, for the link is gone: ${app.focused()?.className}`, app.focused()?.matches(".stage-buttons") === true);
    await answered(app);
    check(`a press on it is one request: ${sent(app) - before}, ${JSON.stringify(last(app).about)}`, sent(app) === before + 1 && last(app).about?.another === true && links(app) === "");

    // Taught, in a question without a lesson.
    await app.press(app.button("Teach Me"));
    await until("request", () => sent(app) === before + 2);
    check(`"Teach Me" asks Claude where there is no lesson: "${last(app).text}", ${last(app).about?.aim}`, last(app).text === "Teach me Stage 6: System Design, step by step." && last(app).about?.aim === "teach");
    await until("words", () => (coming(app)?.querySelector(".said")?.textContent ?? "").length > 10);
    await app.press(app.button("Stop", ".chat"));
    await until("end", () => !coming(app));

    // What was said does not decide it.
    await app.press(app.button("Clear Chat", ".chat"));
    await app.press(app.button("Clear all?", ".chat"));
    await until("empty chat", () => said(app).length === 0);
    check(`in a chat that was cleared a solved stage is still solved: ${buttons(app)}, "${mark()}"`, buttons(app) === "Teach Me / Submit Answer" && mark() === "Stage 6, System Design, solved");
    await app.start();
    await app.open("News feed");
    await until("buttons", () => buttons(app) !== "");
    check(`and after a new start: ${buttons(app)}, "${mark()}"`, buttons(app) === "Teach Me / Submit Answer" && mark() === "Stage 6, System Design, solved");
  });
};

/** What the learner does after a review: change something, look at BOB's answer, or go on. */
const states: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=6");
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await canAsk(app);
    const mark = () => app.find('.stages [aria-current="step"]')!.getAttribute("aria-label")!.replace("Stage 6, System Design", "").replace(/^, /, "");
    const settled = () => wait(500);
    const submit = () => app.button("Submit Answer");
    const alter = async (id: string, by: object) => {
      b.editor.updateScene({ elements: b.editor.getSceneElementsIncludingDeleted().map((e) => (e.id === id ? { ...e, ...by, version: e.version + 1, versionNonce: e.versionNonce + 1 } : e)), captureUpdate: "IMMEDIATELY" });
      await b.hand.quiet();
      await settled();
    };

    // Two quick presses: neither is the second half of a double click.
    for (let n = 0; n < 2; n++) submit().dispatchEvent(new (app.page().MouseEvent)("click", { bubbles: true, cancelable: true, detail: 1 }));
    await answered(app);
    await settled();
    check(`two presses on "Submit Answer" are one request: ${sent(app)}`, sent(app) === 1);
    check(`submitted the stage says so, and the way on is the next stage: ${buttons(app)}, "${mark()}"`, buttons(app) === "Teach Me / Next Stage" && mark() === "submitted, not ready yet");

    // Only what Claude is told of is a change.
    const body = live(b).find(({ id }) => id === "q-body")!;
    await alter("q-body", { x: body.x + 30, y: body.y - 20 });
    b.editor.updateScene({ appState: { selectedElementIds: { "q-body": true } } });
    await alter("q-body", { strokeColor: "#e03131" });
    check(`moved, selected and in another colour it is the same answer: ${buttons(app)}, "${mark()}"`, buttons(app) === "Teach Me / Next Stage" && mark() === "submitted, not ready yet");
    const arrow = live(b).find((e) => e.type === "arrow")!;
    await alter(arrow.id, { isDeleted: true });
    check(`without an arrow it is another one: ${buttons(app)}, "${mark()}"`, buttons(app) === "Teach Me / Submit Answer" && mark() === "submitted, changed since, not ready yet");
    await undone(app, b);
    await settled();
    check(`and taken back it is what was submitted: ${buttons(app)}, "${mark()}"`, buttons(app) === "Teach Me / Next Stage" && mark() === "submitted, not ready yet");

    // The learner goes on writing while it is judged.
    await change(app, "Links are cached");
    await app.press(submit());
    await until("question", () => coming(app));
    await app.press(app.field()!);
    await app.type(" for a day");
    await answered(app);
    await settled();
    check(`words that came after the press were not judged, and the stage says so: ${buttons(app)}, "${mark()}"`, sent(app) === 2 && buttons(app) === "Teach Me / Submit Answer" && mark() === "submitted, changed since, ready");
    await app.press(submit());
    await answered(app);
    await settled();
    check(`submitted again it is up to date: ${buttons(app)}, "${mark()}"`, sent(app) === 3 && buttons(app) === "Teach Me / Next Stage" && mark() === "submitted, ready");

    // The same with a piece.
    await change(app, ".");
    await app.press(submit());
    await until("question", () => coming(app));
    b.bob.place({ piece: "cache" }, null);
    await answered(app);
    await settled();
    check(`nor was a piece that came after it: ${buttons(app)}, "${mark()}"`, buttons(app) === "Teach Me / Submit Answer" && mark() === "submitted, changed since, ready");

    // On to BOB's answer.
    check(`after a review there is a way to BOB's answer: "${links(app)}"`, links(app) === "Show me the Answer");
    const count = sent(app);
    await app.press(app.button("Show me the Answer", ".way"));
    await answered(app);
    check(`which is one request for the solution, and asks for no guess: ${sent(app) - count}, ${last(app).about?.aim}`, sent(app) === count + 1 && last(app).about?.aim === "solve" && guess(app) === null);
    check(`while that waits there is none: "${links(app)}"`, links(app) === "");
    await app.press(applyButton(app));
    await b.hand.quiet(400);
    check(`with the solution there it is one to another: "${links(app)}", ${buttons(app)}`, links(app) === "Show another way" && buttons(app) === "Teach Me / Submit Answer");

    // On to the next stage, and to the end.
    await app.press(submit());
    await answered(app);
    await settled();
    await wait(1600);
    app.button("Next Stage").focus();
    app.button("Next Stage").click();
    await wait(60);
    check(`"Next Stage" opens it, with the focus in its field: ${app.current()}`, app.current() === "Enhancements" && app.focused() === app.field());
  });
};

/** The last stage has the way out of the question, in every state, and an answer that is empty never goes out. */
const ending: Scenario = async ({ check }) => {
  let fails = false;
  const app = await inApp(WIDE, "attempt=9", (own) => ({
    finish_question: (ask) => {
      if (fails) throw "The disk is full.";
      return own.finish_question(ask);
    },
  }));
  await during(check, app, async () => {
    await openEmpty(app);
    await canAsk(app);
    for (const [stage, words] of [["System Design", FIRST], ["Any Questions?", WRITE_FIRST]] as const) {
      await app.stage(stage);
      await app.press(app.button("Submit Answer"));
      await wait(60);
      check(`${stage}, empty: "${why(app)}"`, why(app) === words && sent(app) === 0 && !coming(app));
    }
    check(`the last stage has three buttons: ${buttons(app)}`, buttons(app) === "Solve This Stage / Submit Answer / Finish Question");
    await change(app, "Nothing more");
    await app.press(app.button("Submit Answer"));
    await answered(app);
    await wait(500);
    check(`submitted it has no next stage: ${buttons(app)}`, buttons(app) === "Teach Me / Finish Question");
    // A press that comes at once would be one for "Submit Answer".
    await wait(1600);
    fails = true;
    await app.press(app.button("Finish Question"));
    await until("line", () => app.line() !== "");
    check(`one that cannot be kept is not finished: "${app.line()}", ${buttons(app)}`, app.line().includes("The disk is full.") && buttons(app) === "Teach Me / Finish Question");
    fails = false;
    app.button("Finish Question").focus();
    app.button("Finish Question").click();
    await until("result", () => buttons(app).includes("See Result"));
    check(`"Finish Question" is kept, and the panel shows: ${app.focused()?.className}`, app.focused()?.matches(".finished") === true);
    await app.press(app.button("Close", ".finished"));
    check(`from there the focus is back on ${app.focused()?.textContent}`, app.focused()?.textContent === "See Result");
    await change(app, ", or one thing");
    await wait(400);
    check(`a finished question can still be changed and submitted: ${buttons(app)}`, buttons(app) === "Teach Me / Submit Answer / See Result");
    const count = sent(app);
    await app.press(app.button("Submit Answer"));
    await answered(app);
    check("and that goes out", sent(app) === count + 1);
    await app.start();
    await app.open("Chat system");
    await until("buttons", () => buttons(app) !== "");
    check(`after a new start it is still finished: ${buttons(app)}`, buttons(app).endsWith("See Result"));
  });
};

export const SOLVING: Readonly<Record<string, Scenario>> = { solve: inTurn(guessed, applied, refused, blocked, plain, odd, shared, unsaved, kept, moved, typing), solveempty: inTurn(empty, once, room), solvepart: parts, solveagain: ways, solvestates: states, solveend: ending };
