import { cache } from "react";
import { cookies } from "next/headers";
import { db } from "./db";
import type { Actor } from "./permissions";
import { studentViewActor, STUDENT_VIEW_COOKIE } from "./student-view";
import { SESSION_COOKIE, sessionSecret, signToken, verifyToken } from "./session";

const WEEK_S = 7 * 24 * 60 * 60;

export async function startSession(userId: number) {
  // Secure in production (hosted setups use https; Chrome and Firefox still accept it on http://localhost).
  (await cookies()).set(SESSION_COOKIE, signToken(userId, sessionSecret()), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: WEEK_S,
  });
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

// The signed-in person and their roles, or null. Loaded once per request.
export const getActor = cache(async (): Promise<(Actor & { name: string; email: string }) | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const id = token ? verifyToken(token, sessionSecret()) : null;
  if (id === null) return null;
  const u = await db.user.findUnique({
    where: { id },
    include: { siteRoles: true, profile: true, enrollments: { where: { status: "ACTIVE" } } },
  });
  if (!u || !u.active) return null; // a removed person is signed out at once
  const actor = {
    id: u.id,
    name: u.name,
    email: u.email,
    isStudent: u.profile !== null,
    siteRoles: u.siteRoles.map((r) => ({ kind: r.kind, disciplineId: r.disciplineId })),
    enrollments: u.enrollments.map((e) => ({ sectionId: e.sectionId, role: e.role })),
  };
  const previewing = Number((await cookies()).get(STUDENT_VIEW_COOKIE)?.value);
  return (previewing && studentViewActor(actor, previewing)) || actor;
});
