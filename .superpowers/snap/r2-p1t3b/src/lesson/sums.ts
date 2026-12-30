// The sums of a lesson, worked out again from what is written: numbers, + - * / ( ) ^ and nothing else.

const TOKEN = /\s*(\d+(?:\.\d+)?|\.\d+|[-+*/^()])/y;

/** What a sum comes to. Null when it is none, or comes to no number. */
export function valueOf(work: string): number | null {
  const tokens: string[] = [];
  const end = work.trimEnd().length;
  for (let at = 0; at < end; at = TOKEN.lastIndex) {
    TOKEN.lastIndex = at;
    const found = TOKEN.exec(work);
    if (!found) return null;
    tokens.push(found[1]!);
  }
  let at = 0;
  const takes = (...these: string[]): string | undefined => (these.includes(tokens[at] ?? "") ? tokens[at++] : undefined);

  // Each gives NaN for what is not there, and that stays to the end.
  const one = (): number => {
    if (takes("(")) {
      const inner = plus();
      return takes(")") ? inner : NaN;
    }
    const token = tokens[at++];
    return token !== undefined && /[\d.]/.test(token) ? Number(token) : NaN;
  };
  const power = (): number => {
    const base = one();
    return takes("^") ? base ** signed() : base;
  };
  const signed = (): number => (takes("-") ? -signed() : power());
  const times = (): number => {
    let value = signed();
    for (let sign = takes("*", "/"); sign; sign = takes("*", "/")) value = sign === "*" ? value * signed() : value / signed();
    return value;
  };
  const plus = (): number => {
    let value = times();
    for (let sign = takes("+", "-"); sign; sign = takes("+", "-")) value = sign === "+" ? value + times() : value - times();
    return value;
  };
  const value = plus();
  return at === tokens.length && Number.isFinite(value) ? value : null;
}

/** Whether a sum comes to this number, as it is rounded there: within half a unit of its last digit. */
export function comesTo(work: string, is: number): boolean {
  const value = valueOf(work);
  const digits = /\.(\d+)$/.exec(String(is))?.[1]?.length ?? 0;
  // A little more than a half, for what a computer makes of tenths.
  return value !== null && Math.abs(value - is) <= 0.5 * 10 ** -digits * (1 + 1e-9);
}

const number = (value: number): string => value.toLocaleString("en-US", { maximumFractionDigits: 6 });
/** A sum as one writes it by hand. */
export const written = (work: string): string => work.replace(/\d+(\.\d+)?/g, (each) => (each.includes(".") ? each : number(Number(each)))).replaceAll("*", "×").replaceAll("/", "÷");
type Line = { says: string; work: string; is: number; unit: string };
/** With what it comes to. A number alone is none that has to be worked out. */
export const writtenWork = ({ work, is, unit }: Omit<Line, "says">): string => `${written(work)} ${/^[\d.]+$/.test(work.trim()) ? "" : `= ${number(is)} `}${unit}`;
export const writtenSum = ({ says, ...sum }: Line): string => `${says}: ${writtenWork(sum)}`;
