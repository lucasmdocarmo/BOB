import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { entry, extras, family, iconOf, isExtra, sections, technologyOf } from "../../src/catalogue/catalogue.ts";
import { iconSvg, iconUrl } from "../../src/catalogue/icons.ts";
import { packIcon, packIcons, setPackIcons } from "../../src/catalogue/packs.ts";
import { search, withNamed } from "../../src/catalogue/search.ts";
import { switched } from "../../src/pieces/marks.ts";

afterEach(() => setPackIcons([]));

const icon = (id, name) => ({ id, name, svg: `<svg id="${id}"/>` });
const S3 = { catalogue: "aws-s3", kind: "data", generic: "object-storage" };
const BRAKET = icon("icon-aws-amazon-braket", "Amazon Braket");
const SIMPLE_STORAGE = icon("icon-aws-amazon-simple-storage-service", "Amazon Simple Storage Service");

test("the store keeps one list until the next one is set", () => {
  setPackIcons([BRAKET]);
  const list = packIcons();
  assert.equal(packIcons(), list);
  assert.deepEqual(packIcon(BRAKET.id), BRAKET);
  assert.equal(extras(), extras(), "worked out once for one list");
  setPackIcons([]);
  assert.notEqual(packIcons(), list);
  assert.equal(packIcon(BRAKET.id), undefined);
  assert.deepEqual(extras(), []);
});

test("a service shows its own icon while its pack is there", () => {
  assert.equal(iconOf(S3), "icon-object-storage");
  setPackIcons([SIMPLE_STORAGE]);
  assert.equal(iconOf(S3), "icon-aws-amazon-simple-storage-service");
  assert.match(atob(iconUrl(iconOf(S3)).split(",")[1]), /amazon-simple-storage-service/);
  setPackIcons([]);
  assert.equal(iconOf(S3), "icon-object-storage");
});

test("the first icon there is counts", () => {
  const logs = { catalogue: "aws-cloudwatch-logs", kind: "observability", generic: "logs" };
  const whole = icon("icon-aws-amazon-cloudwatch", "Amazon CloudWatch");
  const own = icon("icon-aws-res-amazon-cloudwatch-logs", "Amazon CloudWatch Logs");
  setPackIcons([whole]);
  assert.equal(iconOf(logs), whole.id);
  setPackIcons([whole, own]);
  assert.equal(iconOf(logs), own.id);
});

test("what BOB has of its own stays", () => {
  const cache = iconSvg("icon-cache");
  setPackIcons([icon("icon-cncf-argo", "Argo"), icon("icon-cache", "Cache")]);
  assert.equal(iconOf({ catalogue: "argo", kind: entry("argo").kind, generic: entry("argo").generic }), "icon-si-argo");
  assert.equal(iconSvg("icon-cache"), cache);
  assert.deepEqual(extras(), [], "neither is a part of its own: one is argo's, the other has no maker");
});

test("an icon that no entry names is found by search, after the entries, and once", () => {
  assert.deepEqual(search("braket"), []);
  setPackIcons([BRAKET, SIMPLE_STORAGE]);
  assert.deepEqual(search("braket").map((e) => e.id), ["pack-aws-amazon-braket"]);
  assert.deepEqual(search("braket")[0], { id: "pack-aws-amazon-braket", name: "Amazon Braket", kind: "unknown", vendor: "aws", generic: null, icon: "icon-aws-amazon-braket", pack: [], aka: [], words: [] });
  const amazon = search("amazon", 100).map((e) => e.id);
  assert.equal(amazon.at(-1), "pack-aws-amazon-braket");
  assert.equal(amazon.filter(isExtra).length, 1);
  const storage = search("simple storage").map((e) => e.id);
  assert.ok(storage.includes("aws-s3"));
  assert.ok(!storage.some(isExtra));
  assert.ok(sections().every((s) => !s.entries.some((e) => isExtra(e.id))));
  setPackIcons([]);
  assert.deepEqual(search("braket"), []);
});

// A later catalogue can name an icon that a board already holds as a part of its own.
test("a piece keeps its icon when the catalogue names what only its pack knew", () => {
  setPackIcons([SIMPLE_STORAGE]);
  const id = "pack-aws-amazon-simple-storage-service";
  const known = { catalogue: id, kind: "unknown", generic: null };
  assert.equal(iconOf(known), SIMPLE_STORAGE.id);
  assert.equal(entry(id)?.name, SIMPLE_STORAGE.name);
  assert.deepEqual(family(known), [entry(id)]);
  assert.deepEqual(extras(), [], "the palette and the search have it from the catalogue");
  const found = search("simple storage").map((e) => e.id);
  assert.ok(found.includes("aws-s3") && !found.includes(id));
});

test("an icon of the resource set is Amazon's", () => {
  setPackIcons([icon("icon-aws-res-amazon-braket-simulator", "Amazon Braket Simulator")]);
  assert.deepEqual(extras().map((e) => [e.id, e.vendor]), [["pack-aws-res-amazon-braket-simulator", "aws"]]);
});

test("a piece of such an icon says what it is, also when the pack is gone", () => {
  setPackIcons([BRAKET, SIMPLE_STORAGE]);
  const braket = entry("pack-aws-amazon-braket");
  const known = { catalogue: braket.id, kind: braket.kind, generic: braket.generic };
  assert.equal(technologyOf(braket), "Amazon Braket");
  assert.equal(technologyOf(entry("cache")), null);
  assert.equal(technologyOf(entry("aws-s3")), "Amazon S3");
  assert.equal(iconOf(known), BRAKET.id);
  assert.deepEqual(family(known), [braket]);

  const body = { v: 1, role: "body", owner: "o", catalogue: "cache", kind: "cache", generic: null, technology: null, label: "Cache", note: "" };
  const there = switched(body, braket, entry("cache"));
  assert.deepEqual([there.catalogue, there.technology, there.label], [braket.id, "Amazon Braket", "Amazon Braket"]);
  const on = switched(there, entry("aws-s3"), braket);
  assert.deepEqual([on.technology, on.label], ["Amazon S3", "Amazon S3"]);

  setPackIcons([]);
  assert.equal(entry(braket.id), undefined);
  assert.equal(iconOf(known), "icon-unknown");
  assert.deepEqual(family(known), []);
  // The pack is gone, and with it the entry: what the piece remembers still tells its own name from the learner's.
  assert.equal(switched(there, entry("aws-s3"), undefined).label, "Amazon S3");
});

// As the palette makes its rows: the name, and what is placed. The entry's id is in there alone.
const rows = (entries) => entries.map((e) => ({ name: e.name, what: { piece: e.id } }));

test("an extra of the very name typed stays behind every part of the catalogue, also with the groups and the shapes", () => {
  setPackIcons([icon("icon-aws-res-disk", "Disk"), icon("icon-aws-res-email", "Email")]);
  const others = [{ name: "Email" }, { name: "Email list" }];
  for (const [typed, id] of [["disk", "pack-aws-res-disk"], ["email", "pack-aws-res-email"]]) {
    const parts = search(typed);
    assert.ok(parts.length > 1 && parts.at(-1).id === id, typed);
    const whole = withNamed(parts, others, typed);
    assert.equal(whole.at(-1).id, id, typed);
    assert.equal(whole.length, parts.length + (typed === "email" ? 2 : 0));
    const shown = withNamed(rows(parts), others, typed);
    assert.equal(shown.at(-1).what?.piece, id, typed);
  }
  // A group or a shape of that name keeps its place among the parts.
  assert.equal(withNamed(search("email"), others, "email")[0], others[0]);
});

test("an extra whose whole name is typed has a place however many entries there are", () => {
  const entries = search("database").map((e) => e.id);
  assert.equal(entries.length, 30);
  setPackIcons([icon("icon-aws-res-database", "Database"), icon("icon-aws-res-database-proxy", "Database Proxy")]);
  const found = search("database", 30).map((e) => e.id);
  assert.deepEqual(found, [...entries.slice(0, 29), "pack-aws-res-database"]);
  assert.deepEqual(search("Data-base", 30).filter((e) => isExtra(e.id)).map((e) => e.id), ["pack-aws-res-database"], "compared as names are");
  assert.equal(search("database", 1)[0].id, "pack-aws-res-database");
  assert.equal(search("database", 0).length, 0);
  // With room to spare all of them are there, the very name first.
  assert.deepEqual(search("database", 1000).filter((e) => isExtra(e.id)).map((e) => e.id), ["pack-aws-res-database", "pack-aws-res-database-proxy"]);
});
