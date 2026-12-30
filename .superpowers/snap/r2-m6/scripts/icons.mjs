// Packs icons/ into src/catalogue/icons.gen.ts. The files were fetched from outside: each reader
// checks the whole text against what it allows, and throws at anything else.
//   node scripts/icons.mjs           writes the file
//   node scripts/icons.mjs --check   writes nothing, ends with 1 when the file differs
import { readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const GENERATED = "src/catalogue/icons.gen.ts";
const SVG = "http://www.w3.org/2000/svg";

/** Tile colours of BOB's own icons: at least 3 to 1 against both boards, 4.5 to 1 under white. */
export const TILES = {
  edge: "#456c94",
  entry: "#6d4fd0",
  compute: "#3f63dc",
  data: "#2f7d46",
  cache: "#b0396f",
  messaging: "#7d6e00",
  processing: "#a8501a",
  observability: "#23808a",
  security: "#8a4fa3",
  flowchart: "#6b6a66",
};

const refuse = (why) => {
  throw new Error(why);
};

const picture = (viewBox, inside) => `<svg xmlns="${SVG}" width="192" height="192" viewBox="${viewBox}">${inside}</svg>`;

const tile = (colour, inside) =>
  picture("0 0 48 48", `<rect x="1" y="1" width="46" height="46" rx="11" fill="${colour}" stroke="#8a8a8a" stroke-opacity="0.7"/>${inside}`);

// --- A strict reader of XML: declaration, comments, tags and text, nothing else. ---

const TOKEN =
  /<!--[\s\S]*?-->|<\/([A-Za-z][\w:.-]*)\s*>|<([A-Za-z][\w:.-]*)((?:\s+[A-Za-z_][\w:.-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>|([^<]+)/y;
const ATTRIBUTE = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/g;
const DECLARATION = /^<\?xml\s[^<>?]*\?>/;

/** The root element of a file as { name, attributes, children }; a text is a string. */
function tree(text) {
  const document = { name: "", attributes: [], children: [] };
  const open = [document];
  TOKEN.lastIndex = DECLARATION.exec(text)?.[0].length ?? 0;
  while (TOKEN.lastIndex < text.length) {
    const at = TOKEN.lastIndex;
    const found = TOKEN.exec(text) ?? refuse(`not plain XML at character ${at}`);
    const [, closing, opening, attributes, selfClosing, words] = found;
    const parent = open.at(-1);
    if (words !== undefined) {
      parent.children.push(words);
    } else if (closing !== undefined) {
      if (open.length === 1 || closing !== parent.name) refuse(`</${closing}> closes nothing`);
      open.pop();
    } else if (opening !== undefined) {
      const pairs = [...attributes.matchAll(ATTRIBUTE)].map((a) => [a[1], a[2] ?? a[3]]);
      if (new Set(pairs.map(([name]) => name)).size !== pairs.length) refuse(`<${opening}> says an attribute twice`);
      const element = { name: opening, attributes: pairs, children: [] };
      parent.children.push(element);
      if (!selfClosing) open.push(element);
    }
  }
  if (open.length !== 1) refuse(`<${open.at(-1).name}> is not closed`);
  const roots = document.children.filter((child) => typeof child !== "string" || child.trim() !== "");
  if (roots.length !== 1 || roots[0].name !== "svg") refuse("not one <svg>");
  return roots[0];
}

// --- BOB's own drawings ---

const SHAPES = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"]);
const GEOMETRY = new Set(["d", "x", "y", "width", "height", "rx", "ry", "cx", "cy", "r", "x1", "y1", "x2", "y2", "points"]);
const NUMBERS = /^[MmZzLlHhVvCcSsQqTtAaEe0-9\s.,+-]*$/;
const TRANSFORM = /^\s*(?:(?:translate|scale|rotate|matrix|skewX|skewY)\([0-9eE\s.,+-]*\)[\s,]*)*$/;

/** BOB's drawing, 24 by 24, on a tile of this colour. */
export function own(svg, colour) {
  if (!/^#[0-9a-fA-F]{6}$/.test(colour)) refuse(`not a colour: ${colour}`);
  const root = tree(svg);
  const head = JSON.stringify(Object.fromEntries(root.attributes));
  if (head !== JSON.stringify({ xmlns: SVG, viewBox: "0 0 24 24" })) refuse("the root is not a plain 24 by 24 <svg>");
  const blank = (child) => typeof child === "string" && child.trim() === "";
  const shapes = root.children.filter((child) => !blank(child)).map((shape) => {
    if (typeof shape === "string") refuse("text in a drawing");
    if (!SHAPES.has(shape.name)) refuse(`<${shape.name}> is not a shape`);
    if (!shape.children.every(blank)) refuse(`<${shape.name}> holds something`);
    const attributes = shape.attributes.map(([name, value]) => {
      const form = GEOMETRY.has(name) ? NUMBERS : name === "transform" ? TRANSFORM : refuse(`attribute ${name} is not allowed`);
      if (!form.test(value)) refuse(`attribute ${name} holds more than numbers`);
      return ` ${name}="${value.replace(/\s+/g, " ").trim()}"`;
    });
    return `<${shape.name}${attributes.join("")}/>`;
  });
  if (shapes.length === 0) refuse("an empty drawing");
  const lines = 'transform="translate(9 9) scale(1.25)" fill="none" stroke="#ffffff" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"';
  return tile(colour, `<g ${lines}>${shapes.join("")}</g>`);
}

// --- Simple Icons ---

const MARK = /^<svg role="img" viewBox="0 0 24 24" xmlns="http:\/\/www\.w3\.org\/2000\/svg"><title>[^<>]*<\/title><path d="([0-9A-Za-z .,-]+)"\/><\/svg>$/;

/** How light a colour is, as contrast counts it. */
function luminance(hex) {
  const [r, g, b] = [0, 2, 4].map((i) => {
    const part = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** A Simple Icons file on a tile of the brand's colour. */
export function brand(svg, hex) {
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) refuse(`not a colour of six digits: ${hex}`);
  const [, path] = MARK.exec(svg) ?? refuse("not the form of a Simple Icons file");
  // White when it stands 3 to 1 against the brand's colour: that is how people know most marks.
  const mark = 1.05 / (luminance(hex) + 0.05) >= 3 ? "#ffffff" : "#1b1b1f";
  return tile(`#${hex}`, `<path transform="translate(10.8 10.8) scale(1.1)" fill="${mark}" d="${path}"/>`);
}

// --- Kubernetes ---

const ELEMENTS = new Set(["svg", "g", "path", "rect", "circle", "ellipse", "polygon", "polyline", "line", "text", "tspan", "defs", "linearGradient", "stop"]);
const ATTRIBUTES = new Set([
  ...GEOMETRY,
  ...["style", "transform", "text-anchor", "pointer-events", "offset", "stop-color", "stop-opacity", "fill", "stroke", "stroke-width", "gradientUnits", "gradientTransform"],
]);
const VALUE = /^[0-9A-Za-z\s.,:;()#%'+_-]*$/;

/** Inkscape's notes about the file and the metadata: they go with what is in them. */
const dropped = (name) => name === "metadata" || name.startsWith("sodipodi:") || name.startsWith("inkscape:");

function style(value) {
  const kept = value
    .split(";")
    .map((declaration) => declaration.trim())
    .filter((declaration) => declaration !== "" && !declaration.startsWith("-inkscape"))
    // A device without Arial would set the labels in a serif letter.
    .map((declaration) => (declaration === "font-family:Arial" ? "font-family:Arial,Helvetica,sans-serif" : declaration))
    .join(";");
  if (/url\((?!#)|@|\\|expression/i.test(kept)) refuse("a style reaches outside the picture");
  return kept;
}

function attribute([name, value]) {
  if (name.includes(":") || name === "id") return "";
  if (!ATTRIBUTES.has(name)) refuse(`attribute ${name} is not allowed`);
  const kept = name === "style" ? style(value) : value;
  if (!VALUE.test(kept) || /url\((?!#)|javascript:/i.test(kept)) refuse(`attribute ${name} holds what is not allowed`);
  return ` ${name}="${kept.replace(/\s+/g, " ").trim()}"`;
}

/** One element written again, with only what is allowed. */
function clean(node, parent) {
  if (typeof node === "string") {
    if (node.trim() === "") return "";
    if (parent !== "text" && parent !== "tspan") refuse("text outside a label");
    if (!/^[\x20-\x7e\n]*$/.test(node) || node.includes("&")) refuse("a label holds more than plain letters");
    return node;
  }
  if (dropped(node.name)) return "";
  // A link goes, and what it is around stays.
  if (node.name === "a") return node.children.map((child) => clean(child, parent)).join("");
  if (!ELEMENTS.has(node.name) || node.name === "svg") refuse(`<${node.name}> is not allowed`);
  const attributes = node.attributes.map(attribute).join("");
  const inside = node.children.map((child) => clean(child, node.name)).join("");
  return inside === "" ? `<${node.name}${attributes}/>` : `<${node.name}${attributes}>${inside}</${node.name}>`;
}

/** A Kubernetes file, cleaned and made square. */
export function kubernetes(svg) {
  const root = tree(svg);
  const box = new Map(root.attributes).get("viewBox")?.trim().split(/[\s,]+/).map(Number);
  if (box?.length !== 4 || !box.every(Number.isFinite) || !(box[2] > 0 && box[3] > 0)) refuse("no viewBox");
  const [x, y, width, height] = box;
  const side = Math.max(width, height);
  const square = [x - (side - width) / 2, y - (side - height) / 2, side, side].map((n) => Number(n.toFixed(6))).join(" ");
  return picture(square, root.children.map((child) => clean(child, "svg")).join(""));
}

// --- Packing ---

const json = (root, path) => JSON.parse(readFileSync(join(root, path), "utf8"));
const drawings = (root, folder) =>
  readdirSync(join(root, folder))
    .filter((file) => file.endsWith(".svg"))
    .sort()
    .map((file) => ({ name: file.slice(0, -".svg".length), path: `${folder}/${file}` }));

/** The whole text of icons.gen.ts for the repo at `root`. */
export function packed(root) {
  const { entries } = json(root, "catalogue/catalogue.json");
  const kinds = new Map(entries.filter((entry) => entry.icon).map((entry) => [entry.icon, entry.kind]));
  const colours = new Map(json(root, "icons/brands/brands.json").map((line) => [line.slug, line.hex]));
  const icons = new Map();
  const read = (folder, id, make) => {
    for (const { name, path } of drawings(root, folder)) {
      try {
        const key = id(name);
        if (icons.has(key)) refuse(`${key} is packed twice`);
        icons.set(key, make(readFileSync(join(root, path), "utf8"), name, key));
      } catch (error) {
        throw new Error(`${path}: ${error.message}`, { cause: error });
      }
    }
  };
  read("icons/own", (name) => `icon-${name}`, (svg, name, id) => {
    // The unknown icon belongs to no entry.
    const kind = name === "unknown" ? "flowchart" : (kinds.get(id) ?? refuse("no entry of the catalogue shows it"));
    return own(svg, TILES[kind] ?? refuse(`no tile colour for the kind ${kind}`));
  });
  read("icons/brands", (name) => `icon-si-${name}`, (svg, name) => brand(svg, colours.get(name) ?? refuse("no line in brands.json")));
  read("icons/kubernetes", (name) => `icon-k8s-${name}`, (svg) => kubernetes(svg));
  const lines = [...icons.keys()].sort().map((id) => `  ${JSON.stringify(id)}: ${JSON.stringify(icons.get(id))},\n`);
  return [
    "// Written by scripts/icons.mjs from icons/. Do not edit. The fetched icons are changed here: a brand\n",
    "// mark is one colour on a tile, a Kubernetes icon is cleaned and made square. See icons/NOTICE.md.\n",
    "export const ICONS: Readonly<Record<string, string>> = {\n",
    ...lines,
    "};\n",
  ].join("");
}

// Node names the module by its real path, so the path it was started by is resolved too.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const file = join(root, GENERATED);
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--check")) {
    console.error("usage: node scripts/icons.mjs [--check]");
    process.exit(2);
  }
  const text = packed(root);
  if (!args.includes("--check")) {
    writeFileSync(file, text);
  } else {
    let there = "";
    try {
      there = readFileSync(file, "utf8");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if (there !== text) {
      console.error(`${GENERATED} differs from icons/: run npm run icons`);
      process.exit(1);
    }
  }
}
