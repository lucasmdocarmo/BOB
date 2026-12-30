import type { SaverPorts } from "./saver.ts";

/** Whether `flush` put everything in safety within `ms`. A failure or silence is a no. */
export function settled(flush: () => Promise<boolean>, ms: number, later: SaverPorts["later"]): Promise<boolean> {
  return new Promise((ok) => {
    const cancel = later(ms, () => ok(false));
    const done = (yes: boolean) => {
      cancel();
      ok(yes);
    };
    flush().then(done, () => done(false));
  });
}
