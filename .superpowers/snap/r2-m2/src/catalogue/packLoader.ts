// Reads the icons of the packs, and says when a board may open: before they are there it would show other icons for a moment.
import type { PackIcon } from "../api/types.ts";

export type PackLoader = {
  /** Reads the icons anew. It rejects when that fails, and the icons there were stay. */
  load(): Promise<void>;
  /** Settles when no reading is on its way. It never rejects: a board opens without the packs too. */
  ready(): Promise<void>;
  /** What the last reading failed with, and null after a good one. */
  failure(): unknown;
};

export function packLoader(ask: () => Promise<PackIcon[]>, set: (icons: readonly PackIcon[]) => void): PackLoader {
  const underWay = new Set<Promise<void>>();
  /** How many readings have begun, and which of them gave the icons that are set. */
  let [begun, shown] = [0, 0];
  /** The newest reading that has answered, well or not, and what it failed with. */
  let [heard, failed]: [number, unknown] = [0, null];
  const hear = (number: number, why: unknown) => {
    if (number > heard) [heard, failed] = [number, why];
  };
  const read = async (number: number) => {
    let icons: PackIcon[];
    try {
      icons = await ask();
    } catch (why) {
      hear(number, why);
      throw why;
    }
    hear(number, null);
    // An answer that arrives after a newer one is not shown.
    if (number < shown) return;
    shown = number;
    set(icons);
  };
  return {
    load() {
      const reading = read((begun += 1));
      underWay.add(reading);
      const over = () => void underWay.delete(reading);
      reading.then(over, over);
      return reading;
    },
    async ready() {
      // Another one can begin meanwhile.
      while (underWay.size) await Promise.allSettled(underWay);
    },
    failure: () => failed,
  };
}
