// Student View (tasks.md 3.14): a teacher looks at their course as a student would. It is a preview only:
// the person keeps no admin power, and `can()` refuses everything except looking (see PREVIEW_OK in permissions.ts).
import type { Actor } from "./permissions";

export const STUDENT_VIEW_COOKIE = "krea_student_view"; // the section id being previewed

// Null when this person does not teach that section (so a stray cookie does nothing).
export function studentViewActor<T extends Actor>(actor: T, sectionId: number): T | null {
  if (!actor.enrollments.some((e) => e.sectionId === sectionId && (e.role === "TEACHER" || e.role === "TA"))) return null;
  return { ...actor, siteRoles: [], preview: sectionId, enrollments: actor.enrollments.map((e) => (e.sectionId === sectionId ? { ...e, role: "STUDENT" as const } : e)) };
}
