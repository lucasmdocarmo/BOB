import { test } from "node:test";
import assert from "node:assert/strict";
import { forDrawing, inTextField, keepKeys, onControl, onLayer, onQuestion, ownFiles, picturesInUse, storedLook } from "../../src/canvas/scene.ts";

test("only pictures still on the board are kept", () => {
  const file = (id) => ({ id, mimeType: "image/png", dataURL: `data:image/png;base64,${id}` });
  const files = { a: file("a"), b: file("b"), c: file("c") };
  const elements = [
    { type: "image", fileId: "a" },
    { type: "image", fileId: "a" },
    { type: "image", fileId: "b", isDeleted: true },
    { type: "image", fileId: "missing" },
    { type: "image", fileId: null },
    { type: "rectangle" },
  ];
  assert.deepEqual(picturesInUse(elements, files), [{ file_id: "a", mime: "image/png", data_url: "data:image/png;base64,a" }]);
});

test("a stored scene has the look of its background, before any canvas shows it", () => {
  const scene = (appState) => JSON.stringify({ elements: [], appState });
  assert.equal(storedLook(scene({ viewBackgroundColor: "#ffffff" })), "light");
  assert.equal(storedLook(scene({ viewBackgroundColor: "#121212" })), "dark");
  assert.equal(storedLook(scene({ viewBackgroundColor: "#0b1f3a" })), "dark");
  // Excalidraw shows a scene that names no background on white.
  for (const appState of [undefined, null, {}]) assert.equal(storedLook(scene(appState)), "light");
  assert.equal(storedLook(""), "light", "a board never drawn on");
  for (const none of ["{", "null broken"]) assert.equal(storedLook(none), "dark");
});

test("an icon is not a picture of the board", () => {
  const files = { "icon-cache": { id: "icon-cache", mimeType: "image/svg+xml", dataURL: "data:," }, abc: { id: "abc", mimeType: "image/png", dataURL: "data:," } };
  const elements = [{ type: "image", fileId: "icon-cache" }, { type: "image", fileId: "abc" }];
  assert.deepEqual(picturesInUse(elements, files).map((f) => f.file_id), ["abc"]);
  assert.deepEqual(ownFiles(["icon-cache", "abc", "icon-si-redis"]), ["abc"]);
});

// Node has no page: a stand-in for its elements, which know what they are and what they lie in.
function onPage(run) {
  class Element {
    constructor(self, ...around) {
      Object.assign(this, { self, around });
    }
    matches(selector) {
      return selector.split(", ").includes(this.self);
    }
    closest(selector) {
      if (this.matches(selector)) return this;
      const [next, ...more] = this.around;
      return next ? new Element(next, ...more).closest(selector) : null;
    }
  }
  const body = new Element("body");
  Object.assign(globalThis, { Element, document: { body } });
  try {
    run(Element, body);
  } finally {
    delete globalThis.Element;
    delete globalThis.document;
  }
}

test("a key is meant for the drawing on the page itself and inside Excalidraw, not on BOB's own buttons", () => {
  onPage((Element, body) => {
    assert.equal(forDrawing(body), true);
    assert.equal(forDrawing(new Element("canvas", ".excalidraw", "body")), true);
    assert.equal(forDrawing(new Element("button", ".bar", "body")), false);
    assert.equal(forDrawing(null), false);
  });
});

test("Enter presses the control that has the focus, one of Excalidraw's too", () => {
  onPage((Element, body) => {
    const inside = (self, ...around) => new Element(self, ...around, ".excalidraw", "body");
    // Excalidraw's tools are radio inputs, and the rows of its menus are buttons.
    for (const control of ["button", "a[href]", "select", 'input[type="radio"]', '[role="menuitem"]']) assert.equal(onControl(inside(control)), true, control);
    assert.equal(onControl(inside("svg", "button")), true);
    for (const other of ["canvas", "div"]) assert.equal(onControl(inside(other)), false, other);
    assert.equal(onControl(body), false);
    assert.equal(onControl(null), false);
    assert.equal(inTextField(inside('input[type="radio"]')), false);
  });
});

test("BOB's own parts keep every key to themselves but those with Cmd or Ctrl, and a text field in them keeps those too", () => {
  onPage((Element) => {
    const isKept = (self, held = {}) => {
      let kept = false;
      keepKeys({ target: new Element(self, ".layer", "body"), metaKey: false, ctrlKey: false, ...held, stopPropagation: () => (kept = true) });
      return kept;
    };
    assert.deepEqual(["button", "input", "textarea"].map((self) => isKept(self)), [true, true, true]);
    // Undo works from a button of the bar.
    assert.deepEqual([isKept("button", { metaKey: true }), isKept("button", { ctrlKey: true })], [false, false]);
    // In a field Cmd+Z, Cmd+A and Cmd+Backspace are for what is typed there.
    for (const field of ["input", "textarea"]) for (const held of ["metaKey", "ctrlKey"]) assert.equal(isKept(field, { [held]: true }), true, `${held} in ${field}`);
  });
});

test("a question is where the focus is, on it or on a button of it", () => {
  onPage((Element, body) => {
    const question = '[role="alertdialog"]';
    for (const at of [new Element(question, ".layer", "body"), new Element("button", question, "body")]) assert.equal(onQuestion(at), true);
    for (const other of [new Element("button", ".bar", "body"), new Element("button", '[role="dialog"]', "body"), body, null]) assert.equal(onQuestion(other), false);
  });
});

test("Escape is for what lies over the drawing when the focus is there", () => {
  onPage((Element, body) => {
    // A row of a window, a button of the bar, a button of the question.
    assert.equal(onLayer(new Element("button", ".selection-window", ".layer", ".canvas", "body")), true);
    for (const other of [new Element("canvas", ".excalidraw", ".canvas", "body"), new Element("button", ".palette", "body"), body, null]) assert.equal(onLayer(other), false);
  });
});
