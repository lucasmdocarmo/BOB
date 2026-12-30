// The changes BOB makes to Excalidraw's code as it builds: the style panel always shown, filled with the styles of
// the next shape when nothing is selected, and with a place for BOB's own section. From Owl. And, BOB's own, each arrow
// with its own grab points.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { keepStylesPanel, ownGrabPoints } from "../../scripts/excalidraw-build.mjs";

const SHOW_RULE =
  'var O9=(e,t)=>!!(!e.viewModeEnabled&&e.openDialog?.name!=="elementLinkSelector"&&(e.activeTool.type!=="custom"&&(e.editingTextElement||e.activeTool.type!=="selection"&&e.activeTool.type!=="eraser"&&e.activeTool.type!=="hand"&&e.activeTool.type!=="laser")||at(t,e).length));';
const PANEL = 'var Gc=({appState:e,elementsMap:o,renderAction:t,app:r})=>{let n=[];return et("div",{className:"panelColumn",children:e.activeTool.type})};';
const PICKS = 'var Tp=({onChange:e,type:t,activeColor:o,topPicks:r})=>{let n=["#1e1e1e"];return J("div",{className:"color-picker__top-picks",children:n.map(a=>a)})};';
const COLUMN = 'var Gc=({appState:e,elementsMap:o,renderAction:t,app:r})=>et("div",{className:"panelColumn",children:["stroke","layers"]});';

const TYPE = 'var A=R({name:"changeArrowType",label:"Change arrow types",trackEvent:!1,perform:(e,o,t,r)=>{let n=W(e);return{elements:n,by:"Excalidraw"}},PanelComponent:1});';

const counts = (dir) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".js"))
    .map((f) => keepStylesPanel(readFileSync(join(dir, f), "utf8")))
    .reduce((a, b) => ({ shown: a.shown + b.shown, styles: a.styles + b.styles, extra: a.extra + b.extra, picks: a.picks + b.picks, types: a.types + b.types }), {
      shown: 0,
      styles: 0,
      extra: 0,
      picks: 0,
      types: 0,
    });

test("the shipped Excalidraw code is changed in exactly the five places, in both builds", () => {
  for (const build of ["prod", "dev"]) {
    const found = counts(join("node_modules/@excalidraw/excalidraw/dist", build));
    assert.deepEqual(found, { shown: 1, styles: 1, extra: 1, picks: 1, types: 1 }, build);
  }
});

test("a row of colour picks takes BOB's longer list when there is one", () => {
  const { code, picks } = keepStylesPanel(PICKS);
  assert.equal(picks, 1);
  const row = new Function("J", `${code} return Tp;`)((_tag, props) => props.children)({});
  assert.deepEqual(row, ["#1e1e1e"]);
  globalThis.__bobTopPicks = (colors) => [...colors, "#e64980"];
  assert.deepEqual(new Function("J", `${code} return Tp;`)((_tag, props) => props.children)({}), ["#1e1e1e", "#e64980"]);
  delete globalThis.__bobTopPicks;
});

test("the panel carries BOB's own section when there is one, and nothing more when there is none", () => {
  const { code, extra } = keepStylesPanel(COLUMN);
  assert.equal(extra, 1);
  const panel = new Function("et", `${code} return Gc;`)((_tag, props) => props.children);
  globalThis.__bobStylesPanelExtra = () => "shapes";
  assert.deepEqual(panel({ appState: { activeTool: { type: "rectangle" }, selectedElementIds: {} } }), ["shapes", "stroke", "layers"]);
  delete globalThis.__bobStylesPanelExtra;
  assert.deepEqual(panel({ appState: { activeTool: { type: "rectangle" }, selectedElementIds: {} } }), [undefined, "stroke", "layers"]);
});

test("the style panel shows with the selection tool and nothing selected, but never in view mode", () => {
  const { code, shown } = keepStylesPanel(SHOW_RULE);
  assert.equal(shown, 1);
  const rule = new Function("at", `${code} return O9;`)(() => []);
  assert.equal(rule({ viewModeEnabled: false, activeTool: { type: "selection" } }, []), true);
  assert.equal(rule({ viewModeEnabled: true, activeTool: { type: "selection" } }, []), false);
  assert.equal(rule({ viewModeEnabled: false, openDialog: { name: "elementLinkSelector" }, activeTool: { type: "selection" } }, []), false);
});

// There the panel opens at the bottom and covers a good part of the drawing, and Excalidraw's own rule is the right one.
test("in the phone layout the panel shows when Excalidraw says so, and no more", () => {
  const { code } = keepStylesPanel(SHOW_RULE);
  const rule = (picked) => new Function("at", `${code} return O9;`)(() => picked);
  const state = (width, height, type = "selection") => ({ viewModeEnabled: false, activeTool: { type }, width, height });
  assert.equal(rule([])(state(729, 900), []), false, "narrow");
  assert.equal(rule([])(state(999, 499), []), false, "low");
  assert.equal(rule([])(state(730, 900), []), true);
  assert.equal(rule([])(state(1000, 499), []), true);
  assert.equal(rule([])(state(999, 500), []), true);
  assert.equal(rule(["a"])(state(400, 800), []), true, "something is selected");
  assert.equal(rule([])(state(400, 800, "arrow"), []), true, "a tool that draws");
});

test("with nothing selected the panel offers the next shape's styles, and a selection keeps its own", () => {
  const { code, styles } = keepStylesPanel(PANEL);
  assert.equal(styles, 1);
  const panel = new Function("et", `${code} return Gc;`)((_tag, props) => props.children);
  const tool = (type, selected = {}) => panel({ appState: { activeTool: { type }, selectedElementIds: selected } });
  assert.equal(tool("selection"), "rectangle", "nothing selected: what the next shape will look like");
  assert.equal(tool("hand"), "rectangle");
  assert.equal(tool("selection", { a: true }), "selection", "a selection shows its own styles");
  assert.equal(tool("ellipse"), "ellipse", "a drawing tool shows its own");
});

test("code that is not Excalidraw's panel is left alone", () => {
  const other = 'var x=({appState:e,elementsMap:o,renderAction:t,app:r})=>{return 1};var y=e.openDialog?.name!=="elementLinkSelector"&&(!V);';
  assert.deepEqual(keepStylesPanel(other), { code: other, shown: 0, styles: 0, extra: 0, picks: 0, types: 0 });
});

test("a change of an arrow's type is BOB's where it says so, and Excalidraw's own where it does not", () => {
  const { code, types } = keepStylesPanel(TYPE);
  assert.equal(types, 1);
  const { perform } = new Function("R", "W", `${code} return A;`)((action) => action, (all) => all);
  assert.deepEqual(perform(["a"], {}, "elbow"), { elements: ["a"], by: "Excalidraw" });
  globalThis.__bobArrowType = (all, state, type) => (state.isBobs ? [all, type] : null);
  assert.deepEqual(perform(["a"], { isBobs: true }, "elbow"), [["a"], "elbow"]);
  assert.deepEqual(perform(["a"], {}, "elbow"), { elements: ["a"], by: "Excalidraw" });
  delete globalThis.__bobArrowType;
});

const GRABS =
  "var K=class{},$n={version:null,points:[],zoom:null};" +
  "K.points=(e,t)=>$n.version===e.version&&$n.zoom===t.zoom.value?$n.points:(K.update(e,t),$n.points);" +
  "K.update=(e,t)=>{$n.points=[e.at],$n.version=e.version,$n.zoom=t.zoom.value};" +
  "K.label=(e)=>{let d=$n.points[0];return(!d||$n.version!==e.version)&&(d=e.at),d};";

test("the shipped Excalidraw code knows an arrow's grab points by their version in exactly three places, in both builds", () => {
  for (const build of ["prod", "dev"]) {
    const dir = join("node_modules/@excalidraw/excalidraw/dist", build);
    const files = readdirSync(dir).filter((f) => f.endsWith(".js"));
    assert.equal(files.reduce((sum, f) => sum + ownGrabPoints(readFileSync(join(dir, f), "utf8")).keys, 0), 3, build);
  }
});

test("two arrows of the same version have each their own grab points, and a label its own arrow's", () => {
  const [one, other] = [{ id: "a", version: 12, at: "of a" }, { id: "b", version: 12, at: "of b" }];
  const zoom = { zoom: { value: 1 } };
  const made = (code) => new Function(`${code} return K;`)();
  const asShipped = made(GRABS);
  assert.deepEqual([asShipped.points(one, zoom), asShipped.points(other, zoom), asShipped.label(other)], [["of a"], ["of a"], "of a"], "Excalidraw's fault");
  const { code, keys } = ownGrabPoints(GRABS);
  assert.equal(keys, 3);
  const K = made(code);
  assert.deepEqual([K.points(one, zoom), K.label(other), K.points(other, zoom), K.label(other)], [["of a"], "of b", ["of b"], "of b"]);
  const seen = K.points(other, zoom);
  assert.equal(K.points(other, zoom), seen, "and they are still kept");
  assert.deepEqual(K.points({ ...other, version: 13, at: "moved" }, zoom), ["moved"]);
});

test("code without the grab points is left alone", () => {
  const other = "var x={version:null,points:[]};x.version===e.version;";
  assert.deepEqual(ownGrabPoints(other), { code: other, keys: 0 });
});
