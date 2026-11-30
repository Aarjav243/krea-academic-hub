import { authorize, sectionTarget } from "@/lib/authorize";
import { db } from "@/lib/db";
import { parseMembers, sortPeople, type Person } from "@/lib/people";
import { can } from "@/lib/permissions";

// The roster and the groups of a course. Everyone in the course sees names and roles; only staff see emails and every group.
// A student sees only the group they are in. Nobody sees grades or attendance here.
export async function loadPeople(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const isStaff = can(actor, "content.edit", target);
  const [section, enrolments, groups] = await Promise.all([
    db.section.findUniqueOrThrow({ where: { id: sectionId }, select: { code: true } }),
    db.enrollment.findMany({ where: { sectionId, status: "ACTIVE" }, include: { user: { select: { id: true, name: true, email: true } } } }),
    db.group.findMany({ where: { sectionId }, orderBy: { name: "asc" } }),
  ]);
  const people: Person[] = sortPeople(enrolments.map((e) => ({ id: e.user.id, name: e.user.name, role: e.role, email: isStaff ? e.user.email : "" })));
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  const shown = groups
    .map((g) => ({ id: g.id, name: g.name, memberIds: parseMembers(g.memberIds) }))
    .filter((g) => isStaff || g.memberIds.includes(actor.id))
    .map((g) => ({ ...g, members: g.memberIds.map((m) => ({ id: m, name: nameOf.get(m) ?? "Former student" })) }));
  return { sectionId, sectionCode: section.code, isStaff, people, groups: shown };
}
