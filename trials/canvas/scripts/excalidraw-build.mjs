// Excalidraw's parts of the build (used by vite.config.ts), copied from Owl and cut down. Plain JavaScript, so the
// type check needs no Node types; excalidraw-build.d.mts says what it exports.
import { cpSync, createReadStream, existsSync, statSync } from "node:fs";
import { dirname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
/** Where Excalidraw's fonts are in the package, and where the page serves them (see src/excalidrawAssets.ts). */
const EXCALIDRAW_FONTS = resolve(ROOT, "node_modules/@excalidraw/excalidraw/dist/prod/fonts");
const FONTS_AT = "/excalidraw/fonts/";
/** The Chinese and Japanese handwriting font (13 MB) is left out: without it such text uses a system font. */
const LEFT_OUT = new Set(["Xiaolai"]);

/** Stands in for Excalidraw's Mermaid import, which is left out: large, and its parser chain has open advisories. */
export const mermaidStub = resolve(ROOT, "src/stubs/mermaidToExcalidraw.ts");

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
