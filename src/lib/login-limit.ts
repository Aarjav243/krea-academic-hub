import { db } from "./db";

// Slows down password guessing: 5 wrong tries per email lock that email for 10 minutes.
// Kept in the database, so every copy of the app shares the same count.
const MAX_TRIES = 5;
const WINDOW_MS = 10 * 60 * 1000;

const since = (now: number) => new Date(now - WINDOW_MS);

export const tooManyFails = async (key: string, now = Date.now()) => (await db.loginFail.count({ where: { email: key, at: { gt: since(now) } } })) >= MAX_TRIES;

export async function recordFail(key: string, now = Date.now()) {
  await db.$transaction([
    db.loginFail.deleteMany({ where: { at: { lte: since(now) } } }), // old tries no longer count; keeps the table small under a flood of made-up emails
    db.loginFail.create({ data: { email: key, at: new Date(now) } }),
  ]);
}

export const clearFails = async (key: string) => void (await db.loginFail.deleteMany({ where: { email: key } }));
