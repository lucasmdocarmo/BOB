// "Explain" on what Claude proposes, and the soft light on the parts that the answer names. Tried in the whole app, as in challenge.ts.
import { during, inApp, inTurn, until, type App } from "./challenge.ts";
import { WIDE, answered, canAsk, coming, isOff, last, notice, said, sent } from "./finish.ts";
import { wait } from "./hand.ts";
import type { Bench, Scenario } from "./scenarios.ts";

const EXPLAIN = "Explain what you proposed, and why.";
const cards = (app: App) => app.all(".chat .proposed");
const card = (app: App) => cards(app).at(-1)!;
const names = (on: HTMLElement) => [...on.querySelectorAll("button")].map((each) => each.textContent).join();
const pressOn = async (app: App, words: string, on = card(app)) => app.press([...on.querySelectorAll("button")].find((each) => each.textContent === words)!);
const marks = (app: App) => app.all(".layer > .step-mark").filter((mark) => !mark.hidden);
/** The elements that are lit on the canvas, and what the chat says of them. */
const glows = (app: App) => app.all(".layer > .glow [data-lights]").map((each) => (each as HTMLElement).dataset.lights).join();
const says = (app: App) => app.all(".chat .lit-parts > span").map((each) => each.textContent).join(" and ");
const scene = (b: Bench) => JSON.stringify(b.editor.getSceneElementsIncludingDeleted());
const place = (b: Bench) => {
  const { scrollX, scrollY, zoom } = b.editor.getAppState();
  return [scrollX, scrollY, zoom.value].join();
};
const isDark = (app: App) => glows(app) === "" && says(app) === "";
const LIT = "Lit: Service, Links, reads";
const ALL = "p-body,q-body,a";

/** The app at a stage with the solution of the bench on its card. */
async function solved(app: App, stage: string): Promise<Bench> {
  const b = await app.open("News feed");
  await canAsk(app);
  await app.stage(stage);
  await app.press(app.button("Solve This Stage"));
  await app.press(app.button("Show me the Answer", ".guess"));
  await answered(app);
  await b.hand.quiet(100);
  return b;
}

const once: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=6");
  await during(check, app, async () => {
    const b = await solved(app, "System Design");
    check(`Explain stands beside Apply, and the marks came by themselves: ${names(card(app))}, ${marks(app).length} marks`, names(card(app)) === "Explain,Apply,Discard" && marks(app).length === 4);
    const [was, saves, at, asked] = [scene(b), app.asked.filter((name) => name === "save_board").length, place(b), sent(app)];
    const { MouseEvent } = app.page();
    const button = [...card(app).querySelectorAll("button")][0]!;
    for (const detail of [1, 2]) button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail }));
    await until("answer", () => coming(app));
    await pressOn(app, "Explain", cards(app)[0]);
    check(`a press while it comes asks nothing, and says why: ${sent(app) - asked}, "${notice(app)}"`, sent(app) - asked === 1 && notice(app).startsWith("Claude is still answering."));
    check(`the question goes out about the open stage: "${last(app).text}", ${JSON.stringify(last(app).about)}`, last(app).text === EXPLAIN && last(app).about?.stage === 6 && last(app).about?.aim === "ask");
    await until("first light", () => glows(app) !== "");
    check(`the parts are lit as the answer names them: ${glows(app)}, "${says(app)}"`, ALL.startsWith(glows(app)) && coming(app) !== null && says(app).startsWith("Lit: Service"));
    await answered(app);
    check(`then all of them, with a line that says which: ${glows(app)}, "${says(app)}"`, glows(app) === ALL && says(app) === LIT);
    check(`the marks are still there, and nothing was applied or discarded: ${marks(app).length}, ${names(cards(app)[0]!)}`, marks(app).length === 4 && names(cards(app)[0]!) === "Explain,Apply,Discard" && !app.asked.includes("settle_proposal"));
    await b.hand.quiet(700);
    check(`no element, no version, nothing to save, and the board has not moved: ${place(b)}`, scene(b) === was && app.asked.filter((name) => name === "save_board").length === saves && place(b) === at);
    check("nothing of the light moves", app.page().document.getAnimations().every((each) => !(each.effect as KeyframeEffect | null)?.target?.closest(".glow")));

    // It goes along with the drawing, and is only a light: a press goes through it.
    const spot = () => app.find(".glow [data-lights=p-body]")!.getBoundingClientRect();
    const before = spot().left;
    b.editor.updateScene({ appState: { scrollX: b.editor.getAppState().scrollX + 50 } });
    await b.hand.quiet(100);
    check(`it goes along with the board: ${Math.round(spot().left - before)}`, Math.abs(spot().left - before - 50 * b.editor.getAppState().zoom.value) < 1.5);

    // The second press goes to the answer that is there.
    app.find(".talk")!.scrollTop = 0;
    const { width, height, scrollX, scrollY, zoom } = b.editor.getAppState();
    await b.hand.click([width / 2 / zoom.value - scrollX, (0.8 * height) / zoom.value - scrollY]);
    await wait(60);
    check(`a press on the canvas ends it: "${says(app)}"`, isDark(app));
    await pressOn(app, "Explain", cards(app)[0]);
    const answer = said(app).at(-1)!.getBoundingClientRect();
    const talk = app.find(".talk")!.getBoundingClientRect();
    check(`a second press asks nothing, goes to the explanation and lights it again: ${sent(app) - asked}, ${Math.round(answer.top - talk.top)}, ${glows(app)}`, sent(app) - asked === 1 && answer.top < talk.bottom - 40 && glows(app) === ALL && says(app) === LIT);
    await app.press(app.button("Clear", ".lit-parts"));
    check(`Clear ends it, and the focus goes to the box, not to the drawing: "${says(app)}", ${app.focused()?.tagName} ${app.focused()?.getAttribute("aria-label")}`, isDark(app) && app.focused()?.getAttribute("aria-label") === "Your question");

    // With the panel it goes and comes, like the marks.
    await pressOn(app, "Explain", cards(app)[0]);
    await app.press(app.button("Chat", ".bar"));
    check("without the chat nobody reads it", glows(app) === "" && b.bob.view().glow.length === 0);
    await app.press(app.button("Chat", ".bar"));
    check(`with it the light is back: ${glows(app)}`, glows(app) === ALL);
    await app.stage("Enhancements");
    check("another stage ends it", isDark(app));
    await pressOn(app, "Explain", cards(app)[0]);
    check(`going back to it asks nothing and leaves the stage: ${app.current()}`, sent(app) - asked === 1 && app.current() === "Enhancements" && glows(app) === ALL);

    // What was erased is no longer spoken of.
    const live = b.editor.getSceneElementsIncludingDeleted();
    b.editor.updateScene({ elements: live.map((e) => (e.id === "q-body" ? { ...e, isDeleted: true, version: e.version + 1, versionNonce: e.versionNonce + 1 } : e)) as never });
    await b.hand.quiet(400);
    check(`a part that is erased is neither lit nor named: ${glows(app)}, "${says(app)}"`, !glows(app).includes("q-body") && !says(app).includes("Links"));
    // Another drawing is another question, and it is about the stage of the card.
    await pressOn(app, "Explain", cards(app)[0]);
    await until("request", () => sent(app) - asked === 2);
    check(`for another drawing it is asked again, about the stage of the card: ${last(app).about?.stage}, ${app.current()}`, last(app).about?.stage === 6 && app.current() === "System Design");
    await answered(app);
    check(`and lights what it names: "${says(app)}"`, says(app).startsWith("Lit: Service"));
    await app.press(app.find('.chat textarea[aria-label="Your question"]')!);
    await app.type("Is it large?");
    app.key("Enter");
    await until("answer", () => coming(app));
    check("the next question ends it", isDark(app));
    await answered(app);
    check(`and its answer, which is no explanation, lights nothing, while the marks stay: ${marks(app).length}`, isDark(app) && marks(app).length > 0);
  });
};

const applied: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=6");
  await during(check, app, async () => {
    const b = await solved(app, "System Design");
    await pressOn(app, "Explain");
    await until("answer", () => coming(app));
    await answered(app);
    await pressOn(app, "Apply", cards(app)[0]);
    await b.hand.quiet(100);
    check(`on the applied card it stands beside Teach Me: ${names(cards(app)[0]!)}`, names(cards(app)[0]!).startsWith("Explain,Teach Me"));
    const asked = sent(app);
    await pressOn(app, "Explain", cards(app)[0]);
    await until("request", () => sent(app) - asked === 1);
    await answered(app);
    check(`it is on the board since, so that is asked: ${sent(app) - asked}, "${says(app)}"`, says(app).startsWith("Lit: "));
    await pressOn(app, "Teach Me", cards(app)[0]);
    await until("step", () => app.find(".teach h3"));
    check("a step that is taught has the board for itself", b.bob.view().spot !== null && glows(app) === "");
    await app.press(app.button("Close", ".teach"));

    // The next proposal takes it over.
    await app.press(app.button("Show another way", ".way"));
    await until("answer", () => coming(app));
    await answered(app);
    await b.hand.quiet(100);
    check(`only the newest one has it: ${cards(app).map(names).join(" / ")}`, !names(cards(app)[0]!).includes("Explain") && names(card(app)) === "Explain,Apply,Discard");
    await app.press(app.button("Teach Me", ".stage-buttons"));
    await until("step", () => app.find(".teach h3"));
    check(`nor do marks lie over a step: ${marks(app).length}`, marks(app).length === 0);
    await app.press(app.button("Close", ".teach"));
    check(`and they are back after it: ${marks(app).length}`, marks(app).length > 0);
    await pressOn(app, "Discard");
    check(`with that one discarded there is nothing to explain: ${cards(app).map(names).join(" / ")}`, !cards(app).some((each) => names(each).includes("Explain")));
  });
};

/** A board of the learner's own has no stage, and no buttons under a document. */
const own: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "");
  await during(check, app, async () => {
    const title = app.all(".row .open").map((each) => each.textContent).find((each) => each === "URL shortener") ?? "";
    const b = await app.open(title);
    await canAsk(app);
    const ask = async (text: string) => {
      await app.press(app.find('.chat textarea[aria-label="Your question"]')!);
      await app.type(text);
      app.key("Enter");
      await until("answer", () => coming(app));
      await answered(app);
      await b.hand.quiet(100);
    };
    await ask("What would you change?");
    check(`Explain stands on it: ${names(card(app))}`, names(card(app)) === "Explain,Apply,Discard" && marks(app).length > 0);
    const asked = sent(app);
    await pressOn(app, "Explain");
    await until("answer", () => coming(app));
    await answered(app);
    check(`it is asked about the board: ${JSON.stringify(last(app).about)}, "${says(app)}"`, sent(app) - asked === 1 && last(app).about === null && last(app).text === EXPLAIN && says(app).startsWith("Lit: ") && glows(app) !== "");
    await pressOn(app, "Explain", cards(app)[0]);
    check(`and once: ${sent(app) - asked}`, sent(app) - asked === 1);
    await ask("Change it once more.");
    check(`the older card has none, and a way to its marks: ${cards(app).map(names).join(" / ")}`, cards(app).map(names).join(" / ") === "Show these changes,Discard / Explain,Apply,Discard");
    await pressOn(app, "Show these changes", cards(app)[0]);
    check(`one is marked at a time: ${cards(app).map(names).join(" / ")}`, cards(app).map(names).join(" / ") === "Apply,Discard / Explain,Show these changes,Discard" && !isOff(app.button("Apply")));
  });
};

/** For pictures: a card with its marks, and an explanation that lights the board. `?light`, `?drawn`, `?colour`, `?applied`, `?own`, `?shown`, `?size=`. */
const picture: Scenario = async ({ check }) => {
  const of = new URLSearchParams(location.search);
  const [width = 1512, height = 860] = (of.get("size") ?? "").split("x").filter(Boolean).map(Number);
  const isOwn = of.has("own");
  const app = await inApp({ width, height }, isOwn ? "" : "attempt=6");
  // In a narrow window the chat is hidden until the learner asks for it.
  if (of.has("shown")) {
    localStorage.setItem("bob.chat", "shown");
    await app.start();
  }
  let b: Bench;
  if (isOwn) {
    b = await app.open("URL shortener");
    await canAsk(app);
    if (app.find(".palette")) await app.press(app.button("Hide pieces"));
    await app.press(app.find('.chat textarea[aria-label="Your question"]')!);
    await app.type("What would you change?");
    app.key("Enter");
    await until("answer", () => coming(app));
    await answered(app);
  } else b = await solved(app, "System Design");
  if (of.has("light")) await app.press(app.button("Light board", ".bar"));
  if (of.has("drawn")) b.bob.show("drawn");
  if (of.has("colour")) b.bob.colourByKind();
  await b.hand.quiet(200);
  if (of.has("applied")) await pressOn(app, "Apply");
  await b.hand.quiet(200);
  await pressOn(app, "Explain");
  await until("answer", () => coming(app));
  await answered(app);
  await b.hand.quiet(Number(of.get("after") ?? 600));
  check(`it is lit: ${glows(app)}, "${says(app)}"`, glows(app) !== "");
};

/** A step of "Teach Me" hides the marks of a proposal. Apply on its card then brings them back, and applies them with the next press. */
const underTeach: Scenario = async ({ check }) => {
  const app = await inApp(WIDE, "attempt=6");
  await during(check, app, async () => {
    const b = await solved(app, "System Design");
    await pressOn(app, "Apply");
    await b.hand.quiet(300);
    await app.press(await until("other way", () => app.all("button").find((each) => each.textContent === "Show another way")));
    await until("answer", () => coming(app));
    await answered(app);
    await b.hand.quiet(300);
    const all = marks(app).length;
    await app.press(await until("button", () => app.all(".stage-buttons .btn").find((each) => each.textContent === "Teach Me")));
    await until("step", () => app.find(".teach h3"));
    await b.hand.quiet(300);
    const was = scene(b);
    check(`the step is lit, and the marks are away: ${marks(app).length}`, all > 0 && app.find(".along") !== null && marks(app).length === 0);
    await pressOn(app, "Apply");
    await b.hand.quiet(300);
    const words = b.editor.getAppState().toast?.message ?? "";
    check(`Apply brings them, says so, and changes nothing: ${marks(app).length}, "${words}", ${names(card(app))}`, marks(app).length === all && app.find(".along") === null && /Apply again/.test(words) && scene(b) === was && names(card(app)) === "Explain,Apply,Discard" && app.find(".teach h3") !== null);
    await app.press(app.button("Next", ".teach"));
    await b.hand.quiet(300);
    check(`the next step has its light: ${marks(app).length}`, app.find(".along") !== null && marks(app).length === 0);
    await pressOn(app, "Apply");
    await pressOn(app, "Apply");
    await b.hand.quiet(300);
    check(`and the second press applies: ${names(card(app))}`, scene(b) !== was && !names(card(app)).includes("Apply"));
  });
};

export const EXPLAINING: Readonly<Record<string, Scenario>> = { explainteach: underTeach, explain: inTurn(once, applied, own), "explain picture": picture };
