import { redirect } from "next/navigation";
import { getActor } from "./auth";
import { db } from "./db";
import { can, type Action, type Target } from "./permissions";

export class ForbiddenError extends Error {}

// Call this first in every data loader and server action (a test fails if you forget).
// Not signed in -> login page. Signed in but not allowed -> ForbiddenError. Otherwise returns the actor.
export async function authorize(action: Action, target: Target = {}) {
  const actor = await getActor();
  if (!actor) redirect("/login");
  if (!can(actor, action, target)) throw new ForbiddenError(`Not allowed: ${action}`);
  return actor;
}

// Target for anything inside a section: carries the discipline so HOD checks work.
export async function sectionTarget(sectionId: number, extra: Target = {}): Promise<Target> {
  const s = await db.section.findUniqueOrThrow({ where: { id: sectionId }, include: { course: true } });
  return { sectionId, disciplineId: s.course.disciplineId ?? undefined, ...extra };
}
