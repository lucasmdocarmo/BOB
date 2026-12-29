/** What the open board asks before the window closes; null when no board is open. True means: close. */
export const leaving: { ask: (() => Promise<boolean>) | null } = { ask: null };
