const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });
const YEAR = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });
const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** A day without its time of day, and with its year only when that is not this year. */
export function dayText(seconds: number, now: Date): string {
  const then = new Date(seconds * 1000);
  return (then.getFullYear() === now.getFullYear() ? DAY : YEAR).format(then);
}

/** When something was last changed, in as few words as needed. A time after `now` (a clock set back) counts as today. */
export function whenText(seconds: number, now: Date): string {
  const then = new Date(seconds * 1000);
  const start = (back: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - back).getTime();
  if (then.getTime() >= start(0)) return `Today, ${TIME.format(then)}`;
  if (then.getTime() >= start(1)) return `Yesterday, ${TIME.format(then)}`;
  return dayText(seconds, now);
}
