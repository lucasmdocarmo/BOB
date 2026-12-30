// Home: the questions of system design, which are started, gone on with and started again, and the box in which Claude is asked
// for one more. Tried in the whole app, in a frame, as in challenge.ts.
import type { ChallengeSummary } from "../api/types.ts";
import { during, inApp, until, type App } from "./challenge.ts";
import { wait } from "./hand.ts";
import type { Scenario } from "./scenarios.ts";

const WRITING = "Claude is writing your challenge. This can take a minute.";
const READY = "Your challenge is ready.";
const SIZE = { width: 1320, height: 840 };

type Spot = readonly [number, number];

/** Home as it shows in the app: its rows, the box and what stands under it. */
function homeOf(app: App) {
  const row = (title: string) => app.all(".challenges .row").find((each) => each.querySelector(".title")?.textContent === title);
  /** The button of a row by its first words. After them it has the question's title, for a screen reader. */
  const inRow = (title: string, words: string) => {
    const found = [...(row(title)?.querySelectorAll<HTMLButtonElement>("button") ?? [])].find((each) => seen(each) === words);
    if (!found) throw new Error(`"${title}" has no "${words}", only ${offers(title)}.`);
    return found;
  };
  /** The words of an element that show. */
  const seen = (of: Element) => {
    const copy = of.cloneNode(true) as Element;
    for (const each of copy.querySelectorAll(".unseen")) each.remove();
    return copy.textContent!.trim();
  };
  const offers = (title: string) => [...(row(title)?.querySelectorAll("button") ?? [])].map(seen).join();
  const under = () => app.find(".own-question")!;
  const words = (inside: string) => under().querySelector(inside)?.textContent ?? "";
  const boardRow = (title: string, nth = 0) => app.all(".boards .row").filter((each) => each.querySelector(".open")?.textContent === title)[nth];
  return {
    row,
    inRow,
    offers,
    seen,
    titles: () => app.all(".challenges .row .title").map((each) => each.textContent),
    /** What the row says of a board: whether it is an attempt, and at what. */
    says: (title: string, nth?: number) => boardRow(title, nth)?.querySelector(".attempt")?.textContent ?? "",
    board: (title: string, nth?: number) => boardRow(title, nth)!,
    box: () => under().querySelector("textarea") as HTMLTextAreaElement,
    write: () => [...under().querySelectorAll("button")].find((each) => each.textContent === "Write it"),
    stop: () => [...under().querySelectorAll("button")].find((each) => each.textContent === "Stop"),
    status: () => words("[role=status].doing"),
    why: () => words("[role=alert]"),
    under,
    /** Presses whatever lies at a place of the window, as a hand does that does not look: the pointer stays where it is. */
    async pressAt([x, y]: Spot) {
      const page = app.page();
      const on = page.document.elementFromPoint(x, y)?.closest<HTMLElement>("button");
      const at = { clientX: x, clientY: y, bubbles: true, cancelable: true, composed: true, view: page, detail: 1 };
      // WebKit tells of a move after a change of the page too, at the same place.
      (on ?? page.document.body).dispatchEvent(new page.PointerEvent("pointermove", { ...at, pointerId: 1, isPrimary: true, pointerType: "mouse" }));
      on?.dispatchEvent(new page.PointerEvent("pointerdown", { ...at, pointerId: 1, isPrimary: true, pointerType: "mouse", buttons: 1 }));
      if (on) (page.document.activeElement as HTMLElement | null)?.blur();
      on?.dispatchEvent(new page.MouseEvent("click", at));
      await wait(300);
    },
    middle: (on: HTMLElement): Spot => {
      const { x, y, width, height } = on.getBoundingClientRect();
      return [x + width / 2, y + height / 2];
    },
    /** Moves the pointer there, and presses nothing. */
    pointAt([x, y]: Spot) {
      const page = app.page();
      page.document.elementFromPoint(x, y)?.dispatchEvent(new page.PointerEvent("pointermove", { clientX: x, clientY: y, bubbles: true, pointerId: 1, isPrimary: true, pointerType: "mouse" }));
    },
    /** Whether BOB shows that it holds back a press of the pointer there. */
    isHeld: ([x, y]: Spot) => app.page().document.elementFromPoint(x, y)?.closest("button")?.closest("[data-held]") != null,
    /** The question whose row lies at a place of the window. */
    rowAt: ([x, y]: Spot) => app.page().document.elementFromPoint(x, y)?.closest(".row")?.querySelector(".title")?.textContent ?? "",
    /** What lies at a place of the window: the words of a button, or nothing. */
    lying: ([x, y]: Spot) => {
      const on = app.page().document.elementFromPoint(x, y)?.closest("button");
      return on ? seen(on) : "";
    },
    /** Types what the learner wants into the empty box, letter by letter. */
    async wish(text: string) {
      await app.press(under().querySelector("textarea")!);
      app.page().document.execCommand("selectAll");
      app.page().document.execCommand("delete");
      await app.type(text);
    },
    back: async () => {
      await app.press(app.button("Boards"));
      await until("list of questions", () => app.find(".challenges .rows"));
    },
  };
}

const SECOND = "My second try at the train question";

/** The written questions and the learner's own, and the boards that are attempts at them. */
const challenges: Scenario = async ({ check }) => {
  let [refuses, unread] = ["", ""];
  let held: Promise<void> | null = null;
  let takes = 150;
  const app = await inApp(SIZE, "claude=none", (own) => ({
    add_board: async (ask) => {
      await wait(takes);
      return own.add_board(ask);
    },
    start_challenge: async (ask) => {
      await wait(takes);
      if (refuses) throw refuses;
      return own.start_challenge(ask);
    },
    challenges: async (ask) => {
      await held;
      if (unread) throw unread;
      return own.challenges(ask);
    },
    remove_challenge: (ask) => {
      if (refuses) throw refuses;
      return own.remove_challenge(ask);
    },
  }));
  await during(check, app, async () => {
    const home = homeOf(app);
    const heads = app.all("h1, h2").map((each) => each.textContent).join();
    check(`Home has: ${heads}`, heads === "Challenges,My challenges,Your boards");
    check(`four written questions, then the learner's own: ${home.titles().join()}`, home.titles().join() === "Ticket sales,URL shortener,News feed,Chat system,Parking garage");
    const shortener = home.row("URL shortener")!;
    check(`a row has its title, how hard it is, and the first sentence: "${home.seen(shortener)}"`, home.seen(shortener).startsWith("URL shortenerEasyDesign a service that gives a short address for a long one and sends a visitor on."));
    check(`the others: ${["News feed", "Chat system"].map((title) => home.row(title)!.querySelector(".level")?.textContent).join()}`, home.row("News feed")!.textContent!.includes("Medium") && home.row("Chat system")!.textContent!.includes("Hard"));
    check(`each can be started, and only the learner's own removed: ${home.titles().map((title) => home.offers(title!)).join(" / ")}`, home.titles().map((title) => home.offers(title!)).join(" / ") === "Learn,Start / Start / Start / Start / Start,Remove");
    check(`each button names its question for a screen reader: "${home.inRow("Chat system", "Start").textContent}"`, home.inRow("Chat system", "Start").textContent === "Start Chat system");
    check("a board of its own says nothing of a question", home.says("Payments") === "" && home.says("URL shortener") === "");

    // Twice, and "New board" after it, before the first press has an answer.
    const start = home.inRow("News feed", "Start");
    start.click();
    start.click();
    app.button("New board").click();
    await app.canvas();
    const boards = await app.commands.boards(null);
    check(`"Start" twice quickly makes one board: ${boards.map(({ title }) => title).join()}`, boards.length === 3 && boards[0]!.title === "News feed" && app.asked.filter((name) => name === "start_challenge").length === 1 && !app.asked.includes("add_board"));
    check(`and opens it, in its first stage: ${app.current()}`, app.current() === "Requirements" && app.find(".bar .name")?.textContent === "News feed");
    await app.stage("System Design");
    await home.back();
    check(`back on Home it can be gone on with, and started again: "${home.row("News feed")!.querySelector(".stage")?.textContent}", ${home.offers("News feed")}`, home.offers("News feed") === "Continue,Start again" && home.row("News feed")!.querySelector(".stage")?.textContent === "Stage 6");
    check(`the board says what it is: "${home.says("News feed")}"`, home.says("News feed") === "Challenge, stage 6");
    check(`the other questions are as they were: ${home.offers("URL shortener")}`, home.offers("URL shortener") === "Start" && home.offers("Parking garage") === "Start,Remove");

    const again = home.inRow("News feed", "Start again");
    check(`the tooltip says that nothing is lost: "${again.title}"`, /second attempt/.test(again.title) && /first stays in "Your boards"/.test(again.title));
    await app.press(again);
    await app.canvas();
    check(`"Start again" opens a new attempt, without asking: ${app.current()}`, app.current() === "Requirements" && app.find(".document .written") === null);
    await home.back();
    check(`and the first stays: "${home.says("News feed", 0)}" and "${home.says("News feed", 1)}"`, home.says("News feed", 0) === "Challenge, stage 1" && home.says("News feed", 1) === "Challenge, stage 6");
    await app.press(home.inRow("News feed", "Continue"));
    await app.canvas();
    check(`"Continue" opens the one that was worked on last: ${app.current()}`, app.current() === "Requirements");
    await home.back();

    // Another board is opened before the answer: it is what the learner wants to see now.
    takes = 900;
    for (const [what, button] of [["Start again", () => home.inRow("News feed", "Start again")], ["Start", () => home.inRow("URL shortener", "Start")], ["New board", () => app.button("New board")]] as const) {
      const before = app.all(".boards .row").length;
      await app.press(button());
      await app.open("Payments");
      await wait(takes);
      check(`"${what}", and another board before the answer: that one stays open: ${app.find(".bar .name")?.textContent}`, app.find(".bar .name")?.textContent === "Payments");
      await home.back();
      const title = { "Start again": "News feed", Start: "URL shortener", "New board": "Untitled board" }[what];
      check(`and the new one stands in "Your boards" all the same: ${title}`, app.all(".boards .row").length === before + 1 && home.board(title) !== undefined);
      // Away with it, for what comes after this.
      await app.press([...home.board(title).querySelectorAll("button")].find((each) => each.textContent === "Move to Trash")!);
      await until("place in the Trash", () => app.all(".boards .row").length === before);
      await app.commands.empty_trash(null);
    }
    takes = 150;

    // Another name.
    await app.press([...home.board("News feed").querySelectorAll("button")].find((each) => each.textContent === "Rename")!);
    app.page().document.execCommand("insertText", false, "Second try");
    app.key("Enter");
    await until("new name", () => home.board("Second try"));
    check(`a board with another name says which question it is for: "${home.says("Second try")}"`, home.says("Second try") === "Challenge, stage 1: News feed");

    // The Trash takes an attempt away from its question, and gives it back.
    const trash = async (title: string) => {
      await app.press([...home.board(title).querySelectorAll("button")].find((each) => each.textContent === "Move to Trash")!);
      await until("place in the Trash", () => !home.board(title));
      await wait(60);
    };
    await trash("Second try");
    check(`with the last one in the Trash the question goes on with the first: "${home.row("News feed")!.querySelector(".stage")?.textContent}"`, home.row("News feed")!.querySelector(".stage")?.textContent === "Stage 6");
    await trash("News feed");
    check(`with both there, it is as new: ${home.offers("News feed")}`, home.offers("News feed") === "Start");
    await app.press(app.find(".trash button")!);
    await app.press(app.all(".trash button").filter((each) => each.textContent === "Put back")[0]!);
    await wait(60);
    check(`put back, it can be gone on with again: ${home.offers("News feed")}`, home.offers("News feed") === "Continue,Start again");

    // What does not work.
    refuses = "The disk is full.";
    await app.press(home.inRow("Chat system", "Start"));
    await wait(200);
    check(`a question that cannot be started says why, among the questions: "${app.find(".challenges > .error")?.textContent}"`, app.find(".challenges > .error")?.textContent === refuses && app.find(".boards > .error") === null);
    await app.press(home.inRow("Parking garage", "Remove"));
    await app.press(home.inRow("Parking garage", "Click again to remove it"));
    check(`nor removed: "${app.find(".challenges > .error")?.textContent}"`, app.find(".challenges > .error")?.textContent === refuses && home.row("Parking garage") !== undefined);
    refuses = "";
    await app.press(home.inRow("Chat system", "Start"));
    await app.canvas();
    check("the next try works", app.find(".bar .name")?.textContent === "Chat system");
    unread = "The library cannot be read.";
    await app.press(app.button("Boards"));
    await until("board", () => app.find(".boards .rows"));
    check(`questions that cannot be read say so, and the boards are there: "${app.find(".challenges > .error")?.textContent}"`, app.find(".challenges > .error")?.textContent === unread && home.board("Payments") !== undefined && app.isReached(app.button("New board")));
    unread = "";
    await app.press(app.button("New board"));
    await app.canvas();
    let go = () => {};
    held = new Promise((done) => (go = done));
    await app.press(app.button("Boards"));
    await wait(200);
    check("until all is read nothing shows that would have to move", app.isReached(app.button("Settings")) && !app.isReached(app.button("New board")) && app.find(".own-question") === null);
    go();
    held = null;
    await until("list of questions", () => app.find(".challenges .rows"));
    check("the next time they are there", app.find(".challenges > .error") === null && home.titles().length === 5);
  });

  // Many of everything.
  const many = await inApp({ width: 960, height: 600 }, "claude=none", (own) => {
    const one: ChallengeSummary = { id: "", title: "", difficulty: "hard", brief: "Design it. It is large.", own: true, going: null };
    const own10 = Array.from({ length: 10 }, (_, i) => ({ ...one, id: `own-${i}`, title: i === 1 ? "A system with a title of as many letters as a title can have, which is eighty of" : `Own ${i + 1}`, going: i === 2 ? { board_id: "b1", stage: 5, finished: false } : null }));
    return {
      challenges: async (ask) => [...(await own.challenges(ask)).filter((each) => !each.own), ...own10],
      remove_challenge: ({ id }) => {
        own10.splice(own10.findIndex((each) => each.id === id), 1);
        return null;
      },
      boards: async (ask) => {
        const all = await own.boards(ask);
        return Array.from({ length: 30 }, (_, i) => ({ ...all[1]!, id: `x${i}`, title: i === 0 ? `Board ${"with a long name ".repeat(5)}` : i === 3 ? SECOND : `Board ${i + 1}`, attempt: i < 2 || i === 3 ? { title: own10[1]!.title, stage: 6, finished: false } : null }));
      },
    };
  });
  await during(check, many, async () => {
    const home = homeOf(many);
    const page = many.find(".home")!;
    check(`nothing is wider than the window: ${page.scrollWidth} of ${page.clientWidth}`, page.scrollWidth <= page.clientWidth);
    for (const [width, height] of [[1320, 840], [960, 600]] as const) {
      await many.resize(width, height);
      page.scrollTop = 0;
      check(`${width} x ${height}: "Settings" is in reach at once`, many.isReached(many.button("Settings")));
      const head = many.button("New board").getBoundingClientRect();
      many.button("New board").scrollIntoView({ block: "nearest" });
      check(`${width} x ${height}: "New board" stands at ${Math.round(head.top)}, before all thirty boards and within a screen's scrolling`, head.top < 1.5 * height && many.isReached(many.button("New board")) && head.bottom < home.board("Board 3").getBoundingClientRect().top + page.scrollTop);
      page.scrollTop = page.scrollHeight;
      check(`${width} x ${height}: the end can be scrolled to`, many.isReached(many.all(".trash button")[0]));
    }
    page.scrollTop = 0;
    check(`of ten own questions the newest five show: ${home.titles().length - 4}`, home.titles().length === 9);
    const all = many.button("Show all 10");
    await many.press(all);
    check(`and all ten when they are asked for: ${home.titles().length - 4}, "${all.textContent}"`, home.titles().length === 14 && all.textContent === "Show fewer" && all.getAttribute("aria-expanded") === "true");
    await many.press(all);
    check("and five again", home.titles().length === 9);
    // The learner's own name of a board comes before that of the question.
    for (const [width, height] of [[1320, 840], [960, 600]] as const) {
      await many.resize(width, height);
      const board = home.board(SECOND);
      const name = board.querySelector<HTMLElement>(".open")!;
      const line = board.querySelector<HTMLElement>(".attempt")!;
      check(`${width} x ${height}: the name of an attempt has the room it needs: ${name.offsetWidth} px, ${name.offsetHeight} high`, name.offsetHeight === home.board("Board 3").querySelector<HTMLElement>(".open")!.offsetHeight && name.scrollWidth <= name.clientWidth);
      const range = many.page().document.createRange();
      range.setStart(line.firstChild!, 0);
      range.setEnd(line.firstChild!, "Challenge, stage 6".length);
      const stage = range.getBoundingClientRect();
      check(`${width} x ${height}: of the question the stage shows at least: ${Math.round(stage.width)} of ${line.offsetWidth} px`, line.scrollWidth > line.clientWidth && stage.right < line.getBoundingClientRect().right);
      const longest = home.board(many.all(".boards .open")[0]!.textContent!);
      check(`${width} x ${height}: beside the longest name too, and no button is pushed away`, longest.querySelector<HTMLElement>(".attempt")!.offsetWidth > stage.width && [...longest.querySelectorAll<HTMLElement>(".acts button")].every((each) => each.getBoundingClientRect().right <= longest.getBoundingClientRect().right + 1));
      const [high, rename] = [board.offsetHeight, [...board.querySelectorAll("button")].find((each) => each.textContent === "Rename")!];
      await many.press(rename);
      const field = many.find(".rename") as HTMLInputElement;
      check(`${width} x ${height}: and the field in which it is changed: ${field.scrollWidth} of ${field.clientWidth} px`, field.value === SECOND && field.scrollWidth <= field.clientWidth && board.offsetHeight === high);
      many.key("Escape");
      await wait(60);
    }
    await many.resize(960, 600);
    const long = home.row(home.titles()[5]!)!;
    check(`a long title takes two lines, and is whole in its tooltip: ${long.offsetHeight} px`, long.offsetHeight < 64 && long.querySelector<HTMLElement>(".title")!.title === home.titles()[5]);
    check("and it pushes no button away", [...long.querySelectorAll<HTMLElement>("button")].every((each) => each.getBoundingClientRect().right <= long.getBoundingClientRect().right + 1 && each.getBoundingClientRect().width > 40));

    // The sixth takes the place of a fifth that goes, at the same height: it is another one all the same.
    const fifth = home.inRow("Own 5", "Remove");
    fifth.scrollIntoView({ block: "center" });
    const place = home.middle(fifth);
    for (let n = 0; n < 4; n++) await home.pressAt(place);
    check(`slow presses on one spot remove the fifth, and not the one that takes its place: "${home.rowAt(place)}", "${home.lying(place)}"`, home.row("Own 5") === undefined && home.rowAt(place) === "Own 6" && home.lying(place) === "Remove");
  });
};

/** The learner's own question, from the box to its row. */
const ownquestion: Scenario = async ({ check }) => {
  let away = false;
  const app = await inApp(SIZE, "slow=100", (own) => ({
    stop_chat: (ask) => {
      if (away) throw "BOB is busy. Try again.";
      return own.stop_chat(ask);
    },
  }));
  const sent = () => app.asked.filter((name) => name === "write_challenge").length;
  await during(check, app, async () => {
    const home = homeOf(app);
    const { focused } = app;
    await until("button", () => home.write());
    check(`the box says what to do: "${home.box().placeholder}"`, home.box().placeholder === 'Your own question: "Design Dropbox", or paste a brief' && home.box().getAttribute("aria-label") === "Your own question");
    check("with nothing in it nothing can be written", home.write()!.disabled);
    await home.wish("  ");
    check("nor with spaces only", home.write()!.disabled);
    await home.wish("Design Dropbox");
    check("with words in it, it can", !home.write()!.disabled && sent() === 0);
    app.key("Enter");
    check("Enter sends nothing: a brief can have more than one line", sent() === 0);
    home.write()!.focus();
    app.key("Enter");
    home.box().focus();
    check("the Enter that pressed a button and is still held writes no lines into the box", !app.key("Enter", { repeat: true }) && !app.key("Enter", { repeat: true }));
    check("and the next one does, held too", app.key("Enter") && app.key("Enter", { repeat: true }));
    check("Escape does nothing: macOS would leave full screen", !app.key("Escape"));
    home.write()!.focus();
    home.box().focus();
    check("a Tab that is still held goes on", app.key("Tab", { repeat: true }) && app.key("Tab", { repeat: true }));

    // Written.
    home.write()!.click();
    home.write()!.click();
    await wait(60);
    check(`while Claude writes: "${home.status()}"`, home.status() === WRITING && home.stop() !== undefined && home.write()!.disabled);
    const last = app.page().benchApp!.last;
    check(`one request went out, with the words as they are: ${JSON.stringify(last)}`, sent() === 1 && last !== null && "question" in last && last.question === "Design Dropbox");
    check("the words are still in the box, which has the focus", home.box().value === "Design Dropbox" && focused() === home.box());
    await until("new row", () => home.row("Dropbox"));
    await wait(60);
    check(`the new one stands before the older ones: ${home.titles().slice(4).join()}`, home.titles().slice(4).join() === "Dropbox,Parking garage");
    check(`its row has the focus, and is in view: ${focused()?.className}`, focused() === home.row("Dropbox") && app.isReached(home.row("Dropbox")));
    check(`the box is empty, and the end is said: "${home.box().value}", "${home.status()}"`, home.box().value === "" && home.status() === READY && home.stop() === undefined && home.write()!.disabled);
    const gap = home.under().querySelector(".doing")!.getBoundingClientRect().top - home.box().getBoundingClientRect().bottom;
    check(`what it says does not stick to the box: ${Math.round(gap)} px`, gap >= 8);
    check("a key presses nothing there", app.key("Enter") && app.isHome());

    // Removed.
    const remove = home.inRow("Dropbox", "Remove");
    remove.click();
    await wait(60);
    check(`"Remove" asks once more: "${home.seen(remove)}"`, home.seen(remove) === "Click again to remove it" && !app.asked.includes("remove_challenge"));
    remove.click();
    await until("row that is gone", () => !home.row("Dropbox"));
    check(`the second press removes it: ${home.titles().join()}`, home.titles().length === 5 && app.asked.filter((name) => name === "remove_challenge").length === 1);
    check(`and the focus is in the box: ${focused()?.tagName}`, focused() === home.box());
    check(`nothing says any more that it is ready: "${home.status()}"`, home.status() === "");

    // Stopped.
    await home.wish("Design a bank");
    await app.press(home.write()!);
    const stop = home.stop()!;
    away = true;
    await app.press(stop);
    check(`a Stop that fails says why: "${home.why()}"`, home.why() === "BOB is busy. Try again." && home.status() === WRITING);
    away = false;
    await app.press(home.stop()!);
    await until("button", () => home.write() && !home.write()!.disabled);
    check(`stopped, the words are still there, and nothing was written: "${home.box().value}", ${home.titles().length}`, home.box().value === "Design a bank" && home.titles().length === 5 && focused() === home.box());
    check(`it says so, and no longer why the first Stop failed: "${home.status()}", "${home.why()}"`, home.status() === "Stopped" && home.why() === "");

    // Failed.
    await home.wish("Design half a bank");
    await app.press(home.write()!);
    check("the next try takes away why the last one did not work", home.why() === "");
    await until("reason", home.why);
    check(`what failed is said under the box: "${home.why()}"`, home.why() === "Claude's challenge was not complete, so BOB did not keep it. Try again." && home.why().length > 0 && home.box().getBoundingClientRect().bottom <= home.under().querySelector("[role=alert]")!.getBoundingClientRect().top);
    check(`and the words are still in it: "${home.box().value}"`, home.box().value === "Design half a bank" && home.titles().length === 5);
    await until("button", () => !home.write()!.disabled);

    // The learner goes on typing.
    await home.wish("Design a lift");
    await app.press(home.write()!);
    await app.type(" and stairs");
    await until("new row", () => home.row("A lift"));
    await wait(60);
    check(`what was typed meanwhile stays, and the focus with it: "${home.box().value}"`, home.box().value === "Design a lift and stairs" && focused() === home.box());
    check(`the end is said there, where the focus does not go to the row: "${home.status()}"`, home.status() === READY);

    // A board is opened meanwhile, twice: once Claude is still writing on coming back, and once it is done.
    await home.wish("Design a post office");
    await app.press(home.write()!);
    await app.open("Payments");
    await home.back();
    check(`back from a board, Claude is still writing: "${home.status()}"`, home.status() === WRITING && home.box().value === "Design a post office" && home.stop() !== undefined);
    await until("new row", () => home.row("A post office"));
    await wait(60);
    check("the new row comes by itself, with the focus", focused() === home.row("A post office") && home.box().value === "");

    // Enter twice on the button: the first sends and gives the box the focus, and the second is a line break there.
    await home.wish("Design a lake");
    home.write()!.focus();
    home.write()!.click();
    await wait(20);
    app.page().document.execCommand("insertText", false, "\n");
    check(`a second Enter is in the box: ${JSON.stringify(home.box().value)}`, home.box().value === "Design a lake\n" && focused() === home.box());
    await until("new row", () => home.row("A lake"));
    await wait(60);
    check(`it is no next question: the box is empty, and the row has the focus: ${JSON.stringify(home.box().value)}`, home.box().value === "" && focused() === home.row("A lake"));
    await home.wish("Design a museum");
    await app.press(home.write()!);
    await app.open("Payments");
    await wait(2400);
    check("a question that is done does not disturb the board", app.find(".canvas") !== null && !app.isHome());
    await home.back();
    check(`and is there on coming back: ${home.titles()[4]}`, home.titles()[4] === "A museum" && home.box().value === "" && home.status() === READY && focused() !== home.row("A museum"));
    check(`all in all, ${sent()} requests went out`, sent() === 7);

    // Started like any other.
    await app.press(home.inRow("A museum", "Start"));
    await app.canvas();
    check(`it can be worked on: ${app.find(".bar .name")?.textContent}, ${app.current()}`, app.find(".bar .name")?.textContent === "A museum" && app.current() === "Requirements");
  });

  // Somebody who has gone on to something else is left there.
  let hold: Promise<void> | null = null;
  const slowly = () => {
    let go = () => {};
    hold = new Promise((done) => (go = done));
    return () => go();
  };
  const busy = await inApp(SIZE, "slow=100", (own) => ({
    remove_challenge: async (ask) => {
      await hold;
      return own.remove_challenge(ask);
    },
    trash_board: async (ask) => {
      await hold;
      return own.trash_board(ask);
    },
    empty_trash: async (ask) => {
      await hold;
      return own.empty_trash(ask);
    },
  }));
  await during(check, busy, async () => {
    const home = homeOf(busy);
    await until("button", () => home.write());
    await home.wish("Design a zoo");
    await busy.press(home.write()!);
    await busy.press([...home.board("Payments").querySelectorAll("button")].find((each) => each.textContent === "Rename")!);
    const name = busy.find(".rename");
    await until("new row", () => home.row("A zoo"));
    await wait(60);
    check("a name that is being changed keeps the focus when the question comes", name !== null && busy.focused() === name);
    busy.key("Escape");
    await wait(60);

    // The same while something is removed.
    const inBoard = (title: string, words: string) => [...home.board(title).querySelectorAll("button")].find((each) => each.textContent === words)!;
    let go = slowly();
    const remove = home.inRow("A zoo", "Remove");
    await busy.press(remove);
    await busy.press(remove);
    check(`while it is removed the button says so: "${home.seen(remove)}"`, home.seen(remove) === "Removing...");
    await busy.press(remove);
    check(`and one more press asks nothing: "${home.seen(remove)}"`, home.seen(remove) === "Removing..." && busy.asked.filter((each) => each === "remove_challenge").length === 1);
    await busy.press(inBoard("Payments", "Rename"));
    await busy.type("My ne");
    go();
    await until("row that is gone", () => !home.row("A zoo"));
    await wait(60);
    await busy.type("w name");
    const field = busy.find(".rename") as HTMLInputElement | null;
    check(`a name that is being changed keeps the focus when a question is removed: "${field?.value}", "${home.box().value}"`, field?.value === "My new name" && busy.focused() === field && home.box().value === "");
    busy.key("Enter");
    await until("new name", () => home.board("My new name"));
    go = slowly();
    await busy.press(inBoard("My new name", "Move to Trash"));
    await home.wish("Design a");
    go();
    await until("place in the Trash", () => !home.board("My new name"));
    await wait(60);
    await busy.type(" zoo");
    check(`and so does the box when a board goes to the Trash: "${home.box().value}"`, home.box().value === "Design a zoo" && busy.focused() === home.box());
    await busy.press(busy.find(".trash button")!);
    go = slowly();
    await busy.press(busy.button("Empty Trash"));
    await busy.press(busy.button("Click again to delete them forever"));
    await home.wish("Design a");
    go();
    await until("empty Trash", () => busy.find(".trash button")!.textContent === "Trash (0)");
    await wait(60);
    check("and when the Trash is emptied", busy.focused() === home.box());
    hold = null;
    const last = inBoard("URL shortener", "Move to Trash");
    last.focus();
    last.click();
    await until("place in the Trash", () => !home.board("URL shortener"));
    await wait(60);
    check(`whoever has it on the button that goes finds it at the Trash: ${busy.focused()?.textContent}`, busy.focused() === busy.find(".trash button"));
  });

  // The box moves up when the last question above it goes, and "Write it" comes to lie where "Remove" was.
  const still = await inApp(SIZE, "slow=100");
  await during(check, still, async () => {
    const home = homeOf(still);
    const sent = () => still.asked.filter((name) => name === "write_challenge").length;
    await until("button", () => home.write());
    await home.wish("Design Dropbox");
    await still.press(home.write()!);
    await until("new row", () => home.row("Dropbox"));
    await wait(60);
    await home.wish("Design a ban");
    const at = home.middle(home.inRow("Dropbox", "Remove"));
    const beside: Spot = [at[0] + 6, at[1]];
    const lay: string[] = [];
    const strike = async (spot: Spot, times: number) => {
      for (let n = 0; n < times; n++) {
        lay.push(home.lying(spot));
        await home.pressAt(spot);
      }
    };
    await strike(at, 2);
    check(`the "${home.lying(at)}" that comes to lie there shows that it is held back`, home.lying(at) === "Remove" && home.isHeld(at));
    await strike(at, 2);
    check(`slow presses on one spot remove one question, and leave the next one that comes to lie there: ${lay.join(", ")}`, lay.join() === "Remove,Click again to remove it,Remove,Remove" && home.titles().slice(4).join() === "Parking garage");
    lay.length = 0;
    home.pointAt(beside);
    await wait(60);
    check("and no longer once the pointer has moved a little", !home.isHeld(beside));
    await strike(beside, 3);
    check(`"${home.lying(beside)}" shows it too`, home.isHeld(beside));
    check(`with the pointer moved a little it goes too, and the next press is on: ${lay.join(", ")}`, lay.join() === "Remove,Click again to remove it,Write it");
    check(`they removed both questions, and sent nothing: ${home.titles().length}, ${sent()}`, home.titles().length === 4 && sent() === 1 && home.stop() === undefined);
    check(`the words are in the box, which has the focus: "${home.box().value}"`, home.box().value === "Design a ban" && still.focused() === home.box());
    await home.pressAt([beside[0] + 2, beside[1] - 1]);
    check("nor does one more, with a hand that trembles", sent() === 1);
    // The keyboard is not held up, whatever the pointer does.
    home.write()!.focus();
    home.write()!.click();
    await wait(60);
    check("the keyboard sends at once", sent() === 2 && home.status() === WRITING);
    home.stop()!.click();
    await until("button", () => !home.write()!.disabled);
    await home.pressAt(beside);
    check("the pointer is still where it was", sent() === 2);
    // Whoever types has seen what is on the screen now.
    await still.type("k");
    await home.pressAt(beside);
    check(`"${home.lying(beside)}" is not held back any more`, !home.isHeld(beside));
    check(`with a letter typed since, the same press sends: "${home.box().value}", ${sent()}`, home.box().value === "Design a bank" && sent() === 3 && home.status() === WRITING);
    await still.press(home.stop()!);
    await until("button", () => !home.write()!.disabled);
    // Nothing above the box has moved since. "Stop" by its key, so that the pointer rests on "Write it" all the time.
    const on = home.middle(home.write()!);
    await home.pressAt(on);
    home.stop()!.click();
    await until("button", () => !home.write()!.disabled);
    await home.pressAt(on);
    check(`where nothing moved, a pointer at rest sends again: ${sent()}`, sent() === 5);
    await still.press(home.stop()!);
    await wait(100);
  });

  // A question arrives while the pointer rests on "Write it", or on "Remove": another "Remove" comes to lie there. What it takes away
  // was paid for.
  const rests = await inApp(SIZE, "slow=100");
  await during(check, rests, async () => {
    const home = homeOf(rests);
    const sent = () => rests.asked.filter((name) => name === "write_challenge").length;
    const own = () => home.titles().slice(4).join();
    await until("button", () => home.write());
    await home.wish("Design Dropbox");
    const spot = home.middle(home.write()!);
    await home.pressAt(spot);
    await rests.type(" and more");
    await until("new row", () => home.row("Dropbox"));
    await wait(60);
    check(`a question comes, and under the pointer lies "${home.lying(spot)}" of "${home.rowAt(spot)}"`, home.lying(spot) === "Remove" && home.rowAt(spot) === "Parking garage");
    // The letters are for the box, and whoever types them looks there.
    await rests.type(" too");
    for (let n = 0; n < 3; n++) await home.pressAt(spot);
    check(`three slow presses there remove nothing, and do not even ask: "${home.lying(spot)}", ${own()}`, home.lying(spot) === "Remove" && own() === "Dropbox,Parking garage");
    home.inRow("Parking garage", "Remove").click();
    await wait(60);
    check(`the keyboard is not held up: "${home.lying(spot)}"`, home.lying(spot) === "Click again to remove it");
    await home.pressAt(spot);
    check("but the pointer is, also when it asks", own() === "Dropbox,Parking garage");
    check("and it shows that", home.isHeld(spot));
    // Whoever scrolls has looked, though the pointer rests.
    rests.page().document.elementFromPoint(...spot)!.dispatchEvent(new (rests.page().WheelEvent)("wheel", { bubbles: true, cancelable: true, deltaY: 1 }));
    await wait(60);
    check("scrolling lets go of it", !home.isHeld(spot));
    const asks = home.inRow("Parking garage", "Click again to remove it");
    asks.focus();
    asks.blur();
    await wait(60);
    check(`it does not ask any more: "${home.lying(spot)}"`, home.lying(spot) === "Remove");
    await home.pressAt(spot);
    check(`and the same press asks: "${home.lying(spot)}"`, home.lying(spot) === "Click again to remove it");
    const beside: Spot = [spot[0] + 12, spot[1]];
    await home.pressAt(beside);
    check(`once it has moved it removes: ${own()}`, own() === "Dropbox");
    await home.pressAt(beside);
    check(`and "Write it" is there again, held up: "${home.lying(beside)}", ${sent()}`, home.lying(beside) === "Write it" && sent() === 1);
    await home.pressAt(spot);
    check(`until the pointer has moved: "${home.box().value}", ${sent()}`, sent() === 2 && home.box().value === "Design Dropbox and more too");

    // The row that comes is itself the one under the pointer.
    const first = home.middle(home.inRow("Dropbox", "Remove"));
    home.pointAt(first);
    await until("new row", () => home.row("Dropbox and more too"));
    await wait(60);
    const under = home.rowAt(first);
    for (let n = 0; n < 3; n++) await home.pressAt(first);
    check(`nor is the newest removed by a pointer that rested where it came: "${under}", ${own()}`, under === "Dropbox and more too" && own() === "Dropbox and more too,Dropbox");
    // "Start" costs nothing, and is not held up: the newest goes by the keyboard, and the next one's "Start" comes to lie there.
    const start = home.middle(home.inRow(under, "Start"));
    home.pointAt(start);
    home.inRow(under, "Remove").click();
    await wait(60);
    home.inRow(under, "Click again to remove it").click();
    await until("row that is gone", () => own() === "Dropbox");
    await wait(60);
    check(`under the pointer lies "${home.lying(start)}" of "${home.rowAt(start)}"`, home.lying(start) === "Start" && home.rowAt(start) === "Dropbox");
    await home.pressAt(start);
    await rests.canvas();
    check("and a press there starts it", rests.find(".bar .name")?.textContent === "Dropbox");
  });

  // Claude cannot be asked.
  const blocks: [string, string, string[]][] = [
    ["claude=signed_out", "Signed out of Claude Code", ["Open Settings"]],
    ["claude=none", "Claude Code is not installed", ["Open Settings"]],
    ["claude=credits", "Your plan may not have paid", ["Open Settings"]],
    ["claude=plan&noted=0", "BOB asks Claude through your own plan.", ["Open Claude's usage page", "Done, start"]],
  ];
  for (const [ask, title, buttons] of blocks) {
    let disk = "The disk is full.";
    const other = await inApp(SIZE, `slow=100&${ask}`, (own) => ({
      change_setting: (ask) => {
        if (disk) throw disk;
        return own.change_setting(ask);
      },
      open_claude_page: () => {
        if (disk) throw "BOB could not open the page.";
        return null;
      },
    }));
    await during(check, other, async () => {
      const home = homeOf(other);
      await until("block", () => home.under().querySelector(".not-ready, .before"));
      const has = [...home.under().querySelectorAll("button")].map((each) => each.textContent).join();
      check(`${ask}: "${title}" stands in place of the button: ${has}`, home.under().textContent!.includes(title) && has === buttons.join() && home.write() === undefined);
      await home.wish("Design Dropbox");
      check(`${ask}: the box takes words all the same`, home.box().value === "Design Dropbox");
      if (ask.includes("noted=0")) {
        await other.press(other.button("Open Claude's usage page"));
        check(`${ask}: a page that does not open says why: "${home.why()}"`, home.why() === "BOB could not open the page.");
        await other.press(other.button("Done, start"));
        check(`${ask}: and a note that cannot be kept: "${home.why()}"`, home.why() === disk && home.write() === undefined);
        disk = "";
        await other.press(other.button("Open Claude's usage page"));
        check(`${ask}: that is over with the next press that works: "${home.why()}"`, home.why() === "");
        disk = "The disk is full.";
        await other.press(other.button("Done, start"));
        disk = "";
        await other.press(other.button("Done, start"));
        await until("button", () => home.write());
        // What stood under the block moves up, under a pointer that may still be clicking.
        home.board("Payments").querySelector(".open")!.dispatchEvent(new (other.page().MouseEvent)("click", { bubbles: true, detail: 2 }));
        await wait(60);
        check(`${ask}: the second half of a double click on it opens no board`, other.isHome());
        check(`${ask}: why it did not work the first time is gone: "${home.why()}"`, home.why() === "");
        check(`${ask}: then the button is there, and the focus in the box`, !home.write()!.disabled && home.under().querySelector(".before") === null && other.focused() === home.box());
      } else {
        await other.press(other.button("Open Settings"));
        check(`${ask}: "Open Settings" opens them`, other.find(".settings") !== null);
        await other.press(other.button("Done", ".settings"));
      }
      check(`${ask}: nothing was sent`, !other.asked.includes("write_challenge") && !other.asked.includes("send_chat"));
      await other.press(home.inRow("URL shortener", "Start"));
      await other.canvas();
      check(`${ask}: a written question needs no Claude`, other.current() === "Requirements");
    });
  }

  // With the keyboard: what is pressed goes away, and the focus with it.
  let how: "unseen" | "signed out" | "ready" = "unseen";
  const keyed = await inApp(SIZE, "slow=100", (own) => ({
    claude_status: async (ask) => {
      const status = await own.claude_status(ask);
      if (how === "unseen") throw "BOB could not look for Claude Code.";
      return how === "ready" ? status : { ...status, sign_in: { is: "signed_out" } };
    },
    write_challenge: (ask) => {
      if (how !== "ready") throw "Claude Code is signed out. Sign in, and try again.";
      return own.write_challenge(ask);
    },
  }));
  await during(check, keyed, async () => {
    const home = homeOf(keyed);
    /** As Enter does it: the button has the focus, and the press takes none away. */
    const strike = (words: string) => {
      const on = keyed.button(words, ".own-question");
      on.focus();
      on.click();
    };
    await until("block", () => home.under().querySelector(".not-ready"));
    check(`a status that could not be had: "${home.under().querySelector(".not-ready")?.textContent}"`, home.under().textContent!.includes("BOB could not look for Claude Code.") && home.write() === undefined);
    how = "signed out";
    strike("Check again");
    await until("status", () => home.under().textContent!.includes("Signed out of Claude Code"));
    await wait(60);
    check(`"Check again" goes, and the focus is in the box: ${keyed.focused()?.tagName}`, keyed.focused() === home.box());
    how = "ready";
    strike("Open Settings");
    await until("button", () => home.write());
    check("Settings keep the focus while the block under them goes", keyed.focused()?.closest(".settings") !== null);
    keyed.button("Done", ".settings").click();
    await wait(60);
    check(`and once they close it is in the box: ${keyed.focused()?.tagName}`, keyed.find(".settings") === null && keyed.focused() === home.box());
    check("nothing was sent", !keyed.asked.includes("write_challenge"));

    // Signed out without BOB knowing it, twice: signed in again on Home, and on a board.
    for (const where of ["on Home", "on a board"]) {
      how = "signed out";
      await home.wish("Design Dropbox");
      await keyed.press(home.write()!);
      await until("block", () => home.under().querySelector(".not-ready"));
      check(`${where}: what Claude could not write says why: "${home.why()}"`, home.why() === "Claude Code is signed out. Sign in, and try again.");
      if (where === "on a board") await keyed.open("Payments");
      how = "ready";
      if (where === "on a board") keyed.page().benchApp!.menu();
      else strike("Open Settings");
      await until("Settings", () => keyed.find(".settings"));
      await until("sign-in", () => keyed.find(".settings")!.textContent!.includes("In use"));
      keyed.button("Done", ".settings").click();
      if (where === "on a board") await home.back();
      await until("button", () => home.write());
      await wait(60);
      check(`${where}: signed in again, it is no longer said beside the button: "${home.why()}"`, home.why() === "" && !home.write()!.disabled && home.box().value === "Design Dropbox");
    }
  });

  // What comes from Rust, and settings that cannot be read.
  let unread = "The settings cannot be read.";
  let go = () => {};
  const held = new Promise<void>((done) => (go = done));
  const last = await inApp(SIZE, "slow=100&fail=1", (own) => ({
    settings: async (ask) => {
      await held;
      if (unread) throw unread;
      return own.settings(ask);
    },
  }));
  await during(check, last, async () => {
    const home = homeOf(last);
    await until("button", () => home.write());
    await home.wish("Design Dropbox");
    await wait(300);
    check("before BOB knows whether the note about credits was read, nothing can be sent", home.write()!.disabled && home.why() === "");
    go();
    await until("reason", home.why);
    check(`settings that cannot be read say so, and nothing can be sent: "${home.why()}"`, home.why() === unread && home.write() === undefined);
    unread = "";
    await last.press(last.button("Try again", ".own-question"));
    await until("button", () => home.write());
    check("read, the button is there", home.why() === "");
    await home.wish("Design Dropbox");
    const looks = last.asked.filter((name) => name === "claude_status").length;
    await last.press(home.write()!);
    await until("reason", home.why);
    await until("answer", () => !home.write()!.disabled);
    check(`Rust's own sentence: "${home.why()}"`, home.why() === "Claude is very busy right now. Try again in a moment." && home.box().value === "Design Dropbox");
    check("and BOB has looked how Claude stands", last.asked.filter((name) => name === "claude_status").length === looks + 1);
  });
};

export const AT_HOME: Readonly<Record<string, Scenario>> = { challenges, ownquestion };
