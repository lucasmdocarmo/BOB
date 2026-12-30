import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TILES, brand, kubernetes, own, packed } from "../../scripts/icons.mjs";
import { ENTRIES } from "../../src/catalogue/catalogue.ts";
import { ICONS } from "../../src/catalogue/icons.gen.ts";
import { iconFile, iconSvg, iconUrl } from "../../src/catalogue/icons.ts";

const START = /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="192" height="192" viewBox="[-0-9. ]+">/;

test("every icon the catalogue names is there", () => {
  for (const id of [...ENTRIES.map((e) => e.icon).filter(Boolean), "icon-unknown"]) assert.ok(ICONS[id], id);
});

test("every icon is a plain picture of 192 by 192", () => {
  for (const [id, svg] of Object.entries(ICONS)) {
    assert.match(id, /^icon-[A-Za-z0-9_-]{1,90}$/);
    assert.match(svg, START, id);
    assert.match(svg, /^[\x20-\x7e\n]*$/, id);
    assert.doesNotMatch(svg, /<script|<foreignObject|<image|<a[\s>]|<style|\son[a-z]+\s*=|href|@import|javascript:/i, id);
    assert.doesNotMatch(svg.replaceAll("url(#", ""), /url\(/i, id);
  }
});

test("all icons together stay small", () => {
  assert.ok(Object.values(ICONS).join("").length < 700_000);
});

test("the packed file is what the script writes", () => {
  assert.equal(readFileSync(new URL("../../src/catalogue/icons.gen.ts", import.meta.url), "utf8"), packed(fileURLToPath(new URL("../..", import.meta.url))));
});

test("an id without an icon shows the unknown one", () => {
  assert.equal(iconSvg("icon-nope"), ICONS["icon-unknown"]);
  assert.ok(iconUrl("icon-cache").startsWith("data:image/svg+xml;base64,"));
  assert.deepEqual(Object.keys(iconFile("icon-cache")), ["id", "mimeType", "dataURL", "created"]);
});

test("a file that is more than a drawing is refused", () => {
  const mark = '<svg role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><title>X</title><path d="M0 0h24v24H0z"/></svg>';
  assert.match(brand(mark, "DC382D"), START);
  assert.match(brand(mark, "DC382D"), /fill="#ffffff"/);
  assert.match(brand(mark, "FFDD00"), /fill="#1b1b1f"/);
  for (const bad of [mark.replace("<path", "<script>1</script><path"), mark.replace("<path", '<path onload="x()"'), mark.replace("M0 0", "M0 0<"), "not an svg"]) assert.throws(() => brand(bad, "DC382D"));
  assert.throws(() => brand(mark, "red"));
  assert.throws(() => own('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><image href="http://x/y.png"/></svg>', "#4263eb"));
  const k8s = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="0 0 18.04 17.5"><metadata>x</metadata><path inkscape:label="a" id="p" d="M0 0h1" style="fill:#326ce5"/></svg>';
  assert.doesNotMatch(kubernetes(k8s), /metadata|inkscape|id=/);
  assert.match(kubernetes(k8s), /viewBox="-?[0-9.]+ -?[0-9.]+ 18\.04 18\.04"/);
  assert.throws(() => kubernetes(k8s.replace("<path", '<use href="http://x/y.svg#a"/><path')));
});

test("every tile colour stands out from both boards and under the white lines", () => {
  const light = (colour) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
  assert.equal(Object.keys(TILES).length, 10);
  for (const [kind, colour] of Object.entries(TILES)) {
    for (const board of ["#121212", "#ffffff"]) assert.ok(contrast(colour, board) >= 3, `${kind} on ${board}`);
    assert.ok(contrast(colour, "#ffffff") >= 4.5, `white on ${kind}`);
  }
});
