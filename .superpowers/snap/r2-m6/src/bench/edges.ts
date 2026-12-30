// The edges of the document and the chat, which the learner pulls, and what stands in the panels at each width. Tried in the whole app.
import { during, inApp, inTurn, until, type App } from "./challenge.ts";
import { box, canAsk, coming } from "./finish.ts";
import { wait } from "./hand.ts";
import { reviewed } from "./method.ts";
import { live, type Bench, type Scenario } from "./scenarios.ts";

type Of = "document" | "chat";
const sum = (all: readonly number[]) => all.reduce((one, other) => one + other, 0);
type Check = Parameters<Scenario>[0]["check"];

const rect = (app: App, selector: string) => app.find(selector)?.getBoundingClientRect() ?? new DOMRect(NaN, NaN, NaN, NaN);
const wide = (app: App, of: Of) => Math.round(rect(app, `.${of}`).width);
const edge = (app: App, of: Of) => app.find(`.edge.of-${of}`)!;
const both = (app: App) => `${wide(app, "document")} and ${wide(app, "chat")}`;
const kept = () => localStorage.getItem("bob.widths");
/** How much of the canvas is seen between the panels. */
const seen = (app: App) => {
  const canvas = rect(app, ".canvas");
  const left = Math.max(canvas.left, app.find(".document") ? rect(app, ".document").right : 0);
  return Math.round(Math.min(canvas.right, app.find(".chat") ? rect(app, ".chat").left : Infinity) - left);
};

/** A hand on an edge. It holds it until `up`, `lost` or Escape. */
function pulls(app: App, of: Of) {
  const page = app.page();
  const { left, width, top, height } = edge(app, of).getBoundingClientRect();
  let x = left + width / 2;
  const y = top + height / 3;
  const send = (name: string, on: EventTarget, buttons: number) => on.dispatchEvent(new page.PointerEvent(name, { clientX: x, clientY: y, pointerId: 1, isPrimary: true, pointerType: "mouse", button: name === "pointermove" ? -1 : 0, buttons, bubbles: true, cancelable: true, composed: true, view: page }));
  const under = () => page.document.elementFromPoint(Math.max(0, Math.min(x, page.innerWidth - 1)), y) ?? page.document.body;
  send("pointerdown", edge(app, of), 1);
  return {
    async by(dx: number, buttons = 1) {
      const from = x;
      for (let step = 1; step <= 5; step++) {
        x = from + (dx * step) / 5;
        send("pointermove", under(), buttons);
        await wait(10);
      }
      await wait(60);
    },
    /** In one move, and then so long nothing. */
    async leap(dx: number, ms: number) {
      x += dx;
      send("pointermove", under(), 1);
      await wait(ms);
    },
    async up() {
      send("pointerup", under(), 0);
      await wait(100);
    },
  };
}
export const pull = async (app: App, of: Of, dx: number) => {
  const hand = pulls(app, of);
  await hand.by(dx);
  await hand.up();
};
const has = async (app: App, view: "Document" | "Both" | "Canvas", chat: boolean) => {
  await app.view(view);
  if ((app.find(".chat") !== null) !== chat) await app.press(app.button("Chat"));
  await wait(200);
};
/** Where a piece is in the window, by Excalidraw's own numbers and by where its canvas is. */
const inWindow = (app: App, b: Bench, id: string) => {
  const { scrollX, zoom } = b.editor.getAppState();
  return Math.round((live(b).find((e) => e.id === id)!.x + scrollX) * zoom.value + rect(app, ".canvas").left);
};

/** By the hand: what follows, what is kept, and what is left alone. */
const byHand: Scenario = async ({ check }) => {
  const app = await inApp({ width: 1600, height: 860 }, "attempt=6", reviewed);
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await has(app, "Both", true);
    check(`at first both are as wide as ever: ${both(app)}, with ${kept()} kept`, both(app) === "340 and 340" && kept() === null);
    const drawn = JSON.stringify(live(b));
    app.find(".excalidraw-container")!.focus();
    const focused = app.focused();

    const hand = pulls(app, "document");
    await hand.by(130);
    check(`the document follows the hand: ${wide(app, "document")}, the canvas begins at ${rect(app, ".canvas").left}, the edge says ${edge(app, "document").getAttribute("aria-valuenow")}, and nothing is kept yet: ${kept()}`, wide(app, "document") === 470 && rect(app, ".canvas").left === 470 && edge(app, "document").getAttribute("aria-valuenow") === "470" && kept() === null);
    await hand.up();
    check(`at the end it is kept: ${kept()}`, kept() === '{"document":470,"chat":340}');
    check("the focus stayed on the drawing, and the drawing as it was", app.focused() === focused && JSON.stringify(live(b)) === drawn);
    await b.hand.quiet(100);
    check(`Excalidraw knows where its canvas is now: ${b.editor.getAppState().offsetLeft}`, b.editor.getAppState().offsetLeft === 470);
    await pull(app, "chat", 40);
    check(`the chat gets narrower to the right: ${both(app)}`, both(app) === "470 and 300");

    await pull(app, "document", -900);
    await pull(app, "chat", 900);
    check(`neither gets too narrow: ${both(app)}`, both(app) === "260 and 280");
    await pull(app, "document", 2000);
    await pull(app, "chat", -2000);
    check(`nor too wide: ${both(app)}, and ${seen(app)} of the canvas is seen`, both(app) === "720 and 520" && seen(app) === 360);

    const before = kept();
    const held = pulls(app, "document");
    await held.by(-200);
    check(`half way it is ${wide(app, "document")}`, wide(app, "document") === 520);
    app.key("Escape");
    await wait(60);
    await held.by(-50);
    await held.up();
    check(`Escape puts it back, and it is let go of: ${wide(app, "document")}`, wide(app, "document") === 720 && kept() === before);

    const lost = pulls(app, "document");
    await lost.by(-100);
    app.page().dispatchEvent(new Event("blur"));
    await lost.by(-100);
    check(`a window that loses the pointer ends the pull where it was: ${wide(app, "document")}, ${kept()}`, wide(app, "document") === 620 && kept()?.includes('"document":620') === true);
    // The Mac's window can say that no button is held, in the middle of a pull.
    const silent = pulls(app, "document");
    await silent.by(-10, 0);
    await silent.by(-10, 0);
    check(`a pull goes on whatever the moves say of the button: ${wide(app, "document")}`, wide(app, "document") === 600);
    await silent.up();
    const gone = pulls(app, "document");
    await gone.by(20);
    edge(app, "document").dispatchEvent(new (app.page().PointerEvent)("lostpointercapture", { pointerId: 1, bubbles: true }));
    await gone.by(-300);
    check(`one whose pointer is lost ends where it was: ${wide(app, "document")}, ${kept()}`, wide(app, "document") === 620 && kept()?.includes('"document":620') === true);
    const other = pulls(app, "document");
    await other.by(-20);
    app.page().dispatchEvent(new (app.page().PointerEvent)("pointermove", { clientX: 300, clientY: 400, pointerId: 7, pointerType: "touch", buttons: 1 }));
    app.page().dispatchEvent(new (app.page().PointerEvent)("pointerup", { clientX: 300, clientY: 400, pointerId: 7, pointerType: "touch" }));
    await wait(60);
    await other.by(-20);
    await other.up();
    check(`a second finger neither steers nor ends it: ${wide(app, "document")}`, wide(app, "document") === 580);

    const again = kept();
    const press = pulls(app, "chat");
    await press.up();
    check(`a press that moves nothing chooses nothing: ${kept()}`, kept() === again);
    for (const of of ["document", "chat"] as const) {
      edge(app, of).dispatchEvent(new (app.page().MouseEvent)("dblclick", { bubbles: true, cancelable: true, detail: 2 }));
      await wait(60);
      check(`a double click gives the ${of} its usual width back: ${wide(app, of)}`, wide(app, of) === 340);
    }

    await pull(app, "document", 60);
    await app.start();
    await app.open("News feed");
    check(`after a new start each is as wide as it was: ${both(app)}`, both(app) === "400 and 340");
  });
};

/** With the keys alone, and what a screen reader hears. */
const byKeys: Scenario = async ({ check }) => {
  const app = await inApp({ width: 1600, height: 860 }, "attempt=6", reviewed);
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await has(app, "Both", true);
    await b.hand.key("a", { metaKey: true });
    const [drawn, chosen] = [JSON.stringify(live(b)), JSON.stringify(b.editor.getAppState().selectedElementIds)];
    for (const [of, wider, narrower] of [["document", "ArrowRight", "ArrowLeft"], ["chat", "ArrowLeft", "ArrowRight"]] as const) {
      const on = edge(app, of);
      check(`the edge of the ${of} is one: ${on.getAttribute("role")}, "${on.getAttribute("aria-label")}", ${on.getAttribute("aria-valuemin")} to ${on.getAttribute("aria-valuemax")}, and the Tab key reaches it`, on.getAttribute("role") === "separator" && on.getAttribute("aria-label") === `Width of the ${of}` && on.getAttribute("aria-valuemax") === "720" && on.tabIndex === 0);
      on.focus();
      app.key(wider);
      app.key(wider);
      await wait(60);
      check(`two arrows make the ${of} wider: ${wide(app, of)}, ${kept()}`, wide(app, of) === 388 && on.getAttribute("aria-valuenow") === "388");
      app.key(narrower);
      app.key("Delete");
      app.key("Enter");
      await wait(60);
      check(`and one narrower: ${wide(app, of)}`, wide(app, of) === 364);
    }
    // Out of a panel the Tab key goes where it went before there were edges: README, "While an answer comes".
    for (const of of ["document", "chat"] as const) check(`the edge of the ${of} comes just before it`, edge(app, of).nextElementSibling === app.find(`.${of}`));
    check("and no key is taken behind the chat", app.find(".chat")!.nextElementSibling === null);
    check("no key reached the drawing", JSON.stringify(live(b)) === drawn && JSON.stringify(b.editor.getAppState().selectedElementIds) === chosen);
  });
};

/** The canvas is never lost: what is drawn keeps its place when the document has to lie over it, and what BOB opens is where it is seen. */
const overCanvas: Scenario = async ({ check }) => {
  const app = await inApp({ width: 1320, height: 840 }, "attempt=6", reviewed);
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await has(app, "Both", true);
    b.editor.updateScene({ appState: { scrollX: 400, scrollY: 100, zoom: { value: 1 as never } } });
    await b.hand.quiet(100);
    const was = inWindow(app, b, "q-body");
    // The room beside a canvas of 730 is 590. Slowly, and faster than the page paints.
    const FAST = [75, 75, 75, 50] as const;
    const paces = [["slowly", 60, [80, 80, 70, 10, 6, 6, 8, 10]], ["fast", 5, FAST], ["a frame each", 17, FAST], ["and a half", 25, FAST], ["two", 34, FAST], ["at once", 60, [270]]] as const;
    for (const [how, ms, steps] of paces) {
      let last = was;
      const hand = pulls(app, "document");
      for (const dx of steps) {
        await hand.leap(dx, ms);
        // Its last place beside the document, however often the page painted meanwhile.
        if (app.find(".document.beside")) last = inWindow(app, b, "q-body");
      }
      await b.hand.quiet(150);
      const at = inWindow(app, b, "q-body");
      check(`${how}: where the document has to lie over the canvas, the drawing stays: ${was}, then ${last}, then ${at}; the canvas is ${rect(app, ".canvas").width} wide, and ${seen(app)} of it are seen`, app.find(".document.over") !== null && Math.abs(at - last) <= 1 && rect(app, ".canvas").width >= 730 && seen(app) >= 360);
      if (how === "slowly") check(`beside it the drawing moved with the canvas: ${last}`, last === was + 246);
      // Back in one leap: it stays where it is as the document comes beside the canvas.
      await hand.leap(-sum(steps), 60);
      await b.hand.quiet(150);
      check(`and back again: ${inWindow(app, b, "q-body")}`, app.find(".document.beside") !== null && Math.abs(inWindow(app, b, "q-body") - at) <= 1);
      await hand.up();
      b.editor.updateScene({ appState: { scrollX: 400 } });
      await b.hand.quiet(100);
    }

    // A wide document over the canvas, in the smallest window.
    await app.resize(960, 650);
    await has(app, "Both", false);
    await pull(app, "document", 170);
    check(`the document is over the canvas, ${wide(app, "document")} wide`, wide(app, "document") === 510 && app.find(".document.over") !== null);
    b.editor.updateScene({ appState: { scrollX: 700, scrollY: 100, zoom: { value: 1 as never } } });
    await b.hand.quiet(100);
    const before = new Set(live(b).map((e) => e.id));
    if (!app.find(".palette")) await app.press(app.button("Pieces"));
    await app.press(await until("palette", () => app.find(".palette .part")));
    await b.hand.quiet(100);
    const placed = live(b).filter((e) => !before.has(e.id)).map((e) => inWindow(app, b, e.id));
    check(`a piece from the palette comes beside it: ${placed.join()}`, placed.length > 0 && placed.every((left) => left > 510));
    await app.press(app.button("Hide pieces"));
    await b.hand.key("Escape");
    b.editor.updateScene({ appState: { scrollX: -2000 } });
    await b.hand.quiet(100);
    b.bob.goTo("q-body");
    await b.hand.quiet(300);
    const found = inWindow(app, b, "q-body");
    check(`"go to" brings a piece where it is seen: ${found}`, found > 510 && found < 960);
    const body = live(b).find((e) => e.id === "q-body")!;
    await b.hand.click([body.x + 24, body.y + 24]);
    await b.hand.quiet(200);
    const bar = app.find(".selection-bar");
    check(`the bar of the piece is whole beside the document: ${app.span(".selection-bar")}`, bar !== null && bar.getBoundingClientRect().left >= 510 && [...bar.querySelectorAll("button")].every(app.isReached));
  });
};

/** A panel that was made wide in a large window, in a small one, and in the large one again. */
const windows: Scenario = async ({ check }) => {
  const app = await inApp({ width: 2560, height: 1440 }, "attempt=6", reviewed);
  await during(check, app, async () => {
    await app.open("News feed");
    await has(app, "Both", true);
    await pull(app, "document", 360);
    await pull(app, "chat", -260);
    check(`in a window of 2560 they are ${both(app)}`, both(app) === "700 and 600");
    await app.resize(960, 650);
    check(`in one of 960 they are ${both(app)}, and ${seen(app)} of the canvas is seen`, both(app) === "340 and 340" && seen(app) === 280);
    await has(app, "Both", false);
    check(`without the chat the document is ${wide(app, "document")}, and ${seen(app)} is seen`, wide(app, "document") === 600 && seen(app) === 360);
    await has(app, "Canvas", true);
    check(`without the document the chat is ${wide(app, "chat")}, and ${seen(app)} is seen`, wide(app, "chat") === 600 && seen(app) === 360 && app.find(".edge.of-document") === null);
    await has(app, "Document", true);
    check(`beside a document that covers the canvas too: ${both(app)}`, both(app) === "360 and 600" && app.find(".edge.of-document") === null && app.find(".edge.of-chat") !== null);
    await has(app, "Both", true);
    await app.resize(1320, 840);
    check(`in one of 1320 they are ${both(app)}, and ${seen(app)} is seen`, both(app) === "620 and 340" && seen(app) === 360);
    await pull(app, "document", -200);
    check(`the chat has back what the document gives: ${both(app)}, and ${seen(app)} is seen`, both(app) === "420 and 540" && seen(app) === 360);
    await pull(app, "document", 80);
    await app.resize(2560, 1440);
    check(`in the large window again they are ${both(app)}`, both(app) === "500 and 600");
  });
};

/** What is cut off, lies over its neighbour, or needs scrolling to the side. */
function cut(app: App): string[] {
  const page = app.page();
  const wrong: string[] = [];
  const name = (each: Element) => `${each.tagName.toLowerCase()}.${String(each.getAttribute("class") ?? "")} "${(each.textContent ?? "").slice(0, 24)}"`;
  for (const part of app.all(".bar, .stage-bar, .document, .chat, .foot")) {
    const own = part.getBoundingClientRect();
    if (own.left < -1 || own.right > page.innerWidth + 1) wrong.push(`${name(part)} is out of the window`);
    for (const each of part.querySelectorAll<HTMLElement>("*")) {
      // Code and tables scroll in themselves, and what only a screen reader hears has no room. The button of a stage is wider than its
      // heading, by the padding around that.
      if (each.closest("svg, option, .unseen") || each.parentElement?.closest("pre, .table")) continue;
      const box = each.getBoundingClientRect();
      if (box.width < 2 || box.height < 2) continue;
      const style = page.getComputedStyle(each);
      if (box.right > own.right + 1 || box.left < own.left - 1) wrong.push(`${name(each)} is out of ${part.className}`);
      // The question at the bottom and the name of the board end in dots, by intent.
      else if (each.scrollWidth > each.clientWidth + 1 && style.display !== "inline" && style.textOverflow !== "ellipsis" && !each.matches("pre, .table, select, .stage > h2")) wrong.push(`${name(each)} needs ${each.scrollWidth} of ${each.clientWidth}`);
    }
  }
  // Buttons and fields that lie on each other.
  for (const part of app.all(".bar, .stage-bar, .document .do, .chat .under, .foot")) {
    const all = [...part.querySelectorAll<HTMLElement>("button, select, textarea")].filter((each) => each.getBoundingClientRect().width > 1);
    for (const [i, a] of all.entries()) {
      for (const b of all.slice(i + 1)) {
        const [p, q] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
        if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) wrong.push(`${name(a)} on ${name(b)}`);
      }
    }
  }
  return wrong;
}

/** The list of pieces, wherever it stands, and the panel of styles begin under the last row of the tools, and hide none of them. */
async function underTools(app: App, b: Bench, check: Check, at: string): Promise<void> {
  const page = app.page();
  const wrong: string[] = [];
  const look = (where: string) => {
    const tools = rect(app, ".App-toolbar").bottom;
    for (const each of [".palette", ".App-menu__left"]) if (!(rect(app, each).top >= tools)) wrong.push(`${where}: ${each} at ${Math.round(rect(app, each).top)}, the tools end at ${Math.round(tools)}`);
    const hidden = app.all(".App-toolbar label, .App-toolbar > * button").filter((each) => each.getBoundingClientRect().width > 0 && !app.isReached(each));
    if (hidden.length) wrong.push(`${where}: ${hidden.map((each) => each.title || each.className).join(", ")} out of reach`);
    const end = rect(app, ".canvas").bottom - 56;
    for (const each of [".palette", ".App-menu__left"]) if (rect(app, each).bottom > end) wrong.push(`${where}: ${each} ends at ${Math.round(rect(app, each).bottom)}, on the zoom buttons at ${Math.round(end)}`);
  };
  if (!app.find(".palette")) await app.press(app.button("Pieces"));
  for (const side of ["left", "right"]) {
    // One that is free goes to the farther side first.
    for (let n = 0; n < 2 && !app.find(`.palette.${side}`); n++) await app.press(app.find(".palette .to-side")!);
    await b.hand.quiet(50);
    if (!app.find(`.palette.${side}`)) wrong.push(`it is not at the ${side}`);
    look(side);
  }
  // Let go of as high as it goes, in the middle.
  const top = rect(app, ".palette .top");
  const middle = (rect(app, ".workspace").left + rect(app, ".workspace").right) / 2;
  const send = (name: string, on: EventTarget, x: number, y: number) => on.dispatchEvent(new page.PointerEvent(name, { clientX: x, clientY: y, pointerId: 1, isPrimary: true, pointerType: "mouse", buttons: 1, bubbles: true, cancelable: true, composed: true, view: page }));
  send("pointerdown", app.find(".palette .title")!, top.left + 60, top.top + 10);
  for (const y of [top.top - 20, 60]) send("pointermove", page, middle - 28, y);
  send("pointerup", page, middle - 28, 60);
  await b.hand.quiet(50);
  if (!app.find(".palette.free")) wrong.push("it is not free");
  if (rect(app, ".workspace").width < 730) look("free");
  await app.press(app.button("Hide pieces"));
  check(`${at}, with the pieces: ${wrong.slice(0, 3).join("; ") || "nothing on the tools"}`, wrong.length === 0);
}

function names(app: App, check: Check, width: number): void {
  const all = app.all(".stages button");
  const lines = new Set(all.map((each) => {
    const [number, name] = [".number", ".name"].map((part) => each.querySelector(part)!.getBoundingClientRect());
    return Math.abs(number!.top - name!.top) < 4 ? 1 : 2;
  }));
  const isWhole = all.every((each) => {
    const [own, name] = [each.getBoundingClientRect(), each.querySelector(".name")!.getBoundingClientRect()];
    return name.left >= own.left && name.right <= own.right && name.height < 20;
  });
  const ends = all.map((each) => each.getBoundingClientRect().right);
  check(`at ${width}: the names stand on ${[...lines].join(" and ")} line, all whole, the last one ends at ${Math.round(ends.at(-1)!)}`, isWhole && lines.size === 1 && lines.has(width >= 1300 ? 1 : 2) && ends.at(-1)! <= width - 5);
}

/** Every window with the panels at their narrowest, as ever, and at their widest: nothing is cut, and nothing needs scrolling to the side. */
const everySize: Scenario = async ({ check }) => {
  const app = await inApp({ width: 960, height: 650 }, "attempt=6", reviewed);
  await during(check, app, async () => {
    const b = await app.open("News feed");
    await has(app, "Both", true);
    await canAsk(app);
    box(app).focus();
    await app.type("Is this right?");
    app.key("Enter");
    // The answer is long. What has come by then is enough to look at.
    await until("answer", () => coming(app));
    await wait(3000);
    if (coming(app)) await app.press(app.button("Stop", ".chat"));
    const all = [[960, 650], [1040, 700], [1100, 700], [1299, 800], [1300, 800], [1320, 840], [1600, 1000], [2560, 1440]] as const;
    for (const [width, height] of all) {
      await app.resize(width, height);
      for (const [document, chat] of [[260, 280], [340, 340], [720, 720]] as const) {
        await has(app, "Both", true);
        for (const [of, to] of [["document", document], ["chat", chat]] as const) {
          const by = to - wide(app, of);
          await pull(app, of, of === "document" ? by : -by);
        }
        for (const [view, isChat] of [["Both", true], ["Both", false], ["Canvas", true], ["Document", true], ["Document", false]] as const) {
          await has(app, view, isChat);
          await b.hand.quiet(50);
          const wrong = cut(app);
          const hidden = view === "Document" ? [] : app.all(".App-toolbar label, .App-toolbar > * button").filter((each) => each.getBoundingClientRect().width > 0 && !app.isReached(each));
          check(`${width} x ${height}, ${view}${isChat ? " and the chat" : ""}, ${both(app)}: ${wrong.slice(0, 4).join("; ") || "nothing is cut"}; tools out of reach: ${hidden.map((each) => each.title || each.getAttribute("aria-label") || each.className).join(", ") || "none"}, ${seen(app)} seen`, wrong.length === 0 && hidden.length === 0);
          if (view === "Canvas") {
            // Without the document there is room for a wider one.
            await pull(app, "chat", wide(app, "chat") - chat);
            await app.press(app.find(".foot .asks")!);
            const whole = rect(app, ".foot .asks-all");
            check(`${width}: the question whole is beside the chat: ${app.span(".foot .asks-all")}, the chat ${app.span(".chat")}`, whole.width > 200 && whole.left >= 0 && whole.right <= rect(app, ".chat").left);
            await app.press(app.find(".foot .asks")!);
          }
          if (view !== "Document" && isChat) await underTools(app, b, check, `${width} x ${height}, ${view}, ${both(app)}`);
          if (view === "Document") {
            const text = rect(app, ".document .brief").width;
            check(`a line of the brief is ${Math.round(text)} wide`, text <= 693);
          }
        }
      }
      names(app, check, width);
    }
    // The widest that the row can get: a mark on each, whichever is open.
    await app.resize(1300, 800);
    for (const each of app.all(".stages button")) if (!each.querySelector("svg")) each.append(app.find(".stages svg")!.cloneNode(true));
    names(app, check, 1300);
    check(`with a mark on each stage: ${cut(app).join("; ") || "nothing is cut"}`, cut(app).length === 0);
  });
};

/** What Excalidraw opens from its panel of styles is whole on the part of the canvas that is seen, and can be pressed. */
const menus: Scenario = async ({ check }) => {
  const app = await inApp({ width: 1320, height: 840 }, "attempt=6", reviewed);
  await during(check, app, async () => {
    const b = await app.open("News feed");
    const whole = async (at: string, window: string) => {
      await b.hand.quiet(150);
      const [own, canvas] = [rect(app, window), rect(app, ".workspace")];
      const hidden = [...(app.find(window)?.querySelectorAll<HTMLElement>("button, input") ?? [])].filter((each) => {
        each.scrollIntoView({ block: "nearest" });
        // A colour without shades has the words for that over a button that does nothing.
        return each.getBoundingClientRect().width > 1 && !app.isReached(each) && !each.matches(".color-picker__button--no-focus-visible");
      });
      check(`${at}: ${Math.round(own.left)} to ${Math.round(own.right)} and ${Math.round(own.top)} to ${Math.round(own.bottom)} in ${Math.round(canvas.left)} to ${Math.round(canvas.right)} and ${Math.round(canvas.top)} to ${Math.round(canvas.bottom)}; out of reach: ${hidden.map((each) => each.title || each.className || each.tagName).join(", ") || "none"}`, own.width > 60 && own.left >= canvas.left && own.right <= canvas.right && own.top >= canvas.top && own.bottom <= canvas.bottom && hidden.length === 0);
    };
    const all = [
      [1320, 840, "Both", 620, 340],
      [1320, 840, "Canvas", 340, 620],
      [1320, 840, "Both", 340, 340],
      [1040, 700, "Both", 340, 340],
      [960, 650, "Both", 340, 340],
      [960, 650, "Canvas", 340, 340],
    ] as const;
    for (const side of ["right", "left"]) {
      for (const [width, height, view, document, chat] of all) {
        await app.resize(width, height);
        await has(app, view, true);
        if (view === "Both") await pull(app, "document", document - wide(app, "document"));
        await pull(app, "chat", wide(app, "chat") - chat);
        if (!app.find(".palette")) await app.press(app.button("Pieces"));
        if (!app.find(`.palette.${side}`)) await app.press(app.find(".palette .to-side")!);
        const at = `${width}, ${view}, ${both(app)}, pieces at the ${side}`;
        await b.hand.key("r");
        for (const [n, name] of ["stroke", "background"].entries()) {
          app.all(".App-menu__left .active-color")[n]!.click();
          await until("window of colours", () => app.find(".color-picker-content"));
          await whole(`${at}, the colours of the ${name}`, ".color-picker-content");
          app.key("Escape");
          await until("end of the colours", () => !app.find(".color-picker-content"));
        }
        await b.hand.key("t");
        await b.hand.quiet(100);
        app.find('.App-menu__left [data-testid="font-family-show-fonts"]')!.click();
        await until("window of fonts", () => app.find(".properties-content"));
        await whole(`${at}, the fonts`, ".properties-content");
        app.key("Escape");
        await until("end of the fonts", () => !app.find(".properties-content"));
        // The heads of an arrow open under their button, inside the panel of styles: another window than the two above.
        await b.hand.key("a");
        await b.hand.quiet(100);
        const head = [...app.all(".App-menu__left fieldset").find((each) => each.textContent!.startsWith("Arrowheads"))!.querySelectorAll("button")].at(-1)!;
        head.scrollIntoView({ block: "nearest" });
        head.click();
        await until("window of arrowheads", () => app.find(".picker"));
        await whole(`${at}, the arrowheads`, ".picker");
        app.key("Escape");
        await until("end of the arrowheads", () => !app.find(".picker"));
        await b.hand.key("v");
        await app.press(app.find('[data-testid="main-menu-trigger"]')!);
        await until("menu", () => app.find(".dropdown-menu"));
        await whole(`${at}, the menu`, ".dropdown-menu");
        await app.press(app.find('[data-testid="main-menu-trigger"]')!);
      }
    }
  });
};

export const EDGES: Readonly<Record<string, Scenario>> = { edges: inTurn(byHand, byKeys), "edges over": overCanvas, "edges windows": windows, "edges sizes": everySize, "edges menus": menus };
