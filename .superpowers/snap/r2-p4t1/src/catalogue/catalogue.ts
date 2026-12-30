import data from "../../catalogue/catalogue.json" with { type: "json" };
import type { PackIcon } from "../api/types.ts";
import { packIcon, packIcons } from "./packs.ts";

const VENDORS = ["aws", "azure", "gcp", "cncf", "kubernetes"] as const;
type Vendor = (typeof VENDORS)[number];

export type Entry = { id: string; name: string; kind: string; vendor: Vendor | null; generic: string | null; also?: string[]; icon: string | null; pack: readonly string[]; aka: string[]; words: string[] };
type Kind = { id: string; name: string; fallback: string };
type Group = { id: string; name: string; aka: string[] };

// Names meet across vendors, so the ids of these vendors' parts begin with the vendor.
const PREFIX: Partial<Record<Vendor, string>> = { aws: "aws-", azure: "azure-", gcp: "gcp-", kubernetes: "k8s-" };
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// What canvas and library take as the file id of an icon.
const ICON = /^icon-[A-Za-z0-9_-]{1,90}$/;
const LONGEST_NAME = 60;
// An icon of a vendor's pack. The group is its maker.
const PACK_ICON = /^icon-(aws|azure|gcp|cncf)-[a-z0-9-]+$/;
// What the id of a part begins with that only a pack knows.
const EXTRA = "pack-";

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value);
const isId = (value: unknown): value is string => typeof value === "string" && ID.test(value);
const isName = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= LONGEST_NAME && value.trim() === value;
const isTexts = (value: unknown): value is string[] => Array.isArray(value) && value.every((text) => typeof text === "string");
const isPackIcons = (value: unknown): value is string[] => isTexts(value) && value.every((id) => ICON.test(id) && PACK_ICON.test(id));
const isVendor = (value: unknown): value is Vendor => VENDORS.some((vendor) => vendor === value);

/** The items of one of the file's lists, each read by `read`, which gives nothing for an item that is not whole. No id is there twice. */
function list<T extends { id: string }>(value: unknown, what: string, read: (item: Fields) => T | undefined): T[] {
  if (!Array.isArray(value)) throw new Error(`The catalogue has no list of ${what}.`);
  const seen = new Set<string>();
  return value.map((item: unknown, at) => {
    const fields: Fields = isFields(item) ? item : {};
    const whole = read(fields);
    const named = typeof fields.id === "string" ? fields.id : `number ${at + 1}`;
    if (!whole) throw new Error(`In the catalogue's ${what}, "${named}" is not whole.`);
    if (seen.has(whole.id)) throw new Error(`In the catalogue's ${what}, "${named}" is there twice.`);
    seen.add(whole.id);
    return whole;
  });
}

function readKind({ id, name, fallback }: Fields): Kind | undefined {
  return isId(id) && isName(name) && isId(fallback) ? { id, name, fallback } : undefined;
}

function readGroup({ id, name, aka }: Fields): Group | undefined {
  return isId(id) && isName(name) && isTexts(aka) ? { id, name, aka } : undefined;
}

function readEntry({ id, name, kind, vendor, generic, also, icon, pack = [], aka, words }: Fields): Entry | undefined {
  if (!isId(id) || id.startsWith(EXTRA) || !isName(name) || !isId(kind) || !isPackIcons(pack) || !isTexts(aka) || !isTexts(words)) return undefined;
  if (vendor !== null && !isVendor(vendor)) return undefined;
  if (generic !== null && !isId(generic)) return undefined;
  if (icon !== null && !(typeof icon === "string" && ICON.test(icon))) return undefined;
  // A generic part is what its technologies fall back on for an icon.
  if (generic === null && icon === null) return undefined;
  if (vendor !== null && !id.startsWith(PREFIX[vendor] ?? "")) return undefined;
  if (also !== undefined && !(isTexts(also) && also.every(isId) && generic !== null)) return undefined;
  return { id, name, kind, vendor, generic, ...(also !== undefined && { also }), icon, pack, aka, words };
}

/** A catalogue read from JSON, checked. It throws, naming the entry, when the file is not whole. `ENTRIES` and the rest come from it. */
export function checked(data: unknown): { kinds: readonly Kind[]; groups: readonly Group[]; entries: readonly Entry[] } {
  if (!isFields(data) || data.v !== 1) throw new Error("This is not a catalogue of version 1.");
  const kinds = list(data.kinds, "kinds", readKind);
  const groups = list(data.groups, "groups", readGroup);
  const entries = list(data.entries, "entries", readEntry);

  const generics = new Map(entries.filter((e) => e.generic === null).map((e) => [e.id, e]));
  for (const e of entries) {
    if (!kinds.some((k) => k.id === e.kind)) throw new Error(`The catalogue's entry "${e.id}" has no kind that exists.`);
    if (e.generic !== null && !generics.has(e.generic)) throw new Error(`The catalogue's entry "${e.id}" names a generic part that is none.`);
    if (e.also?.some((id) => id === e.generic || !generics.has(id))) throw new Error(`The catalogue's entry "${e.id}" is also something that is no other generic part.`);
  }
  for (const k of kinds) {
    if (generics.get(k.fallback)?.kind !== k.id) throw new Error(`The catalogue's kind "${k.id}" falls back on no generic part of its own.`);
  }
  return { kinds, groups, entries };
}

const catalogue = checked(data);
export const KINDS = catalogue.kinds;
export const GROUPS = catalogue.groups;
export const ENTRIES = catalogue.entries;

const BY_ID = new Map(ENTRIES.map((e) => [e.id, e]));
export function entry(id: string): Entry | undefined {
  return BY_ID.get(id) ?? (isExtra(id) ? extraById().get(id) : undefined);
}

/** The types that a part is of: its own first, and then what it is used as too. A generic part is its own type. */
export const typesOf = (e: Entry): string[] => [e.generic ?? e.id, ...(e.also ?? [])];

/** A part that was placed as one that only a pack knows. A later catalogue may have named its icon. */
export const isExtra = (id: string): boolean => id.startsWith(EXTRA);

/** What a piece remembers as its technology's name: none for a generic part, which an extra is not though it has no generic part. */
export const technologyOf = (e: Entry): string | null => (e.generic === null && !isExtra(e.id) ? null : e.name);

// The icons that an entry speaks for.
const NAMED = new Set(ENTRIES.flatMap((e) => e.pack));

type Extras = { of: readonly PackIcon[]; list: readonly Entry[]; byId: ReadonlyMap<string, Entry> };
let found: Extras | undefined;

/** Worked out once for each list of the store. */
function worked(): Extras {
  const of = packIcons();
  if (found?.of === of) return found;
  const all = of.flatMap(({ id, name }): Entry[] => {
    const maker = PACK_ICON.exec(id)?.[1];
    if (!isVendor(maker)) return [];
    return [{ id: EXTRA + id.slice("icon-".length), name, kind: "unknown", vendor: maker, generic: null, icon: id, pack: [], aka: [], words: [] }];
  });
  // By id every one of them: a board can hold a part that the catalogue has named since.
  const list = all.filter((e) => e.icon !== null && !NAMED.has(e.icon));
  found = { of, list, byId: new Map(all.map((e) => [e.id, e])) };
  return found;
}

const extraById = () => worked().byId;

/** The packs' icons that no entry names, each as a part of its own. */
export function extras(): readonly Entry[] {
  return worked().list;
}

/** Generic parts come first, then products, CNCF projects, Kubernetes and cloud services. */
function rank(e: Entry): number {
  if (e.generic === null) return 0;
  if (e.vendor === null) return 1;
  if (e.vendor === "cncf") return 2;
  return e.vendor === "kubernetes" ? 3 : 4;
}

/** The order of entries that are otherwise equal: by rank, then by name. */
export function order(a: Entry, b: Entry): number {
  return rank(a) - rank(b) || a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id, "en");
}

/** What a piece remembers of its entry, so that it still says what it is when the entry is gone. */
export type Known = { catalogue: string; kind: string; generic: string | null };

/** The generic part a piece belongs to: by its entry, else by what it remembers, else its kind's fallback. An extra has none, and is given as its own. */
function genericOf(of: Known): Entry | undefined {
  const found = entry(of.catalogue);
  const id = found ? (found.generic ?? found.id) : of.generic;
  const part = id === null ? undefined : entry(id);
  if (part && part.generic === null) return part;
  const fallback = KINDS.find((k) => k.id === of.kind)?.fallback;
  return fallback === undefined ? undefined : entry(fallback);
}

/** The generic part and then its technologies: products by name, then CNCF projects, Kubernetes and cloud services. For an entry that is gone: the family of what the piece remembers. An extra is a family of its own. */
export function family(of: Known): Entry[] {
  const own = isExtra(of.catalogue) ? entry(of.catalogue) : undefined;
  if (own) return [own];
  const part = genericOf(of);
  return part ? ENTRIES.filter((e) => e === part || e.generic === part.id).sort(order) : [];
}

/** The file id of the icon a piece shows: the first there is of its entry's own, its entry's in a pack that is there, its generic part's and its kind's fallback's, or "icon-unknown". While the entry is found, the catalogue counts and not what the piece remembers. */
export function iconOf(of: Known): string {
  const found = entry(of.catalogue);
  return found?.icon ?? found?.pack.find((id) => packIcon(id)) ?? genericOf(of)?.icon ?? "icon-unknown";
}

const OPEN_SECTIONS = 6;
const VENDOR_SECTIONS: readonly { id: Vendor; title: string }[] = [
  { id: "kubernetes", title: "Kubernetes" },
  { id: "aws", title: "AWS" },
  { id: "azure", title: "Azure" },
  { id: "gcp", title: "Google Cloud" },
];

/** The palette without a search: one section for each kind, holding its generic parts only, the first six open; then Kubernetes, AWS, Azure and Google Cloud, folded. */
export function sections(): { id: string; title: string; folded: boolean; entries: Entry[] }[] {
  const byKind = KINDS.map((k, at) => ({ id: k.id, title: k.name, folded: at >= OPEN_SECTIONS, entries: ENTRIES.filter((e) => e.generic === null && e.kind === k.id) }));
  const byVendor = VENDOR_SECTIONS.map(({ id, title }) => ({ id, title, folded: true, entries: ENTRIES.filter((e) => e.vendor === id) }));
  return [...byKind, ...byVendor];
}
