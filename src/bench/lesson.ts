// The lesson screen, with the sample lesson in a frame of its own: a frame can be as large as any window.
import { STAGES } from "../challenge/stages.ts";
import { hardsOf } from "../lesson/lesson.ts";
import { LATER, run, type How } from "../lesson/twoAtOnce.ts";
import { until } from "./challenge.ts";
import { wait } from "./hand.ts";
import { SAMPLE } from "./sampleLesson.ts";
import type { Scenario } from "./scenarios.ts";

type Check = Parameters<Scenario>[0]["check"];
type Page = Window & typeof globalThis;
const HARD = hardsOf(SAMPLE)[0]!;
/** The chapters with the first steps, with the hard parts, and with the end. */
const [DESIGN, DIVES, END] = [6, 8, 9];
const PLACES = SAMPLE.chapters.flatMap((parts, chapter) => parts.map((part, at) => ({ part, chapter, at })));

async function inLesson(size: { width: number; height: number }, ask = "") {
  localStorage.removeItem("bob.lesson");
  const frame = document.createElement("iframe");
  frame.style.cssText = `position: fixed; inset: 0 auto auto 0; z-index: 30; border: 0; width: ${size.width}px; height: ${size.height}px`;
  document.body.append(frame);
  const page = frame.contentWindow as Page;
  const errors: string[] = [];
  const find = (selector: string) => page.document.querySelector<HTMLElement>(selector);
  const all = (selector: string) => [...page.document.querySelectorAll<HTMLElement>(selector)];
  /** A new start of the page: what is kept on the device stays. */
  const start = async () => {
    const mark = `start=${Date.now()}`;
    frame.src = `bench.html?show=lesson&raf=timer${ask}&${mark}`;
    await until("new page", () => page.location.search.endsWith(mark) && page.document.body);
    for (const kind of ["error", "warn"] as const) page.console[kind] = (...words: unknown[]) => void errors.push(words.map(String).join(" ").slice(0, 300));
    page.addEventListener("error", (e) => errors.push(e.message));
    await until("lesson", () => find(".lesson h2"));
  };
  await start();
  const button = (words: string, inside = "") => {
    const found = all(`${inside} button`).find((each) => each.textContent?.trim() === words || each.getAttribute("aria-label") === words);
    if (!found) throw new Error(`There is no "${words}", only ${all("button").map((each) => each.textContent).join(", ")}.`);
    return found;
  };
  const press = async (words: string, inside = "") => {
    button(words, inside).click();
    await wait(60);
  };
  const key = async (name: string, on: Element = page.document.activeElement ?? page.document.body) => {
    on.dispatchEvent(new page.KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
    await wait(60);
  };
  const type = (words: string) => {
    find(".your-turn textarea")!.focus();
    page.document.execCommand("insertText", false, words);
  };
  const text = () => page.document.querySelector(".told")!.textContent ?? "";
  const has = (selector: string, words: string) => all(selector).some((each) => each.textContent?.includes(words));
  /** The name of the first piece on the drawing: it is there once the drawing is. */
  const drawn = () => until("drawing", () => find(".sheet svg"));
  const chapter = (n: number) => press(`Chapter ${n}, ${STAGES[n - 1]}`);
  return { page, errors, find, all, start, button, press, key, type, text, has, drawn, chapter, end: () => frame.remove() };
}
type InLesson = Awaited<ReturnType<typeof inLesson>>;

/** What the title of a place must be. */
const titleOf = ({ part }: (typeof PLACES)[number]): string => {
  switch (part.is) {
    case "words": return part.title;
    case "step": return part.step.title;
    case "hard": return part.hard.title;
    case "sum": return "A sum";
    case "card": return "A choice to make";
    case "calls": return "The calls";
    case "flow": return part.title;
    case "needs": return "What it has to do";
    case "levels": return "What each would say";
    case "practice": return "Now you";
  }
};

const through: Scenario = async ({ check }) => {
  const at = await inLesson({ width: 1320, height: 840 });
  const titles: string[] = [];
  const title = () => at.find(".told h2")!.textContent!.trim();
  for (const _ of PLACES) {
    titles.push(title());
    await at.key("ArrowRight");
  }
  const wanted = PLACES.map(titleOf);
  const off = wanted.findIndex((each, n) => titles[n] !== each);
  check(`the right arrow goes through all ${wanted.length} parts${off < 0 ? "" : `: part ${off + 1} is "${titles[off]}", not "${wanted[off]}"`}`, off < 0);
  check("and stops at the last", title() === wanted.at(-1) && (at.button("Next") as HTMLButtonElement).disabled);
  check("there the question can be started", at.has(".told button", "Start this question"));
  await at.press("Start this question");
  check("why it could not be started is said", at.has("[role=alert]", "The bench starts nothing."));
  for (const back of wanted.slice(0, -1).reverse()) {
    await at.press("Before");
    if (title() !== back) check(`"Before" comes to "${back}", and not "${title()}"`, false);
  }
  check('"Before" goes all the way back', title() === wanted[0]);

  const flow = PLACES.find(({ part }) => part.is === "flow")!;
  const { path } = flow.part as Extract<typeof flow.part, { is: "flow" }>;
  await at.chapter(flow.chapter + 1);
  const groundOf = (inside: string) => at.page.getComputedStyle(at.page.document.querySelector(inside)!).backgroundColor;
  check(`the page keeps its look, and the drawing is on white: ${groundOf(".lesson")}, ${groundOf(".shown")}`, groundOf(".lesson") === "rgb(22, 22, 24)" && groundOf(".shown") === "rgb(255, 255, 255)");
  await at.drawn();
  const numbers = at.all(".number").flatMap((each) => each.textContent!.split(", ")).map(Number);
  check(`a flow has its drawing, with each step of it on an arrow: ${numbers.join()}`, path.every((_, n) => numbers.includes(n + 1)) && numbers.length === path.length);
  check("and in words, in their order", at.all(".path li").map((each) => each.textContent).join("|") === path.map(({ says }) => says).join("|"));
  await at.press("Next");
  await at.drawn();
  const still = at.all(".number").flatMap((each) => each.textContent!.split(", ")).map(Number);
  check(`the words after it keep its drawing and its numbers in view: ${still.join()}`, title() !== titleOf(flow) && still.join() === numbers.join());

  await at.chapter(DESIGN);
  await at.drawn();
  const { grows } = (PLACES.find(({ part }) => part.is === "step")!.part as { step: { grows: { add?: { name: string }[] } } }).step;
  check("the drawing shows, with what is new in it", at.all(".around[data-new]").length === (grows.add?.length ?? 0));
  check("in the letters of a drawn board", [...at.page.document.fonts].some(({ family, status }) => family.includes("Comic Shanns") && status === "loaded"));
  const masks = at.all(".sheet svg [mask]").map((each) => /^url\(#([^\s)]+)\)$/.exec(each.getAttribute("mask")!)?.[1]);
  check("and no arrow goes through its words", masks.length > 0 && masks.every((id) => id && at.page.document.getElementById(id)));
  check("and is there in words", grows.add!.every(({ name }) => at.has(".picture ul", name)));
  await at.start();
  check("the place is the same after a new start", title() === wanted[PLACES.findIndex(({ chapter }) => chapter === DESIGN - 1)]);

  const later = PLACES.find(({ part }) => part.is === "step" && part.step.grows.add?.some((piece) => piece.later));
  if (later) {
    await at.chapter(later.chapter + 1);
    for (let n = 0; n < later.at; n++) await at.press("Next");
    await at.drawn();
    (await until("later mark", () => at.find(".later"))).click();
    await wait(60);
    check("a mark for later says what settles it, and where", at.has(".under", `chapter ${DIVES}, "${HARD.title}"`));
  }
  await at.press("Begin again");
  await at.press("Click again to forget all");
  check('"Begin again" is the beginning', title() === wanted[0]);
  check(`no error: ${at.errors.join(" / ")}`, at.errors.length === 0);
  at.end();
};

const overlap = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;

/** Whether all on the screen can be read, and nothing lies over anything else. */
async function fits(check: Check, at: InLesson, name: string): Promise<void> {
  const { documentElement: whole } = at.page.document;
  const told = at.find(".told")!;
  if (whole.scrollWidth > whole.clientWidth || told.scrollWidth > told.clientWidth + 1) check(`"${name}" is not wider than its place`, false);
  if (!at.find(".picture")) return;
  await at.drawn();
  await wait(80);
  const frame = at.find(".frame")!;
  if (frame.scrollWidth > frame.clientWidth || frame.scrollHeight > frame.clientHeight) check(`the drawing of "${name}" is there whole when it comes up: ${frame.scrollWidth} by ${frame.scrollHeight} in ${frame.clientWidth} by ${frame.clientHeight}`, false);
  // In a small window that makes its words small. One press on "Larger" brings them to a size that can be read.
  const isSmall = at.find(".paper")!.offsetWidth < 0.874 * Number(at.find(".sheet svg")!.getAttribute("viewBox")!.split(" ")[2]);
  if (isSmall) await at.press("Larger", ".zoom");
  // Of the names, and of the smaller lines under them.
  const [names, lines] = [true, false].map((isName) => Math.min(...at.all(".sheet svg text").filter((each) => parseFloat(each.getAttribute("font-size")!) >= 16 === isName).map((each) => each.getBoundingClientRect().height)));
  if (!(names! >= 11 && names! < 99 && lines! >= 10.4)) check(`the names in "${name}" are at least 11 high and what is under them 10.4, and not ${names} and ${lines}`, false);
  const written = at.all(".sheet svg text").map((each) => each.getBoundingClientRect());
  const covers = at.all(".picture :is(.tag, .number)").filter((each) => written.some((of) => overlap(each.getBoundingClientRect(), of)));
  if (covers.length > 0) check(`no mark lies over a word in "${name}": ${covers.map((each) => each.textContent).join(", ")}`, false);
  const paper = at.find(".paper")!.getBoundingClientRect();
  const cut = at.all(".picture :is(.tag, .number)").filter((each) => each.getBoundingClientRect().top < paper.top - 14 || each.getBoundingClientRect().bottom > paper.bottom + 14 || each.getBoundingClientRect().left < paper.left - 14 || each.getBoundingClientRect().right > paper.right + 14);
  if (cut.length > 0) check(`no mark is cut off in "${name}": ${cut.map((each) => each.textContent).join(", ")}`, false);
  if (isSmall) await at.press("Fit", ".zoom");
  const [box, words, shown] = [".needs-box", ".told", ".shown"].map((each) => at.find(each)!.getBoundingClientRect());
  if (overlap(box!, words!) || overlap(box!, shown!) || overlap(words!, shown!)) check(`nothing lies over another in "${name}"`, false);
}

const small: Scenario = async ({ check }) => {
  const at = await inLesson({ width: 960, height: 600 });
  for (const { chapter, at: n, part } of PLACES) {
    await at.chapter(chapter + 1);
    for (let k = 0; k < n; k++) await at.press("Next");
    await fits(check, at, titleOf({ chapter, at: n, part }));
  }
  check("all parts fit into the smallest window", true);
  check(`no error: ${at.errors.join(" / ")}`, at.errors.length === 0);
  at.end();
};

/** The real lesson: every part of it, with each way and each press of its hard parts. */
const real = (size: { width: number; height: number }): Scenario => async ({ check }) => {
  const at = await inLesson(size, "&real=ticket-sales");
  const title = () => at.find(".told h2")!.textContent!.trim();
  for (let isEnd = false, drawings = 0; !isEnd; ) {
    await fits(check, at, title());
    if (at.find(".your-turn")) {
      await at.press("Go on without");
      const ways = at.all(".ways-bar button").length;
      for (let n = 0; n < ways; n++, drawings++) {
        at.all(".ways-bar button")[n]!.click();
        await wait(150);
        await fits(check, at, `${title()}: ${at.all(".ways-bar button")[n]!.textContent}`);
      }
      const presses = at.all(".press").length;
      for (let n = 0; n < presses; n++, drawings++) {
        at.all(".press > button")[n]!.click();
        await wait(60);
        at.all(".press")[n]!.querySelector<HTMLElement>(".main")!.click();
        await wait(150);
        await fits(check, at, `${title()}: ${at.all(".press > button")[n]!.textContent}`);
      }
    }
    isEnd = (at.button("Next") as HTMLButtonElement).disabled;
    if (isEnd) check(`all is there to the end: ${drawings} ways and presses, "${title()}"`, drawings === 23 && title() === "Now you");
    else await at.press("Next");
  }
  check("every need is met at the end", at.has(".missing", "") === false);
  check(`no error: ${at.errors.join(" / ")}`, at.errors.length === 0);
  at.end();
};

/** Words that would give the answer away. */
const SECRETS = [...HARD.ways.flatMap(({ name, how, costs }) => [name, how, costs]), HARD.theory, HARD.remember, ...HARD.presses.map(({ button }) => button), HARD.step.why];
const secretsOn = (at: InLesson) => SECRETS.filter((each) => at.page.document.body.textContent!.includes(each) || at.page.document.body.innerHTML.includes(`"${each}"`));

const hard: Scenario = async ({ check }) => {
  const at = await inLesson({ width: 1320, height: 840 });
  await at.chapter(END);
  for (let n = PLACES.filter(({ chapter }) => chapter === END - 1).length; n > 1; n--) await at.press("Next");
  check("the last chapter says which hard part is missing, and none of its ways", at.has(".missing", HARD.title) && !HARD.ways.some(({ how }) => at.text().includes(how)));
  await at.chapter(DIVES);
  check(`before a guess nothing of the answer is on the page: ${secretsOn(at).join(" / ")}`, secretsOn(at).length === 0);
  check("the story and the question are", HARD.story.every((line) => at.text().includes(line)) && at.text().includes(HARD.yourTurn));
  at.type("   ");
  await at.key("Enter");
  check("an empty guess is none", secretsOn(at).length === 0 && (at.button("Show me the ways") as HTMLButtonElement).disabled);
  at.type("Lock the bike");
  await wait(40);
  await at.key("ArrowRight");
  check("an arrow key in the field stays there", at.text().includes(HARD.yourTurn));
  await at.press("Show me the ways");
  check("then all of it is there", secretsOn(at).length === SECRETS.length && at.has(".says", "Lock the bike"));
  const order = [HARD.story[0]!, HARD.yourTurn, "Lock the bike", ...(HARD.sum ? [HARD.sum.title] : []), HARD.ways[0]!.how, HARD.theory, ...HARD.presses.slice(0, 1).map(({ button }) => button), HARD.step.why].map((each) => at.text().indexOf(each));
  check(`in the order of the plan: ${order.join(", ")}`, order.every((place, n) => place >= 0 && (n === 0 || place > order[n - 1]!)));

  const met = () => at.all(".needs-box li[data-met]").length;
  const now = met();
  const svg = await at.drawn();
  const before = svg.outerHTML;
  check("each way has a button with its mark in words", at.all(".ways-bar [data-mark]").map((each) => each.textContent).join() === HARD.ways.map(({ mark }) => ({ weak: "Weak", good: "Good", strong: "Strong" })[mark]).join());
  at.all(".ways-bar button")[HARD.ways.length - 1]!.click();
  await until("other drawing", () => at.find(".sheet svg")?.outerHTML !== before);
  check("the drawing changes in place", true);
  check("a need is met only once a way meets it", met() === now + HARD.step.meets.length);
  const first = HARD.presses[0];
  if (first) {
    await at.press(first.button);
    check("a press asks first", at.has(".press", first.asks) && !first.fails.some((each) => at.text().includes(each)));
    await at.press("Show me");
    check("then says what works and what does not", [...first.works, ...first.fails].every((each) => at.text().includes(each)));
    await until("break", () => at.all(".around[data-breaks]").length === (first.sketch.breaks?.length ?? 0));
    check("and the drawing marks what broke", true);
  }
  await at.start();
  check("after a new start all of it is still there", secretsOn(at).length === SECRETS.length && at.has(".says", "Lock the bike"));
  await at.press("Begin again");
  await at.press("Click again to forget all");
  await at.chapter(DIVES);
  check('"Begin again" hides it', secretsOn(at).length === 0);
  await at.press("Go on without");
  check("without a guess it shows too, and nothing is said of one", secretsOn(at).length === SECRETS.length && !at.has(".says h3", "You said"));
  await at.chapter(END);
  for (let n = PLACES.filter(({ chapter }) => chapter === END - 1).length; n > 1; n--) await at.press("Next");
  check("the last chapter has the strong way beside it, and what to say", at.has(".beside", "without a guess") && !at.find(".missing"));
  check(`no error: ${at.errors.join(" / ")}`, at.errors.length === 0);
  at.end();
};

/** What the page tells of a run, as `run` has it. */
const tells = (at: InLesson, later: number, how: How): boolean => {
  const { events, owners } = run(later, how);
  const lines = at.all(".events li").map((each) => each.textContent!);
  return lines.length === events.length && events.every(({ at: when, who, says }, n) => lines[n]!.startsWith(String(when)) && lines[n]!.includes(who) && lines[n]!.endsWith(says)) && at.has(".outcome", `${owners.length === 2 ? "Two are" : "One is"} told yes`);
};

const atOnce: Scenario = async ({ check }) => {
  const at = await inLesson({ width: 1320, height: 840 });
  await at.chapter(DIVES);
  await at.press("Go on without");
  for (const later of LATER) {
    await at.press(String(later), ".model");
    check(`${later}: "Run" waits for a guess`, (at.button("Run") as HTMLButtonElement).disabled);
    await at.press("Two", ".model");
    await at.press(later === LATER[0] ? "Run" : "Next moment", ".model");
    if (later === LATER[0]) await until("end of the run", () => at.has(".outcome", "told yes"));
    else for (let n = 0; n < 12 && !at.has(".outcome", "told yes"); n++) await at.press("Next moment", ".model");
    const { owners } = run(later, "two-steps");
    check(`${later}: the page says what the model says`, tells(at, later, "two-steps"));
    check(`${later}: and whether the learner was right`, at.has(".outcome", owners.length === 2 ? "You were right." : "Not what you said."));
    await at.press("The same with one write", ".model");
    if (later !== LATER[0]) {
      // It runs by itself: the next moments bring it to its end sooner.
      for (let n = 0; n < 12 && !at.has(".outcome", "told yes"); n++) await at.press("Next moment", ".model");
    } else await until("end of the run", () => at.has(".outcome", "told yes"));
    check(`${later}: with one write there is one owner`, tells(at, later, "one-step"));
  }
  check(`no error: ${at.errors.join(" / ")}`, at.errors.length === 0);
  at.end();
};

const still: Scenario = async ({ check }) => {
  const at = await inLesson({ width: 1320, height: 840 }, "&still=1");
  await at.chapter(DIVES);
  await at.press("Go on without");
  check('there is only "Next moment"', !at.has(".model button", "Run") && at.has(".model button", "Next moment"));
  await at.press("One", ".model");
  await at.press("Next moment", ".model");
  const lines = at.all(".events li").length;
  await wait(400);
  check("nothing goes on by itself", at.all(".events li").length === lines);
  for (let n = 0; n < 12 && !at.has(".outcome", "told yes"); n++) await at.press("Next moment", ".model");
  check("moment by moment it comes to the same end", tells(at, 20, "two-steps"));
  await at.press("The same with one write", ".model");
  for (let n = 0; n < 12 && !at.has(".outcome", "told yes"); n++) await at.press("Next moment", ".model");
  check("with one write too", tells(at, 20, "one-step"));
  check(`no error: ${at.errors.join(" / ")}`, at.errors.length === 0);
  at.end();
};

/** What the learner typed is not lost, and the drawing can be reached without a mouse. */
const typed: Scenario = async ({ check }) => {
  const at = await inLesson({ width: 960, height: 600 });
  const title = () => at.find(".told h2")!.textContent;
  await at.chapter(DIVES);
  at.type("half a thought");
  await wait(60);
  await at.press("Next");
  await at.press("Before");
  const field = () => at.find(".your-turn textarea") as HTMLTextAreaElement | null;
  check(`a half typed answer is still there: "${field()?.value}"`, field()?.value === "half a thought");
  await at.press("Show me the ways");
  await at.press("Begin again");
  await at.chapter(DIVES);
  check("one press of \"Begin again\" forgets no guess", at.text().includes("half a thought") && !field());
  await at.press("Click again to forget all");
  await at.chapter(DIVES);
  check("the second does", !at.text().includes("half a thought") && field() !== null);
  await at.press("Go on without");
  await at.drawn();
  const frame = at.find(".frame")!;
  check(`Tab comes to the drawing, and it has a name: ${frame.getAttribute("aria-label")}`, frame.tabIndex === 0 && !!frame.getAttribute("aria-label"));
  const before = title();
  frame.firstElementChild!.setAttribute("style", "width: 2000px; height: 300px");
  await wait(60);
  await at.key("ArrowRight", frame);
  check("in a drawing wider than its place the arrow keys do not turn the page", title() === before);
  for (const each of [frame.firstElementChild!, frame.firstElementChild!.firstElementChild!]) each.setAttribute("style", "width: 100px; height: 100px");
  await wait(60);
  await at.key("ArrowRight", frame);
  check("in one that fits they do", title() !== before);
  check(`no error: ${at.errors.join(" / ")}`, at.errors.length === 0);
  at.end();
};

export const LESSON = { typed, lesson: through, small, hard, atonce: atOnce, still, tickets: real({ width: 1320, height: 840 }), ticketssmall: real({ width: 960, height: 600 }) };
