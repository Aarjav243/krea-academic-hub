// Registration (tasks.md 9.9): one next-term section is Full on the demo day, so the seat limit shows as "0 of 3" and Register is blocked.
// No random numbers, so adding this never changes any other made-up data. Meera is not one of the students in it.
import { MEERA_ROLL, type Plan } from "./plan";

const SEATS = 3;

export function buildFullSection(plan: Plan) {
  const meera = plan.profiles.find((p) => p.rollNo === MEERA_ROLL)!.userId;
  const code = new Map(plan.courses.map((c) => [c.id, c.code]));
  const taken = new Set(plan.sections.filter((s) => s.termId !== plan.nextTermId && s.studentIds.includes(meera)).map((s) => s.courseId));
  const hasPrereq = new Set(plan.prerequisites.map((p) => p.courseId));
  // A course Meera has not taken and that has no prerequisite, so her row says "full" and not "already passed" or "pass X first".
  // DATA first (her discipline); the registration specs use ARTS, BIOL and BUSI, so none of them meets it.
  const rank = (s: Plan["sections"][number]) => (code.get(s.courseId)!.startsWith("DATA") ? 0 : 1);
  const section = plan.sections
    .filter((s) => s.termId === plan.nextTermId && !taken.has(s.courseId) && !hasPrereq.has(s.courseId))
    .sort((a, b) => rank(a) - rank(b) || a.code.localeCompare(b.code))[0];
  const studentIds = plan.profiles.filter((p) => p.userId !== meera).slice(0, SEATS).map((p) => p.userId);
  if (!section) throw new Error("Seed: no next-term section without a prerequisite is left for the Full-section demo.");
  return { sectionId: section.id, seatLimit: SEATS, studentIds };
}
