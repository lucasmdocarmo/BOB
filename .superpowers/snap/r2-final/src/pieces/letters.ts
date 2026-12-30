// The letters of a name, how much room they take, and where a line of them may end. A Latin letter takes one unit, a Chinese
// letter or an emoji two.

/**
 * Chinese, Japanese and Korean letters and their signs: what has W or F in Unicode's East Asian Width, without the emoji. To
 * keep the list short a range also holds the small gaps in it, where nothing stands yet or a few signs that are not wide.
 */
const WIDE =
  /[\u1100-\u115f\u2329\u232a\u2e80-\u303e\u3041-\ua4cf\ua960-\ua97f\uac00-\ud7a3\uf900-\ufaff\ufe10-\ufe19\ufe30-\ufe6f\uff01-\uff60\uffe0-\uffe6\u{16fe0}-\u{18dff}\u{1aff0}-\u{1b2ff}\u{1f200}-\u{1f265}\u{20000}-\u{3fffd}]/u;
/** What is drawn as a picture: by itself, or because U+FE0F asks for it. */
const EMOJI = /[\p{Emoji_Presentation}\ufe0f]/u;
/** Marks over, under or around a letter, and what joins letters or parts them unseen. A mark beside its letter (Mc) takes room. */
const NO_ROOM = /[\p{Mn}\p{Me}\u200b-\u200d\u2060]/gu;
/** What belongs to the word before it. */
const CLOSING = /^[\p{Pe}、。，．！？：；,.!?:;]/u;
/** One character for each letter, and one unit. Nearly every name is so, and it is asked at every change on the canvas. */
const isLatin = (text: string): boolean => /^[\x20-\x7e\xa0-\u024f]*$/.test(text);

/** Finds the letters one after the other, so whoever needs only the first ones can stop there. */
export const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });
/** The letters as one sees them: with their marks, and an emoji that is joined from several as one. */
const lettersOf = (text: string): string[] => (isLatin(text) ? [...text] : [...segmenter.segment(text)].map(({ segment }) => segment));

type Kind = "wide" | "emoji" | "other";
const kindOf = (letter: string): Kind => (WIDE.test(letter) ? "wide" : EMOJI.test(letter) ? "emoji" : "other");
const roomOf = (letter: string, kind = kindOf(letter)): number => (kind === "other" ? [...letter.replace(NO_ROOM, "")].length : 2);

/** The letters of a text that begin within so many units. The last one may stand out, but by no more than one unit. */
export function startOf(text: string, units: number): string {
  let start = "";
  let width = 0;
  for (const letter of lettersOf(text)) {
    const room = roomOf(letter);
    if (width >= units || width + room > units + 1) break;
    start += letter;
    width += room;
  }
  return start;
}

/** Some letters and the units they take. */
export type Run = { text: string; width: number };

/**
 * A word in the parts between which a line may end. A word that a line can hold is one part. In a longer one a line may end
 * beside every wide letter and between two emoji, but not before closing punctuation, unless a line cannot hold both.
 */
export function partsOf(word: string, line: number): Run[] {
  if (isLatin(word)) return [{ text: word, width: word.length }];
  const parts: Run[] = [];
  let total = 0;
  let before: Kind = "wide";
  for (const letter of lettersOf(word)) {
    const kind = kindOf(letter);
    const width = roomOf(letter, kind);
    const mayEnd = before === "wide" || kind === "wide" || (before === "emoji" && kind === "emoji");
    const last = parts.at(-1);
    // What is too wide already will be cut, and the punctuation with it.
    const holdsBoth = last !== undefined && (last.width > line || last.width + width <= line);
    if (last && (!mayEnd || (CLOSING.test(letter) && holdsBoth))) {
      last.text += letter;
      last.width += width;
    } else parts.push({ text: letter, width });
    total += width;
    before = kind;
  }
  return total <= line ? [{ text: word, width: total }] : parts;
}
