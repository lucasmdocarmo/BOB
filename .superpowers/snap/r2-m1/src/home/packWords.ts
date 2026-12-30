// What the section "Icon packs" on Home says about a pack.
import type { IconPack, PackAdded } from "../api/types.ts";
import { dayText } from "./when.ts";

/** How many of the icons that were left out are named. */
const NAMED = 5;

const iconsText = (n: number) => `${n} ${n === 1 ? "icon" : "icons"}`;

export function packLine(pack: Pick<IconPack, "icons" | "added_at">, now: Date): string {
  if (pack.added_at === null) return "Not added";
  return `${iconsText(pack.icons)}, added on ${dayText(pack.added_at, now)}`;
}

// What to take on a maker's page, which offers more than BOB reads.
const TO_GET = new Map([
  ["aws", 'On its page, take "Icon package".'],
  ["azure", 'On its page, take "Download SVG icons".'],
  ["gcp-core", 'On its page, take "Core products".'],
  ["gcp-legacy", 'On its page, take "Legacy".'],
  ["cncf", 'On its page, choose "Code", then "Download ZIP". It is large.'],
]);

export const packToGet = (id: string): string => TO_GET.get(id) ?? "";

export function addedWords({ pack, skipped }: { pack: Pick<PackAdded["pack"], "name" | "icons">; skipped: string[] }): string {
  const added = `${pack.name}: ${iconsText(pack.icons)} added.`;
  if (!skipped.length) return added;
  const were = skipped.length === 1 ? "was left out, because BOB cannot use it" : "were left out, because BOB cannot use them";
  const more = skipped.length > NAMED ? ` and ${skipped.length - NAMED} more` : "";
  return `${added} ${skipped.length} ${were}: ${skipped.slice(0, NAMED).join(", ")}${more}.`;
}
