// Excalidraw's parts of the build (used by vite.config.ts), copied from Owl and cut down. Plain JavaScript, so the
// type check needs no Node types; excalidraw-build.d.mts says what it exports.
import { createHash } from "node:crypto";
import { cpSync, createReadStream, existsSync, statSync } from "node:fs";
import { dirname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
/** Where Excalidraw's fonts are in the package, and where the page serves them (see src/canvas/excalidrawAssets.ts). */
const EXCALIDRAW_FONTS = resolve(ROOT, "node_modules/@excalidraw/excalidraw/dist/prod/fonts");
const FONTS_AT = "/excalidraw/fonts/";
/** The Chinese and Japanese handwriting font (13 MB) is left out: without it such text uses a system font. */
const LEFT_OUT = new Set(["Xiaolai"]);

/** Stands in for Excalidraw's Mermaid import, which is left out: large, and its parser chain has open advisories. */
export const mermaidStub = resolve(ROOT, "src/canvas/stubs/mermaidToExcalidraw.ts");

const allowed = (path) => !LEFT_OUT.has(path.split(/[\\/]/)[0] ?? "");

/** Serves Excalidraw's fonts from the page itself, so it never asks the network for them. */
export function excalidrawFonts() {
  return {
    name: "bob-excalidraw-fonts",
    configureServer(server) {
      server.middlewares.use(FONTS_AT, (req, res, next) => {
        const asked = normalize(decodeURIComponent((req.url ?? "").split("?")[0])).replace(/^[\\/]+/, "");
        const file = join(EXCALIDRAW_FONTS, asked);
        if (!asked || asked.includes("..") || !allowed(asked) || !existsSync(file) || !statSync(file).isFile()) return next();
        res.setHeader("Content-Type", "font/woff2");
        createReadStream(file).pipe(res);
      });
    },
    writeBundle(options) {
      const out = resolve(options.dir ?? resolve(ROOT, "dist"), FONTS_AT.replace(/^\//, ""));
      cpSync(EXCALIDRAW_FONTS, out, { recursive: true, filter: (src) => allowed(src.slice(EXCALIDRAW_FONTS.length + 1)) });
    },
  };
}

/** Excalidraw 0.18.1's own rule for its phone layout, on its state. `isPhone` in src/canvas/floating.ts says the same. */
const PHONE = (state) => `(${state}.width<730||${state}.height<500&&${state}.width<1000)`;

/**
 * Excalidraw shows its style panel only while a shape is selected or a drawing tool is on. BOB keeps it shown, as Owl does
 * (a button on the board hides it), so its show rule is made true outside view mode, and with nothing selected the panel
 * offers what the next shape will look like, as it does for the rectangle tool. Not in the phone layout, where the panel
 * opens over the drawing. The panel also gets a place for BOB's own sections: whatever `globalThis.__bobStylesPanelExtra()`
 * gives (src/canvas/Panel.tsx sets it), put first among the panel's parts and shown last by CSS. And each row of colour picks
 * takes the longer list that `globalThis.__bobTopPicks(colors)` gives, for a second row. A change of an arrow's type is asked of
 * `globalThis.__bobArrowType(elements, appState, type)` first (src/canvas/arrowType.ts): Excalidraw finds no way for an arrow
 * that gets right angles, and leaves it aslant. Counts say how many places changed; each must be one, or this version of Excalidraw no longer looks as expected.
 */
export function keepStylesPanel(code) {
  let shown = 0;
  let styles = 0;
  let extra = 0;
  let picks = 0;
  let types = 0;
  let out = code.replace(
    /([\w$]+)\.openDialog\?\.name\s*!==\s*"elementLinkSelector"\s*&&\s*\((?=\s*\(?\s*\1\.activeTool\.type\s*!==\s*"custom")/g,
    (found, state) => {
      shown += 1;
      return `${found}!${PHONE(state)}||`;
    },
  );
  out = out.replace(
    /\(\{\s*appState(?:\s*:\s*([\w$]+))?\s*,\s*elementsMap(?:\s*:\s*[\w$]+)?\s*,\s*renderAction(?:\s*:\s*[\w$]+)?\s*,\s*app(?:\s*:\s*[\w$]+)?\s*\}\)\s*=>\s*\{/g,
    (found, name, at, all) => {
      // Only the panel itself: the component whose body lays out the "panelColumn".
      if (!all.slice(at, at + 3000).includes('"panelColumn"')) return found;
      styles += 1;
      const s = name ?? "appState";
      return (
        `${found}if(!Object.keys(${s}.selectedElementIds||{}).length&&!${s}.editingTextElement&&!${s}.newElement&&` +
        `["selection","eraser","hand","laser","lasso"].includes(${s}.activeTool.type))` +
        `${s}={...${s},activeTool:{...${s}.activeTool,type:"rectangle"}};`
      );
    },
  );
  out = out.replace(/className:\s*"panelColumn",\s*children:\s*\[/g, (found) => {
    extra += 1;
    return `${found}globalThis.__bobStylesPanelExtra?.(),`;
  });
  out = out.replace(/(className:\s*"color-picker__top-picks",\s*children:\s*)([\w$]+)\.map\(/g, (_found, head, list) => {
    picks += 1;
    return `${head}(globalThis.__bobTopPicks?.(${list})??${list}).map(`;
  });
  const [e, s, t, a] = ["elements", "state", "type", "app"].map((name) => `(?<${name}>[\\w$]+)`);
  out = out.replace(
    new RegExp(`name:\\s*"changeArrowType",\\s*label:\\s*"[^"]*",\\s*trackEvent:\\s*(?:false|!1),\\s*perform:\\s*\\(${e},\\s*${s},\\s*${t},\\s*${a}\\)\\s*=>\\s*\\{`, "g"),
    (...found) => {
      types += 1;
      const { elements, state, type } = found.at(-1);
      return `${found[0]}const __bob=globalThis.__bobArrowType?.(${elements},${state},${type});if(__bob)return __bob;`;
    },
  );
  return { code: out, shown, styles, extra, picks, types };
}

/**
 * Excalidraw keeps the points that an arrow is pulled by for one arrow at a time, and knows that arrow only by its version and the
 * zoom. A second arrow of the same version, as two drawn alike have, was given the first one's: it could be chosen, but none of its
 * stretches pulled, and a label could go to the place of the other's. With the arrow's id in the key each has its own. `keys` says how
 * many places changed: where the points are asked for, where a label asks for them, and where they are kept.
 */
export function ownGrabPoints(code) {
  let keys = 0;
  const cache = /([\w$]+)\s*=\s*\{\s*version:\s*null,\s*points:\s*\[\],\s*zoom:\s*null\s*\}/.exec(code)?.[1];
  if (!cache) return { code, keys };
  const version = new RegExp(`(?<![\\w$.])(${cache.replaceAll("$", "\\$&")}\\.version\\s*(?:===|!==|=)\\s*)([\\w$]+)\\.version(?![\\w$])`, "g");
  const out = code.replace(version, (_found, head, arrow) => {
    keys += 1;
    return `${head}(${arrow}.id+":"+${arrow}.version)`;
  });
  return { code: out, keys };
}

/** Vite packs Excalidraw once for the dev server, and again only when a plugin has another name: so the name goes with the code. */
const CHANGES = createHash("sha256").update(`${PHONE}${keepStylesPanel}${ownGrabPoints}`).digest("hex").slice(0, 8);
const IS_EXCALIDRAW = /[\\/]@excalidraw[\\/]excalidraw[\\/]dist[\\/].*\.js(\?|$)/;

/** Applies `keepStylesPanel` and `ownGrabPoints` to Excalidraw's code, and stops the build if they did not change each place exactly once. */
export function excalidrawStylesPanel() {
  let seen = 0;
  let shown = 0;
  let styles = 0;
  let extra = 0;
  let picks = 0;
  let types = 0;
  let keys = 0;
  return {
    name: `bob-excalidraw-styles-panel-${CHANGES}`,
    buildStart() {
      seen = shown = styles = extra = picks = types = keys = 0;
    },
    transform(code, id) {
      if (!IS_EXCALIDRAW.test(id)) return null;
      seen += 1;
      const done = keepStylesPanel(code);
      shown += done.shown;
      styles += done.styles;
      extra += done.extra;
      picks += done.picks;
      types += done.types;
      const own = ownGrabPoints(done.code);
      keys += own.keys;
      return own.code === code ? null : { code: own.code, map: null };
    },
    buildEnd() {
      // A build that never touched Excalidraw (the dev server's own, which uses the pre-bundled copy) has nothing to check.
      if (seen > 0 && (shown !== 1 || styles !== 1 || extra !== 1 || picks !== 1 || types !== 1)) {
        this.error(`Excalidraw's style panel was changed in ${shown}, ${styles}, ${extra}, ${picks} and ${types} places, not once each: has its version moved?`);
      }
      if (seen > 0 && keys !== 3) this.error(`Excalidraw's grab points of an arrow were changed in ${keys} places, not 3: has its version moved?`);
    },
  };
}
