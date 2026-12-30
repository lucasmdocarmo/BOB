import assert from "node:assert/strict";
import { test } from "node:test";
import { ENTRIES, GROUPS, KINDS, checked, entry, family, iconOf, sections } from "../../src/catalogue/catalogue.ts";
import { isNamed, search, withNamed } from "../../src/catalogue/search.ts";
import { SHAPES } from "../../src/pieces/shapes.ts";

test("the catalogue is whole", () => {
  const ids = ENTRIES.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(KINDS.map((k) => k.id), ["edge", "entry", "compute", "data", "cache", "messaging", "processing", "observability", "security", "flowchart"]);
  assert.deepEqual(GROUPS.map((g) => g.id), ["region", "zone", "vpc", "subnet", "cluster", "node-pool", "boundary", "plain"]);
  for (const e of ENTRIES) {
    assert.match(e.id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(e.name.trim() === e.name && e.name.length > 0 && e.name.length <= 60, e.id);
    assert.ok(KINDS.some((k) => k.id === e.kind), e.id);
    if (e.generic === null) assert.ok(e.icon, `${e.id} is a generic part and needs an icon`);
    else assert.equal(entry(e.generic)?.generic, null, `${e.id} names a generic part that is none`);
    if (e.icon !== null) assert.match(e.icon, /^icon-[A-Za-z0-9_-]{1,90}$/);
  }
  for (const k of KINDS) assert.deepEqual([entry(k.fallback)?.generic, entry(k.fallback)?.kind], [null, k.id], k.id);
});
test("a catalogue that is not whole is refused, with the entry's name", () => {
  const good = { v: 1, kinds: [{ id: "cache", name: "Cache", fallback: "cache" }], groups: [], entries: [{ id: "cache", name: "Cache", kind: "cache", vendor: null, generic: null, icon: "icon-cache", aka: [], words: [] }] };
  assert.equal(checked(good).entries.length, 1);
  const bad = (change) => ({ ...good, entries: [{ ...good.entries[0], ...change }] });
  for (const change of [{ kind: "nope" }, { vendor: "ibm" }, { generic: "missing" }, { icon: "picture.svg" }, { id: "Cache" }, { aka: "redis" }]) assert.throws(() => checked(bad(change)), /cache/i);
  assert.throws(() => checked({ ...good, entries: [...good.entries, ...good.entries] }), /cache/);
  assert.throws(() => checked("text"));
});

test("it holds what the design names", () => {
  const parts = ["browser", "mobile", "dns", "cdn", "firewall", "api-gateway", "load-balancer", "reverse-proxy", "ingress", "service", "worker", "scheduled-job", "batch-job", "function", "container",
    "sql", "document-db", "key-value", "wide-column", "graph-db", "search", "time-series", "vector-db", "object-storage", "warehouse", "cache", "queue", "event-log", "pubsub",
    "stream-processing", "batch-processing", "metrics", "logs", "traces", "dashboards", "alerts", "sign-in", "permissions", "secrets", "keys",
    "flow-start", "flow-step", "flow-decision", "flow-data", "flow-document", "flow-note"];
  for (const id of parts) assert.equal(entry(id)?.generic, null, id);
  for (const vendor of ["aws", "azure", "gcp"]) {
    const count = ENTRIES.filter((e) => e.vendor === vendor).length;
    assert.ok(count >= 35 && count <= 50, `${vendor}: ${count}`);
    assert.ok(ENTRIES.filter((e) => e.vendor === vendor).every((e) => e.icon === null && e.generic !== null), vendor);
  }
  assert.equal(ENTRIES.filter((e) => e.vendor === "kubernetes").length, 41);
  assert.ok(ENTRIES.filter((e) => e.icon?.startsWith("icon-si-")).length >= 60);
  assert.ok(ENTRIES.filter((e) => e.vendor === "cncf").length >= 20);
});

test("a piece always has an icon to show", () => {
  assert.equal(iconOf({ catalogue: "redis", kind: "cache", generic: "cache" }), "icon-si-redis");
  assert.equal(iconOf({ catalogue: "memcached", kind: "cache", generic: "cache" }), "icon-cache");     // call 7 of the overview
  assert.equal(iconOf({ catalogue: "cache", kind: "cache", generic: null }), "icon-cache");
  assert.equal(iconOf({ catalogue: "gone", kind: "data", generic: "sql" }), "icon-sql");               // the entry is gone: what the piece remembers
  assert.equal(iconOf({ catalogue: "gone", kind: "data", generic: "gone too" }), "icon-database");     // the fallback of its kind
  assert.equal(iconOf({ catalogue: "gone", kind: "no such kind", generic: null }), "icon-unknown");
  assert.equal(iconOf({ catalogue: "redis", kind: "wrong", generic: "wrong" }), "icon-si-redis");      // the catalogue counts while the entry is found
});

test("a piece can be switched within its family", () => {
  assert.equal(family({ catalogue: "redis", kind: "cache", generic: "cache" })[0].id, "cache");
  assert.ok(family({ catalogue: "cache", kind: "cache", generic: null }).some((e) => e.id === "redis"));
  assert.equal(family({ catalogue: "gone", kind: "data", generic: "sql" })[0].id, "sql");
  assert.deepEqual(family({ catalogue: "gone", kind: "no such kind", generic: null }), []);
});

test("the palette shows the generic parts by kind and folds the long lists", () => {
  const all = sections();
  assert.deepEqual(all.map((s) => [s.id, s.folded]), [["edge", false], ["entry", false], ["compute", false], ["data", false], ["cache", false], ["messaging", false],
    ["processing", true], ["observability", true], ["security", true], ["flowchart", true], ["kubernetes", true], ["aws", true], ["azure", true], ["gcp", true]]);
  assert.ok(all.slice(0, 10).every((s) => s.entries.every((e) => e.generic === null && e.kind === s.id)));
  assert.deepEqual(all.find((s) => s.id === "cache").entries.map((e) => e.id), ["cache"]);
});

// search
test("search finds by name, other names and words", () => {
  assert.equal(search("redis")[0].id, "redis");
  assert.equal(search("REDIS")[0].id, "redis");
  assert.equal(search("postgres")[0].id, "postgresql");
  assert.equal(search("s3")[0].vendor, "aws");
  assert.ok(search("queue").slice(0, 3).some((e) => e.id === "queue"));
  assert.ok(search("key value").some((e) => e.id === "key-value"));
  assert.equal(search("pub/sub")[0].id, search("pubsub")[0].id);
  const cache = search("cache").map((e) => e.id);
  assert.equal(cache[0], "cache");
  assert.ok(cache.includes("redis"));                                // the name of its generic part finds a technology
  assert.ok(search("amazon").every((e) => e.vendor === "aws") && search("amazon").length > 0);
});
test("a group type or a shape is found by its name as a part is", () => {
  assert.ok(isNamed("Availability zone", "avail"));
  assert.ok(isNamed("Availability zone", "zone avail"), "in any order, as search finds \"value key\"");
  assert.ok(search("value key").some((e) => e.id === "key-value"));
  assert.ok(isNamed("Titled box", "titledbox") && isNamed("Titled box", "TITLED-BÓX"));
  assert.ok(!isNamed("Titled box", "ox"), "only from where a word begins");
  assert.ok(!isNamed("Titled box", "box red") && !isNamed("Titled box", " ") && !isNamed("Titled box", "/"));
});
test("a name that is just what was typed comes first, a part's before a group type's or a shape's, and then the other parts before the other groups and shapes", () => {
  const others = [...GROUPS, ...SHAPES];
  const found = (typed) => withNamed(search(typed), others, typed);
  const other = (name) => others.find((one) => one.name === name);
  for (const [typed, name] of [["cluster", "Cluster"], ["region", "Region"], ["zone", "Zone"], ["VPC", "VPC"], ["vpc", "VPC"], ["Node-Pool", "Node pool"], ["titledbox", "Titled box"]])
    assert.deepEqual(found(typed), [other(name), ...search(typed)], `${typed}: the group or the shape, and then the parts in their order`);
  for (const [typed, name] of [["service", "Service boundary"], ["data", "Data store"], ["node", "Node pool"], ["box", "Titled box"]])
    assert.deepEqual(found(typed), [...search(typed), other(name)], `${typed}: the parts in their order, and then the group or the shape`);
  assert.equal(found("service")[0], entry("service"));
  // Both a part and a shape are called just that.
  const users = search("user");
  const exact = users.filter((e) => e.name === "User");
  assert.equal(users[0], exact[0]);
  assert.deepEqual(found("user"), [...exact, other("User"), ...users.filter((e) => e.name !== "User")]);
  for (const [typed, name] of [["secret", "Secret"], ["clusterrole", "ClusterRole"]]) {
    assert.equal(found(typed)[0].name, name, `${typed}: not another name that begins with it`);
    assert.equal(found(typed).length, search(typed).length);
  }
  assert.deepEqual(found("redis"), search("redis"));
  assert.deepEqual(found("/"), []);
});
test("search takes anything typed", () => {
  for (const typed of ["", "   ", "(", "[a-z", "\\", "*", "é", "a".repeat(500)]) assert.ok(Array.isArray(search(typed)));
  assert.deepEqual(search(""), []);
  assert.ok(search("a").length <= 30 && search("a", 5).length === 5);
});

test("a catalogue that breaks one of the other rules is refused too", () => {
  const part = { id: "cache", name: "Cache", kind: "cache", vendor: null, generic: null, icon: "icon-cache", aka: [], words: [] };
  const good = { v: 1, kinds: [{ id: "cache", name: "Cache", fallback: "cache" }], groups: [], entries: [part] };
  const also = (change) => ({ ...good, entries: [part, { ...part, id: "other", generic: "cache", ...change }] });
  assert.equal(checked(also({})).entries.length, 2);
  for (const change of [{ name: "" }, { name: " Other" }, { name: "o".repeat(61) }, { generic: null, icon: null }, { vendor: "aws" }, { vendor: "kubernetes" }, { words: [1] }])
    assert.throws(() => checked(also(change)), /other/);
  assert.throws(() => checked({ ...good, v: 2 }), /version 1/);
  assert.throws(() => checked({ ...good, kinds: [{ id: "cache", name: "Cache", fallback: "gone" }] }), /cache/);
});

test("a family and a search list products before CNCF projects, Kubernetes and cloud services", () => {
  const rank = (e) => [null, "cncf", "kubernetes"].indexOf(e.vendor) + 1 || 4;
  for (const part of ENTRIES.filter((e) => e.generic === null)) {
    const ranks = family({ catalogue: part.id, kind: part.kind, generic: null }).slice(1).map(rank);
    assert.deepEqual(ranks, [...ranks].sort(), part.id);
  }
  assert.equal(search("pub sub")[0].id, search("pubsub")[0].id);
});

test("the icons a pack has for an entry are pack ids, and no two entries have the same first one", () => {
  const firsts = [];
  for (const e of ENTRIES) {
    for (const id of e.pack) assert.match(id, /^icon-(aws|azure|gcp|cncf)-[a-z0-9-]+$/, e.id);
    if (e.pack.length) firsts.push(e.pack[0]);
  }
  assert.equal(new Set(firsts).size, firsts.length);
  assert.equal(firsts.length, 211);
  for (const e of ENTRIES.filter((e) => e.vendor === "gcp" && e.id !== "gcp-managed-kafka")) {
    assert.ok(e.pack.length > 0, e.id);
    for (const id of e.pack) assert.match(id, /^icon-gcp-/, e.id);
  }
});

test("a catalogue that names an icon of a pack wrongly, or an id that is a pack's, is refused", () => {
  const part = { id: "cache", name: "Cache", kind: "cache", vendor: null, generic: null, icon: "icon-cache", aka: [], words: [] };
  const good = { v: 1, kinds: [{ id: "cache", name: "Cache", fallback: "cache" }], groups: [], entries: [part] };
  const also = (change) => ({ ...good, entries: [part, { ...part, id: "other", generic: "cache", ...change }] });
  assert.deepEqual(checked(good).entries[0].pack, []);
  assert.deepEqual(checked(also({ pack: ["icon-aws-amazon-ec2"] })).entries[1].pack, ["icon-aws-amazon-ec2"]);
  for (const change of [{ pack: "x" }, { pack: ["icon-cache"] }, { pack: null }, { pack: [`icon-aws-${"a".repeat(90)}`] }]) assert.throws(() => checked(also(change)), /other/);
  assert.throws(() => checked(also({ id: "pack-x" })), /pack-x/);
});
