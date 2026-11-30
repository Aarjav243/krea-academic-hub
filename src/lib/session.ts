import { createHmac, timingSafeEqual } from "node:crypto";

// Cookie value: "<userId>.<expiryMs>.<signature>". Stateless, so sign-out just clears the cookie.
export const SESSION_COOKIE = "krea_session";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// The demo default is for `next dev` only; a production server must have its own secret (set it in .env or the host).
export function sessionSecret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET is not set. Add a long random value to .env or the host settings.");
  return "krea-demo-secret-not-for-production";
}

const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(payload).digest("base64url");

export function signToken(userId: number, secret: string, now = Date.now(), ttlMs = WEEK_MS): string {
  const payload = `${userId}.${now + ttlMs}`;
  return `${payload}.${sign(payload, secret)}`;
}

export function verifyToken(token: string, secret: string, now = Date.now()): number | null {
  const [id, exp, sig] = token.split(".");
  if (!id || !exp || !sig) return null;
  const want = Buffer.from(sign(`${id}.${exp}`, secret));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  if (Number(exp) < now) return null;
  const userId = Number(id);
  return Number.isInteger(userId) ? userId : null;
}
