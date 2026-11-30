// Slows down password guessing: 5 wrong tries per email lock that email for 10 minutes.
// shortcut: kept in this server's memory, so a restart clears it and two servers would not share it; upgrade to a table if the site runs on more than one server.
const MAX_TRIES = 5;
const WINDOW_MS = 10 * 60 * 1000;
const fails = new Map<string, number[]>();

const recent = (key: string, now: number) => (fails.get(key) ?? []).filter((t) => now - t < WINDOW_MS);

export const tooManyFails = (key: string, now = Date.now()) => recent(key, now).length >= MAX_TRIES;

export function recordFail(key: string, now = Date.now()) {
  if (fails.size > 10_000) for (const k of fails.keys()) if (!recent(k, now).length) fails.delete(k); // keep memory small under a flood of made-up emails
  fails.set(key, [...recent(key, now), now]);
}

export const clearFails = (key: string) => void fails.delete(key);
