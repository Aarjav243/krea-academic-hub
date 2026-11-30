// Group writes (tasks.md 3.10). Callers have already checked that the person is staff (see src/actions/people.ts).
// Every change leaves a ChangeLog row with record type "group".
import { db } from "./db";
import { checkGroup, parseMembers } from "./people";

const log = (actorId: number, sectionId: number, oldValue: string | null, newValue: string) => db.changeLog.create({ data: { actorId, recordType: "group", sectionId, oldValue, newValue } });

export async function saveGroup(x: { sectionId: number; id?: number; actorId: number; name: string; memberIds: number[] }) {
  const [groups, students] = await Promise.all([
    db.group.findMany({ where: { sectionId: x.sectionId } }),
    db.enrollment.findMany({ where: { sectionId: x.sectionId, role: "STUDENT", status: "ACTIVE" }, select: { userId: true } }),
  ]);
  const before = x.id ? groups.find((g) => g.id === x.id) : undefined;
  if (x.id && !before) throw new Error("That group was not found in this course.");
  checkGroup({ id: x.id, name: x.name, memberIds: x.memberIds, others: groups.map((g) => ({ id: g.id, name: g.name, memberIds: parseMembers(g.memberIds) })), students: new Set(students.map((s) => s.userId)) });
  const data = { name: x.name.trim(), memberIds: [...new Set(x.memberIds)].join(",") };
  if (before) await db.group.update({ where: { id: before.id }, data });
  else await db.group.create({ data: { sectionId: x.sectionId, ...data } });
  const count = (csv: string) => parseMembers(csv).length;
  await log(x.actorId, x.sectionId, before ? `Group "${before.name}" (${count(before.memberIds)} students)` : null, `Group "${data.name}" (${count(data.memberIds)} students)`);
}

export async function deleteGroup(x: { sectionId: number; id: number; actorId: number }) {
  const g = await db.group.findFirst({ where: { id: x.id, sectionId: x.sectionId } });
  if (!g) throw new Error("That group was not found in this course.");
  await db.group.delete({ where: { id: g.id } });
  await log(x.actorId, x.sectionId, `Group "${g.name}"`, "Group deleted");
}
