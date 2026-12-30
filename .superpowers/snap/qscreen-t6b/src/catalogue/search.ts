import { ENTRIES, KINDS, entry, extras, isExtra, order } from "./catalogue.ts";
import type { Entry } from "./catalogue.ts";

const VENDOR_NAMES: Record<NonNullable<Entry["vendor"]>, string> = {
  aws: "aws amazon",
  azure: "azure microsoft",
  gcp: "gcp google",
  kubernetes: "kubernetes k8s",
  cncf: "cncf",
};

const SIGNS = /[^\p{L}\p{N}]+/gu;

/**
 * The ways a text is compared, in lower case and without accents: every sign read as a space; the signs inside each
 * word dropped; and only letters and digits left. So "pub/sub", "pub sub" and "pubsub" meet.
 */
export function forms(text: string): string[] {
  const bare = text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const spaced = bare.replace(SIGNS, " ").trim();
  const closed = bare.split(/\s+/).map((word) => word.replace(SIGNS, "")).filter(Boolean).join(" ");
  const tight = spaced.replaceAll(" ", "");
  return tight ? [...new Set([spaced, closed, tight])] : [];
}

// Whether a word of the phrase, or a run of its words, begins with the typed text.
const begins = (phrase: string, typed: string) => ` ${phrase}`.includes(` ${typed}`);

// In one of the forms, every typed word must begin a word of these phrases.
const matches = (phrases: readonly string[], typed: readonly string[]) =>
  typed.some((t) => t.split(" ").every((word) => phrases.some((phrase) => begins(phrase, word))));

/** Whether a typed text finds something that has only a name, a type of group or a shape. It goes by the same rule as `search`. */
export const isNamed = (name: string, typed: string): boolean => matches(forms(name), forms(typed));

// Whether a name is just what was typed, given the typed text's forms.
const isJustThat = (name: string, asked: readonly string[]) => forms(name).some((form) => asked.includes(form));

// Whether a part that was found is an extra: an entry says so by its id, a row of the palette by what it places.
function isFromPack({ id, what }: { id?: string; what?: object }): boolean {
  const placed = what && "piece" in what ? what.piece : id;
  return typeof placed === "string" && isExtra(placed);
}

/**
 * What a typed text finds among `others`, which have only a name, together with the parts that it finds. A name that is just
 * what was typed comes first, a part's before the others', or "Cluster" would stand under everything that runs in one. Then
 * the other parts, in their order, and the rest of the others. The extras among the parts stay behind all of that, whatever
 * they are called.
 */
export function withNamed<A extends { name: string; id?: string; what?: object }, B extends { name: string }>(parts: readonly A[], others: readonly B[], typed: string): (A | B)[] {
  const asked = forms(typed);
  const exact = ({ name }: { name: string }) => isJustThat(name, asked);
  const own = parts.filter((part) => !isFromPack(part));
  const found = others.filter((other) => isNamed(other.name, typed));
  return [...own.filter(exact), ...found.filter(exact), ...own.filter((p) => !exact(p)), ...found.filter((other) => !exact(other)), ...parts.filter(isFromPack)];
}

// What is read of an entry. `others` are the further texts that find it.
function indexed(e: Entry, others: readonly string[]) {
  const name = forms(e.name);
  const aka = e.aka.flatMap(forms);
  const words = e.words.flatMap(forms);
  const rest = [...others, e.vendor ? VENDOR_NAMES[e.vendor] : ""].flatMap(forms);
  return { entry: e, name, aka, words, all: [...name, ...aka, ...words, ...rest] };
}

type Indexed = ReturnType<typeof indexed>;

// Made once for the catalogue's entries.
const INDEX = ENTRIES.map((e) => indexed(e, [e.id, KINDS.find((k) => k.id === e.kind)?.name ?? "", entry(e.generic ?? "")?.name ?? ""]));

// And once for each list of extras. Their ids are left out, or "pack" would find them all.
let extraIndex: { of: readonly Entry[]; index: Indexed[] } | undefined;
function indexOfExtras(): Indexed[] {
  const of = extras();
  if (extraIndex?.of !== of) extraIndex = { of, index: of.map((e) => indexed(e, [])) };
  return extraIndex.index;
}

/** How good a match is, the best being 0: where the typed text as a whole was found. */
function rankOf(of: Indexed, typed: string[]): number {
  const found = (phrases: string[]) => phrases.some((phrase) => typed.some((t) => begins(phrase, t)));
  if (of.name.some((phrase) => typed.some((t) => phrase.startsWith(t)))) return 0;
  if (found(of.name)) return 1;
  if (found(of.aka)) return 2;
  if (found(of.words)) return 3;
  return 4;
}

/** Those of an index that the typed forms find, best first. */
const foundIn = (index: readonly Indexed[], typed: string[]): Entry[] =>
  index
    .filter((x) => matches(x.all, typed))
    .map((x) => ({ entry: x.entry, rank: rankOf(x, typed) }))
    .sort((a, b) => a.rank - b.rank || order(a.entry, b.entry))
    .map((x) => x.entry);

/**
 * The entries a typed text finds, best first, and after all of them the extras, at most `limit` together. An extra whose whole
 * name was typed has its place however many entries there are; the others get the room that the entries leave. Capitals,
 * accents and signs do not matter.
 */
export function search(text: string, limit = 30): Entry[] {
  const typed = forms(text);
  const added = foundIn(indexOfExtras(), typed);
  const named = added.filter((e) => isJustThat(e.name, typed));
  const entries = foundIn(INDEX, typed).slice(0, Math.max(0, limit - named.length));
  return [...entries, ...named, ...added.filter((e) => !named.includes(e))].slice(0, limit);
}
