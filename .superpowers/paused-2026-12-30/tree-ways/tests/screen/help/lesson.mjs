// What is asked of each drawing of a lesson.
import { runsThrough } from "../../../src/pieces/ways.ts";

export { SAMPLE } from "../../../src/bench/sampleLesson.ts";

const gapOf = (a, b) => Math.max(b.x - a.x - a.width, a.x - b.x - b.width, b.y - a.y - a.height, a.y - b.y - b.height);
/** Which places are nearer to each other than `least`. */
export function near(places, least) {
  const all = [...places];
  return all.flatMap(([one, a], n) => all.slice(n + 1).filter(([, b]) => gapOf(a, b) < least).map(([other]) => `${one} and ${other}`));
}
/** The arrows that run through a piece which they do not join. */
export const throughOthers = (ways, places) =>
  [...ways].flatMap(([pair, way]) => [...places].filter(([key, box]) => !pair.split(" ").includes(key) && runsThrough(way, box)).map(([key]) => `${pair} through ${key}`));
/** The words of arrows that lie on a piece or on other words. */
export const wordsOnThings = (words, places) => near(new Map([...[...words].map(([pair, box]) => [`words ${pair}`, box]), ...places]), 0).filter((each) => each.includes("words "));
