/** The slowest 95th percentile that counts as smooth: 30 frames a second, 33.3 ms each, and room for rounding. */
export const GOOD_MS = 35;

/** Times between frames, in milliseconds: the middle one, the one that 95 in 100 stay within, and the slowest. */
export function frames(times: number[]): { median: number; p95: number; worst: number } {
  const sorted = [...times].sort((a, b) => a - b);
  const within = (share: number) => sorted[Math.max(0, Math.ceil(sorted.length * share) - 1)] ?? 0;
  return { median: within(0.5), p95: within(0.95), worst: within(1) };
}
