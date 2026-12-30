import { packLoader, type PackLoader } from "../catalogue/packLoader.ts";
import { setPackIcons } from "../catalogue/packs.ts";
import { call } from "./tauri.ts";

/** The icons of the vendors' packs in the library. Read when BOB starts, and anew after a pack has come or gone. */
export const packs: PackLoader = packLoader(() => call("pack_icons"), setPackIcons);
