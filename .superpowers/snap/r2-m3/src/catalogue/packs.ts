// The icons of the vendors' packs that are there now. The list changes while the app runs, so what is worked out from it
// is kept only for as long as `packIcons` gives the same list.
import type { PackIcon } from "../api/types.ts";

let list: readonly PackIcon[] = [];
let byId = new Map<string, PackIcon>();

export function setPackIcons(icons: readonly PackIcon[]): void {
  list = [...icons];
  byId = new Map(list.map((icon) => [icon.id, icon]));
}

export function packIcons(): readonly PackIcon[] {
  return list;
}

export function packIcon(id: string): PackIcon | undefined {
  return byId.get(id);
}
