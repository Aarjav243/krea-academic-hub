// Gradebook writes (tasks.md 3.8). Callers have already checked who may do it (see src/actions/gradebook.ts).
import { db } from "./db";
import { parseSettings } from "./course-settings";
import { saveGrade } from "./grading-data";
import { readGradeCsv } from "./gradebook";

// Saves every score in a grade file through saveGrade, so each one keeps its history, ChangeLog row and notification.
// Only published assignments and active students can be in the file. A bad file saves nothing.
export async function importGrades(x: { sectionId: number; graderId: number; text: string }) {
  const [assignments, enrolled] = await Promise.all([
    db.assignment.findMany({ where: { sectionId: x.sectionId, published: true }, select: { id: true } }),
    db.enrollment.findMany({ where: { sectionId: x.sectionId, role: "STUDENT", status: "ACTIVE" }, select: { userId: true, user: { select: { profile: { select: { rollNo: true } } } } } }),
  ]);
  const { changes, errors } = readGradeCsv(x.text, assignments, enrolled.map((e) => ({ id: e.userId, rollNo: e.user.profile?.rollNo ?? "" })));
  if (errors.length) return { saved: 0, errors };
  let saved = 0;
  for (const c of changes) {
    const r = await saveGrade({ sectionId: x.sectionId, assignmentId: c.assignmentId, studentId: c.studentId, graderId: x.graderId, score: c.score, reason: "CSV import" });
    if (r.saved) saved++;
  }
  return { saved, errors: [] };
}

// The optional hand-typed Participation column: one published assignment with nothing to hand in (submissionTypes "none"),
// in its own group (weight 0, so existing group weights do not move). Marks are typed in the gradebook like any score,
// so they go through saveGrade: history, reason on change, ChangeLog.
export async function addParticipation(x: { sectionId: number; actorId: number; points: number }) {
  if (!(x.points > 0)) throw new Error("Give the Participation column more than 0 points.");
  if (await db.assignment.findFirst({ where: { sectionId: x.sectionId, title: "Participation", submissionTypes: "none" } })) throw new Error("This course already has a Participation column.");
  const group = (await db.assignmentGroup.findFirst({ where: { sectionId: x.sectionId, name: "Participation" } }))
    ?? await db.assignmentGroup.create({ data: { sectionId: x.sectionId, name: "Participation", weight: 0, position: await db.assignmentGroup.count({ where: { sectionId: x.sectionId } }) } });
  const [a] = await db.$transaction([
    db.assignment.create({ data: { sectionId: x.sectionId, groupId: group.id, title: "Participation", points: x.points, submissionTypes: "none", published: true } }),
    db.changeLog.create({ data: { actorId: x.actorId, recordType: "settings", sectionId: x.sectionId, newValue: `Gradebook: added a Participation column (${x.points} points)` } }),
  ]);
  return a;
}

// The "weight by assignment groups" switch, each group's percent (`weights`: group id -> percent) and how many lowest scores each group ignores (`drops`).
export async function saveGradebookSettings(x: { sectionId: number; actorId: number; weighted: boolean; weights: Record<number, number>; drops?: Record<number, number> }) {
  const groups = await db.assignmentGroup.findMany({ where: { sectionId: x.sectionId } });
  const entries = Object.entries(x.weights).map(([id, w]) => [Number(id), w] as const);
  for (const [id, w] of entries) {
    if (!groups.some((g) => g.id === id)) throw new Error("That assignment group is not in this course.");
    if (!Number.isFinite(w) || w < 0 || w > 100) throw new Error("A group weight must be between 0 and 100.");
  }
  const drops = Object.entries(x.drops ?? {}).map(([id, n]) => [Number(id), n] as const);
  for (const [id, n] of drops) {
    if (!groups.some((g) => g.id === id)) throw new Error("That assignment group is not in this course.");
    if (!Number.isInteger(n) || n < 0 || n > 50) throw new Error("Drop lowest must be a whole number from 0 to 50.");
  }
  const s = await db.section.findUniqueOrThrow({ where: { id: x.sectionId } });
  const settings = parseSettings(s.settingsJson);
  const dropText = (n: number) => (n ? `, drop ${n}` : "");
  const old = (settings.weightGroups ? "Weighted: " : "Not weighted: ") + groups.map((g) => `${g.name} ${g.weight}${dropText(g.dropLowest)}`).join(", ");
  const weightOf = (g: (typeof groups)[number]) => entries.find(([id]) => id === g.id)?.[1] ?? g.weight;
  const dropOf = (g: (typeof groups)[number]) => drops.find(([id]) => id === g.id)?.[1] ?? g.dropLowest;
  const now = (x.weighted ? "Weighted: " : "Not weighted: ") + groups.map((g) => `${g.name} ${weightOf(g)}${dropText(dropOf(g))}`).join(", ");
  await db.$transaction([
    ...entries.map(([id, weight]) => db.assignmentGroup.update({ where: { id }, data: { weight } })),
    ...drops.map(([id, dropLowest]) => db.assignmentGroup.update({ where: { id }, data: { dropLowest } })),
    db.section.update({ where: { id: x.sectionId }, data: { settingsJson: JSON.stringify({ ...settings, weightGroups: x.weighted }) } }),
    ...(old === now ? [] : [db.changeLog.create({ data: { actorId: x.actorId, recordType: "settings", sectionId: x.sectionId, oldValue: old, newValue: `Gradebook: ${now}` } })]),
  ]);
}
