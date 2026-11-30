import bcrypt from "bcryptjs";
import { db } from "./db";

export const hashPassword = (password: string) => bcrypt.hash(password, 10);

// Returns the user id, or null. Same answer for "no such email", "wrong password" and "removed".
export async function checkCredentials(email: string, password: string): Promise<number | null> {
  const user = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  // Always run one password check, so the time taken does not show whether the email exists.
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  return user && user.active && ok ? user.id : null;
}

const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);
